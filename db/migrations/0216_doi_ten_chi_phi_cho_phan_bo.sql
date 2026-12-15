-- [2026-12-07 09:30 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration đổi tên hiển thị "chi phí trả trước" → "chi phí chờ phân bổ" (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 09:30 PM Nguyễn Văn Thủy] VD — tab Test: thẻ CCDC / nhóm loại hàng gọi "chi phí chờ phân bổ" thay "chi phí trả trước" ở màn và báo cáo.
--   Chỉ đổi TÊN danh mục thẻ tài sản và loại hàng (dữ liệu khai); không đổi mã, không đổi tên tài khoản 242 và chỉ tiêu báo cáo tài chính theo chế độ.
UPDATE asset_categories SET name = replace(replace(name, 'Chi phí trả trước', 'Chi phí chờ phân bổ'), 'chi phí trả trước', 'chi phí chờ phân bổ')
 WHERE name ILIKE '%chi phí trả trước%';
UPDATE item_classes SET name = replace(replace(replace(replace(name, 'CHI PHÍ TRẢ TRƯỚC', 'CHI PHÍ CHỜ PHÂN BỔ'), 'Chi phí trả trước', 'Chi phí chờ phân bổ'), 'CP trả trước', 'CP chờ phân bổ'), 'chi phí trả trước', 'chi phí chờ phân bổ')
 WHERE name ILIKE '%trả trước%' OR name ILIKE '%TRẢ TRƯỚC%';
