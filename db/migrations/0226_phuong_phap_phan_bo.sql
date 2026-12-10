-- [2026-12-09 09:00 AM Johnny Chu - Chu Hoàng Anh] TS — duyệt migration phương pháp phân bổ CCDC / chi phí trả trước (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — PHƯƠNG PHÁP PHÂN BỔ (BR-08a.1 tài liệu kế toán, tài liệu 50): loại chi phí chờ phân bổ / thẻ mang phương pháp
--   daily  = tháng bắt đầu tính theo số ngày sử dụng thực tế (cách tính đang dùng — mặc định, số liệu cũ không đổi)
--   monthly = đều theo tháng: tháng bắt đầu tính trọn một tháng.
--   Chỉ THÊM cột (mặc định daily), không đổi số liệu (đóng góp)
ALTER TABLE assets ADD COLUMN IF NOT EXISTS allocation_method text NOT NULL DEFAULT 'daily';
ALTER TABLE asset_categories ADD COLUMN IF NOT EXISTS allocation_method text DEFAULT 'daily';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_allocation_method_check') THEN
    ALTER TABLE assets ADD CONSTRAINT assets_allocation_method_check CHECK (allocation_method IN ('daily', 'monthly'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asset_categories_allocation_method_check') THEN
    ALTER TABLE asset_categories ADD CONSTRAINT asset_categories_allocation_method_check CHECK (allocation_method IS NULL OR allocation_method IN ('daily', 'monthly'));
  END IF;
END $$;
COMMENT ON COLUMN assets.allocation_method IS 'Phương pháp phân bổ / trích: daily = tháng đầu theo số ngày thực tế; monthly = đều theo tháng (BR-08a.1, 0226).';
COMMENT ON COLUMN asset_categories.allocation_method IS 'Phương pháp phân bổ mặc định của loại: daily | monthly (0226).';
