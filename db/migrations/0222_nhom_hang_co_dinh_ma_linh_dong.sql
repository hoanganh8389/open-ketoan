-- [2026-12-08 01:30 AM Johnny Chu - Chu Hoàng Anh] DM — duyệt migration nhóm hàng cố định + mã linh động (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — DANH MỤC HÀNG HOÁ, DỊCH VỤ (cây nhóm hàng DM11) là nơi DUY NHẤT phân loại mặt hàng
--   (bỏ dùng "Loại hàng" DM20 — dữ liệu cũ của cột type_code giữ nguyên, không đọc trong luồng mới):
--   · flexible_code (MÃ LINH ĐỘNG): mã hoá của nhóm là TIỀN TỐ chữ (vd DV, CCDC). Mặt hàng thuộc nhóm (hoặc nhóm con) có mã =
--     ghép tiền tố của mọi nhóm linh động trên đường từ cấp 1 xuống + số thứ tự 6 số (DV000001, CCDCVP000001…); không theo luật
--     mã số ngành → nhãn → nhóm của hàng hoá, không bắt chọn tới cấp 3. Mã biến thể = mã chính + "-" + 1–2 ký tự.
--   · is_fixed (CỐ ĐỊNH): nhóm hệ thống sinh sẵn, mang nghĩa riêng — không đổi tên / mã / cờ, không chuyển, không xoá.
--   · group_role (VAI TRÒ): nghĩa cố định của nhóm cấp 1 — service / tool / prepaid / fixed_asset / intangible_asset; mỗi vai trò
--     một nhóm trên một đơn vị. Nhóm con thuộc cây nào mang vai trò cây đó (tài sản, kiểm kho, báo cáo đọc qua đây).
--     Nhóm con tuỳ chọn tích mã linh động (không bắt buộc): tích thì ghép thêm tiền tố, không tích thì dùng tiền tố nhóm trên.
--   · purchase_purpose_code (đã có từ 0201): mục đích mua gợi ý cho mặt hàng trong nhóm (nhóm con kế thừa nhóm cha gần nhất).
--   Gieo cấp 1 cố định cho mọi đơn vị: Dịch vụ (DV), Công cụ dụng cụ (CCDC), Chi phí trả trước (CPTT), TSCĐ (TSCD), TSCĐ vô hình (TSVH) — đã có nhóm cấp 1 cùng tên thì gắn cờ
--   cho nhóm đó (mã hoá cũ ghi vào ghi chú). Đơn vị tạo sau: bizcity_seed_fixed_groups gọi ở lần đọc danh mục đầu.
--   Không chạm sổ, chứng từ. Đường lui: DROP 3 cột mới; hàm bizcity_parent_from_sku về bản 0170. (đóng góp)

ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS flexible_code boolean NOT NULL DEFAULT false;
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS is_fixed      boolean NOT NULL DEFAULT false;
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS group_role    text;
ALTER TABLE item_classes DROP CONSTRAINT IF EXISTS item_classes_group_role_check;
ALTER TABLE item_classes ADD CONSTRAINT item_classes_group_role_check
  CHECK (group_role IS NULL OR (kind = 'group' AND group_role IN ('service', 'tool', 'prepaid', 'fixed_asset', 'intangible_asset')));
CREATE UNIQUE INDEX IF NOT EXISTS item_classes_group_role_uq ON item_classes (tenant_id, group_role) WHERE group_role IS NOT NULL;
ALTER TABLE item_classes DROP CONSTRAINT IF EXISTS item_classes_flexible_code_check;
ALTER TABLE item_classes ADD CONSTRAINT item_classes_flexible_code_check
  CHECK (NOT flexible_code OR (kind = 'group' AND sku_code ~ '^[A-Z]{2,10}$'));

COMMENT ON COLUMN item_classes.flexible_code IS 'Nhóm hàng MÃ LINH ĐỘNG: sku_code là tiền tố chữ; mã hàng = ghép tiền tố các nhóm linh động từ cấp 1 + 6 số (0222).';
COMMENT ON COLUMN item_classes.group_role IS 'Vai trò của nhóm cố định cấp 1 (0222): service = dịch vụ (không tồn kho), tool = CCDC, prepaid = chi phí trả trước, fixed_asset = TSCĐ hữu hình, intangible_asset = TSCĐ vô hình. Nhóm con kế thừa vai trò nhóm cấp 1; phân hệ tài sản, kiểm phiếu kho, báo cáo đọc cột này.';
COMMENT ON COLUMN item_classes.is_fixed IS 'Nhóm hàng CỐ ĐỊNH do hệ thống sinh (Dịch vụ, CCDC, Chi phí trả trước, TSCĐ, TSCĐ vô hình): không đổi tên / mã / cờ, không chuyển, không xoá (0222).';

CREATE OR REPLACE FUNCTION bizcity_seed_fixed_groups(p_tenant bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_root text;
  d record;
  v_code text;
BEGIN
  -- Nút gốc chung "Nhóm hàng" (nếu đơn vị có) — nhóm cấp 1 nằm ngay dưới nó.
  SELECT code INTO v_root FROM item_classes
   WHERE tenant_id = p_tenant AND kind = 'group' AND parent_code IS NULL AND lower(btrim(name)) = 'nhóm hàng' LIMIT 1;
  FOR d IN SELECT * FROM (VALUES
      ('DICH-VU', 'Dịch vụ',            'DV',   'MUA-DV-QL',    'service',          ARRAY['dịch vụ', 'dich vu']),
      ('CCDC',    'Công cụ dụng cụ',    'CCDC', 'MUA-CCDC-KHO', 'tool',             ARRAY['công cụ dụng cụ', 'cong cu dung cu', 'ccdc']),
      ('CPTT',    'Chi phí trả trước',  'CPTT', 'MUA-CPTT',     'prepaid',          ARRAY['chi phí trả trước', 'chi phi tra truoc']),
      ('TSCD',    'TSCĐ',               'TSCD', 'MUA-TSCD',     'fixed_asset',      ARRAY['tscđ', 'tscd', 'tài sản cố định', 'tai san co dinh']),
      ('TSCD-VH', 'TSCĐ vô hình',       'TSVH', 'MUA-TSCD-VH',  'intangible_asset', ARRAY['tscđ vô hình', 'tscd vo hinh', 'tài sản cố định vô hình', 'tai san co dinh vo hinh'])
    ) AS x(code, name, prefix, purpose, role, alias)
  LOOP
    SELECT code INTO v_code FROM item_classes
     WHERE tenant_id = p_tenant AND kind = 'group' AND parent_code IS NOT DISTINCT FROM v_root
       AND (group_role = d.role OR lower(btrim(name)) = ANY(d.alias)) LIMIT 1;
    IF v_code IS NULL THEN
      INSERT INTO item_classes (tenant_id, kind, code, name, full_name, parent_code, sku_code, flexible_code, is_fixed, group_role, purchase_purpose_code, is_active, created_by, updated_by)
      VALUES (p_tenant, 'group', d.code, d.name, d.name, v_root, d.prefix, true, true, d.role, d.purpose, true, 'Hệ thống', 'Hệ thống')
      ON CONFLICT (tenant_id, kind, code) DO NOTHING;
    ELSE
      UPDATE item_classes SET
        note = CASE WHEN NOT flexible_code AND COALESCE(sku_code, '') <> '' AND sku_code <> d.prefix
                    THEN btrim(note || ' Mã hoá cũ: ' || sku_code || ' (0222 chuyển sang mã linh động ' || d.prefix || ').') ELSE note END,
        sku_code = CASE WHEN flexible_code THEN sku_code ELSE d.prefix END,
        flexible_code = true, is_fixed = true, group_role = d.role, is_active = true,
        purchase_purpose_code = COALESCE(purchase_purpose_code, d.purpose)
      WHERE tenant_id = p_tenant AND kind = 'group' AND code = v_code;
    END IF;
  END LOOP;
END $$;
COMMENT ON FUNCTION bizcity_seed_fixed_groups(bigint) IS 'Gieo nhóm hàng cấp 1 cố định, mã linh động (Dịch vụ DV, CCDC, Chi phí trả trước CPTT, TSCĐ TSCD, TSCĐ vô hình TSVH); chạy lại an toàn (0222).';

DO $$
DECLARE t bigint;
BEGIN
  FOR t IN SELECT id FROM tenants LOOP
    PERFORM bizcity_seed_fixed_groups(t);
  END LOOP;
END $$;

-- Mã cha tự suy: thêm dạng mã linh động — TIỀN TỐ chữ + 6 số + "-" + 1–2 ký tự → mã cha = phần trước dấu "-".
CREATE OR REPLACE FUNCTION bizcity_parent_from_sku(p_sku text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN upper(p_sku) ~ '^[A-Z]{0,3}[0-9]{9}[A-Z]{0,3}$' AND upper(p_sku) !~ '^[0-9]{9}$' THEN substring(upper(p_sku) from '[0-9]{9}')
    WHEN upper(p_sku) ~ '^[0-9]{9}[A-Z0-9]{1,3}$' THEN left(upper(p_sku), 9)
    WHEN upper(p_sku) ~ '^[A-Z][0-9]{8}[A-Z]{1,3}$' THEN left(upper(p_sku), 9)
    WHEN upper(p_sku) ~ '^[A-Z]{2,30}[0-9]{6}-[A-Z0-9]{1,2}$' THEN split_part(upper(p_sku), '-', 1)
    ELSE NULL END
$$;
COMMENT ON FUNCTION bizcity_parent_from_sku(text) IS 'Mã cha suy từ mã hàng: bỏ chữ đầu / phần cuối quanh mã chính (0115, 0170); mã linh động bỏ "-đuôi" (0222).';
