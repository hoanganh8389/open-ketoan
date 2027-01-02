-- [2027-01-02 01:14 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày riêng cho nguồn bán không quầy ở store_days (ADR-0041, NGUON-CRM-STORE-DAY §5)
-- =============================================================================
-- 0283 Store Day: một chi nhánh × ngày có thể có nhiều PHẦN NGÀY
--   phan_ngay: '' = ngày của quầy (POS, Kiot) như trước; 'cake' = phần ngày của Open CRM. Dòng đã có nhận '' nên không đổi nghĩa.
--   bang_ke: bảng kê ngày do nguồn không quầy gửi, bản mới thêm vào, bản cũ giữ lại. Đợt 1 chỉ thêm cột, chưa nơi nào ghi.
--   Khoá duy nhất đổi từ ba cột sang bốn cột. Không đổi bảng sổ cái, không đổi dòng đã có, không thêm bảng; RLS (FORCE) của bảng giữ nguyên.
--   Bản mã cũ KHÔNG chạy được trên lược đồ này: câu chèn của nó dựa vào khoá ba cột.
--   Đường lui (chỉ khi không còn dòng phan_ngay khác ''):
--     CREATE UNIQUE INDEX store_days_ngay_uq ON store_days (tenant_id, branch_id, business_date);
--     DROP INDEX store_days_ngay_phan_uq; ALTER TABLE store_days DROP COLUMN phan_ngay, DROP COLUMN bang_ke;
-- =============================================================================

ALTER TABLE store_days ADD COLUMN IF NOT EXISTS phan_ngay text NOT NULL DEFAULT '';
ALTER TABLE store_days ADD COLUMN IF NOT EXISTS bang_ke jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN store_days.phan_ngay IS 'Phần ngày: rỗng = ngày của quầy; mã nguồn (vd cake) = phần ngày riêng của nguồn bán không quầy (0283)';
COMMENT ON COLUMN store_days.bang_ke   IS 'Bảng kê ngày của nguồn không quầy, chỉ thêm bản mới: [{version, generatedAt, …}] (0283)';

CREATE UNIQUE INDEX IF NOT EXISTS store_days_ngay_phan_uq ON store_days (tenant_id, branch_id, business_date, phan_ngay);
DROP INDEX IF EXISTS store_days_ngay_uq;
