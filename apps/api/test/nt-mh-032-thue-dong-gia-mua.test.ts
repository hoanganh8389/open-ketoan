// [2026-12-01 09:02 AM kiennt] NT-MH-032 — thuế suất trên dòng giá mua (0195): lưu riêng trên dòng, '' = theo mặt hàng (đóng góp)
/**
 *   - lưu dòng giá có taxCode → đọc lại đúng; sửa không gửi taxCode → giữ thuế cũ; dòng mới không gửi → '';
 *   - mã thuế không có trong danh mục loại thuế → 400; thuế của mặt hàng (DM10) không đổi;
 *   - nhật ký thay đổi giá ghi kèm thuế.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-THUE-GIA';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }];
type Sp = { id: string; sku: string; unit: string; price: number | null; taxCode: string; validFrom?: string };
const rows = async (sku: string) => ((await call(t, 'GET', `/api/v1/purchase/supplier-products?partnerCode=${NCC}`)).body.data.rows as Sp[]).filter((r) => r.sku === sku);
const save = (list: Record<string, unknown>[]) => call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: list.map((x) => ({ partnerCode: NCC, unit: 'Hộp', warnPct: 2, isActive: true, ...x })) });

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thuế dòng giá thử', kind: 'supplier' });
  for (const [sku, tax] of [['GIA-KHONG', null], ['GIA-TAM', '8']] as const) {
    const p = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Hộp', units: us, ...(tax ? { taxOutCode: tax, taxInCode: tax } : {}) });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  }
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-MH-032 — thuế trên dòng giá mua', () => {
  it('mã chưa khai thuế: lưu dòng giá với thuế chọn tay → đọc lại đúng; mặt hàng vẫn trống thuế', async () => {
    const r = await save([{ sku: 'GIA-KHONG', price: 100_000, taxCode: '5' }]);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect((await rows('GIA-KHONG')).map((x) => [x.price, x.taxCode])).toEqual([[100_000, '5']]);
    expect((await call(t, 'GET', '/api/v1/catalog/products/GIA-KHONG')).body.data).toMatchObject({ taxInCode: null, taxOutCode: null });
  });

  it('sửa không gửi taxCode → giữ thuế cũ; gửi thuế mới → đổi; dòng mới không gửi → rỗng (theo mặt hàng)', async () => {
    const id = (await rows('GIA-KHONG'))[0]!.id;
    expect((await save([{ id, sku: 'GIA-KHONG', price: 110_000 }])).status).toBe(200);
    expect((await rows('GIA-KHONG'))[0]).toMatchObject({ price: 110_000, taxCode: '5' });
    expect((await save([{ id, sku: 'GIA-KHONG', price: 110_000, taxCode: '10' }])).status).toBe(200);
    expect((await rows('GIA-KHONG'))[0]!.taxCode).toBe('10');
    expect((await save([{ sku: 'GIA-TAM', price: 50_000 }])).status).toBe(200);
    expect((await rows('GIA-TAM'))[0]!.taxCode).toBe('');
    // mặt hàng đã khai 8% vẫn 8% dù dòng giá chọn khác
    expect((await save([{ sku: 'GIA-TAM', price: 50_000, taxCode: '10' }])).status).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/products/GIA-TAM')).body.data).toMatchObject({ taxInCode: '8', taxOutCode: '8' });
  });

  it('mã thuế không có trong danh mục loại thuế → 400, không ghi', async () => {
    const r = await save([{ sku: 'GIA-KHONG', price: 1, taxCode: 'XYZ', validFrom: '2026-12-15' }]);
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toMatch(/Thuế suất XYZ không có trong danh mục loại thuế/);
    expect((await rows('GIA-KHONG')).some((x) => x.validFrom === '2026-12-15')).toBe(false);
  });

  it('nhật ký thay đổi giá ghi kèm thuế', async () => {
    const log = (await call(t, 'GET', `/api/v1/purchase/logs?event=supplier_products&sku=GIA-KHONG`)).body.data as { data: { changes?: { text: string }[] } }[];
    const texts = log.flatMap((e) => e.data.changes ?? []).map((c) => c.text).join(' | ');
    expect(texts).toMatch(/Thêm: Hộp, 100\.000đ \(chưa thuế\), thuế 5/);
    expect(texts).toMatch(/thuế 5.*→.*thuế 10/);
  });
});
