-- [2026-12-07 10:40 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration vai liên kết phiếu trả tiền NCC (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 10:40 PM Nguyễn Văn Thủy] VD — sổ chứng từ (HT18): phiếu trả tiền NCC nối vào phiếu nhập / chi phí được trả với vai
--   "Thanh toán cho" (settles) thay vì "Lập từ" (source), để Hành trình hiện đúng: Đơn đặt → Phiếu nhập → Hoá đơn / Trả tiền.
--   Phiếu trả theo "hạn sớm trước" được nối khi duyệt (posting.ts, theo khoản nợ thực trừ).
--   Chỉ đổi hàm trigger (bản 0179) + đổi vai liên kết đã có của phiếu trả tiền; không đổi chứng từ, bút toán.

CREATE OR REPLACE FUNCTION bizcity_doc_sync_purchase() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text := 'mua-hang.document:' || NEW.id;
  v_src bigint;
  v_link jsonb;
  v_id bigint;
  v_invs jsonb;
BEGIN
  -- 0179: các hoá đơn của phiếu (mảng; phần tử mở rộng thêm khoá được) — dữ liệu cũ chỉ có invoice_no.
  SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'key', CASE WHEN COALESCE(x->>'serial', '') <> '' THEN (x->>'serial') || '-' || (x->>'no') ELSE x->>'no' END,
           'date', NULLIF(x->>'date', ''), 'adjusts', NULLIF(x->>'adjusts', ''), 'supplierInvoiceId', NULLIF(x->>'supplierInvoiceId', ''),
           'label', CASE WHEN COALESCE(x->>'serial', '') <> '' THEN (x->>'serial') || '-' || (x->>'no') ELSE x->>'no' END
                    || CASE WHEN COALESCE(x->>'adjusts', '') <> '' THEN ' (điều chỉnh cho ' || (x->>'adjusts') || ')' ELSE '' END)))
    INTO v_invs
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.data->'invoices') = 'array' THEN NEW.data->'invoices' ELSE '[]'::jsonb END) x
   WHERE COALESCE(x->>'no', '') <> '';
  PERFORM bizcity_doc_put(NEW.tenant_id, v_ref, 'mua-hang', bizcity_doc_purchase_type(NEW.kind), NEW.doc_no, NEW.doc_date, NEW.branch_code,
    COALESCE(NULLIF(NEW.partner_code, ''), NEW.partner_uid, ''),
    CASE NEW.kind WHEN 'order' THEN 'Đơn đặt hàng' WHEN 'receipt' THEN 'Phiếu nhập mua' WHEN 'return' THEN 'Phiếu trả hàng NCC'
      WHEN 'cost' THEN 'Chi phí mua hàng' WHEN 'payment' THEN 'Thanh toán NCC' WHEN 'prepayment' THEN 'Trả trước NCC'
      WHEN 'rebate' THEN 'Thưởng / chiết khấu NCC' WHEN 'gift_in' THEN 'Nhận hàng tặng' WHEN 'gift_out' THEN 'Xuất hàng tặng'
      WHEN 'exchange' THEN 'Đổi hàng NCC' ELSE 'Chứng từ mua hàng' END,
    NEW.total, NEW.status,
    bizcity_doc_purchase_status(NEW.tenant_id, NEW.id, NEW.kind, NEW.status),
    to_jsonb(NEW) - ARRAY['status', 'approved_by', 'approved_at', 'created_at', 'updated_at', 'links'],
    jsonb_strip_nulls(jsonb_build_object('kind', NEW.kind, 'invoiceNo', NULLIF(NEW.invoice_no, ''), 'invoiceDate', NEW.invoice_date, 'dueDate', NEW.due_date,
      'invoices', v_invs,
      'totalBeforeTax', NEW.total_before_tax, 'totalTax', NEW.total_tax, 'demo', NULLIF(NEW.is_demo, false))),
    COALESCE(NULLIF(NEW.created_by_name, ''), NEW.created_by), NEW.created_at, NEW.updated_at,
    CASE WHEN NEW.status IN ('draft', 'pending_approval') THEN '' ELSE COALESCE(NULLIF(NEW.approved_by, ''), NEW.data->>'approvedActor', '') END,
    CASE WHEN NEW.status IN ('draft', 'pending_approval') THEN NULL ELSE NEW.approved_at END);
  -- 0221: phiếu trả tiền NCC chọn phiếu nhập → "thanh toán cho" (settles), không phải "lập từ".
  FOREACH v_src IN ARRAY COALESCE(NEW.ref_ids, '{}'::bigint[]) LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'mua-hang.document:' || v_src, CASE WHEN NEW.kind = 'payment' THEN 'settles' ELSE 'source' END, NEW.created_by);
  END LOOP;
  -- Phiếu nhập đổi (duyệt, huỷ, lập điều chỉnh, đổi đơn gốc) → tính lại tiến độ các đơn đặt nó lập từ.
  IF NEW.kind = 'receipt' THEN
    UPDATE business_documents b SET status = bizcity_doc_order_progress(o.tenant_id, o.id)
      FROM purchase_documents o
     WHERE o.tenant_id = NEW.tenant_id AND o.kind = 'order' AND o.status = 'approved'
       AND o.id = ANY(COALESCE(NEW.ref_ids, '{}'::bigint[]) || CASE WHEN TG_OP = 'UPDATE' THEN COALESCE(OLD.ref_ids, '{}'::bigint[]) ELSE '{}'::bigint[] END)
       AND b.tenant_id = o.tenant_id AND b.doc_ref = 'mua-hang.document:' || o.id
       AND b.status IS DISTINCT FROM bizcity_doc_order_progress(o.tenant_id, o.id);
  END IF;
  -- 0179: hoá đơn NCC đính vào phiếu + hoá đơn điều chỉnh → hoá đơn gốc (chỉ khi danh sách hoá đơn / trạng thái / NCC đổi).
  IF TG_OP = 'INSERT' OR NEW.data->'invoices' IS DISTINCT FROM OLD.data->'invoices' OR NEW.invoice_no IS DISTINCT FROM OLD.invoice_no
     OR NEW.status IS DISTINCT FROM OLD.status OR NEW.partner_code IS DISTINCT FROM OLD.partner_code THEN
    PERFORM bizcity_doc_link_receipt_invoices(NEW.tenant_id, NEW.id);
  END IF;
  FOR v_link IN SELECT x FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.links) = 'array' THEN NEW.links ELSE '[]'::jsonb END) x LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'ledger.event:' || (v_link ->> 'docKey'), 'ledger', NEW.created_by);
  END LOOP;
  -- Áp chính sách / chương trình: mã ở vết tính, ở dòng (program), ở phiếu thưởng → chính sách mua cùng mã.
  FOR v_id IN
    SELECT DISTINCT p.id FROM purchase_policies p
     WHERE p.tenant_id = NEW.tenant_id AND p.code IN (
       SELECT t->>'policy' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.data->'policyTrace') = 'array' THEN NEW.data->'policyTrace' ELSE '[]'::jsonb END) t
       UNION SELECT l->>'program' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.data->'lines') = 'array' THEN NEW.data->'lines' ELSE '[]'::jsonb END) l
       UNION SELECT NEW.data->'rebate'->>'policyCode')
  LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'mua-hang.policy:' || v_id, 'applies', NEW.created_by);
  END LOOP;
  -- Dùng lô: số lô (+ HSD nếu có) trên dòng khớp lô hàng đã ghi nhận.
  FOR v_id IN
    SELECT DISTINCT i.id FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.data->'lines') = 'array' THEN NEW.data->'lines' ELSE '[]'::jsonb END) l
      JOIN item_lots i ON i.tenant_id = NEW.tenant_id AND i.sku = l->>'sku' AND i.lot_no = l->>'lotNo'
       AND (COALESCE(l->>'expDate', '') = '' OR i.exp_date::text = l->>'expDate')
     WHERE COALESCE(l->>'lotNo', '') <> ''
  LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'kho.lot:' || v_id, 'uses', NEW.created_by);
  END LOOP;
  -- Thuộc hợp đồng: phiếu lập theo hợp đồng mua → hop-dong.contract:<số hợp đồng>.
  PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'hop-dong.contract:' || NULLIF(NEW.data->>'contractCode', ''), 'applies', NEW.created_by);
  RETURN NULL;
END $$;

-- Liên kết cũ: phiếu trả tiền → phiếu nhập đang ghi "source" → chuyển sang "settles".
INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by)
SELECT l.tenant_id, l.from_ref, l.to_ref, 'settles', l.created_by
  FROM document_links l JOIN business_documents b ON b.tenant_id = l.tenant_id AND b.doc_ref = l.from_ref
 WHERE l.role = 'source' AND b.doc_type = 'finance.payment' AND b.module = 'mua-hang'
ON CONFLICT (tenant_id, from_ref, to_ref, role) DO NOTHING;
DELETE FROM document_links l USING business_documents b
 WHERE b.tenant_id = l.tenant_id AND b.doc_ref = l.from_ref
   AND l.role = 'source' AND b.doc_type = 'finance.payment' AND b.module = 'mua-hang';

-- Phiếu trả tiền đã duyệt theo "hạn sớm trước": nối bù theo sổ trừ nợ (phiếu chi trừ khoản nợ của phiếu nào → thanh toán cho phiếu đó).
INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by)
SELECT DISTINCT p.tenant_id, 'mua-hang.document:' || p.id, 'mua-hang.document:' || x.id, 'settles', 'system'
  FROM purchase_documents p
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.links) = 'array' THEN p.links ELSE '[]'::jsonb END) pl
  JOIN accounting_events e1 ON e1.tenant_id = p.tenant_id AND e1.doc_key = pl->>'docKey'
  JOIN debt_items dd ON dd.tenant_id = p.tenant_id AND dd.event_id = e1.id AND dd.side = 'debit'
  JOIN debt_allocations a ON a.tenant_id = p.tenant_id AND a.debit_item_id = dd.id
  JOIN debt_items dc ON dc.id = a.credit_item_id
  JOIN accounting_events e2 ON e2.id = dc.event_id
  JOIN purchase_documents x ON x.tenant_id = p.tenant_id AND x.id <> p.id
   AND EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(x.links) = 'array' THEN x.links ELSE '[]'::jsonb END) xl WHERE xl->>'docKey' = e2.doc_key)
 WHERE p.kind = 'payment'
ON CONFLICT (tenant_id, from_ref, to_ref, role) DO NOTHING;
