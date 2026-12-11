-- [2026-12-10 04:17 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2: đơn vị tài sản vào lõi Item Serial (open-silk ADR-0017 §3, PHASE-045 · 70 Q-70-9 phương án A)
--   Thẻ CCDC / TSCĐ theo dõi từng cái (track_mode = 'unit') là MỘT chiếc vật lý ⇒ định danh ở lõi (item_serials 0025), cùng seri_item_id (giữ ID,
--   không cấp lại) — không để hai bảng cùng định danh một chiếc máy. Thẻ theo số lượng (quantity) không phải đơn vị ⇒ không vào lõi.
--   1. Chép mọi thẻ unit chưa có dòng lõi. item_id giữ khi mặt hàng còn trong items; thẻ chưa gắn / trỏ mặt hàng đã mất ⇒ item_id NULL (cách ly chờ gắn,
--      ADR-0017 K2). Không chép mã thẻ (code là nhãn của app, không theo khuôn mã tem). Chỉ thêm — không xoá, không sửa dữ liệu kế toán nào.
--   2. Cột sinh assets.core_serial_id = seri_item_id khi thẻ unit, ngược lại NULL; khoá ngoại (tenant_id, core_serial_id) → item_serials
--      DEFERRABLE INITIALLY DEFERRED (mã đăng ký đơn vị trong cùng giao dịch, asset.service.ts). Thẻ unit thiếu dòng lõi ⇒ CSDL chặn (bất biến K5).
--   3. Khoá ngoại item_serials (tenant_id, item_id) → items: mặt hàng còn đơn vị thì không xoá hẳn được (thùng rác giữ định danh như khi có chứng từ).
--   Áp SAU lõi 0025 (APP_AFTER_CORE → runLast ở ketoanMigrationHooks): item_serials do lõi tạo, mà lõi "chạy" áp sau dãy migration app.

INSERT INTO item_serials (seri_item_id, tenant_id, item_id, created_by)
SELECT a.seri_item_id, a.tenant_id, i.item_id, 'system:migration-0229'
  FROM assets a
  LEFT JOIN items i ON i.tenant_id = a.tenant_id AND i.item_id = a.item_id
 WHERE a.track_mode = 'unit'
   AND NOT EXISTS (SELECT 1 FROM item_serials s WHERE s.seri_item_id = a.seri_item_id);

ALTER TABLE assets ADD COLUMN IF NOT EXISTS core_serial_id text
  GENERATED ALWAYS AS (CASE WHEN track_mode = 'unit' THEN seri_item_id END) STORED;
COMMENT ON COLUMN assets.core_serial_id IS 'Đơn vị ở lõi (item_serials, ADR-0017 K2): = seri_item_id khi thẻ theo dõi từng cái; NULL khi theo số lượng (0229)';
CREATE INDEX IF NOT EXISTS assets_core_serial ON assets (tenant_id, core_serial_id) WHERE core_serial_id IS NOT NULL;

DO $$ BEGIN
  ALTER TABLE assets ADD CONSTRAINT assets_core_serial_fk FOREIGN KEY (tenant_id, core_serial_id)
    REFERENCES item_serials (tenant_id, seri_item_id) DEFERRABLE INITIALLY DEFERRED NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE assets VALIDATE CONSTRAINT assets_core_serial_fk;

DO $$ BEGIN
  ALTER TABLE item_serials ADD CONSTRAINT item_serials_item_fk FOREIGN KEY (tenant_id, item_id)
    REFERENCES items (tenant_id, item_id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE item_serials VALIDATE CONSTRAINT item_serials_item_fk;
