-- [2026-12-24 09:40 PM Johnny Chu - Chu Hoàng Anh] BAN-BUON — duyệt migration 0271: lý do xuất của chứng từ Bán buôn (BH32) cho đơn vị đang có (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-24 09:40 PM Nguyễn Văn Thủy] BAN-BUON — ba lý do bán buôn (cờ wholesale): bán buôn cho khách hàng, xuất bán chi nhánh khác MST, trả hàng nội bộ về chi nhánh; không đè lý do đơn vị đã khai (đóng góp)
-- =============================================================================
-- 0271 Lý do bán buôn (docs/nghiep-vu/71-ban-buon.md). KHÔNG ghi sổ, KHÔNG đổi chứng từ cũ.
-- Số 0271: số kế tiếp liền mạch trên main lúc lập (24/12); nhánh vào sau dùng số sau.
--
-- Chứng từ Bán buôn (BH32) là phiếu bán (docType sale, module phieu-ban, Loại bán = Bán buôn) kiêm xuất kho, mang MỘT lý do xuất chọn ở đầu phiếu.
-- Lý do bán buôn = lý do loại "out" có cờ flags.wholesale = true (ô Lý do của BH32 chỉ liệt kê các lý do này; ACC41 nhóm "Bán buôn").
--   XBBUON  Bán buôn cho khách hàng            Nợ phải thu khách / Có doanh thu / giá vốn — TK của Quy tắc hạch toán (receivable, revenue, cogs)
--   XCN     Xuất bán hàng chi nhánh khác       cờ costAtSalePrice (đã có từ gói nền): TK nội bộ (internal_receivable_goods, internal_revenue,
--                                              internal_cogs); giá vốn ghi ngay bằng tiền hàng, không vào đơn giá vốn bình quân tháng
--   XCN3    Trả hàng nội bộ về chi nhánh       như XCN (chi nhánh trả hàng về chi nhánh đã bán, cũng là hoá đơn bán)
-- [2026-12-24 10:30 PM Nguyễn Văn Thủy] BAN-BUON — TK theo từng lý do bán buôn (đóng góp):
-- counter_account / revenue_account / expense_account của lý do có cờ wholesale LÀ TK ngầm định của lý do đó (ACC41 › Hoá đơn bán buôn):
-- bộ định khoản dùng TK sửa trên dòng phiếu → TK của lý do → TK chung của quy tắc. Mặc định theo dữ liệu năm nay:
--   XBBUON 1311 / 51111 / 6321 · XCN 13681 / 51116 / 6326 · XCN3 33681 / 51116 / 6326 (thuế theo loại thuế, Có kho theo loại kho).
-- Đơn vị đã có mã: gắn cờ wholesale; ô TK đang trống thì điền mặc định (TK đơn vị đã khai giữ nguyên).
-- Chỉ THÊM khi đơn vị chưa có mã (đơn vị đã khai thì chỉ gắn thêm cờ wholesale, không đổi tên / cờ khác). Đơn vị chưa có lý do nào
-- (chưa cài gói nền) thì bỏ qua. Chạy lại vô hại. Quay lui: xoá cờ wholesale; xoá XBBUON / XCN3 khi chưa dùng trên chứng từ.
-- =============================================================================

WITH dv AS (SELECT DISTINCT tenant_id FROM posting_reasons),
moi(code, name, counter_account, revenue_account, expense_account, flags) AS (VALUES
  ('XBBUON', 'Bán buôn cho khách hàng', '1311', '51111', '6321', '{"wholesale": true}'::jsonb),
  ('XCN', 'Xuất bán hàng chi nhánh khác', '13681', '51116', '6326', '{"wholesale": true, "costAtSalePrice": true}'::jsonb),
  ('XCN3', 'Trả hàng nội bộ về chi nhánh', '33681', '51116', '6326', '{"wholesale": true, "costAtSalePrice": true}'::jsonb)
)
INSERT INTO posting_reasons (tenant_id, code, name, kind, counter_account, revenue_account, expense_account, flags, is_active)
SELECT dv.tenant_id, moi.code, moi.name, 'out', moi.counter_account, moi.revenue_account, moi.expense_account, moi.flags, true
  FROM dv CROSS JOIN moi
ON CONFLICT (tenant_id, code) DO UPDATE SET flags = posting_reasons.flags || '{"wholesale": true}'::jsonb,
       counter_account = COALESCE(posting_reasons.counter_account, EXCLUDED.counter_account),
       revenue_account = COALESCE(posting_reasons.revenue_account, EXCLUDED.revenue_account),
       expense_account = COALESCE(posting_reasons.expense_account, EXCLUDED.expense_account)
 WHERE posting_reasons.kind = 'out' AND NOT (posting_reasons.flags ? 'wholesale');
