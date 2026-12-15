// [2026-12-14 12:15 PM Võ Hoàng] NGHIEM-THU — NT-DM-024 giá bán tự động theo tỷ lệ lãi: mặt hàng mới, hàng chính, tính giá vốn tự ghi lại (NT-DM-025: không còn lấy giá mua NCC) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-024-gia-tu-dong-ty-le-lai.md.
 *   TN1  mặt hàng mới (hàng chính, chưa có giá vốn, chưa có giá mua) khai 30% → lưu được, chưa có dòng tự động (thiếu căn cứ giá).
 *   TN2  [NT-DM-027 15/12] khai giá mua NCC (chưa có giá vốn) → ghi giá tự động ngay từ giá mua; xoá giá mua → giữ giá cũ, cảnh báo thiếu cả hai.
 *        Có giá vốn bình quân 100.000 / Cái → Cái 100.000 × 1,3 × 1,1 (thuế) = 143.000, Thùng 1.430.000 (× thuế bán ra, tròn 500 đ).
 *   TN3  máy bán: hàng chính chưa có giá công ty → giá tự động (auto); có giá công ty → giá công ty thắng.
 *   TN4  hàng thường giữ thứ tự chi nhánh → tự động → công ty.
 *   TN5  tính giá vốn kỳ mới → bảng giá tự động tự ghi lại theo giá vốn bình quân kỳ mới nhất.
 *   TN6  bước ghi bảng giá lỗi → lượt tính giá vốn vẫn ghi, trả autoPrice.error.
 *   TN7  chưa có bảng giá tự động → lưu mặt hàng tự tạo bảng TU-DONG.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { registerAfterCostingHook } from '../src/kernel/public.js';
import { capNhatGiaTuDong } from '../src/modules/catalog/gia-ty-le-lai.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('NT-DM-024 — giá bán tự động theo tỷ lệ lãi (API)', () => {
  let t: TestCtx;
  let tid = '';
  let cn = '';
  const giaTuDong = async (sku: string, unit = 'Cái') => {
    const r = await db.selectFrom('product_prices').innerJoin('price_lists', (j) => j.onRef('price_lists.tenant_id', '=', 'product_prices.tenant_id').onRef('price_lists.code', '=', 'product_prices.price_list_code'))
      .select('product_prices.price').where('product_prices.tenant_id', '=', tid).where('price_lists.is_auto', '=', true).where('sku', '=', sku).where('unit', '=', unit).executeTakeFirst();
    return r?.price == null ? null : Number(r.price);
  };
  const giaBan = async (sku: string) => (await sql<{ price: string | null; price_source: string | null }>`
    SELECT price::text, price_source FROM bizcity_read.branch_prices WHERE tenant_id = ${tid} AND branch_code = ${cn} AND sku = ${sku} AND unit = 'Cái'`.execute(db)).rows[0];
  const units = [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: false }, { unit: 'Thùng', ratio: 10, isDefault: false, isPurchaseDefault: true }];

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    cn = (await db.selectFrom('branches').select('code').where('tenant_id', '=', tid).orderBy('code').executeTakeFirstOrThrow()).code;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R10').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R10', name: 'Thuế 10%', rate: '10', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_auto', '=', true).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values([{ tenant_id: tid, code: 'D24-CTY', name: 'Giá công ty', is_company: true }, { tenant_id: tid, code: 'D24-CN', name: 'Giá chi nhánh', is_company: false }]).execute();
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/D24-CN/branches', { branchCodes: [cn] })).status).toBeLessThan(300);
  }, 120_000);
  afterAll(async () => {
    registerAfterCostingHook((trx, auth) => capNhatGiaTuDong(trx, auth.tenantId, auth.actor));
    await t.app.close();
  });

  it('TN1 + TN7: mặt hàng mới là hàng chính, khai 30%, chưa có giá vốn / giá mua → lưu được, tự tạo bảng TU-DONG, chưa có dòng', async () => {
    const r = await call(t, 'PUT', '/api/v1/catalog/products/D24-CHINH?new=1', { name: 'Sữa D24 hàng chính', unit: 'Cái', taxOutCode: 'R10', isMain: true, saleMarkupPct: 30, units });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const bang = await db.selectFrom('price_lists').select(['code', 'is_auto']).where('tenant_id', '=', tid).where('is_auto', '=', true).execute();
    expect(bang).toEqual([{ code: 'TU-DONG', is_auto: true }]);
    expect(await giaTuDong('D24-CHINH')).toBeNull();
  });

  // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (thay NT-DM-025 chốt Q2): giá mua NCC là giá làm gốc — khai giá mua qua API thì bảng giá tự động
  // ghi ngay (hook sau giá mua); xoá giá mua mà chưa có giá vốn → giữ giá cũ, cảnh báo; có giá vốn → ghi theo giá vốn (đóng góp)
  it('TN2: khai giá mua NCC 1.100.000 / Thùng gồm thuế → 143.000 / Cái, 1.430.000 / Thùng ngay; xoá giá mua → giữ giá, cảnh báo; có giá vốn 100.000 → 143.000', async () => {
    const s1 = await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [{ sku: 'D24-CHINH', unit: 'Thùng', price: 1100000, priceIncludesVat: true, taxCode: 'R10' }] });
    expect(s1.status, JSON.stringify(s1.body).slice(0, 300)).toBe(200);
    expect(await giaTuDong('D24-CHINH')).toBe(143000);
    expect(await giaTuDong('D24-CHINH', 'Thùng')).toBe(1430000);
    const pv = await call<{ data: { rows: { sku: string; unit: string; suggested: number | null; costFrom: string; costSource: { kind: string; unit: string; price: number } | null }[] } }>(t, 'GET', '/api/v1/catalog/price-lists/D24-CTY/markup-preview');
    expect(pv.body.data.rows.find((x) => x.sku === 'D24-CHINH' && x.unit === 'Cái')).toMatchObject({ suggested: 143000, costFrom: expect.stringContaining('giá mua'), costSource: { kind: 'ncc', unit: 'Thùng', price: 1100000 } });
    const id = (await db.selectFrom('supplier_products').select('id').where('tenant_id', '=', tid).where('sku', '=', 'D24-CHINH').executeTakeFirstOrThrow()).id;
    expect((await call(t, 'DELETE', `/api/v1/purchase/supplier-products/${id}`)).status).toBe(200);
    const r = await call<{ data: { saved: number; warnings: { sku: string; reason: string; keptPrice: number | null }[] } }>(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', { skus: ['D24-CHINH'] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data.warnings.map((w) => w.reason)).toEqual([expect.stringContaining('Thiếu giá mua NCC và giá vốn'), expect.stringContaining('Thiếu giá mua NCC và giá vốn')]);
    expect(await giaTuDong('D24-CHINH')).toBe(143000); // giữ giá hợp lệ cũ
    // Có giá vốn bình quân kỳ 09 → lưu lại mặt hàng (form) ghi giá theo giá vốn
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'D24-CHINH', year: 2026, month: 9, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '1000000',
      unit_cost: '100000', out_qty: '0', closing_qty: '10', closing_value: '1000000' }).execute();
    expect((await call(t, 'PUT', '/api/v1/catalog/products/D24-CHINH', { saleMarkupPct: 30 })).status).toBe(200);
    expect(await giaTuDong('D24-CHINH')).toBe(143000);
    expect(await giaTuDong('D24-CHINH', 'Thùng')).toBe(1430000);
  });

  it('TN3: máy bán — hàng chính chưa có giá công ty → giá tự động; có giá công ty → giá công ty thắng (0245)', async () => {
    expect(await giaBan('D24-CHINH')).toEqual({ price: '143000.00', price_source: 'auto' });
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/D24-CTY/prices', { rows: [{ sku: 'D24-CHINH', unit: 'Cái', price: 150000 }] })).status).toBe(200);
    expect(await giaBan('D24-CHINH')).toEqual({ price: '150000.00', price_source: 'company' });
    // Giá chi nhánh không áp cho hàng chính
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/D24-CN/prices', { rows: [{ sku: 'D24-CHINH', unit: 'Cái', price: 99000 }] })).status).toBe(200);
    expect(await giaBan('D24-CHINH')).toEqual({ price: '150000.00', price_source: 'company' });
  });

  it('TN4: hàng thường giữ thứ tự chi nhánh → tự động → công ty', async () => {
    expect((await call(t, 'PUT', '/api/v1/catalog/products/D24-THUONG?new=1', { name: 'Sữa D24 hàng thường', unit: 'Cái', taxOutCode: 'R10', isMain: false, saleMarkupPct: 30, units })).status).toBe(200);
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'D24-THUONG', year: 2026, month: 9, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '1000000',
      unit_cost: '100000', out_qty: '0', closing_qty: '10', closing_value: '1000000' }).execute();
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/D24-CTY/prices', { rows: [{ sku: 'D24-THUONG', unit: 'Cái', price: 200000 }] })).status).toBe(200);
    expect((await call(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', { skus: ['D24-THUONG'] })).status).toBe(200);
    expect(await giaBan('D24-THUONG')).toEqual({ price: '143000.00', price_source: 'auto' });
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/D24-CN/prices', { rows: [{ sku: 'D24-THUONG', unit: 'Cái', price: 120000 }] })).status).toBe(200);
    expect(await giaBan('D24-THUONG')).toEqual({ price: '120000.00', price_source: 'branch' });
  });

  it('TN5: tính giá vốn → bảng giá tự động tự ghi lại theo giá vốn bình quân kỳ mới nhất: 80.000 × 1,3 × 1,1 = 114.400 → 114.500', async () => {
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'D24-CHINH', year: 2026, month: 10, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '800000',
      unit_cost: '80000', out_qty: '0', closing_qty: '10', closing_value: '800000' }).execute();
    const r = await call<{ data: { autoPrice?: { saved: number } } }>(t, 'POST', '/api/v1/inventory/costing', { period: '2026-12' });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data.autoPrice).toMatchObject({ saved: expect.any(Number) });
    expect(await giaTuDong('D24-CHINH')).toBe(114500);
    expect(await giaTuDong('D24-THUONG')).toBe(143000);
  });

  it('TN6: bước ghi bảng giá lỗi → lượt tính giá vốn vẫn ghi, trả autoPrice.error; giá tự động giữ nguyên', async () => {
    registerAfterCostingHook(async (trx) => { await sql`UPDATE product_prices SET price = 1 WHERE tenant_id = ${tid}`.execute(trx); throw new Error('thử lỗi bảng giá'); });
    const r = await call<{ data: { autoPrice?: { error: string }; period: string } }>(t, 'POST', '/api/v1/inventory/costing', { period: '2026-12' });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data).toMatchObject({ period: '2026-12', autoPrice: { error: 'thử lỗi bảng giá' } });
    expect(await giaTuDong('D24-CHINH')).toBe(114500);
    registerAfterCostingHook((trx, auth) => capNhatGiaTuDong(trx, auth.tenantId, auth.actor));
  });
});
