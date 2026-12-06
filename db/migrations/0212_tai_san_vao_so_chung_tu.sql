-- [2026-12-06 10:30 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration đưa nghiệp vụ tài sản vào sổ chứng từ chung, gộp bảng sửa tay số trích (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-06 10:30 PM Nguyễn Văn Thủy] VD — TÀI SẢN THÀNH CHỨNG TỪ (docs/nghiep-vu/41): asset_events trước đây mỗi tài sản một dòng, không đầu phiếu,
-- không vòng đời. Nay mỗi PHIẾU (cùng loại + cùng số phiếu) là một chứng từ ở sổ chứng từ chung, các dòng asset_events là dòng chi tiết:
--   asset_events.doc_ref = tai-san.<loại>:<số phiếu>   (không có số phiếu → tai-san.<loại>:S<id dòng>)
--   increase → asset.increase Ghi tăng · decrease → asset.decrease Ghi giảm · transfer → asset.transfer Điều chuyển
--   revaluation → asset.revalue Đánh giá lại · audit → asset.count Kiểm kê · issue → asset.issue Cấp phát · recall → asset.recall Thu hồi
-- Vòng đời: phiếu có chứng từ hạch toán (ghi tăng / giảm…) theo trạng thái chứng từ đó (nháp chờ duyệt → pending, đã ghi sổ → done, huỷ → cancelled);
-- phiếu không hạch toán → done; xoá hết dòng → cancelled (không xoá dòng sổ). Liên kết: ledger → chứng từ hạch toán; source → chứng từ mua nguồn
-- của tài sản (assets.source_event_id). Khấu hao kỳ đã vào sổ ở 0211 (asset.depreciation).
-- BỎ BẢNG asset_depreciation_overrides: sửa tay số trích thành cột của asset_depreciations (override_amount, override_reason, override_by,
-- override_at); dòng chỉ có số sửa tay (tháng chưa tính) có amount NULL. Chạy lại được. (đóng góp)

-- ── Gộp sửa tay số trích ─────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE asset_depreciations ALTER COLUMN amount DROP NOT NULL;
ALTER TABLE asset_depreciations ADD COLUMN IF NOT EXISTS override_amount numeric(20,4) CHECK (override_amount >= 0);
ALTER TABLE asset_depreciations ADD COLUMN IF NOT EXISTS override_reason text NOT NULL DEFAULT '';
ALTER TABLE asset_depreciations ADD COLUMN IF NOT EXISTS override_by text NOT NULL DEFAULT '';
ALTER TABLE asset_depreciations ADD COLUMN IF NOT EXISTS override_at timestamptz;
COMMENT ON COLUMN asset_depreciations.amount IS 'Số đã trích của tháng (lần tính gần nhất); NULL = tháng chưa tính, dòng chỉ giữ số sửa tay (0212).';
COMMENT ON COLUMN asset_depreciations.override_amount IS 'Kế toán sửa tay số trích tháng này (kèm lý do); lần tính tháng dùng số này thay số máy tính. NULL = không sửa (0212, thay bảng asset_depreciation_overrides).';

DO $$
BEGIN
  IF to_regclass('public.asset_depreciation_overrides') IS NOT NULL THEN
    INSERT INTO asset_depreciations AS d (tenant_id, asset_id, year, month, amount, override_amount, override_reason, override_by, override_at)
    SELECT a.tenant_id, o.asset_id, o.year, o.month, NULL, o.amount, o.reason, o.updated_by, o.updated_at
      FROM asset_depreciation_overrides o JOIN assets a ON a.id = o.asset_id
    ON CONFLICT (asset_id, year, month) DO UPDATE SET override_amount = EXCLUDED.override_amount, override_reason = EXCLUDED.override_reason,
      override_by = EXCLUDED.override_by, override_at = EXCLUDED.override_at;
    DROP TABLE asset_depreciation_overrides;
  END IF;
END $$;

-- ── Phiếu tài sản: định danh trên dòng ───────────────────────────────────────────────────────────────────────────────────
ALTER TABLE asset_events ADD COLUMN IF NOT EXISTS doc_ref text;
COMMENT ON COLUMN asset_events.doc_ref IS 'Phiếu chứa dòng này ở sổ chứng từ chung: tai-san.<loại>:<số phiếu> (không số phiếu → S<id>) (0212).';

CREATE OR REPLACE FUNCTION bizcity_asset_doc_kind(p_kind text, OUT ref_kind text, OUT doc_type text, OUT title text) LANGUAGE sql IMMUTABLE AS $$
  SELECT k.ref_kind, k.doc_type, k.title FROM (VALUES
    ('increase',    'increase', 'asset.increase', 'Ghi tăng tài sản'),
    ('decrease',    'decrease', 'asset.decrease', 'Ghi giảm tài sản'),
    ('transfer',    'transfer', 'asset.transfer', 'Điều chuyển tài sản'),
    ('revaluation', 'revalue',  'asset.revalue',  'Đánh giá lại tài sản'),
    ('audit',       'count',    'asset.count',    'Kiểm kê tài sản'),
    ('issue',       'issue',    'asset.issue',    'Cấp phát tài sản'),
    ('recall',      'recall',   'asset.recall',   'Thu hồi tài sản')
  ) AS k(src, ref_kind, doc_type, title) WHERE k.src = p_kind
$$;

CREATE OR REPLACE FUNCTION bizcity_asset_event_ref() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.doc_ref := 'tai-san.' || COALESCE((SELECT ref_kind FROM bizcity_asset_doc_kind(NEW.kind)), 'event') || ':'
    || COALESCE(NULLIF(left(regexp_replace(btrim(NEW.doc_no), '\s+', '-', 'g'), 120), ''), 'S' || NEW.id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asset_events_doc_ref ON asset_events;
CREATE TRIGGER asset_events_doc_ref BEFORE INSERT OR UPDATE OF kind, doc_no ON asset_events FOR EACH ROW EXECUTE FUNCTION bizcity_asset_event_ref();

-- ── Ghi một phiếu tài sản vào sổ chứng từ chung (gom mọi dòng cùng doc_ref) ─────────────────────────────────────────────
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
         jsonb_agg(jsonb_build_object('asset', a.code, 'name', a.name, 'kind', a.kind, 'date', e.event_date, 'payload', e.payload, 'note', e.note) ORDER BY e.id) AS lines,
         jsonb_agg(DISTINCT a.code) AS assets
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
    jsonb_build_object('assets', h.assets, 'lines', h.n), COALESCE(h.created_by, ''), h.created_at, h.updated_at,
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
COMMENT ON FUNCTION bizcity_doc_put_asset(bigint, text) IS 'Phiếu tài sản (mọi dòng asset_events cùng doc_ref) → sổ chứng từ chung asset.* + liên kết hạch toán / chứng từ mua nguồn (0212).';

CREATE OR REPLACE FUNCTION bizcity_doc_sync_asset() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN PERFORM bizcity_doc_put_asset(OLD.tenant_id, OLD.doc_ref); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.doc_ref IS DISTINCT FROM OLD.doc_ref) THEN PERFORM bizcity_doc_put_asset(NEW.tenant_id, NEW.doc_ref); END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_sync ON asset_events;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE OR DELETE ON asset_events FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_asset();

-- Chứng từ hạch toán của phiếu tài sản đổi trạng thái (duyệt / huỷ) → phiếu tài sản đổi theo.
CREATE OR REPLACE FUNCTION bizcity_doc_sync_asset_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text;
BEGIN
  FOR v_ref IN SELECT DISTINCT doc_ref FROM asset_events WHERE tenant_id = NEW.tenant_id AND doc_no = NEW.doc_no AND NEW.doc_no <> '' LOOP
    PERFORM bizcity_doc_put_asset(NEW.tenant_id, v_ref);
  END LOOP;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_asset_ledger ON accounting_events;
CREATE TRIGGER business_documents_asset_ledger AFTER UPDATE OF status, approved_by ON accounting_events FOR EACH ROW
  WHEN (NEW.doc_type IN ('manual', 'receipt', 'payment', 'bank_receipt', 'bank_payment') AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.approved_by IS DISTINCT FROM OLD.approved_by))
  EXECUTE FUNCTION bizcity_doc_sync_asset_ledger();

-- ── Nạp dữ liệu cũ ───────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE asset_events DISABLE TRIGGER business_documents_sync;
UPDATE asset_events SET doc_ref = 'tai-san.' || COALESCE((SELECT ref_kind FROM bizcity_asset_doc_kind(kind)), 'event') || ':'
  || COALESCE(NULLIF(left(regexp_replace(btrim(doc_no), '\s+', '-', 'g'), 120), ''), 'S' || id)
 WHERE doc_ref IS NULL;
ALTER TABLE asset_events ENABLE TRIGGER business_documents_sync;
SELECT bizcity_doc_put_asset(x.tenant_id, x.doc_ref) FROM (SELECT DISTINCT tenant_id, doc_ref FROM asset_events) x;
CREATE INDEX IF NOT EXISTS asset_events_doc_ref_idx ON asset_events (tenant_id, doc_ref);
