// [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — kiểm thử #20b giá bán theo tỷ lệ lãi nhóm hàng (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   [2026-12-14 06:40 PM Võ Hoàng] NT-DM-025: làm tròn GẦN NHẤT 500 đ (điểm giữa lên), × (1 + thuế bán ra) — chốt Q1 14/12, giá bán là giá gồm thuế (thay làm tròn lên 1.000 đ); % lãi kế thừa nhóm → nhãn → ngành; giá vốn lấy kỳ đã tính gần nhất (bình quân tồn cuối) × quy đổi ĐVT; có thuế GTGT;
 *   chưa khai % / chưa có giá vốn → không đề xuất, có lý do; ô đã có giá cố định → không chọn sẵn; bảng giá chi nhánh mà công ty đã có giá → không chọn sẵn;
 *   % âm / mã không có trong cây → chặn; Áp dụng ghi qua lệnh ghi giá → lần xem sau hiện giá đang có.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { tron500, giaCoDinh } from '../src/modules/catalog/gia-ty-le-lai.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('Làm tròn giá (thuần) — UAT 15–17 của đặc tả giá bán cố định', () => {
  it('TH1: gần nhất 500 đ, điểm giữa lên — 495.110 → 495.000; 495.330 → 495.500; 495.880 → 496.000; 506.250 → 506.500; 2.969.200 → 2.969.000', () => {
    expect(tron500(495110)).toBe(495000);
    expect(tron500(495330)).toBe(495500);
    expect(tron500(495880)).toBe(496000);
    expect(tron500(506250)).toBe(506500);
    expect(tron500(2969200)).toBe(2969000);
  });
  it('TH2: giá theo ĐVT, không nhân thuế — 450.100 × 10% = 495.000; 450.000 × 12,5% = 506.500; 450.000 lãi 0% = 450.000; thùng ×6 lãi 10% = 2.970.000; 500.000 × 10% = 550.000', () => {
    expect(giaCoDinh(450100, 1, 10)).toBe(495000);
    expect(giaCoDinh(450000, 1, 12.5)).toBe(506500);
    expect(giaCoDinh(450000, 1, 0)).toBe(450000);
    expect(giaCoDinh(450000, 6, 10)).toBe(2970000);
    expect(giaCoDinh(450000, 1, 20)).toBe(540000);
    expect(giaCoDinh(500000, 1, 10)).toBe(550000);
  });
  // [2026-12-14 10:35 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 chốt Q1: nhân thuế bán ra, lãi thực trên giá chưa thuế đúng % khai (đóng góp)
  it('TH3: có thuế bán ra — 450.000 lãi 10% thuế 10% = 544.500; thuế 8% = 534.600 → 534.500; thùng ×6 thuế 10% = 3.267.000', () => {
    expect(giaCoDinh(450000, 1, 10, 10)).toBe(544500);
    expect(giaCoDinh(450000, 1, 10, 8)).toBe(534500);
    expect(giaCoDinh(450000, 6, 10, 10)).toBe(3267000);
    expect(giaCoDinh(450000, 1, 0, 10)).toBe(495000);
  });
});

type Dong = { sku: string; unit: string; cost: number | null; costPeriod: string; pct: number | null; pctFrom: string; taxRate: number; suggested: number | null; price: number | null; companyPrice: number | null; preselect: boolean; reason: string };
describe('Giá bán theo tỷ lệ lãi (API)', () => {
  let t: TestCtx;
  let tid = '';
  const xem = async (code: string) => {
    const r = await call<{ data: { isCompany: boolean; rows: Dong[] } }>(t, 'GET', `/api/v1/catalog/price-lists/${encodeURIComponent(code)}/markup-preview`);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    return r.body.data;
  };
  const dong = (rows: Dong[], sku: string, unit = 'Cái') => rows.find((x) => x.sku === sku && x.unit === unit)!;
  const khai = (rows: { kind: string; code: string; pct: number | null }[]) => call(t, 'PUT', '/api/v1/catalog/sale-markups', { rows });

  beforeAll(async () => {
    t = await setupTenant();
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    if (!(await db.selectFrom('tax_codes').select('id').where('tenant_id', '=', tid).where('code', '=', 'R10').executeTakeFirst()))
      await db.insertInto('tax_codes').values({ tenant_id: tid, code: 'R10', name: 'Thuế 10%', rate: '10', direction: 'output', account_code: null, report_group: '', valid_from: null, valid_to: null, legal_basis: null, replaced_by: null }).execute();
    await db.insertInto('item_classes').values([
      { tenant_id: tid, kind: 'industry', code: 'TL-SUA', name: 'Sữa', parent_code: null, nature: null, purchase_purpose_code: null },
      { tenant_id: tid, kind: 'brand', code: 'TL-A', name: 'Nhãn A', parent_code: 'TL-SUA', nature: null, purchase_purpose_code: null },
      { tenant_id: tid, kind: 'brand', code: 'TL-B', name: 'Nhãn B', parent_code: 'TL-SUA', nature: null, purchase_purpose_code: null },
      { tenant_id: tid, kind: 'group', code: 'TL-G1', name: 'Nhóm G1', parent_code: 'TL-B', nature: null, purchase_purpose_code: null },
    ]).execute();
    const sp: [string, string | null, string | null, string | null][] = [
      ['TL-P1', 'TL-SUA', 'TL-A', null], ['TL-P2', 'TL-SUA', 'TL-B', 'TL-G1'], ['TL-P3', 'TL-SUA', 'TL-B', null], ['TL-P4', null, null, null], ['TL-P5', 'TL-SUA', null, null]];
    for (const [sku, ng, nh, g] of sp) {
      const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Cái', taxOutCode: 'R10',
        units: [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: true }, ...(sku === 'TL-P1' ? [{ unit: 'Thùng', ratio: 12 }] : [])] });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      await db.updateTable('products').set({ industry_code: ng, brand_code: nh, group_code: g }).where('tenant_id', '=', tid).where('sku', '=', sku).execute();
    }
    const von = (sku: string, year: number, month: number, qty: number, value: number) => ({ tenant_id: tid, sku, year, month, opening_qty: '0', opening_value: '0', in_qty: String(qty), in_value: String(value),
      unit_cost: String(value / qty), out_qty: '0', closing_qty: String(qty), closing_value: String(value) });
    // P1: kỳ 10 giá 9.000, kỳ 11 giá 10.000 → lấy kỳ 11. P2 7.777. P3 10.000. P4 có giá vốn nhưng chưa khai %. P5 có % nhưng chưa có giá vốn.
    await db.insertInto('inventory_costs').values([von('TL-P1', 2026, 10, 100, 900_000), von('TL-P1', 2026, 11, 100, 1_000_000), von('TL-P2', 2026, 11, 100, 777_700),
      von('TL-P3', 2026, 11, 10, 100_000), von('TL-P4', 2026, 11, 10, 100_000)]).execute();
    await db.deleteFrom('price_lists').where('tenant_id', '=', tid).where('is_company', '=', true).execute();
    await db.insertInto('price_lists').values([{ tenant_id: tid, code: 'TL-CTY', name: 'Giá công ty', is_company: true }, { tenant_id: tid, code: 'TL-CN', name: 'Giá chi nhánh', is_company: false }]).execute();
    const g = await call(t, 'PUT', '/api/v1/catalog/price-lists/TL-CTY/prices', { rows: [{ sku: 'TL-P3', unit: 'Cái', price: 20000 }, { sku: 'TL-P2', unit: 'Cái', price: 12000 }] });
    expect(g.status, JSON.stringify(g.body).slice(0, 300)).toBe(200);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('TN1: chưa khai % → không đề xuất dòng nào, lý do "Chưa khai tỷ lệ lãi"', async () => {
    const d = await xem('TL-CTY');
    const p1 = dong(d.rows, 'TL-P1');
    expect(p1).toMatchObject({ suggested: null, preselect: false, cost: 10000, costPeriod: '11/2026' });
    expect(p1.reason).toContain('Chưa khai tỷ lệ lãi');
  });

  it('TN2: % âm / mã không có trong cây → chặn', async () => {
    expect((await khai([{ kind: 'industry', code: 'TL-SUA', pct: -5 }])).status).toBe(400);
    const r = await khai([{ kind: 'brand', code: 'KHONG-CO', pct: 10 }]);
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('KHONG-CO');
  });

  it('TN3: ngành 20 · nhãn B 30 · nhóm G1 50 → P1 theo ngành, P2 theo nhóm, P3 theo nhãn; × 1,1 thuế, làm tròn gần nhất 500 đ (NT-DM-025)', async () => {
    const r = await khai([{ kind: 'industry', code: 'TL-SUA', pct: 20 }, { kind: 'brand', code: 'TL-B', pct: 30 }, { kind: 'group', code: 'TL-G1', pct: 50 }, { kind: 'brand', code: 'TL-A', pct: null }]);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const d = await xem('TL-CTY');
    expect(d.isCompany).toBe(true);
    // 10.000 × 1,2 × 1,1 = 13.200 → 13.000; Thùng 12 × 10.000 × 1,2 × 1,1 = 158.400 → 158.500
    expect(dong(d.rows, 'TL-P1')).toMatchObject({ pct: 20, taxRate: 10, suggested: 13000, preselect: true, reason: '' });
    expect(dong(d.rows, 'TL-P1').pctFrom).toContain('ngành');
    expect(dong(d.rows, 'TL-P1', 'Thùng')).toMatchObject({ cost: 120000, suggested: 158500, preselect: true });
    // 7.777 × 1,5 × 1,1 = 12.832 → 13.000; đã có giá công ty 12.000 → không chọn sẵn
    expect(dong(d.rows, 'TL-P2')).toMatchObject({ pct: 50, suggested: 13000, price: 12000, preselect: false });
    expect(dong(d.rows, 'TL-P2').reason).toContain('Đã có giá cố định');
    // 10.000 × 1,3 × 1,1 = 14.300 → 14.500
    expect(dong(d.rows, 'TL-P3')).toMatchObject({ pct: 30, suggested: 14500, price: 20000, preselect: false });
    expect(dong(d.rows, 'TL-P4')).toMatchObject({ suggested: null, pct: null });
    expect(dong(d.rows, 'TL-P5').reason).toContain('chưa có giá vốn bình quân'); // [2026-12-15 10:00 AM Võ Hoàng] NT-DM-027 — câu mới: thiếu cả giá mua NCC và giá vốn (đóng góp)
  });

  it('TN4: bảng giá chi nhánh — mã đã có giá công ty (đang lấy giá công ty) không chọn sẵn; mã chưa có giá ở đâu → chọn sẵn', async () => {
    const d = await xem('TL-CN');
    expect(d.isCompany).toBe(false);
    expect(dong(d.rows, 'TL-P2')).toMatchObject({ price: null, companyPrice: 12000, preselect: false });
    expect(dong(d.rows, 'TL-P2').reason).toContain('giá bảng giá công ty');
    expect(dong(d.rows, 'TL-P1')).toMatchObject({ price: null, companyPrice: null, preselect: true });
  });

  it('TN5: Áp dụng các dòng chọn sẵn bằng lệnh ghi giá → xem lại hiện giá đang có, không còn chọn sẵn; giá P3 cố định giữ nguyên', async () => {
    const d = await xem('TL-CTY');
    const chon = d.rows.filter((x) => x.preselect).map((x) => ({ sku: x.sku, unit: x.unit, price: x.suggested }));
    expect(chon.map((x) => `${x.sku}/${x.unit}`).sort()).toEqual(['TL-P1/Cái', 'TL-P1/Thùng']);
    expect((await call(t, 'PUT', '/api/v1/catalog/price-lists/TL-CTY/prices', { rows: chon })).status).toBe(200);
    const sau = await xem('TL-CTY');
    expect(dong(sau.rows, 'TL-P1')).toMatchObject({ price: 13000, preselect: false });
    expect(dong(sau.rows, 'TL-P3')).toMatchObject({ price: 20000 });
  });

  it('TN7: form khai mặt hàng — giá vốn một mã: P1 lấy kỳ 11 (10.000); P5 chưa có giá vốn → null', async () => {
    const p1 = await call<{ data: { cost: number; period: string } | null }>(t, 'GET', '/api/v1/catalog/sale-markups/cost?sku=TL-P1');
    expect(p1.status).toBe(200);
    expect(p1.body.data).toMatchObject({ cost: 10000, period: '11/2026', source: { kind: 'von', period: '11/2026' } });
    expect((await call<{ data: unknown }>(t, 'GET', '/api/v1/catalog/sale-markups/cost?sku=TL-P5')).body.data).toBeNull();
  });

  it('TN6: bỏ % nhóm G1 → P2 quay về % nhãn B (30): 7.777 × 1,3 × 1,1 = 11.121 → 11.000', async () => {
    expect((await khai([{ kind: 'group', code: 'TL-G1', pct: null }])).status).toBe(200);
    expect(dong((await xem('TL-CTY')).rows, 'TL-P2')).toMatchObject({ pct: 30, suggested: 11000 });
    const ds = (await call<{ data: { kind: string; code: string; pct: number | null }[] }>(t, 'GET', '/api/v1/catalog/sale-markups')).body.data;
    expect(ds.find((x) => x.code === 'TL-G1')?.pct).toBeNull();
    expect(ds.find((x) => x.code === 'TL-SUA')?.pct).toBe(20);
  });

  it('TN8: lãi thực tế — nhãn B: P2 (12.000 gồm thuế 10%, vốn 7.777) 40,3%; P3 (20.000, vốn 10.000) 81,8%; nhóm G1 chưa khai → đang áp theo nhãn B 30%', async () => {
    type Ket = { name: string; pct: number | null; applied: { pct: number; from: string } | null; rows: { sku: string; markup: number | null }[] };
    const b = (await call<{ data: Ket }>(t, 'GET', '/api/v1/catalog/sale-markups/insight?kind=brand&code=TL-B')).body.data;
    expect(b.rows.map((x) => [x.sku, x.markup])).toEqual([['TL-P2', 40.3], ['TL-P3', 81.8]]);
    const g = (await call<{ data: Ket }>(t, 'GET', '/api/v1/catalog/sale-markups/insight?kind=group&code=TL-G1')).body.data;
    expect(g).toMatchObject({ pct: null, applied: { pct: 30, from: 'nhãn Nhãn B' } });
    const n = (await call<{ data: Ket }>(t, 'GET', '/api/v1/catalog/sale-markups/insight?kind=industry&code=TL-SUA')).body.data;
    expect(n.rows.find((x) => x.sku === 'TL-P1')?.markup).toBe(18.2); // 13.000 gồm thuế 10% áp dụng ở TN5: 13.000 ÷ 1,1 ÷ 10.000 − 1 (gần đúng 20% khai)
    expect(n.rows.find((x) => x.sku === 'TL-P5')?.markup).toBeNull(); // chưa có giá vốn
    expect((await call(t, 'GET', '/api/v1/catalog/sale-markups/insight?kind=group&code=KHONG-CO')).status).toBe(404);
  });
});
