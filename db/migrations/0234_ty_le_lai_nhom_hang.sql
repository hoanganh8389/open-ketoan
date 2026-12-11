-- [2026-12-11 06:00 PM Johnny Chu - Chu Hoàng Anh] GIABAN — duyệt migration tỷ lệ lãi theo nhóm hàng (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — #20b GIÁ BÁN THEO CÔNG THỨC: tỷ lệ lãi (%) khai trên cây nhóm hàng DM11 (ngành / nhãn / nhóm).
--   Mặt hàng lấy % của nhóm, không có thì của nhãn, không có nữa thì của ngành. Giá đề xuất = giá vốn bình quân × tỷ lệ quy đổi ĐVT × (1 + % lãi)
--   × (1 + thuế suất đầu ra), làm tròn lên 1.000 đ — chỉ tính khi người dùng bấm "Tính giá theo tỷ lệ lãi" ở bảng giá, xem trước rồi mới ghi vào bảng giá
--   (giá vẫn khai một nơi: product_prices). Trống = chưa khai (không áp). Chỉ thêm cột, không đổi dữ liệu cũ.

ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS sale_markup_pct numeric(7,2);

COMMENT ON COLUMN item_classes.sale_markup_pct IS
  'Tỷ lệ lãi (%) trên giá vốn để đề xuất giá bán (#20b). NULL = chưa khai; mặt hàng lấy theo nhóm → nhãn → ngành.';
