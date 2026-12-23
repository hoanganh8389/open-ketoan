-- Nhân sự (module nhan-su, PHASE-044, NT-NS-017): nghỉ việc thì thu hồi quyền và khoá tài khoản. Hồ sơ, mã nhân viên và người dùng đã gắn
-- (user_id) giữ nguyên để truy vết — không xoá, không gỡ liên kết. Module không gọi lệnh của lõi: màn của người có users:write thu hồi vai,
-- khoá người dùng ở lõi rồi ghi kết quả về hồ sơ.
-- [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: account_state thêm revoke / locked; account_revoke_from, account_locked_at, account_locked_by (đóng góp)

ALTER TABLE employees DROP CONSTRAINT employees_account_state_check;
ALTER TABLE employees ADD CONSTRAINT employees_account_state_check CHECK (account_state IN ('none', 'pending', 'active', 'revoke', 'locked'));
ALTER TABLE employees ADD COLUMN account_revoke_from date;
ALTER TABLE employees ADD COLUMN account_locked_at timestamptz;
ALTER TABLE employees ADD COLUMN account_locked_by text;
ALTER TABLE employees ADD CONSTRAINT employees_account_exit_check CHECK (account_state NOT IN ('revoke', 'locked') OR user_id IS NOT NULL);
ALTER TABLE employees ADD CONSTRAINT employees_account_locked_check CHECK (account_state <> 'locked' OR account_locked_at IS NOT NULL);
CREATE INDEX employees_account_revoke_ix ON employees (tenant_id, account_revoke_from) WHERE account_state = 'revoke';
COMMENT ON COLUMN employees.account_state IS 'none: không cấp tài khoản · pending: chờ người có quyền phân quyền cấp (tạo tài khoản / gán vai theo chức vụ, nơi làm việc mới) · active: đã cấp đúng chức vụ và nơi làm việc đang ghi · revoke: đã duyệt nghỉ việc / ngừng dùng hồ sơ, chờ người có quyền phân quyền thu hồi vai và khoá người dùng · locked: đã thu hồi vai và khoá người dùng (user_id giữ để truy vết).';
COMMENT ON COLUMN employees.account_revoke_from IS 'Ngày phải khoá tài khoản: ngày sau ngày làm việc cuối của hồ sơ nghỉ việc đã duyệt, hoặc ngày ngừng dùng hồ sơ. Từ ngày này tài khoản chưa khoá hiện ở Việc cần làm.';
COMMENT ON COLUMN employees.account_locked_at IS 'Lúc ghi đã thu hồi vai và khoá người dùng ở lõi. Dùng lại hồ sơ rồi cấp lại thì xoá.';
COMMENT ON COLUMN employees.account_locked_by IS 'Người thu hồi và khoá (người có users:write).';
