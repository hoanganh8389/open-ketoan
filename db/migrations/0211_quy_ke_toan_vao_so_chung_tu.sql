-- [2026-12-06 10:00 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration đưa thu, chi, chuyển tiền, phiếu kế toán, khấu hao vào sổ chứng từ chung (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — MỌI CHỨNG TỪ CÓ VÒNG ĐỜI (docs/nghiep-vu/41): chứng từ lập thẳng trên sổ kế toán (accounting_events)
-- trước đây không có dòng ở sổ chứng từ chung → không phân quyền theo vòng đời, không nối cha – con. Nay:
--   receipt / payment / bank_receipt / bank_payment  → quy.<loại>:<id>      finance.receipt · finance.cash_payment · finance.bank_receipt · finance.bank_payment
--   customer_payment (thu tiền khách từ máy bán)     → quy.customer_payment:<id>  finance.customer_receipt
--   cash_transfer (chuyển tiền nội bộ)               → quy.transfer:<id>     finance.transfer   (Chờ nhận = in_progress, Đã nhận = done)
--   manual (phiếu kế toán) / opening (số dư đầu kỳ)  → ke-toan.<loại>:<id>   accounting.journal · accounting.opening
--   depreciation (khấu hao, phân bổ kỳ)              → tai-san.depreciation:<id>  asset.depreciation
-- Vòng đời: pending → pending (nháp chờ duyệt / chờ ghi sổ) · error → pending · posted → done · cancelled → cancelled.
-- Liên kết: ledger → ledger.event:<doc_key> (cùng nút với chứng từ cha đã nối ledger, vd Thanh toán NCC → giấy báo nợ);
--   source → quy.payment_request:<id> (đề nghị thanh toán đã chi bằng phiếu này); settles → ledger.event:<doc_key> chứng từ công nợ được đối trừ.
-- BỎ BẢNG cash_transfer_confirmations: xác nhận đã nhận tiền thành cột accounting_events.receipt_confirmation (jsonb, ảnh chụp số tiền /
-- chi nhánh nhận / ngân hàng nhận / ghi chú / người / lúc) — trạng thái + người duyệt ở sổ chứng từ chung đọc từ cột này.
-- THÊM CỘT accounting_events.approved_by: người duyệt (ghi sổ) phiếu lập trong phần mềm.
-- Chạy lại được (IF NOT EXISTS / CREATE OR REPLACE); dữ liệu cũ nạp bằng SELECT gọi thẳng hàm ghi (không UPDATE bảng nguồn). (đóng góp)

-- ── Cột mới, chuyển dữ liệu, bỏ bảng ─────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE accounting_events ADD COLUMN IF NOT EXISTS approved_by text NOT NULL DEFAULT '';
ALTER TABLE accounting_events ADD COLUMN IF NOT EXISTS receipt_confirmation jsonb;
COMMENT ON COLUMN accounting_events.approved_by IS 'Người duyệt (ghi sổ) chứng từ lập trong phần mềm; rỗng = chưa duyệt / chứng từ nhận từ hệ thống khác (0211).';
COMMENT ON COLUMN accounting_events.receipt_confirmation IS 'Phiếu chuyển tiền: kế toán xác nhận đã nhận tiền {amount, toBranchCode, toBankCode, note, confirmedBy, confirmedAt}; xác nhận chỉ còn hiệu lực khi số tiền / chi nhánh nhận / ngân hàng nhận không đổi. Thay bảng cash_transfer_confirmations (0211).';

DO $$
BEGIN
  IF to_regclass('public.cash_transfer_confirmations') IS NOT NULL THEN
    UPDATE accounting_events e
       SET receipt_confirmation = jsonb_build_object('amount', c.amount, 'toBranchCode', c.to_branch_code, 'toBankCode', c.to_bank_code,
             'note', c.note, 'confirmedBy', c.confirmed_by, 'confirmedAt', to_char(c.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
      FROM cash_transfer_confirmations c
     WHERE c.event_id = e.id AND e.receipt_confirmation IS NULL;
    DROP TABLE cash_transfer_confirmations;
  END IF;
END $$;

-- ── Loại chứng từ ứng với doc_type của sổ kế toán ────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_ledger_doc_kind(p_doc_type text, OUT module text, OUT doc_type text, OUT ref_kind text, OUT title text)
  LANGUAGE sql IMMUTABLE AS $$
  SELECT k.module, k.doc_type, k.ref_kind, k.title FROM (VALUES
    ('receipt',          'quy',     'finance.receipt',          'receipt',          'Phiếu thu'),
    ('payment',          'quy',     'finance.cash_payment',     'payment',          'Phiếu chi'),
    ('bank_receipt',     'quy',     'finance.bank_receipt',     'bank_receipt',     'Giấy báo có'),
    ('bank_payment',     'quy',     'finance.bank_payment',     'bank_payment',     'Giấy báo nợ'),
    ('customer_payment', 'quy',     'finance.customer_receipt', 'customer_payment', 'Thu tiền khách hàng'),
    ('cash_transfer',    'quy',     'finance.transfer',         'transfer',         'Phiếu chuyển tiền'),
    ('manual',           'ke-toan', 'accounting.journal',       'journal',          'Phiếu kế toán'),
    ('opening',          'ke-toan', 'accounting.opening',       'opening',          'Số dư đầu kỳ'),
    ('depreciation',     'tai-san', 'asset.depreciation',       'depreciation',     'Khấu hao, phân bổ')
  ) AS k(src, module, doc_type, ref_kind, title)
  WHERE k.src = p_doc_type
$$;
COMMENT ON FUNCTION bizcity_ledger_doc_kind(text) IS 'doc_type của sổ kế toán → phân hệ, loại chứng từ chuẩn, khoá định danh, tên — cho chứng từ lập thẳng trên sổ kế toán (0211). Không có dòng = loại do phân hệ khác tự ghi vào sổ chứng từ.';

CREATE OR REPLACE FUNCTION bizcity_ledger_doc_ref(p_doc_type text, p_id bigint) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT k.module || '.' || k.ref_kind || ':' || p_id FROM bizcity_ledger_doc_kind(p_doc_type) k WHERE k.module IS NOT NULL
$$;

-- ── Ghi một chứng từ của sổ kế toán vào sổ chứng từ chung ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_doc_put_ledger(e accounting_events) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  k record;
  v_ref text;
  v_status text;
  v_raw text := e.status;
  v_conf jsonb := e.receipt_confirmation;
  v_received boolean := false;
  v_by text := e.approved_by;
  v_at timestamptz := e.posted_at;
  v_pr bigint;
BEGIN
  SELECT * INTO k FROM bizcity_ledger_doc_kind(e.doc_type);
  IF k.module IS NULL THEN RETURN; END IF;
  v_ref := k.module || '.' || k.ref_kind || ':' || e.id;

  v_status := CASE e.status WHEN 'posted' THEN 'done' WHEN 'cancelled' THEN 'cancelled' ELSE 'pending' END;
  IF e.cancel_requested_at IS NOT NULL AND e.status <> 'cancelled' THEN v_raw := 'cancel_requested'; END IF;
  -- Chuyển tiền khác chi nhánh: đã ghi nơi chuyển nhưng chưa nhận → Đang thực hiện (chờ nhận).
  IF e.doc_type = 'cash_transfer' AND e.status = 'posted' THEN
    v_received := e.payload->>'status' = 'received'
      OR COALESCE(e.payload->>'toBranchCode', '') = COALESCE(e.payload->>'branchCode', '')
      OR (v_conf IS NOT NULL
          AND abs(COALESCE((v_conf->>'amount')::numeric, 0) - e.total) < 0.005
          AND COALESCE(v_conf->>'toBranchCode', '') = COALESCE(e.payload->>'toBranchCode', '')
          AND COALESCE(v_conf->>'toBankCode', '') = COALESCE(e.payload->>'toBankCode', ''));
    IF NOT v_received THEN v_status := 'in_progress'; v_raw := 'waiting_receipt'; END IF;
    IF v_received AND v_conf IS NOT NULL THEN v_by := COALESCE(v_conf->>'confirmedBy', ''); v_at := (v_conf->>'confirmedAt')::timestamptz; END IF;
  END IF;
  IF v_status <> 'done' THEN v_by := ''; v_at := NULL; END IF;

  PERFORM bizcity_doc_put(
    e.tenant_id, v_ref, k.module, k.doc_type, e.doc_no, e.doc_date,
    COALESCE((SELECT b.code FROM branches b WHERE b.id = e.branch_id), ''),
    COALESCE((SELECT p.code FROM partners p WHERE p.id = e.partner_id), ''),
    k.title, e.total, v_raw, v_status,
    jsonb_build_object('payload', e.payload, 'version', e.version),
    jsonb_strip_nulls(jsonb_build_object('docKey', e.doc_key, 'source', NULLIF(e.source_system, 'manual'),
      'description', NULLIF(COALESCE(e.payload->>'description', ''), ''), 'reasonCode', NULLIF(COALESCE(e.payload->>'reasonCode', ''), ''),
      'toBranchCode', NULLIF(COALESCE(e.payload->>'toBranchCode', ''), ''), 'error', e.error_message,
      'cancelRequestedAt', e.cancel_requested_at, 'cancelReason', NULLIF(COALESCE(e.cancel_reason, ''), ''))),
    COALESCE(e.created_by, ''), e.received_at, COALESCE(e.posted_at, e.received_at), v_by, v_at);

  PERFORM bizcity_doc_link(e.tenant_id, v_ref, 'ledger.event:' || e.doc_key, 'ledger', COALESCE(e.created_by, ''));
  FOR v_pr IN SELECT r.id FROM payment_requests r WHERE r.tenant_id = e.tenant_id AND r.paid_event_id = e.id LOOP
    PERFORM bizcity_doc_link(e.tenant_id, v_ref, 'quy.payment_request:' || v_pr, 'source', COALESCE(e.created_by, ''));
  END LOOP;
END $$;
COMMENT ON FUNCTION bizcity_doc_put_ledger(accounting_events) IS 'Chứng từ lập thẳng trên sổ kế toán (thu, chi, báo có / nợ, thu tiền khách, chuyển tiền, phiếu kế toán, số dư đầu kỳ, khấu hao) → sổ chứng từ chung + liên kết (0211).';

CREATE OR REPLACE FUNCTION bizcity_doc_sync_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM bizcity_doc_put_ledger(NEW);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_sync ON accounting_events;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE ON accounting_events FOR EACH ROW
  WHEN (NEW.doc_type IN ('receipt', 'payment', 'bank_receipt', 'bank_payment', 'customer_payment', 'cash_transfer', 'manual', 'opening', 'depreciation'))
  EXECUTE FUNCTION bizcity_doc_sync_ledger();

-- ── Đề nghị thanh toán đã chi: nối phiếu chi về đề nghị (paid_event_id ghi sau phiếu) ──────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_doc_link_paid_request() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  e record;
BEGIN
  SELECT id, doc_type, created_by INTO e FROM accounting_events WHERE id = NEW.paid_event_id;
  IF e.id IS NOT NULL THEN
    PERFORM bizcity_doc_link(NEW.tenant_id, bizcity_ledger_doc_ref(e.doc_type, e.id), 'quy.payment_request:' || NEW.id, 'source', COALESCE(e.created_by, ''));
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_paid_link ON payment_requests;
CREATE TRIGGER business_documents_paid_link AFTER INSERT OR UPDATE OF paid_event_id ON payment_requests FOR EACH ROW
  WHEN (NEW.paid_event_id IS NOT NULL) EXECUTE FUNCTION bizcity_doc_link_paid_request();

-- ── Đối trừ công nợ: phiếu thu / chi thanh toán cho chứng từ nào (settles) ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_doc_link_settlement(p_tenant bigint, p_debit bigint, p_credit bigint, p_actor text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  d record;
  c record;
BEGIN
  SELECT e.id, e.doc_type, e.doc_key INTO d FROM debt_items i JOIN accounting_events e ON e.id = i.event_id WHERE i.id = p_debit;
  SELECT e.id, e.doc_type, e.doc_key INTO c FROM debt_items i JOIN accounting_events e ON e.id = i.event_id WHERE i.id = p_credit;
  IF d.id IS NULL OR c.id IS NULL OR d.id = c.id THEN RETURN; END IF;
  PERFORM bizcity_doc_link(p_tenant, bizcity_ledger_doc_ref(d.doc_type, d.id), 'ledger.event:' || c.doc_key, 'settles', p_actor);
  PERFORM bizcity_doc_link(p_tenant, bizcity_ledger_doc_ref(c.doc_type, c.id), 'ledger.event:' || d.doc_key, 'settles', p_actor);
END $$;
COMMENT ON FUNCTION bizcity_doc_link_settlement(bigint, bigint, bigint, text) IS 'Một lần đối trừ công nợ: chứng từ tiền (thu / chi…) nối settles tới sự việc kế toán của chứng từ được thanh toán; phía không phải chứng từ tiền (ref NULL) bỏ qua (0211).';

CREATE OR REPLACE FUNCTION bizcity_doc_sync_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM bizcity_doc_link_settlement(NEW.tenant_id, NEW.debit_item_id, NEW.credit_item_id, COALESCE(NULLIF(NEW.created_by, ''), 'system'));
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_settles ON debt_allocations;
CREATE TRIGGER business_documents_settles AFTER INSERT ON debt_allocations FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_settlement();

-- bizcity_doc_link bỏ qua đích NULL nhưng nguồn NULL thì không — chặn ở hàm ghi liên kết khi phía chứng từ tiền không có ref.
CREATE OR REPLACE FUNCTION bizcity_doc_link(p_tenant bigint, p_from text, p_to text, p_role text, p_actor text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF p_from IS NULL THEN RETURN; END IF;
  PERFORM bizcity_doc_assert_tenant(p_tenant);
  INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by)
  SELECT p_tenant, p_from, p_to, p_role, COALESCE(NULLIF(p_actor, ''), 'system')
   WHERE p_to IS NOT NULL AND p_to <> p_from AND p_to ~ '^[a-z][a-z0-9-]*\.[a-z][a-z0-9_-]*:[^\s]{1,200}$'
  ON CONFLICT (tenant_id, from_ref, to_ref, role) DO NOTHING;
END $$;
COMMENT ON FUNCTION bizcity_doc_link(bigint, text, text, text, text) IS 'Gắn liên kết chứng từ, bỏ qua nếu nguồn / đích rỗng, đích sai dạng, đã có (0156, 0211). SECURITY DEFINER + search_path ghim để trigger của module ghi được; p_tenant phải bằng bizcity.tenant_id của phiên (chưa gắn thì cho qua như RLS) (0167).';

-- ── Nạp dữ liệu cũ ───────────────────────────────────────────────────────────────────────────────────────────────────────
SELECT bizcity_doc_put_ledger(e) FROM accounting_events e
 WHERE e.doc_type IN ('receipt', 'payment', 'bank_receipt', 'bank_payment', 'customer_payment', 'cash_transfer', 'manual', 'opening', 'depreciation');
SELECT bizcity_doc_link_settlement(a.tenant_id, a.debit_item_id, a.credit_item_id, COALESCE(NULLIF(a.created_by, ''), 'system')) FROM debt_allocations a;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT EXECUTE ON FUNCTION bizcity_doc_link(bigint, text, text, text, text) TO ketoan_app;
  END IF;
END $$;
