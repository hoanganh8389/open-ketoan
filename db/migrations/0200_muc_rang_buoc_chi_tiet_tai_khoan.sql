-- [2026-12-03 05:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration mức ràng buộc chi tiết tài khoản (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — MỨC RÀNG BUỘC "THEO DÕI CHI TIẾT THEO" CỦA TÀI KHOẢN: trước đây tích chiều nào là chiều đó bắt buộc;
-- phiếu thu / chi chỉ cần vài chiều nên bị chặn vì chiều không dùng. Nay mỗi chiều đã tích có mức (khai ở Danh mục › Hệ thống tài khoản):
--   bat_buoc (mặc định — không khai = như cũ), mot_trong (ít nhất một trong nhóm), tuy_chon (hiện ô, không chặn).
-- Chỉ lưu chiều KHÁC mặc định: {"department":"mot_trong","contract":"mot_trong","capitalSource":"tuy_chon"}. Logic ở
-- packages/accounting-contracts/src/quy-tac/chi-tiet-tai-khoan.ts (dùng chung máy chủ + màn nhập) (đóng góp)

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS detail_rule jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN accounts.detail_rule IS
  'Mức ràng buộc từng chiều "theo dõi chi tiết" đã tích: {<chiều>: mot_trong | tuy_chon}; chiều không có khoá = bắt buộc. Chiều: costItem, department, contract, employee, case, project, capitalSource, cashItem.';
