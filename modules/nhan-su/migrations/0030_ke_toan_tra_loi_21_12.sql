-- Nhân sự (module nhan-su, PHASE-044): cột cho các điểm kế toán trả lời ngày 21/12/2026.
--   A2: lệnh chi bị ngân hàng trả về một phần tách thành một lệnh đã chuyển và một lệnh bị trả; lệnh chi lại trỏ về lệnh bị trả.
--   A3: phần BH doanh nghiệp đóng của chi phí nhân viên luân chuyển ghi bằng lý do riêng.
--   A5: bảng chi cộng tác viên chọn lý do chi phí theo từng bảng.
-- [2026-12-21 08:05 PM khanhtd] PHASE-044 — kế toán trả lời 21/12: A2, A3, A5 (đóng góp)

ALTER TABLE payroll_cost_splits ADD COLUMN ins_amount numeric(18,2) NOT NULL DEFAULT 0;
ALTER TABLE payroll_cost_splits ADD CONSTRAINT payroll_cost_splits_ins_check CHECK (ins_amount >= 0 AND ins_amount <= amount);
COMMENT ON COLUMN payroll_cost_splits.ins_amount IS 'Phần BH doanh nghiệp đóng nằm trong amount, ghi sổ bằng lý do riêng. 0 = không có, hoặc dòng lập trước khi có cột này.';

ALTER TABLE payroll_orders ADD COLUMN split_from bigint REFERENCES payroll_orders(id);
COMMENT ON COLUMN payroll_orders.split_from IS 'Lệnh gốc khi ngân hàng chỉ trả về một phần: lệnh này giữ những người bị trả về, lệnh gốc giữ những người đã nhận tiền. Trống = lệnh không tách.';
ALTER TABLE payroll_orders ADD COLUMN retry_of bigint REFERENCES payroll_orders(id);
COMMENT ON COLUMN payroll_orders.retry_of IS 'Lệnh bị ngân hàng trả về mà lệnh này chi lại; chỉ chi cho người thuộc lệnh đó. Trống = lệnh chi thường.';

ALTER TABLE payroll_runs ADD COLUMN reason_code text;
COMMENT ON COLUMN payroll_runs.reason_code IS 'Lý do chi phí (loại journal) người lập chọn cho bảng chi cộng tác viên. Trống = dùng cài đặt bizcity.nhan_su.reason_contractor. Bảng loại khác không dùng.';
