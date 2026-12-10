-- [2026-12-02 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration bảng giá mua có phiên bản (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-02 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 33: BẢNG GIÁ MUA LÀ CHỨNG TỪ CÓ PHIÊN BẢN — giá mua vào sổ chứng từ (pricing.price_list),
-- mỗi lần nội dung giá đổi thêm một bản ở document_versions (chỉ thêm, có băm), liên kết applies → hợp đồng. supplier_products vẫn là
-- bản hiện hành cho bộ máy tính (như purchase_policies với pricing.policy) (đóng góp)
--
-- Một bảng giá = một NCC × một hợp đồng ('' = giá ngoài hợp đồng của NCC); giá chung (không NCC) là bảng "chung". Đơn vị khai là cột trong bảng.
--   doc_ref  mua-hang.price-list:<NCC | chung>~<số hợp đồng | ->
-- Trigger HOÃN tới lúc commit (constraint trigger, deferred): một lần lưu nhiều dòng (form, Excel, lập từ bản scan, đưa giá vào hợp đồng,
-- xoá) chỉ thành MỘT bản, và mọi đường ghi vào supplier_products đều được ghi bản — không phụ thuộc mã phân hệ nhớ gọi.
-- Nội dung bản chỉ gồm trường nghiệp vụ (không người sửa / giờ sửa) → ghi lại y nguyên không sinh bản mới (bizcity_doc_put so băm).
-- Người tạo bản: bizcity.actor của phiên (phân hệ đặt trước khi ghi), không có thì người sửa dòng mới nhất.

-- ── Khoá bảng giá của một dòng ───────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_price_list_ref(p_partner text, p_contract text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT 'mua-hang.price-list:' || COALESCE(NULLIF(regexp_replace(p_partner, '\s', '_', 'g'), ''), 'chung') || '~'
         || COALESCE(NULLIF(regexp_replace(p_contract, '\s', '_', 'g'), ''), '-');
$$;
COMMENT ON FUNCTION bizcity_price_list_ref(text, text) IS 'doc_ref của bảng giá mua (0198): mua-hang.price-list:<NCC|chung>~<số hợp đồng|->';

-- ── Ghi đầu chứng từ + bản (nếu nội dung đổi) của một bảng giá ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_price_list_put(p_tenant bigint, p_partner text, p_contract text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_partner text := COALESCE(p_partner, '');
  v_contract text := COALESCE(p_contract, '');
  v_ref text := bizcity_price_list_ref(v_partner, v_contract);
  v_rows jsonb; v_n int; v_active int; v_from date; v_created timestamptz; v_updated timestamptz; v_last_by text; v_actor text;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'sku', sku, 'unit', unit, 'branchCode', NULLIF(branch_code, ''), 'validFrom', valid_from, 'validTo', valid_to,
           'price', price, 'priceIncludesVat', price_includes_vat, 'taxCode', NULLIF(tax_code, ''), 'nccSku', NULLIF(ncc_sku, ''),
           'nccName', NULLIF(ncc_name, ''), 'isActive', is_active, 'isDefaultUnit', NULLIF(is_default_unit, false), 'warnPct', warn_pct,
           'note', NULLIF(note, '')))
           ORDER BY sku, branch_code, lower(unit), valid_from NULLS FIRST, id), '[]'::jsonb),
         count(*), count(*) FILTER (WHERE is_active), min(valid_from), min(created_at), max(updated_at)
    INTO v_rows, v_n, v_active, v_from, v_created, v_updated
    FROM supplier_products
   WHERE tenant_id = p_tenant AND COALESCE(partner_code, '') = v_partner AND COALESCE(contract_code, '') = v_contract;
  -- bảng chưa từng có trong sổ và nay rỗng: không tạo chứng từ rỗng
  IF v_n = 0 AND NOT EXISTS (SELECT 1 FROM business_documents WHERE tenant_id = p_tenant AND doc_ref = v_ref) THEN RETURN; END IF;
  SELECT updated_by INTO v_last_by FROM supplier_products
   WHERE tenant_id = p_tenant AND COALESCE(partner_code, '') = v_partner AND COALESCE(contract_code, '') = v_contract
   ORDER BY updated_at DESC LIMIT 1;
  v_actor := COALESCE(NULLIF(current_setting('bizcity.actor', true), ''), NULLIF(v_last_by, ''), 'system');
  PERFORM bizcity_doc_put(p_tenant, v_ref, 'mua-hang', 'pricing.price_list',
    COALESCE(NULLIF(v_contract, ''), NULLIF(v_partner, ''), 'GIA-CHUNG'), COALESCE(v_from, v_created::date, current_date), '', v_partner,
    'Bảng giá mua' || CASE WHEN v_contract <> '' THEN ' theo hợp đồng' WHEN v_partner <> '' THEN ' ngoài hợp đồng' ELSE ' chung' END,
    0, CASE WHEN v_active > 0 THEN 'active' WHEN v_n > 0 THEN 'inactive' ELSE 'empty' END,
    CASE WHEN v_active > 0 THEN 'in_progress' ELSE 'cancelled' END,
    jsonb_build_object('rows', v_rows),
    jsonb_strip_nulls(jsonb_build_object('lines', v_n, 'activeLines', v_active, 'contractCode', NULLIF(v_contract, ''))),
    v_actor, COALESCE(v_created, now()), COALESCE(v_updated, now()), '', NULL);
  PERFORM bizcity_doc_link(p_tenant, v_ref, 'hop-dong.contract:' || NULLIF(v_contract, ''), 'applies', v_actor);
END $$;
COMMENT ON FUNCTION bizcity_price_list_put(bigint, text, text) IS 'Ghi bảng giá mua (NCC × hợp đồng) vào sổ chứng từ pricing.price_list; bản mới ở document_versions khi nội dung đổi (0198).';

-- ── Trigger hoãn tới commit: mỗi bảng giá chạm tới ghi một lần / giao dịch ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_doc_sync_price_list() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t bigint[] := '{}'; p text[] := '{}'; c text[] := '{}'; i int; k text;
BEGIN
  IF TG_OP <> 'DELETE' THEN t := t || NEW.tenant_id; p := p || COALESCE(NEW.partner_code, ''); c := c || COALESCE(NEW.contract_code, ''); END IF;
  IF TG_OP <> 'INSERT' THEN t := t || OLD.tenant_id; p := p || COALESCE(OLD.partner_code, ''); c := c || COALESCE(OLD.contract_code, ''); END IF;
  FOR i IN 1 .. coalesce(array_length(t, 1), 0) LOOP
    k := 'bizcity_bg.k' || md5(t[i] || '|' || bizcity_price_list_ref(p[i], c[i]));
    CONTINUE WHEN current_setting(k, true) = 'x';
    PERFORM set_config(k, 'x', true);
    PERFORM bizcity_price_list_put(t[i], p[i], c[i]);
  END LOOP;
  RETURN NULL;
END $$;
COMMENT ON FUNCTION bizcity_doc_sync_price_list() IS 'Trigger hoãn (0198): giá mua đổi → ghi bảng giá vào sổ chứng từ lúc commit, mỗi bảng một lần / giao dịch.';

DROP TRIGGER IF EXISTS business_documents_sync ON supplier_products;
CREATE CONSTRAINT TRIGGER business_documents_sync AFTER INSERT OR UPDATE OR DELETE ON supplier_products
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_price_list();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT EXECUTE ON FUNCTION bizcity_price_list_ref(text, text) TO ketoan_app;
    GRANT EXECUTE ON FUNCTION bizcity_price_list_put(bigint, text, text) TO ketoan_app;
  END IF;
END $$;

-- ── Dữ liệu có sẵn: mỗi bảng giá một đầu chứng từ + bản 1 ───────────────────────────────────────────────────────────────
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT tenant_id, COALESCE(partner_code, '') AS p, COALESCE(contract_code, '') AS c FROM supplier_products LOOP
    PERFORM bizcity_price_list_put(r.tenant_id, r.p, r.c);
  END LOOP;
END $$;
