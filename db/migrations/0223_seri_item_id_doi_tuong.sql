-- [2026-12-08 07:30 PM Johnny Chu - Chu Hoàng Anh] TS — duyệt migration định danh đối tượng seri_item_id (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-08 07:30 PM Nguyễn Văn Thủy] TS — MỘT ĐỊNH DANH XUYÊN SUỐT (docs/nghiep-vu/48): mỗi đối tượng quản lý riêng (thẻ CCDC, TSCĐ, chi phí trả trước,
--   sau này hàng hoá theo dõi từng cái) có seri_item_id (ULID, không đổi suốt vòng đời). Mã thẻ (code) chỉ là nhãn in tem; mặt hàng gốc là item_id.
--   Bảng con (biến động, khấu hao, phân bổ) mang thêm seri_item_id để chuyển khoá dần từ asset_id. Chỉ THÊM cột, không đổi số liệu.
--   track_mode: unit = một cái; quantity = quản lý theo số lượng (CCDC mua nhiều cái rẻ, chi phí trả trước) — không sinh mã giả từng cái (đóng góp)

ALTER TABLE assets ADD COLUMN IF NOT EXISTS seri_item_id text;
UPDATE assets SET seri_item_id = bizcity_ulid() WHERE seri_item_id IS NULL;
ALTER TABLE assets ALTER COLUMN seri_item_id SET DEFAULT bizcity_ulid();
ALTER TABLE assets ALTER COLUMN seri_item_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS assets_seri_item_id_key ON assets (seri_item_id);

ALTER TABLE assets ADD COLUMN IF NOT EXISTS track_mode text NOT NULL DEFAULT 'unit';
UPDATE assets SET track_mode = 'quantity' WHERE quantity > 1 AND track_mode = 'unit';
DO $$ BEGIN
  ALTER TABLE assets ADD CONSTRAINT assets_track_mode_check CHECK (track_mode IN ('unit', 'quantity'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS assets_item ON assets (tenant_id, item_id) WHERE item_id IS NOT NULL;

ALTER TABLE asset_events ADD COLUMN IF NOT EXISTS seri_item_id text;
ALTER TABLE asset_depreciations ADD COLUMN IF NOT EXISTS seri_item_id text;
ALTER TABLE asset_allocations ADD COLUMN IF NOT EXISTS seri_item_id text;
UPDATE asset_events x SET seri_item_id = a.seri_item_id FROM assets a WHERE a.id = x.asset_id AND x.seri_item_id IS NULL;
UPDATE asset_depreciations x SET seri_item_id = a.seri_item_id FROM assets a WHERE a.id = x.asset_id AND x.seri_item_id IS NULL;
UPDATE asset_allocations x SET seri_item_id = a.seri_item_id FROM assets a WHERE a.id = x.asset_id AND x.seri_item_id IS NULL;
CREATE INDEX IF NOT EXISTS asset_events_seri ON asset_events (seri_item_id);

-- Bảng con luôn mang seri_item_id của thẻ cha (code cũ chỉ ghi asset_id vẫn đúng).
CREATE OR REPLACE FUNCTION bizcity_asset_child_seri() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.seri_item_id IS NULL OR TG_OP = 'UPDATE' AND NEW.asset_id IS DISTINCT FROM OLD.asset_id THEN
    NEW.seri_item_id := (SELECT a.seri_item_id FROM assets a WHERE a.id = NEW.asset_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asset_events_seri ON asset_events;
CREATE TRIGGER asset_events_seri BEFORE INSERT OR UPDATE ON asset_events FOR EACH ROW EXECUTE FUNCTION bizcity_asset_child_seri();
DROP TRIGGER IF EXISTS asset_depreciations_seri ON asset_depreciations;
CREATE TRIGGER asset_depreciations_seri BEFORE INSERT OR UPDATE ON asset_depreciations FOR EACH ROW EXECUTE FUNCTION bizcity_asset_child_seri();
DROP TRIGGER IF EXISTS asset_allocations_seri ON asset_allocations;
CREATE TRIGGER asset_allocations_seri BEFORE INSERT OR UPDATE ON asset_allocations FOR EACH ROW EXECUTE FUNCTION bizcity_asset_child_seri();

COMMENT ON COLUMN assets.seri_item_id IS 'Định danh đối tượng (ULID), không đổi suốt vòng đời; mã thẻ code chỉ là nhãn in tem (tài liệu 48)';
COMMENT ON COLUMN assets.track_mode IS 'unit = một cái; quantity = quản lý theo số lượng, không sinh mã từng cái';
