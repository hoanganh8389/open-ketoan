// [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — kiểm thử MH39 so sánh chính sách giữa các chi nhánh (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Chính sách khai riêng một chi nhánh → chỉ chi nhánh đó; khai chung → mọi chi nhánh; hạn mức công nợ → số riêng từng chi nhánh;
 *   lọc nhãn: chính sách khai nhãn, chỉ khai NCC mà NCC có bán mã của nhãn → có; NCC chỉ bán nhãn khác → không; hết hiệu lực / ngừng → không;
 *   phía bán (khuyến mại) trả được danh sách.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type Dong = { key: string; branches: string[]; values?: Record<string, number> };
type Kq = { branches: { code: string }[]; rows: Dong[] };
describe('MH39 so sánh chính sách giữa các chi nhánh', () => {
  let t: TestCtx;
  const cs = async (code: string, kind: string, scope: Record<string, unknown>, rule: Record<string, unknown>, o: Record<string, unknown> = {}) => {
    const r = await call(t, 'POST', '/api/v1/purchase/policies', { code, kind, name: code, scope, priority: 0, isActive: true, rule, validFrom: '2026-01-01', validTo: '2027-12-31', ...o });
    expect([200, 201], JSON.stringify(r.body).slice(0, 300)).toContain(r.status);
  };
  const xem = async (q: string) => { const r = await call<{ data: Kq }>(t, 'GET', `/api/v1/purchase/reports/policy-compare?at=2026-12-11${q}`); expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200); return r.body.data; };

  beforeAll(async () => {
    t = await setupTenant();
    const tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    for (const b of ['SS1', 'SS2']) await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tid}, ${b}, ${'Chi nhánh ' + b}) ON CONFLICT DO NOTHING`.execute(db);
    await sql`INSERT INTO item_classes (tenant_id, kind, code, name) VALUES (${tid}, 'brand', 'NB1', 'Nhãn 1'), (${tid}, 'brand', 'NB2', 'Nhãn 2')`.execute(db);
    for (const [p, n] of [['NSS1', 'NCC 1'], ['NSS2', 'NCC 2']] as const) expect((await call(t, 'PUT', `/api/v1/partners/${p}`, { name: n, kind: 'supplier' })).status).toBeLessThan(300);
    for (const [s, b] of [['910000001', 'NB1'], ['910000002', 'NB2']] as const) {
      expect((await call(t, 'PUT', `/api/v1/catalog/products/${s}?new=1`, { name: `Hàng ${s}`, unit: 'Hộp', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] })).status).toBe(200);
      await db.updateTable('products').set({ brand_code: b }).where('tenant_id', '=', tid).where('sku', '=', s).execute();
    }
    await sql`INSERT INTO supplier_products (tenant_id, partner_code, sku, unit) VALUES (${tid}, 'NSS1', '910000001', 'Hộp'), (${tid}, 'NSS2', '910000002', 'Hộp')`.execute(db);
    await cs('SS-RIENG', 'trade_discount', { brandCode: 'NB1', branchCodes: ['SS1'] }, { pct: 5 });
    await cs('SS-CHUNG', 'trade_discount', { brandCode: 'NB1' }, { pct: 3 });
    await cs('SS-HANMUC', 'credit_limit', { brandCode: 'NB1' }, { limit: 3e9, branches: { SS1: 1e9, SS2: 2e9 } });
    await cs('SS-NCC1', 'trade_discount', { partnerCode: 'NSS1' }, { pct: 2 });
    await cs('SS-NCC2', 'trade_discount', { partnerCode: 'NSS2' }, { pct: 2 });
    await cs('SS-HET', 'trade_discount', { brandCode: 'NB1' }, { pct: 9 }, { validFrom: '2025-01-01', validTo: '2025-12-31' });
    await cs('SS-NGUNG', 'trade_discount', { brandCode: 'NB1' }, { pct: 9 }, { isActive: false });
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('TH1: không lọc nhãn → có chi nhánh SS1, SS2; riêng SS1 / chung / số riêng từng chi nhánh đúng; hết hiệu lực, ngừng không hiện', async () => {
    const d = await xem('&side=purchase');
    expect(d.branches.map((b) => b.code)).toEqual(expect.arrayContaining(['SS1', 'SS2']));
    const by = new Map(d.rows.map((r) => [r.key, r]));
    expect(by.get('SS-RIENG')?.branches).toEqual(['SS1']);
    expect(by.get('SS-CHUNG')?.branches).toEqual([]);
    expect(by.get('SS-HANMUC')?.values).toEqual({ SS1: 1e9, SS2: 2e9 });
    expect(by.has('SS-HET')).toBe(false);
    expect(by.has('SS-NGUNG')).toBe(false);
  });

  it('TH2: lọc nhãn NB1 → chính sách khai nhãn + NCC 1 (bán mã nhãn 1); không có NCC 2 (chỉ bán nhãn 2)', async () => {
    const keys = (await xem('&side=purchase&brand=NB1')).rows.map((r) => r.key).sort();
    expect(keys).toEqual(['SS-CHUNG', 'SS-HANMUC', 'SS-NCC1', 'SS-RIENG']);
    const k2 = (await xem('&side=purchase&brand=NB2')).rows.map((r) => r.key);
    expect(k2).toEqual(['SS-NCC2']);
  });

  it('TH3: phía bán (khuyến mại đã phát hành) trả được danh sách', async () => {
    const d = await xem('&side=sale');
    expect(Array.isArray(d.rows)).toBe(true);
  });
});
