// [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — kịch bản test đường thuế theo mã ở mua hàng (đóng góp)
// [2026-12-04 Nguyễn Văn Thủy] HD — đổi theo docs/nghiep-vu/38: mã hàng không quyết định hoá đơn; phiếu không hoá đơn số đuôi Z dải riêng (đóng góp)
// [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — đổi theo docs/nghiep-vu/72: hàng không hoá đơn dùng mã đuôi Z; phiếu Z chỉ mã Z, phiếu có hoá đơn không mã Z (đóng góp)
/**
 * Chứng từ không hoá đơn ở mua hàng (docs/nghiep-vu/72-ma-z-khong-hoa-don.md):
 *   - Phiếu không hoá đơn (nhận quà không hoá đơn, quà tự mua không VAT, ô Hoá đơn = Z) chỉ chứa mã đuôi Z; phiếu có hoá đơn không chứa mã Z — chặn duyệt.
 *   - Phiếu không hoá đơn (nhận quà không hoá đơn, quà tự mua không VAT, xuất quà) cấp số dải riêng, đuôi "Z";
 *     phiếu thường giữ dải chính liền mạch (phiếu Z xen giữa không làm nhảy số).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

interface Check { level: string; code: string; text: string; blocking?: boolean }
let t: TestCtx;
const PARENT = '170530001';
const GIFT = `${PARENT}Z`;
const NCC = 'NCC-DT01';
const analyze = async (body: Record<string, unknown>) => {
  const r = await call(t, 'POST', '/api/v1/purchase/analyze', body);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.checks as Check[];
};
const line = (sku: string, qty: number, price: number, o: Record<string, unknown> = {}) =>
  ({ lineKey: `l${Math.random().toString(36).slice(2, 8)}`, sku, name: sku, unit: 'Lon', qty, price, taxCode: 'V08', lineType: price > 0 ? 'buy' : 'gift_consumer', ...o });
const base = { docDate: '2026-10-03', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {} };
const taxPath = (cs: Check[]) => cs.filter((c) => c.code.startsWith('tax_path')).map((c) => `${c.code}:${c.blocking}`);
const ack = { warnAck: { reason: 'kịch bản đường thuế', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử đường thuế', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${PARENT}?new=1`, { name: 'Anlene Gold thử', unit: 'Lon', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  const z = await call(t, 'PUT', `/api/v1/catalog/products/${GIFT}?new=1`, { name: 'Anlene Gold thử quà', unit: 'Lon', taxInCode: 'V08', units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(z.status, JSON.stringify(z.body)).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Chứng từ không hoá đơn — mua hàng', () => {
  it('phiếu không hoá đơn chỉ mã đuôi Z, phiếu có hoá đơn không mã Z: chặn duyệt', async () => {
    expect(taxPath(await analyze({ ...base, kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false }, lines: [line(PARENT, 5, 0, { taxCode: 'KKKN' })] }))).toEqual(['tax_path_z:true']);
    expect(taxPath(await analyze({ ...base, kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false }, lines: [line(GIFT, 5, 0, { taxCode: 'KKKN' })] }))).toEqual([]);
    expect(taxPath(await analyze({ ...base, invoice: { no: '3181', date: '2026-10-01' }, kind: 'receipt', lines: [line(GIFT, 60, 488_889)] }))).toEqual(['tax_path_main:true']);
    expect(taxPath(await analyze({ ...base, invoice: { no: '3181', date: '2026-10-01' }, kind: 'receipt', lines: [line(PARENT, 60, 488_889)] }))).toEqual([]);
    expect(taxPath(await analyze({ ...base, kind: 'receipt', gift: { source: 'self_buy', hasVat: false }, lines: [line(PARENT, 30, 100_000)] }))).toEqual(['tax_path_z:true']);
  });

  it('phiếu không hoá đơn số đuôi Z dải riêng; dải chính liền mạch dù có phiếu Z xen giữa', async () => {
    const save = async (body: Record<string, unknown>) => {
      const r = await call(t, 'POST', '/api/v1/purchase/documents', { ...base, ...body });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.data.docNo as string;
    };
    const n1 = await save({ kind: 'receipt', lines: [line(PARENT, 10, 100_000)] });
    const z1 = await save({ kind: 'receipt', gift: { source: 'self_buy', hasVat: false }, lines: [line(GIFT, 5, 100_000)] });
    const n2 = await save({ kind: 'receipt', lines: [line(PARENT, 10, 100_000)] });
    const q1 = await save({ kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false }, lines: [line(GIFT, 5, 0, { taxCode: 'KKKN' })] });
    const x1 = await save({ kind: 'gift_out', lines: [line(GIFT, 1, 0, { taxCode: 'KKKN' })] });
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
