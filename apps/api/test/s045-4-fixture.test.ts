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
import { auditRows, call, setupTenant, testRuntime, type TestCtx } from './helpers.js';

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
  // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: đo cả bút toán giá vốn của từng phiếu (doc_type cogs), phiếu tháng cũ nếu có (đóng góp)
  const cogsKey = fx.expected.cogs.docKey as string;
  const cogs = (await sql<{ v: string | null }>`
    SELECT SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events a ON a.id = e.event_id
     WHERE a.tenant_id = ${tenantId} AND (a.doc_key = ${cogsKey} OR e.doc_type = 'cogs') AND l.account_code = '6321'`.execute(db)).rows[0]?.v;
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

// [2026-12-10 10:48 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 2: kết chuyển tháng 10 sang 911 → 4212, khoá kỳ, ghi sau khi khoá bị chặn; số mong đợi tính tay
const FIXTURE2 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-thang-10-ket-chuyen.json', import.meta.url));
const fx2 = JSON.parse(readFileSync(FIXTURE2, 'utf8')) as {
  closing: { period: string; branchCodes: string[] };
  lock: { year: number; month: number };
  after_lock_document: Record<string, unknown> & { docKey: string };
  expected: Record<string, any>;
};

describe(`S045-4 lát 2 — kết chuyển, khoá kỳ (đường ${testRuntime()})`, () => {
  let ctx2: TestCtx;
  let tid = '';
  const soDu = async () => Object.fromEntries((await sql<{ account: string; v: string }>`
    SELECT account_code AS account, SUM(debit - credit) AS v FROM ledger_lines WHERE tenant_id = ${tid} GROUP BY account_code ORDER BY account_code`.execute(db)).rows
    .map((r) => [r.account, Number(r.v)]));

  beforeAll(async () => {
    ctx2 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx2.tenantCode).executeTakeFirstOrThrow()).id);
    for (const d of fx.documents) {
      const r = await call(ctx2, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
    expect((await call(ctx2, 'POST', '/api/v1/inventory/costing', fx.costing)).status).toBe(200);
  });
  afterAll(async () => { await ctx2?.app.close(); });

  it('kết chuyển tháng 10: bút toán và số dư sau kết chuyển bằng số tính tay', async () => {
    const r = await call(ctx2, 'POST', '/api/v1/closing/run', fx2.closing);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const e = fx2.expected.closing;
    expect(r.body.data?.[0], JSON.stringify(r.body)).toMatchObject({ status: e.status, profit: e.profit });

    // Phát sinh của phiếu kết chuyển theo tài khoản = cộng từ các cặp Nợ / Có tính tay.
    const mong: Record<string, [number, number]> = {};
    for (const [no, co, tien] of e.lines_debit_credit as Array<[string, string, number]>) {
      (mong[no] ??= [0, 0])[0] += tien;
      (mong[co] ??= [0, 0])[1] += tien;
    }
    const thuc = Object.fromEntries((await sql<{ account: string; d: string; c: string }>`
      SELECT l.account_code AS account, SUM(l.debit) AS d, SUM(l.credit) AS c
        FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id JOIN accounting_events a ON a.id = le.event_id
       WHERE a.tenant_id = ${tid} AND a.doc_key = ${e.docKey} AND le.status = 'posted' AND NOT le.is_reversal
       GROUP BY l.account_code ORDER BY 1`.execute(db)).rows.map((x) => [x.account, [Number(x.d), Number(x.c)]]));
    expect(thuc, 'phát sinh phiếu kết chuyển theo tài khoản').toEqual(mong);

    const sd = await soDu();
    for (const [tk, v] of Object.entries(fx2.expected.balances_debit_minus_credit_after_closing as Record<string, number>)) expect(sd[tk] ?? 0, tk).toBe(v);
    for (const tk of fx2.expected.zero_after_closing as string[]) expect(sd[tk] ?? 0, `${tk} về 0`).toBe(0);
    expect(Object.values(sd).reduce((s, v) => s + v, 0), 'Nợ = Có').toBe(0);

    // Nhật ký nghiệp vụ: dòng audit_logs cũ hoặc notes.audit[] trong bằng chứng của action (auditRows đọc cả hai).
    expect((await auditRows(tid, 'closing.run')).length, 'nhật ký closing.run').toBe(fx2.expected.audit_closing_run);
  });

  it('khoá kỳ tháng 10 ⇒ phiếu bán ngày 25/10 bị từ chối PERIOD_LOCKED, sổ không đổi', async () => {
    const k = await call(ctx2, 'POST', '/api/v1/periods/locks', fx2.lock);
    expect(k.status, JSON.stringify(k.body)).toBeLessThan(300);
    const truoc = await soDu();
    const r = await call(ctx2, 'POST', '/api/v1/documents', fx2.after_lock_document);
    const m = fx2.expected.after_lock_document;
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe(m.status);
    expect(r.body.data?.error?.code, JSON.stringify(r.body)).toBe(m.code);
    expect(await soDu(), 'sổ không đổi').toEqual(truoc);
  });
});

// [2026-12-10 10:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 3: huỷ chứng từ — đảo bút toán, truy ngược bút toán gốc, nhật ký ghi sổ / nghiệp vụ, sự kiện đảo; số tính tay
const FIXTURE3 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-thang-10-huy.json', import.meta.url));
const fx3 = JSON.parse(readFileSync(FIXTURE3, 'utf8')) as { cancel: { docKey: string; reason: string }; expected: Record<string, any> };

describe(`S045-4 lát 3 — huỷ chứng từ (đường ${testRuntime()})`, () => {
  let ctx3: TestCtx;
  let tid = '';
  const soDu = async () => Object.fromEntries((await sql<{ account: string; v: string }>`
    SELECT account_code AS account, SUM(debit - credit) AS v FROM ledger_lines WHERE tenant_id = ${tid}
     GROUP BY account_code HAVING SUM(debit) <> 0 OR SUM(credit) <> 0 ORDER BY account_code`.execute(db)).rows.map((r) => [r.account, Number(r.v)]));

  beforeAll(async () => {
    ctx3 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx3.tenantCode).executeTakeFirstOrThrow()).id);
    for (const d of fx.documents) {
      const r = await call(ctx3, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
    expect((await call(ctx3, 'POST', '/api/v1/inventory/costing', fx.costing)).status).toBe(200);
  });
  afterAll(async () => { await ctx3?.app.close(); });

  it('huỷ phiếu chi: số dư, truy ngược, nhật ký, sự kiện bằng số tính tay; huỷ lần nữa không đổi gì', async () => {
    const { docKey, reason } = fx3.cancel;
    const e = fx3.expected;
    const r = await call(ctx3, 'POST', '/api/v1/documents/cancel', { docKey, reason });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);

    const sd = await soDu();
    expect(sd, 'số dư sau huỷ').toEqual(e.balances_debit_minus_credit);
    const ncc = Object.fromEntries((await sql<{ code: string; v: string }>`
      SELECT p.code, SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN partners p ON p.id = l.partner_id
       WHERE l.tenant_id = ${tid} AND l.account_code = '3312' GROUP BY p.code ORDER BY 1`.execute(db)).rows.map((x) => [x.code, Number(x.v)]));
    expect(ncc, 'công nợ NCC sau huỷ').toEqual(e.by_partner_3312);

    const c = e.cancelled_document;
    const doc = await db.selectFrom('accounting_events').select(['id', 'status']).where('tenant_id', '=', tid).where('doc_key', '=', docKey).executeTakeFirstOrThrow();
    expect(doc.status).toBe(c.status);
    const entries = await db.selectFrom('ledger_entries').select(['id', 'is_reversal', 'reverses_entry_id']).where('event_id', '=', doc.id).execute();
    const goc = entries.filter((x) => !x.is_reversal);
    const dao = entries.filter((x) => x.is_reversal);
    expect(goc.length, 'bút toán gốc').toBe(c.entries_original);
    expect(dao.length, 'bút toán đảo').toBe(c.entries_reversal);
    expect(dao.every((x) => goc.some((g) => g.id === x.reverses_entry_id)), 'bút toán đảo trỏ về bút toán gốc').toBe(c.reversal_points_to_original);
    const rong = (await sql<{ account: string; v: string }>`
      SELECT l.account_code AS account, SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id
       WHERE le.event_id = ${doc.id} GROUP BY l.account_code`.execute(db)).rows;
    expect(rong.every((x) => Number(x.v) === c.net_lines_per_account), JSON.stringify(rong)).toBe(true);
    const log = (await sql<{ n: string }>`SELECT count(*) AS n FROM posting_log WHERE event_id = ${doc.id} AND action = 'cancel'`.execute(db)).rows[0]!;
    expect(Number(log.n), 'nhật ký ghi sổ cancel').toBe(c.posting_log_cancel);
    const nk = await auditRows(tid, 'document.cancel', docKey);
    expect(nk.length, 'nhật ký nghiệp vụ document.cancel').toBe(c.audit_document_cancel);
    expect(JSON.stringify(nk[0]?.after ?? {})).toContain(reason);
    const ev = (await sql<{ n: string }>`SELECT count(*) AS n FROM event_outbox WHERE tenant_id = ${tid} AND subject = ${docKey} AND type = 'bizcity.ledger.entry.reversed'`.execute(db)).rows[0]!;
    expect(Number(ev.n), 'sự kiện đảo').toBe(c.outbox_reversed);

    const lai = await call(ctx3, 'POST', '/api/v1/documents/cancel', { docKey, reason });
    expect(lai.status, JSON.stringify(lai.body)).toBeLessThan(300);
    expect(lai.body.data?.reversed ?? 0, JSON.stringify(lai.body)).toBe(e.second_cancel.reversed);
    expect(await soDu(), 'huỷ lần nữa ⇒ sổ không đổi').toEqual(sd);
  });
});

// [2026-12-10 11:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 4: hai chi nhánh, hai nhóm tính giá, chuyển kho; số tính tay
const FIXTURE4 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-hai-chi-nhanh.json', import.meta.url));
const fx4 = JSON.parse(readFileSync(FIXTURE4, 'utf8')) as {
  setup: { branches: Array<{ code: string; name: string }>; cost_groups: Record<string, string> };
  documents: Array<Record<string, unknown> & { docKey: string }>;
  costing: { period: string };
  expected: Record<string, any>;
};

describe(`S045-4 lát 4 — hai chi nhánh, chuyển kho (đường ${testRuntime()})`, () => {
  let ctx4: TestCtx;
  let tid = '';

  beforeAll(async () => {
    ctx4 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx4.tenantCode).executeTakeFirstOrThrow()).id);
    for (const b of fx4.setup.branches) expect((await call(ctx4, 'POST', '/api/v1/branches', b)).status).toBe(201);
    // Nhóm tính giá (đơn vị hạch toán) riêng cho mỗi chi nhánh — dựng như golden T026-G5.
    for (const [branch, unit] of Object.entries(fx4.setup.cost_groups)) {
      const id = (await sql<{ id: string }>`INSERT INTO accounting_units (tenant_id, code, name) VALUES (${tid}, ${unit}, ${unit}) RETURNING id::text`.execute(db)).rows[0]!.id;
      await sql`UPDATE branches SET accounting_unit_id = ${id}::bigint WHERE tenant_id = ${tid} AND code = ${branch}`.execute(db);
    }
    for (const d of fx4.documents) {
      const r = await call(ctx4, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
    const gv = await call(ctx4, 'POST', '/api/v1/inventory/costing', fx4.costing);
    expect(gv.status, JSON.stringify(gv.body)).toBe(200);
  });
  afterAll(async () => { await ctx4?.app.close(); });

  it('số dư cả đơn vị, theo chi nhánh, giá vốn từng nhóm bằng số tính tay; hàng đang chuyển / phải thu nội bộ về 0', async () => {
    const e = fx4.expected;
    const so = (await sql<{ account: string; v: string }>`
      SELECT account_code AS account, SUM(debit - credit) AS v FROM ledger_lines WHERE tenant_id = ${tid} GROUP BY account_code ORDER BY 1`.execute(db)).rows;
    const khac0 = Object.fromEntries(so.filter((r) => Number(r.v) !== 0).map((r) => [r.account, Number(r.v)]));
    expect(khac0, 'số dư cả đơn vị (tài khoản khác 0)').toEqual(e.balances_debit_minus_credit);
    for (const p of e.zero_accounts_prefix as string[]) {
      const v = so.filter((r) => r.account.startsWith(p)).reduce((s, r) => s + Number(r.v), 0);
      expect(v, `${p}* về 0`).toBe(0);
    }
    const cn = (await sql<{ code: string; account: string; v: string }>`
      SELECT b.code, l.account_code AS account, SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN branches b ON b.id = l.branch_id
       WHERE l.tenant_id = ${tid} GROUP BY b.code, l.account_code`.execute(db)).rows;
    for (const [branch, accs] of Object.entries(e.by_branch_debit_minus_credit as Record<string, Record<string, number>>))
      for (const [acc, v] of Object.entries(accs)) expect(Number(cn.find((r) => r.code === branch && r.account === acc)?.v ?? 0), `${branch} ${acc}`).toBe(v);

    const [nam, thang] = fx4.costing.period.split('-').map(Number);
    const nhom = (await sql<{ unit: string; in_qty: string; in_value: string; unit_cost: string; out_qty: string; closing_qty: string; closing_value: string }>`
      SELECT u.code AS unit, c.in_qty, c.in_value, c.unit_cost, c.out_qty, c.closing_qty, c.closing_value
        FROM inventory_costs c JOIN accounting_units u ON u.id::text = c.cost_group::text
       WHERE c.tenant_id = ${tid} AND c.year = ${nam} AND c.month = ${thang} AND c.sku = 'SUA01' ORDER BY u.code`.execute(db)).rows;
    const thuc = Object.fromEntries(nhom.map((r) => [r.unit, { in_qty: Number(r.in_qty), in_value: Number(r.in_value), unit_cost: Number(r.unit_cost), out_qty: Number(r.out_qty), closing_qty: Number(r.closing_qty), closing_value: Number(r.closing_value) }]));
    expect(thuc, 'giá vốn từng nhóm').toEqual(e.cost_groups);
  });
});

// [2026-12-10 11:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 5: khoản công nợ theo chứng từ, đối trừ tự động, khớp số dư theo đối tượng; số tính tay
const FIXTURE5 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-doi-tru.json', import.meta.url));
const fx5 = JSON.parse(readFileSync(FIXTURE5, 'utf8')) as { partners: string[]; expected: Record<string, any> };

describe(`S045-4 lát 5 — đối trừ công nợ (đường ${testRuntime()})`, () => {
  let ctx5: TestCtx;
  let tid = '';

  beforeAll(async () => {
    ctx5 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx5.tenantCode).executeTakeFirstOrThrow()).id);
    for (const d of fx.documents) {
      const r = await call(ctx5, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
  });
  afterAll(async () => { await ctx5?.app.close(); });

  it('đối trừ tự động từng đối tượng: phần còn lại bằng số tính tay và bằng số dư công nợ theo đối tượng', async () => {
    const e = fx5.expected;
    const so = Object.fromEntries((await sql<{ code: string; v: string }>`
      SELECT p.code, SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN partners p ON p.id = l.partner_id
       WHERE l.tenant_id = ${tid} AND l.account_code IN ('1311', '3312') GROUP BY p.code`.execute(db)).rows.map((r) => [r.code, Number(r.v)]));
    const conLai: Record<string, { debitRemaining: number; creditRemaining: number }> = {};
    for (const p of fx5.partners) {
      const a = await call(ctx5, 'POST', '/api/v1/debt-allocations/auto', { partnerCode: p });
      expect(a.status, `${p}: ${JSON.stringify(a.body)}`).toBeLessThan(300);
      const m = (await call(ctx5, 'GET', `/api/v1/debt-items?partnerCode=${encodeURIComponent(p)}&status=open`)).body.meta ?? {};
      conLai[p] = { debitRemaining: Number(m.debitRemaining ?? 0), creditRemaining: Number(m.creditRemaining ?? 0) };
      expect(conLai[p].debitRemaining - conLai[p].creditRemaining, `${p}: còn lại = số dư công nợ`).toBe(so[p] ?? 0);
    }
    expect(conLai, 'phần còn lại sau đối trừ').toEqual(e.open_remaining_after_auto);
    expect(Object.fromEntries(fx5.partners.map((p) => [p, so[p] ?? 0])), 'số dư theo đối tượng').toEqual(e.ledger_by_partner);
  });
});

// [2026-12-10 11:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 6: nhiều thuế suất GTGT trên một hoá đơn; số dư, thuế theo mã, hoá đơn; số tính tay
const FIXTURE6 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-nhieu-thue-suat.json', import.meta.url));
const fx6 = JSON.parse(readFileSync(FIXTURE6, 'utf8')) as { documents: Array<Record<string, unknown> & { docKey: string; docType: string }>; expected: Record<string, any> };

describe(`S045-4 lát 6 — nhiều thuế suất (đường ${testRuntime()})`, () => {
  let ctx6: TestCtx;
  let tid = '';

  beforeAll(async () => {
    ctx6 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx6.tenantCode).executeTakeFirstOrThrow()).id);
    for (const d of fx6.documents) {
      const r = await call(ctx6, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
  });
  afterAll(async () => { await ctx6?.app.close(); });

  it('số dư, thuế đầu ra / đầu vào theo mã thuế, tổng hoá đơn bằng số tính tay', async () => {
    const e = fx6.expected;
    const so = (await sql<{ account: string; v: string }>`
      SELECT account_code AS account, SUM(debit - credit) AS v FROM ledger_lines WHERE tenant_id = ${tid} GROUP BY account_code`.execute(db)).rows;
    expect(Object.fromEntries(so.filter((r) => Number(r.v) !== 0).map((r) => [r.account, Number(r.v)])), 'số dư').toEqual(e.balances_debit_minus_credit);
    for (const tk of e.zero_accounts as string[]) expect(Number(so.find((r) => r.account === tk)?.v ?? 0), `${tk} về 0`).toBe(0);

    const thue = (await sql<{ account: string; tax_code: string | null; v: string }>`
      SELECT account_code AS account, tax_code, SUM(debit - credit) AS v FROM ledger_lines
       WHERE tenant_id = ${tid} AND account_code IN ('33311', '1331') GROUP BY account_code, tax_code HAVING SUM(debit - credit) <> 0`.execute(db)).rows;
    const theoMa: Record<string, Record<string, number>> = {};
    for (const r of thue) (theoMa[r.account] ??= {})[r.tax_code ?? '(trống)'] = Number(r.v);
    expect(theoMa, 'thuế theo mã').toEqual(e.tax_lines_by_code);

    const hd = (await sql<{ doc_type: string; b: string; t: string }>`
      SELECT doc_type, SUM(total_before_tax) AS b, SUM(total_tax) AS t FROM tax_invoices WHERE tenant_id = ${tid} GROUP BY doc_type`.execute(db)).rows;
    expect(Object.fromEntries(hd.map((r) => [r.doc_type, { total_before_tax: Number(r.b), total_tax: Number(r.t) }])), 'hoá đơn').toEqual(e.tax_invoices);
  });
});

// [2026-12-10 11:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 7: lô và hạn dùng — xuất hạn gần nhất trước, trả lại về đúng lô; số tính tay
const FIXTURE7 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-lo-han-dung.json', import.meta.url));
const fx7 = JSON.parse(readFileSync(FIXTURE7, 'utf8')) as { documents: Array<Record<string, unknown> & { docKey: string; docType: string }>; expected: Record<string, any> };

describe(`S045-4 lát 7 — lô và hạn dùng (đường ${testRuntime()})`, () => {
  let ctx7: TestCtx;
  let tid = '';

  beforeAll(async () => {
    ctx7 = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx7.tenantCode).executeTakeFirstOrThrow()).id);
    for (const d of fx7.documents) {
      const r = await call(ctx7, 'POST', '/api/v1/documents', d);
      expect(r.body.data?.status, `${d.docKey}: ${JSON.stringify(r.body)}`).toBe('posted');
    }
  });
  afterAll(async () => { await ctx7?.app.close(); });

  it('phân lô khi bán / trả lại và tồn theo lô bằng số tính tay; tổng lô = tổng biến động kho', async () => {
    const e = fx7.expected;
    const theoPhieu = async (docKey: string) => (await sql<{ lot_no: string; qty: string }>`
      SELECT il.lot_no, SUM(m.qty) AS qty FROM inventory_lot_moves m JOIN item_lots il ON il.id = m.lot_id JOIN accounting_events a ON a.id = m.event_id
       WHERE m.tenant_id = ${tid} AND a.doc_key = ${docKey} GROUP BY il.lot_no, il.exp_date ORDER BY il.exp_date NULLS LAST`.execute(db)).rows.map((r) => [r.lot_no, Number(r.qty)]);
    expect(await theoPhieu('s0454l:BAN1'), 'phân lô phiếu bán').toEqual(e.sale_split);
    expect(await theoPhieu('s0454l:TRA1'), 'phân lô phiếu trả lại').toEqual(e.return_split);

    const ton = Object.fromEntries((await sql<{ lot_no: string; qty: string }>`
      SELECT il.lot_no, SUM(m.qty) AS qty FROM inventory_lot_moves m JOIN item_lots il ON il.id = m.lot_id
       WHERE m.tenant_id = ${tid} GROUP BY il.lot_no ORDER BY 1`.execute(db)).rows.map((r) => [r.lot_no, Number(r.qty)]));
    expect(ton, 'tồn theo lô').toEqual(e.remaining_by_lot);
    const kho = (await sql<{ v: string }>`SELECT COALESCE(SUM(qty), 0) AS v FROM inventory_movements WHERE tenant_id = ${tid}`.execute(db)).rows[0]!;
    expect(Number(kho.v), 'tổng biến động kho').toBe(e.total_equals_inventory_movements);
    expect(Object.values(ton).reduce((s, v) => s + v, 0), 'tổng lô = tổng biến động kho').toBe(Number(kho.v));
    const thieu = (await sql<{ n: string }>`SELECT count(*) AS n FROM inventory_lot_moves WHERE tenant_id = ${tid} AND how = 'shortage'`.execute(db)).rows[0]!;
    expect(Number(thieu.n), 'dòng lô thiếu hàng').toBe(e.shortage_moves);
  });
});

// [2026-12-11 06:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 8: tài sản cố định (khấu hao theo ngày dùng) và CCDC (phân bổ 242); số mong đợi tính tay ở tệp fixture
const FIXTURE8 = fileURLToPath(new URL('../../../docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/fixtures/s045-4-tai-san.json', import.meta.url));
const fx8 = JSON.parse(readFileSync(FIXTURE8, 'utf8')) as {
  partners: Array<{ code: string; name: string; kind: string }>;
  assets: Array<Record<string, unknown> & { code: string }>;
  increases: Array<{ code: string; docDate: string; description: string; partnerCode: string; creditAccount: string }>;
  runs: string[];
  expected: Record<string, any>;
};

describe(`S045-4 lát 8 — tài sản cố định, công cụ dụng cụ (đường ${testRuntime()})`, () => {
  let ctx8: TestCtx;
  const soDu = async () => {
    const tb = (await call(ctx8, 'GET', '/api/v1/reports/trial-balance?from=2026-10-01&to=2027-01-31')).body.data;
    const rows = (tb.rows ?? tb) as Array<{ code: string; closingDebit?: number; closingCredit?: number }>;
    return Object.fromEntries(Object.keys(fx8.expected.balances_debit_minus_credit_2026_10_to_2027_01).map((tk) => {
      const r = rows.find((x) => x.code === tk);
      return [tk, r ? (r.closingDebit ?? 0) - (r.closingCredit ?? 0) : 0];
    }));
  };

  beforeAll(async () => {
    ctx8 = await setupTenant();
    for (const p of fx8.partners) expect((await call(ctx8, 'PUT', `/api/v1/partners/${p.code}`, { name: p.name, kind: p.kind })).status).toBeLessThan(300);
    for (const a of fx8.assets) {
      const r = await call(ctx8, 'POST', '/api/v1/assets', a);
      expect(r.status, `${a.code}: ${JSON.stringify(r.body)}`).toBe(201);
    }
    for (const g of fx8.increases) {
      const sug = (await call(ctx8, 'GET', `/api/v1/assets/${g.code}/posting-suggestion?kind=increase&date=${g.docDate}`)).body.data;
      const r = await call(ctx8, 'POST', `/api/v1/assets/${g.code}/postings`, {
        kind: 'increase', docDate: g.docDate, description: g.description, partnerCode: g.partnerCode,
        lines: [{ ...sug.lines[0], creditAccount: g.creditAccount }],
      });
      expect(r.status, `ghi tăng ${g.code}: ${JSON.stringify(r.body)}`).toBe(201);
    }
    for (const period of fx8.runs) {
      const r = await call(ctx8, 'POST', '/api/v1/assets/depreciation', { period });
      expect(r.status, `trích ${period}: ${JSON.stringify(r.body)}`).toBe(200);
    }
  });
  afterAll(async () => { await ctx8?.app.close(); });

  it('số dư 2112 / 2141 / 24218 / 6424 / 33111 sau bốn tháng trích bằng số tính tay', async () => {
    expect(await soDu()).toEqual(fx8.expected.balances_debit_minus_credit_2026_10_to_2027_01);
  });

  it('kế hoạch TSCĐ: tháng đầu theo ngày dùng, tháng cuối nhận phần còn lại; CCDC hết sau 3 tháng', async () => {
    const e = fx8.expected;
    const ts = (await call(ctx8, 'GET', '/api/v1/assets/MAY-TS/plan?')).body.data;
    expect(ts.months).toHaveLength(e.fixed_asset_plan.months);
    expect(ts.months[0]).toMatchObject(e.fixed_asset_plan.first);
    expect(ts.months[1]).toMatchObject(e.fixed_asset_plan.second);
    expect(ts.months.at(-1)).toMatchObject(e.fixed_asset_plan.last);
    const cc = (await call(ctx8, 'GET', '/api/v1/assets/KE-CC/plan?')).body.data;
    expect(cc.months).toHaveLength(e.tool_plan.months);
    expect(cc.months.map((m: { amount: number }) => m.amount)).toEqual(e.tool_plan.amounts);
    expect(cc.months.at(-1).accumulated).toBe(e.tool_plan.last_accumulated);
  });

  it('chạy lại một tháng đã trích không ghi thêm', async () => {
    const truoc = await soDu();
    expect((await call(ctx8, 'POST', '/api/v1/assets/depreciation', { period: '2026-12' })).status).toBe(200);
    expect(await soDu()).toEqual(truoc);
  });
});
