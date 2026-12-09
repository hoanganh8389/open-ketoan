// [2026-11-03 07:17 PM Johnny Chu - Chu Hoàng Anh] ADR-0020 — trụ cột 7: DG-STK-3 INVENTORY_LEDGER_MISMATCH: sổ chi tiết kho ↔ số dư TK hàng tồn kho (chép từ inventory.diagnostics.ts, R-DIAG-9)
// [2026-11-02 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W2: lane cho kiểm số dư, kho, khấu hao, lịch kiểm chuẩn — DG-CASH-1, DG-ACC-1, DG-STK-1, DG-STK-2, DG-FA-1, DG-CONF-1 (DG-PLAN-1, DG-PLAN-4 ở ledger.diag.mjs).
/**
 * Kiểm trên CSDL thật, CHỈ ĐỌC, cùng mã với app (R-DIAG-9):
 *   packages/kernel/src/modules/ledger/balance.diagnostics.ts      CASH_NEGATIVE, ACCOUNT_WRONG_SIDE (+ TRANSIT_NONZERO, DEBT_MATCH_LEDGER)
 *   packages/kernel/src/modules/inventory/inventory.diagnostics.ts COGS_STALE, STOCK_ADJUST_NO_REASON, INVENTORY_LEDGER_MISMATCH
 *   apps/api/src/modules/assets/asset.diagnostics.ts               DEPRECIATION_OPEN
 *   packages/kernel/src/modules/conformance/conformance.diagnostics.ts CONFORMANCE_STALE
 * Mức warn (enforce info). Không số tiền trong mẫu. Tài khoản tiền mặt đọc từ tài khoản ngầm định của đơn vị.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sqlCheck } from '../lib/diag.mjs';

/** Lượt Kiểm chuẩn gần nhất của một đơn vị: <thư mục>/<yyyy-mm>.jsonl chỉ ghi thêm ⇒ dòng hợp lệ cuối của tệp tháng mới nhất có dòng. */
function lastRunAt(dir) {
  if (!existsSync(dir)) return null;
  const months = readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f)).sort().reverse();
  for (const f of months) {
    const lines = readFileSync(path.join(dir, f), 'utf8').split('\n').reverse();
    for (const l of lines) {
      if (!l.trim()) continue;
      try { const at = new Date(JSON.parse(l).at); if (!Number.isNaN(at.getTime())) return at; } catch { /* nuot-loi: dòng hỏng (ghi dở) — bỏ qua như readRunLog của lõi */ }
    }
  }
  return null;
}

const CASH = `(SELECT a.code FROM accounts a WHERE a.tenant_id = l.tenant_id
                 AND EXISTS (SELECT 1 FROM posting_defaults d WHERE d.tenant_id = a.tenant_id AND d.key = 'cash' AND a.code LIKE d.account_code || '%'))`;
const COGS = `SELECT a.tenant_id, a.branch_id, right(a.doc_key, 7) AS ym, max(e.created_at) AS at
                FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id AND e.status = 'posted' AND NOT e.is_reversal
               WHERE a.doc_type = 'cogs' AND a.status = 'posted' GROUP BY 1, 2, 3`;
const DUE = `WITH m AS (SELECT gs::date AS ms, (gs + interval '1 month - 1 day')::date AS me
               FROM generate_series(date_trunc('month', current_date - 30) - interval '24 months', date_trunc('month', current_date - 30) - interval '1 month', interval '1 month') gs),
       u AS (SELECT a.tenant_id, a.id AS asset_id, a.branch_id, m.ms, to_char(m.ms, 'YYYY-MM') AS ym,
                    (extract(year FROM m.ms) * 12 + extract(month FROM m.ms) - 1)::int AS idx
               FROM assets a JOIN m ON a.start_date <= m.me
                AND (a.start_date + make_interval(months => a.useful_life_months)) > m.ms
                AND (a.status <> 'disposed' OR a.disposed_date >= m.ms)
                AND (a.opening_as_of IS NULL OR a.opening_as_of < m.me)),
       d AS (SELECT u.tenant_id, u.branch_id, u.ms, u.ym,
                    bool_and(EXISTS (SELECT 1 FROM asset_depreciations x WHERE x.asset_id = u.asset_id
                                     AND ((x.year * 12 + x.month - 1) = u.idx OR (x.covers_from IS NOT NULL AND x.covers_from <= u.idx AND u.idx < x.year * 12 + x.month - 1)))) AS done
               FROM u GROUP BY u.tenant_id, u.branch_id, u.ms, u.ym)`;

/** Sổ kho ↔ sổ cái theo (đơn vị, chi nhánh, mặt hàng) tới hôm nay; cùng công thức với INVENTORY_LEDGER_MISMATCH của app. */
const STOCK_GL = `WITH gl AS (SELECT l.tenant_id, l.branch_id, coalesce(l.product_sku, '') AS sku, sum(l.debit - l.credit) AS v FROM ledger_lines l
                   WHERE l.posting_date <= current_date
                     AND l.account_code IN (SELECT g.inventory_account FROM product_posting_groups g WHERE g.tenant_id = l.tenant_id)
                   GROUP BY 1, 2, 3),
           mv AS (SELECT m.tenant_id, m.branch_id, m.sku, sum(coalesce(m.amount, round(m.qty * c.unit_cost))) AS v, bool_or(m.amount IS NULL AND c.unit_cost IS NULL) AS uncosted
                    FROM inventory_movements m JOIN branches b ON b.id = m.branch_id LEFT JOIN branches cb ON cb.id = m.counter_branch_id
                    LEFT JOIN inventory_costs c ON c.tenant_id = m.tenant_id AND c.sku = m.sku
                     AND c.year = EXTRACT(YEAR FROM m.doc_date)::int AND c.month = EXTRACT(MONTH FROM m.doc_date)::int
                     AND c.cost_group = CASE WHEN m.kind = 'transfer_in' AND cb.id IS NOT NULL THEN coalesce(cb.accounting_unit_id, 0) ELSE coalesce(b.accounting_unit_id, 0) END
                   WHERE m.doc_date <= current_date
                   GROUP BY 1, 2, 3)
      SELECT coalesce(gl.tenant_id, mv.tenant_id) AS tenant_id, coalesce(gl.branch_id, mv.branch_id) AS branch_id, coalesce(gl.sku, mv.sku) AS sku,
             coalesce(gl.v, 0) AS gv, coalesce(mv.v, 0) AS sv, coalesce(mv.uncosted, false) AS uncosted
        FROM gl FULL JOIN mv ON mv.tenant_id = gl.tenant_id AND mv.branch_id = gl.branch_id AND mv.sku = gl.sku`;

export const checks = [
  sqlCheck({
    id: 'DG-CASH-1', code: 'CASH_NEGATIVE', title: 'Quỹ tiền mặt không âm cuối ngày',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: `SELECT count(*)::int AS n FROM (SELECT DISTINCT l.tenant_id, l.branch_id, l.account_code FROM ledger_lines l WHERE l.account_code IN ${CASH}) x`,
    sql: `WITH d AS (SELECT l.tenant_id, l.branch_id, l.account_code, l.posting_date AS day, sum(l.debit - l.credit) AS q FROM ledger_lines l
                      WHERE l.account_code IN ${CASH} GROUP BY 1, 2, 3, 4),
               r AS (SELECT d.*, sum(d.q) OVER (PARTITION BY d.tenant_id, d.branch_id, d.account_code ORDER BY d.day) AS bal FROM d)
          SELECT t.code AS tenant, b.code || ':' || r.account_code AS key, json_build_object('first_negative', min(r.day)) AS detail
            FROM r JOIN tenants t ON t.id = r.tenant_id JOIN branches b ON b.id = r.branch_id
           WHERE r.bal < 0 GROUP BY t.code, b.code, r.account_code ORDER BY min(r.day) LIMIT 200`,
  }),
  sqlCheck({
    id: 'DG-ACC-1', code: 'ACCOUNT_WRONG_SIDE', title: 'Tài khoản chỉ dư một bên không dư bên ngược lại',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: "SELECT count(*)::int AS n FROM accounts WHERE normal_side IN ('debit', 'credit')",
    sql: `SELECT t.code AS tenant, x.code || ':' || CASE WHEN x.bal > 0 THEN 'dư Nợ' ELSE 'dư Có' END AS key, NULL AS detail
            FROM (SELECT a.tenant_id, a.code, a.normal_side, sum(l.debit - l.credit) AS bal
                    FROM accounts a JOIN ledger_lines l ON l.tenant_id = a.tenant_id AND l.account_code = a.code
                   WHERE a.normal_side IN ('debit', 'credit') AND l.posting_date <= current_date
                   GROUP BY 1, 2, 3) x JOIN tenants t ON t.id = x.tenant_id
           WHERE (x.normal_side = 'debit' AND x.bal < 0) OR (x.normal_side = 'credit' AND x.bal > 0)
           ORDER BY 1, 2 LIMIT 200`,
  }),
  sqlCheck({
    id: 'DG-STK-1', code: 'COGS_STALE', title: 'Phiếu giá vốn tháng không lỗi thời',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: `SELECT count(*)::int AS n FROM (${COGS}) c`,
    sql: `SELECT t.code AS tenant, b.code || ':' || c.ym AS key, NULL AS detail
            FROM (${COGS}) c JOIN tenants t ON t.id = c.tenant_id JOIN branches b ON b.id = c.branch_id
           WHERE EXISTS (SELECT 1 FROM inventory_movements m JOIN accounting_events ev ON ev.id = m.event_id
                          WHERE m.tenant_id = c.tenant_id AND m.branch_id = c.branch_id AND to_char(m.doc_date, 'YYYY-MM') = c.ym AND ev.received_at > c.at)
           ORDER BY c.ym LIMIT 200`,
  }),
  sqlCheck({
    id: 'DG-STK-2', code: 'STOCK_ADJUST_NO_REASON', title: 'Phiếu điều chỉnh kho có lý do',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: "SELECT count(DISTINCT event_id)::int AS n FROM inventory_movements WHERE kind IN ('adjust_in', 'adjust_out')",
    sql: `SELECT DISTINCT t.code AS tenant, a.doc_key AS key, NULL AS detail
            FROM inventory_movements m JOIN accounting_events a ON a.id = m.event_id JOIN tenants t ON t.id = m.tenant_id
           WHERE m.kind IN ('adjust_in', 'adjust_out') AND coalesce(m.reason_code, '') = '' LIMIT 200`,
  }),
  sqlCheck({
    id: 'DG-STK-3', code: 'INVENTORY_LEDGER_MISMATCH', title: 'Sổ chi tiết kho khớp số dư tài khoản hàng tồn kho',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: `SELECT count(*)::int AS n FROM (${STOCK_GL}) x WHERE NOT x.uncosted`,
    sql: `SELECT t.code AS tenant, b.code || ':' || x.sku AS key, NULL AS detail
            FROM (${STOCK_GL}) x JOIN tenants t ON t.id = x.tenant_id JOIN branches b ON b.id = x.branch_id
           WHERE NOT x.uncosted AND abs(x.gv - x.sv) >= 1 ORDER BY 1, 2 LIMIT 200`,
  }),
  sqlCheck({
    id: 'DG-FA-1', code: 'DEPRECIATION_OPEN', title: 'Tháng đã qua có tài sản cần trích thì đã có phiếu khấu hao tháng',
    rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1,
    count: `${DUE} SELECT count(*)::int AS n FROM d`,
    sql: `${DUE} SELECT t.code AS tenant, b.code || ':' || d.ym AS key, NULL AS detail
            FROM d JOIN tenants t ON t.id = d.tenant_id JOIN branches b ON b.id = d.branch_id
           WHERE NOT d.done ORDER BY d.ms LIMIT 200`,
  }),
  // [2026-12-07 09:24 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-9: bảng conformance_runs đã bỏ ở 0161 (lượt Kiểm chuẩn ghi JSONL luồng "kiem-chuan") ⇒ đọc nhật ký như bản app (conformance.diagnostics.ts); thiếu DATA_DIR thì ghi chú, không lỗi
  {
    id: 'DG-CONF-1', code: 'CONFORMANCE_STALE', title: 'Lượt Kiểm chuẩn gần nhất không quá 2 ngày',
    gate: 'CONF-RUN', rules: ['R-FIX-1'], conf: [], tier: 2, enforce: 'info', weight: 1, contract: 'kernel',
    async run(ctx) {
      if (!process.env.DATA_DIR) return { examined: 0, findings: [], notes: ['chưa đặt DATA_DIR (thư mục dữ liệu của bản cài) — bỏ qua: lượt Kiểm chuẩn ghi ở <DATA_DIR>/nhat-ky/kiem-chuan (0161)'] };
      const root = path.resolve(process.env.DATA_DIR, 'nhat-ky', 'kiem-chuan');
      const tenants = await ctx.db.query(`SELECT id::text AS id, code, created_at > now() - interval '2 days' AS young FROM tenants WHERE is_active ORDER BY id`);
      const findings = [];
      for (const t of tenants) {
        const last = lastRunAt(path.join(root, t.id));
        const stale = last ? last.getTime() < Date.now() - 2 * 86_400_000 : !t.young;
        if (stale) findings.push(ctx.finding(null, null, `[${t.code}] kiem-chuan ${JSON.stringify({ last: last ? last.toISOString() : null })}`, `${t.code}:kiem-chuan`));
      }
      return { examined: tenants.length, unitBy: 'key', findings, metrics: { code: 'CONFORMANCE_STALE' } };
    },
  },
];
