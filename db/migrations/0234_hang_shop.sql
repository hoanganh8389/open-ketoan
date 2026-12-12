-- [2026-12-11 08:00 AM kiennt] NT-DM-023 — HẠNG SHOP VÀ TRỌNG SỐ PHÂN BỔ CHI PHÍ (docs/nghiem-thu/danh-muc/NT-DM-023-hang-shop-he-so-chi-phi.md) (đóng góp)
--   Dữ liệu gốc để chia chi phí chung của HO / chi nhánh xuống shop: chi phí chuẩn = tổng chi phí ÷ Σ trọng số shop; shop nhận chuẩn × trọng số.
--   - shop_tiers: hạng shop do người dùng tự khai (không tạo sẵn), mỗi hạng một trọng số > 0. Giá trị hiện hành, không ngày hiệu lực
--     (lần chạy phân bổ sau này tự chụp hạng / trọng số đã dùng). Đổi ghi nhật ký kiểm toán.
--   - branches.shop_tier_id: hạng của đơn vị loại Cửa hàng; NULL = không hạng, trọng số 1.
--   - branches.no_cost_allocation: đơn vị không nhận phân bổ chi phí chung (vd bộ phận online khai loại Cửa hàng).
--   Chỉ thêm bảng / cột; không đổi dữ liệu cũ. Đường lui: ALTER TABLE branches DROP COLUMN shop_tier_id, DROP COLUMN no_cost_allocation; DROP TABLE shop_tiers.

CREATE TABLE IF NOT EXISTS shop_tiers (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id   bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code        text   NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{1,32}$'),
  name        text   NOT NULL CHECK (length(btrim(name)) > 0),
  weight      numeric(8,3) NOT NULL CHECK (weight > 0),
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  note        text   NOT NULL DEFAULT '',
  created_by  text   NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text   NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS shop_tiers_code_uq ON shop_tiers (tenant_id, lower(code));
COMMENT ON TABLE  shop_tiers IS 'Hạng shop và trọng số phân bổ chi phí chung (0234, NT-DM-023). Tự khai, không tạo sẵn.';
COMMENT ON COLUMN shop_tiers.id         IS 'Khoá hạng';
COMMENT ON COLUMN shop_tiers.tenant_id  IS 'Đơn vị';
COMMENT ON COLUMN shop_tiers.code       IS 'Mã hạng (không trùng, không phân biệt hoa thường)';
COMMENT ON COLUMN shop_tiers.name       IS 'Tên hạng';
COMMENT ON COLUMN shop_tiers.weight     IS 'Trọng số phân bổ (> 0, 3 số lẻ). Shop không hạng = 1';
COMMENT ON COLUMN shop_tiers.sort_order IS 'Thứ tự hiển thị';
COMMENT ON COLUMN shop_tiers.is_active  IS 'Đang dùng (ngừng được khi không còn shop mang hạng)';
COMMENT ON COLUMN shop_tiers.note       IS 'Ghi chú';
COMMENT ON COLUMN shop_tiers.created_by IS 'Người tạo';
COMMENT ON COLUMN shop_tiers.created_at IS 'Lúc tạo';
COMMENT ON COLUMN shop_tiers.updated_by IS 'Người sửa gần nhất';
COMMENT ON COLUMN shop_tiers.updated_at IS 'Lúc sửa gần nhất';

ALTER TABLE branches ADD COLUMN IF NOT EXISTS shop_tier_id bigint REFERENCES shop_tiers(id) ON DELETE RESTRICT;
ALTER TABLE branches ADD COLUMN IF NOT EXISTS no_cost_allocation boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS branches_shop_tier_idx ON branches (tenant_id, shop_tier_id) WHERE shop_tier_id IS NOT NULL;
COMMENT ON COLUMN branches.shop_tier_id       IS 'Hạng shop (0234, NT-DM-023) của đơn vị loại Cửa hàng; NULL = không hạng, trọng số 1.';
COMMENT ON COLUMN branches.no_cost_allocation IS 'Không nhận phân bổ chi phí chung (0234, NT-DM-023), vd bộ phận online khai loại Cửa hàng.';

ALTER TABLE shop_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_tiers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON shop_tiers;
CREATE POLICY tenant_isolation ON shop_tiers USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON shop_tiers TO ketoan_app;
    GRANT USAGE ON SEQUENCE shop_tiers_id_seq TO ketoan_app;
  END IF;
END
$$;
