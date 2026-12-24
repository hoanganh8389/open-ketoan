// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — test tích hợp chốt 23/12 mục 3, 4a, 6b-A, 6c-A (đóng góp)
/**
 * Chốt 23/12 (Võ Hoàng):
 * - mục 3: đơn online tìm theo cả tên / mã hàng trên dòng đơn (máy bán `GET /online-orders?q=`, BH30 `GET /online-orders/browse?q=`);
 * - mục 4a: bootstrap máy bán trả `serverNow` (giờ máy chủ, ISO) để máy phát hiện lệch giờ;
 * - mục 6b-A: chốt ca nhận đếm tiền theo mệnh giá `cashCount` + `cashOther`, lệch với `countedCash` → 400 VALIDATION_ERROR (reason POS_CASH_COUNT_MISMATCH); biên bản lưu đếm;
 * - mục 6c-A: cảnh báo phiếu tồn đọng khi chốt (không chặn): đơn online còn mở, yêu cầu / khiếu nại chưa xong, phiếu chuyển kho chờ nhận,
 *   đề nghị điều chuyển về chi nhánh chờ duyệt nhận.
 */
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const DN = fileURLToPath(new URL('../../../modules/de-nghi-dieu-chuyen/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(DN, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const DN_READS = ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.stock_on_hand', 'bizcity_read.partners', 'bizcity_read.lot_on_hand'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type Warn = { kind: string; count: number; message: string };

describe.skipIf(!HAS)('Chốt 23/12 — đơn online tìm theo hàng, giờ máy chủ, chốt ca đếm mệnh giá + phiếu tồn đọng', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let botKey = '';
  let shiftId = '';
  let k = 0;
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const get = (url: string) => app.inject({ method: 'GET', url, headers: auth() });
  const post = (url: string, payload: unknown, headers: Record<string, string> = auth()) =>
    app.inject({ method: 'POST', url, payload: payload as never, headers: { ...headers, 'idempotency-key': `pos-23-12-${++k}-${Date.now()}` } });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300);
    return r.json().data;
  };
  const bot = (ref: string, lines: { sku: string; name: string }[]) => post(`${M}/online/bot/orders`, {
    branch: 'CN01', externalRef: ref, source: 'FB', customerName: `Khách ${ref}`, phone: '0900002312', address: '5 Trần Phú', note: '', messages: [], shipFee: 0,
    lines: lines.map((l) => ({ ...l, unitName: 'Cái', qty: 1, price: 10_000 })),
  }, { 'x-api-key': botKey });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('de-nghi-dieu-chuyen', path.join(DN, 'migrations'), { reads: DN_READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:pos-23-12', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'), level = 'shop'
               WHERE tenant_id = ${tenantId} AND code = 'CH02'`.execute(db);
    for (const [code, branchCode] of [['CN01-K1', 'CN01'], ['CH02-K1', 'CH02']] as const) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name: `Kho ${branchCode}`, isDefault: true })).status).toBe(201);
    }
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA01', name: 'Sữa 01', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA01', { taxOutCode: 'KCT' })).status).toBe(200);
    await nhapTon(ctx, 'CH02', [['SUA01', 10, 'Hộp']], '2026-10-01', 'NHAP-2312-CH02', 'CH02-K1');
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'Chốt 23/12' })).status).toBeLessThan(300);
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 2312', scopes: ['pos:online'] })).body.data.key;
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('mục 4a — bootstrap trả serverNow (ISO, sát giờ máy chủ)', async () => {
    const d = ok<{ serverNow: string }>(await get(`${M}/bootstrap?branch=CN01`));
    expect(d.serverNow).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Math.abs(Date.parse(d.serverNow) - Date.now())).toBeLessThan(10_000);
  });

  it('mục 3 — tìm đơn online theo tên / mã hàng (máy bán + BH30), vẫn tìm theo mã đơn / SĐT / tên khách', async () => {
    const a = ok<{ code: string }>(await bot('FB-2312-1', [{ sku: 'SUA400', name: 'Sữa bột 400g' }])).code;
    const b = ok<{ code: string }>(await bot('FB-2312-2', [{ sku: 'CAM01', name: 'Cam sành' }, { sku: 'OT02', name: 'Ớt chỉ thiên' }])).code;
    const pos = async (q: string) => ok<{ code: string }[]>(await get(`${M}/online-orders?branch=CN01&status=any&q=${encodeURIComponent(q)}`)).map((o) => o.code).sort();
    const bh30 = async (q: string) => ok<{ code: string }[]>(await get(`${M}/online-orders/browse?from=${TODAY}&to=${TODAY}&q=${encodeURIComponent(q)}`)).map((o) => o.code).sort();
    expect(await pos('sua400')).toEqual([a]);
    expect(await pos('cam sành')).toEqual([b]);
    expect(await pos('thiên')).toEqual([b]);
    expect(await pos('Khách FB-2312')).toEqual([a, b].sort());
    expect(await pos('khong-co-hang-nay')).toEqual([]);
    expect(await bh30('OT02')).toEqual([b]);
    expect(await bh30('bột')).toEqual([a]);
    expect(await bh30(b)).toEqual([b]);
  });

  it('mục 6c-A — ca đang mở cảnh báo đơn online mở, yêu cầu chưa xong, chuyển kho chờ nhận, đề nghị chờ duyệt nhận (không chặn)', async () => {
    shiftId = ok<{ id: string }>(await post(`${M}/shifts/open`, { openingCash: 500_000, branchCode: 'CN01' })).id;
    // Một yêu cầu đơn online: đơn đang giao, bot xin huỷ → yêu cầu chờ shop.
    const list = ok<{ id: string; code: string }[]>(await get(`${M}/online-orders?branch=CN01&status=any&q=FB-2312-1`));
    const o = list[0]!;
    ok(await post(`${M}/online-orders/${o.id}/status`, { to: 'confirmed' }));
    ok(await post(`${M}/online-orders/${o.id}/status`, { to: 'shipping' }));
    expect(ok<{ applied: boolean }>(await post(`${M}/online/bot/orders/${o.code}/cancel`, { eventId: 'ev-2312-can', reason: 'Khách đổi ý' }, { 'x-api-key': botKey })).applied).toBe(false);
    // Phiếu chuyển kho CH02 → CN01 đã xuất (chờ CN01 nhận) + đề nghị điều chuyển CH02 → CN01 chờ duyệt.
    const tr = await call<{ data: { status: string } }>(ctx, 'POST', '/api/v1/kho/transfers', {
      docDate: TODAY, fromBranchCode: 'CH02', fromWarehouse: 'CH02-K1', toBranchCode: 'CN01', toWarehouse: 'CN01-K1',
      lines: [{ lineKey: 'a', sku: 'SUA01', name: 'Sữa 01', unit: 'Hộp', qty: 1 }],
    });
    expect([200, 201], JSON.stringify(tr.body)).toContain(tr.status);
    expect(tr.body.data.status).toBe('shipped');
    const dn = ok<{ status: string }>(await post('/api/v1/m/de-nghi-dieu-chuyen/phieu', { branchCode: 'CH02', toBranchCode: 'CN01', note: 'Chuyển về CN01', source: 'pos', lines: [{ sku: 'SUA01', qty: 2 }] }));
    expect(dn.status).toBe('pending');

    const cur = ok<{ warnings: Warn[] }>(await get(`${M}/shifts/current?branch=CN01`));
    const by = Object.fromEntries(cur.warnings.map((w) => [w.kind, w]));
    expect(by.online_open).toMatchObject({ count: 2 });
    expect(by.online_requests).toMatchObject({ count: 1 });
    expect(by.transfer_receive_pending).toMatchObject({ count: 1 });
    expect(by.transfer_request_pending).toMatchObject({ count: 1 });
    for (const w of cur.warnings) expect(w.message).toContain(String(w.count));
    // Chi nhánh khác (CH02) không có ca mở → null, không đọc phiếu tồn đọng.
    expect(ok(await get(`${M}/shifts/current?branch=CH02`))).toBeNull();
  });

  it('mục 6b-A — đếm theo mệnh giá lệch tiền đếm → 400 VALIDATION_ERROR reason POS_CASH_COUNT_MISMATCH (lỗi kiểm dữ liệu của module = 400); đúng thì chốt, biên bản lưu đếm + cảnh báo', async () => {
    const bad = await post(`${M}/shifts/close`, { shiftId, countedCash: 500_000, cashCount: [{ denom: 200_000, qty: 2 }, { denom: 50_000, qty: 1 }], cashOther: 0 });
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.code).toBe('VALIDATION_ERROR');
    expect(bad.json().error.details.reason).toBe('POS_CASH_COUNT_MISMATCH');
    expect((await post(`${M}/shifts/close`, { shiftId, countedCash: 1, cashCount: [{ denom: 0, qty: 1 }] })).statusCode).toBe(400);
    expect((await post(`${M}/shifts/close`, { shiftId, countedCash: 1, cashCount: Array.from({ length: 21 }, (_, i) => ({ denom: i + 1, qty: 0 })) })).statusCode).toBe(400);
    const r = ok<{ countedCash: number; difference: number; cashCount: { denom: number; qty: number }[]; cashOther: number; warnings: Warn[] }>(
      await post(`${M}/shifts/close`, { shiftId, countedCash: 500_500, cashCount: [{ denom: 200_000, qty: 2 }, { denom: 50_000, qty: 2 }, { denom: 10_000, qty: 0 }], cashOther: 500 }));
    expect(r).toMatchObject({ countedCash: 500_500, difference: 500, cashOther: 500, cashCount: [{ denom: 200_000, qty: 2 }, { denom: 50_000, qty: 2 }] });
    expect(r.warnings.map((w) => w.kind).sort()).toEqual(['online_open', 'online_requests', 'transfer_receive_pending', 'transfer_request_pending']);
    const saved = (await sql<{ report: { cashCount?: unknown; cashOther?: number } }>`SELECT report FROM mod_pos.shifts WHERE shift_id = ${shiftId}`.execute(db)).rows[0]!.report;
    expect(saved).toMatchObject({ cashOther: 500, cashCount: [{ denom: 200_000, qty: 2 }, { denom: 50_000, qty: 2 }] });
  });

  it('chốt ca không gửi cashCount vẫn như cũ (không có cashCount trong biên bản)', async () => {
    const id = ok<{ id: string }>(await post(`${M}/shifts/open`, { openingCash: 0, branchCode: 'CN01' })).id;
    const r = ok<Record<string, unknown>>(await post(`${M}/shifts/close`, { shiftId: id, countedCash: 0 }));
    expect(r).toMatchObject({ countedCash: 0, difference: 0 });
    expect(r.cashCount).toBeUndefined();
  });

  it('thu ngân chỉ có quyền bán (vé máy bán pos:sell, không xem hàng việc / đề nghị điều chuyển): ca vẫn đọc được, bỏ hai cảnh báo phiếu phân hệ khác', async () => {
    const SECRET = 'kiem-thu-pos-23-12';
    const old = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    try {
      const now = Math.floor(Date.now() / 1000);
      const body = Buffer.from(JSON.stringify({ email: 'thu-ngan-2312@example.test', name: 'Thu ngân 2312', tenant: ctx.tenantCode, perms: ['pos:sell'], iat: now, exp: now + 60 })).toString('base64url');
      const sso = await app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: { ticket: `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}` } });
      expect(sso.statusCode, sso.body).toBe(200);
      const token = sso.json().data.token as string;
      const id = ok<{ id: string }>(await post(`${M}/shifts/open`, { openingCash: 0, branchCode: 'CN01' })).id;
      const cur = await app.inject({ method: 'GET', url: `${M}/shifts/current?branch=CN01`, headers: { authorization: `Bearer ${token}` } });
      expect(cur.statusCode, cur.body).toBe(200);
      const kinds = (cur.json().data.warnings as Warn[]).map((w) => w.kind);
      expect(kinds).toContain('online_open');
      expect(kinds).not.toContain('transfer_receive_pending');
      expect(kinds).not.toContain('transfer_request_pending');
      ok(await post(`${M}/shifts/close`, { shiftId: id, countedCash: 0 }));
    } finally {
      (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = old;
    }
  });
});
