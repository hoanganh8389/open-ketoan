-- [2026-12-14 05:40 PM Johnny Chu - Chu Hoàng Anh] UXMH — duyệt migration 0244 liên kết kỳ thanh toán hợp đồng với thẻ chi phí chờ phân bổ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-14 05:40 PM Nguyễn Văn Thủy] UXMH — CHI PHÍ CHỜ PHÂN BỔ THEO HỢP ĐỒNG (tài liệu docs/nghiep-vu/56, M01): kỳ thanh toán của hợp đồng thuê
-- (contract_schedules) có mốc sử dụng dịch vụ có cấu trúc, và thẻ chi phí chờ phân bổ (assets kind prepaid) ghi bền kỳ thanh toán nó thuộc về.
--   Định danh kỳ = (mã hợp đồng, số kỳ): lưu lại lịch thanh toán thì xoá rồi tạo lại dòng nhưng giữ số kỳ (như nghiệm thu / đối soát), nên thẻ trỏ
--   theo số kỳ, không theo id dòng. Mỗi thẻ thuộc tối đa một kỳ; một kỳ có thể có nhiều thẻ (nhiều dòng nguồn khác nhau).
--   Chỉ thêm cột (expand), cột NULL = thẻ / kỳ cũ chưa liên kết, giữ nguyên dữ liệu. Chạy lại được. (đóng góp)

ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS service_from date;
ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS service_to date;
COMMENT ON COLUMN contract_schedules.service_from IS 'Kỳ thanh toán: dịch vụ sử dụng từ ngày (thuê nhà, bảo hiểm…) — mốc bắt đầu phân bổ chi phí của thẻ lập từ kỳ (0244).';
COMMENT ON COLUMN contract_schedules.service_to IS 'Kỳ thanh toán: dịch vụ sử dụng đến ngày — cùng service_from cho số tháng phân bổ của thẻ (0244).';

ALTER TABLE assets ADD COLUMN IF NOT EXISTS contract_seq integer;
COMMENT ON COLUMN assets.contract_seq IS 'Thẻ chi phí chờ phân bổ lập từ kỳ thanh toán: số kỳ trong lịch thanh toán của hợp đồng assets.contract_code; NULL = chưa liên kết kỳ (0244).';
CREATE INDEX IF NOT EXISTS assets_contract_seq_idx ON assets (tenant_id, contract_code, contract_seq) WHERE contract_seq IS NOT NULL;
