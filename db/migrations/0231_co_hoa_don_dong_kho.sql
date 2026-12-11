-- [2026-12-11 04:30 PM Johnny Chu - Chu Hoàng Anh] HOADONZ — duyệt migration cờ hoá đơn trên dòng sổ kho (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-11 04:30 PM Nguyễn Văn Thủy] HOADONZ — CỜ HOÁ ĐƠN TRÊN TỪNG DÒNG HÀNG VÀO / RA KHO (inventory_movements.hoa_don), giống ô Hoá đơn của chứng từ:
--   co_hoa_don (có hoá đơn) · bang_ke (kèm bảng kê — tương đương có hoá đơn) · cho_hoa_don (nhận hoá đơn sau, chưa có — phiếu đuôi Z)
--   · khong_hoa_don (Z — không hoá đơn). Tồn có hoá đơn của một mặt hàng = cộng dòng co_hoa_don + bang_ke; tồn Z = cho_hoa_don + khong_hoa_don.
--   Phần mềm tự ghi khi dòng vào sổ (trigger), theo chứng từ nguồn:
--     · phiếu mua (sourceRef purchase_document): theo ô Hoá đơn của phiếu (invoicePlan.mode; nhận sau mà đã có hoá đơn = có hoá đơn);
--     · phiếu nhập kho "Nhập mua chưa có chứng từ" (NHAP-CHO-MUA): chờ hoá đơn tới khi chứng từ mua duyệt — lấy theo chứng từ mua đó;
--     · chuyển kho lý do KHONG-HD (chuyển kho Z) hoặc số chứng từ đuôi Z (bill / phiếu dải riêng) → khong_hoa_don; còn lại co_hoa_don.
--   Đánh dấu lại hoá đơn của phiếu (Z → đã nhận hoá đơn / bảng kê) = duyệt lại phiếu → dòng sổ ghi lại → cờ theo phiếu. Chỉ thêm cột, dòng cũ tính lại cờ.

ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS hoa_don text NOT NULL DEFAULT 'co_hoa_don';
DO $$ BEGIN
  ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_hoa_don_check CHECK (hoa_don IN ('co_hoa_don', 'bang_ke', 'cho_hoa_don', 'khong_hoa_don'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
COMMENT ON COLUMN inventory_movements.hoa_don IS 'Cờ hoá đơn của dòng theo chứng từ nguồn: co_hoa_don · bang_ke (tương đương có hoá đơn) · cho_hoa_don (chờ, phiếu Z) · khong_hoa_don (Z). Trigger tự ghi (0231)';

CREATE OR REPLACE FUNCTION bizcity_hoa_don_dong_kho(p_tenant bigint, p_event bigint, p_reason text) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_key text; v_no text; v_payload jsonb; v_data jsonb; v_mode text;
BEGIN
  IF p_reason = 'KHONG-HD' THEN RETURN 'khong_hoa_don'; END IF;
  SELECT e.doc_key, e.doc_no, e.payload INTO v_key, v_no, v_payload FROM accounting_events e WHERE e.id = p_event;
  IF NOT FOUND THEN RETURN 'co_hoa_don'; END IF;
  IF v_payload->'sourceRef'->>'type' = 'purchase_document' AND (v_payload->'sourceRef'->>'id') ~ '^[0-9]+$' THEN
    SELECT p.data INTO v_data FROM purchase_documents p WHERE p.tenant_id = p_tenant AND p.id = (v_payload->'sourceRef'->>'id')::bigint;
  ELSIF v_payload->>'purposeCode' = 'NHAP-CHO-MUA' THEN
    SELECT p.data INTO v_data FROM purchase_documents p
     WHERE p.tenant_id = p_tenant AND p.data->>'stockReceiptKey' = v_key AND p.status = 'approved' LIMIT 1;
    IF v_data IS NULL THEN RETURN 'cho_hoa_don'; END IF;
  END IF;
  IF v_data IS NOT NULL THEN
    v_mode := v_data->'invoicePlan'->>'mode';
    IF v_mode = 'list' THEN RETURN 'bang_ke'; END IF;
    IF v_mode = 'none' THEN RETURN 'khong_hoa_don'; END IF;
    IF v_mode = 'later' AND COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(v_data->'invoices') = 'array' THEN v_data->'invoices' END), 0) = 0
       AND COALESCE(v_data->'invoice'->>'no', '') = '' THEN RETURN 'cho_hoa_don'; END IF;
  END IF;
  RETURN CASE WHEN COALESCE(v_no, '') LIKE '%Z' THEN 'khong_hoa_don' ELSE 'co_hoa_don' END;
END $$;
COMMENT ON FUNCTION bizcity_hoa_don_dong_kho(bigint, bigint, text) IS 'Cờ hoá đơn của dòng sổ kho theo chứng từ nguồn của sự việc kế toán (0231)';

CREATE OR REPLACE FUNCTION bizcity_im_hoa_don() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.hoa_don := bizcity_hoa_don_dong_kho(NEW.tenant_id, NEW.event_id, NEW.reason_code);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS inventory_movements_hoa_don ON inventory_movements;
CREATE TRIGGER inventory_movements_hoa_don BEFORE INSERT ON inventory_movements FOR EACH ROW EXECUTE FUNCTION bizcity_im_hoa_don();

-- Dòng đã có: tính lại cờ theo chứng từ nguồn.
UPDATE inventory_movements m SET hoa_don = x.v
  FROM (SELECT id, bizcity_hoa_don_dong_kho(tenant_id, event_id, reason_code) AS v FROM inventory_movements) x
 WHERE x.id = m.id AND m.hoa_don IS DISTINCT FROM x.v;

CREATE INDEX IF NOT EXISTS inventory_movements_hoa_don ON inventory_movements (tenant_id, sku, hoa_don) WHERE hoa_don <> 'co_hoa_don';
