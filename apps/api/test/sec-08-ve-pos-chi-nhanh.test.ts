/**
 * SEC-08 — phiên máy bán đổi từ vé SSO của một cửa hàng chỉ làm việc ở chi nhánh ghi trong vé.
 *
 * Vé máy bán (plugin POS WordPress) ký kèm `branch_code` = chi nhánh của cửa hàng mở /pos/. Trước bản sửa, kế toán bỏ ô này: phiên
 * nhân viên cửa hàng CN02 đọc được đơn và BÁN được trên CN01 (thử thật trên máy local 22/12, ghi ở sổ hồi quy POS-SEC-08).
 * Từ bản sửa: phiên mang chi nhánh của vé; yêu cầu nêu chi nhánh khác (thân, tham số, bản ghi) → 403 BRANCH_OUT_OF_SCOPE.
 * Quản trị (vé mang pos:report — NT-BH-055 "quản trị xem hết") và vé không ghi chi nhánh giữ như cũ.
 */
// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — test tái hiện + khoá phạm vi chi nhánh của phiên vé máy bán (đóng góp)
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
import { setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const SECRET = 'kiem-thu-sec-08';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, nonce: Math.random().toString(36).slice(2), ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
const NV_PERMS = ['pos:sell', 'pos:return', 'pos:cancel'];

let seq = 0;
const uuid = () => `0193ec08-0000-7000-8000-${String(++seq).padStart(12, '0')}`;
const order = (branchCode: string, id = uuid()) => ({
  id, branchCode, businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 324_000 }, clientTotal: 324_000, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('SEC-08 — phiên vé máy bán chỉ làm việc ở chi nhánh của vé', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let oldSecret = '';
  let k = 0;
  const hdr = (t: string) => ({ authorization: `Bearer ${t}` });
  const get = (url: string, t: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: hdr(t) });
  const post = (url: string, payload: unknown, t: string) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...hdr(t), 'idempotency-key': `sec-08-${++k}-${Date.now()}` } });
  /** Đổi vé qua đúng API máy bán gọi (POST /api/v1/auth/wp-sso, khuôn { token }). */
  const login = async (email: string, perms: string[], extra: Record<string, unknown> = {}) => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: { ticket: ticket({ email, name: email, tenant: ctx.tenantCode, perms, ...extra }) } });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data.token as string;
  };
  const orderCount = async (branch: string) => Number((await sql<{ n: string }>`
    SELECT count(*) AS n FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND branch_code = ${branch}`.execute(db)).rows[0]!.n);
  const eventCount = async (like: string) => Number((await sql<{ n: string }>`
    SELECT count(*) AS n FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key LIKE ${like}`.execute(db)).rows[0]!.n);
  const expectOutOfScope = (r: { statusCode: number; body: string; json: () => { error: { code: string; message: string } } }, what: string) => {
    expect(r.statusCode, `${what}: ${r.body}`).toBe(403);
    expect(r.json().error.code, what).toBe('FORBIDDEN');
    expect(r.json().error.message, what).toContain('BRANCH_OUT_OF_SCOPE');
  };

  /** Đơn CN01 do chủ đơn vị lập (tài khoản không giới hạn) — bản ghi của chi nhánh khác để nhân viên CN02 thử chạm. */
  const cn01 = { orderId: '' };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:sec-08', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Cửa hàng 02') ON CONFLICT DO NOTHING`.execute(db);
    const put = await app.inject({
      method: 'PUT', url: '/api/v1/products', headers: { ...hdr(ctx.token), 'idempotency-key': `sec-08-sp-${Date.now()}` },
      payload: { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', taxOutCode: 'R08' }] },
    });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: '/api/v1/products/SUA400', headers: { ...hdr(ctx.token), 'idempotency-key': `sec-08-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 100, 'Hộp']]);
    await nhapTon(ctx, 'CN02', [['SUA400', 100, 'Hộp']], '2026-10-01', 'NHAP-TON-CN02');
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
    const o = await post('/orders', order('CN01'), ctx.token);
    expect(o.statusCode, o.body).toBe(201);
    cn01.orderId = o.json().data.order.id;
  });
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  it('tái hiện: nhân viên CN02 (vé branch_code CN02) bán trên CN01 → 403, không đơn, không chứng từ', async () => {
    const t = await login('nv-cn02-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    const before = { orders: await orderCount('CN01'), events: await eventCount('pos:CN01:sale:%') };
    const r = await post('/orders', order('CN01'), t);
    expectOutOfScope(r, 'POST /orders CN01');
    expect(await orderCount('CN01')).toBe(before.orders);
    expect(await eventCount('pos:CN01:sale:%')).toBe(before.events);
  });

  it('tái hiện: nhân viên CN02 đọc đơn, khởi động màn bán, tồn kho của CN01 → 403', async () => {
    const t = await login('nv-cn02-doc-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    expectOutOfScope(await get(`/orders/${cn01.orderId}`, t), 'GET /orders/:id CN01');
    expectOutOfScope(await get('/bootstrap?branch=CN01', t), 'GET /bootstrap CN01');
    expectOutOfScope(await get('/stock?branch=CN01&skus=SUA400', t), 'GET /stock CN01');
    expectOutOfScope(await get(`/reports/orders?from=${TODAY}&to=${TODAY}&branch=CN01`, t), 'GET /reports/orders CN01');
  });

  it('chi nhánh của vé: bán, đọc đơn, khởi động màn bán, tồn kho CN02 → được', async () => {
    const t = await login('nv-cn02-ban-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    const r = await post('/orders', order('CN02'), t);
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.code).toMatch(/^CN02/);
    const id = r.json().data.order.id as string;
    const g = await get(`/orders/${id}`, t);
    expect(g.statusCode, g.body).toBe(200);
    expect((await get('/bootstrap?branch=CN02', t)).statusCode).toBe(200);
    expect((await get('/stock?branch=CN02&skus=SUA400', t)).statusCode).toBe(200);
    expect((await get(`/reports/orders?from=${TODAY}&to=${TODAY}&branch=CN02`, t)).statusCode).toBe(200);
  });

  it('trả hàng và huỷ đơn: CN01 → 403, không phiếu trả; trả hàng tại CN02 → được', async () => {
    const t = await login('nv-cn02-tra-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    const beforeRet = await eventCount('pos:CN01:sale_return:%');
    expectOutOfScope(await post('/returns', { id: uuid(), orderId: cn01.orderId, branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'TM', reason: 'thử' }, t), 'POST /returns CN01');
    expect(await eventCount('pos:CN01:sale_return:%')).toBe(beforeRet);
    expectOutOfScope(await post(`/orders/${cn01.orderId}/cancel`, { reason: 'thử' }, t), 'POST /orders/:id/cancel CN01');
    expectOutOfScope(await get(`/orders/${cn01.orderId}/returnable?branch=CN01`, t), 'GET /orders/:id/returnable CN01');

    const own = await post('/orders', order('CN02'), t);
    expect(own.statusCode, own.body).toBe(201);
    const ret = await post('/returns', { id: uuid(), orderId: own.json().data.order.id, branchCode: 'CN02', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'TM', reason: 'Khách đổi ý' }, t);
    expect(ret.statusCode, ret.body).toBe(201);
    expect(ret.json().data.code).toMatch(/^CN02/);
  });

  it('chi nhánh ghi ở header X-Chi-Nhanh không mở được chi nhánh khác', async () => {
    const t = await login('nv-cn02-hdr-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    const r = await app.inject({ method: 'GET', url: `${M}/bootstrap?branch=CN01`, headers: { ...hdr(t), 'x-chi-nhanh': 'CN01' } });
    expectOutOfScope(r, 'GET /bootstrap CN01 + X-Chi-Nhanh CN01');
  });

  it('một người hai cửa hàng: mỗi phiên theo vé của nó (vé CN01 bán CN01, vé CN02 bán CN02, không chéo)', async () => {
    const email = 'nv-hai-shop-sec08@example.test';
    const t1 = await login(email, NV_PERMS, { branch_code: 'CN01' });
    const t2 = await login(email, NV_PERMS, { branch_code: 'CN02' });
    expect((await post('/orders', order('CN01'), t1)).statusCode).toBe(201);
    expect((await post('/orders', order('CN02'), t2)).statusCode).toBe(201);
    expectOutOfScope(await post('/orders', order('CN02'), t1), 'vé CN01 bán CN02');
    expectOutOfScope(await post('/orders', order('CN01'), t2), 'vé CN02 bán CN01');
  });

  it('quản trị (vé mang pos:report): không bị khoá theo chi nhánh của vé — xem và bán được CN01 từ vé CN02', async () => {
    const t = await login('quan-tri-sec08@example.test', ['pos:sell', 'pos:report'], { branch_code: 'CN02' });
    expect((await get(`/orders/${cn01.orderId}`, t)).statusCode).toBe(200);
    expect((await get(`/reports/orders?from=${TODAY}&to=${TODAY}&branch=CN01`, t)).statusCode).toBe(200);
    expect((await post('/orders', order('CN01'), t)).statusCode).toBe(201);
  });

  it('vé không ghi chi nhánh (plugin cũ): giữ như trước bản sửa', async () => {
    const t = await login('nv-ve-cu-sec08@example.test', NV_PERMS);
    expect((await post('/orders', order('CN01'), t)).statusCode).toBe(201);
  });

  it('vé có chi nhánh đổi lấy phiên lõi (refreshTransport) → từ chối, không cấp phiên mất phạm vi', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: {
      ticket: ticket({ email: 'nv-phien-loi-sec08@example.test', tenant: ctx.tenantCode, perms: NV_PERMS, branch_code: 'CN02' }), refreshTransport: 'body',
    } });
    expect(r.statusCode, r.body).toBe(401);
  });

  it('chủ đơn vị đăng nhập máy bán bằng vé CN02: phiên vẫn chỉ ở CN02 (phạm vi của phiên, không của người)', async () => {
    const t = await login('tester@ketoan.local', NV_PERMS, { branch_code: 'CN02' });
    expect((await get('/bootstrap?branch=CN02', t)).statusCode).toBe(200);
    expectOutOfScope(await post('/orders', order('CN01'), t), 'chủ đơn vị, vé CN02 bán CN01');
    // Phiên đăng nhập bằng mật khẩu của chính chủ đơn vị không bị ảnh hưởng.
    expect((await get(`/orders/${cn01.orderId}`, ctx.token)).statusCode).toBe(200);
  });

  // [2026-12-23 10:00 AM Võ Hoàng] SEC-08 — mọi lệnh ghi theo mã bản ghi của máy bán khai branchOf (Hoàng chốt 23/12): mỗi lệnh một ca chi nhánh khác bị chặn + một ca chi nhánh mình qua cổng (đóng góp)
  /** Qua cổng chi nhánh: không phải 403 BRANCH_OUT_OF_SCOPE (handler có thể báo lỗi nghiệp vụ khác với bản ghi thử). */
  const expectInScope = (r: { statusCode: number; body: string }, what: string) => {
    expect(r.body.includes('BRANCH_OUT_OF_SCOPE'), `${what}: ${r.body}`).toBe(false);
    expect(r.statusCode, `${what}: ${r.body}`).not.toBe(403);
  };
  const ADMIN_LIKE = [...NV_PERMS, 'pos:offline-approve', 'pos:return-approve', 'documents:write'];

  it('chốt ca và phiếu chênh lệch két: ca CN01 → 403; ca CN02 → chốt được, lập phiếu qua cổng', async () => {
    const t = await login('nv-cn02-ca-sec08@example.test', ADMIN_LIKE, { branch_code: 'CN02' });
    const s1 = await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' }, ctx.token);
    expect(s1.statusCode, s1.body).toBe(201);
    const ca1 = s1.json().data.id as string;
    expectOutOfScope(await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' }, t), 'mở ca CN01');
    expectOutOfScope(await post('/shifts/close', { shiftId: ca1, countedCash: 0 }, t), 'chốt ca CN01');
    expectOutOfScope(await post(`/admin/shifts/${ca1}/journal`, {}, t), 'phiếu chênh lệch két ca CN01');
    const s2 = await post('/shifts/open', { openingCash: 0, branchCode: 'CN02' }, t);
    expect(s2.statusCode, s2.body).toBe(201);
    const ca2 = s2.json().data.id as string;
    const close = await post('/shifts/close', { shiftId: ca2, countedCash: 0 }, t);
    expect(close.statusCode, close.body).toBe(200);
    expectInScope(await post(`/admin/shifts/${ca2}/journal`, {}, t), 'phiếu chênh lệch két ca CN02');
    // Ca CN01 vẫn mở (không bị chốt hộ).
    expect((await sql<{ status: string }>`SELECT status FROM mod_pos.shifts WHERE tenant_id = ${tenantId} AND shift_id = ${ca1}`.execute(db)).rows[0]!.status).toBe('open');
  });

  it('đơn giao, duyệt bán mất mạng, duyệt / từ chối yêu cầu trả: bản ghi CN01 → 403; bản ghi CN02 → qua cổng', async () => {
    for (const b of ['CN01', 'CN02']) {
      const s = b.toLowerCase();
      // [2026-12-24 12:20 AM Võ Hoàng] SEC-08 — đơn giao và duyệt bán mất mạng cần đơn gốc (khoá ngoại → orders): dựng đơn giả cùng chi nhánh (đóng góp)
      for (const [id, code] of [[`dlv-${s}`, `${b}DLV1`], [`olr-${s}`, `${b}MM1`]]) {
        await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by)
          VALUES (${tenantId}, ${id}, ${b}, ${code}, ${TODAY}, 'completed', 100000, 0, 100000, ${`pos:${b}:sale:${id}`}, 'posted', '{}'::jsonb, '{}'::jsonb, 'test')`.execute(db);
      }
      await sql`INSERT INTO mod_pos.deliveries (tenant_id, order_id, branch_code, order_code, business_date, receiver, phone, address, created_by, updated_by)
        VALUES (${tenantId}, ${`dlv-${s}`}, ${b}, ${`${b}GIAO1`}, ${TODAY}, 'Chị Lan', '0911000111', '1 Đường A', 'user:test', 'user:test')`.execute(db);
      await sql`INSERT INTO mod_pos.offline_reviews (tenant_id, order_id, order_code, branch_code, business_date, total, client_total, reasons)
        VALUES (${tenantId}, ${`olr-${s}`}, ${`${b}MM1`}, ${b}, ${TODAY}, 100000, 90000, ${JSON.stringify([{ code: 'PRICE', message: 'thử' }])}::jsonb)`.execute(db);
      for (const n of ['a', 'r']) {
        await sql`INSERT INTO mod_pos.return_approvals (tenant_id, approval_id, order_id, branch_code, lines, refund_method, refund_total, reason, deadline, snapshot, request, requested_by)
          VALUES (${tenantId}, ${`rap-${n}-${s}`}, ${cn01.orderId}, ${b}, '[]'::jsonb, 'TM', 0, 'thử', ${TODAY}, '{}'::jsonb, '{}'::jsonb, 'user:test')`.execute(db);
      }
    }
    const t = await login('nv-cn02-duyet-sec08@example.test', ADMIN_LIKE, { branch_code: 'CN02' });
    expectOutOfScope(await post('/deliveries/dlv-cn01', { note: 'thử' }, t), 'đổi đơn giao CN01');
    expectOutOfScope(await post('/admin/offline-reviews/olr-cn01/approve', { note: 'thử' }, t), 'duyệt bán mất mạng CN01');
    expectOutOfScope(await post('/return-approvals/rap-a-cn01/approve', {}, t), 'duyệt yêu cầu trả CN01');
    expectOutOfScope(await post('/return-approvals/rap-r-cn01/reject', { reason: 'thử' }, t), 'từ chối yêu cầu trả CN01');
    expectInScope(await post('/deliveries/dlv-cn02', { note: 'thử' }, t), 'đổi đơn giao CN02');
    expectInScope(await post('/admin/offline-reviews/olr-cn02/approve', { note: 'thử' }, t), 'duyệt bán mất mạng CN02');
    expectInScope(await post('/return-approvals/rap-a-cn02/approve', {}, t), 'duyệt yêu cầu trả CN02');
    expectInScope(await post('/return-approvals/rap-r-cn02/reject', { reason: 'thử' }, t), 'từ chối yêu cầu trả CN02');
    // Bản ghi CN01 không đổi trạng thái.
    expect((await sql<{ status: string }>`SELECT status FROM mod_pos.offline_reviews WHERE tenant_id = ${tenantId} AND order_id = 'olr-cn01'`.execute(db)).rows[0]!.status).toBe('pending_approval');
  });

  it('đổi hàng (chi nhánh lồng trong thân) và tạo yêu cầu duyệt trả, xin dải số: CN01 → 403; CN02 → qua cổng', async () => {
    const t = await login('nv-cn02-doi-sec08@example.test', ADMIN_LIKE, { branch_code: 'CN02' });
    const ret = (branchCode: string, orderId: string) => ({ id: uuid(), orderId, branchCode, lines: [{ lineId: 'l1', qty: 1, condition: 'bad' }], refundMethod: 'TM', reason: 'Hàng lỗi' });
    const before = await eventCount('pos:CN01:%');
    expectOutOfScope(await post('/exchanges', { id: uuid(), return: ret('CN01', cn01.orderId), order: order('CN01') }, t), 'đổi hàng CN01');
    expectOutOfScope(await post('/exchanges', { id: uuid(), return: { ...ret('CN02', cn01.orderId), branchCode: undefined }, order: order('CN01') }, t), 'đổi hàng: chỉ đơn mới ghi CN01');
    expectOutOfScope(await post('/return-approvals', ret('CN01', cn01.orderId), t), 'tạo yêu cầu duyệt trả CN01');
    expectOutOfScope(await post('/sequences/reserve', { kind: 'sale', count: 2, branchCode: 'CN01' }, t), 'xin dải số CN01');
    expect(await eventCount('pos:CN01:%')).toBe(before);
    const own = await post('/orders', order('CN02'), t);
    expect(own.statusCode, own.body).toBe(201);
    const ownId = own.json().data.order.id as string;
    expectInScope(await post('/exchanges', { id: uuid(), return: ret('CN02', ownId), order: order('CN02') }, t), 'đổi hàng CN02');
    expectInScope(await post('/return-approvals', ret('CN02', ownId), t), 'tạo yêu cầu duyệt trả CN02');
    const seq = await post('/sequences/reserve', { kind: 'sale', count: 2, branchCode: 'CN02' }, t);
    expect(seq.statusCode, seq.body).toBeLessThan(300);
  });

  it('lệnh theo mã đơn khác: hoá đơn người mua, chuyển dòng sang Z, QR xác nhận / làm mới với đơn CN01 → 403', async () => {
    const t = await login('nv-cn02-don-sec08@example.test', NV_PERMS, { branch_code: 'CN02' });
    expectOutOfScope(await post(`/orders/${cn01.orderId}/invoice-buyer`, { name: 'Cty A' }, t), 'hoá đơn người mua CN01');
    expectOutOfScope(await post(`/orders/${cn01.orderId}/lines/l1/move-to-z`, {}, t), 'chuyển Z CN01');
    expectOutOfScope(await post(`/orders/${cn01.orderId}/qr/confirm`, { source: 'manual', amount: 0 }, t), 'QR xác nhận CN01');
    expectOutOfScope(await post(`/orders/${cn01.orderId}/qr/renew`, {}, t), 'QR làm mới CN01');
    const own = await post('/orders', order('CN02'), t);
    const id = own.json().data.order.id as string;
    expectInScope(await post(`/orders/${id}/invoice-buyer`, { name: 'Cty A' }, t), 'hoá đơn người mua CN02');
    expectInScope(await post(`/orders/${id}/qr/renew`, {}, t), 'QR làm mới CN02');
  });

  // Ca cuối: bật giới hạn chi nhánh của đơn vị (đổi cấu hình cả đơn vị) — đặt sau cùng để không ảnh hưởng các ca trên.
  it('cùng phân quyền chi nhánh (HT12 bật): tài khoản gán CN01 — vé CN01 làm CN01; vé CN02 bị chặn mọi lệnh nêu chi nhánh', async () => {
    const email = 'nv-gan-cn01-sec08@example.test';
    await login(email, NV_PERMS, { branch_code: 'CN01' }); // tạo tài khoản qua vé
    const uid = (await db.selectFrom('users').select('id').where('tenant_id', '=', tenantId).where('email', '=', email).executeTakeFirstOrThrow()).id;
    const cn01Id = (await sql<{ id: string }>`SELECT id::text AS id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'`.execute(db)).rows[0]!.id;
    const call = (method: 'POST' | 'PUT', url: string, payload: unknown) =>
      app.inject({ method, url, payload: payload as never, headers: { ...hdr(ctx.token), 'idempotency-key': `sec-08-ht12-${++k}-${Date.now()}` } });
    const role = await call('POST', '/api/v1/roles', { code: 'nv_sec08', label: 'Nhân viên SEC-08', kind: 'job', baseRole: 'staff', reason: 'SEC-08' });
    expect(role.statusCode, role.body).toBeLessThan(300);
    const gan = await call('POST', `/api/v1/users/${uid}/roles`, { tenantRoleId: role.json().data.id, scopeType: 'branch', scopeId: cn01Id, reason: 'Gán tại CN01' });
    expect(gan.statusCode, gan.body).toBeLessThan(300);
    const bat = await call('PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (SEC-08)' });
    expect(bat.statusCode, bat.body).toBeLessThan(300);

    const t1 = await login(email, NV_PERMS, { branch_code: 'CN01' });
    expect((await get('/bootstrap?branch=CN01', t1)).statusCode).toBe(200);
    expect((await post('/orders', order('CN01'), t1)).statusCode).toBe(201);
    expectOutOfScope(await post('/orders', order('CN02'), t1), 'gán CN01, vé CN01 bán CN02');

    const t2 = await login(email, NV_PERMS, { branch_code: 'CN02' });
    expectOutOfScope(await get('/bootstrap?branch=CN02', t2), 'gán CN01, vé CN02 mở CN02');
    expectOutOfScope(await post('/orders', order('CN01'), t2), 'gán CN01, vé CN02 bán CN01');
  });

  it('vé ghi chi nhánh không có trong danh mục → từ chối đổi vé', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: {
      ticket: ticket({ email: 'nv-cn-la-sec08@example.test', tenant: ctx.tenantCode, perms: NV_PERMS, branch_code: 'CN99' }),
    } });
    expect(r.statusCode, r.body).toBe(401);
  });
});
