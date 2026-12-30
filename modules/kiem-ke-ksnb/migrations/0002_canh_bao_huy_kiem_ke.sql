-- [2026-12-30 09:34 AM kiennt] NT-KHO-020 — cảnh báo khi huỷ nhiệm vụ kiểm kê đã đếm ra chênh lệch (đóng góp)
ALTER TABLE alerts DROP CONSTRAINT IF EXISTS alerts_kind_check;
ALTER TABLE alerts ADD CONSTRAINT alerts_kind_check CHECK (kind IN ('kk-vuot-nguong', 'nghi-that-thoat', 'can-han', 'huy-kiem-ke', 'thu-cong'));
COMMENT ON COLUMN alerts.kind IS 'kk-vuot-nguong, nghi-that-thoat, can-han, huy-kiem-ke, thu-cong.';
