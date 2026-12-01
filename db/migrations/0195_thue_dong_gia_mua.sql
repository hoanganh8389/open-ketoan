-- [2026-12-01 09:02 AM kiennt] NT-MH-032 — THUẾ SUẤT TRÊN DÒNG GIÁ MUA: mặt hàng chưa khai thuế thì người dùng chọn thuế cho dòng giá, lưu riêng trên dòng (đóng góp)
-- =============================================================================
-- 0195 Thuế suất trên dòng giá mua (supplier_products).
--   supplier_products thêm cột tax_code (mã loại thuế GTGT, danh mục tax_codes) — '' = theo thuế của mặt hàng (mọi dòng đã có).
--   Chỉ dùng để quy đổi giá chưa thuế ↔ gồm thuế trên màn giá mua; giá vẫn lưu là giá chưa thuế (price_includes_vat = false).
--   Mã thuế hợp lệ kiểm ở ứng dụng (apps/api gia-mua.ts) theo danh mục loại thuế; không khoá ngoại (danh mục dùng chung, mã cũ chỉ để đọc).
--   Không chạm sổ, không đổi định khoản, không đổi thuế của mặt hàng.
-- =============================================================================

ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS tax_code text NOT NULL DEFAULT '';

COMMENT ON COLUMN supplier_products.tax_code IS 'Thuế suất GTGT của dòng giá mua (mã danh mục loại thuế); rỗng = theo thuế của mặt hàng (0195).';
