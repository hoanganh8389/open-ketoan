// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: hạch toán thủ công của chương trình khuyến mại — TK chọn trên dòng phiếu bán (extra.lineAccounts):
//   phần giảm ghi Nợ TK giảm giá / Có doanh thu (doanh thu theo giá trước giảm), quà ghi giá vốn vào TK đã chọn ở bút toán giá vốn trên từng phiếu (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;
const post = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);
const purchase = (key: string, sku: string, qty: number, amount: number) => ({
  docType: 'purchase', docKey: key, branchCode: 'CN01', docNo: key, docDate: '2026-09-02', partner: { code: 'NCC-01', name: 'Nhà cung cấp 01' },
  lines: [{ lineKey: 'l1', sku, name: sku, unit: 'Hộp', qty, amountBeforeTax: amount, taxCode: 'V08', taxAmount: 0 }],
  totals: { beforeTax: amount, tax: 0, total: amount },
});
const sale = (key: string, lineAccounts?: Record<string, unknown>) => ({
  docType: 'sale', docKey: key, branchCode: 'CN01', docNo: key, docDate: '2026-09-10',
  lines: [
    { lineKey: 'l1', sku: 'SUA133', name: 'Sữa', unit: 'Hộp', qty: 2, unitPrice: 100000, amountBeforeTax: 180000, discount: 20000, taxCode: 'R08', taxAmount: 14400 },
    { lineKey: 'g1', sku: 'QUA133', name: 'Quà', unit: 'Cái', qty: 1, unitPrice: 0, amountBeforeTax: 0, taxCode: 'R08', taxAmount: 0, isGift: true },
  ],
  payments: [{ methodCode: 'TM', amount: 194400 }],
  ...(lineAccounts ? { extra: { lineAccounts } } : {}),
  totals: { beforeTax: 180000, tax: 14400, total: 194400 },
});
async function lines(docKey: string) {
  const r = await sql<{ account: string; debit: string; credit: string }>`
    SELECT l.account_code AS account, SUM(l.debit) AS debit, SUM(l.credit) AS credit
      FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events d ON d.id = e.event_id
     WHERE d.tenant_id = ${tenantId} AND d.doc_key = ${docKey} AND e.status = 'posted' AND NOT e.is_reversal
     GROUP BY l.account_code ORDER BY l.account_code`.execute(db);
  return Object.fromEntries(r.rows.map((x) => [x.account, Number(x.debit) - Number(x.credit)]));
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const d of [purchase('NM-133A', 'SUA133', 10, 700000), purchase('NM-133B', 'QUA133', 10, 50000)]) {
    const r = await post(d);
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
  }
});
afterAll(async () => { await ctx.app.close(); });

describe('NT-BH-133 — hạch toán thủ công trên phiếu bán', () => {
  it('không chọn TK: giảm trừ thẳng trong doanh thu (như cũ)', async () => {
    const r = await post(sale('BAN-133-CU'));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    const l = await lines('BAN-133-CU');
    const dt = Object.entries(l).filter(([a]) => a.startsWith('511')).reduce((t, [, v]) => t + v, 0);
    expect(dt).toBe(-180000);
    expect(l['52111']).toBeUndefined();
  });
  it('chọn TK giảm giá 52111: Nợ 52111 20.000, doanh thu 200.000 (trước giảm), phải thu không đổi', async () => {
    const r = await post(sale('BAN-133-TK', { l1: { discount: '52111', discountAmount: 20000 }, g1: { cogs: '64184' } }));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    const l = await lines('BAN-133-TK');
    const dt = Object.entries(l).filter(([a]) => a.startsWith('511')).reduce((t, [, v]) => t + v, 0);
    expect(dt).toBe(-200000);
    expect(l['52111']).toBe(20000);
    const cu = await lines('BAN-133-CU');
    const pt = (x: Record<string, number>) => Object.entries(x).filter(([a]) => a.startsWith('131')).reduce((t, [, v]) => t + v, 0);
    expect(pt(l)).toBe(pt(cu));
  });
  it('phần giảm của chương trình nhỏ hơn giảm của dòng: chỉ tách đúng phần đó', async () => {
    const r = await post(sale('BAN-133-PHAN', { l1: { discount: '52111', discountAmount: 5000 } }));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    const l = await lines('BAN-133-PHAN');
    expect(l['52111']).toBe(5000);
    expect(Object.entries(l).filter(([a]) => a.startsWith('511')).reduce((t, [, v]) => t + v, 0)).toBe(-185000);
  });
  it('TK chọn không phải TK chi tiết (tổng hợp 5211) → không ghi sổ, báo rõ', async () => {
    const r = await post(sale('BAN-133-SAI', { l1: { discount: '5211', discountAmount: 20000 } }));
    expect(r.body.data.status).toBe('error');
    expect(r.body.data.error.message).toContain('5211 không phải tài khoản chi tiết');
  });
  it('giá vốn trên từng phiếu (sau tính giá vốn tháng): quà dòng có TK chọn ghi Nợ 64184, quà phiếu không chọn ghi TK giá vốn hàng tặng của quy tắc', async () => {
    const res = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-09' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const gv = await sql<{ account: string; debit: string }>`
      SELECT l.account_code AS account, SUM(l.debit) AS debit
        FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events d ON d.id = e.event_id
       WHERE d.tenant_id = ${tenantId} AND e.doc_type = 'cogs' AND e.posting_date BETWEEN '2026-09-01' AND '2026-09-30'
         AND e.status = 'posted' AND NOT e.is_reversal AND e.reverses_entry_id IS NULL AND l.product_sku = 'QUA133' AND l.debit > 0
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db);
    const by = Object.fromEntries(gv.rows.map((x) => [x.account, Number(x.debit)]));
    // 3 phiếu bán, mỗi phiếu 1 quà × 5.000: một phiếu chọn 64184, hai phiếu theo quy tắc.
    expect(by['64184']).toBe(5000);
    expect(Object.entries(by).filter(([a]) => a !== '64184').reduce((t, [, v]) => t + v, 0)).toBe(10000);
  });
  // [2026-12-21 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: giá vốn gửi sẵn trên phiếu bán cũng theo TK giá vốn quà đã chọn (đóng góp)
  it('giá vốn gửi sẵn trên phiếu: quà có TK chọn ghi Nợ 64184 ngay trên phiếu bán', async () => {
    const d = sale('BAN-133-GV', { g1: { cogs: '64184' } });
    const doc = { ...d, docDate: '2026-10-10', lines: d.lines.map((l) => (l.lineKey === 'g1' ? { ...l, cost: 5000 } : l)) };
    const r = await post(doc);
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    const l = await lines('BAN-133-GV');
    expect(l['64184']).toBe(5000);
  });
});
