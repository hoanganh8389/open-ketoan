// [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — form phiếu nhập gọn: lưu cách chiết khấu trên cả hoá đơn; lời kiểm tra theo ô Hoá đơn (nhận kèm / nhận sau / không có) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/FG1?new=1', { name: 'Hàng thử form gọn', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', '/api/v1/partners/NCC-FG', { name: 'NCC thử form gọn', kind: 'supplier' });
}, 90_000);
afterAll(async () => { await t.app.close(); });

const phieu = (o: Record<string, unknown> = {}) => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-FG', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: 'a', sku: 'FG1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy' }], ...o,
});
const ma = (b: { data: { checks?: { code: string }[] } }) => (b.data.checks ?? []).map((c) => c.code);

describe('Form phiếu nhập gọn', () => {
  it('lưu và đọc lại cách chiết khấu trên cả hoá đơn', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ discountMode: { mode: 'pct', value: 5 }, lines: [{ lineKey: 'a', sku: 'FG1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy', discountPct: 5 }] }));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const g = await call(t, 'GET', `/api/v1/purchase/documents/${r.body.data.id}`);
    expect(g.body.data.doc.discountMode).toEqual({ mode: 'pct', value: 5 });
    expect(g.body.data.doc.totals.beforeTax).toBe(95_000);
  });

  it('ô Hoá đơn: nhận kèm chưa có số → nhắc ghi; nhận sau → báo chờ; không có mà còn thuế → cảnh báo không khấu trừ', async () => {
    const kem = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ docDate: '2026-10-21' }));
    expect(kem.status, JSON.stringify(kem.body)).toBe(201);
    const sau = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ docDate: '2026-10-22', invoicePlan: { mode: 'later' } }));
    const khong = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ docDate: '2026-10-23', invoicePlan: { mode: 'none' } }));
    const khongKkkn = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ docDate: '2026-10-24', invoicePlan: { mode: 'none' }, lines: [{ lineKey: 'a', sku: 'FG1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'KKKN', lineType: 'buy' }] }));
    const lay = async (id: string) => (await call(t, 'POST', `/api/v1/purchase/documents/${id}/analyze`)).body;
    const chk = async (r: { body: { data: { id: string; checks?: { code: string; text: string }[] } } }) => {
      const c = r.body.data.checks ?? (await lay(r.body.data.id))?.data?.checks ?? [];
      return c as { code: string; text: string }[];
    };
    const a = await chk(kem), b = await chk(sau), c = await chk(khong), d = await chk(khongKkkn);
    expect(a.find((x) => x.code === 'no_invoice')?.text).toMatch(/Nhận kèm hoá đơn/);
    expect(b.find((x) => x.code === 'no_invoice')?.text).toMatch(/Nhận hoá đơn sau/);
    expect(c.some((x) => x.code === 'no_invoice_tax')).toBe(true);
    expect(d.some((x) => x.code === 'no_invoice_tax')).toBe(false);
    expect(d.find((x) => x.code === 'no_invoice')?.text).toMatch(/Z — không hoá đơn/);
    void ma;
  });
});
