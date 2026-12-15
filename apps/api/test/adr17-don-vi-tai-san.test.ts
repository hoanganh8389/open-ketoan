// [2026-12-10 04:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2 + K3: đơn vị tài sản vào lõi Item Serial (0229 + asset.service.ts)
//   Thẻ theo dõi từng cái ⇔ một dòng item_serials cùng seri_item_id (chưa gắn mặt hàng ⇒ cách ly); khoá ngoại chặn thiếu; sửa thẻ đổi mặt hàng ở lõi; chép dữ liệu cũ giữ ID.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { ketoanLegacyHooks } from '@ketoan/legacy/migrate-hooks';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let t: string;
const the = (code: string, extra: Record<string, unknown> = {}) => ({
  code, name: `Máy ${code}`, kind: 'fixed_asset', categoryCode: 'TS-MAY', branchCode: 'CN01', startDate: '2026-07-01',
  originalCost: 36000000, usefulLifeMonths: 36, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424', ...extra,
});
const card = (code: string) =>
  db.selectFrom('assets').select(['id', 'seri_item_id', 'track_mode', 'item_id', sql<string | null>`core_serial_id`.as('core')]).where('tenant_id', '=', t).where('code', '=', code).executeTakeFirstOrThrow();
const serial = async (id: string) =>
  (await sql<{ item_id: string | null; created_by: string }>`SELECT item_id, created_by FROM item_serials WHERE seri_item_id = ${id}`.execute(db)).rows[0];
const itemOf = async (sku: string) => (await db.selectFrom('products').select('item_id').where('tenant_id', '=', t).where('sku', '=', sku).executeTakeFirstOrThrow()).item_id as string;

beforeAll(async () => {
  ctx = await setupTenant();
  t = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const sku of ['K23-MAY-A', 'K23-MAY-B']) {
    const p = await call(ctx, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Máy ${sku}`, unit: 'Cái', taxInCode: 'V08' });
    expect(p.status, JSON.stringify(p.body)).toBeLessThan(300);
  }
});
afterAll(async () => { await ctx.app.close(); });

describe('ADR-0017 K2 — migration 0229', () => {
  it('0229 áp sau lõi 0025 (runLast cùng nhóm, theo số tệp)', async () => {
    expect(ketoanLegacyHooks.runLast?.('0229_don_vi_tai_san_vao_loi.sql', 'app')).toBe(true);
    expect(ketoanLegacyHooks.runLast?.('0228_chuyen_kho_tra_nhan_thieu.sql', 'app')).toBe(false);
    expect(ketoanLegacyHooks.runLast?.('0025_platform_item_serials.sql', 'platform')).toBe(true);
    const r = (await sql<{ name: string }>`SELECT name FROM schema_migrations WHERE name IN ('0025_platform_item_serials.sql', '0229_don_vi_tai_san_vao_loi.sql')`.execute(db)).rows;
    expect(r.map((x) => x.name).sort()).toEqual(['0025_platform_item_serials.sql', '0229_don_vi_tai_san_vao_loi.sql']);
  });

  it('chép thẻ cũ: mọi thẻ unit ⇒ dòng lõi giữ ID; chưa gắn / mặt hàng mất ⇒ cách ly (item_id NULL); theo số lượng ⇒ không chép; chạy lại không đổi', async () => {
    const goc = readFileSync(new URL('../../../db/migrations/0229_don_vi_tai_san_vao_loi.sql', import.meta.url), 'utf8');
    const chep = goc.slice(goc.indexOf('INSERT INTO item_serials'), goc.indexOf(';', goc.indexOf('INSERT INTO item_serials')) + 1);
    const itemA = await itemOf('K23-MAY-A');
    const mat = '01K23MATHANGDAMAT000000000'.slice(0, 26);
    const branch = String((await db.selectFrom('branches').select('id').where('tenant_id', '=', t).where('code', '=', 'CN01').executeTakeFirstOrThrow()).id);
    const ids = await db.transaction().execute(async (trx) => {
      const them = async (code: string, itemId: string | null, qty: number) =>
        (await sql<{ seri_item_id: string }>`INSERT INTO assets (tenant_id, code, name, kind, branch_id, start_date, original_cost, useful_life_months, depreciation_account, expense_account, asset_account, item_id, quantity, track_mode)
          VALUES (${t}, ${code}, ${code}, 'fixed_asset', ${branch}, '2026-07-01', 1000000, 12, '2141', '6424', '2112', ${itemId}, ${qty}, ${qty > 1 ? 'quantity' : 'unit'}) RETURNING seri_item_id`.execute(trx)).rows[0]!.seri_item_id;
      const out = { co: await them('CU-CO', itemA, 1), mat: await them('CU-MAT', mat, 1), sl: await them('CU-SL', itemA, 3), khong: await them('CU-KHONG', null, 1) };
      await sql.raw(chep).execute(trx);
      await sql.raw(chep).execute(trx); // chạy lại: không thêm
      return out;
    });
    expect(await serial(ids.co)).toMatchObject({ item_id: itemA, created_by: 'system:migration-0229' });
    expect(await serial(ids.mat)).toMatchObject({ item_id: null });
    expect(await serial(ids.sl)).toBeUndefined();
    expect(await serial(ids.khong)).toMatchObject({ item_id: null, created_by: 'system:migration-0229' });
    expect((await card('CU-KHONG')).core).toBe(ids.khong);
    expect((await card('CU-CO')).core).toBe(ids.co);
    expect((await card('CU-SL')).core).toBeNull();
    await sql.raw(goc).execute(db); // cả tệp chạy lại không lỗi (IF NOT EXISTS / duplicate_object)
  });

  it('khoá ngoại: thẻ unit thiếu dòng lõi ⇒ CSDL chặn lúc chốt giao dịch (bất biến K5)', async () => {
    const branch = String((await db.selectFrom('branches').select('id').where('tenant_id', '=', t).where('code', '=', 'CN01').executeTakeFirstOrThrow()).id);
    const itemA = await itemOf('K23-MAY-A');
    await expect(db.transaction().execute((trx) => sql`INSERT INTO assets (tenant_id, code, name, kind, branch_id, start_date, original_cost, useful_life_months, depreciation_account, expense_account, asset_account, item_id)
      VALUES (${t}, 'CU-THIEU', 'x', 'fixed_asset', ${branch}, '2026-07-01', 1000000, 12, '2141', '6424', '2112', ${itemA})`.execute(trx))).rejects.toMatchObject({ code: '23503' });
  });
});

describe('ADR-0017 K3 — lập / sửa / nhập / xoá thẻ qua lõi', () => {
  it('lập thẻ unit có mặt hàng: lõi cấp seri_item_id, dòng lõi đúng mặt hàng', async () => {
    const r = await call(ctx, 'POST', '/api/v1/assets', the('K23-01', { sku: 'K23-MAY-A' }));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const a = await card('K23-01');
    expect(a.core).toBe(a.seri_item_id);
    expect((await serial(a.seri_item_id))?.item_id).toBe(await itemOf('K23-MAY-A'));
  });

  it('thẻ unit chưa gắn mặt hàng: vào lõi dạng cách ly; thẻ theo số lượng: không vào lõi', async () => {
    expect((await call(ctx, 'POST', '/api/v1/assets', the('K23-02'))).status).toBe(201);
    const k = await card('K23-02');
    expect(k.core).toBe(k.seri_item_id);
    expect(await serial(k.seri_item_id)).toMatchObject({ item_id: null });
    expect((await call(ctx, 'POST', '/api/v1/assets', the('K23-03', { sku: 'K23-MAY-A', quantity: 3 }))).status).toBe(201);
    const q = await card('K23-03');
    expect(q.core).toBeNull();
    expect(await serial(q.seri_item_id)).toBeUndefined();
  });

  it('gắn mặt hàng cho thẻ đang cách ly: lõi nhận mặt hàng, giữ ID', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/assets/K23-02', the('K23-02', { sku: 'K23-MAY-A' }))).status).toBe(200);
    const a = await card('K23-02');
    expect((await serial(a.seri_item_id))?.item_id).toBe(await itemOf('K23-MAY-A'));
  });

  it('sửa thẻ: đổi mặt hàng ⇒ lõi đổi theo; bỏ mặt hàng ⇒ lõi về cách ly (dòng lõi giữ, không xoá)', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/assets/K23-01', the('K23-01', { sku: 'K23-MAY-B' }))).status).toBe(200);
    const a = await card('K23-01');
    expect((await serial(a.seri_item_id))?.item_id).toBe(await itemOf('K23-MAY-B'));
    expect((await call(ctx, 'PUT', '/api/v1/assets/K23-01', the('K23-01', { sku: '' }))).status).toBe(200);
    expect((await card('K23-01')).core).toBe(a.seri_item_id);
    expect((await serial(a.seri_item_id))?.item_id).toBeNull();
  });

  it('sửa thẻ theo số lượng về một cái: đăng ký đơn vị giữ ID thẻ', async () => {
    const truoc = await card('K23-03');
    const r = await call(ctx, 'PUT', '/api/v1/assets/K23-03', the('K23-03', { quantity: 1 }));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const a = await card('K23-03');
    expect(a.seri_item_id).toBe(truoc.seri_item_id);
    expect(a.core).toBe(a.seri_item_id);
    expect((await serial(a.seri_item_id))?.item_id).toBe(await itemOf('K23-MAY-A'));
  });

  it('nhập đè đổi số lượng 3 → 1 trên thẻ có mặt hàng: đăng ký đơn vị', async () => {
    expect((await call(ctx, 'POST', '/api/v1/assets', the('K23-04', { sku: 'K23-MAY-A', quantity: 3 }))).status).toBe(201);
    const r = await call(ctx, 'POST', '/api/v1/assets/import', { assets: [the('K23-04', { quantity: 1 })] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data).toMatchObject({ updated: 1, errors: [] });
    const a = await card('K23-04');
    expect(a.core).toBe(a.seri_item_id);
    expect(await serial(a.seri_item_id)).toBeDefined();
  });

  it('xoá thẻ: thẻ đi, dòng lõi ở lại (item_serials không xoá — ADR-0017 D5)', async () => {
    expect((await call(ctx, 'POST', '/api/v1/assets', the('K23-05', { sku: 'K23-MAY-A' }))).status).toBe(201);
    const id = (await card('K23-05')).seri_item_id;
    expect((await call(ctx, 'DELETE', '/api/v1/assets/K23-05')).status).toBe(200);
    expect(await serial(id)).toBeDefined();
  });
});
