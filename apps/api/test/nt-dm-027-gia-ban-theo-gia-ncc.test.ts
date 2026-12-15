// [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 giá bán cố định tính từ giá mua NCC cao nhất (kế toán 15/12) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md.
 *   T1  nhiều dòng giá mua (2 NCC, 2 chi nhánh, giá chung, ĐVT khác, gồm / chưa thuế) → lấy CAO NHẤT quy về ĐVT gốc chưa thuế; bỏ dòng hết hạn,
 *       chưa hiệu lực, ngừng dùng, giá trống. Nguồn trả kèm (NCC, chi nhánh, ĐVT, giá, gồm thuế, số dòng) để màn ghi "lấy từ đâu" và mở MH38.
 *   T2  có cả giá vốn bình quân → giá mua NCC vẫn thắng.
 *   T3  sửa giá mua qua API (MH38 / thẻ Giá mua) → bảng giá tự động tự ghi lại ngay.
 *   T4  mã không có giá mua NCC → giá vốn bình quân, nguồn "giá vốn bình quân kỳ MM/YYYY".
 *   T5  không có cả hai → endpoint trả null, xem trước báo thiếu cả hai.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type Nguon = { kind: 'ncc'; partnerCode: string | null; branchCode: string; unit: string; price: number; incVat: boolean; rows: number } | { kind: 'von'; period: string };
type GiaGoc = { cost: number; period: string; from: string; source: Nguon } | null;

describe('NT-DM-027 — giá bán cố định theo giá mua NCC cao nhất (API)', () => {
  let t: TestCtx;
  let tid = '';
  const units = [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: false }, { unit: 'Thùng', ratio: 10, isDefault: false, isPurchaseDefault: true }];
  const giaTuDong = async (sku: string, unit = 'Cái') => {
    const r = await db.selectFrom('product_prices').innerJoin('price_lists', (j) => j.onRef('price_lists.tenant_id', '=', 'product_prices.tenant_id').onRef('price_lists.code', '=', 'product_prices.price_list_code'))
      .select('product_prices.price').where('product_prices.tenant_id', '=', tid).where('price_lists.is_auto', '=', true).where('sku', '=', sku).where('unit', '=', unit).executeTakeFirst();
    return r?.price == null ? null : Number(r.price);
  };
  const giaGoc = async (sku: string) => (await call<{ data: GiaGoc }>(t, 'GET', `/api/v1/catalog/sale-markups/cost?sku=${encodeURIComponent(sku)}`)).body.data;
  const homQua = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const ngayMai = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const taoMa = async (sku: string) => {
    const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Cái', taxOutCode: 'R10', isMain: true, saleMarkupPct: 30, units });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  };
  const giaMua = (rows: Record<string, unknown>[]) => call(t, 'POST', '/api/v1/purchase/supplier-products', { rows });

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R10').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R10', name: 'Thuế 10%', rate: '10', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values({ tenant_id: tid, code: 'D27-CTY', name: 'Giá công ty', is_company: true }).execute();
    for (const s of ['D27-A', 'D27-B', 'D27-C']) await taoMa(s);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('T1: lấy giá mua cao nhất mọi NCC, mọi chi nhánh (quy ĐVT gốc, chưa thuế); bỏ dòng hết hạn / chưa hiệu lực / ngừng / giá trống', async () => {
    const r = await giaMua([
      { partnerCode: 'NCC-X', sku: 'D27-A', unit: 'Cái', price: 90000, branchCode: 'CN01' },                                       // 90.000
      { partnerCode: 'NCC-Y', sku: 'D27-A', unit: 'Thùng', price: 1210000, priceIncludesVat: true, taxCode: 'R10', branchCode: 'CN02' }, // 1.100.000 / 10 = 110.000
      { partnerCode: null, sku: 'D27-A', unit: 'Cái', price: 95000 },                                                           // giá chung 95.000
      { partnerCode: 'NCC-Z', sku: 'D27-A', unit: 'Cái', price: 200000, validTo: homQua() },                                    // hết hạn
      { partnerCode: 'NCC-W', sku: 'D27-A', unit: 'Cái', price: 250000, validFrom: ngayMai() },                                  // chưa hiệu lực
      { partnerCode: 'NCC-V', sku: 'D27-A', unit: 'Cái', price: 300000, isActive: false },                                       // ngừng dùng
      { partnerCode: 'NCC-U', sku: 'D27-A', unit: 'Cái', price: null },                                                         // chưa khai giá
    ]);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const g = await giaGoc('D27-A');
    expect(g?.cost).toBeCloseTo(110000, 4);
    expect(g?.source).toMatchObject({ kind: 'ncc', partnerCode: 'NCC-Y', branchCode: 'CN02', unit: 'Thùng', price: 1210000, incVat: true, rows: 3 });
    expect(g?.from).toContain('NCC NCC-Y');
    expect(g?.from).toContain('CN CN02');
    expect(g?.from).toContain('cao nhất trong 3 giá mua');
    // 110.000 × 1,3 × 1,1 = 157.300 → 157.500; Thùng 1.573.000
    expect(await giaTuDong('D27-A')).toBe(157500);
    expect(await giaTuDong('D27-A', 'Thùng')).toBe(1573000);
  });

  it('T2: có giá vốn bình quân thấp hơn → giá mua NCC vẫn là giá làm gốc', async () => {
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'D27-A', year: 2026, month: 9, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '500000',
      unit_cost: '50000', out_qty: '0', closing_qty: '10', closing_value: '500000' }).execute();
    expect((await call(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', { skus: ['D27-A'] })).status).toBe(200);
    expect((await giaGoc('D27-A'))?.source.kind).toBe('ncc');
    expect(await giaTuDong('D27-A')).toBe(157500);
    const pv = await call<{ data: { rows: { sku: string; unit: string; cost: number | null; suggested: number | null; costSource: Nguon | null }[] } }>(t, 'GET', '/api/v1/catalog/price-lists/D27-CTY/markup-preview');
    expect(pv.body.data.rows.find((x) => x.sku === 'D27-A' && x.unit === 'Cái')).toMatchObject({ cost: 110000, suggested: 157500, costSource: { kind: 'ncc', partnerCode: 'NCC-Y' } });
  });

  it('T3: sửa giá mua qua API → bảng giá tự động ghi lại ngay (không chờ tính giá vốn)', async () => {
    const row = await db.selectFrom('supplier_products').select('id').where('tenant_id', '=', tid).where('sku', '=', 'D27-A').where('partner_code', '=', 'NCC-X').executeTakeFirstOrThrow();
    const r = await giaMua([{ id: String(row.id), partnerCode: 'NCC-X', sku: 'D27-A', unit: 'Cái', price: 120000, branchCode: 'CN01' }]);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect((await giaGoc('D27-A'))?.source).toMatchObject({ kind: 'ncc', partnerCode: 'NCC-X', branchCode: 'CN01', price: 120000 });
    // 120.000 × 1,3 × 1,1 = 171.600 → 171.500
    expect(await giaTuDong('D27-A')).toBe(171500);
  });

  it('T4: mã không có giá mua NCC → giá vốn bình quân, nguồn ghi kỳ giá vốn', async () => {
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'D27-B', year: 2026, month: 9, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '800000',
      unit_cost: '80000', out_qty: '0', closing_qty: '10', closing_value: '800000' }).execute();
    expect((await call(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', { skus: ['D27-B'] })).status).toBe(200);
    const g = await giaGoc('D27-B');
    expect(g).toMatchObject({ cost: 80000, source: { kind: 'von', period: '09/2026' }, from: 'giá vốn bình quân kỳ 09/2026' });
    // 80.000 × 1,3 × 1,1 = 114.400 → 114.500
    expect(await giaTuDong('D27-B')).toBe(114500);
  });

  it('T5: không có giá mua NCC lẫn giá vốn → null, xem trước báo thiếu cả hai', async () => {
    expect(await giaGoc('D27-C')).toBeNull();
    const pv = await call<{ data: { rows: { sku: string; unit: string; suggested: number | null; reason: string }[] } }>(t, 'GET', '/api/v1/catalog/price-lists/D27-CTY/markup-preview');
    expect(pv.body.data.rows.find((x) => x.sku === 'D27-C' && x.unit === 'Cái')).toMatchObject({ suggested: null, reason: 'Chưa khai giá mua NCC và chưa có giá vốn bình quân' });
    expect(await giaTuDong('D27-C')).toBeNull();
  });
});
