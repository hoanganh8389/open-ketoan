-- [2026-12-04 10:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration người giữ thẻ CCDC / TSCĐ, sự kiện cấp phát / thu hồi (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 10:00 PM Nguyễn Văn Thủy] HD — NGƯỜI GIỮ CCDC / TSCĐ (docs/nghiep-vu/40 B5, Universal Item Master: custody):
-- Thẻ biết ai / bộ phận nào đang giữ, ở đâu. Cấp phát (issue) giao cho người giữ; thu hồi (recall) nhận lại, ghi tình trạng.
--   - Sự kiện ghi vào asset_events như điều chuyển / kiểm kê (lịch sử đủ, xoá được lần gần nhất). Không phát sinh bút toán (chỉ đổi người giữ).
--   - CCDC phân bổ hết giá trị vẫn theo dõi người giữ đến khi thu hồi / thanh lý. (đóng góp)
ALTER TABLE assets ADD COLUMN IF NOT EXISTS holder_employee_code text;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS holder_department_code text;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS holder_location text;
COMMENT ON COLUMN assets.holder_employee_code IS 'Nhân viên đang giữ (cấp phát gần nhất, 0206); trống = đang ở kho / chưa cấp phát';
COMMENT ON COLUMN assets.holder_department_code IS 'Bộ phận đang giữ (cấp phát gần nhất, 0206)';
COMMENT ON COLUMN assets.holder_location IS 'Vị trí đặt / sử dụng (cấp phát gần nhất, 0206)';
ALTER TABLE asset_events DROP CONSTRAINT IF EXISTS asset_events_kind_check;
ALTER TABLE asset_events ADD CONSTRAINT asset_events_kind_check CHECK (kind IN ('revaluation', 'transfer', 'audit', 'increase', 'decrease', 'issue', 'recall'));
