/**
 * NT-BH-105 — nhân viên lập đơn máy bán POS:
 *   - danh sách đơn của máy bán (màn Đơn hàng) trả `cashier` / `cashierId` (cột "Nhân viên");
 *   - chứng từ bán / trả gửi sổ mang `employee` = { định danh tài khoản, tên hiển thị } → khối Nhân viên của hoá đơn bán lẻ có
 *     Mã NV / Tên NV, và sổ tự thêm nhân viên vào danh mục Nhân viên (DM04).
 */
// [2026-12-08 08:28 PM Võ Hoàng] NGHIEM-THU — NT-BH-105: test tích hợp (đóng góp)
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
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const A = '0193a1b2-0000-7000-8000-000000010501';
const R = '0193a1b2-0000-7000-8000-00000010r501';

describe.skipIf(!HAS)('NT-BH-105 — nhân viên lập đơn máy bán POS', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  let actorId = '';
  let actorName = '';
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: auth() });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...auth(), 'idempotency-key': `nt-bh-105-${++k}-${Date.now()}` } });
  const payloadOf = async (docKey: string) =>
    (await db.selectFrom('accounting_events').select('payload').where('tenant_id', '=', tenantId).where('doc_key', '=', docKey).executeTakeFirstOrThrow()).payload as { employee?: { code: string; name: string } };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    const u = await db.selectFrom('users').select(['id', 'full_name']).where('tenant_id', '=', tenantId).orderBy('id').executeTakeFirstOrThrow();
    actorId = `user:${u.id}`;
    actorName = u.full_name ?? '';
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-105', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA105', name: 'Sữa 105', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA105', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA105', 100, 'Hộp']]);
    await khaiGia(tenantId, [['SUA105', 'Hộp', 100_000]]);
    expect((await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' })).statusCode).toBe(201);
    const o = await post('/orders', {
      id: A, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
      lines: [{ lineId: 'l1', sku: 'SUA105', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 100_000 }], promotionSelections: [],
      payment: { mode: 'cash', cashGiven: 200_000 }, clientTotal: 200_000, coreVersion: '0.1.0', promotionsVersion: '',
    });
    expect(o.statusCode, o.body).toBe(201);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: màn Đơn hàng — mỗi đơn có thu ngân lập (tên + định danh)', async () => {
    const r = await get(`/reports/orders?from=${TODAY}&to=${TODAY}&branch=CN01`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data[0]).toMatchObject({ id: A, cashier: actorName, cashierId: actorId });
  });

  it('T2: chứng từ bán mang nhân viên; sổ thêm nhân viên vào DM04', async () => {
    const order = (await db.selectFrom('mod_pos.orders' as never).select('doc_key' as never).where('order_id' as never, '=', A as never).executeTakeFirstOrThrow()) as { doc_key: string };
    expect((await payloadOf(order.doc_key)).employee).toEqual({ code: actorId, name: actorName });
    const dim = await db.selectFrom('dimensions').select(['code', 'name']).where('tenant_id', '=', tenantId).where('kind', '=', 'employee').where('code', '=', actorId).executeTakeFirst();
    expect(dim).toMatchObject({ code: actorId, name: actorName || actorId });
  });

  it('T3: chứng từ trả hàng mang nhân viên lập phiếu trả', async () => {
    const ret = await post('/returns', { id: R, orderId: A, branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'TM', reason: 'Khách đổi ý' });
    expect(ret.statusCode, ret.body).toBe(201);
    const row = (await db.selectFrom('mod_pos.returns' as never).select('doc_key' as never).where('return_id' as never, '=', R as never).executeTakeFirstOrThrow()) as { doc_key: string };
    expect((await payloadOf(row.doc_key)).employee).toEqual({ code: actorId, name: actorName });
  });
});
