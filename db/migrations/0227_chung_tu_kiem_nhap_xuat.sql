-- [2026-12-09 03:00 PM Johnny Chu - Chu Hoàng Anh] KHO — duyệt migration chứng từ kiêm nhập / xuất (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-09 03:00 PM Nguyễn Văn Thủy] KHO — CHỨNG TỪ KIÊM NHẬP / XUẤT (tài liệu docs/nghiep-vu/52): chứng từ nghiệp vụ (mua hàng, trả NCC, bán hàng,
--   khách trả, chuyển kho, điều chỉnh tồn, quà…) TỰ KIÊM nhập / xuất kho — dòng của chính nó ghi sổ kho (inventory_movements), KHÔNG sinh
--   "Phiếu nhập kho / Phiếu xuất kho" con trong sổ chứng từ nữa (trùng dữ liệu, KHO08 / KHO09 / HT18 đầy phiếu ngầm).
--   Sổ chứng từ chỉ còn phiếu nhập / xuất LẬP Ở KHO (kho:nk:* / kho:xk:*).
--   1. bizcity_doc_put_stock: sự việc không phải kho:nk / kho:xk → không ghi phiếu kho.
--   2. Gỡ phiếu kho con đã sinh (dòng sổ chứng từ phái sinh + liên kết của nó). Tồn, thẻ kho, giá vốn, lô KHÔNG đổi: vẫn đọc inventory_movements (đóng góp)
CREATE OR REPLACE FUNCTION bizcity_doc_put_stock(p_tenant bigint, p_event bigint) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  e record;
  d record;
  v_ref text;
  v_status text;
  v_parent text;
  v_no text;
BEGIN
  SELECT ev.id, ev.doc_key, ev.doc_no, ev.doc_date, ev.doc_type, ev.status, ev.created_by, ev.received_at, ev.posted_at, ev.approved_by,
         ev.payload, b.code AS branch_code, COALESCE(p.code, '') AS partner_code
    INTO e
    FROM accounting_events ev LEFT JOIN branches b ON b.id = ev.branch_id LEFT JOIN partners p ON p.id = ev.partner_id
   WHERE ev.id = p_event AND ev.tenant_id = p_tenant;
  IF e.id IS NULL OR e.doc_key !~ '^[^\s]{1,180}$' THEN RETURN; END IF;
  -- 0227: chỉ phiếu nhập / xuất lập ở Kho có dòng sổ chứng từ riêng; chứng từ nghiệp vụ tự kiêm nhập / xuất.
  IF e.doc_key NOT LIKE 'kho:nk:%' AND e.doc_key NOT LIKE 'kho:xk:%' THEN RETURN; END IF;

  FOR d IN SELECT x.dir FROM (VALUES ('nhap'), ('xuat')) x(dir) LOOP
    v_ref := 'kho.' || d.dir || ':' || e.doc_key;
    DECLARE
      h record;
    BEGIN
      SELECT count(*) AS n, COALESCE(sum(abs(COALESCE(m.amount, 0))), 0) AS total,
             jsonb_agg(jsonb_build_object('lineNo', m.line_no, 'lineKey', e.payload->'lines'->(m.line_no - 1)->>'lineKey', 'kind', m.kind,
               'sku', m.sku, 'itemId', m.item_id, 'name', m.name, 'unit', m.unit, 'warehouse', m.warehouse_code, 'qty', abs(m.qty),
               'amount', abs(COALESCE(m.amount, 0)), 'movementId', m.id, 'branch', COALESCE(br.code, '')) ORDER BY m.line_no, m.id) AS lines,
             min(m.reason_code) AS reason, count(*) FILTER (WHERE COALESCE(m.amount, 0) = 0) AS unpriced
        INTO h
        FROM inventory_movements m LEFT JOIN branches br ON br.id = m.branch_id
       WHERE m.tenant_id = p_tenant AND m.event_id = p_event AND (CASE WHEN d.dir = 'nhap' THEN m.qty > 0 ELSE m.qty < 0 END);

      IF h.n = 0 THEN
        -- Hết dòng (huỷ chứng từ, sửa bỏ dòng): phiếu đã có thì huỷ, giữ dòng sổ chứng từ để truy vết.
        UPDATE business_documents SET status = 'cancelled', status_raw = 'retired', updated_at = now()
         WHERE tenant_id = p_tenant AND doc_ref = v_ref AND status <> 'cancelled';
        CONTINUE;
      END IF;
      -- Số riêng của phiếu kho (0215): cấp một lần, giữ nguyên khi phiếu cập nhật. Phiếu nhập lập ở Kho đã mang số NK của chính nó.
      SELECT b.doc_no INTO v_no FROM business_documents b WHERE b.tenant_id = p_tenant AND b.doc_ref = v_ref AND b.meta ? 'parentNo';
      IF v_no IS NULL THEN
        v_no := CASE WHEN e.doc_key LIKE 'kho:nk:%' OR e.doc_key LIKE 'kho:xk:%' THEN e.doc_no ELSE bizcity_stock_doc_no(p_tenant, d.dir, e.doc_date) END;
      END IF;
      v_status := CASE e.status WHEN 'posted' THEN 'done' WHEN 'cancelled' THEN 'cancelled' ELSE 'pending' END;
      PERFORM bizcity_doc_put(p_tenant, v_ref, 'kho', CASE d.dir WHEN 'nhap' THEN 'stock.receipt' ELSE 'stock.issue' END,
        v_no, e.doc_date, COALESCE(e.branch_code, ''), e.partner_code,
        CASE d.dir WHEN 'nhap' THEN 'Phiếu nhập kho' ELSE 'Phiếu xuất kho' END, h.total, e.status, v_status,
        jsonb_build_object('lines', h.lines),
        jsonb_build_object('lines', h.lines, 'n', h.n, 'sourceDocType', e.doc_type, 'reasonCode', h.reason, 'docKey', e.doc_key,
          'parentNo', e.doc_no, 'unpriced', h.unpriced),
        COALESCE(e.created_by, ''), e.received_at, COALESCE(e.posted_at, e.received_at),
        CASE WHEN v_status = 'done' THEN COALESCE(e.approved_by, '') ELSE '' END, CASE WHEN v_status = 'done' THEN e.posted_at END);
      PERFORM bizcity_doc_link(p_tenant, v_ref, 'ledger.event:' || e.doc_key, 'ledger', COALESCE(e.created_by, ''));
      FOR v_parent IN
        SELECT DISTINCT l.from_ref FROM document_links l
         WHERE l.tenant_id = p_tenant AND l.role = 'ledger' AND l.to_ref = 'ledger.event:' || e.doc_key AND l.from_ref NOT LIKE 'kho.nhap:%' AND l.from_ref NOT LIKE 'kho.xuat:%'
      LOOP
        PERFORM bizcity_doc_link(p_tenant, v_ref, v_parent, 'source', COALESCE(e.created_by, ''));
      END LOOP;
    END;
  END LOOP;
END $$;
COMMENT ON FUNCTION bizcity_doc_put_stock(bigint, bigint) IS 'Phiếu nhập / xuất LẬP Ở KHO (kho:nk:* / kho:xk:*) → dòng sổ chứng từ kho.nhap / kho.xuat (stock.receipt / stock.issue). Chứng từ nghiệp vụ (mua, bán, trả, chuyển kho, điều chỉnh) tự kiêm nhập / xuất, không sinh phiếu kho con (0214, 0215, 0217, 0227).';

-- Gỡ phiếu kho con đã sinh từ chứng từ nghiệp vụ (phái sinh, không phải chứng từ người dùng lập).
DELETE FROM document_links l USING business_documents b
 WHERE b.tenant_id = l.tenant_id AND (l.from_ref = b.doc_ref OR l.to_ref = b.doc_ref)
   AND b.doc_type IN ('stock.receipt', 'stock.issue') AND (b.doc_ref LIKE 'kho.nhap:%' OR b.doc_ref LIKE 'kho.xuat:%')
   AND b.doc_ref NOT LIKE 'kho.nhap:kho:nk:%' AND b.doc_ref NOT LIKE 'kho.xuat:kho:xk:%';
DELETE FROM business_documents b
 WHERE b.doc_type IN ('stock.receipt', 'stock.issue') AND (b.doc_ref LIKE 'kho.nhap:%' OR b.doc_ref LIKE 'kho.xuat:%')
   AND b.doc_ref NOT LIKE 'kho.nhap:kho:nk:%' AND b.doc_ref NOT LIKE 'kho.xuat:kho:xk:%';
