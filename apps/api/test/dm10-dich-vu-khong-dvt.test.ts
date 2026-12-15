// [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — kiểm thử: mã thuộc cây nhóm Dịch vụ không bắt ĐVT; mọi mặt hàng không bắt giá bán (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Dịch vụ không ĐVT → ghi được, KHÔNG nháp; kiểm trước khi ghi (validate, có groupCode) không báo ITEM-BLOCK-001.
 *   Hàng hoá không ĐVT → vẫn nháp (ITEM-BLOCK-001). Hàng hoá có ĐVT, không khai giá bán → ghi được, không nháp.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type Sp = { sku: string; isDraft?: boolean; unit?: string };
describe('DM10 — dịch vụ không bắt ĐVT, không bắt giá bán', () => {
  let t: TestCtx;
  let dv = '';
  beforeAll(async () => {
    t = await setupTenant();
    const tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    const co = await sql<{ code: string }>`SELECT code FROM item_classes WHERE tenant_id = ${tid} AND kind = 'group' AND group_role = 'service' LIMIT 1`.execute(db);
    dv = co.rows[0]?.code ?? '';
    if (!dv) {
      await sql`INSERT INTO item_classes (tenant_id, kind, code, name, group_role) VALUES (${tid}, 'group', 'DVTHU', 'Dịch vụ thử', 'service')`.execute(db);
      dv = 'DVTHU';
    }
    // nhóm con của dịch vụ: kiểm cả đường đi lên cây
    await sql`INSERT INTO item_classes (tenant_id, kind, code, name, parent_code) VALUES (${tid}, 'group', 'DVCON', 'Vận chuyển', ${dv})`.execute(db);
    await sql`INSERT INTO item_classes (tenant_id, kind, code, name) VALUES (${tid}, 'group', 'HHTHU', 'Hàng thử')`.execute(db);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });

  it('TH1: dịch vụ (nhóm con của Dịch vụ) không ĐVT → ghi được, không nháp', async () => {
    const r = await call<{ data: Sp }>(t, 'PUT', '/api/v1/catalog/products/900000001?new=1', { name: 'Phí vận chuyển thử', groupCode: 'DVCON' });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data.isDraft).toBe(false);
  });

  it('TH2: kiểm trước khi ghi (chưa có mã) gửi nhóm dịch vụ → không báo thiếu ĐVT', async () => {
    const r = await call<{ data: { findings: { code: string }[] } }>(t, 'POST', '/api/v1/products/validate', { sku: '900000009', unit: null, groupCode: 'DVCON' });
    expect(r.status).toBe(200);
    expect(r.body.data.findings.map((f) => f.code)).not.toContain('ITEM-BLOCK-001');
  });

  it('TH3: hàng hoá không ĐVT → vẫn nháp, báo ITEM-BLOCK-001', async () => {
    const r = await call<{ data: Sp }>(t, 'PUT', '/api/v1/catalog/products/900000002?new=1', { name: 'Hàng thiếu ĐVT', groupCode: 'HHTHU' });
    expect(r.status).toBe(200);
    expect(r.body.data.isDraft).toBe(true);
    const v = await call<{ data: { findings: { code: string }[] } }>(t, 'POST', '/api/v1/products/validate', { sku: '900000002', unit: null, groupCode: 'HHTHU' });
    expect(v.body.data.findings.map((f) => f.code)).toContain('ITEM-BLOCK-001');
  });

  it('TH4: hàng hoá có ĐVT, không khai giá bán → ghi được, không nháp', async () => {
    const r = await call<{ data: Sp }>(t, 'PUT', '/api/v1/catalog/products/900000003?new=1', { name: 'Hàng chưa có giá', groupCode: 'HHTHU', unit: 'Hộp', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data.isDraft).toBe(false);
  });
});
