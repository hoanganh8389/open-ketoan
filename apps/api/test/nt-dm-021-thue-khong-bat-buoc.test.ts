// [2026-11-30 04:20 PM kiennt] NT-DM-021 — thuế suất GTGT của mặt hàng không bắt buộc; chứng từ chặn dòng chưa có thuế (đóng góp)
/**
 *   - mặt hàng lưu được khi không khai thuế (API), lưới DM10 trả thuế trống;
 *   - phiếu mua: dòng hàng mua gửi thuế trống → 400 MUA_HANG_LINE_NO_TAX (không tự lấy 8%); chọn thuế tay thì ghi được;
 *     dòng quà / hàng tặng (0đ) gửi thuế trống → lấy loại mặc định theo ngày như trước.
 * Khuyến mại / phí ship trên đơn hàng bán: apps/api/test/nt-bh-032-giao-hang.test.ts; Nhập Excel mặt hàng: nt-dm-003 E3. Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-THUE';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }];

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thuế thử', kind: 'supplier' });
  const a = await call(t, 'PUT', '/api/v1/catalog/products/THUE-KHONG?new=1', { name: 'Hàng chưa khai thuế', unit: 'Hộp', units: us });
  expect(a.status, JSON.stringify(a.body)).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-DM-021 — mặt hàng không khai thuế', () => {
  it('lưu được, đọc lại thuế trống; lưới DM10 trả thuế trống', async () => {
    const g = await call(t, 'GET', '/api/v1/catalog/products/THUE-KHONG');
    expect(g.body.data).toMatchObject({ taxOutCode: null, taxInCode: null });
    const ds = await call(t, 'GET', '/api/v1/products?search=THUE-KHONG&pageSize=5');
    expect((ds.body.data as { sku: string; taxOutCode: string | null }[]).find((x) => x.sku === 'THUE-KHONG')?.taxOutCode).toBeNull();
  });
});

describe('NT-DM-021 — phiếu mua chặn dòng hàng mua chưa có thuế', () => {
  const line = (extra: Record<string, unknown>) => ({ lineKey: `l${JSON.stringify(extra).length}`, sku: 'THUE-KHONG', name: 'Hàng chưa khai thuế', unit: 'Hộp', qty: 2, price: 10_000, lineType: 'buy', ...extra });
  const doc = (lines: unknown[]) => ({ kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, docDate: '2026-11-30', outsideOrder: { reason: 'Thử thuế trống' }, lines });

  it('dòng hàng mua thuế trống → 400 MUA_HANG_LINE_NO_TAX, không tự lấy 8%', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', doc([line({ taxCode: '' })]));
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(400);
    expect(JSON.stringify(r.body)).toMatch(/Dòng 1 \(THUE-KHONG\): chưa chọn thuế suất/);
  });

  it('chọn thuế tay trên dòng → ghi được, dòng mang đúng thuế đã chọn', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', doc([line({ taxCode: '5' })]));
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
    expect(r.body.data.lines[0].taxCode).toBe('5');
  });

  it('dòng hàng tặng 0đ thuế trống → lấy loại mặc định theo ngày (không chặn)', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', doc([line({ taxCode: '5' }), line({ lineKey: 'qua', lineType: 'gift_seller', price: 0, taxCode: '' })]));
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
    expect(r.body.data.lines[1].taxCode).toBe('8');
  });
});
