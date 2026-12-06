// [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — phiếu nhập TRẢ NGAY: duyệt phiếu nhập tự lập + duyệt phiếu trả tiền con (docs/nghiep-vu/42) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/TN1?new=1', { name: 'Hàng thử trả ngay', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', '/api/v1/partners/NCC-TN', { name: 'NCC thử trả ngay', kind: 'supplier' });
}, 90_000);
afterAll(async () => { await t.app.close(); });

const phieu = (o: Record<string, unknown> = {}) => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-TN', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: 'a', sku: 'TN1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy' }], ...o,
});
const conCua = async (id: string) => {
  const l = await call(t, 'GET', '/api/v1/purchase/documents?kind=payment&partnerCode=NCC-TN');
  expect(l.status, JSON.stringify(l.body)).toBe(200);
  const rows = (l.body.data.items ?? l.body.data) as { id: string; status: string; amount?: number; method?: string; refIds?: string[] }[];
  return rows.filter((x) => (x.refIds ?? []).includes(id));
};

describe('Phiếu nhập trả ngay', () => {
  it('tick Trả ngay tiền mặt: duyệt phiếu nhập → có một phiếu trả tiền con đã duyệt, đúng số nợ (108.000), tiền mặt', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ payNow: { method: 'cash' } }));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const con = await conCua(r.body.data.id);
    expect(con).toHaveLength(1);
    expect(con[0]!.status).toBe('approved');
    expect(con[0]!.amount).toBe(108_000);
    expect(con[0]!.method).toBe('cash');
  });

  it('không tick: không sinh phiếu trả tiền', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ docDate: '2026-10-21' }));
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    expect(await conCua(r.body.data.id)).toHaveLength(0);
  });
});
