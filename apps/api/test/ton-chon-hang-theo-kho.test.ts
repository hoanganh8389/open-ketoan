// [2026-12-07 09:40 PM Võ Hoàng] Sửa BH10 (chốt Hoàng) — test GET /api/v1/inventory/items?warehouseCode: tồn ô chọn mã hàng theo phân kho (đóng góp)
/**
 * CN02 có hai phân kho: CN02-K1 (mặc định), CN02-K2. Nhập 6 hộp không ghi mã kho (thuộc kho mặc định), 10 hộp vào K1, 3 hộp vào K2.
 *   - Không truyền warehouseCode: như cũ (cả chi nhánh 19; không truyền chi nhánh cũng 19 — chỉ CN02 có tồn).
 *   - warehouseCode=CN02-K1 → 16 (10 + 6 dòng không ghi mã kho của kho mặc định); CN02-K2 → 3; kho không có → null.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const SKU = 'TONKHO01';
let ctx: TestCtx;
const stock = async (q: string) => {
  const r = await call(ctx, 'GET', `/api/v1/inventory/items?search=${SKU}&limit=5${q}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return (r.body.data as { sku: string; stock: number | null }[]).find((x) => x.sku === SKU)!.stock;
};

beforeAll(async () => {
  ctx = await setupTenant();
  expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBe(201);
  expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa tồn theo kho', unit: 'Hộp' }] })).status).toBeLessThan(300);
  await nhapTon(ctx, 'CN02', [[SKU, 6, 'Hộp']], '2026-10-01', 'NHAP-TK-CU');
  for (const [code, isDefault] of [['CN02-K1', true], ['CN02-K2', false]] as const) {
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: 'CN02', name: `Kho ${code}`, isDefault })).status).toBeLessThan(300);
  }
  await nhapTon(ctx, 'CN02', [[SKU, 10, 'Hộp']], '2026-10-02', 'NHAP-TK-K1', 'CN02-K1');
  await nhapTon(ctx, 'CN02', [[SKU, 3, 'Hộp']], '2026-10-02', 'NHAP-TK-K2', 'CN02-K2');
}, 120_000);

describe('ô chọn mã hàng — tồn theo phân kho (warehouseCode)', () => {
  it('không truyền warehouseCode: như cũ (cả chi nhánh / mọi chi nhánh)', async () => {
    expect(await stock('&branchCode=CN02')).toBe(19);
    expect(await stock('')).toBe(19);
  });
  it('warehouseCode: chỉ số lượng của kho đó (kho mặc định cộng dòng không ghi mã kho)', async () => {
    expect(await stock('&branchCode=CN02&warehouseCode=CN02-K1')).toBe(16);
    expect(await stock('&branchCode=CN02&warehouseCode=CN02-K2')).toBe(3);
    expect(await stock('&warehouseCode=CN02-K2')).toBe(3);
  });
  it('kho không có phát sinh → không có tồn', async () => {
    expect(await stock('&branchCode=CN02&warehouseCode=KHONG-CO')).toBeNull();
  });
});
