-- [2026-12-14 11:32 PM Johnny Chu - Chu Hoàng Anh] NT-DM-026 — duyệt migration 0246 cột Khai thuế của mặt hàng và cột declare_tax ở khung nhìn bizcity_read.products (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô "Khai thuế" trên mặt hàng (tích = khai thuế, bỏ tích = không khai thuế) (đóng góp)
-- =============================================================================
-- 0246 Khai thuế trên mặt hàng.
--   products.declare_tax: mặt hàng thuộc diện Khai thuế (true) hay Không khai thuế (false). Người dùng tích / bỏ tích ở DM10
--   (form mặt hàng, Nhập Excel). Mặc định true: mọi mặt hàng đang có và mặt hàng mới giữ hành vi cũ (có hoá đơn, kê khai GTGT).
--   Mã tận cùng Z (Nội bộ, send_to_tax = false theo 0111) luôn Không khai thuế: trigger ép false; đổi mã từ Z sang mã thường
--   thì trở lại Khai thuế.
--   Dùng ở máy bán (chốt NT-DM-026 14/12): dòng bán mặt hàng Không khai thuế đi bill Z (không lên hoá đơn điện tử → không vào
--   tờ khai 01/GTGT vì tờ khai lấy từ sổ hoá đơn), vẫn ghi doanh thu, giá vốn, tồn kho. Máy bán đọc qua bizcity_read.products.
--   Không đổi send_to_tax (mã Z / quà 0đ / phiếu mua giữ nghĩa cũ), không chạm sổ, không đổi định khoản.
--   bizcity_read.products thêm một cột ở CUỐI (khuôn 0102 / 0194: security_invoker, giữ thứ tự cột cũ).
--   Không tự cập nhật products.updated_at (dữ liệu cũ không đổi giá trị).
-- =============================================================================

ALTER TABLE products ADD COLUMN IF NOT EXISTS declare_tax boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN products.declare_tax IS
  'Khai thuế: true = mặt hàng thuộc diện khai thuế (có hoá đơn, kê khai GTGT); false = không khai thuế. Mặc định true. Mã đuôi Z (send_to_tax = false) luôn false (0246).';

CREATE OR REPLACE FUNCTION bizcity_products_declare_tax_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW.send_to_tax THEN
    NEW.declare_tax := false;
  ELSIF TG_OP = 'UPDATE' AND NOT OLD.send_to_tax AND NEW.declare_tax IS NOT DISTINCT FROM OLD.declare_tax THEN
    -- Đổi mã từ Z (không gửi thuế) sang mã thường: trở lại mặc định Khai thuế.
    NEW.declare_tax := true;
  END IF;
  RETURN NEW;
END $$;
COMMENT ON FUNCTION bizcity_products_declare_tax_guard() IS 'Mặt hàng không gửi lên thuế (mã đuôi Z, Nội bộ) thì declare_tax luôn false (0246).';

-- Trigger BEFORE chạy theo thứ tự tên: products_variant_fill (suy send_to_tax theo mã, 0111) và products_zz_send_to_tax (0093) chạy trước.
DROP TRIGGER IF EXISTS products_zzz_declare_tax ON products;
CREATE TRIGGER products_zzz_declare_tax BEFORE INSERT OR UPDATE OF sku, variant_code, send_to_tax, declare_tax ON products
  FOR EACH ROW EXECUTE FUNCTION bizcity_products_declare_tax_guard();

-- Dữ liệu đang có: hàng không gửi thuế (mã đuôi Z) là Không khai thuế; mặt hàng khác giữ mặc định Khai thuế.
UPDATE products SET declare_tax = false WHERE declare_tax AND NOT send_to_tax;

CREATE OR REPLACE VIEW bizcity_read.products WITH (security_invoker = true) AS
SELECT tenant_id, sku, parent_sku, name, unit, barcode, group_code, type_code, brand_code, industry_code,
       tax_out_code, tax_in_code, is_active, no_sale, track_identifier, description, image_url, weight_kg, origin, updated_at, item_id,
       variant_code, send_to_tax,
       shelf_life_value, shelf_life_unit, shelf_life_basis,
       declare_tax
  FROM public.products;

COMMENT ON COLUMN bizcity_read.products.declare_tax IS 'Khai thuế: false = dòng bán đi bill Z, không lên hoá đơn điện tử / tờ khai GTGT; vẫn doanh thu, giá vốn, tồn. Mã đuôi Z luôn false (0246).';
