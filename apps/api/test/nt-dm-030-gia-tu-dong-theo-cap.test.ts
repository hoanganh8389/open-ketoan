// [2026-12-23 04:45 PM Võ Hoàng] NGHIEM-THU — NT-DM-030 giá bán tự động theo đơn vị nhiều cấp lồng nhau + ghi chú bảng tự động (chốt 23/12) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-030-gia-ban-tu-dong-theo-cap.md.
 * Cây: HO30 (Công ty) → MB30 (Miền) → LC30 (Tỉnh) → LC-01; MB30 → HN-30 (shop thẳng dưới Miền);
 *      HO30 → MN30 (Miền) → HCM-30; HO30 → ONL30 (shop thẳng dưới Công ty).
 * Giá mua D30-A: 100.000 khai cho MB30; 110.000 cho LC30; 90.000 cấp Công ty (trống).
 *   T1  tích Miền + Tỉnh: mỗi Miền, mỗi Tỉnh một bảng; shop lấy bảng đơn vị GẦN NHẤT (Tỉnh thắng Miền); không thuộc đơn vị nào → toàn quốc.
 *   T2  tích cấp chưa có đơn vị nào → từ chối, cài đặt giữ nguyên.
 *   T3  bỏ tích Tỉnh: bảng Tỉnh tắt Đang dùng, shop của Tỉnh về bảng Miền ngay (bảng Miền gộp cả giá nhập của Tỉnh).
 *   T4  danh sách bảng giá trả autoLevels; ghi chú bảng đơn vị ghi tên cấp + mã.
 *   T5  ghi chú tự động cũ (UAT: "làm tròn lên 1.000 đ") được thay bằng câu đúng công thức khi ghi lại giá; ghi chú người dùng tự gõ giữ nguyên.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { GHI_CHU_TOAN_QUOC, giaCoDinh } from '../src/modules/catalog/gia-ty-le-lai.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const LAI = 20, THUE = 8;
const gia = (goc: number) => giaCoDinh(goc, 1, LAI, THUE);

describe('NT-DM-030 — giá bán tự động theo đơn vị nhiều cấp (API)', () => {
  let t: TestCtx;
  let tid = '';
  const ok = async (method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status?: number) => {
    const r = await call(t, method, url, body);
    expect(r.status, `${method} ${url}: ${JSON.stringify(r.body).slice(0, 400)}`).toBe(status ?? (method === 'POST' && url === '/api/v1/co-cau/units' ? 201 : 200));
    return r.body.data;
  };
  const unit = (code: string, parentCode: string, levelLabel: string) => ok('POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel });
  const giaShop = async (shop: string, sku = 'D30-A') => {
    const r = (await sql<{ price: string | null }>`
      SELECT price::text FROM bizcity_read.branch_prices WHERE tenant_id = ${tid} AND branch_code = ${shop} AND sku = ${sku} AND unit = 'Hộp'`.execute(db)).rows[0];
    return r?.price == null ? null : Number(r.price);
  };
  const bangDv = async () => (await sql<{ code: string; is_active: boolean; note: string | null }>`
    SELECT code, is_active, note FROM price_lists WHERE tenant_id = ${tid} AND is_auto AND auto_branch_code <> '' ORDER BY code`.execute(db)).rows;
  const caiDat = async () => (await sql<{ auto_scope: string; auto_levels: string[]; note: string | null }>`
    SELECT auto_scope, auto_levels, note FROM price_lists WHERE tenant_id = ${tid} AND is_auto AND auto_branch_code = ''`.execute(db)).rows[0];
  const doi = (body: { scope: 'company' | 'branch'; levels?: string[] }) =>
    call<{ data: { scope: string; levels: string[]; lists: { code: string; branchCode: string; level: string }[] } }>(t, 'PUT', '/api/v1/catalog/price-lists/auto-scope', body);

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R8').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R8', name: 'Thuế 8%', rate: '8', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values({ tenant_id: tid, code: 'D30-CTY', name: 'Giá công ty', is_company: true }).execute();
    const r = await call(t, 'PUT', '/api/v1/catalog/products/D30-A?new=1', { name: 'Hàng D30-A', unit: 'Hộp', taxOutCode: 'R8', isMain: false, saleMarkupPct: LAI,
      units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    await unit('HO30', '', 'Công ty');
    await unit('MB30', 'HO30', 'Miền');
    await unit('LC30', 'MB30', 'Tỉnh');
    await unit('LC-01', 'LC30', 'Cửa hàng');
    await unit('HN-30', 'MB30', 'Cửa hàng');
    await unit('MN30', 'HO30', 'mien'); // gõ không dấu vẫn cùng cấp Miền
    await unit('HCM-30', 'MN30', 'Cửa hàng');
    await unit('ONL30', 'HO30', 'Cửa hàng');
    await ok('POST', '/api/v1/purchase/supplier-products', { rows: [
      { partnerCode: 'NCC-M', sku: 'D30-A', unit: 'Hộp', price: 100000, branchCode: 'MB30' },
      { partnerCode: 'NCC-T', sku: 'D30-A', unit: 'Hộp', price: 110000, branchCode: 'LC30' },
      { partnerCode: 'NCC-C', sku: 'D30-A', unit: 'Hộp', price: 90000 },
    ] });
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('T1: tích Miền + Tỉnh — mỗi đơn vị một bảng; shop lấy bảng gần nhất (Tỉnh thắng Miền); ngoài đơn vị → toàn quốc', async () => {
    const r = await doi({ scope: 'branch', levels: ['Miền', 'Tỉnh'] });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    expect(r.body.data.levels).toEqual(['Miền', 'Tỉnh']);
    expect(r.body.data.lists.map((l) => l.branchCode).sort()).toEqual(['LC30', 'MB30', 'MN30']);
    expect((await bangDv()).map((b) => [b.code, b.is_active])).toEqual([['TU-DONG-LC30', true], ['TU-DONG-MB30', true], ['TU-DONG-MN30', true]]);
    expect(await caiDat()).toMatchObject({ auto_scope: 'branch', auto_levels: ['Miền', 'Tỉnh'] });
    expect(await giaShop('LC-01')).toBe(gia(110000));  // bảng Tỉnh Lào Cai (gần hơn Miền)
    expect(await giaShop('HN-30')).toBe(gia(100000));  // shop thẳng dưới Miền Bắc — bảng Miền không gộp giá nhập của Tỉnh đã có bảng riêng
    expect(await giaShop('HCM-30')).toBe(gia(90000));  // Miền Nam chưa khai giá nhập → giá Công ty
    expect(await giaShop('ONL30')).toBe(gia(110000));  // không thuộc Miền / Tỉnh nào → toàn quốc (cao nhất mọi nơi)
    expect(gia(100000)).toBe(129500);
    expect(gia(110000)).toBe(142500);
  });

  it('T2: tích cấp chưa có đơn vị nào → từ chối, cài đặt giữ nguyên', async () => {
    const r = await doi({ scope: 'branch', levels: ['Miền', 'Vùng'] });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body)).toContain('Vùng');
    const r2 = await doi({ scope: 'branch', levels: [] });
    expect(r2.status).toBeGreaterThanOrEqual(400);
    expect(await caiDat()).toMatchObject({ auto_scope: 'branch', auto_levels: ['Miền', 'Tỉnh'] });
  });

  it('T3: bỏ tích Tỉnh — bảng Tỉnh tắt Đang dùng, shop Lào Cai về bảng Miền (Miền gộp giá nhập Tỉnh); tích lại thì dùng lại bảng cũ', async () => {
    const r = await doi({ scope: 'branch', levels: ['Miền'] });
    expect(r.status).toBe(200);
    expect((await bangDv()).map((b) => [b.code, b.is_active])).toEqual([['TU-DONG-LC30', false], ['TU-DONG-MB30', true], ['TU-DONG-MN30', true]]);
    // Lào Cai thôi có bảng riêng → thuộc bảng Miền Bắc; bảng Miền giờ gộp cả giá nhập Lào Cai (cao nhất 110.000)
    expect(await giaShop('LC-01')).toBe(gia(110000));
    expect(await giaShop('HN-30')).toBe(gia(110000));
    // Không gửi levels → giữ cấp đang lưu
    const r2 = await doi({ scope: 'branch' });
    expect(r2.body.data.levels).toEqual(['Miền']);
    await doi({ scope: 'branch', levels: ['Miền', 'Tỉnh'] });
    expect((await bangDv()).map((b) => [b.code, b.is_active])).toEqual([['TU-DONG-LC30', true], ['TU-DONG-MB30', true], ['TU-DONG-MN30', true]]);
    expect(await giaShop('LC-01')).toBe(gia(110000));
  });

  it('T4: danh sách bảng giá trả autoLevels; ghi chú bảng đơn vị ghi tên cấp + mã', async () => {
    const ds = await ok('GET', '/api/v1/catalog/price-lists') as { code: string; isAuto: boolean; autoBranchCode?: string; autoLevels?: string[] }[];
    expect(ds.find((l) => l.isAuto && l.autoBranchCode === '')?.autoLevels).toEqual(['Miền', 'Tỉnh']);
    const n = Object.fromEntries((await bangDv()).map((b) => [b.code, b.note ?? '']));
    expect(n['TU-DONG-LC30']).toContain('Giá bán cố định của Tỉnh LC30');
    expect(n['TU-DONG-MB30']).toContain('Giá bán cố định của Miền MB30');
    expect(n['TU-DONG-LC30']).toContain('làm tròn gần nhất 500 đ');
  });

  it('T5: ghi chú tự động cũ được thay theo công thức đang chạy; ghi chú tự gõ giữ nguyên', async () => {
    const cu = 'Phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế), làm tròn lên 1.000 đ';
    await sql`UPDATE price_lists SET note = ${cu} WHERE tenant_id = ${tid} AND is_auto AND auto_branch_code = ''`.execute(db);
    await sql`UPDATE price_lists SET note = 'Giá bán cố định — phần mềm tự ghi: chữ cũ' WHERE tenant_id = ${tid} AND code = 'TU-DONG-MB30'`.execute(db);
    await sql`UPDATE price_lists SET note = 'Bảng giá Lào Cai — kế toán ghi' WHERE tenant_id = ${tid} AND code = 'TU-DONG-LC30'`.execute(db);
    await ok('POST', '/api/v1/catalog/price-lists/auto-refresh', {});
    expect((await caiDat())?.note).toBe(GHI_CHU_TOAN_QUOC);
    const n = Object.fromEntries((await bangDv()).map((b) => [b.code, b.note ?? '']));
    expect(n['TU-DONG-MB30']).toContain('Giá bán cố định của Miền MB30');
    expect(n['TU-DONG-LC30']).toBe('Bảng giá Lào Cai — kế toán ghi');
  });
});
