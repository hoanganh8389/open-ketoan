-- [2026-12-07 08:00 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration số riêng của phiếu nhập / xuất kho, dòng chưa định giá, index tra lô (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 08:00 PM Nguyễn Văn Thủy] VD — PHIẾU KHO CÓ DẢI SỐ RIÊNG (docs/nghiep-vu/44 §2, chốt 07/12):
--   Phiếu nhập kho NK<yy><5 số>, phiếu xuất kho XK<yy><5 số> theo bảng dãy số chung document_sequences (khoá kho:phieu-nhap /
--   kho:phieu-xuat — cùng dãy API Phiếu nhập kho dùng). Cấp MỘT lần khi phiếu sinh (cùng giao dịch ghi sổ kho), giữ nguyên khi chứng
--   từ cha sửa / ghi lại. Số chứng từ cha giữ ở meta.parentNo, liên kết source không đổi. Phiếu kho là chứng từ nội bộ: không hậu tố Z.
--   Phiếu nhập lập ở Kho (kho:nk:*) đã mang số NK của chính nó.
--   meta.unpriced = số dòng chưa có giá trị (chờ tính giá vốn định giá) — hiển thị "Chưa định giá", không coi 0 là giá nhập.
--   Phiếu do 0214 dựng (chưa từng phát hành, số = số cha) được cấp số riêng theo ngày, cũ trước.

CREATE OR REPLACE FUNCTION bizcity_stock_doc_no(p_tenant bigint, p_dir text, p_date date) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_n bigint;
BEGIN
  INSERT INTO document_sequences AS s (tenant_id, doc_type, year, last_no)
  VALUES (p_tenant, CASE p_dir WHEN 'nhap' THEN 'kho:phieu-nhap' ELSE 'kho:phieu-xuat' END, extract(year FROM p_date)::int, 1)
  ON CONFLICT (tenant_id, doc_type, year) DO UPDATE SET last_no = s.last_no + 1
  RETURNING last_no INTO v_n;
  RETURN CASE p_dir WHEN 'nhap' THEN 'NK' ELSE 'XK' END || to_char(p_date, 'YY') || lpad(v_n::text, 5, '0');
END $$;
COMMENT ON FUNCTION bizcity_stock_doc_no(bigint, text, date) IS 'Số kế tiếp của phiếu nhập (NK) / phiếu xuất (XK) kho theo năm, dãy chung document_sequences (0215).';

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
               'amount', abs(COALESCE(m.amount, 0)), 'movementId', m.id) ORDER BY m.line_no, m.id) AS lines,
             min(m.reason_code) AS reason, count(*) FILTER (WHERE COALESCE(m.amount, 0) = 0) AS unpriced
        INTO h
        FROM inventory_movements m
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
        v_no := CASE WHEN e.doc_key LIKE 'kho:nk:%' THEN e.doc_no ELSE bizcity_stock_doc_no(p_tenant, d.dir, e.doc_date) END;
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
COMMENT ON FUNCTION bizcity_doc_put_stock(bigint, bigint) IS 'Dòng sổ kho của một sự việc kế toán → Phiếu nhập kho (kho.nhap:<doc_key>, stock.receipt) / Phiếu xuất kho (kho.xuat:<doc_key>, stock.issue), số riêng NK / XK cấp một lần, số cha ở meta.parentNo, meta.unpriced dòng chưa định giá (0214, 0215).';

CREATE INDEX IF NOT EXISTS item_lots_lot_no_idx ON item_lots (tenant_id, lot_no) WHERE lot_no <> '';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT EXECUTE ON FUNCTION bizcity_stock_doc_no(bigint, text, date) TO ketoan_app;
  END IF;
END $$;

-- ── Phiếu đã dựng ở 0214: cấp số riêng theo ngày (cũ trước), rồi dựng lại meta ─────────────────────────────────────────
SELECT bizcity_doc_put_stock(x.tenant_id, x.event_id)
  FROM (SELECT DISTINCT m.tenant_id, m.event_id, e.doc_date FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id) x
 ORDER BY x.doc_date, x.event_id;
