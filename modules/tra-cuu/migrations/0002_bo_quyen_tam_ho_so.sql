-- [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] BL-05 — gỡ vá tạm của 0001: lõi 0.9.17 gắn việc vào thực thể của module qua storage.module (L-252, open-silk #1022),
--   vai trò API không cần đọc thẳng bảng ho_so nữa. Chạy bằng vai trò mod_tra_cuu_owner trong schema mod_tra_cuu (người cấp quyền ở 0001).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    REVOKE SELECT (id, tenant_id) ON ho_so FROM ketoan_app;
    REVOKE USAGE ON SCHEMA mod_tra_cuu FROM ketoan_app;
  END IF;
END $$;
