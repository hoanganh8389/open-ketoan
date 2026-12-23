// [2026-12-24 10:40 AM Võ Hoàng] NGHIEM-THU — NT-DM-031 lịch sử giá DM14 (chốt 24/12) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-031-sua-gia-luon-hien-lich-su-gia.md.
 *   T1  hai lần Ghi giá (sửa tay rồi Excel) → mỗi ô đổi một dòng: giá cũ → giá mới, nguồn, người sửa, tên hàng; mới trước.
 *   T2  ô ghi lại đúng giá cũ không thành dòng; bỏ giá → giá mới trống.
 *   T3  lọc theo mã; lịch sử của bảng giá khác không lẫn vào.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

interface Dong { at: string; by: string; sku: string; name: string; unit: string; before: number | null; after: number | null; source: string }

describe('NT-DM-031 — lịch sử giá bảng giá (API)', () => {
  let t: TestCtx;
  let tid = '';
  const ghi = async (code: string, rows: { sku: string; unit: string; price: number | null }[], source: 'sua-gia' | 'excel') => {
    const r = await call(t, 'PUT', `/api/v1/catalog/price-lists/${code}/prices`, { rows, source });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  };
  const lichSu = async (code: string, qs = '') => {
    const r = await call<{ data: Dong[] }>(t, 'GET', `/api/v1/catalog/price-lists/${code}/history${qs}`);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    return r.body.data;
  };

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    await db.insertInto('price_lists').values([{ tenant_id: tid, code: 'D31-A', name: 'Bảng A' }, { tenant_id: tid, code: 'D31-B', name: 'Bảng B' }]).execute();
    for (const sku of ['D31-X', 'D31-Y']) {
      const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Hộp', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    }
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('T1: hai lần ghi → mỗi ô đổi một dòng, giá cũ → giá mới, nguồn, tên hàng; mới trước', async () => {
    await ghi('D31-A', [{ sku: 'D31-X', unit: 'Hộp', price: 100000 }, { sku: 'D31-Y', unit: 'Hộp', price: 50000 }], 'sua-gia');
    await ghi('D31-A', [{ sku: 'D31-X', unit: 'Hộp', price: 120000 }], 'excel');
    const ds = await lichSu('D31-A');
    expect(ds.map((d) => [d.sku, d.before, d.after, d.source])).toEqual([
      ['D31-X', 100000, 120000, 'excel'],
      ['D31-X', null, 100000, 'sua-gia'],
      ['D31-Y', null, 50000, 'sua-gia'],
    ]);
    expect(ds[0]).toMatchObject({ name: 'Hàng D31-X', unit: 'Hộp' });
    expect(ds[0]!.by).toBeTruthy();
  });

  it('T2: ô ghi lại đúng giá cũ không thành dòng; bỏ giá → giá mới trống', async () => {
    await ghi('D31-A', [{ sku: 'D31-X', unit: 'Hộp', price: 120000 }, { sku: 'D31-Y', unit: 'Hộp', price: null }], 'sua-gia');
    const ds = await lichSu('D31-A');
    expect(ds.length).toBe(4);
    expect(ds[0]).toMatchObject({ sku: 'D31-Y', before: 50000, after: null, source: 'sua-gia' });
  });

  it('T3: lọc theo mã; bảng giá khác không lẫn', async () => {
    await ghi('D31-B', [{ sku: 'D31-X', unit: 'Hộp', price: 99000 }], 'sua-gia');
    expect((await lichSu('D31-A', '?sku=D31-X')).every((d) => d.sku === 'D31-X')).toBe(true);
    expect((await lichSu('D31-A', '?sku=D31-X')).length).toBe(2);
    expect((await lichSu('D31-B')).map((d) => d.after)).toEqual([99000]);
    const homNay = new Date().toISOString().slice(0, 10);
    expect((await lichSu('D31-A', `?from=${homNay}&to=${homNay}`)).length).toBe(4);
    expect(await lichSu('D31-A', '?to=2000-01-01')).toEqual([]);
  });
});
