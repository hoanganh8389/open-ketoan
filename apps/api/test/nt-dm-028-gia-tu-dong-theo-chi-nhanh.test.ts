// [2026-12-15 03:45 PM Võ Hoàng] NGHIEM-THU — NT-DM-028 giá bán tự động theo chi nhánh (chốt 15/12) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md.
 * Cây: HO28 (Công ty) → MB28 (Miền) → HN28, HP28 (Chi nhánh); HO28 → HCM28, CT28 (Chi nhánh); ONL28 cửa hàng thẳng dưới Công ty.
 * Giá mua: NCC-A 300.000 khai cho HN28; NCC-B 280.000 cho HCM28; NCC-M 310.000 cho Miền MB28; NCC-C 290.000 cấp Công ty (trống).
 *   T0  chưa có đơn vị cấp "Chi nhánh" → chọn giá theo chi nhánh bị từ chối, phạm vi giữ một giá toàn quốc.
 *   T1  mặc định một giá toàn quốc: mọi shop cùng giá (giá NCC cao nhất mọi nơi), không có bảng chi nhánh.
 *   T2  đổi sang theo chi nhánh: mỗi chi nhánh một bảng; shop lấy bảng của chi nhánh gần nhất phía trên; gốc = chi nhánh → cấp trên → Công ty;
 *       shop không thuộc chi nhánh nào lấy bảng toàn công ty.
 *   T3  mã không có giá mua NCC → giá vốn bình quân của nhóm tính giá trong chi nhánh.
 *   T4  giá NCC trong cùng chi nhánh chênh trên 15% → cảnh báo, vẫn ghi theo giá cao nhất.
 *   T5  xem trước (DM14) của bảng chi nhánh dùng giá gốc chi nhánh; danh sách bảng giá trả autoBranchCode / autoScope.
 *   T6  đổi về một giá toàn quốc: bảng chi nhánh tắt Đang dùng, máy bán lấy lại giá toàn quốc ngay.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { giaCoDinh } from '../src/modules/catalog/gia-ty-le-lai.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const LAI = 20, THUE = 8;
const gia = (goc: number) => giaCoDinh(goc, 1, LAI, THUE);

describe('NT-DM-028 — giá bán tự động theo chi nhánh (API)', () => {
  let t: TestCtx;
  let tid = '';
  const ok = async (method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status?: number) => {
    const r = await call(t, method, url, body);
    expect(r.status, `${method} ${url}: ${JSON.stringify(r.body).slice(0, 400)}`).toBe(status ?? (method === 'POST' && url === '/api/v1/co-cau/units' ? 201 : 200));
    return r.body.data;
  };
  const unit = (code: string, parentCode: string, levelLabel: string) => ok('POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel });
  /** Giá máy bán thấy ở một shop (khung nhìn branch_prices). */
  const giaShop = async (shop: string, sku = 'D28-A') => {
    const r = (await sql<{ price: string | null; price_source: string | null }>`
      SELECT price::text, price_source FROM bizcity_read.branch_prices WHERE tenant_id = ${tid} AND branch_code = ${shop} AND sku = ${sku} AND unit = 'Hộp'`.execute(db)).rows[0];
    return r?.price == null ? null : Number(r.price);
  };
  const bangCn = async () => (await sql<{ code: string; auto_branch_code: string; is_active: boolean }>`
    SELECT code, auto_branch_code, is_active FROM price_lists WHERE tenant_id = ${tid} AND is_auto AND auto_branch_code <> '' ORDER BY code`.execute(db)).rows;
  const phamVi = async () => (await sql<{ auto_scope: string }>`SELECT auto_scope FROM price_lists WHERE tenant_id = ${tid} AND is_auto AND auto_branch_code = ''`.execute(db)).rows[0]?.auto_scope;
  const taoMa = async (sku: string) => {
    const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Hộp', taxOutCode: 'R8', isMain: false, saleMarkupPct: LAI,
      units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  };
  const giaMua = (rows: Record<string, unknown>[]) => ok('POST', '/api/v1/purchase/supplier-products', { rows });
  const doiPhamVi = (scope: 'company' | 'branch', status = 200) => call<{ data: { saved: number; scope: string; lists: { code: string; branchCode: string }[]; warnings: { sku: string; reason: string }[] } }>(t, 'PUT', '/api/v1/catalog/price-lists/auto-scope', { scope })
    .then((r) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(status); return r.body; });

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R8').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R8', name: 'Thuế 8%', rate: '8', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values({ tenant_id: tid, code: 'D28-CTY', name: 'Giá công ty', is_company: true }).execute();
    for (const s of ['D28-A', 'D28-B']) await taoMa(s);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('T0: chưa có đơn vị cấp "Chi nhánh" → không chọn được giá theo chi nhánh, phạm vi giữ một giá toàn quốc', async () => {
    const r = await call(t, 'PUT', '/api/v1/catalog/price-lists/auto-scope', { scope: 'branch' });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body)).toContain('Chi nhánh');
    expect(await phamVi()).toBe('company');
    // Dựng cây cho các bước sau.
    await unit('HO28', '', 'Công ty');
    await unit('MB28', 'HO28', 'Miền');
    await unit('HN28', 'MB28', 'Chi nhánh');
    await unit('HP28', 'MB28', 'Chi nhánh');
    await unit('HCM28', 'HO28', 'Chi nhánh');
    await unit('CT28', 'HO28', 'chi nhanh'); // tên cấp gõ không dấu vẫn nhận là chi nhánh
    for (const s of ['HN-01', 'HN-02']) await unit(s, 'HN28', 'Cửa hàng');
    await unit('HP-01', 'HP28', 'Cửa hàng');
    await unit('HCM-01', 'HCM28', 'Cửa hàng');
    await unit('CT-01', 'CT28', 'Cửa hàng');
    await unit('ONL28', 'HO28', 'Cửa hàng');
    await giaMua([
      { partnerCode: 'NCC-A', sku: 'D28-A', unit: 'Hộp', price: 300000, branchCode: 'HN28' },
      { partnerCode: 'NCC-B', sku: 'D28-A', unit: 'Hộp', price: 280000, branchCode: 'HCM28' },
      { partnerCode: 'NCC-M', sku: 'D28-A', unit: 'Hộp', price: 310000, branchCode: 'MB28' },
      { partnerCode: 'NCC-C', sku: 'D28-A', unit: 'Hộp', price: 290000 },
    ]);
  }, 120_000);

  it('T1: mặc định một giá toàn quốc — mọi shop cùng giá theo giá NCC cao nhất mọi nơi; chưa có bảng chi nhánh', async () => {
    await ok('POST', '/api/v1/catalog/price-lists/auto-refresh', {});
    for (const s of ['HN-01', 'HCM-01', 'CT-01', 'ONL28']) expect(await giaShop(s), s).toBe(gia(310000));
    expect(await bangCn()).toEqual([]);
  });

  it('T2: theo chi nhánh — mỗi chi nhánh một bảng; gốc = chi nhánh → cấp trên → Công ty; shop ngoài chi nhánh lấy bảng toàn công ty', async () => {
    const r = await doiPhamVi('branch');
    expect(r.data.scope).toBe('branch');
    expect(r.data.lists.map((l) => l.branchCode).sort()).toEqual(['CT28', 'HCM28', 'HN28', 'HP28']);
    expect((await bangCn()).map((b) => [b.code, b.is_active])).toEqual([['TU-DONG-CT28', true], ['TU-DONG-HCM28', true], ['TU-DONG-HN28', true], ['TU-DONG-HP28', true]]);
    expect(await phamVi()).toBe('branch');
    expect(await giaShop('HN-01')).toBe(gia(300000));   // giá của chính chi nhánh thắng giá Miền 310.000
    expect(await giaShop('HN-02')).toBe(gia(300000));   // shop cùng chi nhánh chung giá
    expect(await giaShop('HP-01')).toBe(gia(310000));   // chi nhánh chưa khai → cấp trên (Miền)
    expect(await giaShop('HCM-01')).toBe(gia(280000));
    expect(await giaShop('CT-01')).toBe(gia(290000));   // chưa khai ở chi nhánh / cấp trên → giá Công ty
    expect(await giaShop('ONL28')).toBe(gia(310000));   // không thuộc chi nhánh nào → bảng toàn công ty
    expect(gia(300000)).toBe(389000);
    expect(gia(280000)).toBe(363000);
  });

  it('T3: mã chưa có giá mua NCC → giá vốn bình quân của nhóm tính giá trong chi nhánh', async () => {
    const u1 = (await sql<{ id: string }>`INSERT INTO accounting_units (tenant_id, code, name) VALUES (${tid}, 'DVHT-HN28', 'Giá vốn HN') RETURNING id::text`.execute(db)).rows[0]!.id;
    const u2 = (await sql<{ id: string }>`INSERT INTO accounting_units (tenant_id, code, name) VALUES (${tid}, 'DVHT-HCM28', 'Giá vốn HCM') RETURNING id::text`.execute(db)).rows[0]!.id;
    await sql`UPDATE branches SET accounting_unit_id = ${u1}::bigint WHERE tenant_id = ${tid} AND code IN ('HN28', 'HN-01', 'HN-02')`.execute(db);
    await sql`UPDATE branches SET accounting_unit_id = ${u2}::bigint WHERE tenant_id = ${tid} AND code IN ('HCM28', 'HCM-01')`.execute(db);
    for (const [g, c] of [[u1, 100000], [u2, 80000]] as const) {
      await sql`INSERT INTO inventory_costs (tenant_id, cost_group, sku, year, month, opening_qty, opening_value, in_qty, in_value, unit_cost, out_qty, closing_qty, closing_value)
        VALUES (${tid}, ${g}::bigint, 'D28-B', 2026, 11, 0, 0, 10, ${c * 10}, ${c}, 0, 10, ${c * 10})`.execute(db);
    }
    const r = await ok('POST', '/api/v1/catalog/price-lists/auto-refresh', {}) as { scope: string };
    expect(r.scope).toBe('branch');
    expect(await giaShop('HN-01', 'D28-B')).toBe(gia(100000));
    expect(await giaShop('HCM-01', 'D28-B')).toBe(gia(80000));
    expect(await giaShop('ONL28', 'D28-B')).toBe(gia(90000)); // toàn công ty: (1.000.000 + 800.000) / 20
  });

  it('T4: giá NCC trong cùng chi nhánh chênh trên 15% → cảnh báo (vẫn ghi theo giá cao nhất)', async () => {
    await giaMua([{ partnerCode: 'NCC-E', sku: 'D28-A', unit: 'Hộp', price: 250000, branchCode: 'HN28' }]);
    expect(await giaShop('HN-01')).toBe(gia(300000));
    const r = await ok('POST', '/api/v1/catalog/price-lists/auto-refresh', {}) as { warnings: { sku: string; name?: string; reason: string; code: string; list?: string; branchCode?: string; spread?: unknown }[]; national: { code: string }; lists: { branchCode: string; name: string }[] };
    const w = r.warnings.filter((x) => x.sku === 'D28-A' && x.list === 'TU-DONG-HN28');
    expect(w.length, JSON.stringify(r.warnings)).toBe(1);
    // Mã lý do ổn định + số chênh để màn gom nhóm (không so bằng chữ) — góp ý 16/12
    expect(w[0]).toMatchObject({ code: 'chenh-ncc', branchCode: 'HN28', name: 'Hàng D28-A', spread: { pct: 20, min: 250000, max: 300000, level: 'chi nhánh' } });
    expect(w[0]!.reason).toContain('Chi nhánh HN28'); // NT-DM-030: nhãn theo tên cấp DM16
    expect(w[0]!.reason).toContain('chênh 20%');
    expect(r.national.code).toBe('TU-DONG');
    expect(r.lists.find((l) => l.branchCode === 'HN28')?.name).toBe('Đơn vị HN28');
    // Mọi cảnh báo đều có mã lý do
    expect(r.warnings.every((x) => ['thieu-goc', 'goc-0', 'thieu-lai', 'lai-am', 'he-so', 'chenh-ncc'].includes(x.code))).toBe(true);
    // 15% đúng ngưỡng thì không báo: HCM thêm 280.000 / 1,15 ≈ 243.479 → chênh 15,0%
    await giaMua([{ partnerCode: 'NCC-F', sku: 'D28-A', unit: 'Hộp', price: 243479, branchCode: 'HCM28' }]);
    const r2 = await ok('POST', '/api/v1/catalog/price-lists/auto-refresh', {}) as { warnings: { sku: string; list?: string }[] };
    expect(r2.warnings.some((x) => x.sku === 'D28-A' && x.list === 'TU-DONG-HCM28')).toBe(false);
  });

  it('T5: xem trước của bảng chi nhánh dùng giá gốc chi nhánh; danh sách bảng giá trả autoBranchCode / autoScope', async () => {
    const pv = await ok('GET', '/api/v1/catalog/price-lists/TU-DONG-HCM28/markup-preview') as { rows: { sku: string; unit: string; cost: number | null; suggested: number | null; costSource: { kind: string; branchCode?: string } | null }[] };
    expect(pv.rows.find((x) => x.sku === 'D28-A')).toMatchObject({ cost: 280000, suggested: gia(280000), costSource: { kind: 'ncc', branchCode: 'HCM28' } });
    expect(pv.rows.find((x) => x.sku === 'D28-B')).toMatchObject({ cost: 80000, costSource: { kind: 'von', branchCode: 'HCM28' } });
    const ds = await ok('GET', '/api/v1/catalog/price-lists') as { code: string; isAuto: boolean; autoBranchCode?: string; autoScope?: string }[];
    expect(ds.find((l) => l.isAuto && l.autoBranchCode === '')?.autoScope).toBe('branch');
    expect(ds.find((l) => l.code === 'TU-DONG-HN28')?.autoBranchCode).toBe('HN28');
    expect(ds.find((l) => l.code === 'D28-CTY')).not.toHaveProperty('autoScope');
  });

  // [2026-12-16 10:30 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): DM10 đọc giá làm gốc một mã theo từng chi nhánh — cùng luồng ghi bảng chi nhánh (đóng góp)
  it('T5b: giá làm gốc một mã theo chi nhánh (DM10) — NCC chi nhánh → cấp trên → Công ty → giá vốn chi nhánh', async () => {
    type Goc = { scope: string; rows: { branchCode: string; name: string; cost: number | null; source: { kind: string; branchCode?: string; partnerCode?: string } | null }[] };
    const a = await ok('GET', '/api/v1/catalog/sale-markups/cost-branches?sku=D28-A') as Goc;
    expect(a.scope).toBe('branch');
    const theo = (g: Goc, bc: string) => g.rows.find((r) => r.branchCode === bc);
    expect(theo(a, 'HN28')).toMatchObject({ name: 'Đơn vị HN28', cost: 300000, source: { kind: 'ncc', branchCode: 'HN28', partnerCode: 'NCC-A' } });
    expect(theo(a, 'HP28')).toMatchObject({ cost: 310000, source: { kind: 'ncc', branchCode: 'MB28' } });
    expect(theo(a, 'HCM28')).toMatchObject({ cost: 280000, source: { kind: 'ncc', branchCode: 'HCM28' } });
    expect(theo(a, 'CT28')).toMatchObject({ cost: 290000, source: { kind: 'ncc', branchCode: '' } });
    const b = await ok('GET', '/api/v1/catalog/sale-markups/cost-branches?sku=D28-B') as Goc;
    expect(theo(b, 'HN28')).toMatchObject({ cost: 100000, source: { kind: 'von', branchCode: 'HN28' } });
    expect(theo(b, 'HCM28')).toMatchObject({ cost: 80000, source: { kind: 'von', branchCode: 'HCM28' } });
  });

  it('T6: đổi về một giá toàn quốc — bảng chi nhánh tắt Đang dùng, máy bán lấy lại giá toàn quốc ngay', async () => {
    const r = await doiPhamVi('company');
    expect(r.data.scope).toBe('company');
    expect(r.data.lists).toEqual([]);
    expect(await ok('GET', '/api/v1/catalog/sale-markups/cost-branches?sku=D28-A')).toEqual({ scope: 'company', rows: [] });
    expect((await bangCn()).every((b) => !b.is_active)).toBe(true);
    for (const s of ['HN-01', 'HCM-01', 'CT-01', 'ONL28']) expect(await giaShop(s), s).toBe(gia(310000));
    // Bật lại: dùng lại các bảng cũ (không tạo trùng).
    await doiPhamVi('branch');
    expect((await bangCn()).map((b) => [b.code, b.is_active])).toEqual([['TU-DONG-CT28', true], ['TU-DONG-HCM28', true], ['TU-DONG-HN28', true], ['TU-DONG-HP28', true]]);
    expect(await giaShop('HCM-01')).toBe(gia(280000));
  });
});
