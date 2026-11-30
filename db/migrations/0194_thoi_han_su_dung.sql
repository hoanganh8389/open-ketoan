-- [2026-11-30 11:17 AM kiennt] NT-DM-020 — THỜI HẠN SỬ DỤNG của mặt hàng: số + đơn vị (ngày / tháng / năm) + mốc tính (NSX / ngày nhập) để phiếu nhập tự tính hạn dùng (đóng góp)
-- =============================================================================
-- 0194 Thời hạn sử dụng của mặt hàng.
--   products thêm 3 cột: shelf_life_value (số > 0), shelf_life_unit ('day' | 'month' | 'year'), shelf_life_basis ('mfg' | 'receipt').
--   Cả 3 cùng có hoặc cùng trống (trống = mặt hàng không khai thời hạn, nhập hạn dùng tay như cũ).
--   Cách tính (ở ứng dụng, modules/mua-hang/domain han-dung.ts): đổi ra ngày rồi cộng — 1 tháng = 30 ngày, 1 năm = 365 ngày;
--   mốc 'mfg' = ngày sản xuất trên dòng phiếu, 'receipt' = ngày chứng từ nhập.
--   Hạn dùng của lô vẫn lưu ở item_lots.exp_date / dòng phiếu (expDate) như cũ — cột mới chỉ để gợi ý, không đổi lô đã có.
--   bizcity_read.products thêm 3 cột ở CUỐI (khuôn 0044 / 0070 / 0102: security_invoker, giữ thứ tự cột cũ).
--   Không chạm sổ, không đổi định khoản.
-- =============================================================================

ALTER TABLE products ADD COLUMN IF NOT EXISTS shelf_life_value integer;
ALTER TABLE products ADD COLUMN IF NOT EXISTS shelf_life_unit text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS shelf_life_basis text;

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_shelf_life_value_chk;
ALTER TABLE products ADD CONSTRAINT products_shelf_life_value_chk CHECK (shelf_life_value IS NULL OR shelf_life_value > 0);
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_shelf_life_unit_chk;
ALTER TABLE products ADD CONSTRAINT products_shelf_life_unit_chk CHECK (shelf_life_unit IS NULL OR shelf_life_unit IN ('day', 'month', 'year'));
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_shelf_life_basis_chk;
ALTER TABLE products ADD CONSTRAINT products_shelf_life_basis_chk CHECK (shelf_life_basis IS NULL OR shelf_life_basis IN ('mfg', 'receipt'));
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_shelf_life_pair_chk;
ALTER TABLE products ADD CONSTRAINT products_shelf_life_pair_chk CHECK (
  (shelf_life_value IS NULL AND shelf_life_unit IS NULL AND shelf_life_basis IS NULL)
  OR (shelf_life_value IS NOT NULL AND shelf_life_unit IS NOT NULL AND shelf_life_basis IS NOT NULL));

COMMENT ON COLUMN products.shelf_life_value IS 'Thời hạn sử dụng: số (> 0), đi cùng shelf_life_unit. Trống = không khai (0194).';
COMMENT ON COLUMN products.shelf_life_unit IS 'Đơn vị thời hạn sử dụng: day | month (= 30 ngày) | year (= 365 ngày) (0194).';
COMMENT ON COLUMN products.shelf_life_basis IS 'Mốc tính hạn dùng: mfg = ngày sản xuất trên dòng phiếu nhập, receipt = ngày nhập hàng (ngày chứng từ) (0194).';

CREATE OR REPLACE VIEW bizcity_read.products WITH (security_invoker = true) AS
SELECT tenant_id, sku, parent_sku, name, unit, barcode, group_code, type_code, brand_code, industry_code,
       tax_out_code, tax_in_code, is_active, no_sale, track_identifier, description, image_url, weight_kg, origin, updated_at, item_id,
       variant_code, send_to_tax,
       shelf_life_value, shelf_life_unit, shelf_life_basis
  FROM public.products;

COMMENT ON COLUMN bizcity_read.products.shelf_life_value IS 'Thời hạn sử dụng: số; cùng shelf_life_unit, shelf_life_basis (0194).';
COMMENT ON COLUMN bizcity_read.products.shelf_life_unit IS 'day | month (30 ngày) | year (365 ngày) (0194).';
COMMENT ON COLUMN bizcity_read.products.shelf_life_basis IS 'mfg = tính từ ngày sản xuất, receipt = tính từ ngày nhập hàng (0194).';
