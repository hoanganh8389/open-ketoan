-- [2026-12-09 09:00 AM Johnny Chu - Chu Hoàng Anh] HT — duyệt migration gọn mục đích mua còn 4 (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — MỤC ĐÍCH MUA CÒN 4 (người dùng chốt 09/12, tài liệu 49): Hàng hoá · Công cụ dụng cụ · Tài sản cố định · Chi phí.
--   Mục đích thừa NGỪNG DÙNG (không xoá — phiếu cũ còn trỏ tới, mở lại vẫn đọc được): vật liệu / CCDC nhập kho → Hàng hoá (nhập kho, TK kho chọn trên dòng);
--   TSCĐ vô hình → Tài sản cố định; chờ phân bổ → Công cụ dụng cụ (242, khai thẻ); chi phí bán hàng → Chi phí. Nhóm / loại hàng đang trỏ tới mục đích cũ
--   chuyển sang mục đích mới. Thêm mục đích sau này ở ACC41 (chọn kiểu) là phiếu mua có ngay. Chỉ đổi dữ liệu cấu hình, không đổi bảng (đóng góp)

UPDATE stock_purposes SET name = CASE code
    WHEN 'MUA-HH' THEN 'Hàng hoá'
    WHEN 'MUA-CCDC' THEN 'Công cụ dụng cụ'
    WHEN 'MUA-TSCD' THEN 'Tài sản cố định'
    WHEN 'MUA-DV-QL' THEN 'Chi phí'
  END
 WHERE direction = 'purchase' AND code IN ('MUA-HH', 'MUA-CCDC', 'MUA-TSCD', 'MUA-DV-QL')
   AND name IN ('Hàng hóa', 'Mua CCDC sử dụng ngay', 'Tài sản cố định', 'Chi phí quản lý doanh nghiệp');

-- Hàng hoá: nhập kho vào mọi TK kho 15… (TK cụ thể chọn trên dòng).
UPDATE stock_purposes SET stock_account_group = '15' WHERE direction = 'purchase' AND code = 'MUA-HH' AND stock_account_group = '156';

-- Nhóm / loại hàng trỏ mục đích cũ → mục đích mới (trước khi ngừng dùng).
UPDATE item_classes SET purchase_purpose_code = CASE purchase_purpose_code
    WHEN 'MUA-VT' THEN 'MUA-HH'
    WHEN 'MUA-CCDC-KHO' THEN 'MUA-CCDC'
    WHEN 'MUA-TSCD-VH' THEN 'MUA-TSCD'
    WHEN 'MUA-CPTT' THEN 'MUA-CCDC'
    WHEN 'MUA-DV-BH' THEN 'MUA-DV-QL'
  END
 WHERE purchase_purpose_code IN ('MUA-VT', 'MUA-CCDC-KHO', 'MUA-TSCD-VH', 'MUA-CPTT', 'MUA-DV-BH')
   AND EXISTS (SELECT 1 FROM stock_purposes p WHERE p.tenant_id = item_classes.tenant_id AND p.direction = 'purchase'
               AND p.code = CASE item_classes.purchase_purpose_code WHEN 'MUA-VT' THEN 'MUA-HH' WHEN 'MUA-CCDC-KHO' THEN 'MUA-CCDC'
                 WHEN 'MUA-TSCD-VH' THEN 'MUA-TSCD' WHEN 'MUA-CPTT' THEN 'MUA-CCDC' WHEN 'MUA-DV-BH' THEN 'MUA-DV-QL' END);

UPDATE stock_purposes SET is_active = false
 WHERE direction = 'purchase' AND code IN ('MUA-VT', 'MUA-CCDC-KHO', 'MUA-TSCD-VH', 'MUA-CPTT', 'MUA-DV-BH') AND is_active;

-- Đơn vị tạo sau: nhóm cố định (0222) trỏ mục đích mới.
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
      ('CCDC',    'Công cụ dụng cụ',    'CCDC', 'MUA-CCDC',     'tool',             ARRAY['công cụ dụng cụ', 'cong cu dung cu', 'ccdc']),
      ('CPTT',    'Chi phí trả trước',  'CPTT', 'MUA-CCDC',     'prepaid',          ARRAY['chi phí trả trước', 'chi phi tra truoc']),
      ('TSCD',    'TSCĐ',               'TSCD', 'MUA-TSCD',     'fixed_asset',      ARRAY['tscđ', 'tscd', 'tài sản cố định', 'tai san co dinh']),
      ('TSCD-VH', 'TSCĐ vô hình',       'TSVH', 'MUA-TSCD',     'intangible_asset', ARRAY['tscđ vô hình', 'tscd vo hinh', 'tài sản cố định vô hình', 'tai san co dinh vo hinh'])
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
