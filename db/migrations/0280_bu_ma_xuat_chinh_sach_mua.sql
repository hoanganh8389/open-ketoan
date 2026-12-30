-- [2026-12-29 06:41 PM Johnny Chu - Chu Hoàng Anh] VFER-G4 — duyệt migration 0280 bù mã Xuất Excel chính sách mua cho vai trò đang có quyền xem (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-29 06:41 PM Nguyễn Văn Thủy] VFER-G4 — nút Xuất Excel MH04 theo mã riêng (đóng góp)
-- =============================================================================
-- 0280 Bù mã mua-hang:policy-export (cùng lý do 0279): vai trò có luật Cho mua-hang:policy-read còn hiệu lực
--   mà chưa có luật nào cho mã mới → thêm luật Cho. Chỉ thêm. Đường lui: xoá luật created_by = 'migration:0280'.
-- =============================================================================
INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, conditions, note, created_by)
SELECT DISTINCT r.tenant_id, r.tenant_role_id, 'mua-hang:policy-export', 'allow', r.conditions, 'Bù mã Xuất tách từ quyền xem mua-hang:policy-read', 'migration:0280'
  FROM tenant_role_rules r
 WHERE r.permission = 'mua-hang:policy-read' AND r.effect = 'allow' AND r.removed_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM tenant_role_rules x
                    WHERE x.tenant_role_id = r.tenant_role_id AND x.permission = 'mua-hang:policy-export' AND x.removed_at IS NULL);
