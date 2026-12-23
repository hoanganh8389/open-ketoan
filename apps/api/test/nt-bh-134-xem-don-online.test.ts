// [2026-12-21 05:00 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-134 màn BH30 Đơn online ở kế toán (đóng góp)
/**
 * NT-BH-134 — BH30 Đơn online ở kế toán (Hoàng chốt 21/12):
 * - xem đơn online MỌI cửa hàng (máy bán chỉ thấy cửa hàng mình), lọc ngày / cửa hàng / trạng thái / nguồn / tìm; đếm theo trạng thái và cửa hàng;
 * - đối chiếu danh sách mã bên bot gửi về (mã OL hoặc mã bên bot) → có (cửa hàng, trạng thái) / không có;
 * - người bị giới hạn chi nhánh chỉ thấy cửa hàng trong phạm vi; chỉ đọc; công tắc Đơn online tắt → 403.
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
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type Item = { id: string; code: string; branchCode: string; source: string; externalRef: string; status: string; itemCount: number; goodsTotal: number; orderCode: string | null };
type Meta = { total: number; listed: number; byStatus: Record<string, number>; byBranch: Record<string, number>; sources: string[] };
type Rec = { items: { ref: string; found: boolean; outOfScope?: boolean; code?: string; branchCode?: string; status?: string }[]; summary: { asked: number; found: number; missing: string[]; byBranch: Record<string, number> } };

describe.skipIf(!HAS)('NT-BH-134 — BH30 Đơn online ở kế toán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let tokPt = '';
  let k = 0;
  const codes: Record<string, string> = {};
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = { authorization: `Bearer ${ctx.token}` }) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { ...headers, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-134-${++k}-${Date.now()}` }) },
  });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };
  const browse = async (q: string, token = ctx.token) => {
    const r = await app.inject({ method: 'GET', url: `${M}/online-orders/browse?${q}`, headers: { authorization: `Bearer ${token}` } });
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json() as { data: Item[]; meta: Meta };
    return { items: j.data, meta: j.meta };
  };
  const reconcile = (refs: string[], token = ctx.token, branch?: string) => req('POST', `${M}/online-orders/reconcile`, { refs }, { authorization: `Bearer ${token}`, ...(branch ? { 'x-chi-nhanh': branch } : {}) });
  const bot = (ref: string, branch: string, source: string, phone: string, qty = 2, price = 50_000) => req('POST', `${M}/online/bot/orders`, {
    branch, externalRef: ref, source, customerName: `Khách ${ref}`, phone, address: '5 Trần Phú', note: '', messages: [], shipFee: 20_000,
    lines: [{ sku: 'SUA400', name: 'Sữa 400g', unitName: 'Hộp', qty, price }],
  }, { 'x-api-key': botKey });

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-134', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 134', scopes: ['pos:online'] })).body.data.key;
    // Người bị giới hạn chi nhánh: vai trò có pos:report gán tại vùng PT (chỉ chứa CN01).
    for (const [code, name] of [['PT', 'Chi nhánh Phú Thọ'], ['MN', 'Miền Nam']]) expect((await call(ctx, 'POST', '/api/v1/co-cau/units', { code, name, parentCode: '' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CN01', { parentCode: 'PT' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CH02', { parentCode: 'MN' })).status).toBeLessThan(300);
    const nid: Record<string, string> = {};
    for (const v of (await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/vung')).body.data as { code: string; id: string }[]) nid[v.code] = String(v.id);
    const u = (await call(ctx, 'POST', '/api/v1/users', { email: 'qlpt@nt-bh-134.local', fullName: 'Quản lý PT', role: 'staff', password: 'Pt134@12345' })).body.data;
    const role = (await call(ctx, 'POST', '/api/v1/roles', { code: 'ql_pt_134', label: 'Quản lý chi nhánh PT', kind: 'job', baseRole: 'staff', reason: 'NT-BH-134' })).body.data;
    expect((await call(ctx, 'POST', `/api/v1/roles/${role.id}/rules`, { permission: 'pos:report', effect: 'allow', reason: 'NT-BH-134' })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'org_unit', scopeId: nid.PT, reason: 'Gán tại PT' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (NT-BH-134)' })).status).toBeLessThan(300);
    tokPt = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'qlpt@nt-bh-134.local', password: 'Pt134@12345' } })).json().data.token;
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('T1 — công tắc Đơn online tắt: hai API 403 POS_ONLINE_OFF', async () => {
    const r = await app.inject({ method: 'GET', url: `${M}/online-orders/browse`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('POS_ONLINE_OFF');
    expect((await reconcile(['OL1'])).statusCode).toBe(403);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-134' })).status).toBeLessThan(300);
  });

  it('T2 — quản trị thấy đủ mọi cửa hàng: 5 đơn CN01 + 3 đơn CH02, huỷ 1 → đếm theo trạng thái / cửa hàng, lọc đang mở / cửa hàng / nguồn', async () => {
    for (let i = 1; i <= 5; i++) codes[`FB-134-${i}`] = ok<{ code: string }>(await bot(`FB-134-${i}`, 'CN01', 'FB', `090000013${i}`)).code;
    for (let i = 6; i <= 8; i++) codes[`ZL-134-${i}`] = ok<{ code: string }>(await bot(`ZL-134-${i}`, 'CH02', 'ZALO', `090000013${i}`, 1, 120_000)).code;
    const cancelled = codes['ZL-134-8']!;
    ok(await req('POST', `${M}/online-orders/${cancelled}/cancel`, { kind: 'customer', reason: 'Khách đổi ý' }));

    const all = await browse(`from=${TODAY}&to=${TODAY}`);
    expect(all.meta).toMatchObject({ total: 8, listed: 8, byBranch: { CN01: 5, CH02: 3 }, sources: ['FB', 'ZALO'] });
    expect(all.meta.byStatus).toMatchObject({ new: 7, cancelled: 1, done: 0 });
    expect(all.items).toHaveLength(8);
    expect(all.items.find((o) => o.code === codes['FB-134-1'])).toMatchObject({ branchCode: 'CN01', source: 'FB', externalRef: 'FB-134-1', itemCount: 1, goodsTotal: 100_000 });

    const open = await browse(`from=${TODAY}&to=${TODAY}&status=open`);
    expect(open.items).toHaveLength(7);
    expect(open.meta).toMatchObject({ total: 8, listed: 7, byBranch: { CN01: 5, CH02: 2 } });
    expect((await browse(`status=cancelled`)).items.map((o) => o.code)).toEqual([cancelled]);
    expect((await browse(`branchCodes=CH02`)).items).toHaveLength(3);
    expect((await browse(`branchCodes=CN01,CH02&status=open`)).items).toHaveLength(7);
    expect((await browse(`source=ZALO`)).items.map((o) => o.branchCode)).toEqual(['CH02', 'CH02', 'CH02']);
  });

  it('T3 — người giới hạn vùng PT chỉ thấy CN01; xin CH02 / mở đơn CH02 → 403; đối chiếu mã CH02 → ngoài phạm vi', async () => {
    const d = await browse(`from=${TODAY}&to=${TODAY}`, tokPt);
    expect(d.items).toHaveLength(5);
    expect(d.meta.byBranch).toEqual({ CN01: 5 });
    const r = await app.inject({ method: 'GET', url: `${M}/online-orders/browse?branchCodes=CH02`, headers: { authorization: `Bearer ${tokPt}` } });
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('BRANCH_OUT_OF_SCOPE');
    expect((await browse(`branchCodes=CN01`, tokPt)).items).toHaveLength(5);
    const mine = await app.inject({ method: 'GET', url: `${M}/online-orders/browse/${codes['FB-134-1']}`, headers: { authorization: `Bearer ${tokPt}` } });
    expect(mine.statusCode, mine.body).toBe(200);
    const v = await app.inject({ method: 'GET', url: `${M}/online-orders/browse/${codes['ZL-134-6']}`, headers: { authorization: `Bearer ${tokPt}` } });
    expect(v.statusCode, v.body).toBe(403);
    // Màn gửi chi nhánh đang làm ở header x-chi-nhanh (apps/web/src/lib/api.ts) — lõi cộng quyền tại chi nhánh đó cho lệnh POST.
    const rec = ok<Rec>(await reconcile([codes['FB-134-1']!, codes['ZL-134-6']!], tokPt, 'CN01'));
    expect(rec.items.map((i) => [i.found, i.outOfScope ?? false, i.branchCode ?? null])).toEqual([[true, false, 'CN01'], [true, true, null]]);
  });

  it('T4 — đối chiếu 10 mã: 8 có (mã OL lẫn mã bên bot), 1 mã OL sai, 1 mã bot sai; mã lặp tính một lần', async () => {
    const refs = [codes['FB-134-1']!, codes['FB-134-2']!, 'FB-134-3', 'FB-134-4', 'FB-134-5', codes['ZL-134-6']!, 'ZL-134-7', 'ZL-134-8', 'OL000000XXXX', 'FB-KHONG-CO', 'FB-134-3'];
    const rec = ok<Rec>(await reconcile(refs));
    expect(rec.summary).toMatchObject({ asked: 10, found: 8, missing: ['OL000000XXXX', 'FB-KHONG-CO'], byBranch: { CN01: 5, CH02: 3 } });
    expect(rec.items.find((i) => i.ref === 'ZL-134-8')).toMatchObject({ found: true, code: codes['ZL-134-8'], branchCode: 'CH02', status: 'cancelled' });
    expect((await reconcile([])).statusCode).toBe(400);
  });

  it('T5 — tìm theo SĐT, mã bên bot, mã OL', async () => {
    expect((await browse(`q=0900000132`)).items.map((o) => o.externalRef)).toEqual(['FB-134-2']);
    expect((await browse(`q=ZL-134-7`)).items.map((o) => o.code)).toEqual([codes['ZL-134-7']]);
    expect((await browse(`q=${codes['FB-134-4']}`)).items.map((o) => o.externalRef)).toEqual(['FB-134-4']);
  });

  it('T6 — đơn Hoàn tất mang mã hoá đơn máy bán; chi tiết có dòng hàng, nhật ký', async () => {
    await sql`UPDATE mod_pos.online_orders SET status = 'done', order_code = 'HD-134-1' WHERE code = ${codes['FB-134-5']!}`.execute(db);
    expect((await browse(`status=done`)).items.map((o) => [o.code, o.orderCode])).toEqual([[codes['FB-134-5'], 'HD-134-1']]);
    const v = ok<{ code: string; orderCode: string; lines: unknown[]; events: { kind: string }[]; goodsTotal: number }>(await req('GET', `${M}/online-orders/browse/${codes['ZL-134-8']}`));
    expect(v).toMatchObject({ code: codes['ZL-134-8'], goodsTotal: 120_000 });
    expect(v.lines).toHaveLength(1);
    expect(v.events.length).toBeGreaterThanOrEqual(2);
  });

  it('T8 — khoảng ngày quá 31 ngày / từ sau đến → 400', async () => {
    const long = await app.inject({ method: 'GET', url: `${M}/online-orders/browse?from=2026-11-01&to=2026-12-15`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(long.statusCode, long.body).toBe(400);
    const rev = await app.inject({ method: 'GET', url: `${M}/online-orders/browse?from=2026-12-15&to=2026-12-01`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(rev.statusCode).toBe(400);
  });
});
