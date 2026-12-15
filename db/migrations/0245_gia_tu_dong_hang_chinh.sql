-- [2026-12-14 11:45 AM Johnny Chu - Chu Hoàng Anh] NT-DM-024 — duyệt migration 0245 giá tự động cho hàng chính trong khung nhìn giá bán (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-14 11:45 AM Võ Hoàng] NT-DM-024 — hàng chính có giá theo tỷ lệ lãi khi chưa có giá công ty (đóng góp)
-- =============================================================================
-- 0245 Giá tự động cho hàng chính (phiếu NT-DM-024, đề xuất của kế toán 14/12).
--   0242: hàng chính chỉ lấy bảng giá công ty, nên mặt hàng mới (mặc định là hàng chính) không có giá ở máy bán
--   tới khi có người gõ giá công ty. Kế toán chốt thứ tự:
--     hàng chính : bảng giá công ty → bảng giá tự động (chỉ dùng giá tự động khi mã chưa có giá công ty);
--     hàng thường: giữ như 0242 — bảng giá chi nhánh → bảng giá tự động → bảng giá công ty.
--   Chỉ thay định nghĩa khung nhìn (cùng cột, cùng thứ tự cột), không đổi bảng, không đổi dữ liệu, không chạm sổ.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.branch_prices WITH (security_invoker = true) AS
SELECT b.tenant_id, b.code AS branch_code, u.sku, p.item_id, u.unit, u.ratio, u.is_default AS is_default_unit,
       CASE WHEN p.is_main THEN COALESCE(cp.price, ap.price) ELSE COALESCE(bp.price, ap.price, cp.price) END AS price,
       CASE WHEN p.is_main AND cp.price IS NOT NULL THEN 'company'
            WHEN p.is_main AND ap.price IS NOT NULL THEN 'auto'
            WHEN p.is_main THEN NULL
            WHEN bp.price IS NOT NULL THEN 'branch'
            WHEN ap.price IS NOT NULL THEN 'auto'
            WHEN cp.price IS NOT NULL THEN 'company' END AS price_source,
       GREATEST(p.updated_at, bp.updated_at, ap.updated_at, cp.updated_at) AS updated_at
  FROM public.branches b
  JOIN public.product_units u ON u.tenant_id = b.tenant_id
  JOIN public.products p ON p.tenant_id = u.tenant_id AND p.sku = u.sku
  LEFT JOIN public.price_list_branches lb ON lb.tenant_id = b.tenant_id AND lb.branch_code = b.code
  LEFT JOIN public.price_lists bl ON bl.tenant_id = lb.tenant_id AND bl.code = lb.price_list_code AND bl.is_active AND NOT bl.is_company AND NOT bl.is_auto
  LEFT JOIN public.product_prices bp ON bp.tenant_id = b.tenant_id AND bp.price_list_code = bl.code AND bp.sku = u.sku AND bp.unit = u.unit
        AND bp.price IS NOT NULL
  LEFT JOIN public.price_lists al ON al.tenant_id = b.tenant_id AND al.is_auto AND al.is_active AND NOT al.is_company
  LEFT JOIN public.product_prices ap ON ap.tenant_id = b.tenant_id AND ap.price_list_code = al.code AND ap.sku = u.sku AND ap.unit = u.unit
        AND ap.price IS NOT NULL
  LEFT JOIN public.price_lists cl ON cl.tenant_id = b.tenant_id AND cl.is_company AND cl.is_active
  LEFT JOIN public.product_prices cp ON cp.tenant_id = b.tenant_id AND cp.price_list_code = cl.code AND cp.sku = u.sku AND cp.unit = u.unit
        AND cp.price IS NOT NULL
 WHERE p.is_active AND NOT p.no_sale;

COMMENT ON COLUMN bizcity_read.branch_prices.price IS 'Giá trọn 1 ĐVT (giá niêm yết); hàng chính: bảng giá công ty → bảng giá tự động; hàng thường: chi nhánh → tự động → công ty. NULL = chưa có giá.';
COMMENT ON COLUMN bizcity_read.branch_prices.price_source IS 'branch = bảng giá gán cho chi nhánh (chỉ hàng thường); auto = bảng giá tự động (tỷ lệ lãi, 0242; hàng chính chỉ khi chưa có giá công ty, 0245); company = bảng giá công ty; NULL = chưa có giá.';
