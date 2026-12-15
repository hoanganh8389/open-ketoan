-- [2026-12-07 11:50 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration mục đích nhập mua chờ chứng từ / xuất chờ lập bán, số XK phiếu xuất lập ở Kho, chi nhánh từng dòng phiếu kho (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 11:50 PM Nguyễn Văn Thủy] VD — KHO NHẬP TRƯỚC / XUẤT TRƯỚC (docs/nghiep-vu/44 §4):
--   1. Danh mục Mục đích nhập xuất thêm hai mục hệ thống (sửa TK được ở danh mục; chờ kế toán xác nhận TK — tài liệu 44 §5):
--        NHAP-CHO-MUA  Nhập mua chưa có chứng từ (tạm tính)   increase  Có 33888 (theo NCC) — chứng từ mua lập sau ghi Nợ 33888 / Có 331
--        XUAT-CHO-BAN  Xuất bán chưa có chứng từ               decrease  Nợ 13888 (theo khách) — chứng từ bán lập sau ghi Có 13888
--      Chỉ thêm cho đơn vị đã có tài khoản đó (đơn vị chưa có: kế toán khai ở danh mục).
--   2. bizcity_doc_put_stock: phiếu xuất lập ở Kho (kho:xk:*) mang số XK của chính nó như phiếu nhập (kho:nk:*); dòng phiếu kho
--      ghi thêm chi nhánh của dòng sổ kho (meta.lines[].branch) — dòng hàng có đủ mã định danh (itemId) · chi nhánh · phân kho.
--      Không dựng lại phiếu cũ (tránh sinh phiên bản hàng loạt); phiếu cập nhật sau tự có.
INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active, sort_order, updated_by)
SELECT a.tenant_id, x.code, x.name, x.direction, x.account, true, 900, 'migration:0217'
  FROM (VALUES ('NHAP-CHO-MUA', 'Nhập mua chưa có chứng từ (tạm tính)', 'increase', '33888'),
               ('XUAT-CHO-BAN', 'Xuất bán chưa có chứng từ', 'decrease', '13888')) x(code, name, direction, account)
  JOIN accounts a ON a.code = x.account AND a.is_posting
 WHERE EXISTS (SELECT 1 FROM stock_purposes s WHERE s.tenant_id = a.tenant_id)
ON CONFLICT (tenant_id, code) DO NOTHING;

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
COMMENT ON FUNCTION bizcity_doc_put_stock(bigint, bigint) IS 'Dòng sổ kho của một sự việc kế toán → Phiếu nhập kho (kho.nhap:<doc_key>, stock.receipt) / Phiếu xuất kho (kho.xuat:<doc_key>, stock.issue), số riêng NK / XK cấp một lần (phiếu lập ở Kho kho:nk / kho:xk giữ số của nó), số cha ở meta.parentNo, meta.unpriced, chi nhánh từng dòng (0214, 0215, 0217).';
