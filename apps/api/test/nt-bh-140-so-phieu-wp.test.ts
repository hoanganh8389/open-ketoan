// [2026-12-24 01:50 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-140: kế toán nhận nguyên số phiếu WordPress cấp, nâng sàn bộ đếm (đóng góp)
/**
 * NT-BH-140 — shop nguồn `local` (tgs_pos G5): WordPress cấp số {shop}BT{5 số}; đơn đến qua hộp thư đi của cầu nối (G6) ở
 * POST /api/v1/m/pos/orders với `codeSource: 'wp'`, `reservedCode` = số WP, `offlineCreatedAt`. Kế toán nhận nguyên số, idempotent theo
 * id đơn, trùng số với id khác → 409 POS_CODE_TAKEN (codeSource wp), nâng sàn bộ đếm để số kế toán tự cấp sau đó > số WP lớn nhất. Dữ liệu giả.
 * Số theo docs/nghiem-thu/ban-hang/NT-BH-140-nhan-so-phieu-wordpress.md §4.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import * as auth from '@bizcity/platform/core/auth';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const SHOP = '08140';
const OTHER = '08141';
const LEGACY = 'CN-WP';
const SKU = 'SUA140';

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(140_000 + ++n).padStart(12, '0')}`;
const order = (id: string, over: Record<string, unknown> = {}) => ({
  id, branchCode: SHOP, businessDate: TODAY, shiftId: `wp-ca-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 330_000 }, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '', ...over,
});
/** Thân cầu nối gửi từ hộp thư đi của WP: số WP ở reservedCode, codeSource = wp, giờ bán thật ở offlineCreatedAt. */
const wp = (id: string, code: string, over: Record<string, unknown> = {}) =>
  order(id, { codeSource: 'wp', reservedCode: code, offlineCreatedAt: new Date().toISOString(), ...over });

describe.skipIf(!HAS)('NT-BH-140 — nhận số phiếu WordPress cấp', () => {
  let A: TestCtx;
  let B: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const inject = (ctx: TestCtx | null, method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = {}) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { ...(ctx ? { authorization: `Bearer ${ctx.token}` } : {}), ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-140-${++k}-${Date.now()}` }), ...headers },
  });
  const post = (body: Record<string, unknown>, ctx: TestCtx = A) => inject(ctx, 'POST', '/orders', body);
  const sell = async (body: Record<string, unknown>, ctx: TestCtx = A) => {
    const r = await post(body, ctx);
    expect(r.statusCode, r.body).toBe(201);
    return r.json().data.order as { id: string; code: string };
  };
  const rows = async (ctx: TestCtx, code: string) => {
    const t = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    return (await sql<{ order_id: string }>`SELECT order_id FROM mod_pos.orders WHERE tenant_id = ${t} AND code = ${code}`.execute(db)).rows;
  };
  const seed = async (ctx: TestCtx, branches: string[]) => {
    const t = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    for (const code of branches) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Shop ${code}` })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const b of branches) await nhapTon(ctx, b, [[SKU, 1000, 'Hộp']]);
    await khaiGia(t, [[SKU, 'Hộp', 330_000]]);
  };

  beforeAll(async () => {
    A = await setupTenant();
    B = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-140', trx as never); });
    app = await buildApp();
    await seed(A, [SHOP, OTHER, LEGACY]);
    await seed(B, [SHOP]);
  });
  afterAll(async () => {
    await app?.close();
    await A?.app.close();
    await B?.app.close();
  });

  const ids = { a: uuid(), clash: uuid(), low: uuid() };

  it('UAT1: đơn WP mang số 08140BT10500 → kế toán ghi đúng số đó (không cấp lại)', async () => {
    const o = await sell(wp(ids.a, `${SHOP}BT10500`));
    expect(o.code).toBe(`${SHOP}BT10500`);
    expect(await rows(A, `${SHOP}BT10500`)).toEqual([{ order_id: ids.a }]);
  });

  it('UAT2: gửi lại cùng id đơn, cùng nội dung → trả đơn cũ, vẫn một đơn, cùng số', async () => {
    const first = (await db.selectFrom('tenants').select('id').where('code', '=', A.tenantCode).executeTakeFirstOrThrow()).id;
    const draft = (await sql<{ draft: Record<string, unknown> }>`SELECT draft FROM mod_pos.orders WHERE tenant_id = ${first} AND order_id = ${ids.a}`.execute(db)).rows[0]!.draft;
    const r = await post(draft);
    expect(r.statusCode, r.body).toBeLessThan(300);
    expect(r.json().data.order.code).toBe(`${SHOP}BT10500`);
    expect(await rows(A, `${SHOP}BT10500`)).toHaveLength(1);
  });

  it('UAT3: id khác mang cùng số WP → 409 POS_CODE_TAKEN (codeSource wp), không ghi đơn', async () => {
    const r = await post(wp(ids.clash, `${SHOP}BT10500`));
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_CODE_TAKEN', codeSource: 'wp', field: 'reservedCode', code: `${SHOP}BT10500`, branchCode: SHOP });
    expect(await rows(A, `${SHOP}BT10500`)).toEqual([{ order_id: ids.a }]);
  });

  it('UAT4: sàn bộ đếm đã nâng — đơn kế toán tự cấp số sau đó 08140BT10501, dải máy xin bắt đầu sau số đó', async () => {
    expect((await sell(order(uuid()))).code).toBe(`${SHOP}BT10501`);
    const r = await inject(A, 'POST', '/sequences/reserve', { kind: 'sale', count: 3, branchCode: SHOP, businessDate: TODAY, deviceId: 'MAY-140' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data.codes).toEqual([`${SHOP}BT10502`, `${SHOP}BT10503`, `${SHOP}BT10504`]);
  });

  it('UAT5: số WP nhỏ hơn bộ đếm mà chưa đơn nào dùng → nhận nguyên số, bộ đếm KHÔNG hạ', async () => {
    expect((await sell(wp(ids.low, `${SHOP}BT10400`))).code).toBe(`${SHOP}BT10400`);
    expect((await sell(order(uuid()))).code).toBe(`${SHOP}BT10505`);
  });

  it('UAT6: số sai dãy / chi nhánh dạng cũ / thiếu số → 400 VALIDATION_ERROR ở reservedCode, không ghi đơn', async () => {
    const bad = async (body: Record<string, unknown>, message: RegExp) => {
      const r = await post(body);
      expect(r.statusCode, r.body).toBe(400);
      expect(r.json().error.details).toMatchObject({ field: 'reservedCode' });
      expect(r.json().error.message).toMatch(message);
    };
    await bad(wp(uuid(), `${OTHER}BT10001`), /không thuộc dãy/);
    await bad(wp(uuid(), `${SHOP}BT1000Z`), /không thuộc dãy/);
    await bad(wp(uuid(), 'CN-WPBT10001', { branchCode: LEGACY }), /không thuộc dãy/);
    await bad(wp(uuid(), '', { reservedCode: undefined }), /phải mang số phiếu WP/);
    expect(await rows(A, `${OTHER}BT10001`)).toHaveLength(0);
  });

  it('UAT7: cô lập chi nhánh — số WP của 08140 không nâng bộ đếm 08141; cùng số ở 08141 là số riêng', async () => {
    expect((await sell(order(uuid(), { branchCode: OTHER }))).code).toBe(`${OTHER}BT10000`);
    expect((await sell(wp(uuid(), `${OTHER}BT10500`, { branchCode: OTHER }))).code).toBe(`${OTHER}BT10500`);
  });

  it('UAT8: cô lập đơn vị — đơn vị B nhận cùng mã chi nhánh + cùng số WP mà không trùng với A; bộ đếm B riêng', async () => {
    expect((await sell(wp(uuid(), `${SHOP}BT10500`), B)).code).toBe(`${SHOP}BT10500`);
    expect((await sell(order(uuid()), B)).code).toBe(`${SHOP}BT10501`);
    expect(await rows(A, `${SHOP}BT10500`)).toEqual([{ order_id: ids.a }]);
  });

  it('UAT9: quyền — không xác thực 401; khoá không có pos:sell (website documents:write, reports:read) → 403', async () => {
    expect((await inject(null, 'POST', '/orders', wp(uuid(), `${SHOP}BT10900`))).statusCode).toBe(401);
    expect(auth.scopePermissions(['documents:write'])).not.toContain('pos:sell');
    // Khoá có phạm vi không kéo theo pos:sell (reports:read) bị chặn ở máy chủ, như khoá website documents:write (phạm vi không có pos:sell).
    expect(auth.scopePermissions(['reports:read'])).not.toContain('pos:sell');
    const key = await call(A, 'POST', '/api/v1/api-keys', { name: 'Bao cao NT-BH-140', scopes: ['reports:read'] });
    expect(key.status, JSON.stringify(key.body)).toBe(201);
    const r = await inject(null, 'POST', '/orders', wp(uuid(), `${SHOP}BT10900`), { 'x-api-key': key.body.data.key as string });
    expect(r.statusCode, r.body).toBe(403);
    expect(await rows(A, `${SHOP}BT10900`)).toHaveLength(0);
  });

  it('UAT10: lệnh đọc cầu nối dùng lại — ca mở của chi nhánh (shifts/current) trả null khi kế toán không có ca mở', async () => {
    const r = await inject(A, 'GET', `/shifts/current?branch=${SHOP}`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toBeNull();
  });
});
