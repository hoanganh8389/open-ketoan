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
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT46 kỳ 12: 5 + 380 − 368 − 0 = 17 hộp, có phiếu của tháng 11 (D2)', async () => {
    ok(await muaVao('BL06-NM-T', '2026-11-01', 'TREO', 1000, 100_000));
    const t11 = await chuyen('2026-11-20', 'TREO', 30);
    await nhan(t11.id, '2026-11-25', 25);
    const a = await chuyen('2026-12-02', 'TREO', 200);
    const b = await chuyen('2026-12-05', 'TREO', 180);
    await nhan(t11.id, '2026-12-03', 5);
    await nhan(a.id, '2026-12-04', 200);
    await nhan(b.id, '2026-12-08', 163);

    const d = await hh01('2026-12-01', '2026-12-31');
    const r11 = d.rows.find((x) => x.docNo === t11.docNo);
    expect(r11, JSON.stringify(d.rows)).toMatchObject({ outDate: '2026-11-20', openQty: 5, periodOutQty: 0, periodInQty: 5, periodLostQty: 0, closeQty: 0, status: 'received' });
    const rows = d.rows.filter((x) => x.sku === 'TREO');
    expect(rows).toHaveLength(3);
    expect(d.totals).toMatchObject({ openQty: 5, periodOutQty: 380, periodInQty: 368, periodLostQty: 0, closeQty: 17 });
    // Kỳ 11 vẫn như trước: phiếu xuất 30, nhận 25, chờ 5.
    expect((await hh01('2026-11-01', '2026-11-30')).totals).toMatchObject({ openQty: 0, periodOutQty: 30, periodInQty: 25, closeQty: 5 });
    // Kỳ 1/2027: không còn gì treo → không hiện dòng nào.
    const sau = await hh01('2027-01-01', '2027-01-31');
    expect(sau.rows.filter((x) => x.sku === 'TREO').map((x) => x.docNo)).toEqual([b.docNo]);
    expect(sau.totals).toMatchObject({ openQty: 17, closeQty: 17 });
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT48 xuất 100, nhận 98, biên bản mất 2: 10.000.000 / 9.800.000 / 200.000; tính lại giá 10.500.000 / 10.290.000 / 210.000, vẫn một dòng (D4)', async () => {
    ok(await muaVao('BL06-NM-G', '2026-10-01', 'GIA', 500, 100_000));
    const p = await chuyen('2026-10-05', 'GIA', 100);
    await nhan(p.id, '2026-10-06', 98);
    const md = ok<any[]>(await call(ctx, 'GET', '/api/v1/posting/purposes')).find((x) => x.direction === 'decrease');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/settle`, { date: '2026-10-07', note: 'Mất 2 hộp trên đường', lines: [{ lineKey: 'a', qty: 2, cause: 'transit_loss', purposeCode: md.code }] }));
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));

    const dong = async () => {
      const rs = (await hh01('2026-10-01', '2026-10-31')).rows.filter((x) => x.sku === 'GIA');
      expect(rs, JSON.stringify(rs)).toHaveLength(1);
      return rs[0];
    };
    expect(await dong()).toMatchObject({ docNo: p.docNo, outQty: 100, inQty: 98, lostQty: 2, pendingQty: 0, outValue: 10_000_000, inValue: 9_800_000, lostValue: 200_000, pendingValue: 0, status: 'received' });

    ok(await muaVao('BL06-NM-G', '2026-10-01', 'GIA', 500, 105_000, { version: 2 }));
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));
    expect(await dong()).toMatchObject({ docNo: p.docNo, inQty: 98, lostQty: 2, outValue: 10_500_000, inValue: 10_290_000, lostValue: 210_000 });
  });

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
