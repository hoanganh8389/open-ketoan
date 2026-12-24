-- [2026-12-24 09:10 PM Johnny Chu - Chu Hoàng Anh] HOP-NHAT — duyệt migration 0271: sửa căn cứ "Đang chuyển" của hàng chuyển kho theo trạng thái thật của phiếu, bảng lần hợp nhất (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-24 09:10 PM Nguyễn Văn Thủy] HOP-NHAT — hàng chuyển kho chưa nhận xếp "Đang chuyển" theo stock_transfer_docs; bảng consolidation_runs cấu hình loại trừ khi lập báo cáo hợp nhất (đóng góp)
-- =============================================================================
-- 0271 Lần hợp nhất (docs/nghiep-vu/70-loai-tru-noi-bo.md mục "Lần hợp nhất"). KHÔNG ghi sổ, KHÔNG đổi dữ liệu cũ.
-- Số 0271: 0270 đã giữ chỗ cho NT-DM-033 (0269_dvt_ban_so_le.sql đổi sang 0270 khi gộp main, xem docs/phases/CLAIMS.md).
--
-- H1  bizcity_internal_elimination_source (thay bản 0268, giữ chữ ký): cờ pending của hàng chuyển kho lấy theo TRẠNG THÁI THẬT của
--     stock_transfer_docs (shipped / receiving = chưa nhận đủ; received / cancelled / rejected / draft = không), không theo
--     payload.status của sự việc (sự việc đầu xuất mang status 'received' dù phiếu còn shipped). Hai nguồn dòng của một phiếu:
--       (a) dòng của sự việc có doc_key = out_doc_key / in_doc_key (kể cả lần nhận in_doc_key:n) của phiếu;
--       (b) dòng giá vốn tháng (sự việc doc_type 'cogs', doc_key cogs:<CN>:<YYYY-MM>) có product_sku, nằm ở chi nhánh xuất với đối tượng
--           CN-<chi nhánh nhập> (hoặc chiều ngược lại cho đầu nhập), cùng tháng với ngày phiếu, và mã hàng có trên phiếu.
--     GIẢ ĐỊNH (b): dòng giá vốn tháng không mang số phiếu, nên gắn theo (chi nhánh xuất, chi nhánh nhập, mã hàng, tháng). Nếu cùng tháng có
--     cả phiếu đã nhận lẫn phiếu chưa nhận cùng cặp cùng mã hàng thì dòng được coi là "chưa nhận" — vô hại vì phần đang chuyển của cặp luôn
--     bị chặn bởi chênh hai vế (least(|chênh|, đang chuyển) ở bizcity_internal_elimination_pairs).
--     Tiền: giữ căn cứ cũ — phiếu chuyển tiền chưa có receipt_confirmation (0212, nơi duy nhất lưu "Xác nhận đã nhận") và payload.status <> 'received'.
--     Chuyển kho không có phiếu ở stock_transfer_docs (nguồn cũ) giữ căn cứ cũ theo payload.status.
-- H2  consolidation_runs: mỗi lần lập báo cáo hợp nhất của một kỳ — đơn vị gộp, bảng loại trừ đã duyệt, bật / tắt từng loại loại trừ,
--     quyết định từng cặp lệch, ảnh chụp kết quả. Đầu phiếu ở business_documents (accounting.consolidation_run, số HN<yy><mm>-<n>).
--     Một kỳ chỉ một lần ĐÃ DUYỆT còn hiệu lực: lần mới được duyệt thì lần cũ thành superseded.
-- Quay lui: DROP TABLE consolidation_runs; chạy lại khối L1 của 0268; xoá business_documents loại accounting.consolidation_run.
-- =============================================================================

-- ── H1 · dòng sổ nội bộ, căn cứ đang chuyển theo phiếu thật ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_internal_elimination_source(p_tenant bigint, p_from date, p_to date, p_basis text)
RETURNS TABLE(kind text, side text, line_id bigint, entry_id bigint, event_id bigint, doc_key text, doc_no text, doc_type text,
              posting_date date, in_period boolean, account_code text, debit numeric, credit numeric, partner_id bigint, partner_code text,
              branch_code text, unit_code text, counter_branch_code text, counter_unit_code text, counter_is_unit boolean, pending boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET jit = off AS $$
  WITH keys AS (
    SELECT d.key, d.account_code AS code FROM posting_defaults d
     WHERE d.tenant_id = p_tenant AND d.account_code <> ''
       AND d.key IN ('internal_receivable', 'internal_receivable_goods', 'internal_payable', 'cash_in_transit', 'goods_in_transit', 'internal_revenue', 'internal_cogs')
    UNION
    SELECT x ->> 'key', x ->> 'account_code' FROM posting_policy_versions v
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.snapshot -> 'defaults') = 'array' THEN v.snapshot -> 'defaults' ELSE '[]'::jsonb END) x
     WHERE v.tenant_id = p_tenant AND COALESCE(x ->> 'account_code', '') <> ''
       AND x ->> 'key' IN ('internal_receivable', 'internal_receivable_goods', 'internal_payable', 'cash_in_transit', 'goods_in_transit', 'internal_revenue', 'internal_cogs')
  ), pre AS (
    SELECT k.code,
           CASE k.key WHEN 'cash_in_transit' THEN 'tien_dang_chuyen' WHEN 'goods_in_transit' THEN 'hang_dang_chuyen'
                      WHEN 'internal_revenue' THEN 'ban_noi_bo' WHEN 'internal_cogs' THEN 'ban_noi_bo' ELSE 'cong_no' END AS kind,
           CASE k.key WHEN 'internal_revenue' THEN 'doanh_thu' WHEN 'internal_cogs' THEN 'gia_von' ELSE '' END AS side
      FROM keys k
    UNION ALL SELECT '1368', 'cong_no', '' UNION ALL SELECT '3368', 'cong_no', ''
    UNION ALL SELECT '1361', 'von', '' UNION ALL SELECT '3361', 'von', ''
  ), acct AS MATERIALIZED (
    SELECT DISTINCT ON (t.code) t.code, p.kind, p.side
      FROM accounts t JOIN pre p ON t.code LIKE p.code || '%'
     WHERE t.tenant_id = p_tenant
     ORDER BY t.code, length(p.code) DESC, p.kind
  ), bu AS MATERIALIZED (
    SELECT b.id, b.code,
           CASE WHEN p_basis = 'mapping'
                THEN (SELECT u.code FROM bizcity_internal_unit_at(p_tenant, b.id, p_to) r JOIN branches u ON u.id = r.unit_id)
                ELSE NULLIF(au.code, '') END AS unit
      FROM branches b LEFT JOIN accounting_units au ON au.id = b.accounting_unit_id
     WHERE b.tenant_id = p_tenant
  ), td AS MATERIALIZED (     -- phiếu chuyển kho đã xuất: trạng thái thật, mã hàng trên phiếu
    SELECT t.out_doc_key, t.in_doc_key, t.from_branch_code AS fb, t.to_branch_code AS tb, to_char(t.doc_date, 'YYYY-MM') AS ym,
           t.status IN ('shipped', 'receiving') AS open,
           ARRAY(SELECT DISTINCT x ->> 'sku' FROM jsonb_array_elements(t.lines) x WHERE COALESCE(x ->> 'sku', '') <> '') AS skus
      FROM stock_transfer_docs t
     WHERE t.tenant_id = p_tenant AND t.status <> 'draft' AND t.doc_date <= p_to
  ), l AS MATERIALIZED (
    SELECT l.id, l.entry_id, e.event_id, l.posting_date, l.account_code, l.debit, l.credit, l.branch_id, l.partner_id, l.product_sku, a.kind, a.side
      FROM ledger_lines l
      JOIN acct a ON a.code = l.account_code
      JOIN ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = p_tenant AND l.posting_date <= p_to AND (l.debit <> 0 OR l.credit <> 0)
  ), c AS (
    SELECT l.*, COALESCE(pl.code, pe.code) AS pcode
      FROM l
      LEFT JOIN partners pl ON pl.id = l.partner_id AND pl.tenant_id = p_tenant AND pl.kind = 'internal'
      LEFT JOIN LATERAL (
        SELECT p.code FROM ledger_lines x JOIN partners p ON p.id = x.partner_id AND p.tenant_id = p_tenant AND p.kind = 'internal'
         WHERE l.kind = 'ban_noi_bo' AND x.entry_id = l.entry_id
         ORDER BY x.id LIMIT 1) pe ON true
  ), r AS (
    SELECT c.*, ev.doc_key AS ev_key, ev.doc_no AS ev_no, ev.doc_type AS ev_type, ev.payload ->> 'status' AS ev_status, ev.receipt_confirmation AS ev_rc,
           ob.code AS ob_code, ob.unit AS ob_unit, cb.code AS cb_code, cb.unit AS cb_unit, COALESCE(cb.code, substr(c.pcode, 4)) AS counter_code
      FROM c
      JOIN bu ob ON ob.id = c.branch_id
      LEFT JOIN bu cb ON cb.code = substr(c.pcode, 4)
      LEFT JOIN accounting_events ev ON ev.id = c.event_id
     WHERE c.pcode IS NOT NULL AND left(c.pcode, 3) IN ('CN-', 'DV-')
  )
  SELECT r.kind, r.side, r.id, r.entry_id, r.event_id, r.ev_key, COALESCE(NULLIF(r.ev_no, ''), r.ev_key), r.ev_type,
         r.posting_date, r.posting_date >= COALESCE(p_from, '-infinity'::date), r.account_code, r.debit, r.credit, r.partner_id, r.pcode,
         r.ob_code,
         CASE WHEN r.ob_unit IS NOT NULL AND r.cb_unit IS NOT NULL AND r.ob_unit <> r.cb_unit THEN r.ob_unit ELSE r.ob_code END,
         r.counter_code,
         CASE WHEN r.ob_unit IS NOT NULL AND r.cb_unit IS NOT NULL AND r.ob_unit <> r.cb_unit THEN r.cb_unit ELSE r.counter_code END,
         left(r.pcode, 3) = 'DV-',
         CASE
           WHEN r.ev_type = 'cash_transfer' THEN COALESCE(r.ev_status, '') <> 'received' AND r.ev_rc IS NULL
           -- (a) dòng của chính phiếu chuyển kho: theo trạng thái phiếu
           WHEN tdoc.found THEN tdoc.open
           WHEN r.ev_type = 'transfer' THEN COALESCE(r.ev_status, '') <> 'received' AND r.ev_rc IS NULL
           -- (b) giá vốn tháng của hàng chuyển kho: phiếu chưa nhận cùng cặp chi nhánh, cùng tháng, có mã hàng
           WHEN r.ev_type = 'cogs' AND COALESCE(r.product_sku, '') <> '' THEN EXISTS (
             SELECT 1 FROM td WHERE td.open AND td.ym = to_char(r.posting_date, 'YYYY-MM') AND r.product_sku = ANY (td.skus)
                AND ((td.fb = r.ob_code AND td.tb = r.counter_code) OR (td.tb = r.ob_code AND td.fb = r.counter_code)))
           ELSE false
         END
    FROM r
    LEFT JOIN LATERAL (
      SELECT true AS found, bool_or(td.open) AS open FROM td
       WHERE r.ev_type = 'transfer' AND (td.out_doc_key = r.ev_key OR td.in_doc_key = r.ev_key OR r.ev_key LIKE td.in_doc_key || ':%')
       HAVING count(*) > 0) tdoc ON true
$$;
COMMENT ON FUNCTION bizcity_internal_elimination_source(bigint, date, date, text) IS
  'Dòng sổ nội bộ tới ngày cuối kỳ cho bảng loại trừ (0268, sửa 0271): loại cong_no | tien_dang_chuyen | hang_dang_chuyen | von | ban_noi_bo, đơn vị và đơn vị đối ứng theo căn cứ cost_group | mapping tại ngày cuối kỳ, in_period = từ ngày đầu kỳ, pending = phiếu chuyển tiền chưa xác nhận nhận hoặc hàng của phiếu chuyển kho chưa nhận (theo stock_transfer_docs.status, gồm dòng giá vốn tháng cùng cặp / tháng / mã hàng). Chỉ đọc.';

-- ── H2 · lần hợp nhất ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS consolidation_runs (
  id                      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id               bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_id             bigint NOT NULL REFERENCES business_documents(id) ON DELETE CASCADE,
  period                  text   NOT NULL CHECK (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  unit_codes              text[] NOT NULL DEFAULT '{}',
  elimination_document_id bigint NOT NULL REFERENCES business_documents(id),
  options                 jsonb  NOT NULL DEFAULT '{"cong_no": true, "von": true, "ban_noi_bo": true, "dang_chuyen": true, "lai_chua_thuc_hien": false}'::jsonb,
  pair_decisions          jsonb  NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(pair_decisions) = 'array'),
  result                  jsonb  NOT NULL DEFAULT '{}'::jsonb,
  status                  text   NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'returned', 'superseded')),
  created_by              text   NOT NULL DEFAULT '',
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  submitted_at            timestamptz,
  approved_by             text,
  approved_at             timestamptz,
  version                 integer NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (tenant_id, document_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS consolidation_runs_one_approved ON consolidation_runs (tenant_id, period) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS consolidation_runs_period_idx ON consolidation_runs (tenant_id, period, id DESC);
COMMENT ON TABLE  consolidation_runs IS 'Lần hợp nhất (0271): cấu hình loại trừ khi lập báo cáo hợp nhất của một kỳ — đơn vị gộp, bảng loại trừ đã duyệt, bật / tắt loại loại trừ, quyết định cặp lệch, ảnh chụp kết quả. Đầu phiếu ở business_documents (accounting.consolidation_run). Không phải sổ.';
COMMENT ON COLUMN consolidation_runs.id                      IS 'Khoá dòng';
COMMENT ON COLUMN consolidation_runs.tenant_id               IS 'Đơn vị sử dụng';
COMMENT ON COLUMN consolidation_runs.document_id             IS 'Đầu phiếu (business_documents.id, số HN<yy><mm>-<n>)';
COMMENT ON COLUMN consolidation_runs.period                  IS 'Kỳ YYYY-MM';
COMMENT ON COLUMN consolidation_runs.unit_codes              IS 'Chi nhánh gộp (mã); rỗng = mọi chi nhánh';
COMMENT ON COLUMN consolidation_runs.elimination_document_id IS 'Bảng loại trừ nội bộ đã duyệt của kỳ (business_documents accounting.internal_elimination)';
COMMENT ON COLUMN consolidation_runs.options                 IS 'Bật / tắt loại loại trừ {cong_no, von, ban_noi_bo, dang_chuyen, lai_chua_thuc_hien}';
COMMENT ON COLUMN consolidation_runs.pair_decisions          IS 'Quyết định cặp lệch [{unit_a, unit_b, kind, decision eliminate | keep, note}]; không có = keep (chỉ loại phần khớp)';
COMMENT ON COLUMN consolidation_runs.result                  IS 'Ảnh chụp kết quả: Cộng / Loại trừ / Hợp nhất theo TK cấp 1–3, tóm tắt';
COMMENT ON COLUMN consolidation_runs.status                  IS 'draft · submitted · approved · returned · superseded (bị lần duyệt sau thay)';
COMMENT ON COLUMN consolidation_runs.created_by              IS 'Người lập (actor)';
COMMENT ON COLUMN consolidation_runs.created_at              IS 'Lúc lập';
COMMENT ON COLUMN consolidation_runs.updated_at              IS 'Lúc đổi gần nhất';
COMMENT ON COLUMN consolidation_runs.submitted_at            IS 'Lúc gửi duyệt';
COMMENT ON COLUMN consolidation_runs.approved_by             IS 'Người duyệt (actor)';
COMMENT ON COLUMN consolidation_runs.approved_at             IS 'Lúc duyệt';
COMMENT ON COLUMN consolidation_runs.version                 IS 'Phiên bản (tăng mỗi lần tính lại / đổi trạng thái)';

DO $$
BEGIN
  ALTER TABLE consolidation_runs ENABLE ROW LEVEL SECURITY;
  ALTER TABLE consolidation_runs FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON consolidation_runs;
  CREATE POLICY tenant_isolation ON consolidation_runs USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE ON consolidation_runs TO ketoan_app;
    GRANT USAGE ON SEQUENCE consolidation_runs_id_seq TO ketoan_app;
    GRANT EXECUTE ON FUNCTION bizcity_internal_elimination_source(bigint, date, date, text) TO ketoan_app;
  END IF;
END $$;
