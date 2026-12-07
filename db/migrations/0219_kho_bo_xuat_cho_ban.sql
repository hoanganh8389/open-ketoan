-- [2026-12-07 02:30 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration tắt lý do xuất "Xuất bán chưa có chứng từ" (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 02:30 PM Nguyễn Văn Thủy] VD — BỎ XUẤT TRƯỚC LẬP BÁN SAU (người dùng chốt 07/12/2026): Kho không bán thẳng cho khách —
--   hàng phải chuyển kho xuống cửa hàng, cửa hàng nhận rồi mới bán. Hàng chưa có hoá đơn mua đi bằng phiếu chuyển kho lý do KHONG-HD
--   (Chuyển kho / Nhận kho không hoá đơn). Mục XUAT-CHO-BAN do 0217 thêm: tắt (không xoá — giữ lịch sử nếu đã có phiếu).
UPDATE stock_purposes SET is_active = false, updated_by = 'migration:0219', updated_at = now()
 WHERE code = 'XUAT-CHO-BAN' AND is_active;
