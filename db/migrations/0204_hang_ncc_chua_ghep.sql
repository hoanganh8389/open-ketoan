-- [2026-12-04 07:35 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hàng NCC chưa ghép mã (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 07:35 PM Nguyễn Văn Thủy] HD — HÀNG NCC CHƯA GHÉP MÃ (docs/nghiep-vu/39):
-- Dòng hoá đơn / phiếu nhập chưa biết là mã nào bên mình vẫn nhập kho được: cấp một ĐỊNH DANH TẠM (items + item_codes kind sku = mã tạm "~000001"),
-- KHÔNG tạo dòng danh mục mặt hàng (products / DM10) — không sinh mặt hàng rác phải khai nhóm hàng. Sổ kho, sổ cái, giá vốn chạy theo item_id như mọi mặt hàng.
--   - Một dòng supplier_items / cặp (NCC, khoá hàng NCC). Khoá = mã hàng NCC (có) hoặc tên chuẩn hoá, kèm ĐVT NCC → giao lần sau cùng mã tạm, tồn cộng dồn.
--   - Ghép mã (phiếu ghép mã, có duyệt) ghi mã mình + tỉ lệ ĐVT vào dòng này; trạng thái cho_ghep → da_ghep.
--   - bizcity_supplier_item_ensure(): lấy / cấp mã tạm (khoá giao dịch theo đơn vị, chạy lại không cấp trùng).
--   - bizcity_is_provisional_code(): mã có phải mã tạm (cửa nạp bỏ qua tự thêm DM10, coi là mã đã biết). (đóng góp)

CREATE TABLE IF NOT EXISTS supplier_items (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id    bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  partner_code text   NOT NULL,
  match_key    text   NOT NULL,
  ncc_sku      text   NOT NULL DEFAULT '',
  ncc_name     text   NOT NULL DEFAULT '',
  ncc_unit     text   NOT NULL DEFAULT '',
  code         text   NOT NULL,
  item_id      text   NOT NULL,
  status       text   NOT NULL DEFAULT 'cho_ghep' CHECK (status IN ('cho_ghep', 'da_ghep')),
  target_sku   text,
  target_unit  text,
  ratio        numeric(18,6),
  mapped_by    text,
  mapped_at    timestamptz,
  created_by   text   NOT NULL DEFAULT 'system',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, partner_code, match_key),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, item_id) REFERENCES items(tenant_id, item_id),
  CHECK ((status = 'da_ghep') = (target_sku IS NOT NULL))
);
COMMENT ON TABLE supplier_items IS 'Hàng NCC chưa ghép mã (0204, docs/nghiep-vu/39): định danh tạm theo (NCC, mã / tên hàng NCC + ĐVT), không có dòng DM10; ghép mã ghi mã mình + tỉ lệ ĐVT.';

CREATE OR REPLACE FUNCTION bizcity_is_provisional_code(p_tenant bigint, p_code text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM supplier_items s WHERE s.tenant_id = p_tenant AND s.code = p_code)
$$;

CREATE OR REPLACE FUNCTION bizcity_supplier_item_ensure(p_tenant bigint, p_partner text, p_key text, p_ncc_sku text, p_ncc_name text, p_ncc_unit text, p_by text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_code text;
  v_item text;
  v_n    int;
BEGIN
  SELECT code INTO v_code FROM supplier_items WHERE tenant_id = p_tenant AND partner_code = p_partner AND match_key = p_key;
  IF v_code IS NOT NULL THEN RETURN v_code; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('supplier_items'), p_tenant::int);
  SELECT code INTO v_code FROM supplier_items WHERE tenant_id = p_tenant AND partner_code = p_partner AND match_key = p_key;
  IF v_code IS NOT NULL THEN RETURN v_code; END IF;
  SELECT COALESCE(max(substr(code, 2)::int), 0) + 1 INTO v_n FROM supplier_items WHERE tenant_id = p_tenant AND code ~ '^~[0-9]+$';
  v_code := '~' || lpad(v_n::text, 6, '0');
  INSERT INTO items (tenant_id, name, unit_base, status, attributes, source_system, created_by)
  VALUES (p_tenant, left(COALESCE(NULLIF(p_ncc_name, ''), p_ncc_sku, v_code), 255), COALESCE(p_ncc_unit, ''), 'active',
          jsonb_build_object('provisional', 'ncc', 'partner', p_partner), 'ncc', COALESCE(p_by, 'system'))
  RETURNING item_id INTO v_item;
  INSERT INTO item_codes (tenant_id, item_id, kind, code, created_by, note)
  VALUES (p_tenant, v_item, 'sku', v_code, COALESCE(p_by, 'system'), 'Mã tạm hàng NCC chưa ghép (0204)'),
         (p_tenant, v_item, 'external:ncc', left(p_partner || '|' || p_key, 160), COALESCE(p_by, 'system'), 'Khoá hàng NCC (0204)');
  INSERT INTO supplier_items (tenant_id, partner_code, match_key, ncc_sku, ncc_name, ncc_unit, code, item_id, created_by)
  VALUES (p_tenant, p_partner, p_key, COALESCE(p_ncc_sku, ''), COALESCE(p_ncc_name, ''), COALESCE(p_ncc_unit, ''), v_code, v_item, COALESCE(p_by, 'system'));
  RETURN v_code;
END $$;
COMMENT ON FUNCTION bizcity_supplier_item_ensure(bigint, text, text, text, text, text, text) IS 'Lấy / cấp mã tạm hàng NCC chưa ghép (0204): định danh items + mã sku "~NNNNNN", không tạo dòng DM10.';

COMMENT ON COLUMN supplier_items.id IS 'Khoá dòng hàng NCC';
COMMENT ON COLUMN supplier_items.tenant_id IS 'Đơn vị';
COMMENT ON COLUMN supplier_items.partner_code IS 'Mã nhà cung cấp';
COMMENT ON COLUMN supplier_items.match_key IS 'Khoá hàng NCC: m:<mã hàng NCC> hoặc n:<tên chuẩn hoá>, kèm |<ĐVT chuẩn hoá>';
COMMENT ON COLUMN supplier_items.ncc_sku IS 'Mã hàng theo NCC (trên hoá đơn)';
COMMENT ON COLUMN supplier_items.ncc_name IS 'Tên hàng theo NCC (lần đầu gặp)';
COMMENT ON COLUMN supplier_items.ncc_unit IS 'ĐVT theo NCC = ĐVT gốc của định danh tạm';
COMMENT ON COLUMN supplier_items.code IS 'Mã tạm (~NNNNNN) — mã sku của định danh tạm trên dòng chứng từ';
COMMENT ON COLUMN supplier_items.item_id IS 'Định danh tạm (items.item_id), không có dòng DM10';
COMMENT ON COLUMN supplier_items.status IS 'cho_ghep: chưa ghép mã mình; da_ghep: đã ghép';
COMMENT ON COLUMN supplier_items.target_sku IS 'Mã mình đã ghép';
COMMENT ON COLUMN supplier_items.target_unit IS 'ĐVT mình tương ứng ĐVT NCC';
COMMENT ON COLUMN supplier_items.ratio IS 'Tỉ lệ: 1 ĐVT NCC = ratio ĐVT mình';
COMMENT ON COLUMN supplier_items.mapped_by IS 'Người duyệt ghép mã';
COMMENT ON COLUMN supplier_items.mapped_at IS 'Lúc duyệt ghép mã';
COMMENT ON COLUMN supplier_items.created_by IS 'Người / hệ thống cấp mã tạm';
COMMENT ON COLUMN supplier_items.created_at IS 'Lúc cấp mã tạm';
COMMENT ON COLUMN supplier_items.updated_at IS 'Lúc sửa gần nhất';
