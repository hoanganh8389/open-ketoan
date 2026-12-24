-- [2026-12-24 03:48 PM Johnny Chu - Chu Hoàng Anh] NT-DM-033 — duyệt migration 0269 cột Cho bán số lẻ của ĐVT và cột allow_decimal / updated_at ở khung nhìn bizcity_read.unit_names (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: cột "Cho bán số lẻ" ở Danh mục đơn vị tính (DM15) + khung nhìn bizcity_read.unit_names (đóng góp)
-- =============================================================================
-- 0269 Bán số lẻ theo đơn vị tính (NT-DM-033, chốt 24/12).
--   unit_names.allow_decimal: ĐVT được bán số lẻ (0,3 Kg rau, 0,155 Kg ớt). Chỉ có hiệu lực khi BH17 ⑦ bật công tắc
--   "Bán số lượng lẻ" (bizcity.pos.feature_decimal_qty, mặc định tắt) — bật thì ĐVT có tích nhận tối đa 3 chữ số lẻ (một luật
--   chung), ĐVT không tích vẫn chỉ số nguyên; tắt thì mọi ĐVT số nguyên như cũ.
--   Tích sẵn cho ĐVT đo lường: Kg, Kilogam, Lít, Lit, L, Mét, Met, M, Gam, Gram, G (không phân biệt hoa thường, bỏ dấu cách).
--   Ml, Hộp, Thùng, Lon, Cái… để false. Danh sách khởi tạo của đơn vị mới và ĐVT tự thêm khi khai mặt hàng dùng cùng mặc định
--   (unit_names_decimal_default).
--   bizcity_read.unit_names thêm hai cột ở CUỐI (khuôn 0246: security_invoker, giữ thứ tự cột cũ): allow_decimal, updated_at
--   (máy bán tính phiên bản danh mục theo lần sửa ĐVT — đổi tích là máy tải lại danh mục).
--   Chỉ thêm cột, không chạm sổ, không đổi định khoản. Đường lui: bỏ hai cột ở khung nhìn rồi DROP COLUMN allow_decimal.
-- =============================================================================

ALTER TABLE unit_names ADD COLUMN IF NOT EXISTS allow_decimal boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN unit_names.allow_decimal IS
  'Cho bán số lẻ: true = máy bán nhận số lượng lẻ (tối đa 3 chữ số) cho ĐVT này khi BH17 bật công tắc Bán số lượng lẻ; false = chỉ số nguyên (0269).';

CREATE OR REPLACE FUNCTION unit_names_decimal_default(n text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT replace(lower(coalesce(n, '')), ' ', '') IN ('kg', 'kilogam', 'lít', 'lit', 'l', 'mét', 'met', 'm', 'gam', 'gram', 'g')
$$;
COMMENT ON FUNCTION unit_names_decimal_default(text) IS 'ĐVT đo lường mặc định cho bán số lẻ (Kg, Lít, Mét, Gam và tên tương đương) — 0269.';

CREATE OR REPLACE FUNCTION unit_names_seed_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO unit_names (tenant_id, name, source, created_by, updated_by, allow_decimal)
  SELECT NEW.id, n, 'seed', 'Khởi tạo', 'Khởi tạo', unit_names_decimal_default(n) FROM unnest(unit_names_defaults()) AS n
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION unit_names_autoadd() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.unit IS NOT NULL AND btrim(NEW.unit) <> '' AND length(btrim(NEW.unit)) <= 32 THEN
    INSERT INTO unit_names (tenant_id, name, source, created_by, updated_by, allow_decimal)
    VALUES (NEW.tenant_id, btrim(NEW.unit), 'auto', 'Tự thêm khi khai mặt hàng', 'Tự thêm khi khai mặt hàng', unit_names_decimal_default(NEW.unit))
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

-- ĐVT đang có: tích sẵn cho ĐVT đo lường (cột mới nên chưa ai khai; không tự cập nhật updated_at).
UPDATE unit_names SET allow_decimal = true WHERE NOT allow_decimal AND unit_names_decimal_default(name);

CREATE OR REPLACE VIEW bizcity_read.unit_names WITH (security_invoker = true) AS
SELECT tenant_id, name, is_active, note,
       allow_decimal, updated_at
  FROM public.unit_names;

COMMENT ON COLUMN bizcity_read.unit_names.allow_decimal IS 'Cho bán số lẻ (tối đa 3 chữ số) khi BH17 bật công tắc Bán số lượng lẻ (0269).';
COMMENT ON COLUMN bizcity_read.unit_names.updated_at IS 'Lần sửa gần nhất — máy bán tính phiên bản danh mục (0269).';
