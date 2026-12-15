-- [2026-12-04 06:22 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration mục đích mua nhập kho lấy TK theo loại kho (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 06:22 PM Nguyễn Văn Thủy] HD — MỤC ĐÍCH MUA VÀO CÓ NHẬP KHO KHÔNG MANG TÀI KHOẢN:
-- Hàng nhập kho ghi Nợ TK theo loại kho của kho nhập (DM18) — cùng nguồn với giá vốn khi xuất, đối chiếu tồn kho ↔ sổ cái không lệch.
-- Nguyên vật liệu / CCDC nhập kho cần TK 152 / 153 thì khai ở loại kho của kho đó (ví dụ kho vật tư → 1532), không khai ở mục đích.
-- 0201 gieo MUA-VT (1532) và MUA-CCDC-KHO (1531) có TK → xoá TK để không còn hai nguồn mâu thuẫn. (đóng góp)
UPDATE stock_purposes SET account_code = NULL, updated_at = now()
 WHERE direction = 'purchase' AND to_stock AND account_code IS NOT NULL;
