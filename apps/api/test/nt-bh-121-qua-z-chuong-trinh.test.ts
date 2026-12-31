// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: khuôn khuyến mại có quà nhận `zGifts`; Core gắn `z: true` cho quà có mã trong danh sách (đóng góp)
// [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — mã quà bỏ tích Xuất VAT (zGifts) phải là mã đuôi Z: đổi mã quà thử sang ...Z (docs/nghiep-vu/72) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/ban-hang/NT-BH-121-qua-z-chuong-trinh.md (phần 1).
 *   1. Mua 2 SUA121 tặng 1 BINH121 (buy_x_get_y@2), BINH121 tích Z → quà trả về có z: true; hàng mua không có dòng quà.
 *   2. Cùng chương trình không khai zGifts → quà không có z (chương trình cũ không đổi).
 *   3. Quà theo tổng đơn @1 / @2 và mua X tặng Y @1 nhận zGifts; chỉ quà có mã trong danh sách mang z.
 *   4. zGifts sai kiểu (không phải mảng mã) → khuôn từ chối khi phát hành.
 *   5. zGifts không đổi cách tính: cùng giỏ, số quà / tiền giảm như chương trình không khai.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const DAY = '2026-12-12';
type Gift = { sku: string; qty: number; z?: true; policyRef: { key: string } };
const pub = async (key: string, ruleContract: string, params: unknown) => {
  const r = await call(ctx, 'POST', '/api/v1/policies', { key, ruleContract, params, effectiveFrom: '2026-12-01', reason: 'NT-BH-121' });
  expect(r.status, `${key}: ${JSON.stringify(r.body)}`).toBe(201);
};
const gifts = async (key: string, lines: unknown[]) => {
  const r = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: DAY, lines, policies: [{ key }] });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return (r.body.data as { gifts: Gift[] }).gifts;
};

beforeAll(async () => {
  ctx = await setupTenant();
});
afterAll(async () => {
  await ctx?.app.close();
});

describe('NT-BH-121 phần 1 — quà Z theo chương trình (khuôn + Core)', () => {
  it('§1–§2 mua X tặng Y @2: quà tích Z mang z: true; chương trình không khai zGifts thì không có z', async () => {
    const params = { buy: { items: [{ sku: 'SUA121', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'BINH121Z', qty: 1 }], choose: 1 }, repeat: true };
    await pub('KM121-Z', 'sale.promo.buy_x_get_y@2', { ...params, zGifts: ['BINH121Z'] });
    await pub('KM121-THUONG', 'sale.promo.buy_x_get_y@2', params);
    const lines = [{ lineKey: 'a', sku: 'SUA121', qty: 4 }];
    const z = await gifts('KM121-Z', lines);
    expect(z.map((g) => [g.sku, g.qty, g.z])).toEqual([['BINH121Z', 2, true]]);
    const thuong = await gifts('KM121-THUONG', lines);
    expect(thuong.map((g) => [g.sku, g.qty])).toEqual([['BINH121Z', 2]]);
    expect('z' in thuong[0]!).toBe(false);
  });

  it('§3 quà theo tổng đơn @1 / @2, mua X tặng Y @1: chỉ quà có mã trong zGifts mang z', async () => {
    await pub('KM121-OG1', 'sale.promo.order_gift@1', { tiers: [{ minOrder: 100_000, gifts: [{ sku: 'BINH121Z', qty: 1 }, { sku: 'MUONG121Z', qty: 1 }] }], zGifts: ['BINH121Z'] });
    await pub('KM121-OG2', 'sale.promo.order_gift@2', { tiers: [{ minOrder: 100_000, gifts: [{ sku: 'MUONG121Z', qty: 1 }] }], zGifts: ['MUONG121Z'] });
    await pub('KM121-BX1', 'sale.promo.buy_x_get_y@1', { buy: { sku: 'SUA121', qty: 1 }, get: { sku: 'KHAN121Z', qty: 1 }, zGifts: ['KHAN121Z'] });
    const lines = [{ lineKey: 'a', sku: 'SUA121', qty: 1, price: 150_000 }];
    expect((await gifts('KM121-OG1', lines)).map((g) => [g.sku, g.z ?? false])).toEqual([['BINH121Z', true], ['MUONG121Z', false]]);
    expect((await gifts('KM121-OG2', lines)).map((g) => [g.sku, g.z ?? false])).toEqual([['MUONG121Z', true]]);
    expect((await gifts('KM121-BX1', lines)).map((g) => [g.sku, g.z ?? false])).toEqual([['KHAN121Z', true]]);
  });

  it('§4 zGifts sai kiểu → khuôn từ chối khi phát hành', async () => {
    const r = await call(ctx, 'POST', '/api/v1/policies', {
      key: 'KM121-SAI', ruleContract: 'sale.promo.buy_x_get_y@2', effectiveFrom: '2026-12-01', reason: 'thử',
      params: { buy: { items: [{ sku: 'SUA121', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'BINH121Z', qty: 1 }], choose: 1 }, zGifts: 'BINH121Z' },
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('zGifts');
  });

  it('§5 zGifts không đổi cách tính: cùng giỏ ra cùng số quà', async () => {
    const lines = [{ lineKey: 'a', sku: 'SUA121', qty: 7 }];
    const z = await gifts('KM121-Z', lines);
    const thuong = await gifts('KM121-THUONG', lines);
    expect(z.map((g) => [g.sku, g.qty])).toEqual(thuong.map((g) => [g.sku, g.qty]));
  });
});
