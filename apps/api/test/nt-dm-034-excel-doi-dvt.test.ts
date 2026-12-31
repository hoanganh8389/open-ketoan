// [2026-12-30 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-034: nhập Excel mặt hàng đổi ĐVT chính khi mã chưa có nhập xuất (đóng góp)
/**
 * NT-DM-034 — DM10 Nhập Excel: mã đã có ĐVT "Cái" mà tệp ghi ĐVT khác.
 *   - Chưa có nhập xuất → đổi được ĐVT chính; giá bán, giá mua NCC theo ĐVT cũ chuyển sang ĐVT mới; ĐVT quy đổi giữ nguyên tỉ lệ.
 *   - Đã có nhập xuất (tồn khởi đầu) → báo lỗi "đã có nhập xuất", không ghi.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { closeDb, db } from '../src/db/client.js';

let t: TestCtx;
let tid = '';
const URL = '/api/v1/catalog/products/import';
type Out = { created: number; updated: number; failed: number; rows: { row: number; sku: string; action: string; errors: string[]; values: Record<string, string>; before?: Record<string, string> }[] };
type Full = { unit: string; units: { unit: string; ratio: number; isDefault: boolean }[]; prices: { priceListCode: string; unit: string; price: number | null }[] };
const cai = (sku: string, extra: { unit: string; ratio: number }[] = []) => ({ sku, name: `Hàng ${sku}`, unit: 'Cái', units: [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: true }, ...extra] });
const full = async (sku: string): Promise<Full> => (await call(t, 'GET', `/api/v1/catalog/products/${sku}`)).body.data;
const nhap = async (rows: Record<string, unknown>[], dryRun = false): Promise<Out> => {
  const r = await call(t, 'POST', URL, { dryRun, rows });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  const ok = async (url: string, body: unknown) => { const r = await call(t, 'POST', url, body); expect(r.status, `${url}: ${JSON.stringify(r.body)}`).toBeLessThan(300); };
  await ok('/api/v1/branches', { code: '34000', name: 'CN thử 034' });
  await ok('/api/v1/warehouses', { code: '34-HH', branchCode: '34000', name: 'Kho thử 034', isDefault: true });
  await ok('/api/v1/catalog/import', {
    priceLists: [{ code: 'BG-034', name: 'Bảng giá 034' }],
    products: [cai('D34-BO'), cai('D34-HOP', [{ unit: 'Thùng', ratio: 24 }]), cai('D34-QD'), cai('D34-TON'), cai('D34-TRUNG', [{ unit: 'Lốc', ratio: 4 }])],
    prices: [{ sku: 'D34-BO', priceListCode: 'BG-034', unit: 'Cái', price: 45000, isDefaultUnit: true }, { sku: 'D34-HOP', priceListCode: 'BG-034', unit: 'Thùng', price: 900000 }],
  });
  await sql`INSERT INTO supplier_products (tenant_id, sku, unit, price) VALUES (${tid}::bigint, 'D34-BO', 'Cái', 30000)`.execute(db);
  await ok('/api/v1/stock/init/reconcile/import', { rows: [{ row: 2, kho: '34-HH', sku: 'D34-TON', name: 'Hàng D34-TON', qty: 5 }], zeroMissing: false, docDate: '2026-10-31' });
}, 120_000);
afterAll(async () => { await t?.app.close(); await closeDb(); });

describe('NT-DM-034 · Excel đổi ĐVT chính của mã chưa có nhập xuất', () => {
  it('T1–T5: kiểm tra trước — mã chưa nhập xuất là Cập nhật; mã có tồn báo lỗi "đã có nhập xuất"; ĐVT mới trùng ĐVT quy đổi báo lỗi', async () => {
    const o = await nhap([
      { row: 2, sku: 'D34-BO', unit: 'Bộ' },
      { row: 3, sku: 'D34-HOP', unit: 'Hộp' },
      { row: 4, sku: 'D34-QD', unit: 'Chai', quyDoi: 'Thùng=12' },
      { row: 5, sku: 'D34-TON', unit: 'Hộp' },
      { row: 6, sku: 'D34-TRUNG', unit: 'Lốc' },
    ], true);
    expect(o, JSON.stringify(o.rows)).toMatchObject({ updated: 3, failed: 2 });
    expect(o.rows[0]).toMatchObject({ action: 'update', values: { unit: 'Bộ' }, before: { unit: 'Cái' } });
    expect(o.rows[3]!.errors[0]).toContain('đã có nhập xuất');
    expect(o.rows[4]!.errors[0]).toContain('ĐVT quy đổi');
    expect((await full('D34-BO')).unit).toBe('Cái');
  });

  it('T1–T4, T6: ghi — ĐVT chính đổi, giá bán + giá mua NCC sang ĐVT mới, quy đổi giữ / thêm theo ĐVT mới; mã có tồn giữ nguyên', async () => {
    const o = await nhap([
      { row: 2, sku: 'D34-BO', unit: 'Bộ' },
      { row: 3, sku: 'D34-HOP', unit: 'Hộp' },
      { row: 4, sku: 'D34-QD', unit: 'Chai', quyDoi: 'Thùng=12' },
      { row: 5, sku: 'D34-TON', unit: 'Hộp' },
    ]);
    expect(o, JSON.stringify(o.rows)).toMatchObject({ updated: 3, failed: 1 });
    const bo = await full('D34-BO');
    expect(bo.unit).toBe('Bộ');
    expect(bo.units).toEqual([expect.objectContaining({ unit: 'Bộ', ratio: 1, isDefault: true })]);
    expect(bo.prices.filter((p) => p.priceListCode === 'BG-034')).toEqual([expect.objectContaining({ unit: 'Bộ', price: 45000 })]);
    const ncc = (await sql<{ unit: string }>`SELECT unit FROM supplier_products WHERE tenant_id = ${tid}::bigint AND sku = 'D34-BO'`.execute(db)).rows;
    expect(ncc).toEqual([{ unit: 'Bộ' }]);
    const hop = await full('D34-HOP');
    expect(hop.units.map((u) => [u.unit, u.ratio]).sort()).toEqual([['Hộp', 1], ['Thùng', 24]]);
    expect(hop.prices.filter((p) => p.priceListCode === 'BG-034')).toEqual([expect.objectContaining({ unit: 'Thùng', price: 900000 })]);
    const qd = await full('D34-QD');
    expect(qd.units.map((u) => [u.unit, u.ratio]).sort()).toEqual([['Chai', 1], ['Thùng', 12]]);
    expect((await full('D34-TON')).unit).toBe('Cái');
    // T6: ghi lại ĐVT vừa đổi (hoặc để trống) → không lỗi, không đổi gì ĐVT
    const lai = await nhap([{ row: 2, sku: 'D34-BO', unit: 'Bộ', note: 'ghi lại' }, { row: 3, sku: 'D34-HOP', note: 'trống ĐVT' }]);
    expect(lai, JSON.stringify(lai.rows)).toMatchObject({ updated: 2, failed: 0 });
    expect((await full('D34-BO')).units).toEqual([expect.objectContaining({ unit: 'Bộ', ratio: 1 })]);
  });
});
