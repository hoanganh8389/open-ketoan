// [2026-12-07 06:45 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-099 B8 (13): phạm vi chi nhánh ở máy chủ cho promo/report/orders + promo/limits/log (đóng góp)
/**
 * NT-BH-099 B8 (13) — hai API BH18 trả số theo phạm vi quyền người xem (cùng ctx.branchScope / customerFilter của promo-control, promo-cost, gift-settlement).
 * Cơ cấu: PT (chi nhánh Phú Thọ) → CN01; MN (Miền Nam) → CN02. Công tắc bizcity.authz.branch_scope = on.
 *   - Quản trị: chủ đơn vị (ctx.token) — không giới hạn.
 *   - "qlpt": Nhân viên + vai trò "Quản lý chi nhánh PT" (Cho pos:report, catalog:read) gán TẠI nút PT (cây con) → phạm vi CN01 (+ PT).
 * Chương trình KM099: lượt dùng CN01 (2 quà, 1 SL giảm) và CN02 (5 quà, 3 SL giảm); hạn mức tổng 100 quà.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = { status: number; body: any };
const ok = (r: R) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };

describe.skipIf(!HAS)('NT-BH-099 B8 (13) — BH18 phạm vi chi nhánh ở máy chủ', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tokPt = '';
  const raw = (url: string, token: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${token}` } });
  const get = async (url: string, token: string) => {
    const r = await raw(url, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data;
  };
  const cam = async (url: string, token: string) => {
    const r = await raw(url, token);
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('BRANCH_OUT_OF_SCOPE');
  };
  const orders = async (q: string, token: string) =>
    ((await get(`/promo/report/orders?key=KM099&from=${TODAY}&to=${TODAY}${q}`, token)) as { branch: string; code: string }[]).map((x) => `${x.branch}:${x.code}`).sort();
  type Limits = { items: { key: string; used: { total: { gift: number; discountQty: number }; shops: { branch: string; gift: number }[] } }[]; groups: { code: string; shops: { code: string }[] }[] };

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-099', trx as never); });
    app = await buildApp();
    ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' }));
    for (const [code, name] of [['PT', 'Chi nhánh Phú Thọ'], ['MN', 'Miền Nam']]) ok(await call(ctx, 'POST', '/api/v1/co-cau/units', { code, name, parentCode: '' }));
    ok(await call(ctx, 'PATCH', '/api/v1/co-cau/units/CN01', { parentCode: 'PT' }));
    ok(await call(ctx, 'PATCH', '/api/v1/co-cau/units/CN02', { parentCode: 'MN' }));
    const nid: Record<string, string> = {};
    for (const v of ok(await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/vung'))) nid[v.code] = String(v.id);

    const u = ok(await call(ctx, 'POST', '/api/v1/users', { email: 'qlpt@nt-bh-099.local', fullName: 'Quản lý PT', role: 'staff', password: 'Pt099@12345' }));
    const role = ok(await call(ctx, 'POST', '/api/v1/roles', { code: 'ql_pt_099', label: 'Quản lý chi nhánh PT', kind: 'job', baseRole: 'staff', reason: 'NT-BH-099' }));
    for (const p of ['pos:report', 'catalog:read']) ok(await call(ctx, 'POST', `/api/v1/roles/${role.id}/rules`, { permission: p, effect: 'allow', reason: 'NT-BH-099' }));
    ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'org_unit', scopeId: nid.PT, reason: 'Gán tại PT' }));
    ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (NT-BH-099)' }));
    tokPt = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'qlpt@nt-bh-099.local', password: 'Pt099@12345' } })).json().data.token;

    const use = (branch: string, ref: string, gift: number, dq: number) => sql`
      INSERT INTO mod_pos.promo_uses (tenant_id, policy_key, branch_code, source, ref_id, ref_code, business_date, discount, gift_qty, gift_base_qty, discount_qty)
      VALUES (${tenantId}, 'KM099', ${branch}, 'pos', ${ref}, ${ref}, ${TODAY}, 10000, ${gift}, ${gift}, ${dq})`.execute(db);
    await use('CN01', 'HD099-1', 2, 1);
    await use('CN02', 'HD099-2', 5, 3);
    await sql`INSERT INTO mod_pos.promo_limits (tenant_id, policy_key, branch_code, gift_max, updated_by) VALUES (${tenantId}, 'KM099', '@tong', 100, 'test')`.execute(db);
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('người giới hạn: phạm vi = cây con PT (CN01), không có CN02', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/quyen-chi-nhanh', headers: { authorization: `Bearer ${tokPt}` } });
    expect(r.json().data.branches).toContain('CN01');
    expect(r.json().data.branches).not.toContain('CN02');
  });

  it('orders — quản trị: chọn từng cửa hàng; "Tất cả" (không gửi cửa hàng) = mọi cửa hàng; tham số cũ branch vẫn chạy', async () => {
    expect(await orders('&branchCodes=CN01', ctx.token)).toEqual(['CN01:HD099-1']);
    expect(await orders('&branchCodes=CN02', ctx.token)).toEqual(['CN02:HD099-2']);
    expect(await orders('&branchCodes=CN01,CN02', ctx.token)).toEqual(['CN01:HD099-1', 'CN02:HD099-2']);
    expect(await orders('', ctx.token)).toEqual(['CN01:HD099-1', 'CN02:HD099-2']);
    expect(await orders('&branch=CN02', ctx.token)).toEqual(['CN02:HD099-2']);
  });

  it('orders — người giới hạn PT: CN01 thấy; "Tất cả" chỉ CN01; xin CN02 (ngoài phạm vi) → 403 như promo-control; tham số cũ branch=CN02 → rỗng', async () => {
    expect(await orders('&branchCodes=CN01', tokPt)).toEqual(['CN01:HD099-1']);
    expect(await orders('', tokPt)).toEqual(['CN01:HD099-1']);
    await cam(`/promo/report/orders?key=KM099&from=${TODAY}&to=${TODAY}&branchCodes=CN02`, tokPt);
    await cam(`/promo/report/orders?key=KM099&from=${TODAY}&to=${TODAY}&branchCodes=CN01,CN02`, tokPt);
    await cam(`/reports/promo-control?branchCodes=CN02`, tokPt);
    expect(await orders('&branch=CN02', tokPt)).toEqual([]);
    expect(await orders('&branch=CN01', tokPt)).toEqual(['CN01:HD099-1']);
  });

  it('limits/log — quản trị: đủ hai cửa hàng, hai nhóm chi nhánh', async () => {
    const d = (await get('/promo/limits/log?key=KM099', ctx.token)) as Limits;
    const it0 = d.items.find((x) => x.key === 'KM099')!;
    expect(it0.used.shops.map((s) => s.branch).sort()).toEqual(['CN01', 'CN02']);
    expect(it0.used.total).toEqual({ gift: 7, discountQty: 4 });
    expect(d.groups.map((g) => g.code)).toEqual(['MN', 'PT']);
    const all = (await get('/promo/limits/log', ctx.token)) as Limits;
    expect(all.items.map((x) => x.key)).toContain('KM099');
    const cn02 = (await get('/promo/limits/log?key=KM099&branchCodes=CN02', ctx.token)) as Limits;
    expect(cn02.items[0]!.used.shops.map((s) => s.branch)).toEqual(['CN02']);
  });

  it('limits/log — người giới hạn PT: chỉ cửa hàng CN01, nhóm PT; tổng chương trình giữ nguyên (so với hạn mức tổng)', async () => {
    const d = (await get('/promo/limits/log?key=KM099', tokPt)) as Limits;
    const it0 = d.items.find((x) => x.key === 'KM099')!;
    expect(it0.used.shops.map((s) => s.branch)).toEqual(['CN01']);
    expect(it0.used.total).toEqual({ gift: 7, discountQty: 4 });
    expect(d.groups).toEqual([expect.objectContaining({ code: 'PT', shops: [expect.objectContaining({ code: 'CN01' })] })]);
    const g = (await get('/promo/limits/log?only=groups', tokPt)) as Limits;
    expect(g.groups.map((x) => x.code)).toEqual(['PT']);
    expect(JSON.stringify(d)).not.toContain('CN02');
    await cam('/promo/limits/log?key=KM099&branchCodes=CN02', tokPt);
  });
});
