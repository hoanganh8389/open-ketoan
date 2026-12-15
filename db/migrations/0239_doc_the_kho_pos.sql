-- [2026-12-12 05:20 PM Johnny Chu - Chu Hoàng Anh] NT-BH-053 — duyệt migration 0239 khung nhìn đọc dòng sổ kho chỉ số lượng cho thẻ kho máy POS (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-12 05:20 PM Võ Hoàng] NT-BH-053 — khung nhìn đọc dòng sổ kho (chỉ số lượng, kèm cờ hoá đơn của dòng) cho Thẻ kho chi tiết của máy POS (đóng góp)
-- =============================================================================
-- 0239 Khung nhìn đọc dòng sổ kho theo chứng từ — chỉ SỐ LƯỢNG (phiếu NT-BH-053).
--   Thẻ kho chi tiết của máy bán (một mã, từng chứng từ nhập / xuất, tồn lũy kế) cần từng dòng sổ kho của chi nhánh. Module chỉ đọc được
--   bizcity_read.* (data.read-views); stock_on_hand (0109) chỉ có tồn đã cộng, API lõi Sổ chi tiết hàng hoá trả kèm giá vốn — máy bán
--   không được thấy giá vốn. Khung nhìn này KHÔNG có cột tiền (amount / thuế / chiết khấu).
--   Cùng khuôn 0044 / 0109 / 0186: security_invoker (RLS đơn vị của bảng gốc vẫn áp), trigger chặn ghi, COMMENT từng cột, chỉ đọc bảng
--   gốc (không lồng khung nhìn khác). Không đổi bảng, không chạm sổ, không đổi định khoản.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.stock_moves WITH (security_invoker = true) AS
SELECT m.tenant_id, b.code AS branch_code, m.warehouse_code, e.doc_key, e.doc_no, m.doc_type, m.doc_date, e.received_at,
       m.kind, e.payload->'sourceRef'->>'type' AS source_type, m.line_no,
       COALESCE(p.sku, m.sku) AS sku, m.sku AS snapshot_sku, m.item_id, m.name, m.unit, m.qty, m.is_gift, m.reason_code, m.hoa_don,
       cb.code AS counter_branch_code, pt.code AS partner_code, pt.name AS partner_name
  FROM public.inventory_movements m
  JOIN public.branches b ON b.id = m.branch_id
  JOIN public.accounting_events e ON e.id = m.event_id
  LEFT JOIN public.products p ON p.tenant_id = m.tenant_id AND p.item_id = m.item_id
  LEFT JOIN public.branches cb ON cb.id = m.counter_branch_id
  LEFT JOIN public.partners pt ON pt.id = e.partner_id;

COMMENT ON VIEW bizcity_read.stock_moves IS 'Dòng sổ kho theo chứng từ, chỉ số lượng (chỉ đọc, 0239) — Thẻ kho chi tiết của máy POS. Không có cột tiền. Đọc luôn lọc theo chi nhánh + mã + khoảng ngày.';
COMMENT ON COLUMN bizcity_read.stock_moves.tenant_id IS 'Đơn vị (RLS của bảng gốc).';
COMMENT ON COLUMN bizcity_read.stock_moves.branch_code IS 'Chi nhánh của dòng sổ kho.';
COMMENT ON COLUMN bizcity_read.stock_moves.warehouse_code IS 'Kho ('''' = kho mặc định / chưa ghi kho).';
COMMENT ON COLUMN bizcity_read.stock_moves.doc_key IS 'Khoá chứng từ nguồn (vd pos:CN01:sale:<id>).';
COMMENT ON COLUMN bizcity_read.stock_moves.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN bizcity_read.stock_moves.doc_type IS 'Loại chứng từ (sale, sale_return, purchase, transfer, stock_adjustment…).';
COMMENT ON COLUMN bizcity_read.stock_moves.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN bizcity_read.stock_moves.received_at IS 'Lúc kế toán nhận chứng từ — xếp thứ tự các chứng từ cùng ngày.';
COMMENT ON COLUMN bizcity_read.stock_moves.kind IS 'Loại dòng kho: purchase, purchase_return, sale, sale_return, transfer_in, transfer_out, adjust_in, adjust_out…';
COMMENT ON COLUMN bizcity_read.stock_moves.source_type IS 'Nguồn phiếu (sourceRef.type của chứng từ), vd export_adjust = phiếu xuất điều chỉnh; NULL = không ghi.';
COMMENT ON COLUMN bizcity_read.stock_moves.line_no IS 'Thứ tự dòng trên chứng từ đã nộp (1 = dòng đầu).';
COMMENT ON COLUMN bizcity_read.stock_moves.sku IS 'Mã hiện tại của mặt hàng (products); dòng chưa có item_id thì mã lúc ghi.';
COMMENT ON COLUMN bizcity_read.stock_moves.snapshot_sku IS 'Mã lúc ghi sổ kho.';
COMMENT ON COLUMN bizcity_read.stock_moves.item_id IS 'Định danh bất biến của mặt hàng; NULL với dòng sổ cũ chưa gắn item_id.';
COMMENT ON COLUMN bizcity_read.stock_moves.name IS 'Tên hàng lúc ghi.';
COMMENT ON COLUMN bizcity_read.stock_moves.unit IS 'ĐVT ghi trên sổ kho (ĐVT nhỏ nhất).';
COMMENT ON COLUMN bizcity_read.stock_moves.qty IS 'Số lượng ĐVT nhỏ nhất, có dấu: nhập dương, xuất âm.';
COMMENT ON COLUMN bizcity_read.stock_moves.is_gift IS 'true = dòng hàng tặng.';
COMMENT ON COLUMN bizcity_read.stock_moves.reason_code IS 'Mã lý do của dòng (nếu có).';
COMMENT ON COLUMN bizcity_read.stock_moves.hoa_don IS 'Cờ hoá đơn của dòng (0231 / 0233): co_hoa_don · bang_ke · cho_hoa_don · khong_hoa_don — tồn Z = cho_hoa_don + khong_hoa_don.';
COMMENT ON COLUMN bizcity_read.stock_moves.counter_branch_code IS 'Chi nhánh đối ứng (chuyển kho đi / đến); NULL nếu không có.';
COMMENT ON COLUMN bizcity_read.stock_moves.partner_code IS 'Mã đối tượng của chứng từ (khách / nhà cung cấp); NULL nếu không có.';
COMMENT ON COLUMN bizcity_read.stock_moves.partner_name IS 'Tên đối tượng của chứng từ.';

CREATE TRIGGER bizcity_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON bizcity_read.stock_moves
  FOR EACH ROW EXECUTE FUNCTION bizcity_read.reject_write();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT ON bizcity_read.stock_moves TO ketoan_app;
  END IF;
END $$;
