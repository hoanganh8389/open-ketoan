-- [2026-12-09 09:00 AM Johnny Chu - Chu Hoàng Anh] TS — duyệt migration đưa seri_item_id vào sổ chứng từ tài sản (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — ĐỊNH DANH XUYÊN SUỐT (tài liệu 48, 50): mỗi thẻ CCDC / tài sản là một đối tượng duy nhất (seri_item_id, mua N cái = N thẻ).
--   Phiếu tài sản ở sổ chứng từ chung (ghi tăng, ghi giảm / thanh lý, điều chuyển, đánh giá lại, kiểm kê, cấp phát, thu hồi) nay ghi seri_item_id trên từng
--   dòng (lines[].seri) và danh sách seri ở đầu phiếu (meta.seris) — tra mọi nghiệp vụ của một đối tượng theo seri, thanh lý là thanh lý riêng đối tượng đó.
--   Tổng tiền phiếu giữ như 0213 (cộng nguyên giá các thẻ trên phiếu — giá trị đối tượng được điều chuyển / kiểm kê / cấp phát), riêng đánh giá lại
--   cộng phần chênh nguyên giá. Chỉ thay hàm + ghi lại phiếu, không đổi bảng (đóng góp)

CREATE OR REPLACE FUNCTION bizcity_doc_put_asset(p_tenant bigint, p_ref text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  h record;
  k record;
  v_led record;
  v_status text;
  v_raw text;
  v_src text;
BEGIN
  SELECT min(e.kind) AS kind, min(e.doc_no) AS doc_no, min(e.event_date) AS doc_date, count(*) AS n,
         (array_agg(b.code ORDER BY e.id))[1] AS branch_code,
         (array_agg(e.created_by ORDER BY e.id))[1] AS created_by, min(e.created_at) AS created_at, max(e.created_at) AS updated_at,
         sum(CASE WHEN e.kind = 'revaluation' THEN COALESCE((e.payload->>'costDelta')::numeric, 0) ELSE a.original_cost END) AS total,
         jsonb_agg(jsonb_build_object('asset', a.code, 'seri', a.seri_item_id, 'name', a.name, 'kind', a.kind, 'date', e.event_date, 'payload', e.payload, 'note', e.note) ORDER BY e.id) AS lines,
         jsonb_agg(DISTINCT a.code) AS assets, jsonb_agg(DISTINCT a.seri_item_id) AS seris
    INTO h
    FROM asset_events e JOIN assets a ON a.id = e.asset_id LEFT JOIN branches b ON b.id = a.branch_id
   WHERE e.tenant_id = p_tenant AND e.doc_ref = p_ref;

  IF h.n = 0 THEN
    -- Xoá hết dòng của phiếu: phiếu huỷ, giữ dòng sổ.
    UPDATE business_documents SET status = 'cancelled', status_raw = 'retired', updated_at = now()
     WHERE tenant_id = p_tenant AND doc_ref = p_ref AND status <> 'cancelled';
    RETURN;
  END IF;
  SELECT * INTO k FROM bizcity_asset_doc_kind(h.kind);

  -- Chứng từ hạch toán của phiếu: phiếu kế toán cùng số (ghi tăng / giảm lập kèm), hoặc liệt kê ở payload.postings.
  SELECT e.status, e.approved_by, e.posted_at INTO v_led
    FROM accounting_events e
   WHERE e.tenant_id = p_tenant AND h.doc_no <> '' AND e.doc_no = h.doc_no AND e.doc_type IN ('manual', 'receipt', 'payment', 'bank_receipt', 'bank_payment')
   ORDER BY e.id DESC LIMIT 1;
  v_status := CASE WHEN v_led.status IS NULL THEN 'done' WHEN v_led.status = 'posted' THEN 'done' WHEN v_led.status = 'cancelled' THEN 'cancelled' ELSE 'pending' END;
  v_raw := COALESCE(v_led.status, 'recorded');

  PERFORM bizcity_doc_put(p_tenant, p_ref, 'tai-san', k.doc_type, h.doc_no, h.doc_date, COALESCE(h.branch_code, ''), '',
    k.title, COALESCE(h.total, 0), v_raw, v_status, jsonb_build_object('lines', h.lines),
    jsonb_build_object('assets', h.assets, 'seris', h.seris, 'lines', h.n), COALESCE(h.created_by, ''), h.created_at, h.updated_at,
    CASE WHEN v_status = 'done' THEN COALESCE(v_led.approved_by, '') ELSE '' END,
    CASE WHEN v_status = 'done' THEN COALESCE(v_led.posted_at, h.updated_at) END);

  -- Liên kết hạch toán.
  FOR v_src IN
    SELECT DISTINCT 'ledger.event:' || l.doc_key FROM (
      SELECT e.doc_key FROM accounting_events e
       WHERE e.tenant_id = p_tenant AND h.doc_no <> '' AND e.doc_no = h.doc_no AND e.doc_type IN ('manual', 'receipt', 'payment', 'bank_receipt', 'bank_payment')
      UNION
      SELECT p->>'docKey' FROM asset_events ae, jsonb_array_elements(CASE WHEN jsonb_typeof(ae.payload->'postings') = 'array' THEN ae.payload->'postings' ELSE '[]'::jsonb END) p
       WHERE ae.tenant_id = p_tenant AND ae.doc_ref = p_ref) l
     WHERE l.doc_key IS NOT NULL
  LOOP
    PERFORM bizcity_doc_link(p_tenant, p_ref, v_src, 'ledger', COALESCE(h.created_by, ''));
  END LOOP;
  -- Chứng từ mua nguồn của tài sản (ghi tăng từ chứng từ, 0205).
  IF h.kind = 'increase' THEN
    FOR v_src IN
      SELECT DISTINCT 'ledger.event:' || s.doc_key FROM asset_events e JOIN assets a ON a.id = e.asset_id JOIN accounting_events s ON s.id = a.source_event_id
       WHERE e.tenant_id = p_tenant AND e.doc_ref = p_ref
    LOOP
      PERFORM bizcity_doc_link(p_tenant, p_ref, v_src, 'source', COALESCE(h.created_by, ''));
    END LOOP;
  END IF;
END $$;
COMMENT ON FUNCTION bizcity_doc_put_asset(bigint, text) IS 'Phiếu tài sản (mọi dòng asset_events cùng doc_ref) → sổ chứng từ chung asset.* (dòng mang seri_item_id) + liên kết hạch toán / chứng từ mua nguồn (0213, 0225).';

-- Ghi lại mọi phiếu tài sản đang có theo hàm mới.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT tenant_id, doc_ref FROM asset_events WHERE doc_ref IS NOT NULL LOOP
    PERFORM bizcity_doc_put_asset(r.tenant_id, r.doc_ref);
  END LOOP;
END $$;
