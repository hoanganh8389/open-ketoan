-- [2026-12-04 10:55 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration đưa phiếu ghép mã hàng NCC vào sổ chứng từ chung (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 10:55 PM Nguyễn Văn Thủy] HD — PHIẾU GHÉP MÃ VÀO SỔ CHỨNG TỪ CHUNG (Document Kernel, docs/nghiep-vu/26 · 39):
-- doc_ref mua-hang.item_mapping:<id> · doc_type inventory.item_mapping (đổi định danh tồn kho) · vòng đời: chưa đề nghị = không vào sổ;
-- chờ duyệt → pending; đã ghép → done; bị từ chối (về chờ ghép sau khi đã đề nghị) → draft. Phiên bản qua document_versions (bizcity_doc_put).
-- Liên kết `ledger` tới phiếu chuyển mã trong kho đã ghi sổ (mua-hang.ghep-ma:<id>-<n>). Nội dung chuyên môn giữ ở supplier_items. (đóng góp)
CREATE OR REPLACE FUNCTION bizcity_doc_sync_item_mapping() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text := 'mua-hang.item_mapping:' || NEW.id;
  d jsonb;
BEGIN
  IF NEW.proposed_at IS NULL AND NEW.mapped_at IS NULL THEN RETURN NULL; END IF;
  PERFORM bizcity_doc_put(
    NEW.tenant_id, v_ref, 'mua-hang', 'inventory.item_mapping',
    'GM-' || substr(NEW.code, 2), COALESCE(NEW.mapped_at, NEW.proposed_at)::date, '', NEW.partner_code,
    'Phiếu ghép mã hàng NCC', COALESCE((SELECT sum((x->>'value')::numeric) FROM jsonb_array_elements(NEW.reclass_docs) x), 0),
    NEW.status,
    CASE NEW.status WHEN 'cho_duyet' THEN 'pending' WHEN 'da_ghep' THEN 'done' ELSE 'draft' END,
    to_jsonb(NEW) - ARRAY['status', 'created_at', 'updated_at'],
    jsonb_strip_nulls(jsonb_build_object('nccSku', NULLIF(NEW.ncc_sku, ''), 'nccName', NEW.ncc_name, 'code', NEW.code,
      'sku', COALESCE(NEW.target_sku, NEW.proposed_sku), 'unit', COALESCE(NEW.target_unit, NEW.proposed_unit))),
    COALESCE(NEW.proposed_by, NEW.created_by, ''), NEW.created_at, NEW.updated_at,
    COALESCE(NEW.mapped_by, ''), NEW.mapped_at);
  FOR d IN SELECT * FROM jsonb_array_elements(NEW.reclass_docs) LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, d->>'docKey', 'ledger', COALESCE(NEW.mapped_by, 'system'));
  END LOOP;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_sync ON supplier_items;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE ON supplier_items FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_item_mapping();
COMMENT ON FUNCTION bizcity_doc_sync_item_mapping() IS 'Phiếu ghép mã hàng NCC (supplier_items đã đề nghị / đã ghép) → sổ chứng từ chung inventory.item_mapping (0208)';
