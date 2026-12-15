-- [2026-12-15 12:08 AM Johnny Chu - Chu Hoàng Anh] NT-BH-124 — duyệt migration 0247 đổi cột Z của dòng chứng từ mua / phiếu chuyển kho sang ô Xuất VAT (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-15 12:08 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dữ liệu cũ của cột Z trên dòng → ô "Xuất VAT" (xuatVat) một chiều đúng nghĩa (đóng góp)
-- =============================================================================
-- 0247 Ô "Xuất VAT" trên dòng mặt hàng (đặc tả kế toán 11/12, NT-BH-124).
--   Trước đây dòng chứng từ mua (purchase_documents.data->'lines') và dòng phiếu chuyển kho (stock_transfer_docs.lines) mang cờ ngược
--   nghĩa `z: true` = dòng không hoá đơn (TACHZ). Từ nay một trường duy nhất `xuatVat` trên dòng: thiếu / true = có hoá đơn, kê khai GTGT;
--   false = không hoá đơn (tách sang chứng từ số + "Z"). Migration này đổi dữ liệu cũ:
--     1. dòng `"z": true` → `"xuatVat": false`; mọi dòng bỏ khoá `z`;
--     2. chứng từ mua KHÔNG HOÁ ĐƠN (số đuôi "Z": phiếu mua ô Hoá đơn = Z, quà NCC / tự mua không VAT, xuất quà) → mọi dòng `"xuatVat": false`.
--        Phiếu "Nhận hoá đơn sau" chưa có hoá đơn (cũng mang số đuôi Z) KHÔNG đổi: hàng có hoá đơn, đang chờ về — gắn hoá đơn là thành phiếu thường;
--     3. phiếu chuyển kho Z (lý do KHONG-HD, số đuôi "Z") → mọi dòng `"xuatVat": false`.
--   Chính sách mua (purchase_policies.rule) chưa từng có cờ Z: không đổi. Không chạm sổ, không đổi định khoản (BR-04), không đổi số chứng từ.
--   Chạy lại an toàn: lần hai không còn khoá `z`, dòng phiếu Z đã false.
-- =============================================================================

BEGIN;

-- Chứng từ mua: phiếu không hoá đơn thật (cùng luật phieuKhongHoaDon ở apps/api/src/phan-he/mua-hang/xuat-vat-mua.ts).
CREATE OR REPLACE FUNCTION pg_temp.mh_khong_hoa_don(kind text, data jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN kind = 'gift_out' THEN true
    WHEN kind = 'gift_in' THEN COALESCE((data->'gift'->>'hasVat')::boolean, false) = false
    WHEN kind = 'receipt' THEN data->'invoicePlan'->>'mode' = 'none'
      OR (jsonb_typeof(data->'gift') = 'object' AND COALESCE((data->'gift'->>'hasVat')::boolean, false) = false)
    ELSE false END
$$;

UPDATE purchase_documents p
   SET data = jsonb_set(p.data, '{lines}', (
     SELECT COALESCE(jsonb_agg(CASE
              WHEN pg_temp.mh_khong_hoa_don(p.kind, p.data) OR l.v->>'z' = 'true' THEN (l.v - 'z') || '{"xuatVat": false}'::jsonb
              ELSE l.v - 'z' END ORDER BY l.i), '[]'::jsonb)
       FROM jsonb_array_elements(p.data->'lines') WITH ORDINALITY AS l(v, i)))
 WHERE jsonb_typeof(p.data->'lines') = 'array'
   AND (EXISTS (SELECT 1 FROM jsonb_array_elements(p.data->'lines') e(v) WHERE jsonb_typeof(e.v) = 'object' AND e.v ? 'z')
        OR (pg_temp.mh_khong_hoa_don(p.kind, p.data)
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.data->'lines') e(v) WHERE e.v->'xuatVat' IS DISTINCT FROM 'false'::jsonb)));

-- Phiếu chuyển kho.
UPDATE stock_transfer_docs t
   SET lines = (
     SELECT COALESCE(jsonb_agg(CASE
              WHEN t.reason_code = 'KHONG-HD' OR l.v->>'z' = 'true' THEN (l.v - 'z') || '{"xuatVat": false}'::jsonb
              ELSE l.v - 'z' END ORDER BY l.i), '[]'::jsonb)
       FROM jsonb_array_elements(t.lines) WITH ORDINALITY AS l(v, i))
 WHERE jsonb_typeof(t.lines) = 'array'
   AND (EXISTS (SELECT 1 FROM jsonb_array_elements(t.lines) e(v) WHERE jsonb_typeof(e.v) = 'object' AND e.v ? 'z')
        OR (t.reason_code = 'KHONG-HD'
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(t.lines) e(v) WHERE e.v->'xuatVat' IS DISTINCT FROM 'false'::jsonb)));

COMMENT ON COLUMN stock_transfer_docs.lines IS
  'Dòng hàng: [{lineKey, sku, name, unit, qty, receivedQty, lotNo, expDate, note, isGift, xuatVat}]; qty theo ĐVT tồn kho. xuatVat = false: hàng không hoá đơn (tồn Z), phiếu chuyển kho Z mọi dòng false (0247).';

COMMIT;
