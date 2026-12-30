-- [2026-12-26 02:20 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt migration 0276 bỏ vai trò hệ thống đời đầu (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — chỉ Chủ đơn vị là vai trò hệ thống; mọi người khác nhận quyền qua vai trò nền / biến thể (đóng góp)
-- =============================================================================
-- 0276 Bỏ vai trò hệ thống đời đầu: Kế toán trưởng, Kế toán, Người xem, Nhà phát triển, Kiểm soát.
--   Tệp quyền (modules/phan-quyen/permissions) không còn trường roles — các vai trò này không còn quyền module nào.
--   Tài khoản đang giữ chuyển về tư cách thành viên (staff); vai trò thật giao ở HT12 bằng vai trò nền (vai-tro-nen.json).
--   Không đụng Chủ đơn vị (owner). Không xoá dòng gán nào.
--   Đường lui: không có (vai trò cũ không còn quyền module để trả về).
-- =============================================================================
UPDATE users SET role = 'staff'
 WHERE role IN ('chief_accountant', 'accountant', 'viewer', 'developer', 'auditor');
