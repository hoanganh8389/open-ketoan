-- [2026-12-24 05:50 PM khanhtd] PHASE-044 — B12 §9.4b: hồ sơ chỉ có tài khoản POS (WordPress, wp_sub) mà không có người dùng open-ketoan vẫn vào được "chờ khoá" / "đã khoá" khi nghỉ việc, ngừng dùng (đóng góp)
-- Đơn vị tạo tài khoản ở WordPress (account_source = wordpress) không có user_id; tài khoản thật là wp_sub. Ràng buộc 0032 chỉ nhận user_id nên tài khoản POS không được nhắc khoá.
ALTER TABLE employees DROP CONSTRAINT employees_account_exit_check;
ALTER TABLE employees ADD CONSTRAINT employees_account_exit_check CHECK (account_state NOT IN ('revoke', 'locked') OR user_id IS NOT NULL OR wp_sub IS NOT NULL);
COMMENT ON CONSTRAINT employees_account_exit_check ON employees IS 'Chờ khoá / đã khoá chỉ khi hồ sơ có tài khoản: người dùng open-ketoan (user_id) hoặc tài khoản POS WordPress (wp_sub). Cả hai giữ để truy vết.';
