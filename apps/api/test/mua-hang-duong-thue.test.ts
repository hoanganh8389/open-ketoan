// [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — kịch bản test đường thuế theo mã ở mua hàng (đóng góp)
// [2026-12-04 Nguyễn Văn Thủy] HD — đổi theo docs/nghiep-vu/38: mã hàng không quyết định hoá đơn; phiếu không hoá đơn số đuôi Z dải riêng (đóng góp)
/**
 * Chứng từ không hoá đơn ở mua hàng (docs/nghiep-vu/38-chung-tu-khong-hoa-don.md):
 *   - Mã hàng nào (mã chính hay mã đuôi Z) cũng vào được phiếu có / không hoá đơn — không còn chặn "đường thuế theo mã".
 *   - Phiếu không hoá đơn (nhận quà không hoá đơn, quà tự mua không VAT, xuất quà) cấp số dải riêng, đuôi "Z";
 *     phiếu thường giữ dải chính liền mạch (phiếu Z xen giữa không làm nhảy số).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

interface Check { level: string; code: string; text: string; blocking?: boolean }
let t: TestCtx;
const PARENT = '170530001';
let GIFT = '';
const NCC = 'NCC-DT01';
const analyze = async (body: Record<string, unknown>) => {
  const r = await call(t, 'POST', '/api/v1/purchase/analyze', body);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.checks as Check[];
};
const line = (sku: string, qty: number, price: number, o: Record<string, unknown> = {}) =>
  ({ lineKey: `l${Math.random().toString(36).slice(2, 8)}`, sku, name: sku, unit: 'Lon', qty, price, taxCode: 'V08', lineType: price > 0 ? 'buy' : 'gift_consumer', ...o });
const base = { docDate: '2026-10-03', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {} };
const codes = (cs: Check[]) => cs.map((c) => c.code);
const ack = { warnAck: { reason: 'kịch bản đường thuế', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử đường thuế', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${PARENT}?new=1`, { name: 'Anlene Gold thử', unit: 'Lon', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Chứng từ không hoá đơn — mua hàng', () => {
  it('mã chính vào phiếu quà không hoá đơn, mã đuôi Z vào phiếu có hoá đơn: không còn chặn theo mã', async () => {
    await call(t, 'PUT', `/api/v1/catalog/products/${PARENT}Z?new=1`, { name: 'Anlene Gold thử quà', unit: 'Lon', taxInCode: 'V08', units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
    GIFT = `${PARENT}Z`;
    const gift = await analyze({ ...base, kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false }, lines: [line(PARENT, 5, 0, { taxCode: 'KKKN' })] });
    expect(codes(gift).filter((x) => x.startsWith('tax_path'))).toEqual([]);
    const inv = await analyze({ ...base, invoice: { no: '3181', date: '2026-10-01' }, kind: 'receipt', lines: [line(GIFT, 60, 488_889)] });
    expect(codes(inv).filter((x) => x.startsWith('tax_path'))).toEqual([]);
    const self = await analyze({ ...base, kind: 'receipt', gift: { source: 'self_buy', hasVat: false }, lines: [line(PARENT, 30, 100_000)] });
    expect(codes(self).filter((x) => x.startsWith('tax_path'))).toEqual([]);
  });

  it('phiếu không hoá đơn số đuôi Z dải riêng; dải chính liền mạch dù có phiếu Z xen giữa', async () => {
    const save = async (body: Record<string, unknown>) => {
      const r = await call(t, 'POST', '/api/v1/purchase/documents', { ...base, ...body });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.data.docNo as string;
    };
    const n1 = await save({ kind: 'receipt', lines: [line(PARENT, 10, 100_000)] });
    const z1 = await save({ kind: 'receipt', gift: { source: 'self_buy', hasVat: false }, lines: [line(PARENT, 5, 100_000)] });
    const n2 = await save({ kind: 'receipt', lines: [line(PARENT, 10, 100_000)] });
    const q1 = await save({ kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false }, lines: [line(PARENT, 5, 0, { taxCode: 'KKKN' })] });
    const x1 = await save({ kind: 'gift_out', lines: [line(PARENT, 1, 0, { taxCode: 'KKKN' })] });
    const v1 = await save({ kind: 'receipt', gift: { source: 'self_buy', hasVat: true }, invoice: { no: '77', date: '2026-10-03' }, lines: [line(PARENT, 5, 100_000)] });
    expect(n1).toMatch(/^NM2610\d{4}$/);
    expect(n2).toMatch(/^NM2610\d{4}$/);
    expect(Number(n2.slice(-4))).toBe(Number(n1.slice(-4)) + 1); // phiếu Z không chiếm số dải chính
    expect(z1).toMatch(/^NM2610\d{4}Z$/);
    expect(q1).toMatch(/^QT2610\d{4}Z$/);
    expect(x1).toMatch(/^XQ2610\d{4}Z$/);
    expect(v1).toMatch(/^NM2610\d{4}$/); // quà tự mua có VAT = có hoá đơn, dải chính
  });
});
