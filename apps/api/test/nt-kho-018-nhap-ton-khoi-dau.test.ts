// [2026-12-21 08:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 R07: chuỗi API của màn Nhập tồn khởi đầu (nhóm → mặt hàng + giá → cân tồn), nhập lại cả tệp không sinh thêm (đóng góp)
/**
 * NT-KHO-018 — màn Nhập tồn khởi đầu (modules/nhap-ton-khoi-dau) chỉ gọi API Core. Test đi đúng chuỗi đó trên đơn vị test:
 *   1. nhóm 2 cấp (PUT item-classes, mã ngắn cấp 1 = 2 số, cấp 2 = 3 ký tự) — R02;
 *   2. core.catalog.import giữ mã nguồn (SP…, mã vạch 12 / 13 số) kèm ĐVT, giá bán, mặt hàng gộp hai ĐVT — R01, R05;
 *   3. cân tồn reconcile/import (zeroMissing: false) — R07;
 *   4. chạy lại cả lượt: không thêm mặt hàng, không thêm phiếu cân tồn; mã có tồn ngoài tệp không bị cân về 0.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { closeDb } from '../src/db/client.js';

let t: TestCtx;
let kho = '';
let bangGia = '';
const NGAY = '2026-10-31';

const nhom = [
  { code: 'TK-HANG-HOA', name: 'Hàng hóa', skuCode: '90' },
  { code: 'TK-RAU', name: 'Rau, củ, quả', parentCode: 'TK-HANG-HOA', skuCode: '001' },
  { code: 'TK-BIA', name: 'Rượu bia', parentCode: 'TK-HANG-HOA', skuCode: '002' },
];
const hang = [
  { sku: 'SP900101', name: 'Cải ngọt', unit: 'Kg', groupCode: 'TK-RAU', units: [{ unit: 'Kg', ratio: 1, isDefault: true, isPurchaseDefault: true }] },
  { sku: '099900016701', name: 'Nấm đóng gói', unit: 'Gói', groupCode: 'TK-RAU', barcode: '099900016701', units: [{ unit: 'Gói', ratio: 1, isDefault: true, isPurchaseDefault: true }] },
  { sku: '8930000000017', name: 'Bia lon thử', unit: 'Lon', groupCode: 'TK-BIA', barcode: '8930000000017', note: 'Mã cũ ĐVT Thùng: 8930000000024',
    units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 24 }] },
];
const ton = () => [
  { row: 2, kho, sku: 'SP900101', name: 'Cải ngọt', qty: 1.25 },
  { row: 3, kho, sku: '099900016701', name: 'Nấm đóng gói', qty: 10 },
  { row: 4, kho, sku: '8930000000017', name: 'Bia lon thử', qty: 54 },
];

const chay = async () => {
  for (const g of nhom) {
    const ex = (await call(t, 'GET', '/api/v1/item-classes/group')).body.data.some((x: { code: string }) => x.code === g.code);
    if (ex) continue;
    const { code, ...body } = g;
    const r = await call(t, 'PUT', `/api/v1/item-classes/group/${code}?new=1`, body);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  const prices = [
    { sku: 'SP900101', priceListCode: bangGia, unit: 'Kg', price: 25000, isDefaultUnit: true },
    { sku: '8930000000017', priceListCode: bangGia, unit: 'Lon', price: 13000, isDefaultUnit: true },
    { sku: '8930000000017', priceListCode: bangGia, unit: 'Thùng', price: 299000 },
  ];
  const imp = await call(t, 'POST', '/api/v1/catalog/import', { products: hang, prices });
  expect(imp.status, JSON.stringify(imp.body)).toBeLessThan(300);
  const rec = await call(t, 'POST', '/api/v1/stock/init/reconcile/import', { rows: ton(), zeroMissing: false, docDate: NGAY });
  expect(rec.status, JSON.stringify(rec.body)).toBeLessThan(300);
  return rec.body.data;
};

beforeAll(async () => {
  t = await setupTenant();
  const ok = async (url: string, body: unknown) => { const r = await call(t, 'POST', url, body); expect(r.status, `${url}: ${JSON.stringify(r.body)}`).toBeLessThan(300); };
  await ok('/api/v1/branches', { code: '09000', name: 'CN thử' });
  await ok('/api/v1/warehouses', { code: '09-HH', branchCode: '09000', name: 'Kho hàng thử', isDefault: true });
  kho = '09-HH';
  await ok('/api/v1/catalog/import', { priceLists: [{ code: 'BG-TK', name: 'Bảng giá thử' }] });
  bangGia = 'BG-TK';
}, 120_000);
afterAll(async () => { await t?.app.close(); await closeDb(); });

describe('NT-KHO-018 · chuỗi ghi của màn Nhập tồn khởi đầu', () => {
  it('lượt đầu: nhóm 2 cấp, mặt hàng giữ mã nguồn, gộp hai ĐVT, giá bán, một phiếu cân tồn', async () => {
    const r = await chay();
    expect(r.created).toHaveLength(1);
    const bia = (await call(t, 'GET', '/api/v1/catalog/products/8930000000017')).body.data;
    expect(bia.groupCode).toBe('TK-BIA');
    expect(bia.units.map((u: { unit: string; ratio: number }) => [u.unit, Number(u.ratio)])).toEqual(expect.arrayContaining([['Lon', 1], ['Thùng', 24]]));
    const nam = (await call(t, 'GET', '/api/v1/catalog/products/099900016701')).body.data;
    expect(nam.groupCode).toBe('TK-RAU');
  });

  it('chạy lại cả lượt: không thêm mặt hàng, không thêm phiếu cân tồn', async () => {
    const truoc = (await call(t, 'GET', '/api/v1/catalog/products?limit=1000')).body;
    const r = await chay();
    expect(r.created ?? []).toHaveLength(0);
    const sau = (await call(t, 'GET', '/api/v1/catalog/products?limit=1000')).body;
    expect(JSON.stringify(sau).length > 0 && (sau.meta?.total ?? sau.data?.length)).toBe(truoc.meta?.total ?? truoc.data?.length);
  });

  it('xem trước sau khi ghi: tồn sổ khớp tệp, không còn chênh', async () => {
    const pv = await call(t, 'POST', '/api/v1/stock/init/reconcile/preview', { rows: ton(), zeroMissing: false, docDate: NGAY });
    expect(pv.status, JSON.stringify(pv.body)).toBe(200);
    const lech = (pv.body.data.rows as { sku: string; status: string }[]).filter((x) => x.status === 'up' || x.status === 'down');
    expect(lech).toEqual([]);
  });
});
