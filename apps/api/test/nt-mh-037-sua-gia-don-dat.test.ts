// [2026-12-01 11:15 AM kiennt] NT-MH-037 — đơn đặt: đơn giá sửa tay lưu kèm cờ priceManual; lệch giá thoả thuận chỉ cảnh báo, không chặn (đóng góp)
/**
 *   - lưu đơn đặt có dòng giá sửa tay (priceManual) → đọc lại giữ giá + cờ;
 *   - giá sửa lệch giá mua NCC → kiểm tra price_fixed, không nằm trong danh sách chặn; đơn duyệt được.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-037';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }];
const line = (price: number, priceManual?: boolean) => ({ lineKey: 'a', sku: 'MA-037', name: 'Hàng 037', unit: 'Hộp', qty: 3, price, taxCode: '8', lineType: 'buy', ...(priceManual ? { priceManual } : {}) });
const doc = (price: number, priceManual?: boolean) => ({ kind: 'order', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, docDate: '2026-12-01', orderDiscount: {}, lines: [line(price, priceManual)] });

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC 037', kind: 'supplier' });
  expect((await call(t, 'PUT', '/api/v1/catalog/products/MA-037?new=1', { name: 'Hàng 037', unit: 'Hộp', taxInCode: '8', taxOutCode: '8', units: us })).status).toBe(200);
  const r = await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [{ partnerCode: NCC, sku: 'MA-037', unit: 'Hộp', price: 100_000, priceIncludesVat: false, warnPct: 2, isActive: true, taxCode: '8' }] });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-MH-037 — đơn đặt sửa giá tay', () => {
  it('lưu giá sửa tay kèm priceManual; lệch giá NCC chỉ cảnh báo, duyệt được', async () => {
    const s = await call(t, 'POST', '/api/v1/purchase/documents', doc(120_000, true));
    expect(s.status, JSON.stringify(s.body).slice(0, 400)).toBe(201);
    const id = String(s.body.data.id);
    const g = (await call(t, 'GET', `/api/v1/purchase/documents/${id}`)).body.data;
    expect(g.doc.lines[0]).toMatchObject({ price: 120_000, priceManual: true });
    const ck = (g.analysis.checks as { code: string; blocking?: boolean }[]).find((c) => c.code === 'price_fixed');
    expect(ck).toBeDefined();
    expect(ck!.blocking).toBeFalsy();
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`);
    expect(ap.status, JSON.stringify(ap.body).slice(0, 300)).toBeLessThan(300);
  });
});
