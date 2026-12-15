/**
 * NT-BH-123 — (1) két phải có của ca trừ tiền mặt mang đi bằng phiếu chuyển tiền lập trong ca (khung nhìn đọc 0243); (2) BH27 cảnh báo
 * đơn ngày trước còn chờ phát hành ghi rõ ngày + cửa hàng (meta.lateDays).
 */
// [2026-12-14 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: test tích hợp ca bán + phiếu chuyển tiền, cảnh báo BH27 theo ngày (đóng góp)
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
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.cash_transfers'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const PRICE = 300_000;
const order = (id: string, payment: unknown) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 1, clientUnitPrice: PRICE }], promotionSelections: [],
  payment, clientTotal: PRICE, coreVersion: '0.1.0', promotionsVersion: '',
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000123${String(n).padStart(4, '0')}`;
const transfer = (no: string, amount: number, p: Record<string, unknown> = {}) => ({
  docType: 'cash_transfer', docKey: `pos:CN01:${no}`, version: 1, branchCode: 'CN01', docNo: no, docDate: TODAY,
  description: 'CN01 nộp tiền két vào ngân hàng', toBranchCode: 'CN01', fromMethodCode: 'TM', toMethodCode: 'CK', status: 'sent', totals: { total: amount }, ...p,
});

describe.skipIf(!HAS)('NT-BH-123 — két phải có trừ phiếu chuyển tiền; BH27 cảnh báo theo ngày', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-bh-123-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const push = async (docs: unknown[]) => {
    const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents/batch', payload: { documents: docs } as never, headers: { 'x-api-key': ctx.apiKey } });
    expect(r.statusCode, r.body).toBe(200);
    for (const d of r.json().data) expect(d.status, JSON.stringify(d)).toBe('posted');
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-123', trx as never); });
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

  it('T1: phiếu trước giờ mở ca không tính; đầu ca 5.000.000, bán 300.000 tiền mặt, nộp ngân hàng 5.000.000 trong ca → phải có 300.000', async () => {
    await push([transfer('CT0000', 700_000)]); // lập trước khi mở ca → không thuộc ca
    const op = await post('/shifts/open', { openingCash: 5_000_000, branchCode: 'CN01' });
    expect(op.statusCode, op.body).toBeLessThan(300);
    expect((await post('/orders', order(ID(1), { mode: 'cash', cashGiven: PRICE }))).statusCode).toBe(201);
    await push([transfer('CT0001', 5_000_000)]);
    const cur = (await get('/shifts/current?branch=CN01')).json().data;
    expect(cur).toMatchObject({ cashSales: PRICE, cashTransferOut: 5_000_000, cashTransferIn: 0, expectedCash: PRICE });
    expect(cur.cashTransfers).toEqual([{ docNo: 'CT0001', amount: -5_000_000, toBranchCode: 'CN01', toBankCode: null }]);
  });

  it('T2: chuyển khoản → chuyển khoản không đụng két; chốt ca đếm 300.000 → lệch 0, không lập phiếu thiếu két; BH15 cột Chuyển tiền −5.000.000', async () => {
    await push([transfer('CT0002', 2_000_000, { fromMethodCode: 'CK', toMethodCode: 'CK' })]);
    const cur = (await get('/shifts/current?branch=CN01')).json().data;
    expect(cur.expectedCash).toBe(PRICE);
    const c = await post('/shifts/close', { shiftId: cur.id, countedCash: PRICE });
    expect(c.statusCode, c.body).toBeLessThan(300);
    expect(c.json().data).toMatchObject({ expectedCash: PRICE, difference: 0 });
    expect(c.json().data.journal ?? null).toBeNull();
    const s = (await get(`/admin/shifts?from=${TODAY}&to=${TODAY}`)).json().data.find((x: { id: string }) => x.id === cur.id);
    expect(s).toMatchObject({ expectedCash: PRICE, cashTransferNet: -5_000_000, difference: 0 });
  });

  it('T3: khung nhìn chỉ đọc — ghi bị chặn', async () => {
    await expect(sql`DELETE FROM bizcity_read.cash_transfers WHERE doc_no = 'CT0001'`.execute(db)).rejects.toThrow();
  });

  it('T4: BH27 — đơn ngày trước còn chờ → meta.lateDays theo ngày (cũ trước) + cửa hàng', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_invoice_hold', { value: true, reason: 'NT-BH-123' })).status).toBeLessThan(300);
    for (const n of [11, 12, 13]) expect((await post('/orders', order(ID(n), { mode: 'cash', cashGiven: PRICE }))).statusCode).toBe(201);
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`UPDATE mod_pos.einvoice_holds SET business_date = ${TODAY}::date - 3 WHERE tenant_id = ${tenantId} AND order_id IN (${ID(11)}, ${ID(12)})`.execute(trx);
      await sql`UPDATE mod_pos.einvoice_holds SET business_date = ${TODAY}::date - 1 WHERE tenant_id = ${tenantId} AND order_id = ${ID(13)}`.execute(trx);
    });
    const day = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
    const l = await get('/einvoice-holds');
    expect(l.statusCode, l.body).toBe(200);
    expect(l.json().meta.late).toBe(3);
    expect(l.json().meta.lateDays).toEqual([
      { date: day(3), count: 2, branches: [{ code: 'CN01', count: 2 }] },
      { date: day(1), count: 1, branches: [{ code: 'CN01', count: 1 }] },
    ]);
    // Bấm ngày trên cảnh báo = lọc đúng ngày đó, Chờ + Lỗi.
    const d = await get(`/einvoice-holds?from=${day(3)}&to=${day(3)}&status=open`);
    expect(d.json().data.map((x: { orderId: string }) => x.orderId).sort()).toEqual([ID(11), ID(12)]);
  });
});
