// [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng của mặt hàng: khai ở mặt hàng / Excel; phiếu nhập tự tính hạn dùng (tháng 30 ngày, năm 365 ngày) (đóng góp)
/**
 *   - cách tính: NSX 27/02/2026 + 2 tháng = + 60 ngày → 28/04/2026; ngày cộng đúng số ngày; năm = 365 ngày;
 *   - tự điền chỉ khi ô HSD trống / đang là số máy tính; đã sửa tay thì giữ;
 *   - mặt hàng: lưu / đọc / bỏ khai; CSDL ép 3 cột cùng có hoặc cùng trống; nhập Excel đọc "18 tháng" + "Ngày nhập";
 *   - phiếu nhập ghi qua máy chủ: dòng chưa có HSD tự tính theo NSX / ngày phiếu; HSD đã ghi giữ nguyên; mã không khai thời hạn để trống.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { autoExpDate, computeExpDate, shelfLifeDays } from '@bizcity/mua-hang-domain';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

interface Line { sku: string; mfgDate?: string; expDate?: string }
let t: TestCtx;
let tenantId = '';
const NCC = 'NCC-HSD';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }];
const putProduct = (sku: string, body: Record<string, unknown>, isNew = false) => call(t, 'PUT', `/api/v1/catalog/products/${sku}${isNew ? '?new=1' : ''}`, body);

beforeAll(async () => {
  t = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC hạn dùng thử', kind: 'supplier' });
  for (const sku of ['HSD-NSX', 'HSD-NHAP', 'HSD-KHONG']) {
    const p = await putProduct(sku, { name: `Hàng ${sku}`, unit: 'Hộp', taxInCode: 'V08', units: us }, true);
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  }
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-DM-020 — cách tính hạn dùng', () => {
  it('tháng = 30 ngày, năm = 365 ngày, ngày cộng đúng số ngày', () => {
    expect(shelfLifeDays({ value: 2, unit: 'month' })).toBe(60);
    expect(computeExpDate({ value: 2, unit: 'month', basis: 'mfg' }, { mfgDate: '2026-02-27' })).toBe('2026-04-28');
    expect(computeExpDate({ value: 3, unit: 'day', basis: 'mfg' }, { mfgDate: '2026-12-30' })).toBe('2027-01-02');
    expect(computeExpDate({ value: 1, unit: 'year', basis: 'receipt' }, { docDate: '2027-03-01' })).toBe('2028-02-29'); // 2028 nhuận: 365 ngày chưa tới 01/03
    // Tính từ NSX mà dòng chưa có NSX: không tự tính
    expect(computeExpDate({ value: 2, unit: 'month', basis: 'mfg' }, { docDate: '2026-11-30' })).toBeUndefined();
  });

  it('tự điền chỉ khi HSD trống / đang là số máy tính; sửa tay thì giữ; xoá NSX thì bỏ số máy đã điền', () => {
    const s = { value: 2, unit: 'month', basis: 'mfg' } as const;
    expect(autoExpDate(s, undefined, { docDate: '2026-11-30' }, { mfgDate: '2026-02-27', docDate: '2026-11-30' })).toBe('2026-04-28');
    // HSD đang là số máy tính từ NSX cũ → đổi NSX thì tính lại
    expect(autoExpDate(s, '2026-04-28', { mfgDate: '2026-02-27' }, { mfgDate: '2026-03-01' })).toBe('2026-04-30');
    // HSD sửa tay (khác số máy tính) → giữ
    expect(autoExpDate(s, '2026-05-15', { mfgDate: '2026-02-27' }, { mfgDate: '2026-03-01' })).toBeUndefined();
    // Xoá NSX → bỏ HSD máy đã điền
    expect(autoExpDate(s, '2026-04-28', { mfgDate: '2026-02-27' }, {})).toBeNull();
    // Mốc ngày nhập: đổi ngày phiếu thì chạy theo
    const r = { value: 10, unit: 'day', basis: 'receipt' } as const;
    expect(autoExpDate(r, '2026-12-10', { docDate: '2026-11-30' }, { docDate: '2026-12-01' })).toBe('2026-12-11');
  });
});

describe('NT-DM-020 — khai ở mặt hàng', () => {
  it('lưu / đọc / bỏ khai; CSDL chặn khai thiếu cột', async () => {
    expect((await putProduct('HSD-NSX', { shelfLife: { value: 2, unit: 'month', basis: 'mfg' } })).status).toBe(200);
    expect((await putProduct('HSD-NHAP', { shelfLife: { value: 10, unit: 'day', basis: 'receipt' } })).status).toBe(200);
    const g = await call(t, 'GET', '/api/v1/catalog/products/HSD-NSX');
    expect(g.body.data.shelfLife).toEqual({ value: 2, unit: 'month', basis: 'mfg' });
    // Lưới DM10 (/api/v1/products) có thời hạn — cột Thời hạn sử dụng / HSD tính từ
    const ds = await call(t, 'GET', '/api/v1/products?search=HSD-&pageSize=50');
    const luoi = Object.fromEntries((ds.body.data as { sku: string; shelfLife: unknown }[]).map((x) => [x.sku, x.shelfLife]));
    expect(luoi).toMatchObject({ 'HSD-NSX': { value: 2, unit: 'month', basis: 'mfg' }, 'HSD-NHAP': { value: 10, unit: 'day', basis: 'receipt' }, 'HSD-KHONG': null });
    const tra = await call(t, 'POST', '/api/v1/purchase/products-lookup', { skus: ['HSD-NHAP', 'HSD-KHONG'] });
    const by = Object.fromEntries((tra.body.data as { sku: string; shelfLife: unknown }[]).map((x) => [x.sku, x.shelfLife]));
    expect(by).toEqual({ 'HSD-NHAP': { value: 10, unit: 'day', basis: 'receipt' }, 'HSD-KHONG': null });
    // sai đơn vị → 400
    expect((await putProduct('HSD-KHONG', { shelfLife: { value: 2, unit: 'week', basis: 'mfg' } })).status).toBe(400);
    // CSDL: thiếu một cột → lỗi ràng buộc
    await expect(sql`UPDATE products SET shelf_life_value = 5 WHERE tenant_id = ${tenantId} AND sku = 'HSD-KHONG'`.execute(db)).rejects.toThrow(/products_shelf_life_pair_chk/);
    // bỏ khai
    await putProduct('HSD-KHONG', { shelfLife: { value: 1, unit: 'year', basis: 'mfg' } });
    expect((await putProduct('HSD-KHONG', { shelfLife: null })).status).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/products/HSD-KHONG')).body.data.shelfLife).toBeNull();
  });

  it('nhập Excel: "18 tháng" + "Ngày nhập"; chỉ ghi mốc thì đổi mốc; chữ sai báo lỗi', async () => {
    const imp = (rows: Record<string, unknown>[], dryRun = false) => call(t, 'POST', '/api/v1/catalog/products/import', { dryRun, rows });
    const a = await imp([{ row: 2, sku: 'HSD-KHONG', shelfLife: '18 tháng', shelfLifeBasis: 'Ngày nhập' }]);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.data.updated).toBe(1);
    expect((await call(t, 'GET', '/api/v1/catalog/products/HSD-KHONG')).body.data.shelfLife).toEqual({ value: 18, unit: 'month', basis: 'receipt' });
    await imp([{ row: 2, sku: 'HSD-KHONG', shelfLifeBasis: 'NSX' }]);
    expect((await call(t, 'GET', '/api/v1/catalog/products/HSD-KHONG')).body.data.shelfLife).toEqual({ value: 18, unit: 'month', basis: 'mfg' });
    const sai = await imp([{ row: 2, sku: 'HSD-KHONG', shelfLife: 'hai tháng' }, { row: 3, sku: 'HSD-NSX', shelfLifeBasis: 'hôm qua' }], true);
    expect(sai.body.data.failed).toBe(2);
    expect((sai.body.data.rows as { errors: string[] }[]).flatMap((x) => x.errors).join(' | ')).toMatch(/Thời hạn sử dụng "hai tháng" không hiểu.*HSD tính từ "hôm qua" không hiểu/);
    await imp([{ row: 2, sku: 'HSD-KHONG', shelfLife: 'Không' }]);
    expect((await call(t, 'GET', '/api/v1/catalog/products/HSD-KHONG')).body.data.shelfLife).toBeNull();
  });
});

describe('NT-DM-020 — phiếu nhập ghi qua máy chủ tự tính hạn dùng', () => {
  it('dòng chưa có HSD: tính theo NSX / ngày phiếu; HSD đã ghi giữ; mã không khai để trống', async () => {
    const line = (sku: string, extra: Record<string, unknown> = {}) => ({ lineKey: `l${sku}${JSON.stringify(extra).length}`, sku, name: sku, unit: 'Hộp', qty: 5, price: 10_000, taxCode: 'V08', lineType: 'buy', ...extra });
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, docDate: '2026-11-30', outsideOrder: { reason: 'Thử tự tính hạn dùng' },
      lines: [
        line('HSD-NSX', { lotNo: 'L1', mfgDate: '2026-02-27' }), // 2 tháng từ NSX → 28/04/2026
        line('HSD-NSX', { lotNo: 'L2' }), // tính từ NSX mà không có NSX → để trống
        line('HSD-NHAP', { lotNo: 'L3' }), // 10 ngày từ ngày nhập 30/11/2026 → 10/12/2026
        line('HSD-NHAP', { lotNo: 'L4', expDate: '2027-01-15' }), // đã ghi tay → giữ
        line('HSD-KHONG', { lotNo: 'L5', mfgDate: '2026-11-01' }), // không khai thời hạn → trống
      ],
    });
    expect(r.status, JSON.stringify(r.body).slice(0, 800)).toBe(201);
    const ds = (r.body.data.lines as Line[]).map((l) => l.expDate ?? null);
    expect(ds).toEqual(['2026-04-28', null, '2026-12-10', '2027-01-15', null]);
  });
});
