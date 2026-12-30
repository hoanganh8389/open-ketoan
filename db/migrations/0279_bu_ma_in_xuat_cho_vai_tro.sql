-- [2026-12-29 06:29 PM Johnny Chu - Chu Hoàng Anh] VFER-G4 — duyệt migration 0279 bù mã In / Xuất Excel cho vai trò đang có quyền xem (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-29 06:29 PM Nguyễn Văn Thủy] VFER-G4 — nút In / Xuất Excel theo mã riêng của màn (đóng góp)
-- =============================================================================
-- 0279 Bù mã In / Xuất Excel mới tách cho vai trò của đơn vị
--   Trước đây màn chưa khai mã In / Xuất → ai xem được màn là in / xuất được. Nay mỗi màn có mã riêng
--   (impliedBy documents:read; vai trò nền vai-tro-nen.json đã kèm). Vai trò đơn vị tự tạo cấp quyền xem
--   theo mã phân hệ (không qua documents:read) sẽ MẤT nút đang dùng → bù: vai trò nào có luật Cho quyền xem
--   tương ứng (còn hiệu lực) thì thêm luật Cho mã In / Xuất, trừ khi vai trò đã có luật bất kỳ (Cho / Cấm) cho mã đó.
--   Chỉ thêm, không sửa / xoá luật nào. Đường lui: xoá luật created_by = 'migration:0279'.
-- =============================================================================
WITH cap(doc, moi) AS (VALUES
  ('kho:transfer-read', 'kho:transfer-print'), ('kho:transfer-read', 'kho:transfer-export'),
  ('mua-hang:document-read', 'mua-hang:document-print'), ('mua-hang:document-read', 'mua-hang:document-export'),
  ('mua-hang:supplier-invoice-read', 'mua-hang:supplier-invoice-print'), ('mua-hang:supplier-invoice-read', 'mua-hang:supplier-invoice-export'),
  ('mua-hang:invoice-match-read', 'mua-hang:invoice-match-print'), ('mua-hang:invoice-match-read', 'mua-hang:invoice-match-export'),
  ('mua-hang:credit-limit-read', 'mua-hang:credit-limit-print'),
  ('mua-hang:max-stock-request-read', 'mua-hang:max-stock-request-print'), ('mua-hang:max-stock-request-read', 'mua-hang:max-stock-request-export'),
  ('mua-hang:max-stock-read', 'mua-hang:max-stock-print'), ('mua-hang:max-stock-read', 'mua-hang:max-stock-export'),
  ('mua-hang:contract-read', 'mua-hang:purchase-price-list-print'), ('mua-hang:contract-read', 'mua-hang:purchase-price-list-export'),
  ('mua-hang:store-transfer-read', 'mua-hang:store-transfer-print'), ('mua-hang:store-transfer-read', 'mua-hang:store-transfer-export'),
  ('mua-hang:lot-expiry-read', 'mua-hang:lot-expiry-print'),
  ('mua-hang:order-match-read', 'mua-hang:order-match-print'), ('mua-hang:order-match-read', 'mua-hang:order-match-export')
)
INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, conditions, note, created_by)
SELECT DISTINCT r.tenant_id, r.tenant_role_id, c.moi, 'allow', r.conditions, 'Bù mã In / Xuất tách từ quyền xem ' || c.doc, 'migration:0279'
  FROM tenant_role_rules r
  JOIN cap c ON c.doc = r.permission
 WHERE r.effect = 'allow' AND r.removed_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM tenant_role_rules x
                    WHERE x.tenant_role_id = r.tenant_role_id AND x.permission = c.moi AND x.removed_at IS NULL);
