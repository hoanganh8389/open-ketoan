-- [2026-12-07 10:00 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration đổi tên mục đích mua MUA-CCDC (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 10:00 PM Nguyễn Văn Thủy] VD — ACC41: "Công cụ dụng cụ xuất dùng" ở nhóm Mua không qua kho đổi tên "Mua CCDC sử dụng ngay" cho rõ nghĩa.
--   Chỉ đổi TÊN khi còn đúng tên mặc định; không đổi mã, tài khoản, chứng từ đã lập.
UPDATE stock_purposes SET name = 'Mua CCDC sử dụng ngay'
 WHERE code = 'MUA-CCDC' AND name = 'Công cụ dụng cụ xuất dùng';
