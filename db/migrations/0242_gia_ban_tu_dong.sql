-- [2026-12-13 10:00 AM Johnny Chu - Chu Hoàng Anh] GIABAN — duyệt migration 0242 giá bán tự động theo tỷ lệ lãi (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-13 10:00 AM Nguyễn Văn Thủy] GIABAN — đổi số 0240 → 0242 khi gộp dev (dev có 0240_chu_thich_cot_danh_muc, 0241); chưa phát hành nên không cần RENAMED.
-- [2026-12-12 11:00 PM Nguyễn Văn Thủy] GIABAN — GIÁ BÁN TỰ ĐỘNG THEO TỶ LỆ LÃI (yêu cầu tester 12/12):
--   1. products.sale_markup_pct: tỷ lệ lãi yêu cầu (%) khai ngay trên mặt hàng (DM10). Trống = lấy % của nhóm → nhãn → ngành (0234).
--   2. price_lists.is_auto: một bảng giá "tự động" mỗi đơn vị — phần mềm tự ghi giá = giá vốn bình quân × tỷ lệ quy đổi ĐVT × (1 + % lãi)
--      × (1 + thuế suất đầu ra), làm tròn lên 1.000 đ; ghi lại khi đổi % lãi (mặt hàng / nhóm) hoặc khi tính giá vốn. Không gõ tay.
--   3. Luật lấy giá bán (khung nhìn branch_prices, DM14): hàng chính vẫn chỉ bảng giá công ty; hàng thường: bảng giá chi nhánh →
--      bảng giá tự động → bảng giá công ty (giá khai tay ở chi nhánh vẫn thắng giá theo công thức).
--   Chỉ thêm cột + thay định nghĩa khung nhìn (cùng cột), không đổi dữ liệu cũ, không chạm sổ.

ALTER TABLE products ADD COLUMN IF NOT EXISTS sale_markup_pct numeric(7,2);
COMMENT ON COLUMN products.sale_markup_pct IS
  'Tỷ lệ lãi yêu cầu (%) trên giá vốn của mặt hàng — giá bảng giá tự động. NULL = lấy % của nhóm → nhãn → ngành (item_classes.sale_markup_pct).';

ALTER TABLE price_lists ADD COLUMN IF NOT EXISTS is_auto boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN price_lists.is_auto IS
  'true = bảng giá tự động: phần mềm tự ghi giá theo tỷ lệ lãi × giá vốn, không gõ tay. Tối đa một bảng mỗi đơn vị; không là bảng giá công ty.';
CREATE UNIQUE INDEX IF NOT EXISTS price_lists_mot_bang_tu_dong ON price_lists (tenant_id) WHERE is_auto;

CREATE OR REPLACE VIEW bizcity_read.branch_prices WITH (security_invoker = true) AS
SELECT b.tenant_id, b.code AS branch_code, u.sku, p.item_id, u.unit, u.ratio, u.is_default AS is_default_unit,
       CASE WHEN p.is_main THEN cp.price ELSE COALESCE(bp.price, ap.price, cp.price) END AS price,
       CASE WHEN NOT p.is_main AND bp.price IS NOT NULL THEN 'branch'
            WHEN NOT p.is_main AND ap.price IS NOT NULL THEN 'auto'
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

COMMENT ON COLUMN bizcity_read.branch_prices.price IS 'Giá trọn 1 ĐVT (giá niêm yết); hàng chính: bảng giá công ty; hàng thường: chi nhánh → tự động → công ty. NULL = chưa có giá.';
COMMENT ON COLUMN bizcity_read.branch_prices.price_source IS 'branch = bảng giá gán cho chi nhánh; auto = bảng giá tự động (tỷ lệ lãi, 0242); company = bảng giá công ty (hàng chính luôn company); NULL = chưa có giá.';
