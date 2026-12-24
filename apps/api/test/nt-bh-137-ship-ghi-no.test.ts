/**
 * NT-BH-137 — đơn ship ghi nợ cả tiền hàng lẫn tiền ship (công tắc BH17 "Bán ghi nợ" + "Tiền ship thu hộ"): phần thu thật trả ship trước,
 * phần ship thiếu thành nợ ship (`snapshot.debt.ship`); phiếu kế toán `-SHK` ghi đủ ship (Nợ 1311 khách / Có 33888), ghi sổ ngay;
 * Thu nợ trả ship trước — dòng đối trừ trỏ thẳng `-SHK`, rồi phiếu bán. Số còn nợ của riêng đơn = số tiền QR trên bill.
 */
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: test tích hợp đơn ship ghi nợ, thu nợ trả ship trước (đóng góp)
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
const SHIP = 30_000;
const PHONE = (n: number) => `09121370${String(n).padStart(2, '0')}`;
const order = (id: string, payment: unknown, phone: string, ship = SHIP) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { phone, name: `Khách ${phone}` },
  lines: [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 1, clientUnitPrice: PRICE }], promotionSelections: [],
  payment, clientTotal: PRICE, coreVersion: '0.1.0', promotionsVersion: '', ...(ship ? { shipCollect: { amount: ship } } : {}),
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000137${String(n).padStart(4, '0')}`;
const COL = (n: number) => `0193a1b2-0000-7000-8000-00000c37${String(n).padStart(4, '0')}`;
const DEBT_KEY = 'bizcity.pos.feature_sell_on_credit';
const SHIP_KEY = 'bizcity.pos.feature_ship_collect';
const shkKey = (id: string) => `pos:CN01:ship-kc:${id}`;
const saleKey = (id: string) => `pos:CN01:sale:${id}`;

describe.skipIf(!HAS)('NT-BH-137 — đơn ship ghi nợ, QR bill, thu nợ trả ship trước', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-137-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const reason = (r: { json: () => { error?: { details?: { reason?: string } } } }) => r.json().error?.details?.reason;
  const setFlag = async (key: string, on: boolean) => expect((await call(ctx, 'PUT', `/api/v1/settings/values/${key}`, { value: on, reason: 'NT-BH-137' })).status).toBeLessThan(300);
  /** Số dư Nợ − Có của tài khoản (theo tiền tố) trên mọi bút toán của đơn vị. */
  const acc = async (prefix: string) => Number((await sql<{ n: string | null }>`
    SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);
  /** Khoản công nợ 1311 của một chứng từ (theo docKey): số tiền + đã đối trừ. */
  const debtItem = async (docKey: string) => {
    const r = (await sql<{ amount: string; settled_amount: string; side: string }>`
      SELECT i.amount, i.settled_amount, i.side FROM debt_items i JOIN accounting_events e ON e.id = i.event_id
       WHERE e.tenant_id = ${tenantId} AND e.doc_key = ${docKey} AND i.account_code LIKE '131%'`.execute(db)).rows[0];
    return r ? { side: r.side, amount: Number(r.amount), settled: Number(r.settled_amount) } : null;
  };
  const balance = async (phone: string) => (await get(`/customers/${phone}/debt`)).json().data.balance as number;
  const debtOf = async (id: string) => (await get(`/orders/${id}`)).json().data.debt;
  const collect = (n: number, phone: string, amount: number, method = 'CK', orderId?: string) =>
    post(`/customers/${phone}/debt/collect`, { collectionId: COL(n), branchCode: 'CN01', name: `Khách ${phone}`, amount, method, ...(orderId ? { orderId } : {}) });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-137', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA300', name: 'Sữa 300', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA300', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA300', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA300', 'Hộp', PRICE]]);
    await setFlag(SHIP_KEY, true);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: Bán ghi nợ tắt — ship thiếu → POS_SPLIT_MISMATCH (như NT-BH-111); ship đủ mà ghi nợ hàng → POS_DEBT_OFF', async () => {
    const short = await post('/orders', order(ID(1), { mode: 'cash', cashGiven: 0, debt: PRICE + SHIP }, PHONE(1)));
    expect(short.statusCode, short.body).toBe(400);
    expect(reason(short)).toBe('POS_SPLIT_MISMATCH');
    const off = await post('/orders', order(ID(1), { mode: 'cash', cashGiven: SHIP, debt: PRICE }, PHONE(1)));
    expect(reason(off)).toBe('POS_DEBT_OFF');
  });

  it('T2 (V1): bật cả hai — chưa trả gì, nợ 330k → 511+3331 = 300k; 131 khách = 330k; 33888 = 30k; không có -SH; debt.ship = 30k', async () => {
    await setFlag(DEBT_KEY, true);
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ sellOnCredit: true, shipCollect: true });
    const r = await post('/orders', order(ID(2), { mode: 'cash', cashGiven: 0, debt: PRICE + SHIP }, PHONE(2)));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;
    expect(o).toMatchObject({ status: 'completed', total: PRICE, debt: { amount: 330_000, ship: SHIP }, shipCollect: { amount: SHIP, debt: SHIP, payments: [] } });
    expect(o.shipCollect.docs).toEqual([expect.objectContaining({ docNo: `${o.code}-SHK`, kind: 'journal', amount: SHIP, status: 'posted' })]);
    expect(await acc('511') + await acc('3331')).toBe(-PRICE);
    expect(await acc('3388')).toBe(-SHIP);
    expect(await acc('111')).toBe(0);
    expect(await balance(PHONE(2))).toBe(330_000);
    // Số tiền QR trên bill = số còn nợ của riêng đơn.
    expect(await debtOf(ID(2))).toEqual({ amount: 330_000, collected: 0, remaining: 330_000, ship: SHIP, shipRemaining: SHIP });
    expect(await debtItem(shkKey(ID(2)))).toEqual({ side: 'debit', amount: SHIP, settled: 0 });
    const d = (await get(`/customers/${PHONE(2)}/debt`)).json().data;
    expect(d.orders).toEqual([expect.objectContaining({ orderId: ID(2), remaining: 330_000, shipRemaining: SHIP,
      parts: [{ docKey: shkKey(ID(2)), amount: SHIP }, { docKey: saleKey(ID(2)), amount: PRICE }] })]);
  });

  it('T3 (V3): đưa 20k tiền mặt → -SH 20k tiền mặt, -SHK 30k; nợ 310k (ship 10k); két +20k', async () => {
    const before = { tm: await acc('111'), ship: await acc('3388') };
    const r = await post('/orders', order(ID(3), { mode: 'cash', cashGiven: 20_000, debt: 310_000 }, PHONE(3)));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;
    expect(o).toMatchObject({ debt: { amount: 310_000, ship: 10_000 }, shipCollect: { amount: SHIP, debt: 10_000, payments: [{ methodCode: 'TM', amount: 20_000 }] } });
    expect(o.shipCollect.docs).toEqual([
      expect.objectContaining({ docNo: `${o.code}-SH`, kind: 'receipt', amount: 20_000, status: 'posted' }),
      expect.objectContaining({ docNo: `${o.code}-SHK`, kind: 'journal', amount: SHIP, status: 'posted' }),
    ]);
    expect(await acc('111') - before.tm).toBe(20_000);
    expect(await acc('3388') - before.ship).toBe(-SHIP);
    expect(await balance(PHONE(3))).toBe(310_000);
  });

  it('V2 / V4: đưa 50k → ship đã thu đủ, nợ 280k không có phần ship; trả đủ 330k → không nợ', async () => {
    const v2 = await post('/orders', order(ID(4), { mode: 'cash', cashGiven: 50_000, debt: 280_000 }, PHONE(4)));
    expect(v2.statusCode, v2.body).toBe(201);
    expect(v2.json().data.order.debt).toEqual({ amount: 280_000 });
    expect(v2.json().data.order.shipCollect).not.toHaveProperty('debt');
    const v4 = await post('/orders', order(ID(5), { mode: 'cash', cashGiven: 330_000 }, PHONE(4)));
    expect(v4.statusCode, v4.body).toBe(201);
    expect(v4.json().data.order).not.toHaveProperty('debt');
    expect(v4.json().data.order.shipCollect).toMatchObject({ amount: SHIP, payments: [{ methodCode: 'TM', amount: SHIP }] });
  });

  it('ship vẫn không trả bằng QR chờ tiền: QR 330k không ghi nợ → từ chối; QR 300k + nợ 30k → ship thành nợ', async () => {
    const qr = await post('/orders', order(ID(6), { mode: 'split', parts: [{ method: 'QR', amount: 330_000 }] }, PHONE(6)));
    expect(reason(qr)).toBe('POS_SPLIT_MISMATCH');
    const qrDebt = await post('/orders', order(ID(7), { mode: 'split', parts: [{ method: 'QR', amount: PRICE }], debt: SHIP }, PHONE(6)));
    expect(qrDebt.statusCode, qrDebt.body).toBe(201);
    expect(qrDebt.json().data.order).toMatchObject({ status: 'awaiting_payment', debt: { amount: SHIP, ship: SHIP }, shipCollect: { amount: SHIP, debt: SHIP } });
  });

  it('T6: huỷ đơn chưa thu nợ (đơn QR chờ tiền ở trên) → phiếu bán và -SHK đảo; 131, 33888 của khách về như trước', async () => {
    const before = { ship: await acc('3388') };
    expect(await balance(PHONE(6))).toBe(330_000);
    const c = await post(`/orders/${ID(7)}/cancel`, { reason: 'Khách đổi ý (NT-BH-137 T6)' });
    expect(c.statusCode, c.body).toBeLessThan(300);
    expect(await acc('3388') - before.ship).toBe(SHIP);
    expect(await balance(PHONE(6))).toBe(0);
  });

  it('T4: Thu nợ 330k chuyển khoản sau T2 → một phiếu thu, hai dòng đối trừ (-SHK 30k trước, phiếu bán 300k); 131 về 0; gửi lại không ghi hai lần', async () => {
    const before = { ck: await acc('112') };
    const r = await collect(1, PHONE(2), 330_000);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ amount: 330_000, balance: 0, allocations: [{ orderId: ID(2), amount: 330_000, ship: SHIP, shipDocKey: shkKey(ID(2)) }] });
    const ev = (await sql<{ payload: { lines: { amount: number; invoiceDocKey?: string }[] } }>`
      SELECT payload FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${`pos:CN01:debt-receipt:${COL(1)}`}`.execute(db)).rows[0]!;
    expect(ev.payload.lines.map((l) => [l.invoiceDocKey, l.amount])).toEqual([[shkKey(ID(2)), SHIP], [saleKey(ID(2)), PRICE]]);
    // Lõi đối trừ được vào phiếu kế toán -SHK (settleAgainst theo docKey, cùng đối tượng + tài khoản 1311).
    expect(await debtItem(shkKey(ID(2)))).toEqual({ side: 'debit', amount: SHIP, settled: SHIP });
    expect(await debtItem(saleKey(ID(2)))).toEqual({ side: 'debit', amount: PRICE, settled: PRICE });
    expect(await balance(PHONE(2))).toBe(0);
    expect(await acc('112') - before.ck).toBe(330_000);
    expect(await debtOf(ID(2))).toEqual({ amount: 330_000, collected: 330_000, remaining: 0, ship: SHIP, shipRemaining: 0 });
    const again = await collect(1, PHONE(2), 330_000);
    expect(again.json().data).toMatchObject({ replayed: true });
    expect(await acc('112') - before.ck).toBe(330_000);
  });

  it('T5 / T12 (V5): đơn V1 mới, Thu nợ 10k → đối trừ -SHK 10k; còn nợ 320k (ship 20k); thu tiếp 100k → 20k ship + 80k hàng; in lại QR 220k', async () => {
    expect((await post('/orders', order(ID(8), { mode: 'cash', cashGiven: 0, debt: 330_000 }, PHONE(5)))).statusCode).toBe(201);
    const r = await collect(2, PHONE(5), 10_000, 'TM', ID(8));
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data.allocations).toEqual([expect.objectContaining({ orderId: ID(8), amount: 10_000, ship: 10_000 })]);
    expect(await debtItem(shkKey(ID(8)))).toEqual({ side: 'debit', amount: SHIP, settled: 10_000 });
    expect(await debtItem(saleKey(ID(8)))).toEqual({ side: 'debit', amount: PRICE, settled: 0 });
    expect(await debtOf(ID(8))).toEqual({ amount: 330_000, collected: 10_000, remaining: 320_000, ship: SHIP, shipRemaining: 20_000 });
    const more = await collect(3, PHONE(5), 100_000);
    expect(more.statusCode, more.body).toBe(200);
    expect(more.json().data.allocations).toEqual([expect.objectContaining({ orderId: ID(8), amount: 100_000, ship: 20_000 })]);
    expect(await debtItem(shkKey(ID(8)))).toEqual({ side: 'debit', amount: SHIP, settled: SHIP });
    expect(await debtItem(saleKey(ID(8)))).toEqual({ side: 'debit', amount: PRICE, settled: 80_000 });
    expect((await debtOf(ID(8))).remaining).toBe(220_000);
    expect(await balance(PHONE(5))).toBe(220_000);
  });

  it('T13: đơn ghi nợ không có ship (đơn cũ) → xem nợ, thu nợ như trước (một dòng trỏ phiếu bán)', async () => {
    expect((await post('/orders', order(ID(9), { mode: 'cash', cashGiven: 100_000, debt: 200_000 }, PHONE(7), 0))).statusCode).toBe(201);
    expect(await debtOf(ID(9))).toEqual({ amount: 200_000, collected: 0, remaining: 200_000 });
    const r = await collect(4, PHONE(7), 50_000, 'TM');
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data.allocations).toEqual([{ orderId: ID(9), code: expect.any(String), saleDocKey: saleKey(ID(9)), amount: 50_000 }]);
    expect(await debtItem(saleKey(ID(9)))).toEqual({ side: 'debit', amount: 200_000, settled: 50_000 });
  });

  it('T8: chế độ "Sau khi chốt ngày" — phiếu bán ghi nợ, -SHK và -SH của đơn có nợ ship ghi sổ ngay, không vào hàng chờ', async () => {
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantId}`.execute(db);
    const r = await post('/orders', order(ID(10), { mode: 'cash', cashGiven: 20_000, debt: 310_000 }, PHONE(8)));
    expect(r.statusCode, r.body).toBe(201);
    const docs = r.json().data.order.shipCollect.docs as { kind: string; status: string }[];
    expect(docs.find((d) => d.kind === 'journal')?.status).toBe('posted');
    expect(docs.find((d) => d.kind === 'receipt')?.status).toBe('posted');
    expect(await debtItem(shkKey(ID(10)))).toEqual({ side: 'debit', amount: SHIP, settled: 0 });
    expect(await debtItem(saleKey(ID(10)))).toMatchObject({ side: 'debit', amount: PRICE });
    expect(await balance(PHONE(8))).toBe(310_000);
  });
});
