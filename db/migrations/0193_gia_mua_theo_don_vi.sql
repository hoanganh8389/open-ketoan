-- [2026-11-30 11:45 AM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration giá mua theo đơn vị GĐ16 (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-30 09:00 AM Nguyễn Văn Thủy] HD — GĐ16: GIÁ MUA THEO ĐƠN VỊ trong hợp đồng — chi nhánh khai giá mua của mình (thấy giá các đơn vị khác đã khai);
-- branch_code '' = giá của Công ty (áp mọi đơn vị). Lập phiếu ưu tiên giá của chính đơn vị → đơn vị cấp trên → Công ty (đóng góp)
ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS branch_code text NOT NULL DEFAULT '';
COMMENT ON COLUMN supplier_products.branch_code IS 'Đơn vị khai giá (mã chi nhánh); rỗng = giá của Công ty áp mọi đơn vị. Phiếu ưu tiên giá của đơn vị lập phiếu, rồi đơn vị cấp trên, rồi Công ty.';
DROP INDEX IF EXISTS supplier_products_uniq;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_products_uniq ON supplier_products (tenant_id, COALESCE(partner_code, ''), sku, unit, COALESCE(valid_from, DATE '1900-01-01'), branch_code);
