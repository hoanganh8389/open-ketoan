-- [2026-11-29 09:30 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt GĐ9 (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9 tài liệu 30: kỳ hợp đồng có NGHIỆM THU (dịch vụ, vận chuyển, trưng bày, marketing) và ĐỐI SOÁT (sàn TMĐT,
-- hợp tác): nghiệm thu xong mới lập yêu cầu thanh toán; đối soát ghi doanh thu, phí sàn, khấu trừ, số còn thu của kỳ. Lưu lịch giữ nguyên theo số kỳ (đóng góp)
ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS accepted_at timestamptz;
ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS accepted_by text NOT NULL DEFAULT '';
ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS acceptance_note text NOT NULL DEFAULT '';
ALTER TABLE contract_schedules ADD COLUMN IF NOT EXISTS recon jsonb;
COMMENT ON COLUMN contract_schedules.accepted_at IS 'Lúc nghiệm thu kỳ (loại hợp đồng có nghiệm thu: phải nghiệm thu mới lập yêu cầu thanh toán).';
COMMENT ON COLUMN contract_schedules.accepted_by IS 'Người nghiệm thu kỳ.';
COMMENT ON COLUMN contract_schedules.acceptance_note IS 'Ghi chú / biên bản nghiệm thu kỳ.';
COMMENT ON COLUMN contract_schedules.recon IS 'Đối soát kỳ (sàn TMĐT, hợp tác): {revenue, fee, other, net, note, by, at} — net = doanh thu − phí − khấu trừ khác.';
