-- [2026-12-12 01:48 PM Johnny Chu - Chu Hoàng Anh] DATA-3-NEN — chú thích cột cho bảng nền (R-DB-5, SC-DATA-3); chỉ COMMENT, không đổi cấu trúc / dữ liệu.
-- id, tenant_id, created_at, updated_at theo quy ước chung nên không chú thích.

COMMENT ON COLUMN accounting_units.code IS 'Mã đơn vị hạch toán, duy nhất trong đơn vị.';
COMMENT ON COLUMN accounting_units.name IS 'Tên đơn vị hạch toán.';

COMMENT ON COLUMN api_keys.name IS 'Tên khoá do người tạo đặt, để nhận ra nơi dùng.';
COMMENT ON COLUMN api_keys.key_prefix IS 'Phần đầu của khoá, chỉ để hiển thị và đối chiếu (không đủ để dùng).';
COMMENT ON COLUMN api_keys.key_hash IS 'sha256 của khoá; khoá gốc không được lưu.';
COMMENT ON COLUMN api_keys.scopes IS 'Quyền của khoá (vd documents:write, reports:read).';
COMMENT ON COLUMN api_keys.last_used_at IS 'Lần dùng gần nhất.';
COMMENT ON COLUMN api_keys.revoked_at IS 'Lúc thu hồi; NULL = còn hiệu lực.';

COMMENT ON COLUMN audit_logs.actor IS 'Người thực hiện: user:<id> hoặc apikey:<id>.';
COMMENT ON COLUMN audit_logs.action IS 'Thao tác đã làm (mã hành động).';
COMMENT ON COLUMN audit_logs.object_type IS 'Loại đối tượng bị tác động.';
COMMENT ON COLUMN audit_logs.object_id IS 'Khoá của đối tượng bị tác động.';
COMMENT ON COLUMN audit_logs.before_data IS 'Giá trị trước thao tác.';
COMMENT ON COLUMN audit_logs.after_data IS 'Giá trị sau thao tác.';

COMMENT ON COLUMN branches.code IS 'Mã đơn vị / chi nhánh, duy nhất trong đơn vị.';
COMMENT ON COLUMN branches.accounting_unit_id IS 'Đơn vị hạch toán chứa chi nhánh (dùng chung giá vốn, xử lý nội bộ).';
COMMENT ON COLUMN branches.address IS 'Địa chỉ chi nhánh.';
COMMENT ON COLUMN branches.is_active IS 'Đang dùng.';
COMMENT ON COLUMN branches.phone IS 'Số điện thoại in trên chứng từ, báo cáo.';
COMMENT ON COLUMN branches.fax IS 'Số fax.';
COMMENT ON COLUMN branches.unit_level IS 'Cấp trong cây cơ cấu (1 = gốc).';
COMMENT ON COLUMN branches.sort_order IS 'Thứ tự hiển thị trong cùng nút cha.';
COMMENT ON COLUMN branches.created_by IS 'Người tạo.';
COMMENT ON COLUMN branches.updated_by IS 'Người sửa lần cuối.';

COMMENT ON COLUMN tenants.code IS 'Mã đơn vị sử dụng, duy nhất.';
COMMENT ON COLUMN tenants.name IS 'Tên công ty.';
COMMENT ON COLUMN tenants.tax_code IS 'Mã số thuế của công ty.';
COMMENT ON COLUMN tenants.address IS 'Địa chỉ công ty.';
COMMENT ON COLUMN tenants.phone IS 'Số điện thoại công ty.';
COMMENT ON COLUMN tenants.is_active IS 'Đơn vị đang hoạt động.';

COMMENT ON COLUMN users.email IS 'Email đăng nhập, duy nhất trong đơn vị.';
COMMENT ON COLUMN users.full_name IS 'Họ tên hiển thị.';
COMMENT ON COLUMN users.password_hash IS 'Mật khẩu đã băm (scrypt), không lưu mật khẩu gốc.';
COMMENT ON COLUMN users.is_active IS 'Tài khoản còn được đăng nhập.';
COMMENT ON COLUMN users.last_login_at IS 'Lần đăng nhập gần nhất.';

COMMENT ON COLUMN warehouses.code IS 'Mã kho, duy nhất trong đơn vị.';
COMMENT ON COLUMN warehouses.branch_id IS 'Chi nhánh sở hữu kho.';
COMMENT ON COLUMN warehouses.name IS 'Tên kho.';
COMMENT ON COLUMN warehouses.address IS 'Địa chỉ kho.';
COMMENT ON COLUMN warehouses.note IS 'Ghi chú.';
COMMENT ON COLUMN warehouses.created_by IS 'Người tạo.';
COMMENT ON COLUMN warehouses.updated_by IS 'Người sửa lần cuối.';

COMMENT ON COLUMN fiscal_periods.year IS 'Năm của kỳ.';
COMMENT ON COLUMN fiscal_periods.month IS 'Tháng của kỳ (1–12).';
COMMENT ON COLUMN fiscal_periods.start_date IS 'Ngày đầu kỳ.';
COMMENT ON COLUMN fiscal_periods.end_date IS 'Ngày cuối kỳ (cùng năm với ngày đầu).';

COMMENT ON COLUMN period_lock_events.period_id IS 'Kỳ được khoá / mở khoá.';
COMMENT ON COLUMN period_lock_events.branch_id IS 'Chi nhánh áp dụng; NULL = mọi chi nhánh.';
COMMENT ON COLUMN period_lock_events.doc_type IS 'Loại chứng từ áp dụng; * = mọi loại.';
COMMENT ON COLUMN period_lock_events.action IS 'lock = khoá, unlock = mở khoá.';
COMMENT ON COLUMN period_lock_events.reason IS 'Lý do khoá / mở khoá.';
COMMENT ON COLUMN period_lock_events.actor IS 'Người thực hiện (định danh).';
COMMENT ON COLUMN period_lock_events.actor_name IS 'Tên người thực hiện lúc đó.';

COMMENT ON COLUMN period_locks.period_id IS 'Kỳ đang khoá.';
COMMENT ON COLUMN period_locks.branch_id IS 'Chi nhánh bị khoá; NULL = mọi chi nhánh.';
COMMENT ON COLUMN period_locks.doc_type IS 'Loại chứng từ bị khoá; * = mọi loại.';
COMMENT ON COLUMN period_locks.locked_by IS 'Người khoá (định danh).';
COMMENT ON COLUMN period_locks.locked_at IS 'Lúc khoá.';
