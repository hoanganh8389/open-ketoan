-- [2026-12-24 05:20 PM Johnny Chu - Chu Hoàng Anh] LOAI-TRU — duyệt migration 0268 bảng loại trừ nội bộ: hàm đọc dòng nội bộ mở rộng, bảng chụp theo kỳ, hàm ghép cặp (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-24 05:20 PM Nguyễn Văn Thủy] LOAI-TRU — bảng loại trừ nội bộ theo kỳ: ghép hai nửa của giao dịch giữa hai đơn vị để báo cáo gộp không đếm hai lần (đóng góp)
-- =============================================================================
-- 0268 Bảng loại trừ nội bộ (docs/nghiep-vu/70-loai-tru-noi-bo.md). KHÔNG ghi sổ, KHÔNG đổi dữ liệu cũ, KHÔNG đụng tờ khai thuế.
--
-- L1  bizcity_internal_elimination_source(tenant, từ, tới, căn cứ): mọi dòng sổ nội bộ tới ngày `tới`, mỗi dòng biết đơn vị và
--     đơn vị đối ứng, thuộc loại:
--       cong_no          TK của khoá internal_receivable / internal_receivable_goods / internal_payable (mọi phiên bản chính sách)
--                        và mọi TK 1368x / 3368x — đối ứng = đối tượng nội bộ CN-xxx / DV-xxx trên dòng.
--       tien_dang_chuyen TK của khoá cash_in_transit (11319) — đối ứng = đối tượng trên dòng (như 0260).
--       hang_dang_chuyen TK của khoá goods_in_transit (1579).
--       von              TK 1361x (bên cấp) / 3361x (bên nhận).
--       ban_noi_bo       TK của khoá internal_revenue (51116, side doanh_thu) / internal_cogs (6326, side gia_von); dòng này không
--                        mang đối tượng → đối ứng lấy từ đối tượng nội bộ trên dòng khác CÙNG bút toán (dòng phải thu CN-xxx).
--     Đơn vị theo căn cứ (cost_group = nhóm giá vốn, mapping = đơn vị công nợ) TẠI NGÀY CUỐI KỲ. Hai bên cùng đơn vị (hoặc một bên chưa
--     khai) thì ghép theo mã chi nhánh — để tiền / hàng đang chuyển giữa hai cửa hàng cùng đơn vị vẫn ghép được.
--     pending = dòng của phiếu chuyển tiền / chuyển kho chưa nhận (căn cứ "Đang chuyển").
-- L2  bizcity_internal_elimination_scoped(..., chi nhánh[]): dòng của L1 mà CẢ HAI bên nằm trong phạm vi (NULL = mọi chi nhánh), kèm cặp
--     (a, b), vế (a | b) và số theo chiều của vế. Cặp ghép theo ĐƠN VỊ × LOẠI, gộp mọi TK của loại (136 lẫn 336) — không ghép theo TK.
-- L3  bizcity_internal_elimination_pairs(...): mỗi cặp × loại: số hai vế, phần khớp, chênh, phần đang chuyển, phần chưa khớp.
--     Số dư (cong_no, đang chuyển, vốn) luỹ kế tới ngày cuối kỳ; bán nội bộ là phát sinh trong kỳ (từ ngày NULL = mọi ngày).
-- L4  internal_elimination_lines: ảnh chụp từng cặp × loại của một lần lập bảng (đầu phiếu ở business_documents, loại
--     accounting.internal_elimination, vòng đời Nháp → Chờ duyệt → Đã duyệt / Trả lại).
-- Quay lui: DROP TABLE internal_elimination_lines; DROP FUNCTION ba hàm trên; xoá dòng business_documents loại accounting.internal_elimination.
-- =============================================================================

-- ── L1 · dòng sổ nội bộ ─────────────────────────────────────────────────────────────────────────────────────────────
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
  ), acct AS MATERIALIZED (   -- TK sổ (kể cả con) → loại; tiền tố dài nhất thắng (1361 là vốn dù khoá phải thu khai 136)
    SELECT DISTINCT ON (t.code) t.code, p.kind, p.side
      FROM accounts t JOIN pre p ON t.code LIKE p.code || '%'
     WHERE t.tenant_id = p_tenant
     ORDER BY t.code, length(p.code) DESC, p.kind
  ), bu AS MATERIALIZED (     -- đơn vị của từng chi nhánh tại ngày cuối kỳ, tra một lần mỗi chi nhánh
    SELECT b.id, b.code,
           CASE WHEN p_basis = 'mapping'
                THEN (SELECT u.code FROM bizcity_internal_unit_at(p_tenant, b.id, p_to) r JOIN branches u ON u.id = r.unit_id)
                ELSE NULLIF(au.code, '') END AS unit
      FROM branches b LEFT JOIN accounting_units au ON au.id = b.accounting_unit_id
     WHERE b.tenant_id = p_tenant
  ), l AS MATERIALIZED (      -- nối bằng "=" trên TK để dùng chỉ mục (tenant, tài khoản, ngày)
    SELECT l.id, l.entry_id, e.event_id, l.posting_date, l.account_code, l.debit, l.credit, l.branch_id, l.partner_id, a.kind, a.side
      FROM ledger_lines l
      JOIN acct a ON a.code = l.account_code
      JOIN ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = p_tenant AND l.posting_date <= p_to AND (l.debit <> 0 OR l.credit <> 0)
  ), c AS (
    SELECT l.*, COALESCE(pl.code, pe.code) AS pcode
      FROM l
      LEFT JOIN partners pl ON pl.id = l.partner_id AND pl.tenant_id = p_tenant AND pl.kind = 'internal'
      LEFT JOIN LATERAL (     -- bán nội bộ: đối ứng từ đối tượng nội bộ trên dòng khác cùng bút toán
        SELECT p.code FROM ledger_lines x JOIN partners p ON p.id = x.partner_id AND p.tenant_id = p_tenant AND p.kind = 'internal'
         WHERE l.kind = 'ban_noi_bo' AND x.entry_id = l.entry_id
         ORDER BY x.id LIMIT 1) pe ON true
  )
  SELECT c.kind, c.side, c.id, c.entry_id, c.event_id, ev.doc_key, COALESCE(NULLIF(ev.doc_no, ''), ev.doc_key), ev.doc_type,
         c.posting_date, c.posting_date >= COALESCE(p_from, '-infinity'::date), c.account_code, c.debit, c.credit, c.partner_id, c.pcode,
         ob.code,
         CASE WHEN ob.unit IS NOT NULL AND cb.unit IS NOT NULL AND ob.unit <> cb.unit THEN ob.unit ELSE ob.code END,
         COALESCE(cb.code, substr(c.pcode, 4)),
         CASE WHEN ob.unit IS NOT NULL AND cb.unit IS NOT NULL AND ob.unit <> cb.unit THEN cb.unit ELSE COALESCE(cb.code, substr(c.pcode, 4)) END,
         left(c.pcode, 3) = 'DV-',
         (ev.doc_type IN ('cash_transfer', 'transfer') AND COALESCE(ev.payload ->> 'status', '') <> 'received' AND ev.receipt_confirmation IS NULL)
    FROM c
    JOIN bu ob ON ob.id = c.branch_id
    LEFT JOIN bu cb ON cb.code = substr(c.pcode, 4)
    LEFT JOIN accounting_events ev ON ev.id = c.event_id
   WHERE c.pcode IS NOT NULL AND left(c.pcode, 3) IN ('CN-', 'DV-')
$$;
COMMENT ON FUNCTION bizcity_internal_elimination_source(bigint, date, date, text) IS
  'Dòng sổ nội bộ tới ngày cuối kỳ cho bảng loại trừ (0268): loại cong_no | tien_dang_chuyen | hang_dang_chuyen | von | ban_noi_bo (side doanh_thu / gia_von), đơn vị và đơn vị đối ứng theo căn cứ cost_group | mapping tại ngày cuối kỳ (cùng đơn vị hoặc chưa khai → mã chi nhánh), in_period = từ ngày đầu kỳ, pending = phiếu chuyển tiền / chuyển kho chưa nhận. Chỉ đọc.';

-- ── L2 · dòng trong phạm vi, kèm cặp và vế ─────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_internal_elimination_scoped(p_tenant bigint, p_from date, p_to date, p_basis text, p_branches text[] DEFAULT NULL)
RETURNS TABLE(unit_a text, unit_b text, kind text, pos text, amount numeric, side text, line_id bigint, entry_id bigint, event_id bigint,
              doc_key text, doc_no text, doc_type text, posting_date date, in_period boolean, account_code text, debit numeric, credit numeric,
              partner_id bigint, partner_code text, branch_code text, unit_code text, counter_branch_code text, counter_unit_code text, pending boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET jit = off AS $$
  WITH s AS MATERIALIZED (SELECT * FROM bizcity_internal_elimination_source(p_tenant, p_from, p_to, p_basis)),
  su AS (SELECT DISTINCT s.unit_code FROM s WHERE p_branches IS NOT NULL AND s.branch_code = ANY (p_branches)),
  sc AS (   -- chỉ loại khi CẢ HAI bên trong phạm vi
    SELECT s.* FROM s
     WHERE s.unit_code <> s.counter_unit_code
       AND (s.kind <> 'ban_noi_bo' OR s.in_period)
       AND (p_branches IS NULL OR (s.branch_code = ANY (p_branches)
            AND (s.counter_branch_code = ANY (p_branches) OR (s.counter_is_unit AND s.counter_unit_code IN (SELECT su.unit_code FROM su)))))
  )
  SELECT CASE WHEN sc.kind = 'ban_noi_bo' THEN sc.unit_code ELSE least(sc.unit_code, sc.counter_unit_code) END,
         CASE WHEN sc.kind = 'ban_noi_bo' THEN sc.counter_unit_code ELSE greatest(sc.unit_code, sc.counter_unit_code) END,
         sc.kind,
         CASE WHEN sc.kind = 'ban_noi_bo' THEN CASE WHEN sc.side = 'doanh_thu' THEN 'a' ELSE 'b' END
              WHEN sc.unit_code = least(sc.unit_code, sc.counter_unit_code) THEN 'a' ELSE 'b' END,
         -- Số theo chiều của vế: vế a là Nợ − Có, vế b là Có − Nợ (hai nửa khớp thì bằng nhau). Bán nội bộ: doanh thu Có − Nợ, giá vốn Nợ − Có.
         CASE WHEN sc.kind = 'ban_noi_bo' THEN CASE WHEN sc.side = 'doanh_thu' THEN sc.credit - sc.debit ELSE sc.debit - sc.credit END
              WHEN sc.unit_code = least(sc.unit_code, sc.counter_unit_code) THEN sc.debit - sc.credit ELSE sc.credit - sc.debit END,
         sc.side, sc.line_id, sc.entry_id, sc.event_id, sc.doc_key, sc.doc_no, sc.doc_type, sc.posting_date, sc.in_period, sc.account_code,
         sc.debit, sc.credit, sc.partner_id, sc.partner_code, sc.branch_code, sc.unit_code, sc.counter_branch_code, sc.counter_unit_code, sc.pending
    FROM sc
$$;
COMMENT ON FUNCTION bizcity_internal_elimination_scoped(bigint, date, date, text, text[]) IS
  'Dòng nội bộ có CẢ HAI bên trong phạm vi chi nhánh (NULL = mọi chi nhánh) kèm cặp (unit_a, unit_b) × loại, vế a | b và số theo chiều của vế (0268). Bán nội bộ: unit_a = bên bán, vế a = doanh thu, vế b = giá vốn; chỉ dòng trong kỳ.';

-- ── L3 · ghép cặp ─────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION bizcity_internal_elimination_pairs(p_tenant bigint, p_from date, p_to date, p_basis text, p_branches text[] DEFAULT NULL)
RETURNS TABLE(unit_a text, unit_b text, kind text, amount_a numeric, amount_b numeric, matched numeric, diff numeric,
              in_transit numeric, unmatched numeric, diff_reason text, accounts jsonb, line_count integer)
LANGUAGE sql STABLE SECURITY INVOKER SET jit = off AS $$
  WITH x AS MATERIALIZED (SELECT * FROM bizcity_internal_elimination_scoped(p_tenant, p_from, p_to, p_basis, p_branches)),
  t AS (
    SELECT x.unit_a, x.unit_b, x.kind, x.pos, x.account_code, sum(x.amount) AS v FROM x GROUP BY 1, 2, 3, 4, 5
  ), g AS (
    SELECT x.unit_a, x.unit_b, x.kind,
           COALESCE(sum(x.amount) FILTER (WHERE x.pos = 'a'), 0) AS aa,
           COALESCE(sum(x.amount) FILTER (WHERE x.pos = 'b'), 0) AS bb,
           abs(COALESCE(sum(CASE WHEN x.pos = 'a' THEN x.amount ELSE -x.amount END) FILTER (WHERE x.pending), 0)) AS pend,
           count(*)::int AS n
      FROM x GROUP BY 1, 2, 3
  )
  SELECT g.unit_a, g.unit_b, g.kind, g.aa, g.bb,
         CASE WHEN sign(g.aa) = sign(g.bb) THEN sign(g.aa) * least(abs(g.aa), abs(g.bb)) ELSE 0 END,
         g.aa - g.bb,
         least(abs(g.aa - g.bb), g.pend),
         abs(g.aa - g.bb) - least(abs(g.aa - g.bb), g.pend),
         CASE WHEN g.aa = g.bb THEN NULL WHEN abs(g.aa - g.bb) > g.pend THEN 'unmatched' ELSE 'in_transit' END,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('pos', t.pos, 'account', t.account_code, 'amount', t.v) ORDER BY t.pos, t.account_code)
                     FROM t WHERE t.unit_a = g.unit_a AND t.unit_b = g.unit_b AND t.kind = g.kind AND t.v <> 0), '[]'::jsonb),
         g.n
    FROM g
   WHERE g.aa <> 0 OR g.bb <> 0
   ORDER BY g.unit_a, g.unit_b, g.kind
$$;
COMMENT ON FUNCTION bizcity_internal_elimination_pairs(bigint, date, date, text, text[]) IS
  'Ghép hai nửa nội bộ theo cặp đơn vị × loại (0268): amount_a / amount_b theo chiều của vế, matched = phần chung cùng dấu (được loại), diff = a − b, in_transit = phần chênh có căn cứ phiếu chuyển chưa nhận, unmatched = phần chênh còn lại (không tự cân), diff_reason in_transit | unmatched | NULL. accounts = số từng TK của từng vế.';

-- ── L4 · bảng chụp theo kỳ ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS internal_elimination_lines (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id    bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_id  bigint NOT NULL REFERENCES business_documents(id) ON DELETE CASCADE,
  period_from  date   NOT NULL,
  period_to    date   NOT NULL,
  unit_a       text   NOT NULL,
  unit_b       text   NOT NULL,
  kind         text   NOT NULL CHECK (kind IN ('cong_no', 'ban_noi_bo', 'tien_dang_chuyen', 'hang_dang_chuyen', 'von')),
  amount_a     numeric(20,2) NOT NULL DEFAULT 0,
  amount_b     numeric(20,2) NOT NULL DEFAULT 0,
  matched      numeric(20,2) NOT NULL DEFAULT 0,
  diff         numeric(20,2) NOT NULL DEFAULT 0,
  in_transit   numeric(20,2) NOT NULL DEFAULT 0,
  diff_reason  text CHECK (diff_reason IN ('in_transit', 'unmatched')),
  accounts     jsonb  NOT NULL DEFAULT '[]'::jsonb,
  source       jsonb  NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (period_from <= period_to)
);
CREATE INDEX IF NOT EXISTS internal_elimination_lines_doc_idx ON internal_elimination_lines (tenant_id, document_id);
CREATE INDEX IF NOT EXISTS internal_elimination_lines_ky_idx ON internal_elimination_lines (tenant_id, period_to, unit_a, unit_b);
COMMENT ON TABLE  internal_elimination_lines IS 'Dòng của một lần lập Bảng loại trừ nội bộ (0268): mỗi cặp đơn vị × loại, số hai bên, phần khớp được loại, chênh và lý do. Đầu phiếu ở business_documents (accounting.internal_elimination). Không phải sổ: không bút toán nào sinh từ đây.';
COMMENT ON COLUMN internal_elimination_lines.id          IS 'Khoá dòng';
COMMENT ON COLUMN internal_elimination_lines.tenant_id   IS 'Đơn vị sử dụng';
COMMENT ON COLUMN internal_elimination_lines.document_id IS 'Lần lập bảng (business_documents.id)';
COMMENT ON COLUMN internal_elimination_lines.period_from IS 'Đầu kỳ';
COMMENT ON COLUMN internal_elimination_lines.period_to   IS 'Cuối kỳ';
COMMENT ON COLUMN internal_elimination_lines.unit_a      IS 'Đơn vị thứ nhất (bán nội bộ: bên bán)';
COMMENT ON COLUMN internal_elimination_lines.unit_b      IS 'Đơn vị thứ hai (bán nội bộ: bên mua)';
COMMENT ON COLUMN internal_elimination_lines.kind        IS 'cong_no · ban_noi_bo · tien_dang_chuyen · hang_dang_chuyen · von';
COMMENT ON COLUMN internal_elimination_lines.amount_a    IS 'Số bên a (công nợ / đang chuyển / vốn: Nợ − Có luỹ kế; bán nội bộ: doanh thu trong kỳ)';
COMMENT ON COLUMN internal_elimination_lines.amount_b    IS 'Số bên b (Có − Nợ luỹ kế; bán nội bộ: giá vốn trong kỳ)';
COMMENT ON COLUMN internal_elimination_lines.matched     IS 'Phần khớp hai bên, được loại khi gộp';
COMMENT ON COLUMN internal_elimination_lines.diff        IS 'Chênh a − b (không tự cân)';
COMMENT ON COLUMN internal_elimination_lines.in_transit  IS 'Phần chênh có căn cứ phiếu chuyển chưa nhận';
COMMENT ON COLUMN internal_elimination_lines.diff_reason IS 'in_transit đang chuyển · unmatched chưa khớp · NULL khớp';
COMMENT ON COLUMN internal_elimination_lines.accounts    IS 'Số từng tài khoản của từng vế [{pos, account, amount}]';
COMMENT ON COLUMN internal_elimination_lines.source      IS 'Chứng từ nguồn {events: [id], docNos: [số]}';
COMMENT ON COLUMN internal_elimination_lines.created_at  IS 'Lúc chụp';

DO $$
BEGIN
  ALTER TABLE internal_elimination_lines ENABLE ROW LEVEL SECURITY;
  ALTER TABLE internal_elimination_lines FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON internal_elimination_lines;
  CREATE POLICY tenant_isolation ON internal_elimination_lines USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT ON internal_elimination_lines TO ketoan_app;
    GRANT USAGE ON SEQUENCE internal_elimination_lines_id_seq TO ketoan_app;
    GRANT EXECUTE ON FUNCTION bizcity_internal_elimination_source(bigint, date, date, text),
      bizcity_internal_elimination_scoped(bigint, date, date, text, text[]),
      bizcity_internal_elimination_pairs(bigint, date, date, text, text[]) TO ketoan_app;
  END IF;
END $$;
