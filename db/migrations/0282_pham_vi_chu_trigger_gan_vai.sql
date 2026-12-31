-- [2027-01-01 02:13 AM Johnny Chu - Chu Hoàng Anh] HT — duyệt migration 0282 trigger chặn xoá / ngừng đơn vị so phạm vi bằng chữ (chủ dự án duyệt 2027-01-01, "đồng ý cách a")
-- [2027-01-01 02:13 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 L-347 — lõi 0043 đổi user_role_assignments.scope_id thành text: trigger so phạm vi bằng chữ
-- =============================================================================
-- 0282 Trigger chặn xoá / ngừng dùng đơn vị còn lần gán vai trò theo đơn vị (0174) so phạm vi bằng chữ
--   Lõi Open Backend 0.9.19, migration 0043: user_role_assignments.scope_id đổi bigint → text (id đơn vị của cây có thể là ULID chữ).
--   Hàm trigger của 0174 so `a.scope_id = OLD.id` (OLD.id là bigint) ⇒ sau 0043 mỗi lần xoá / ngừng dùng đơn vị báo
--   "operator does not exist: text = bigint" (L-347 của lõi). Migration 0174 đã phát hành không sửa được (R-DB-14) ⇒ định nghĩa lại ở đây.
--   Thân hàm giữ y hệt bản 0174, chỉ đổi phép so thành `a.scope_id::text = OLD.id::text`: đúng cả khi scope_id còn bigint
--   (lõi 0.9.18) lẫn khi đã là text (lõi 0.9.19), nên thứ tự với lõi 0043 không quan trọng. Trigger branches_assignment_guard giữ nguyên.
--   Hàm cùng khuôn của 0150 (bizcity_org_units_assignment_guard) đã bị 0174 xoá cùng bảng org_units ⇒ không dựng lại.
--   Đường lui: chạy lại thân hàm của 0174 — chỉ đúng khi scope_id còn bigint.
-- =============================================================================

CREATE OR REPLACE FUNCTION bizcity_branches_assignment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE nguoi text;
BEGIN
  IF TG_OP = 'UPDATE' AND NOT (OLD.is_active AND NOT NEW.is_active) THEN RETURN NEW; END IF;
  SELECT string_agg(DISTINCT u.email, ', ') INTO nguoi
    FROM user_role_assignments a JOIN users u ON u.id = a.user_id AND u.tenant_id = a.tenant_id
   WHERE a.tenant_id = OLD.tenant_id AND a.scope_type = 'org_unit' AND a.scope_id::text = OLD.id::text AND a.revoked_at IS NULL
     AND (a.valid_to IS NULL OR a.valid_to >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date);
  IF nguoi IS NOT NULL THEN
    RAISE EXCEPTION 'Đơn vị % đang có lần gán vai trò theo đơn vị còn hiệu lực (%): thu hồi lần gán ở HT12 trước khi xoá / ngừng dùng', OLD.code, nguoi;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
COMMENT ON FUNCTION bizcity_branches_assignment_guard() IS 'Chặn xoá / ngừng dùng đơn vị còn lần gán vai trò theo đơn vị đang hiệu lực (0174); so phạm vi bằng chữ từ 0282 (lõi 0043 đổi scope_id thành text).';
