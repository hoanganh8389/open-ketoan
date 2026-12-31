-- [2026-12-29 04:27 PM khanhtd] PHASE-044 — đơn làm thêm: người duyệt chọn tính tiền theo giờ hoặc tính nghỉ bù; đơn Nghỉ bù (NB) trừ quỹ giờ nghỉ bù (chủ đơn vị chốt 29/12/2026) (đóng góp)
-- Quỹ nghỉ bù không có bảng riêng: số dư = giờ nghỉ bù của đơn làm thêm đã duyệt chọn nghỉ bù − giờ của đơn Nghỉ bù đang chờ duyệt / đã duyệt.

ALTER TABLE leave_requests DROP CONSTRAINT leave_requests_kind_check;
ALTER TABLE leave_requests ADD CONSTRAINT leave_requests_kind_check CHECK (kind IN ('annual', 'paid', 'unpaid', 'sick', 'maternity', 'support', 'ot', 'forgot_punch', 'comp'));
COMMENT ON COLUMN leave_requests.kind IS 'annual phép năm (P), paid việc riêng có lương (R), unpaid không lương (RO), sick ốm có chứng từ (Ô), maternity thai sản (TS), support hỗ trợ cửa hàng khác (HT), ot làm thêm giờ, forgot_punch quên chấm công (X), comp nghỉ bù (NB).';

ALTER TABLE leave_requests ADD COLUMN ot_mode text CHECK (ot_mode IS NULL OR (kind = 'ot' AND ot_mode IN ('pay', 'comp')));
COMMENT ON COLUMN leave_requests.ot_mode IS 'Chỉ đơn làm thêm, người duyệt chọn khi duyệt: pay = tính tiền theo giờ (cộng vào giờ làm thêm của bảng công); comp = tính nghỉ bù (không cộng vào bảng công, không trả tiền; cộng giờ nghỉ bù vào quỹ). Trống = chưa duyệt.';
ALTER TABLE leave_requests ADD COLUMN comp_hours numeric(7,2) NOT NULL DEFAULT 0 CHECK (comp_hours >= 0);
COMMENT ON COLUMN leave_requests.comp_hours IS 'Giờ nghỉ bù: đơn làm thêm chọn nghỉ bù = giờ làm thêm × tỷ lệ đổi lúc duyệt (bizcity.nhan_su.comp_ratio); đơn Nghỉ bù = giờ trừ khỏi quỹ (số ngày đi làm × giờ làm việc / ngày).';
ALTER TABLE leave_requests ADD CONSTRAINT leave_requests_comp_source_check CHECK (comp_hours = 0 OR ot_mode = 'comp' OR kind = 'comp');
CREATE INDEX leave_requests_comp_idx ON leave_requests (tenant_id, employee_id) WHERE kind = 'comp' OR ot_mode = 'comp';

ALTER TABLE timesheet_days DROP CONSTRAINT timesheet_days_code_check;
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_code_check CHECK (code IN ('X', 'X/2', 'P', 'L', 'R', 'HT', 'RO', 'Ô', 'TS', 'V', 'N', 'NB'));
ALTER TABLE timesheet_days DROP CONSTRAINT timesheet_days_half_code_check;
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_half_code_check CHECK (half_code IS NULL OR half_code IN ('X', 'P', 'R', 'HT', 'RO', 'Ô', 'V', 'NB'));
COMMENT ON COLUMN timesheet_days.code IS 'Mã công: X làm đủ ca, X/2 nửa ca, P phép năm, L lễ tết, R việc riêng có lương, HT hỗ trợ cửa hàng khác, RO không lương, Ô ốm, TS thai sản, V vắng, N nghỉ hằng tuần, NB nghỉ bù (hưởng lương, trừ quỹ nghỉ bù).';
