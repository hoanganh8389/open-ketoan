-- [2026-12-07 05:00 PM Johnny Chu - Chu Hoàng Anh] VD — duyệt migration phiếu nhập kho / phiếu xuất kho vào sổ chứng từ chung theo dòng sổ kho (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-07 05:00 PM Nguyễn Văn Thủy] VD — PHIẾU NHẬP KHO / PHIẾU XUẤT KHO là chứng từ riêng ở sổ chứng từ chung (HT18), dữ liệu gốc MỘT nơi (đóng góp)
--
-- Nguyên tắc (docs/nghiep-vu/44): mỗi lần hàng vào / ra kho chỉ ghi ở MỘT nơi — dòng sổ kho inventory_movements (do cửa ghi sổ của lõi
-- trải từ chứng từ đang hiệu lực, có phân lô inventory_lot_moves). Không lập thêm bảng dòng nhập / xuất thứ hai.
--   Phiếu nhập kho  kho.nhap:<doc_key>  stock.receipt  = các dòng hàng VÀO của một chứng từ kế toán (qty > 0)
--   Phiếu xuất kho  kho.xuat:<doc_key>  stock.issue    = các dòng hàng RA  của một chứng từ kế toán (qty < 0)
-- Phiếu tự sinh / tự cập nhật / tự huỷ theo dòng sổ kho (trigger) — sửa chứng từ cha thì phiếu theo, không nhân bản.
-- Liên kết: phiếu --ledger--> ledger.event:<doc_key> (bút toán) ; phiếu --source--> chứng từ cha (chứng từ nghiệp vụ có liên kết ledger
--   tới cùng sự việc: mua hàng, bán hàng, chuyển kho, kiểm kê, xuất điều chỉnh…). Chứng từ nhập / xuất kho khác lập thẳng ở Kho thì
--   chính sự việc đó là phiếu (không có cha).
-- Dòng của phiếu (meta.lines / ảnh chụp) chỉ là THAM CHIẾU tới dòng sổ kho: line_no + lineKey dòng của chứng từ cha → truy cấp dòng.

CREATE OR REPLACE FUNCTION bizcity_doc_put_stock(p_tenant bigint, p_event bigint) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  e record;
  d record;
  v_ref text;
  v_status text;
  v_parent text;
BEGIN
  SELECT ev.id, ev.doc_key, ev.doc_no, ev.doc_date, ev.doc_type, ev.status, ev.created_by, ev.received_at, ev.posted_at, ev.approved_by,
         ev.payload, b.code AS branch_code, COALESCE(p.code, '') AS partner_code
    INTO e
    FROM accounting_events ev LEFT JOIN branches b ON b.id = ev.branch_id LEFT JOIN partners p ON p.id = ev.partner_id
   WHERE ev.id = p_event AND ev.tenant_id = p_tenant;
  IF e.id IS NULL OR e.doc_key !~ '^[^\s]{1,180}$' THEN RETURN; END IF;

  FOR d IN SELECT x.dir FROM (VALUES ('nhap'), ('xuat')) x(dir) LOOP
    v_ref := 'kho.' || d.dir || ':' || e.doc_key;
    DECLARE
      h record;
    BEGIN
      SELECT count(*) AS n, COALESCE(sum(abs(COALESCE(m.amount, 0))), 0) AS total,
             jsonb_agg(jsonb_build_object('lineNo', m.line_no, 'lineKey', e.payload->'lines'->(m.line_no - 1)->>'lineKey', 'kind', m.kind,
               'sku', m.sku, 'itemId', m.item_id, 'name', m.name, 'unit', m.unit, 'warehouse', m.warehouse_code, 'qty', abs(m.qty),
               'amount', abs(COALESCE(m.amount, 0)), 'movementId', m.id) ORDER BY m.line_no, m.id) AS lines,
             min(m.reason_code) AS reason
        INTO h
        FROM inventory_movements m
       WHERE m.tenant_id = p_tenant AND m.event_id = p_event AND (CASE WHEN d.dir = 'nhap' THEN m.qty > 0 ELSE m.qty < 0 END);

      IF h.n = 0 THEN
        -- Hết dòng (huỷ chứng từ, sửa bỏ dòng): phiếu đã có thì huỷ, giữ dòng sổ chứng từ để truy vết.
        UPDATE business_documents SET status = 'cancelled', status_raw = 'retired', updated_at = now()
         WHERE tenant_id = p_tenant AND doc_ref = v_ref AND status <> 'cancelled';
        CONTINUE;
      END IF;
      v_status := CASE e.status WHEN 'posted' THEN 'done' WHEN 'cancelled' THEN 'cancelled' ELSE 'pending' END;
      PERFORM bizcity_doc_put(p_tenant, v_ref, 'kho', CASE d.dir WHEN 'nhap' THEN 'stock.receipt' ELSE 'stock.issue' END,
        e.doc_no, e.doc_date, COALESCE(e.branch_code, ''), e.partner_code,
        CASE d.dir WHEN 'nhap' THEN 'Phiếu nhập kho' ELSE 'Phiếu xuất kho' END, h.total, e.status, v_status,
        jsonb_build_object('lines', h.lines),
        jsonb_build_object('lines', h.lines, 'n', h.n, 'sourceDocType', e.doc_type, 'reasonCode', h.reason, 'docKey', e.doc_key),
        COALESCE(e.created_by, ''), e.received_at, COALESCE(e.posted_at, e.received_at),
        CASE WHEN v_status = 'done' THEN COALESCE(e.approved_by, '') ELSE '' END, CASE WHEN v_status = 'done' THEN e.posted_at END);
      PERFORM bizcity_doc_link(p_tenant, v_ref, 'ledger.event:' || e.doc_key, 'ledger', COALESCE(e.created_by, ''));
      FOR v_parent IN
        SELECT DISTINCT l.from_ref FROM document_links l
         WHERE l.tenant_id = p_tenant AND l.role = 'ledger' AND l.to_ref = 'ledger.event:' || e.doc_key AND l.from_ref NOT LIKE 'kho.nhap:%' AND l.from_ref NOT LIKE 'kho.xuat:%'
      LOOP
        PERFORM bizcity_doc_link(p_tenant, v_ref, v_parent, 'source', COALESCE(e.created_by, ''));
      END LOOP;
    END;
  END LOOP;
END $$;
COMMENT ON FUNCTION bizcity_doc_put_stock(bigint, bigint) IS 'Dòng sổ kho của một sự việc kế toán → Phiếu nhập kho (kho.nhap:<doc_key>, stock.receipt) / Phiếu xuất kho (kho.xuat:<doc_key>, stock.issue) ở sổ chứng từ chung + liên kết ledger / source tới chứng từ cha (0214). Dữ liệu gốc vẫn là inventory_movements.';

-- Dòng sổ kho ghi / xoá (cửa ghi sổ: xoá rồi ghi lại theo phiên bản mới) → phiếu cập nhật. Một lần mỗi câu lệnh, mỗi sự việc.
CREATE OR REPLACE FUNCTION bizcity_doc_sync_stock_ins() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT tenant_id, event_id FROM nt LOOP PERFORM bizcity_doc_put_stock(r.tenant_id, r.event_id); END LOOP;
  RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION bizcity_doc_sync_stock_del() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT tenant_id, event_id FROM ot LOOP PERFORM bizcity_doc_put_stock(r.tenant_id, r.event_id); END LOOP;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_stock_ins ON inventory_movements;
DROP TRIGGER IF EXISTS business_documents_stock_del ON inventory_movements;
CREATE TRIGGER business_documents_stock_ins AFTER INSERT ON inventory_movements REFERENCING NEW TABLE AS nt FOR EACH STATEMENT EXECUTE FUNCTION bizcity_doc_sync_stock_ins();
CREATE TRIGGER business_documents_stock_del AFTER DELETE ON inventory_movements REFERENCING OLD TABLE AS ot FOR EACH STATEMENT EXECUTE FUNCTION bizcity_doc_sync_stock_del();

-- Sự việc đổi trạng thái (ghi sổ / huỷ / người duyệt) → trạng thái phiếu theo.
CREATE OR REPLACE FUNCTION bizcity_doc_sync_stock_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inventory_movements m WHERE m.event_id = NEW.id)
     OR EXISTS (SELECT 1 FROM business_documents b WHERE b.tenant_id = NEW.tenant_id AND b.doc_ref IN ('kho.nhap:' || NEW.doc_key, 'kho.xuat:' || NEW.doc_key)) THEN
    PERFORM bizcity_doc_put_stock(NEW.tenant_id, NEW.id);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_stock_event ON accounting_events;
CREATE TRIGGER business_documents_stock_event AFTER UPDATE OF status, approved_by, doc_no, doc_date ON accounting_events FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status OR NEW.approved_by IS DISTINCT FROM OLD.approved_by OR NEW.doc_no IS DISTINCT FROM OLD.doc_no OR NEW.doc_date IS DISTINCT FROM OLD.doc_date)
  EXECUTE FUNCTION bizcity_doc_sync_stock_event();

-- Chứng từ cha gắn liên kết ledger SAU khi dòng kho đã ghi (thứ tự trong giao dịch không cố định) → nối phiếu kho về cha.
CREATE OR REPLACE FUNCTION bizcity_doc_sync_stock_parent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_key text := substr(NEW.to_ref, length('ledger.event:') + 1); v_ref text;
BEGIN
  FOR v_ref IN SELECT b.doc_ref FROM business_documents b WHERE b.tenant_id = NEW.tenant_id AND b.doc_ref IN ('kho.nhap:' || v_key, 'kho.xuat:' || v_key) LOOP
    PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, NEW.from_ref, 'source', NEW.created_by);
  END LOOP;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_stock_parent ON document_links;
CREATE TRIGGER business_documents_stock_parent AFTER INSERT ON document_links FOR EACH ROW
  WHEN (NEW.role = 'ledger' AND NEW.to_ref LIKE 'ledger.event:%' AND NEW.from_ref NOT LIKE 'kho.nhap:%' AND NEW.from_ref NOT LIKE 'kho.xuat:%')
  EXECUTE FUNCTION bizcity_doc_sync_stock_parent();

-- ── Biên bản kiểm kê (KHO02) vào sổ chứng từ chung: cha của phiếu nhập (thừa) / phiếu xuất (thiếu) chênh lệch ───────────────
-- kho.kiem-ke:<id>  inventory.count   nháp → draft · đã ghi nhận / đã xác minh → in_progress · đã quyết định → done.
-- Liên kết ledger tới các chứng từ biên bản sinh ra (điều chỉnh tồn, chuyển kho cách ly, phiếu kế toán quyết định) → trigger
-- business_documents_stock_parent nối phiếu kho của chứng từ điều chỉnh về biên bản.
CREATE OR REPLACE FUNCTION bizcity_doc_put_count(p_tenant bigint, p_id bigint) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  r record;
  v_ref text := 'kho.kiem-ke:' || p_id;
  v_key text;
BEGIN
  SELECT * INTO r FROM stock_counts WHERE id = p_id AND tenant_id = p_tenant;
  IF r.id IS NULL THEN RETURN; END IF;
  PERFORM bizcity_doc_put(p_tenant, v_ref, 'kho', 'inventory.count', r.doc_no, r.count_date, r.branch_code, '',
    'Biên bản kiểm kê kho', 0, r.status,
    CASE r.status WHEN 'draft' THEN 'draft' WHEN 'settled' THEN 'done' ELSE 'in_progress' END,
    jsonb_build_object('lines', r.lines, 'causes', r.causes, 'warehouse', r.warehouse_code, 'decisionNo', r.decision_no),
    jsonb_build_object('warehouse', r.warehouse_code, 'lines', jsonb_array_length(COALESCE(r.lines, '[]'::jsonb)), 'decisionNo', r.decision_no),
    COALESCE(r.created_by, ''), r.created_at, r.updated_at,
    CASE WHEN r.status = 'settled' THEN COALESCE(r.settled_by, '') ELSE '' END, r.settled_at);
  FOREACH v_key IN ARRAY ARRAY[r.adjust_doc_key, r.transfer_doc_key, r.journal_doc_key] LOOP
    IF COALESCE(v_key, '') <> '' THEN PERFORM bizcity_doc_link(p_tenant, v_ref, 'ledger.event:' || v_key, 'ledger', COALESCE(r.updated_by, '')); END IF;
  END LOOP;
END $$;
COMMENT ON FUNCTION bizcity_doc_put_count(bigint, bigint) IS 'Biên bản kiểm kê (stock_counts) → sổ chứng từ chung kho.kiem-ke:<id> (inventory.count) + liên kết ledger tới chứng từ chênh lệch (0214).';
CREATE OR REPLACE FUNCTION bizcity_doc_sync_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM bizcity_doc_put_count(NEW.tenant_id, NEW.id);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS business_documents_sync ON stock_counts;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE ON stock_counts FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_count();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT EXECUTE ON FUNCTION bizcity_doc_put_stock(bigint, bigint) TO ketoan_app;
    GRANT EXECUTE ON FUNCTION bizcity_doc_put_count(bigint, bigint) TO ketoan_app;
  END IF;
END $$;

-- ── Nạp dữ liệu cũ: mọi sự việc đang có dòng sổ kho ─────────────────────────────────────────────────────────────────────
SELECT bizcity_doc_put_count(tenant_id, id) FROM stock_counts;
SELECT bizcity_doc_put_stock(x.tenant_id, x.event_id) FROM (SELECT DISTINCT tenant_id, event_id FROM inventory_movements) x;
