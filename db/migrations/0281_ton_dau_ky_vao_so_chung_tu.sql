-- [2026-12-31 11:59 AM Johnny Chu - Chu Hoàng Anh] TON-DAU — duyệt migration 0281 phiếu cân tồn đầu kỳ vào sổ chứng từ chung (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-31 11:59 AM Nguyễn Văn Thủy] TON-DAU — tồn kho đầu kỳ là một loại chứng từ: đầu phiếu, vòng đời, liên kết bút toán như số dư đầu kỳ (đóng góp)
-- =============================================================================
-- 0281 Tồn kho đầu kỳ vào sổ chứng từ chung (Document Kernel)
--   Phiếu cân tồn của trang Nhập liệu ban đầu (Tồn kho đầu kỳ) ghi thẳng sổ kế toán: accounting_events doc_type 'stock_adjustment',
--   doc_key 'khoi-dau:can-ton:<chi nhánh>:<kho>:…'. Trước đây chỉ có dòng sổ kho + bút toán, không có đầu phiếu ở business_documents.
--   Nay: trigger ghi đầu phiếu loại 'inventory.opening' (phân hệ kho, "Tồn kho đầu kỳ"), khoá 'kho.opening:<id sự việc>',
--   trạng thái theo sự việc (ghi sổ = Hoàn tất), liên kết 'ledger' tới sự việc kế toán — cùng khuôn bizcity_doc_put_ledger (0212).
--   Chỉ phiếu cân tồn khởi đầu (doc_key 'khoi-dau:can-ton:%'); phiếu điều chỉnh kho khác giữ đường riêng của phân hệ kho.
--   Bù phiếu đã có. Đường lui: DROP TRIGGER business_documents_opening_stock + DROP FUNCTION bizcity_doc_put_opening_stock,
--   xoá business_documents doc_type = 'inventory.opening'.
-- =============================================================================
CREATE OR REPLACE FUNCTION bizcity_doc_put_opening_stock(e accounting_events) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_ref text := 'kho.opening:' || e.id;
  v_status text := CASE e.status WHEN 'posted' THEN 'done' WHEN 'cancelled' THEN 'cancelled' ELSE 'pending' END;
BEGIN
  PERFORM bizcity_doc_put(
    e.tenant_id, v_ref, 'kho', 'inventory.opening', e.doc_no, e.doc_date,
    COALESCE((SELECT b.code FROM branches b WHERE b.id = e.branch_id), ''), '',
    'Tồn kho đầu kỳ', e.total, e.status, v_status,
    jsonb_build_object('payload', e.payload, 'version', e.version),
    jsonb_strip_nulls(jsonb_build_object('docKey', e.doc_key, 'description', NULLIF(COALESCE(e.payload->>'description', ''), ''),
      'warehouseCode', split_part(e.doc_key, ':', 4), 'lines', jsonb_array_length(COALESCE(e.payload->'lines', '[]'::jsonb)))),
    COALESCE(e.created_by, ''), e.received_at, COALESCE(e.posted_at, e.received_at),
    CASE WHEN v_status = 'done' THEN COALESCE(e.approved_by, e.created_by, '') ELSE '' END,
    CASE WHEN v_status = 'done' THEN e.posted_at END);
  PERFORM bizcity_doc_link(e.tenant_id, v_ref, 'ledger.event:' || e.doc_key, 'ledger', COALESCE(e.created_by, ''));
END $$;
COMMENT ON FUNCTION bizcity_doc_put_opening_stock(accounting_events) IS 'Phiếu cân tồn đầu kỳ (stock_adjustment, doc_key khoi-dau:can-ton:%) → sổ chứng từ chung loại inventory.opening + liên kết bút toán (0281).';

CREATE OR REPLACE FUNCTION bizcity_doc_sync_opening_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM bizcity_doc_put_opening_stock(NEW);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS business_documents_opening_stock ON accounting_events;
CREATE TRIGGER business_documents_opening_stock AFTER INSERT OR UPDATE ON accounting_events FOR EACH ROW
  WHEN (NEW.doc_type = 'stock_adjustment' AND NEW.doc_key LIKE 'khoi-dau:can-ton:%')
  EXECUTE FUNCTION bizcity_doc_sync_opening_stock();

-- Bù phiếu cân tồn đã ghi trước migration.
SELECT bizcity_doc_put_opening_stock(e) FROM accounting_events e
 WHERE e.doc_type = 'stock_adjustment' AND e.doc_key LIKE 'khoi-dau:can-ton:%';
