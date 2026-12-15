-- Module phieu-ban (phiếu NT-BH-124, đặc tả "Cột Xuất VAT trên dòng mặt hàng" 11/12): một trường duy nhất `xuatVat` trên dòng thay cột Z của TACHZ.
-- Thân phiếu bán / đơn đặt hàng (JSON body.lines): dòng "z": true → "xuatVat": false, bỏ khoá "z"; mọi dòng của phiếu bán số đuôi Z (phiếu không
-- hoá đơn) → "xuatVat": false tường minh (báo cáo hàng không xuất VAT đọc trường này). Dòng có hoá đơn để trống ô (thiếu = có xuất VAT).
-- Chỉ đổi JSON thân, không đổi tiền / số lượng; phiếu đã duyệt giữ nguyên chứng từ trong sổ (chỉ thân bản ghi của module đổi tên trường).
-- [2026-12-15 12:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: chuyển dữ liệu cột Z sang ô Xuất VAT (đóng góp)

CREATE OR REPLACE FUNCTION mod_phieu_ban.xuat_vat_lines(p_lines jsonb, p_all_no_vat boolean) RETURNS jsonb
  LANGUAGE sql IMMUTABLE SET search_path = mod_phieu_ban, public, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(
           CASE WHEN p_all_no_vat OR COALESCE((l ->> 'z')::boolean, false) OR (l -> 'xuatVat') = 'false'::jsonb
                THEN (l - 'z' - 'xuatVat') || '{"xuatVat": false}'::jsonb
                ELSE l - 'z' - 'xuatVat' END
           ORDER BY n), '[]'::jsonb)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]'::jsonb END) WITH ORDINALITY x(l, n)
$$;
COMMENT ON FUNCTION mod_phieu_ban.xuat_vat_lines(jsonb, boolean) IS 'NT-BH-124: đổi dòng thân chứng từ bán từ cột Z sang ô Xuất VAT — "z": true (hoặc cả phiếu không hoá đơn) → "xuatVat": false; dòng có hoá đơn bỏ ô.';

UPDATE mod_phieu_ban.docs d
   SET body = jsonb_set(d.body, '{lines}', mod_phieu_ban.xuat_vat_lines(d.body -> 'lines', d.kind = 'sale' AND d.doc_no LIKE '%Z'))
 WHERE d.kind = 'sale'
   AND jsonb_typeof(d.body -> 'lines') = 'array'
   AND (d.doc_no LIKE '%Z' OR EXISTS (SELECT 1 FROM jsonb_array_elements(d.body -> 'lines') l WHERE l ? 'z'));

UPDATE mod_phieu_ban.orders o
   SET body = jsonb_set(o.body, '{lines}', mod_phieu_ban.xuat_vat_lines(o.body -> 'lines', false))
 WHERE jsonb_typeof(o.body -> 'lines') = 'array'
   AND EXISTS (SELECT 1 FROM jsonb_array_elements(o.body -> 'lines') l WHERE l ? 'z');
