/**
 * NT-BH-118 — thông tin hoá đơn NHÁP từ máy bán (công tắc BH17 "Hoá đơn POS chờ kế toán phát hành" bật): thu ngân ghi người mua tuỳ ý,
 * không ô nào bắt buộc (có MST mà thiếu địa chỉ vẫn bán được) → đi kèm đơn vào hàng chờ BH27; kế toán sửa / bổ sung; phát hành chặn đơn có
 * người mua chưa đủ theo luật hoá đơn (NT-BH-034) và báo đúng ô. Công tắc tắt: như cũ.
 */
// [2026-12-11 03:28 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: test tích hợp người mua nháp máy bán → hàng chờ phát hành (đóng góp)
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
const A = 300_000;
const order = (id: string, extra: Record<string, unknown> = {}) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 1, clientUnitPrice: A }], promotionSelections: [],
  payment: { mode: 'cash', cashGiven: A }, clientTotal: A, coreVersion: '0.1.0', promotionsVersion: '', ...extra,
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000118${String(n).padStart(4, '0')}`;
const KEY = 'bizcity.pos.feature_invoice_hold';
type Hold = { orderId: string; buyer: Record<string, string> | null; buyerProblem: { field: string; message: string } | null };

describe.skipIf(!HAS)('NT-BH-118 — hoá đơn nháp từ máy bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-118-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const hold = async (id: string): Promise<Hold> => {
    const r = await get('/einvoice-holds?branch=CN01&status=any');
    expect(r.statusCode, r.body).toBe(200);
    return (r.json().data as Hold[]).find((x) => x.orderId === id)!;
  };
  const events = async (id: string) => (await sql<{ data: { buyer?: Record<string, string> } }>`
    SELECT data FROM event_outbox WHERE tenant_id = ${tenantId} AND type = 'pos.einvoice.requested' AND subject = ${`pos.order:${id}`} ORDER BY id`.execute(db)).rows.map((r) => r.data);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-118', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA300', name: 'Sữa 300', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA300', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA300', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA300', 'Hộp', A]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: công tắc tắt — đơn kèm hoá đơn nháp vẫn bán như cũ, không vào hàng chờ', async () => {
    const r = await post('/orders', order(ID(1), { einvoiceDraft: { companyName: 'Công ty A', taxCode: '0101234567' } }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.einvoiceHold).toBeUndefined();
    expect((await get('/einvoice-holds')).statusCode).toBe(403);
  });

  it('T2: bật — có MST mà thiếu địa chỉ vẫn bán được; người mua nháp vào hàng chờ, BH27 báo thiếu Địa chỉ', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: true, reason: 'NT-BH-118' })).status).toBeLessThan(300);
    const r = await post('/orders', order(ID(2), { einvoiceDraft: { companyName: 'Công ty A', taxCode: '0101234567', email: 'ketoan@a.vn', address: '' } }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.einvoiceHold).toEqual({ status: 'waiting' });
    const h = await hold(ID(2));
    expect(h.buyer).toEqual({ companyName: 'Công ty A', taxCode: '0101234567', email: 'ketoan@a.vn' });
    expect(h.buyerProblem?.field).toBe('address');
    // Khách lẻ không ghi gì: không có người mua nháp, không cảnh báo.
    const r2 = await post('/orders', order(ID(3)));
    expect(r2.statusCode, r2.body).toBe(201);
    expect(await hold(ID(3))).toMatchObject({ buyer: null, buyerProblem: null });
  });

  it('T3: phát hành chặn đơn thiếu địa chỉ (báo ô), đơn khách lẻ vẫn gửi; kế toán bổ sung địa chỉ (gộp vào nháp) rồi phát hành được', async () => {
    const r = await post('/einvoice-holds/issue', { orderIds: [ID(2), ID(3)] });
    expect(r.statusCode, r.body).toBe(200);
    const res = r.json().data as { orderId: string; ok: boolean; field?: string; message?: string }[];
    expect(res.find((x) => x.orderId === ID(2))).toMatchObject({ ok: false, field: 'address' });
    expect(res.find((x) => x.orderId === ID(3))).toMatchObject({ ok: true });
    expect(await events(ID(2))).toHaveLength(0);
    const e = await post(`/einvoice-holds/${ID(2)}/edit`, { buyer: { address: '1 Tràng Tiền, Hà Nội' }, reason: 'Bổ sung địa chỉ' });
    expect(e.statusCode, e.body).toBe(200);
    expect(await hold(ID(2))).toMatchObject({
      buyer: { companyName: 'Công ty A', taxCode: '0101234567', email: 'ketoan@a.vn', address: '1 Tràng Tiền, Hà Nội' }, buyerProblem: null,
    });
    const ok = await post('/einvoice-holds/issue', { orderIds: [ID(2)] });
    expect(ok.json().data[0]).toMatchObject({ ok: true });
    expect((await events(ID(2)))[0]?.buyer).toMatchObject({ taxCode: '0101234567', address: '1 Tràng Tiền, Hà Nội' });
  });

  it('T4: MST sai khuôn vẫn bán được (nháp); phát hành báo ô Mã số thuế', async () => {
    const r = await post('/orders', order(ID(4), { einvoiceDraft: { companyName: 'Công ty B', taxCode: '123', address: 'HN' } }));
    expect(r.statusCode, r.body).toBe(201);
    expect((await hold(ID(4))).buyerProblem?.field).toBe('taxCode');
    const res = (await post('/einvoice-holds/issue', { orderIds: [ID(4)] })).json().data;
    expect(res[0]).toMatchObject({ ok: false, field: 'taxCode' });
  });

  it('T5: khách theo SĐT mang MST ở ô khách → người mua nháp gồm tên, SĐT, MST', async () => {
    const r = await post('/orders', order(ID(5), { customer: { phone: '0900118005', name: 'Chị Lan', taxCode: '0109876543', address: 'Hải Phòng' } }));
    expect(r.statusCode, r.body).toBe(201);
    expect(await hold(ID(5))).toMatchObject({ buyer: { name: 'Chị Lan', phone: '0900118005', taxCode: '0109876543', address: 'Hải Phòng' }, buyerProblem: null });
  });
});
