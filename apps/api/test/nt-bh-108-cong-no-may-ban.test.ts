/**
 * NT-BH-108 — bán ghi nợ tại máy bán (công tắc BH17): khách trả một phần, nợ phần còn lại → phiếu bán để công nợ 131 mở; xem nợ theo sổ;
 * thu nợ tại quầy = phiếu thu tiền khách đối trừ đơn còn nợ (cũ trước), gửi lại không ghi hai lần, không thu quá số nợ.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: test tích hợp công nợ máy bán (đóng góp)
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
const order = (id: string, qty: number, payment: unknown, customer: unknown = { phone: '0912345678', name: 'Chị Lan' }) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer,
  lines: [{ lineId: 'l1', sku: 'SUA330', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 330_000 }], promotionSelections: [],
  payment, clientTotal: qty * 330_000, coreVersion: '0.1.0', promotionsVersion: '',
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000108${String(n).padStart(4, '0')}`;
const COL = (n: number) => `0193a1b2-0000-7000-8000-00000c08${String(n).padStart(4, '0')}`;
const KEY = 'bizcity.pos.feature_sell_on_credit';
const PHONE = '0912345678';

describe.skipIf(!HAS)('NT-BH-108 — bán ghi nợ tại máy bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-108-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const reason = (r: { json: () => { error?: { details?: { reason?: string } } } }) => r.json().error?.details?.reason;
  /** Số dư Nợ − Có của tài khoản (3 số đầu) trên mọi bút toán của đơn vị. */
  const acc = async (prefix: string) => Number((await sql<{ n: string | null }>`
    SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);
  const setDebt = async (on: boolean) => expect((await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: on, reason: 'NT-BH-108' })).status).toBeLessThan(300);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-108', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA330', name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA330', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA330', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA330', 'Hộp', 330_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: công tắc tắt → đơn có ghi nợ bị từ chối (POS_DEBT_OFF); bootstrap báo sellOnCredit = false', async () => {
    const r = await post('/orders', order(ID(1), 2, { mode: 'cash', cashGiven: 200_000, debt: 460_000 }));
    expect(r.statusCode, r.body).toBe(400);
    expect(reason(r)).toBe('POS_DEBT_OFF');
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ sellOnCredit: false });
  });

  it('T2: bật công tắc — khách lẻ không ghi nợ được (bắt tên + SĐT); tiền + nợ phải bằng số phải trả', async () => {
    await setDebt(true);
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ sellOnCredit: true });
    const retail = await post('/orders', order(ID(2), 2, { mode: 'cash', cashGiven: 200_000, debt: 460_000 }, { retail: true }));
    expect(reason(retail)).toBe('POS_DEBT_NEED_CUSTOMER');
    const odd = await post('/orders', order(ID(3), 2, { mode: 'cash', cashGiven: 300_000, debt: 460_000 }));
    expect(reason(odd)).toBe('POS_DEBT_MISMATCH');
  });

  it('T3: trả 200k, nợ 460k → đơn hoàn tất, 111 = 200k, 131 = 460k; xem nợ của khách theo sổ', async () => {
    const r = await post('/orders', order(ID(4), 2, { mode: 'cash', cashGiven: 200_000, debt: 460_000 }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order).toMatchObject({ status: 'completed', debt: { amount: 460_000 } });
    expect(await acc('131')).toBe(460_000);
    expect(await acc('111')).toBe(200_000);
    const d = (await get(`/customers/${PHONE}/debt`)).json().data;
    expect(d).toMatchObject({ partnerCode: PHONE, balance: 460_000 });
    expect(d.orders).toEqual([expect.objectContaining({ orderId: ID(4), debt: 460_000, remaining: 460_000 })]);
  });

  it('T4: nhiều hình thức + ghi nợ — TM 100k + nợ 230k', async () => {
    const r = await post('/orders', order(ID(5), 1, { mode: 'split', parts: [{ method: 'TM', amount: 100_000 }], debt: 230_000 }));
    expect(r.statusCode, r.body).toBe(201);
    expect(await acc('131')).toBe(690_000);
  });

  it('T5: thu nợ tại quầy 500k → một phiếu thu đối trừ đơn cũ trước; gửi lại không ghi hai lần; thu quá số nợ bị chặn', async () => {
    const body = { collectionId: COL(1), branchCode: 'CN01', name: 'Chị Lan', amount: 500_000, method: 'TM' };
    const r = await post(`/customers/${PHONE}/debt/collect`, body);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ amount: 500_000, balance: 190_000, allocations: [{ orderId: ID(4), amount: 460_000 }, { orderId: ID(5), amount: 40_000 }] });
    expect(await acc('131')).toBe(190_000);
    const again = await post(`/customers/${PHONE}/debt/collect`, body);
    expect(again.json().data).toMatchObject({ replayed: true });
    expect(await acc('131')).toBe(190_000);
    const over = await post(`/customers/${PHONE}/debt/collect`, { ...body, collectionId: COL(2), amount: 200_000 });
    expect(reason(over)).toBe('POS_PAYMENT_MISMATCH');
    const d = (await get(`/customers/${PHONE}/debt`)).json().data;
    expect(d.orders).toEqual([expect.objectContaining({ orderId: ID(5), remaining: 190_000 })]);
  });

  // [2026-12-10 Võ Hoàng] chốt 10/12 mục 5: màn Đơn hàng đọc nợ còn lại của đơn từ máy chủ (đơn + các lần thu nợ), không tự suy
  it('T6: chi tiết / danh sách đơn trả nợ còn lại của từng đơn', async () => {
    expect((await get(`/orders/${ID(4)}`)).json().data.debt).toEqual({ amount: 460_000, collected: 460_000, remaining: 0 });
    expect((await get(`/orders/${ID(5)}`)).json().data.debt).toEqual({ amount: 230_000, collected: 40_000, remaining: 190_000 });
    const list = (await get(`/reports/orders?from=${TODAY}&to=${TODAY}&branch=CN01`)).json().data;
    const items = (list.items ?? list) as { id: string; debt?: unknown }[];
    expect(items.find((o) => o.id === ID(5))?.debt).toEqual({ amount: 230_000, collected: 40_000, remaining: 190_000 });
  });

  // [2026-12-10 Võ Hoàng] chốt 10/12 mục 1: khách online đổi hàng + giao tới nhà + nợ phần chênh (công tắc bật)
  it('T7: đổi 1 hộp (330k) lấy 2 hộp (660k) kèm giao, đưa 130k, nợ 200k → đơn hoàn tất, có đơn giao, 131 tăng 200k', async () => {
    const paid = await post('/orders', order(ID(6), 2, { mode: 'cash', cashGiven: 660_000 }));
    expect(paid.statusCode, paid.body).toBe(201);
    const before = await acc('131');
    const R = ID(7);
    const r = await post('/exchanges', {
      id: R,
      return: { id: R, orderId: ID(6), branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'doi_tru', reason: 'Đổi hàng' },
      order: { ...order(ID(8), 2, { mode: 'split', parts: [{ method: 'doi_tru', amount: 330_000 }, { method: 'TM', amount: 130_000 }], debt: 200_000 }),
        delivery: { receiver: 'Chị Lan', phone: PHONE, address: '1 Lê Lợi', fee: 0 } },
    });
    expect(r.statusCode, r.body).toBe(201);
    expect((await get(`/orders/${ID(8)}`)).json().data).toMatchObject({ status: 'completed', debt: { amount: 200_000, remaining: 200_000 }, delivery: { receiver: 'Chị Lan' } });
    expect(await acc('131')).toBe(before + 200_000);
  });
});
