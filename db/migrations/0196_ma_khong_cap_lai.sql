-- [2026-12-02 09:20 AM Johnny Chu - Chu Hoàng Anh] MD2-MA-KHONG-CAP-LAI — DANH MỤC THEO ADR-0001 SỬA ĐỔI 1 (MD-2): mã không cấp lại cho mặt hàng ngoài chuỗi gộp; tạo lại mặt hàng đã xoá cùng mã ⇒ gắn lại định danh cũ (chủ chốt 2026-12-02, #833)
-- =============================================================================
-- 0196 Mã đã cấp không cấp lại (MD-2, ADR-0001 sửa đổi 1 — open-silk #209).
--   Trước: xoá mặt hàng (chưa nhập xuất) rồi tạo lại cùng mã ⇒ item_id MỚI nhận mã cũ; chèn tay item_codes một mã đã đóng cho mặt hàng khác ⇒ được.
--     Hai đường đó làm số liệu theo mã của hai mặt hàng chập nhau ở báo cáo nhiều kỳ / đồng bộ hệ ngoài (lý do của R-CAT-2).
--   Nay:
--   1. bizcity_items_from_product: mã từng thuộc mặt hàng đã XOÁ (retired, KHÔNG gộp) ⇒ gắn lại chính mặt hàng đó (bật lại, mã mới bắt đầu từ ngày
--      mã cũ đóng — không chồng hiệu lực). Mặt hàng chỉ xoá được khi chưa có nhập xuất nên dùng lại định danh an toàn (MD-1: item_id không tái dùng
--      cho mặt hàng KHÁC — đây là cùng mặt hàng).
--   2. Ràng buộc item_codes_khong_cap_lai (CONSTRAINT TRIGGER, HOÃN tới commit): một (đơn vị, loại mã, mã) chỉ thuộc MỘT gốc chuỗi gộp
--      (bizcity_item_root). Hoãn vì bizcity_item_merge chuyển mã sang đích TRƯỚC rồi mới đặt merged_into_item_id — tới commit chuỗi đã đủ.
--      Không áp cho mã vạch (barcode): mã vạch là của nhà sản xuất, dữ liệu cũ hay trùng — đã có đường ghi nhận riêng (barcodeConflict, DG-ITEM-1).
--   Không sửa dòng item_codes đã có (dữ liệu cũ vi phạm, nếu có, bộ đo M-2.tai báo — xử lý bằng gộp có dấu vết).
--   Không chạm sổ, không đổi định khoản.
-- =============================================================================

-- Mặt hàng đã XOÁ (ngừng, không gộp) từng giữ mã sku này gần nhất — định danh để gắn lại; NULL = không có.
CREATE OR REPLACE FUNCTION bizcity_item_da_xoa_cua_ma(p_tenant bigint, p_sku text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT c.item_id FROM item_codes c JOIN items i ON i.item_id = c.item_id
   WHERE c.tenant_id = p_tenant AND c.kind = 'sku' AND c.code = p_sku AND c.valid_to IS NOT NULL
     AND i.status = 'retired' AND i.merged_into_item_id IS NULL
   ORDER BY c.valid_to DESC, c.id DESC LIMIT 1
$$;
COMMENT ON FUNCTION bizcity_item_da_xoa_cua_ma(bigint, text) IS '0196 (ADR-0001 sửa đổi 1): mặt hàng đã xoá (retired, không gộp) giữ mã sku gần nhất — tạo lại cùng mã thì gắn lại định danh này.';

-- Dòng danh mục mới: định danh của mã đang mở; không có thì của mặt hàng đã xoá từng giữ mã (0196); vẫn không có thì cấp mới (0070).
CREATE OR REPLACE FUNCTION bizcity_products_item_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT c.item_id INTO NEW.item_id FROM item_codes c
   WHERE c.tenant_id = NEW.tenant_id AND c.kind = 'sku' AND c.code = NEW.sku AND c.valid_to IS NULL;
  IF NEW.item_id IS NULL THEN
    NEW.item_id := bizcity_item_da_xoa_cua_ma(NEW.tenant_id, NEW.sku);
  END IF;
  IF NEW.item_id IS NULL THEN
    NEW.item_id := bizcity_ulid(COALESCE(NEW.created_at, now()));
  END IF;
  RETURN NEW;
END $$;
COMMENT ON FUNCTION bizcity_products_item_id() IS 'Dòng danh mục mới: định danh của mã đang mở; không có thì của mặt hàng đã xoá từng giữ mã (0196, ADR-0001 sửa đổi 1); vẫn không có thì cấp mới (0070).';

CREATE OR REPLACE FUNCTION bizcity_items_from_product(p products) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_id text;
  v_taken text;
  v_status text := CASE WHEN p.is_draft THEN 'draft' WHEN NOT p.is_active THEN 'retired' ELSE 'active' END;
  v_attrs jsonb := jsonb_strip_nulls(jsonb_build_object('brand', p.brand_code, 'industry', p.industry_code, 'group', p.group_code, 'type', p.type_code, 'parentSku', p.parent_sku));
BEGIN
  -- Mã đang mở mà không có dòng products (mặt hàng mồ côi: mã có trong sổ / kho, 0066) → NHẬN LẠI mặt hàng đó, không tạo mới.
  SELECT c.item_id INTO v_id FROM item_codes c WHERE c.tenant_id = p.tenant_id AND c.kind = 'sku' AND c.code = p.sku AND c.valid_to IS NULL;
  IF v_id IS NOT NULL THEN
    UPDATE items SET name = p.name, unit_base = p.unit, status = v_status, draft_codes = p.draft_codes,
           attributes = (attributes - 'orphan' - 'brand' - 'industry' - 'group' - 'type' - 'parentSku') || v_attrs,
           source_system = p.source_system, retired_at = CASE WHEN p.is_active THEN NULL ELSE COALESCE(retired_at, now()) END
     WHERE item_id = v_id;
  ELSE
    v_taken := bizcity_item_code_taken(p.tenant_id, p.sku);
    IF v_taken IS NOT NULL THEN
      RAISE EXCEPTION 'Mã % đã đổi hoặc đã gộp sang mặt hàng khác (%), không dùng lại cho hàng mới.', p.sku, v_taken USING ERRCODE = 'unique_violation';
    END IF;
    -- 0196 (ADR-0001 sửa đổi 1): mã từng thuộc mặt hàng đã XOÁ (ngừng, không gộp) ⇒ gắn lại chính mặt hàng đó, không cấp định danh mới.
    --   Trigger products_item_id đã đặt p.item_id = định danh đó; dòng items đã có ⇒ cập nhật, không chèn.
    v_id := bizcity_item_da_xoa_cua_ma(p.tenant_id, p.sku);
    IF v_id IS NULL AND p.item_id IS NOT NULL AND EXISTS (SELECT 1 FROM items WHERE item_id = p.item_id) THEN
      v_id := p.item_id;
    END IF;
    IF v_id IS NOT NULL THEN
      UPDATE items SET name = p.name, unit_base = p.unit, status = v_status, draft_codes = p.draft_codes,
             attributes = (attributes - 'orphan' - 'brand' - 'industry' - 'group' - 'type' - 'parentSku') || v_attrs,
             source_system = p.source_system, retired_at = CASE WHEN p.is_active THEN NULL ELSE COALESCE(retired_at, now()) END
       WHERE item_id = v_id;
    ELSE
      v_id := COALESCE(p.item_id, bizcity_ulid(COALESCE(p.created_at, now())));
      INSERT INTO items (item_id, tenant_id, name, unit_base, status, draft_codes, attributes, source_system, created_at, created_by, retired_at)
      VALUES (v_id, p.tenant_id, p.name, p.unit, v_status, p.draft_codes, v_attrs, p.source_system, COALESCE(p.created_at, now()), 'system:products-sync',
              CASE WHEN NOT p.is_active THEN now() END);
    END IF;
    -- Mã từng dùng: mã mới bắt đầu từ ngày mã cũ đóng (không chồng hiệu lực, R-ITEM-0).
    INSERT INTO item_codes (tenant_id, item_id, kind, code, valid_from, created_by)
    VALUES (p.tenant_id, v_id, 'sku', p.sku,
            COALESCE((SELECT max(valid_to) FROM item_codes WHERE tenant_id = p.tenant_id AND kind = 'sku' AND code = p.sku), DATE '1970-01-01'), 'system:products-sync');
  END IF;
  IF p.barcode <> '' AND NOT EXISTS (SELECT 1 FROM item_codes WHERE item_id = v_id AND kind = 'barcode' AND code = p.barcode AND valid_to IS NULL) THEN
    BEGIN
      INSERT INTO item_codes (tenant_id, item_id, kind, code, valid_from, created_by)
      VALUES (p.tenant_id, v_id, 'barcode', p.barcode,
              COALESCE((SELECT max(valid_to) FROM item_codes WHERE tenant_id = p.tenant_id AND kind = 'barcode' AND code = p.barcode), DATE '1970-01-01'), 'system:products-sync');
    EXCEPTION WHEN exclusion_violation THEN
      -- Dữ liệu cũ hay có hai mặt hàng cùng mã vạch: không làm hỏng việc ghi mặt hàng, ghi nhận để kế toán xử lý (DG-ITEM-1).
      UPDATE items SET attributes = attributes || jsonb_build_object('barcodeConflict', p.barcode) WHERE item_id = v_id;
    END;
  END IF;
  PERFORM bizcity_item_classify(p.tenant_id, v_id, p);
  PERFORM bizcity_item_fill_refs(p.tenant_id, p.sku, v_id);
  RETURN v_id;
END $$;
COMMENT ON FUNCTION bizcity_items_from_product(products) IS 'Dựng / cập nhật items + item_codes từ một dòng products (0070). 0196: mã của mặt hàng đã xoá (không gộp) ⇒ gắn lại định danh cũ (ADR-0001 sửa đổi 1).';

CREATE OR REPLACE FUNCTION bizcity_item_codes_khong_cap_lai() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_khac text;
BEGIN
  IF NEW.kind = 'barcode' THEN RETURN NULL; END IF;
  SELECT o.item_id INTO v_khac FROM item_codes o
   WHERE o.tenant_id = NEW.tenant_id AND o.kind = NEW.kind AND o.code = NEW.code AND o.item_id <> NEW.item_id
     AND bizcity_item_root(o.item_id) IS DISTINCT FROM bizcity_item_root(NEW.item_id)
   LIMIT 1;
  IF v_khac IS NOT NULL THEN
    RAISE EXCEPTION 'Mã % (%) đã cấp cho mặt hàng % — không cấp lại cho mặt hàng khác ngoài chuỗi gộp (MD-2, ADR-0001 sửa đổi 1). Hai mặt hàng là một thì gộp mã.', NEW.code, NEW.kind, v_khac
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NULL;
END $$;
COMMENT ON FUNCTION bizcity_item_codes_khong_cap_lai() IS 'MD-2 + ADR-0001 sửa đổi 1 (0196): một (đơn vị, loại mã, mã) chỉ thuộc một gốc chuỗi gộp; kiểm lúc commit (gộp chuyển mã trước khi đặt merged_into). Bỏ qua mã vạch.';

CREATE CONSTRAINT TRIGGER item_codes_khong_cap_lai AFTER INSERT ON item_codes
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bizcity_item_codes_khong_cap_lai();
