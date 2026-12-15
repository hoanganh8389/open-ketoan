// [2026-12-14 07:40 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 giá bán cố định + luồng khai giá DM14 (đặc tả kế toán 14/12) (đóng góp)
/**
 * UAT theo hai bản đặc tả "Tự động tính giá bán cố định" và "Khai báo giá bán tại một đầu mối (DM14)":
 *   TN1  450.000 / Lon, lãi 10% → Lon 495.000; Thùng ×6 → 2.970.000; đổi lãi 20% → 540.000 / Lon (UAT 01–03)
 *   TN2  lãi 0% → bằng giá vốn 450.000 (UAT 05); bảng giá công ty không bị đụng (UAT 09); lịch sử giá cũ / mới (UAT 10)
 *   TN3  thiếu giá vốn → cảnh báo, giữ giá cũ; chạy lại không tạo trùng (UAT 06–07)
 *   TN4  DM14 ghi giá: một ô sai (ĐVT chưa khai) → 0 ô ghi; trùng ô → chặn; giá lúc xem lệch → 409, 0 ô ghi (M02 / luồng Excel 02, 04)
 *   TN5  gửi lặp cùng khoá → chỉ ghi một lần (05); sửa Lon 900.000 → 920.000, Thùng giữ nguyên (01)
 *   TN6  lưu mặt hàng kèm giá → chặn (DM10 chỉ xem giá, khai ở DM14)
 *   TN7  [chốt Q1 14/12] mặt hàng thuế bán ra 10%: 450.000 lãi 10% → 450.000 × 1,1 × 1,1 = 544.500 / Lon; Thùng 3.267.000 (bảng giá là giá gồm thuế)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('NT-DM-025 giá bán cố định + khai giá DM14', () => {
  let t: TestCtx;
  let tid = '';
  const gia = async (list: string, sku: string, unit: string) => {
    const r = await db.selectFrom('product_prices').select('price').where('tenant_id', '=', tid).where('price_list_code', '=', list).where('sku', '=', sku).where('unit', '=', unit).executeTakeFirst();
    return r?.price == null ? null : Number(r.price);
  };
  const ghi = (rows: unknown[], headers: Record<string, string> = {}) => call(t, 'PUT', '/api/v1/catalog/price-lists/D25-CTY/prices', { rows, source: 'excel' }, headers);
  const tuDong = (skus?: string[]) => call<{ data: { saved: number; warnings: { sku: string; unit: string; reason: string; keptPrice: number | null }[] } }>(t, 'POST', '/api/v1/catalog/price-lists/auto-refresh', skus ? { skus } : {});
  /** Nhật ký trong action ghi vào bằng chứng của lệnh (audit_logs.after_data … notes.audit[]) — lấy theo tên nhật ký. */
  const nhatKy = async (ten: string) => (await sql<{ t: string }>`SELECT after_data::text AS t FROM audit_logs WHERE tenant_id = ${tid} AND after_data::text LIKE ${`%${ten}%`} ORDER BY id DESC`.execute(db)).rows.map((x) => x.t);
  const von = (sku: string, month: number, unitCost: number) => ({ tenant_id: tid, sku, year: 2026, month, opening_qty: '0', opening_value: '0', in_qty: '10', in_value: String(unitCost * 10),
    unit_cost: String(unitCost), out_qty: '0', closing_qty: '10', closing_value: String(unitCost * 10) });

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    for (const sku of ['D25-SUA', 'D25-KHONG', 'D25-THIEU']) {
      const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Sữa ${sku}`, unit: 'Lon', saleMarkupPct: sku === 'D25-KHONG' ? 0 : 10,
        units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 6 }] });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    }
    await db.insertInto('inventory_costs').values([von('D25-SUA', 11, 450_000), von('D25-KHONG', 11, 450_000)]).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values({ tenant_id: tid, code: 'D25-CTY', name: 'Bảng giá 18.11.26', is_company: true }).execute();
    expect((await ghi([{ sku: 'D25-SUA', unit: 'Lon', price: 900_000 }, { sku: 'D25-SUA', unit: 'Thùng', price: 5_200_000 }])).status).toBe(200);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('TN1: 450.000 lãi 10% → Lon 495.000, Thùng ×6 2.970.000; đổi lãi 20% (lưu mặt hàng) → 540.000', async () => {
    expect((await tuDong()).status).toBe(200);
    expect(await gia('TU-DONG', 'D25-SUA', 'Lon')).toBe(495_000);
    expect(await gia('TU-DONG', 'D25-SUA', 'Thùng')).toBe(2_970_000);
    expect((await call(t, 'PUT', '/api/v1/catalog/products/D25-SUA', { saleMarkupPct: 20 })).status).toBe(200);
    expect(await gia('TU-DONG', 'D25-SUA', 'Lon')).toBe(540_000);
    expect(await gia('TU-DONG', 'D25-SUA', 'Thùng')).toBe(3_240_000);
  });

  it('TN2: lãi 0% → 450.000; bảng giá công ty giữ nguyên; nhật ký có giá cũ / mới', async () => {
    expect(await gia('TU-DONG', 'D25-KHONG', 'Lon')).toBe(450_000);
    expect(await gia('D25-CTY', 'D25-SUA', 'Lon')).toBe(900_000);
    const nk = (await nhatKy('catalog.price_list.auto')).find((x) => x.includes('"new": 540000'));
    expect(nk).toBeDefined();
    expect(nk).toContain('"old": 495000');
  });

  it('TN3: thiếu giá vốn → cảnh báo, không ghi; giữ giá cũ khi giá vốn bị gỡ; chạy lại không tạo trùng', async () => {
    const r = await tuDong(['D25-THIEU']);
    expect(r.body.data.warnings.map((w) => `${w.sku}/${w.unit}`).sort()).toEqual(['D25-THIEU/Lon', 'D25-THIEU/Thùng']);
    expect(await gia('TU-DONG', 'D25-THIEU', 'Lon')).toBeNull();
    await db.deleteFrom('inventory_costs').where('tenant_id', '=', tid).where('sku', '=', 'D25-SUA').execute();
    const k = await tuDong(['D25-SUA']);
    expect(k.body.data.warnings[0]).toMatchObject({ sku: 'D25-SUA', keptPrice: expect.any(Number) });
    expect(await gia('TU-DONG', 'D25-SUA', 'Lon')).toBe(540_000);
    await db.insertInto('inventory_costs').values(von('D25-SUA', 11, 450_000)).execute();
    expect((await tuDong()).body.data.saved).toBe(0);
    const n = await db.selectFrom('product_prices').select((eb) => eb.fn.countAll<string>().as('n')).where('tenant_id', '=', tid).where('price_list_code', '=', 'TU-DONG').where('sku', '=', 'D25-SUA').executeTakeFirstOrThrow();
    expect(Number(n.n)).toBe(2);
  });

  it('TN4: ghi giá DM14 nguyên tử — ĐVT chưa khai / trùng ô / giá lúc xem lệch → 0 ô ghi', async () => {
    const sai = await ghi([{ sku: 'D25-SUA', unit: 'Lon', price: 920_000 }, { sku: 'D25-MOI', unit: 'Lon', price: 150_000 }]);
    expect(sai.status).toBe(400);
    expect(await gia('D25-CTY', 'D25-SUA', 'Lon')).toBe(900_000);
    expect((await ghi([{ sku: 'D25-SUA', unit: 'Lon', price: 920_000 }, { sku: 'D25-SUA', unit: 'Lon', price: 930_000 }])).status).toBe(400);
    const lech = await ghi([{ sku: 'D25-SUA', unit: 'Lon', price: 920_000, expected: 880_000 }, { sku: 'D25-SUA', unit: 'Thùng', price: 5_300_000, expected: 5_200_000 }]);
    expect(lech.status).toBe(409);
    expect(JSON.stringify(lech.body)).toContain('kiểm tra lại');
    expect(await gia('D25-CTY', 'D25-SUA', 'Thùng')).toBe(5_200_000);
  });

  it('TN5: Lon 900.000 → 920.000, Thùng giữ; gửi lặp cùng khoá chỉ ghi một lần', async () => {
    const h = { 'idempotency-key': 'nt-dm-025-tn5-khoa-01' };
    const rows = [{ sku: 'D25-SUA', unit: 'Lon', price: 920_000, expected: 900_000 }];
    expect((await ghi(rows, h)).status).toBe(200);
    expect((await ghi(rows, h)).status).toBe(200);
    expect(await gia('D25-CTY', 'D25-SUA', 'Lon')).toBe(920_000);
    expect(await gia('D25-CTY', 'D25-SUA', 'Thùng')).toBe(5_200_000);
    const nk = (await nhatKy('catalog.price_list.prices')).filter((x) => x.includes('"price": 920000'));
    expect(nk).toHaveLength(1);
    expect(nk[0]).toContain('"source": "excel"');
  });

  it('TN6: lưu mặt hàng kèm giá → chặn, giá giữ nguyên', async () => {
    const r = await call(t, 'PUT', '/api/v1/catalog/products/D25-SUA', { prices: [{ priceListCode: 'D25-CTY', unit: 'Lon', price: 1 }] });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('DM14');
    expect(await gia('D25-CTY', 'D25-SUA', 'Lon')).toBe(920_000);
  });
  // [2026-12-14 10:35 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 chốt Q1: giá bán cố định × (1 + thuế bán ra) — lãi thực trên giá chưa thuế đúng % khai (đóng góp)
  it('TN7: thuế bán ra 10% → Lon 544.500, Thùng 3.267.000', async () => {
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R10').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R10', name: 'Thuế 10%', rate: '10', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.insertInto('inventory_costs').values(von('D25-THUE', 11, 450_000)).execute();
    const r = await call(t, 'PUT', '/api/v1/catalog/products/D25-THUE?new=1', { name: 'Sữa D25-THUE', unit: 'Lon', taxOutCode: 'R10', saleMarkupPct: 10,
      units: [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 6 }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(await gia('TU-DONG', 'D25-THUE', 'Lon')).toBe(544_500);
    expect(await gia('TU-DONG', 'D25-THUE', 'Thùng')).toBe(3_267_000);
  });
});
