// [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — kiểm thử điều tiết hạn mức công nợ nhãn theo tuần (mục 8) (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Tuần ISO (tuần 53, sang năm), phân bổ hiệu lực: chưa chỉnh → mặc định; tuần đã chỉnh; tuần sau chưa chỉnh giữ tuần trước; tổng vượt / số âm bị chặn.
 *   API: ghi tuần này → MH05 + kiểm phiếu dùng số mới; tổng vượt hạn mức nhãn → chặn; tuần đã qua → chặn; tuần sau ghi trước được, tuần sau nữa giữ;
 *   hạ dưới số đang nợ → cảnh báo; bỏ phân bổ riêng → quay về; điều chuyển khi đã có phân bổ tuần → ghi vào tuần này; nhật ký trước / sau.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kiemPhanBoTuan, maTuan, ngayCuaTuan, phanBoTheoTuan, tuanKe } from '@bizcity/mua-hang-domain';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('Tuần và phân bổ theo tuần (thuần)', () => {
  it('TH1: mã tuần ISO — 11/12/2026 là tuần 50 (07–13/12); 01/01/2027 thuộc tuần 53 của 2026; 29/12/2025 là tuần 1 của 2026', () => {
    expect(maTuan('2026-12-11')).toBe('2026-W50');
    expect(ngayCuaTuan('2026-W50')).toEqual({ tu: '2026-12-07', den: '2026-12-13' });
    expect(maTuan('2027-01-01')).toBe('2026-W53');
    expect(maTuan('2025-12-29')).toBe('2026-W01');
    expect(tuanKe('2026-W53')).toBe('2027-W01');
    expect(tuanKe('2026-W01', -1)).toBe('2025-W52');
  });

  it('TH2: chưa chỉnh tuần nào → mặc định; đã chỉnh tuần 48 → tuần 48 dùng, tuần 50 giữ tuần 48, tuần 47 vẫn mặc định', () => {
    const rule = { limit: 4e9, branches: { A: 2e9, B: 2e9 }, weeks: { '2026-W48': { A: 3e9, B: 1e9 } } };
    expect(phanBoTheoTuan({ limit: 4e9, branches: { A: 2e9 } }, '2026-12-11')).toMatchObject({ nguon: 'mac-dinh', branches: { A: 2e9 } });
    expect(phanBoTheoTuan(rule, '2026-11-25')).toMatchObject({ nguon: 'tuan', tuan: '2026-W48', branches: { A: 3e9 } });
    expect(phanBoTheoTuan(rule, '2026-12-11')).toMatchObject({ nguon: 'tuan-truoc', tuanGoc: '2026-W48', branches: { A: 3e9, B: 1e9 } });
    expect(phanBoTheoTuan(rule, '2026-11-18').nguon).toBe('mac-dinh');
  });

  it('TH3: tổng 4,5 tỷ vượt hạn mức 4 tỷ → báo thừa 500 triệu; số âm → lỗi; vừa đủ → được', () => {
    expect(kiemPhanBoTuan(4e9, { A: 3e9, B: 1.5e9 })[0]).toContain('thừa 500.000.000');
    expect(kiemPhanBoTuan(4e9, { A: -1 })[0]).toContain('không âm');
    expect(kiemPhanBoTuan(4e9, { A: 3e9, B: 1e9 })).toEqual([]);
  });
});

type Brand = { id: string; brandCode: string; limit: number; allocated: number; week: string; weekSource: string; branches: { branchCode: string; limit: number; current: number }[] };
describe('Hạn mức nhãn theo tuần (API)', () => {
  let t: TestCtx;
  let id = '';
  const nay = maTuan(new Date().toISOString().slice(0, 10));
  const ngay = (tuan: string) => ngayCuaTuan(tuan).tu;
  const nhan = async (asOf: string) => (await call<{ data: { brands: Brand[] } }>(t, 'GET', `/api/v1/purchase/credit?asOf=${asOf}`)).body.data.brands.find((x) => x.brandCode === 'ANLENE')!;
  const ghi = (week: string, branches: Record<string, number> | null) => call<{ data: { warnings: string[] } }>(t, 'PUT', `/api/v1/purchase/policies/${id}/week-limit`, { week, branches });
  beforeAll(async () => {
    t = await setupTenant();
    const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#', mode: 'none' });
    expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(200);
    id = (await nhan(ngay(nay))).id;
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('TN1: chưa phân bổ tuần → dùng mặc định ND 500 · PT 600 · HCM 400 triệu', async () => {
    const b = await nhan(ngay(nay));
    expect(b).toMatchObject({ limit: 2e9, allocated: 1.5e9, weekSource: 'mac-dinh', week: nay });
  });

  it('TN2: ghi tuần này ND 800 · PT 600 · HCM 400 → MH05 tính theo tuần, nhật ký trước / sau', async () => {
    const r = await ghi(nay, { 'CN-ND': 8e8, 'CN-PT': 6e8, 'CN-HCM': 4e8 });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const b = await nhan(ngay(nay));
    expect(b).toMatchObject({ weekSource: 'tuan', allocated: 1.8e9 });
    expect(b.branches.find((x) => x.branchCode === 'CN-ND')!.limit).toBe(8e8);
    const log = (await call<{ data: { data: Record<string, unknown> }[] }>(t, 'GET', '/api/v1/purchase/logs?event=limit_week')).body.data[0]!.data;
    expect(log).toMatchObject({ week: nay, beforeSource: 'mac-dinh', before: { 'CN-ND': 5e8 }, after: { 'CN-ND': 8e8 } });
  });

  it('TN3: kiểm phiếu nhập tuần này ở CN-ND dùng hạn mức 800 triệu của tuần (ghi rõ "phân bổ tuần")', async () => {
    const sp = await db.selectFrom('products').select('sku').where('tenant_id', '=', (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id).where('brand_code', '=', 'ANLENE').executeTakeFirstOrThrow();
    const a = await call<{ data: { credit: { scope: string; limit: number }[] } }>(t, 'POST', '/api/v1/purchase/analyze', { kind: 'receipt', outsideOrder: { reason: 'thử' }, docDate: ngay(nay), branchCode: 'CN-ND', partnerCode: 'NCC-TRUNGHAU', priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: sp.sku, name: 'x', unit: 'Lon', qty: 1, price: 100000, taxCode: 'V08', lineType: 'buy', lotNo: 'Z', expDate: '2028-01-01' }] });
    expect(a.status, JSON.stringify(a.body).slice(0, 300)).toBe(200);
    const c = a.body.data.credit.find((x) => x.scope.startsWith('Nhãn ANLENE'));
    expect(c, JSON.stringify(a.body.data.credit)).toBeTruthy();
    expect(c!.limit).toBe(8e8);
    expect(c!.scope).toContain(`phân bổ tuần ${Number(nay.slice(6))}`);
  });

  it('TN4: tổng vượt 2 tỷ → chặn; tuần đã qua → chặn; chi nhánh không có → chặn', async () => {
    const vuot = await ghi(nay, { 'CN-ND': 1.5e9, 'CN-PT': 6e8 });
    expect(vuot.status).toBe(400); expect(JSON.stringify(vuot.body)).toContain('vượt hạn mức nhãn');
    const cu = await ghi(tuanKe(nay, -1), { 'CN-ND': 1 });
    expect(cu.status).toBe(400); expect(JSON.stringify(cu.body)).toContain('đã qua');
    const la = await ghi(nay, { 'CN-KHONG-CO': 1 });
    expect(la.status).toBe(400); expect(JSON.stringify(la.body)).toContain('không có trong cơ cấu');
  });

  it('TN5: ghi trước tuần sau ND 300 triệu → tuần sau dùng, tuần sau nữa giữ tuần sau; tuần này không đổi', async () => {
    expect((await ghi(tuanKe(nay), { 'CN-ND': 3e8, 'CN-PT': 6e8 })).status).toBe(200);
    expect((await nhan(ngay(tuanKe(nay)))).branches.find((x) => x.branchCode === 'CN-ND')!.limit).toBe(3e8);
    const sau2 = await nhan(ngay(tuanKe(nay, 2)));
    expect(sau2.weekSource).toBe('tuan-truoc');
    expect(sau2.branches.find((x) => x.branchCode === 'CN-ND')!.limit).toBe(3e8);
    expect(sau2.branches.some((x) => x.branchCode === 'CN-HCM')).toBe(false);
    expect((await nhan(ngay(nay))).branches.find((x) => x.branchCode === 'CN-ND')!.limit).toBe(8e8);
  });

  it('TN6: hạ ND tuần này xuống 1 triệu (dưới số đang nợ) → vẫn ghi, cảnh báo phiếu mới sẽ vượt', async () => {
    const r = await ghi(nay, { 'CN-ND': 1e6, 'CN-PT': 6e8 });
    expect(r.status).toBe(200);
    expect(r.body.data.warnings.join(' ')).toMatch(/CN-ND.*thấp hơn số đang nợ/);
  });

  it('TN7: điều chuyển khi tuần này đã có phân bổ riêng → ghi vào tuần này, phân bổ mặc định giữ nguyên', async () => {
    const r = await call(t, 'POST', `/api/v1/purchase/policies/${id}/transfer-limit`, { from: '', to: 'CN-HCM', amount: 1e8 });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect((await nhan(ngay(nay))).branches.find((x) => x.branchCode === 'CN-HCM')!.limit).toBe(1e8);
    const p = (await call<{ data: { id: string; rule: { branches: Record<string, number> } }[] }>(t, 'GET', '/api/v1/purchase/policies')).body.data.find((x) => x.id === id)!;
    expect(p.rule.branches['CN-HCM']).toBe(4e8);
  });

  it('TN8: bỏ phân bổ riêng tuần sau → tuần sau quay về giữ tuần này', async () => {
    expect((await ghi(tuanKe(nay), null)).status).toBe(200);
    const b = await nhan(ngay(tuanKe(nay)));
    expect(b.weekSource).toBe('tuan-truoc');
    expect(b.branches.find((x) => x.branchCode === 'CN-ND')!.limit).toBe(1e6);
  });
});
