-- [2026-12-05 10:18 PM Johnny Chu - Chu Hoàng Anh] SUPPLIER-ITEMS-RLS — #924: supplier_items (0204) có tenant_id nhưng thiếu RLS ⇒ chẩn đoán TENANT_ISOLATION đỏ, /health/ready NOT_READY.
--   Thêm đúng khuôn các bảng cùng loại (0189, 0197): bật + ép RLS, chính sách tenant_isolation theo bizcity_tenant_visible, quyền cho vai ketoan_app.
--   Không sửa 0204 (đã khoá băm khi phát hành). Hàm bizcity_is_provisional_code / bizcity_provisional_code của 0204 đọc supplier_items theo tenant truyền vào — chạy trong giao dịch có ngữ cảnh đơn vị như mọi bảng khác.
ALTER TABLE supplier_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON supplier_items;
CREATE POLICY tenant_isolation ON supplier_items USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE ON supplier_items TO ketoan_app;
    GRANT USAGE ON SEQUENCE supplier_items_id_seq TO ketoan_app;
  END IF;
END
$$;
