// [2026-12-10 kiennt] NT-MH-055 — sửa tay Thành tiền chưa thuế / Tiền thuế của dòng mua cho khớp hoá đơn GTGT (đóng góp)
/**
 *   - bộ tính: số sửa áp khi số tính + thuế suất còn như lúc sửa; chỉ sửa thành tiền → thuế tính lại; đổi SL / thuế suất → bỏ số sửa;
 *     giá gồm thuế → tổng gồm thuế giữ nguyên;
 *   - invoiceFixWith (dùng chung hai lưới): gõ ô → số sửa, giữ ô kia, gõ đúng số tính / trống → bỏ; chứng từ mua dịch vụ (cost) áp như phiếu nhập;
 *   - máy chủ: lưu → đọc lại giữ số sửa, tổng phải trả theo số sửa; duyệt → bút toán kho / thuế / công nợ theo số sửa.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computeDoc, invoiceFixTolerance, invoiceFixWith, type PDoc, type PLine } from '@bizcity/mua-hang-domain';
import { call, setupTenant, type TestCtx } from './helpers.js';

const dong = (p: Partial<PLine> = {}): PLine => ({ lineKey: 'a', sku: 'MA-055', name: 'Hàng 055', unit: 'Hộp', qty: 3, price: 33_333, taxCode: 'V08', lineType: 'buy', ...p });
const phieu = (l: PLine, inc = false) => ({ id: '', kind: 'receipt', status: 'draft', docNo: '', docDate: '2026-12-10', branchCode: 'CN01', partnerCode: 'NCC-055', priceIncludesVat: inc, orderDiscount: {}, lines: [l] }) as unknown as PDoc;
const tinh = (l: PLine, inc = false) => computeDoc(phieu(l, inc), []);

describe('NT-MH-055 — bộ tính', () => {
  it('số tính 99.999 / 8.000; sửa thành tiền 100.000 → thuế tính lại 8.000, phải trả 108.000', () => {
    const goc = tinh(dong()).lines[0]!;
    expect([goc.beforeTax, goc.tax, goc.fixed]).toEqual([99_999, 8_000, undefined]);
    const c = tinh(dong({ invoiceFix: { beforeTax: 100_000, base: 99_999, taxCode: 'V08' } }));
    expect(c.lines[0]).toMatchObject({ beforeTax: 100_000, tax: 8_000, beforeTaxAuto: 99_999, taxAuto: 8_000, fixed: true });
    expect(c.payable).toBe(108_000);
  });
  it('sửa riêng tiền thuế 7.999 → giữ đúng số gõ', () => {
    const c = tinh(dong({ invoiceFix: { tax: 7_999, base: 99_999, taxCode: 'V08' } }));
    expect([c.lines[0]!.beforeTax, c.lines[0]!.tax, c.payable]).toEqual([99_999, 7_999, 107_998]);
  });
  it('đổi SL hoặc thuế suất → bỏ số sửa, về số tính', () => {
    const fix = { beforeTax: 100_000, base: 99_999, taxCode: 'V08' };
    const sl = tinh(dong({ qty: 4, invoiceFix: fix })).lines[0]!;
    expect([sl.beforeTax, sl.fixed]).toEqual([133_332, undefined]);
    const ts = tinh(dong({ taxCode: 'V10', invoiceFix: fix })).lines[0]!;
    expect([ts.beforeTax, ts.tax, ts.fixed]).toEqual([99_999, 10_000, undefined]);
  });
  it('giá gồm thuế: sửa thành tiền → tổng gồm thuế giữ nguyên, thuế = tổng − thành tiền', () => {
    const l = dong({ price: 36_000 }); // 108.000 gồm 8% → 100.000 + 8.000
    const goc = tinh(l, true).lines[0]!;
    expect([goc.beforeTax, goc.tax]).toEqual([100_000, 8_000]);
    const c = tinh({ ...l, invoiceFix: { beforeTax: 100_001, base: 100_000, taxCode: 'V08' } }, true);
    expect([c.lines[0]!.beforeTax, c.lines[0]!.tax, c.payable]).toEqual([100_001, 7_999, 108_000]);
  });
  it('invoiceFixWith: gõ thành tiền rồi thuế → giữ cả hai; gõ lại đúng số tính / trống → bỏ từng ô', () => {
    const c0 = tinh(dong()).lines[0]!;
    const f1 = invoiceFixWith(c0, 'beforeTax', 100_000);
    expect(f1).toEqual({ beforeTax: 100_000, base: 99_999, taxCode: 'V08' });
    const c1 = tinh(dong({ invoiceFix: f1 })).lines[0]!;
    const f2 = invoiceFixWith(c1, 'tax', 7_999);
    expect(f2).toEqual({ beforeTax: 100_000, tax: 7_999, base: 99_999, taxCode: 'V08' });
    const c2 = tinh(dong({ invoiceFix: f2 })).lines[0]!;
    expect(invoiceFixWith(c2, 'beforeTax', 99_999)).toEqual({ tax: 7_999, base: 99_999, taxCode: 'V08' });
    expect(invoiceFixWith(c1, 'beforeTax', null)).toBeUndefined();
  });
  it('chứng từ mua dịch vụ (cost): số sửa áp như phiếu nhập', () => {
    const d = { ...phieu(dong({ sku: '', name: 'Cước internet', qty: 1, price: 272_727, taxCode: 'V10', invoiceFix: { tax: 27_273, base: 272_727, taxCode: 'V10' } })), kind: 'cost' } as PDoc;
    const c = computeDoc(d, []);
    expect([c.lines[0]!.beforeTax, c.lines[0]!.tax, c.payable]).toEqual([272_727, 27_273, 300_000]);
  });
  it('dòng quà không áp số sửa; mức lệch làm tròn = SL dòng, tối thiểu 1', () => {
    const q = tinh(dong({ lineType: 'gift_seller', price: 0, invoiceFix: { beforeTax: 5, base: 0, taxCode: 'V08' } })).lines[0]!;
    expect([q.beforeTax, q.fixed]).toEqual([0, undefined]);
    expect([invoiceFixTolerance(3), invoiceFixTolerance(0.5)]).toEqual([3, 1]);
  });
});

let t: TestCtx;
const NCC = 'NCC-055';
const body = (fix?: Record<string, unknown>) => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử: sửa thành tiền theo hoá đơn' }, docDate: '2026-12-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: 'a', sku: 'MA-055', name: 'Hàng 055', unit: 'Hộp', qty: 3, price: 33_333, taxCode: 'V08', lineType: 'buy', lotNo: 'L055', expDate: '2028-01-01', ...(fix ? { invoiceFix: fix } : {}) }],
});

describe('NT-MH-055 — máy chủ', () => {
  beforeAll(async () => {
    t = await setupTenant();
    expect((await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' })).status).toBe(200);
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC 055', kind: 'supplier' });
    const p = await call(t, 'PUT', '/api/v1/catalog/products/MA-055?new=1', { name: 'Hàng 055', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }] });
    expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
  }, 60_000);
  afterAll(async () => { await t?.app.close(); });

  it('lưu → đọc lại giữ số sửa; duyệt → bút toán theo số sửa (kho 100.000, thuế 7.999, công nợ 107.999)', async () => {
    const s = await call(t, 'POST', '/api/v1/purchase/documents', body({ beforeTax: 100_000, tax: 7_999, base: 99_999, taxCode: 'V08' }));
    expect(s.status, JSON.stringify(s.body).slice(0, 400)).toBe(201);
    const id = String(s.body.data.id);
    const g = (await call(t, 'GET', `/api/v1/purchase/documents/${id}`)).body.data;
    expect(g.doc.lines[0].invoiceFix).toEqual({ beforeTax: 100_000, tax: 7_999, base: 99_999, taxCode: 'V08' });
    expect(g.analysis.calc.lines[0]).toMatchObject({ beforeTax: 100_000, tax: 7_999, fixed: true });
    expect(g.analysis.calc.payable).toBe(107_999);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`);
    expect(ap.status, JSON.stringify(ap.body).slice(0, 300)).toBeLessThan(300);
    const d = ap.body.data as { links: { eventId: string }[] };
    const e = (await call(t, 'GET', `/api/v1/documents/${d.links[0]!.eventId}`)).body.data.entries as { lines: { accountCode: string; debit: number; credit: number }[] }[];
    const ls = e.flatMap((x) => x.lines);
    const no = (tk: string) => ls.filter((l) => l.accountCode.startsWith(tk)).reduce((a, l) => a + l.debit, 0);
    const co = (tk: string) => ls.filter((l) => l.accountCode.startsWith(tk)).reduce((a, l) => a + l.credit, 0);
    expect([no('15'), no('133'), co('331')]).toEqual([100_000, 7_999, 107_999]);
  });

  it('gửi invoiceFix không có số sửa → bỏ qua', async () => {
    const s = await call(t, 'POST', '/api/v1/purchase/documents', body({ base: 99_999, taxCode: 'V08' }));
    expect(s.status, JSON.stringify(s.body).slice(0, 400)).toBe(201);
    const g = (await call(t, 'GET', `/api/v1/purchase/documents/${s.body.data.id}`)).body.data;
    expect(g.doc.lines[0].invoiceFix).toBeUndefined();
    expect(g.analysis.calc.payable).toBe(107_999);
  });
});
