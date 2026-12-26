-- [2026-12-26 07:16 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt migration 0277 đổi mã vai trò nền sang gạch dưới (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-26 07:16 PM Nguyễn Văn Thủy] HT12-CHUAN — mã vai trò nền theo chuẩn mã vai của lõi (chữ thường, số, gạch dưới) (đóng góp)
-- =============================================================================
-- 0277 Mã vai trò nền vitri-… → vitri_…
--   Lõi chỉ nhận mã vai dạng ^[a-z][a-z0-9_]{1,39}$ (bộ lọc dùng chung theo vai, mẫu bàn làm việc…);
--   modules/phan-quyen/vai-tro-nen.json đã đổi mã theo chuẩn này.
--   Theo ADR-0027 Phụ lục A: mã vai bất biến, gán vai chỉ thêm — nên
--     1. tạo vai mới mã vitri_… (cùng tên, loại, nền);
--     2. chép luật đang hiệu lực sang vai mới;
--     3. gán lại mọi dòng gán đang hiệu lực sang vai mới (giữ phạm vi, hiệu lực, người gán), thu hồi dòng cũ;
--     4. vai cũ vitri-… ngừng dùng (is_active = false), không xoá.
--   Đường lui: không cần (vai cũ còn nguyên, chỉ ngừng dùng).
-- =============================================================================
INSERT INTO tenant_roles (tenant_id, code, label, kind, base_role, created_by)
SELECT tenant_id, replace(code, '-', '_'), label, kind, base_role, 'migration:0277'
  FROM tenant_roles
 WHERE code LIKE 'vitri-%'
ON CONFLICT (tenant_id, code) DO NOTHING;

CREATE TEMP TABLE m0277 ON COMMIT DROP AS
SELECT o.id AS cu, n.id AS moi
  FROM tenant_roles o
  JOIN tenant_roles n ON n.tenant_id = o.tenant_id AND n.code = replace(o.code, '-', '_')
 WHERE o.code LIKE 'vitri-%';

INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, conditions, note, created_by)
SELECT r.tenant_id, m.moi, r.permission, r.effect, r.conditions, r.note, 'migration:0277'
  FROM tenant_role_rules r
  JOIN m0277 m ON m.cu = r.tenant_role_id
 WHERE r.removed_at IS NULL
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE g0277 ON COMMIT DROP AS
SELECT a.*, m.moi
  FROM user_role_assignments a
  JOIN m0277 m ON m.cu = a.tenant_role_id
 WHERE a.revoked_at IS NULL;

UPDATE user_role_assignments
   SET revoked_by = 'migration:0277', revoked_at = now(), revoke_reason = 'Đổi mã vai trò nền sang vitri_ (0277) — gán lại sang vai mới'
 WHERE id IN (SELECT id FROM g0277);

INSERT INTO user_role_assignments (tenant_id, user_id, role, scope_type, scope_id, purpose, valid_from, valid_to, reason,
                                   granted_by, granted_at, tenant_role_id, valid_from_at, valid_until, amount_max)
SELECT tenant_id, user_id, role, scope_type, scope_id, purpose, valid_from, valid_to, reason,
       granted_by, granted_at, moi, valid_from_at, valid_until, amount_max
  FROM g0277;

UPDATE tenant_roles
   SET is_active = false, version = version + 1, updated_by = 'migration:0277', updated_at = now()
 WHERE id IN (SELECT cu FROM m0277) AND is_active;
