-- [2026-12-26 03:20 AM Johnny Chu - Chu Hoàng Anh] T07-NAP — duyệt migration 0274 tăng tốc bizcity_item_current_sku (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-26 03:20 AM Nguyễn Văn Thủy] T07-NAP — mã hiện hành tính mã định danh trước rồi mới tra items / item_codes (đóng góp)
-- =============================================================================
-- 0274 Mã hiện hành nhanh (bizcity_item_current_sku, 0069).
--   Thân cũ so i.item_id = bizcity_item_at(...) trong điều kiện: dưới RLS hàm không leakproof nên không dùng được chỉ mục
--   items, mỗi lần gọi ~0,4 ms. Báo cáo bán hàng / lãi gộp gom theo mã gọi hàm một lần mỗi dòng bán: 1 tháng hai chi nhánh
--   (236 nghìn dòng) mất ~90 giây chỉ riêng hàm này.
--   Thân mới: tính mã định danh trước (OFFSET 0 chặn gộp ngược), rồi tra items theo khoá (tenant_id, item_id) → ~15 giây.
--   Cùng chữ ký, cùng kết quả (đã so 1.818 mã gom được giống hệt). Không chạm sổ, không đổi dữ liệu.
--   Đường lui: chạy lại định nghĩa ở 0069.
-- =============================================================================

CREATE OR REPLACE FUNCTION bizcity_item_current_sku(p_tenant bigint, p_sku text, p_day date) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE((
    SELECT c.code FROM (SELECT bizcity_item_at(p_tenant, p_sku, p_day) AS iid OFFSET 0) a
      JOIN items i ON i.tenant_id = p_tenant AND i.item_id = a.iid
      JOIN item_codes c ON c.item_id = i.root_item_id AND c.kind = 'sku' AND c.valid_to IS NULL
     LIMIT 1), p_sku)
$$;
COMMENT ON FUNCTION bizcity_item_current_sku(bigint, text, date) IS 'Mã hiện hành của đích gộp cho một mã tại ngày; không có thì trả lại mã đó (0069; 0274 tính mã định danh trước).';
