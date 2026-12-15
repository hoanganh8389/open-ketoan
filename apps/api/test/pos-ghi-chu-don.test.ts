/**
 * Ghi chú hoá đơn của máy bán (tester 08/12): thu ngân gõ "Ghi chú hóa đơn…" → lưu vào bản chụp đơn; GET /orders/:id trả `note`
 * (đơn cũ chỉ có ở draft cũng trả). Cột Ghi chú BH13 (GET /admin/orders) đi cùng nhánh NT-BH-123 (admin.ts thuộc phạm vi dòng đó).
 */
// [2026-12-14 10:40 AM Võ Hoàng] SUA-LOI — test ghi chú hoá đơn máy bán (đóng góp)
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
const PRICE = 300_000;
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000777${String(n).padStart(4, '0')}`;
const order = (id: string, note?: string) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 1, clientUnitPrice: PRICE }], promotionSelections: [],
  payment: { mode: 'cash', cashGiven: PRICE }, clientTotal: PRICE, coreVersion: '0.1.0', promotionsVersion: '', ...(note !== undefined ? { note } : {}),
});

describe.skipIf(!HAS)('Ghi chú hoá đơn máy bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `ghi-chu-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:ghi-chu', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA300', name: 'Sữa 300', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA300', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA300', 100, 'Hộp']]);
    await khaiGia(tenantId, [['SUA300', 'Hộp', PRICE]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('đơn có ghi chú → đơn trả về, GET /orders/:id đều có note; đơn không ghi chú thì không có', async () => {
    const r = await post('/orders', order(ID(1), '  Khách hẹn lấy hàng 17h, gói quà  '));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.note).toBe('Khách hẹn lấy hàng 17h, gói quà');
    expect((await get(`/orders/${ID(1)}`)).json().data.note).toBe('Khách hẹn lấy hàng 17h, gói quà');
    expect((await post('/orders', order(ID(2)))).statusCode).toBe(201);
    expect((await get(`/orders/${ID(2)}`)).json().data.note).toBeUndefined();
  });

  it('đơn bán trước bản sửa (ghi chú chỉ ở draft) → GET /orders/:id vẫn trả note', async () => {
    expect((await post('/orders', order(ID(3), 'Ghi chú cũ'))).statusCode).toBe(201);
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`UPDATE mod_pos.orders SET snapshot = snapshot - 'note' WHERE tenant_id = ${tenantId} AND order_id = ${ID(3)}`.execute(trx);
    });
    expect((await get(`/orders/${ID(3)}`)).json().data.note).toBe('Ghi chú cũ');
  });
});
