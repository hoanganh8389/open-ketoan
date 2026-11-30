/**
 * [2026-11-30 10:30 AM Nguyễn Văn Thủy] GĐ16 GIÁ MUA THEO ĐƠN VỊ (hợp đồng): chi nhánh khai giá riêng; phiếu ưu tiên giá của chính đơn vị
 * → đơn vị cấp trên gần nhất → giá Công ty (branchCode rỗng). Đơn vị khác không lấy giá của nhau (đóng góp)
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { priceFor, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { call, setupTenant, type TestCtx } from './helpers.js';

const us: ProductUnit[] = [{ unit: 'Lon', ratio: 1, isDefault: true }];
const sp = (id: number, price: number, branchCode?: string, extra: Partial<SupplierProduct> = {}): SupplierProduct =>
  ({ id: String(id), partnerCode: 'N1', contractCode: 'HD1', sku: 'A', unit: 'Lon', price, priceIncludesVat: false, warnPct: 2, isActive: true, ...(branchCode ? { branchCode } : {}), ...extra } as SupplierProduct);
const gia = (rows: SupplierProduct[], branchCodes?: string[]) => priceFor(rows, { date: '2026-11-30', partnerCode: 'N1', sku: 'A', unit: 'Lon', contractCode: 'HD1', branchCodes }, us)?.price;

describe('Giá mua theo đơn vị (thuần)', () => {
  // Cây: CTY › MB › HN ; CTY › MN
  const rows = [sp(1, 100_000), sp(2, 95_000, 'MB'), sp(3, 92_000, 'HN'), sp(4, 99_000, 'MN')];
  it('đơn vị có giá riêng: lấy giá của chính đơn vị', () => {
    expect(gia(rows, ['HN', 'MB', 'CTY'])).toBe(92_000);
    expect(gia(rows, ['MN', 'CTY'])).toBe(99_000);
  });
  it('đơn vị chưa khai: lấy giá đơn vị cấp trên gần nhất, rồi giá Công ty', () => {
    expect(gia(rows, ['HP', 'MB', 'CTY'])).toBe(95_000);
    expect(gia(rows, ['DN', 'CTY'])).toBe(100_000);
  });
  it('không nói đơn vị (giá Công ty): không lấy giá riêng của chi nhánh nào', () => {
    expect(gia(rows)).toBe(100_000);
    expect(gia([sp(5, 92_000, 'HN')])).toBeUndefined();
  });
  it('giá đơn vị đi theo hiệu lực: đợt riêng hết hạn thì quay về giá cấp trên', () => {
    expect(gia([sp(1, 100_000), sp(6, 90_000, 'HN', { validTo: '2026-11-01' })], ['HN', 'CTY'])).toBe(100_000);
  });
});

describe('Giá mua theo đơn vị (qua API)', () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await setupTenant();
    await call(t, 'PUT', '/api/v1/partners/NCC-DV', { name: 'NCC thử giá đơn vị', kind: 'supplier' });
    const p = await call(t, 'PUT', '/api/v1/catalog/products/DV1?new=1', { name: 'Hàng thử giá đơn vị', unit: 'Lon', taxInCode: 'V08', units: us });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  });
  it('cùng NCC × mã × ĐVT × ngày: lưu được một dòng Công ty và một dòng của chi nhánh; đọc lại đúng đơn vị khai', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [
      { partnerCode: 'NCC-DV', sku: 'DV1', unit: 'Lon', price: 10_000, priceIncludesVat: false, warnPct: 2, isActive: true },
      { partnerCode: 'NCC-DV', sku: 'DV1', unit: 'Lon', price: 9_500, priceIncludesVat: false, warnPct: 2, isActive: true, branchCode: 'CN-X' },
    ] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const l = await call(t, 'GET', '/api/v1/purchase/supplier-products?partnerCode=NCC-DV');
    const ds = (l.body as { data: { rows: SupplierProduct[] } }).data.rows.filter((x) => x.sku === 'DV1');
    expect(ds.map((x) => [x.branchCode ?? '', x.price]).sort()).toEqual([['', 10_000], ['CN-X', 9_500]]);
    // Lưu lại dòng của chi nhánh (cập nhật giá) không đè dòng Công ty
    const cn = ds.find((x) => x.branchCode === 'CN-X')!;
    const u = await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [{ ...cn, price: 9_000 }] });
    expect(u.status, JSON.stringify(u.body)).toBe(200);
    const l2 = await call(t, 'GET', '/api/v1/purchase/supplier-products?partnerCode=NCC-DV');
    expect((l2.body as { data: { rows: SupplierProduct[] } }).data.rows.filter((x) => x.sku === 'DV1').map((x) => [x.branchCode ?? '', x.price]).sort()).toEqual([['', 10_000], ['CN-X', 9_000]]);
  });
});
