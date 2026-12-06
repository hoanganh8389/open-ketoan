// [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo mẫu: dòng dịch vụ + TK chi phí; "Là chi phí mua hàng" phân bổ vào phiếu nhập; thanh toán ngay (docs/nghiep-vu/42 mục 6) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/DV1?new=1', { name: 'Hàng thử dịch vụ', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', '/api/v1/partners/NCC-DV', { name: 'Công ty điện thử', kind: 'supplier' });
}, 90_000);
afterAll(async () => { await t.app.close(); });

const dong = (o: Record<string, unknown>) => ({ lineKey: String(Math.random()), sku: '', unit: 'Tháng', qty: 1, lineType: 'buy', ...o });
const conCua = async (id: string) => {
  const l = await call(t, 'GET', '/api/v1/purchase/documents?kind=payment&partnerCode=NCC-DV');
  return ((l.body.data.items ?? l.body.data) as { status: string; amount?: number; refIds?: string[] }[]).filter((x) => (x.refIds ?? []).includes(id));
};

describe('Mua dịch vụ theo dòng', () => {
  it('dịch vụ thường (điện, internet), thanh toán ngay: ghi sổ được, phiếu chi con đúng tổng gồm thuế', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'cost', docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, payNow: { method: 'cash' },
      lines: [dong({ name: 'Tiền điện tháng 10', price: 1_000_000, taxCode: 'V08' }), dong({ name: 'Internet tháng 10', price: 500_000, taxCode: 'V10' })],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.amount).toBe(1_500_000);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const con = await conCua(r.body.data.id);
    expect(con).toHaveLength(1);
    expect(con[0]!.amount).toBe(1_630_000);
  });

  it('không có dòng có tiền thì chặn ghi sổ', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-21', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, lines: [dong({ name: 'Cước', price: 0, taxCode: 'V08' })] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status).not.toBe(200);
  });

  it('là chi phí mua hàng: phải chọn phiếu nhập; chọn rồi thì phân bổ vào mã hàng và ghi sổ được', async () => {
    const pn = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'DV1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(pn.status, JSON.stringify(pn.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${pn.body.data.id}/approve`)).status).toBe(200);
    const thieu = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-22', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, purchaseCost: true, lines: [dong({ name: 'Cước vận chuyển', price: 200_000, taxCode: 'V08' })] });
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${thieu.body.data.id}/approve`)).status).not.toBe(200);
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-22', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, purchaseCost: true, refIds: [pn.body.data.id], lines: [dong({ name: 'Cước vận chuyển', price: 200_000, taxCode: 'V08' })] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.allocation).toEqual([{ sku: 'DV1', name: 'x', amount: 200_000 }]);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
  });
});
