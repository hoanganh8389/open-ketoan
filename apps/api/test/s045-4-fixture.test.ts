// [2026-12-10 05:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4: chạy fixture số dư tháng 10 trên đường của lượt test (cũ / UAR), so với số mong đợi tính tay; chỉ test, không đổi mã app
/**
 * Fixture: docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-thang-10.json — chứng từ + số mong đợi (expected)
 * tính tay theo quy tắc hạch toán (mục `derivation`), KHÔNG lấy từ chính mã đang kiểm (chỉ đạo 65 §P0).
 * Đo từ CSDL (chỉ đọc): số dư Nợ − Có từng tài khoản, theo đối tượng cho 1311 / 3312, tồn và giá trị tồn, thuế, giá vốn,
 * số chứng từ đã ghi, số sự kiện `bizcity.ledger.entry.posted`. Phải BẰNG expected; digest in ra để B4b so hai đường.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, testRuntime, type TestCtx } from './helpers.js';

const FIXTURE = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-thang-10.json', import.meta.url));
const fx = JSON.parse(readFileSync(FIXTURE, 'utf8')) as {
  documents: Array<Record<string, unknown> & { docKey: string }>;
  costing: { period: string };
  expected: Record<string, any>;
  parity: { tables: string[]; digest: string; by_table: Record<string, string> };
};

let ctx: TestCtx;
let tenantId = '';

/** Khoá sắp theo chữ, đệ quy — để digest không phụ thuộc thứ tự đọc. */
const gon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(gon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, gon((v as Record<string, unknown>)[k])])) : v;
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(gon(v))).digest('hex');

async function doSoLieu() {
  const so = (await sql<{ account: string; v: string }>`
    SELECT account_code AS account, SUM(debit - credit) AS v FROM ledger_lines WHERE tenant_id = ${tenantId}
     GROUP BY account_code HAVING SUM(debit) <> 0 OR SUM(credit) <> 0 ORDER BY account_code`.execute(db)).rows;
  const balances = Object.fromEntries(so.map((r) => [r.account, Number(r.v)]));
  const doiTuong = (await sql<{ account: string; code: string | null; v: string }>`
    SELECT l.account_code AS account, p.code, SUM(l.debit - l.credit) AS v
      FROM ledger_lines l LEFT JOIN partners p ON p.id = l.partner_id
     WHERE l.tenant_id = ${tenantId} AND l.account_code IN ('1311', '3312')
     GROUP BY l.account_code, p.code ORDER BY 1, 2`.execute(db)).rows;
  const byPartner: Record<string, Record<string, number>> = {};
  for (const r of doiTuong) (byPartner[r.account] ??= {})[r.code ?? '(không đối tượng)'] = Number(r.v);
  const [nam, thang] = fx.costing.period.split('-').map(Number);
  const ton = (await sql<{ sku: string; qty: string; value: string; unit_cost: string }>`
    SELECT sku, SUM(closing_qty) AS qty, SUM(closing_value) AS value, MAX(unit_cost) AS unit_cost
      FROM inventory_costs WHERE tenant_id = ${tenantId} AND year = ${nam} AND month = ${thang} GROUP BY sku ORDER BY sku`.execute(db)).rows;
  const stock = Object.fromEntries(ton.map((r) => [r.sku, { qty: Number(r.qty), value: Number(r.value), unit_cost: Number(r.unit_cost) }]));
  const cogsKey = fx.expected.cogs.docKey as string;
  const cogs = (await sql<{ v: string | null }>`
    SELECT SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events a ON a.id = e.event_id
     WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${cogsKey} AND l.account_code = '6321'`.execute(db)).rows[0]?.v;
  const dem = (await sql<{ docs: string; outbox: string }>`
    SELECT (SELECT count(*) FROM accounting_events WHERE tenant_id = ${tenantId} AND status = 'posted') AS docs,
           (SELECT count(*) FROM event_outbox WHERE tenant_id = ${tenantId} AND type = 'bizcity.ledger.entry.posted') AS outbox`.execute(db)).rows[0]!;
  return {
    balances_debit_minus_credit: balances,
    by_partner_debit_minus_credit: byPartner,
    stock,
    vat: { output_33311_net: -(balances['33311'] ?? 0), input_1331: balances['1331'] ?? 0 },
    cogs: { docKey: cogsKey, net_6321: Number(cogs ?? 0) },
    posted_documents: Number(dem.docs),
    outbox_ledger_entry_posted: Number(dem.outbox),
  };
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
});
afterAll(async () => { await ctx?.app.close(); });

describe(`S045-4 — fixture số dư tháng 10, số mong đợi tính tay (đường ${testRuntime()})`, () => {
  it('ghi đủ chứng từ của fixture, tính giá vốn tháng; số đo bằng số mong đợi', async () => {
    for (const d of fx.documents) {
      const r = await call(ctx, 'POST', '/api/v1/documents', d);
      expect(r.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBeLessThan(300);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
    const gv = await call(ctx, 'POST', '/api/v1/inventory/costing', fx.costing);
    expect(gv.status, JSON.stringify(gv.body)).toBe(200);

    const do_ = await doSoLieu();
    const { audit: _a, balances_check: _b, ...mongDoi } = fx.expected;
    console.info(`[S045-4] đường ${testRuntime()} digest ${digest(do_)}`);
    expect(Object.values(do_.balances_debit_minus_credit).reduce((s, v) => s + v, 0), 'Nợ = Có').toBe(0);
    expect(do_).toEqual(mongDoi);
  });

  // [2026-12-10 05:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4b: tác động CSDL đã chuẩn hoá của cùng fixture phải như nhau trên hai đường
  it('B4b — tác động CSDL đã chuẩn hoá (bỏ id, thời điểm, trace) bằng digest ghi từ đường cũ', async () => {
    const BO = /(^id$|_id$|_ids$|_at$|uid$|^trace|_hash$|^payload$|^data$|^seq$|^dedupe_key$|^correlation|^causation|^created_by$|^updated_by$|^actor)/;
    const chuan = (r: Record<string, unknown>) =>
      JSON.stringify(gon(Object.fromEntries(Object.entries(r).filter(([k]) => !BO.test(k)).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v]))));
    const bang = async (ten: string) => {
      const rows = (await sql<Record<string, unknown>>`SELECT * FROM ${sql.table(ten)} WHERE tenant_id = ${tenantId}`.execute(db)).rows;
      return rows.map(chuan).sort();
    };
    const tacDong: Record<string, string[]> = {};
    for (const t of fx.parity.tables) tacDong[t] = await bang(t);
    const theoBang = Object.fromEntries(Object.entries(tacDong).map(([t, rows]) => [t, `${rows.length} dòng ${digest(rows).slice(0, 12)}`]));
    console.info(`[B4b] đường ${testRuntime()} ${digest(tacDong)} ${JSON.stringify(theoBang)}`);
    expect(theoBang, 'từng bảng').toEqual(fx.parity.by_table);
    expect(digest(tacDong)).toBe(fx.parity.digest);
  });
});
