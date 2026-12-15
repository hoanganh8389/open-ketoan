-- [2026-12-07 01:40 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration lý do xuất kho Thanh lý CCDC / tài sản (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 01:40 PM Nguyễn Văn Thủy] VD — THANH LÝ CÓ PHIẾU XUẤT KHO (tài liệu 44 §5 câu 9, kế toán chốt 07/12/2026):
--   Thanh lý CCDC / tài sản lập phiếu xuất kho KHO09, chọn lý do "Thanh lý CCDC / tài sản" (Nợ 8111 / Có TK kho theo giá vốn).
--   Thêm mục hệ thống vào danh mục Mục đích nhập xuất cho đơn vị đã có danh mục và có TK 8111 chi tiết; sửa TK được ở danh mục.
INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active, sort_order, updated_by)
SELECT a.tenant_id, 'THANH-LY', 'Thanh lý CCDC / tài sản', 'decrease', '8111', true, 900, 'migration:0218'
  FROM accounts a
 WHERE a.code = '8111' AND a.is_posting
   AND EXISTS (SELECT 1 FROM stock_purposes s WHERE s.tenant_id = a.tenant_id)
ON CONFLICT (tenant_id, code) DO NOTHING;
