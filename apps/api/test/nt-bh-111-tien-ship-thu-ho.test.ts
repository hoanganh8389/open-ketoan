/**
 * NT-BH-111 — tiền ship thu hộ (công tắc BH17): khách trả ship cùng đơn → phiếu bán không có khoản ship; phiếu thu riêng lý do
 * POS-SHIP-THU-HO Nợ 111 / 112 / Có 33888; ship không ghi nợ / QR; huỷ đơn huỷ theo; chốt ca cộng tiền ship tiền mặt vào két.
 */
// [2026-12-11 12:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-111: test tích hợp tiền ship thu hộ (đóng góp)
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
const order = (id: string, payment: unknown, ship?: number, extra: Record<string, unknown> = {}) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 1, clientUnitPrice: PRICE }], promotionSelections: [],
  payment, clientTotal: PRICE, coreVersion: '0.1.0', promotionsVersion: '', ...(ship ? { shipCollect: { amount: ship } } : {}), ...extra,
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000111${String(n).padStart(4, '0')}`;
const KEY = 'bizcity.pos.feature_ship_collect';

describe.skipIf(!HAS)('NT-BH-111 — tiền ship thu hộ', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-111-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const reason = (r: { json: () => { error?: { details?: { reason?: string } } } }) => r.json().error?.details?.reason;
  /** Số dư Nợ − Có của tài khoản (theo tiền tố) trên mọi bút toán của đơn vị. */
  const acc = async (prefix: string) => Number((await sql<{ n: string | null }>`
    SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-111', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA300', name: 'Sữa 300', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA300', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA300', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA300', 'Hộp', PRICE]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: công tắc tắt → đơn có tiền ship bị từ chối; bootstrap shipCollect = false', async () => {
    const r = await post('/orders', order(ID(1), { mode: 'cash', cashGiven: 330_000 }, 30_000));
    expect(r.statusCode, r.body).toBe(400);
    expect(reason(r)).toBe('POS_SHIP_COLLECT_OFF');
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ shipCollect: false, invoiceHold: false });
  });

  it('T2: bật — đơn 300k + ship 30k tiền mặt → tổng đơn 300k; doanh thu + thuế 300k; 33888 = 30k; 111 = 330k', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: true, reason: 'NT-BH-111' })).status).toBeLessThan(300);
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ shipCollect: true });
    const r = await post('/orders', order(ID(2), { mode: 'cash', cashGiven: 350_000 }, 30_000));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;

    expect(o).toMatchObject({ status: 'completed', total: PRICE, payment: { change: 20_000 }, shipCollect: { amount: 30_000, payments: [{ methodCode: 'TM', amount: 30_000 }] } });
    expect(o.shipCollect.docs).toEqual([expect.objectContaining({ docNo: `${o.code}-SH`, kind: 'receipt', status: 'posted' }), expect.objectContaining({ docNo: `${o.code}-SHK`, kind: 'journal', status: 'posted' })]);
    expect(await acc('511') + await acc('3331')).toBe(-PRICE);
    expect(await acc('3388')).toBe(-30_000);
    expect(await acc('111')).toBe(330_000);
    expect(await acc('131')).toBe(0);
  });

  it('T3: chia tiền — ship lấy từ tiền mặt trước; tiền mặt không đủ thì phần còn lại từ chuyển khoản (Nợ 112 / Có 33888)', async () => {
    const before = { tm: await acc('111'), ck: await acc('112'), ship: await acc('3388') };
    const r = await post('/orders', order(ID(3), { mode: 'split', parts: [{ method: 'TM', amount: 10_000 }, { method: 'CK', amount: 320_000 }] }, 30_000));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.shipCollect.payments).toEqual([{ methodCode: 'TM', amount: 10_000 }, { methodCode: 'CK', amount: 20_000 }]);
    expect(await acc('111') - before.tm).toBe(10_000);
    expect(await acc('112') - before.ck).toBe(320_000);
    expect(await acc('3388') - before.ship).toBe(-30_000);
  });

  it('T4: ship không trả bằng QR chờ tiền / ghi nợ phần ship', async () => {
    const qr = await post('/orders', order(ID(4), { mode: 'qr' }, 30_000));
    expect(reason(qr)).toBe('POS_SPLIT_MISMATCH');
    const mix = await post('/orders', order(ID(5), { mode: 'split', parts: [{ method: 'QR', amount: 330_000 }] }, 30_000));
    expect(reason(mix)).toBe('POS_SPLIT_MISMATCH');
  });

  it('T5: đơn QR chờ tiền (ship trả tiền mặt) bị huỷ → phiếu thu tiền ship đảo theo', async () => {
    const r = await post('/orders', order(ID(6), { mode: 'split', parts: [{ method: 'TM', amount: 30_000 }, { method: 'QR', amount: PRICE }] }, 30_000));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order).toMatchObject({ status: 'awaiting_payment', shipCollect: { payments: [{ methodCode: 'TM', amount: 30_000 }] } });
    const before = await acc('3388');
    const c = await post(`/orders/${ID(6)}/cancel`, { reason: 'Khách đổi ý (NT-BH-111 T5)' });
    expect(c.statusCode, c.body).toBeLessThan(300);
    expect(await acc('3388') - before).toBe(30_000);
  });

  it('T6: chốt ca — tiền ship tiền mặt nằm trong két (tiền mặt phải có), doanh thu ca không gồm ship; dòng "Tiền ship thu hộ"', async () => {
    const op = await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' });
    expect(op.statusCode, op.body).toBeLessThan(300);
    const r = await post('/orders', order(ID(7), { mode: 'cash', cashGiven: 330_000 }, 30_000));
    expect(r.statusCode, r.body).toBe(201);
    const cur = (await get('/shifts/current?branch=CN01')).json().data;
    expect(cur).toMatchObject({ orderCount: 1, total: PRICE, cashSales: 330_000, expectedCash: 330_000, shipCollected: 30_000, blockers: [] });
  });
});
