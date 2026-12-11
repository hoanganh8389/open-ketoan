/**
 * NT-BH-119 — thu nợ từng đơn tại máy bán: gửi kèm orderId → phiếu thu tiền khách (như NT-BH-108) chỉ đối trừ phiếu bán của đơn đó, không
 * quá nợ còn lại của đơn; lịch sử khách trả nợ còn lại; không orderId thì như cũ (đơn cũ trước); chốt ca tính vào "Thu nợ".
 */
// [2026-12-11 Võ Hoàng] NGHIEM-THU — NT-BH-119: test tích hợp thu nợ từng đơn (đóng góp)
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
const order = (id: string, qty: number, payment: unknown, customer: unknown = { phone: '0912345119', name: 'Chị Lan' }) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer,
  lines: [{ lineId: 'l1', sku: 'SUA330', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 330_000 }], promotionSelections: [],
  payment, clientTotal: qty * 330_000, coreVersion: '0.1.0', promotionsVersion: '',
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000119${String(n).padStart(4, '0')}`;
const COL = (n: number) => `0193a1b2-0000-7000-8000-00000c19${String(n).padStart(4, '0')}`;
const KEY = 'bizcity.pos.feature_sell_on_credit';
const PHONE = '0912345119';

describe.skipIf(!HAS)('NT-BH-119 — thu nợ từng đơn tại máy bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-119-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const reason = (r: { json: () => { error?: { details?: { reason?: string } } } }) => r.json().error?.details?.reason;
  const acc = async (prefix: string) => Number((await sql<{ n: string | null }>`
    SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);
  const collect = (n: number, amount: number, orderId?: string) =>
    post(`/customers/${PHONE}/debt/collect`, { collectionId: COL(n), branchCode: 'CN01', name: 'Chị Lan', amount, method: 'TM', ...(orderId ? { orderId } : {}) });
  const debtOf = async (id: string) => (await get(`/orders/${id}`)).json().data.debt;

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-119', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA330', name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA330', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA330', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA330', 'Hộp', 330_000]]);
    expect((await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: true, reason: 'NT-BH-119' })).status).toBeLessThan(300);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: mở ca; đơn A nợ 460k (cũ hơn), đơn B nợ 230k → 131 = 690k', async () => {
    expect((await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' })).statusCode).toBe(201);
    expect((await post('/orders', order(ID(1), 2, { mode: 'cash', cashGiven: 200_000, debt: 460_000 }))).statusCode).toBe(201);
    expect((await post('/orders', order(ID(2), 1, { mode: 'cash', cashGiven: 100_000, debt: 230_000 }))).statusCode).toBe(201);
    expect(await acc('131')).toBe(690_000);
  });

  it('T2: thu 100k cho riêng đơn B → chỉ đối trừ B (không chia vào A dù A cũ hơn); cùng phiếu thu tiền khách, Có 131', async () => {
    const r = await collect(1, 100_000, ID(2));
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ amount: 100_000, balance: 590_000, allocations: [{ orderId: ID(2), amount: 100_000 }] });
    expect(r.json().data.allocations).toHaveLength(1);
    expect(await acc('131')).toBe(590_000);
    expect(await acc('111')).toBe(400_000);
    expect(await debtOf(ID(2))).toEqual({ amount: 230_000, collected: 100_000, remaining: 130_000 });
    expect(await debtOf(ID(1))).toEqual({ amount: 460_000, collected: 0, remaining: 460_000 });
    const row = (await sql<{ allocations: { orderId: string }[]; doc_key: string }>`
      SELECT allocations, doc_key FROM mod_pos.debt_collections WHERE collection_id = ${COL(1)}`.execute(db)).rows[0]!;
    expect(row.allocations.map((a) => a.orderId)).toEqual([ID(2)]);
    expect(row.doc_key).toBe(`pos:CN01:debt-receipt:${COL(1)}`);
  });

  it('T3: thu quá phần đơn còn nợ → từ chối (POS_PAYMENT_MISMATCH), không ghi sổ; thu đúng phần còn lại → đơn hết nợ; thu tiếp đơn đó → từ chối', async () => {
    const over = await collect(2, 200_000, ID(2));
    expect(over.statusCode).toBe(400);
    expect(reason(over)).toBe('POS_PAYMENT_MISMATCH');
    expect(over.json().error.message).toMatch(/còn nợ 130000/);
    expect(await acc('131')).toBe(590_000);
    const rest = await collect(3, 130_000, ID(2));
    expect(rest.statusCode, rest.body).toBe(200);
    expect(await debtOf(ID(2))).toEqual({ amount: 230_000, collected: 230_000, remaining: 0 });
    const again = await collect(4, 10_000, ID(2));
    expect(reason(again)).toBe('POS_DEBT_ORDER_NOT_OWED');
    expect(await acc('131')).toBe(460_000);
  });

  it('T4: lịch sử khách (customers/:id/orders) trả nợ còn lại của từng đơn', async () => {
    const r = await get(`/customers/${PHONE}/orders`);
    expect(r.statusCode, r.body).toBe(200);
    const items = r.json().data as { id: string; debt?: unknown }[];
    expect(items.find((o) => o.id === ID(1))?.debt).toEqual({ amount: 460_000, collected: 0, remaining: 460_000 });
    expect(items.find((o) => o.id === ID(2))?.debt).toEqual({ amount: 230_000, collected: 230_000, remaining: 0 });
  });

  it('T5: không gửi orderId → như cũ, chia vào đơn cũ trước (A)', async () => {
    const r = await collect(5, 60_000);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data.allocations).toEqual([expect.objectContaining({ orderId: ID(1), amount: 60_000 })]);
    expect(await debtOf(ID(1))).toEqual({ amount: 460_000, collected: 60_000, remaining: 400_000 });
  });

  it('T6: chốt ca tính "Thu nợ" gồm cả các lần thu từng đơn (100k + 130k + 60k tiền mặt)', async () => {
    const cur = (await get('/shifts/current?branch=CN01')).json().data;
    expect(cur.cashDebtCollected).toBe(290_000);
    expect(cur.debtCollected).toEqual([expect.objectContaining({ amount: 290_000 })]);
  });
});
