// [2026-12-21 10:08 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-135 tham số chi nhánh của BH28 và danh sách đơn online (đóng góp)
/**
 * NT-BH-135 — tài khoản bị giới hạn chi nhánh (vai trò gán tại vùng, công tắc bizcity.authz.branch_scope bật) mở BH28 và danh sách đơn online:
 * lõi chỉ cộng quyền tại chi nhánh khi lệnh đọc mang tham số tên branchCodes / branchCode (THAM_SO_CHI_NHANH). Trước đây hai lệnh chỉ nhận `branch`
 * → 403 "Bạn không có quyền truy cập chức năng này" dù chi nhánh trong phạm vi. Nay nhận thêm tên lõi hiểu, giữ `branch` cho máy bán đang chạy,
 * chi nhánh ngoài phạm vi → 403 BRANCH_OUT_OF_SCOPE (branchOf).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';

type Suggest = { rows: { branch: string }[]; byHorizon: { hours: number; orders: number }[] };

describe.skipIf(!HAS)('NT-BH-135 — tham số chi nhánh của BH28 và danh sách đơn online', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let tokQl = '';
  let tokNv = '';
  let k = 0;
  const get = (url: string, token: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${token}` } });
  const ok = async <T,>(url: string, token: string) => {
    const r = await get(url, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as T;
  };
  const cam = async (url: string, token: string) => {
    const r = await get(url, token);
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('BRANCH_OUT_OF_SCOPE');
  };
  const bot = (ref: string, branch: string) => app.inject({
    method: 'POST', url: `${M}/online/bot/orders`,
    headers: { 'x-api-key': botKey, 'idempotency-key': `nt-bh-135-${++k}-${Date.now()}` },
    payload: { branch, externalRef: ref, source: 'FB', customerName: 'Khách', phone: '0900000135', address: '', note: '', messages: [], lines: [{ sku: 'SUA400', name: 'Sữa 400g', unitName: 'Hộp', qty: 1, price: 50_000 }] },
  });
  const login = async (email: string, password: string) =>
    (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password } })).json().data.token as string;

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-135', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 135', scopes: ['pos:online'] })).body.data.key;
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-135' })).status).toBeLessThan(300);
    for (const [ref, branch] of [['FB-135-1', 'CN01'], ['FB-135-2', 'CN01'], ['FB-135-3', 'CH02']] as const) expect((await bot(ref, branch)).statusCode).toBeLessThan(300);
    // Vùng PT chỉ chứa CN01; CH02 thuộc vùng MN.
    for (const [code, name] of [['PT', 'Chi nhánh Phú Thọ'], ['MN', 'Miền Nam']]) expect((await call(ctx, 'POST', '/api/v1/co-cau/units', { code, name, parentCode: '' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CN01', { parentCode: 'PT' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CH02', { parentCode: 'MN' })).status).toBeLessThan(300);
    const nid: Record<string, string> = {};
    for (const v of (await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/vung')).body.data as { code: string; id: string }[]) nid[v.code] = String(v.id);
    for (const [email, code, perm] of [['ql@nt-bh-135.local', 'ql_pt_135', 'pos:report'], ['nv@nt-bh-135.local', 'nv_pt_135', 'pos:sell']] as const) {
      const u = (await call(ctx, 'POST', '/api/v1/users', { email, fullName: code, role: 'staff', password: 'Pt135@12345' })).body.data;
      const role = (await call(ctx, 'POST', '/api/v1/roles', { code, label: code, kind: 'job', baseRole: 'staff', reason: 'NT-BH-135' })).body.data;
      expect((await call(ctx, 'POST', `/api/v1/roles/${role.id}/rules`, { permission: perm, effect: 'allow', reason: 'NT-BH-135' })).status).toBeLessThan(300);
      expect((await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'org_unit', scopeId: nid.PT, reason: 'Gán tại PT' })).status).toBeLessThan(300);
    }
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (NT-BH-135)' })).status).toBeLessThan(300);
    tokQl = await login('ql@nt-bh-135.local', 'Pt135@12345');
    tokNv = await login('nv@nt-bh-135.local', 'Pt135@12345');
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('T1 — BH28, quản lý vùng PT (pos:report): không chọn = cả phạm vi (chỉ CN01); branchCodes=CN01 / branch=CN01 chạy; CH02 → 403 BRANCH_OUT_OF_SCOPE', async () => {
    const all = await ok<Suggest>('/transfer-suggest?hours=3', tokQl);
    expect(all.rows.every((r) => r.branch === 'CN01')).toBe(true);
    expect(all.byHorizon[0]).toMatchObject({ hours: 3, orders: 2 });
    expect((await ok<Suggest>('/transfer-suggest?hours=3&branchCodes=CN01', tokQl)).byHorizon[0]!.orders).toBe(2);
    expect((await ok<Suggest>('/transfer-suggest?hours=3&branch=CN01', tokQl)).byHorizon[0]!.orders).toBe(2);
    await cam('/transfer-suggest?hours=3&branchCodes=CH02', tokQl);
    await cam('/transfer-suggest?hours=3&branch=CH02', tokQl);
  });

  it('T2 — BH28, quản trị (không giới hạn): mọi cửa hàng; branchCodes nhiều mã; branch cũ vẫn chạy', async () => {
    expect((await ok<Suggest>('/transfer-suggest?hours=3', ctx.token)).byHorizon[0]!.orders).toBe(3);
    expect((await ok<Suggest>('/transfer-suggest?hours=3&branchCodes=CN01,CH02', ctx.token)).byHorizon[0]!.orders).toBe(3);
    expect((await ok<Suggest>('/transfer-suggest?hours=3&branchCodes=CH02', ctx.token)).byHorizon[0]!.orders).toBe(1);
    expect((await ok<Suggest>('/transfer-suggest?hours=3&branch=CH02', ctx.token)).byHorizon[0]!.orders).toBe(1);
  });

  it('T3 — danh sách đơn online, nhân viên vùng PT (pos:sell): branchCode=CN01 / branch=CN01 / không gửi → đơn CN01; CH02 → 403', async () => {
    const codes = (rows: { externalRef: string }[]) => rows.map((o) => o.externalRef).sort();
    expect(codes(await ok('/online-orders?branchCode=CN01&status=any', tokNv))).toEqual(['FB-135-1', 'FB-135-2']);
    expect(codes(await ok('/online-orders?branch=CN01&status=any', tokNv))).toEqual(['FB-135-1', 'FB-135-2']);
    expect(codes(await ok('/online-orders?status=any', tokNv))).toEqual(['FB-135-1', 'FB-135-2']);
    await cam('/online-orders?branchCode=CH02&status=any', tokNv);
    await cam('/online-orders?branch=CH02&status=any', tokNv);
  });

  it('T4 — danh sách đơn online, quản trị: branch cũ và branchCode đều chạy', async () => {
    expect((await ok<unknown[]>('/online-orders?branch=CH02&status=any', ctx.token))).toHaveLength(1);
    expect((await ok<unknown[]>('/online-orders?branchCode=CH02&status=any', ctx.token))).toHaveLength(1);
  });
});
