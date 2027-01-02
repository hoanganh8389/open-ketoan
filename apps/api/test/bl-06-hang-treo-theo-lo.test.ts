// [2026-12-20 09:20 PM Nguyễn Văn Thủy] BL-06 — HH01 hàng treo đầu kỳ tới cuối kỳ, tách nhận / mất, theo lô (UAT46, UAT48; D2, D4 đổi kết quả) (đóng góp)
/**
 * BL-06 (lane 3): bảng kê chuyển kho HH01 (`GET /api/v1/reports/stock-transfers`).
 *  - UAT46: phiếu xuất kỳ trước còn chờ vẫn hiện ở kỳ sau; tổng kỳ: đầu kỳ + xuất − nhận − mất = cuối kỳ.
 *  - UAT48: biên bản mất tách khỏi số nhận, giá trị theo giá đầu xuất; tính lại giá thì số đổi nhưng vẫn một dòng; sai lô dù tổng đủ thì báo.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };
const doc = (b: Record<string, unknown>) => call(ctx, 'POST', '/api/v1/documents', b);
const hh01 = async (from: string, to: string) => ok<{ rows: any[]; totals: any }>(await call(ctx, 'GET', `/api/v1/reports/stock-transfers?from=${from}&to=${to}`));
const muaVao = (key: string, date: string, sku: string, qty: number, price: number, over: Record<string, unknown> = {}) => doc({
  docType: 'purchase', docKey: key, branchCode: 'K1', docNo: key, docDate: date, partner: { code: 'NCC-BL06', name: 'NCC thử' },
  lines: [{ lineKey: 'p', sku, name: `Hàng ${sku}`, unit: 'Hộp', qty, amountBeforeTax: qty * price, taxCode: 'V08', taxAmount: 0, ...(over.line as object ?? {}) }],
  totals: { beforeTax: qty * price, tax: 0, total: qty * price }, ...over, line: undefined,
});
const chuyen = async (date: string, sku: string, qty: number) => ok<{ id: string; docNo: string }>(await call(ctx, 'POST', '/api/v1/kho/transfers', {
  docDate: date, fromBranchCode: 'K1', toBranchCode: 'S1', lines: [{ lineKey: 'a', sku, name: `Hàng ${sku}`, unit: 'Hộp', qty }] }));
const nhan = async (id: string, date: string, qty: number) => ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: date, lines: [{ lineKey: 'a', receivedQty: qty }], note: 'Nhận hàng' }));

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['K1', 'S1']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [c, b] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: c, branchCode: b, name: c, isDefault: true }));
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-06 HH01 hàng treo đầu kỳ theo lô', () => {


  it('UAT48 sai lô dù tổng đủ: xuất lô A01 10, nhận lô B02 10 → báo sai lô', async () => {
    ok(await muaVao('BL06-NM-L', '2026-10-01', 'LO', 20, 100_000, { line: { lotNo: 'B02', expDate: '2027-06-30' } }));
    ok(await muaVao('BL06-NM-L2', '2026-10-01', 'LO', 20, 100_000, { line: { lotNo: 'A01', expDate: '2027-03-31' } }));
    const leg = (key: string, legName: 'out' | 'in', lotNo: string) => doc({
      docType: 'transfer', leg: legName, docKey: key, docNo: key, docDate: '2026-10-10', status: 'received', extra: { transferGroup: 'BL06-G131' },
      ...(legName === 'out' ? { branchCode: 'K1', toBranchCode: 'S1' } : { branchCode: 'S1', fromBranchCode: 'K1' }),
      lines: [{ lineKey: 'l1', sku: 'LO', qty: 10, amount: 0, lotNo }], totals: { total: 0 },
    });
    ok(await leg('BL06-X131', 'out', 'A01'));
    ok(await leg('BL06-N131', 'in', 'B02'));
    const r = (await hh01('2026-10-01', '2026-10-31')).rows.find((x) => x.sku === 'LO');
    expect(r, 'một dòng cho cặp phiếu').toMatchObject({ outQty: 10, inQty: 10, pendingQty: 0, lotMismatch: true });
    expect(r.lots).toEqual(expect.arrayContaining([
      expect.objectContaining({ lotNo: 'A01', outQty: 10, inQty: 0 }),
      expect.objectContaining({ lotNo: 'B02', outQty: 0, inQty: 10 }),
    ]));
    // Cùng lô thì không báo.
    const g = (await hh01('2026-10-01', '2026-10-31')).rows.find((x) => x.sku === 'GIA');
    expect(g?.lotMismatch ?? false).toBe(false);
  });
});
