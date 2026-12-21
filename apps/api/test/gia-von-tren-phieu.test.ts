// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: ước tính lúc ghi sổ, tính lại ghi đè không đảo, ghi lại / huỷ phiếu (đóng góp)
/**
 * Kịch bản (một chi nhánh CN01):
 *   11/2026  nhập 10 × 50.000; bán BAN-1 2 hộp (chưa có giá: giá vốn 0) → tính tháng 11: đơn giá 50.000, BAN-1 ghi đè 100.000
 *            bán BAN-2 3 hộp sau khi tính → giá vốn ước tính ngay lúc ghi sổ = 3 × 50.000
 *            BAN-2 phiên bản 2 (4 hộp): bút toán giá vốn GIỮ, ghi đè 200.000, không đảo
 *            huỷ BAN-2: đảo cả bút toán giá vốn
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;

const post = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);
const sale = (key: string, qty: number, version = 1) => ({
  docType: 'sale', docKey: key, version, branchCode: 'CN01', docNo: key, docDate: '2026-11-10',
  lines: [{ lineKey: 'l1', sku: 'GV01', name: 'Sữa thử giá vốn', unit: 'Hộp', qty, amountBeforeTax: qty * 80000, taxCode: 'R08', taxAmount: qty * 6400 }],
  payments: [{ methodCode: 'TM', amount: qty * 86400 }],
  totals: { beforeTax: qty * 80000, tax: qty * 6400, total: qty * 86400 },
});

/** Bút toán giá vốn của phiếu: số bút toán còn hiệu lực, tổng Nợ 632, số bút toán đảo. */
async function cogsOf(docKey: string) {
  const r = await sql<{ active: string; amount: string | null; reversals: string }>`
    SELECT COUNT(*) FILTER (WHERE e.status = 'posted' AND NOT e.is_reversal AND e.reverses_entry_id IS NULL) AS active,
           (SELECT SUM(l.debit) FROM ledger_lines l JOIN ledger_entries x ON x.id = l.entry_id
             WHERE x.event_id = d.id AND x.doc_type = 'cogs' AND x.status = 'posted' AND NOT x.is_reversal AND l.account_code LIKE '632%') AS amount,
           COUNT(*) FILTER (WHERE e.is_reversal) AS reversals
      FROM accounting_events d JOIN ledger_entries e ON e.event_id = d.id AND e.doc_type = 'cogs'
     WHERE d.tenant_id = ${tenantId} AND d.doc_key = ${docKey} GROUP BY d.id`.execute(db);
  const x = r.rows[0];
  return { active: Number(x?.active ?? 0), amount: Number(x?.amount ?? 0), reversals: Number(x?.reversals ?? 0) };
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const d of [
    { docType: 'purchase', docKey: 'NM-11', branchCode: 'CN01', docNo: 'NM-11', docDate: '2026-11-02', partner: { code: 'NCC-01', name: 'Nhà cung cấp 01' },
      lines: [{ lineKey: 'l1', sku: 'GV01', name: 'Sữa thử giá vốn', unit: 'Hộp', qty: 10, amountBeforeTax: 500000, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 500000, tax: 0, total: 500000 } },
    sale('BAN-1', 2),
  ]) {
    const r = await post(d);
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
  }
});
afterAll(async () => {
  await ctx.app.close();
});

describe('Giá vốn trên từng phiếu', () => {
  it('ghi sổ phiếu bán chưa có giá: bút toán giá vốn của phiếu, số 0', async () => {
    expect(await cogsOf('BAN-1')).toEqual({ active: 1, amount: 0, reversals: 0 });
  });

  it('tính giá vốn: ghi đè số tiền trên phiếu, không đảo; vết ghi lần tính', async () => {
    const res = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-11' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await cogsOf('BAN-1')).toEqual({ active: 1, amount: 100000, reversals: 0 });
    const runId = res.body.data.runIds[0];
    const docs = await call(ctx, 'GET', `/api/v1/inventory/costing-runs/${runId}/documents?sku=GV01`);
    expect(docs.status, JSON.stringify(docs.body)).toBe(200);
    expect(docs.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ docNo: 'NM-11', kind: 'purchase', qty: 10, amount: 500000, cogs: null }),
      expect.objectContaining({ docNo: 'BAN-1', kind: 'sale', qty: -2, cogs: 100000, lastRunId: runId, lastMode: 'fill' }),
    ]));
  });

  it('phiếu mới sau khi tính: giá vốn ước tính theo đơn giá lần tính gần nhất', async () => {
    expect((await post(sale('BAN-2', 3))).body.data.status).toBe('posted');
    expect(await cogsOf('BAN-2')).toEqual({ active: 1, amount: 150000, reversals: 0 });
  });

  it('ghi lại phiếu (đổi số lượng): giữ bút toán giá vốn, ghi đè số tiền, không đảo', async () => {
    expect((await post(sale('BAN-2', 4, 2))).body.data.status).toBe('posted');
    expect(await cogsOf('BAN-2')).toEqual({ active: 1, amount: 200000, reversals: 0 });
  });

  it('huỷ phiếu: đảo cả bút toán giá vốn', async () => {
    const r = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: 'BAN-2', reason: 'Thử huỷ' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const c = await cogsOf('BAN-2');
    expect(c.active).toBe(0);
    expect(c.reversals).toBe(1);
    const bal = await sql<{ v: string }>`SELECT COALESCE(SUM(debit - credit), 0) AS v FROM ledger_lines WHERE tenant_id = ${tenantId} AND account_code LIKE '632%'`.execute(db);
    expect(Number(bal.rows[0]!.v)).toBe(100000);
  });
  it('ước tính giá vốn cho phiếu đang lập: đơn giá lần tính gần nhất', async () => {
    const r = await call(ctx, 'POST', '/api/v1/inventory/cogs-estimate', { branchCode: 'CN01', date: '2026-12-05', lines: [{ sku: 'GV01', qty: 2 }, { sku: 'KHONG-CO', qty: 1 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data).toEqual([
      { sku: 'GV01', qty: 2, unitCost: 50000, amount: 100000, fromPeriod: '2026-11' },
      { sku: 'KHONG-CO', qty: 1, unitCost: 0, amount: 0, fromPeriod: null },
    ]);
  });

  it('sửa tay giá vốn trên phiếu: ghi đè không đảo, ghi vết; lần tính sau ghi đè lại', async () => {
    const ev = (await sql<{ id: string }>`SELECT id::text FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = 'BAN-1'`.execute(db)).rows[0]!.id;
    const g = await call(ctx, 'GET', `/api/v1/inventory/document-cogs/${ev}`);
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data.lines).toHaveLength(1);
    const l = g.body.data.lines[0];
    expect(l).toMatchObject({ sku: 'GV01', amount: 100000, qty: 2, unitCost: 50000 });
    const bad = await call(ctx, 'POST', '/api/v1/inventory/document-cogs', { eventId: ev, lines: [{ entryId: l.entryId, pairNo: l.pairNo, amount: -1 }] });
    expect(bad.status).toBe(400);
    const e = await call(ctx, 'POST', '/api/v1/inventory/document-cogs', { eventId: ev, note: 'Chỉnh theo kiểm kê', lines: [{ entryId: l.entryId, pairNo: l.pairNo, amount: 90000 }] });
    expect(e.status, JSON.stringify(e.body)).toBe(200);
    expect(await cogsOf('BAN-1')).toEqual({ active: 1, amount: 90000, reversals: 0 });
    const h = (await call(ctx, 'GET', `/api/v1/inventory/document-cogs/${ev}`)).body.data.history;
    expect(h[0]).toMatchObject({ mode: 'manual', before: 100000, after: 90000, note: 'Chỉnh theo kiểm kê', runId: null });
    expect((await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-11' })).status).toBe(200);
    expect(await cogsOf('BAN-1')).toEqual({ active: 1, amount: 100000, reversals: 0 });
  });
});
