// [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — kiểm thử bảng giá tự động theo tỷ lệ lãi (0240, yêu cầu tester 12/12) (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Khai tỷ lệ lãi trên mặt hàng → bảng giá tự động có giá = vốn × (1 + %), × (1 + thuế bán ra), làm tròn gần nhất 500 đ (NT-DM-025, 14/12); % mặt hàng thắng % nhóm;
 *   mặt hàng không khai % → lấy nhóm / nhãn / ngành; bỏ % → giữ giá cũ + cảnh báo (NT-DM-025); hàng chính không vào bảng tự động;
 *   luật lấy giá bán (branch_prices): hàng thường chi nhánh → tự động → công ty; hàng chính chỉ công ty;
 *   gõ tay vào bảng tự động → chặn; không xoá được bảng tự động; nút Cập nhật ghi lại toàn bộ sau khi giá vốn đổi.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('Bảng giá tự động theo tỷ lệ lãi (API)', () => {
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
  const luu = (sku: string, body: Record<string, unknown>) => call(t, 'PUT', `/api/v1/catalog/products/${sku}`, body);

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    cn = (await db.selectFrom('branches').select('code').where('tenant_id', '=', tid).orderBy('code').executeTakeFirstOrThrow()).code;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R10').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R10', name: 'Thuế 10%', rate: '10', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.insertInto('item_classes').values([{ tenant_id: tid, kind: 'industry', code: 'TD-SUA', name: 'Sữa', parent_code: null, nature: null, purchase_purpose_code: null, sale_markup_pct: '20' }]).execute();
    for (const sku of ['TD-P1', 'TD-P2', 'TD-P3', 'TD-CHINH']) {
      const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Cái', taxOutCode: 'R10', units: [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: true }] });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      await db.updateTable('products').set({ industry_code: 'TD-SUA', is_main: sku === 'TD-CHINH' }).where('tenant_id', '=', tid).where('sku', '=', sku).execute();
    }
    const von = (sku: string, value: number) => ({ tenant_id: tid, sku, year: 2026, month: 11, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: String(value),
      unit_cost: String(value / 10), out_qty: '0', closing_qty: '10', closing_value: String(value) });
    await db.insertInto('inventory_costs').values([von('TD-P1', 100_000), von('TD-P2', 100_000), von('TD-CHINH', 100_000)]).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values([{ tenant_id: tid, code: 'TD-CTY', name: 'Giá công ty', is_company: true }, { tenant_id: tid, code: 'TD-CN', name: 'Giá chi nhánh', is_company: false }]).execute();
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/TD-CTY/prices', { rows: ['TD-P1', 'TD-P2', 'TD-P3', 'TD-CHINH'].map((sku) => ({ sku, unit: 'Cái', price: 30000 })) })).status).toBe(200);
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/TD-CN/branches', { branchCodes: [cn] })).status).toBeLessThan(300);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  // [2026-12-14 12:10 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: hàng chính cũng vào bảng tự động; máy bán vẫn lấy giá công ty trước (0245) (đóng góp)
  it('TN1: Cập nhật toàn bộ → P1, P2, hàng chính lấy % ngành 20: 10.000 × 1,2 × 1,1 (thuế 10%) = 13.200 → 13.000 (NT-DM-025); P3 chưa có giá vốn → không vào', async () => {
    const r = await call<{ data: { saved: number } }>(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', {});
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(await giaTuDong('TD-P1')).toBe(13000);
    expect(await giaTuDong('TD-P2')).toBe(13000);
    expect(await giaTuDong('TD-P3')).toBeNull();
    expect(await giaTuDong('TD-CHINH')).toBe(13000);
    const ds = (await call<{ data: { code: string; isAuto: boolean }[] }>(t, 'GET', '/api/v1/catalog/price-lists')).body.data;
    expect(ds.filter((x) => x.isAuto)).toHaveLength(1);
  });

  it('TN2: khai 50% trên mặt hàng P1 → thắng % ngành: 10.000 × 1,5 × 1,1 = 16.500; form đọc lại thấy 50', async () => {
    const r = await luu('TD-P1', { saleMarkupPct: 50 });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(await giaTuDong('TD-P1')).toBe(16500);
    expect((await call<{ data: { saleMarkupPct: number | null } }>(t, 'GET', '/api/v1/catalog/products/TD-P1')).body.data.saleMarkupPct).toBe(50);
  });

  it('TN3: luật lấy giá bán — hàng thường chưa có giá chi nhánh → giá tự động; hàng chính → giá công ty; mã không có giá tự động → giá công ty', async () => {
    expect(await giaBan('TD-P1')).toEqual({ price: '16500.00', price_source: 'auto' });
    expect(await giaBan('TD-CHINH')).toEqual({ price: '30000.00', price_source: 'company' });
    expect(await giaBan('TD-P3')).toEqual({ price: '30000.00', price_source: 'company' });
  });

  it('TN4: chi nhánh khai giá tay → thắng giá tự động', async () => {
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/TD-CN/prices', { rows: [{ sku: 'TD-P2', unit: 'Cái', price: 25000 }] })).status).toBe(200);
    expect(await giaBan('TD-P2')).toEqual({ price: '25000.00', price_source: 'branch' });
  });

  it('TN5: gõ tay vào bảng tự động / xoá bảng tự động → chặn', async () => {
    const code = (await db.selectFrom('price_lists').select('code').where('tenant_id', '=', tid).where('is_auto', '=', true).executeTakeFirstOrThrow()).code;
    const g = await call(t, 'PUT', `/api/v1/catalog/price-lists/${code}/prices`, { rows: [{ sku: 'TD-P1', unit: 'Cái', price: 1000 }] });
    expect(g.status).toBe(409);
    expect(JSON.stringify(g.body)).toContain('tự động');
    expect((await call(t, 'DELETE', `/api/v1/catalog/price-lists/${code}`)).status).toBe(409);
    expect(await giaTuDong('TD-P1')).toBe(16500);
  });

  // [2026-12-14 06:40 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: thiếu tỷ lệ lãi → cảnh báo, GIỮ giá hợp lệ cũ (đặc tả 14/12; trước đây xoá dòng) (đóng góp)
  it('TN6: bỏ % ngành, P1 vẫn 50% → P2 thiếu % lãi: giữ giá cũ 13.000 + cảnh báo; P1 giữ', async () => {
    expect((await call(t, 'PUT', '/api/v1/catalog/sale-markups', { rows: [{ kind: 'industry', code: 'TD-SUA', pct: null }] })).status).toBe(200);
    expect(await giaTuDong('TD-P2')).toBe(13000);
    const r = await call<{ data: { warnings: { sku: string; reason: string; keptPrice: number | null }[] } }>(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', { skus: ['TD-P2'] });
    expect(r.body.data.warnings).toEqual([expect.objectContaining({ sku: 'TD-P2', unit: 'Cái', reason: expect.stringContaining('tỷ lệ lãi'), keptPrice: 13000 })]); // cảnh báo có thêm name / code từ 16/12
    expect(await giaTuDong('TD-P1')).toBe(16500);
  });

  it('TN7: giá vốn kỳ mới tăng → Cập nhật ghi giá mới: 20.000 × 1,5 × 1,1 = 33.000', async () => {
    await db.insertInto('inventory_costs').values({ tenant_id: tid, sku: 'TD-P1', year: 2026, month: 12, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: '200000',
      unit_cost: '20000', out_qty: '0', closing_qty: '10', closing_value: '200000' }).execute();
    expect((await call(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', {})).status).toBe(200);
    expect(await giaTuDong('TD-P1')).toBe(33000);
  });
});
