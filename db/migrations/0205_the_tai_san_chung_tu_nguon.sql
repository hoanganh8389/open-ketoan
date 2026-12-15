-- [2026-12-04 09:35 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration thẻ CCDC / TSCĐ / chi phí chờ phân bổ nối chứng từ mua nguồn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 09:35 PM Nguyễn Văn Thủy] HD — THẺ NỐI CHỨNG TỪ NGUỒN VÀ MẶT HÀNG (docs/nghiep-vu/40 B4, Universal Item Master):
-- Ghi tăng từ chứng từ mua: thẻ trỏ về dòng sổ cái Nợ 211 / 213 / 242 của chứng từ mua đã ghi sổ (sự kiện kế toán + số dòng) và mặt hàng (nếu có).
--   - Một dòng chứng từ chỉ lập MỘT thẻ (chỉ mục duy nhất) → không ghi tăng trùng giá trị.
--   - Lập thẻ không ghi sổ lại: giá trị đã ghi ở chứng từ mua; hạch toán ghi tăng riêng (nếu có) vẫn cảnh báo trùng như cũ.
--   - Thẻ cũ để trống các cột này. (đóng góp)
ALTER TABLE assets ADD COLUMN IF NOT EXISTS source_event_id bigint;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS source_line_no integer;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS source_doc_no text;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS sku text;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS item_id text;
CREATE UNIQUE INDEX IF NOT EXISTS assets_nguon_duy_nhat ON assets (tenant_id, source_event_id, source_line_no) WHERE source_event_id IS NOT NULL;
COMMENT ON COLUMN assets.source_event_id IS 'Sự kiện kế toán của chứng từ mua nguồn (ghi tăng từ chứng từ, 0205)';
COMMENT ON COLUMN assets.source_line_no IS 'Số dòng sổ cái Nợ 211 / 213 / 242 của chứng từ nguồn — một dòng một thẻ';
COMMENT ON COLUMN assets.source_doc_no IS 'Số chứng từ mua nguồn (ảnh chụp để hiện)';
COMMENT ON COLUMN assets.sku IS 'Mã mặt hàng (DM10) của thẻ, nếu có — cùng bảng mặt hàng, không lập danh mục riêng';
COMMENT ON COLUMN assets.item_id IS 'Định danh mặt hàng (items.item_id) của thẻ, nếu có';
