-- [2026-12-30 09:19 AM khanhtd] PHASE-044 — mã công G làm theo giờ: ghi số giờ làm, công = giờ ÷ giờ làm việc / ngày; dưới nửa ngày không còn phải ghi nghỉ / vắng (chủ đơn vị chốt 30/12/2026) (đóng góp)

ALTER TABLE timesheet_days DROP CONSTRAINT timesheet_days_code_check;
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_code_check CHECK (code IN ('X', 'X/2', 'P', 'L', 'R', 'HT', 'RO', 'Ô', 'TS', 'V', 'N', 'NB', 'G'));
ALTER TABLE timesheet_days ADD COLUMN work_hours numeric(5,2) NOT NULL DEFAULT 0 CHECK (work_hours >= 0 AND work_hours <= 24);
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_work_hours_g_check CHECK ((code = 'G') = (work_hours > 0));
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_g_half_check CHECK (code <> 'G' OR half_code IS NULL);
COMMENT ON COLUMN timesheet_days.work_hours IS 'Giờ làm của ngày mã G (làm theo giờ, vd 3 giờ); công hưởng lương = giờ ÷ giờ làm việc / ngày, tối đa 1. Mã khác = 0.';
COMMENT ON COLUMN timesheet_days.code IS 'Mã công: X làm đủ ca, X/2 nửa ca, G làm theo giờ (kèm work_hours), P phép năm, L lễ tết, R việc riêng có lương, HT hỗ trợ cửa hàng khác, RO không lương, Ô ốm, TS thai sản, V vắng, N nghỉ hằng tuần, NB nghỉ bù.';
