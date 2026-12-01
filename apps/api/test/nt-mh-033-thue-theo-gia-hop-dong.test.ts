// [2026-12-01 09:44 AM kiennt] NT-MH-033 — tính thử phiếu mua có dòng hàng mua chưa chọn thuế: không lỗi kỹ thuật, báo dòng kiểm tra chặn (đóng góp)
/**
 *   - POST /purchase/analyze với dòng hàng mua thuế trống → 200, có kiểm tra `line_no_tax` (chặn) đúng dòng; trước đây 400 "Mã số thuế: không được để trống";
 *   - dòng đã chọn thuế → không có `line_no_tax`; ghi phiếu thuế trống vẫn 400 MUA_HANG_LINE_NO_TAX (NT-DM-021).
 * Phần đơn đặt / phiếu nhập lấy thuế của dòng giá hợp đồng nằm ở giao diện (PhieuMuaForm / DienMatHang). Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-033';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }];
const line = (taxCode: string) => ({ lineKey: 'a', sku: 'MA-033', name: 'Hàng 033', unit: 'Hộp', qty: 2, price: 100_000, taxCode, lineType: 'buy' });
const doc = (taxCode: string) => ({ kind: 'order', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, docDate: '2026-12-01', orderDiscount: {}, lines: [line(taxCode)] });
type Ck = { code: string; text: string; blocking?: boolean; lineKey?: string };

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC 033', kind: 'supplier' });
  expect((await call(t, 'PUT', '/api/v1/catalog/products/MA-033?new=1', { name: 'Hàng 033', unit: 'Hộp', units: us })).status).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-MH-033 — tính thử phiếu mua có dòng chưa chọn thuế', () => {
  it('thuế trống → 200, kiểm tra line_no_tax chặn đúng dòng (không còn lỗi "Mã số thuế")', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/analyze', doc(''));
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    const ck = (r.body.data.checks as Ck[]).find((c) => c.code === 'line_no_tax');
    expect(ck).toMatchObject({ blocking: true, lineKey: 'a' });
    expect(ck!.text).toMatch(/Dòng 1 \(MA-033\): chưa chọn thuế suất/);
  });

  it('đã chọn thuế → không có line_no_tax; ghi phiếu thuế trống vẫn bị chặn', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/analyze', doc('5'));
    expect(r.status).toBe(200);
    expect((r.body.data.checks as Ck[]).some((c) => c.code === 'line_no_tax')).toBe(false);
    const s = await call(t, 'POST', '/api/v1/purchase/documents', doc(''));
    expect(s.status).toBe(400);
    expect(JSON.stringify(s.body)).toMatch(/chưa chọn thuế suất/);
  });
});
