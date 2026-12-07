-- Cảnh báo khuyến mại thêm hai loại theo đơn (module pos, phiếu NT-BH-100 D1–D3, chốt 07/12/2026):
--   gift-over  (tặng thừa: số quà trên đơn / phiếu vượt số quà Core tính lại cho đúng giỏ, đúng bản chương trình — máy chủ tự tính, không dùng số máy gửi);
--   zero-price (dòng giá 0 không thuộc chương trình: không phải quà theo chương trình, không phải quà tay / quà đổi điểm, không phải hàng Nội bộ).
-- Chỉ nới ràng buộc CHECK của cột kind; không thêm bảng, không đổi dữ liệu cũ. Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: thêm loại cảnh báo tặng thừa / dòng giá 0 (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

ALTER TABLE promo_alerts DROP CONSTRAINT promo_alerts_kind_check;
ALTER TABLE promo_alerts ADD CONSTRAINT promo_alerts_kind_check CHECK (kind IN ('branch', 'sku', 'date', 'exclusive', 'gift-short', 'manual-discount', 'manual-gift', 'offline-over',
  'gift-over', 'zero-price', 'expiring', 'quota', 'limit', 'budget'));
COMMENT ON COLUMN promo_alerts.kind IS 'Loại: branch / sku / date (lệch phạm vi), exclusive (chồng áp riêng), gift-short (tặng thiếu quà), manual-discount (giảm tay), manual-gift (quà tay), offline-over (vượt hạn mức khi mất mạng), gift-over (tặng thừa — NT-BH-100), zero-price (dòng giá 0 không có chương trình — NT-BH-100); expiring (sắp hết hạn), quota (hạn mức lượt), limit (hạn mức số lượng), budget (ngân sách).';
