/**
 * NT-BH-110 — hoá đơn POS chờ kế toán phát hành (công tắc BH17, màn BH27): đơn vào hàng chờ; kế toán sửa tự do (sổ sửa theo: chứng từ bán
 * phiên bản mới; chênh lệch thu thêm / chi trả lại); phát hành → sự kiện pos.einvoice.requested; website báo kết quả; đơn QR chờ tiền khoá sửa;
 * chốt ca chỉ cảnh báo.
 */
// [2026-12-11 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: test tích hợp hàng chờ phát hành hoá đơn (đóng góp)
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
const B = 100_000;
const order = (id: string, payment: unknown, lines = [{ lineId: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 2, clientUnitPrice: A }]) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines, promotionSelections: [], payment, clientTotal: lines.reduce((t, l) => t + l.unitQty * l.clientUnitPrice, 0), coreVersion: '0.1.0', promotionsVersion: '',
});
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000110${String(n).padStart(4, '0')}`;
const KEY = 'bizcity.pos.feature_invoice_hold';

describe.skipIf(!HAS)('NT-BH-110 — hoá đơn POS chờ kế toán phát hành', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let siteKey = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown, h: Record<string, string> = headers()) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...h, 'idempotency-key': `nt-bh-110-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const reason = (r: { json: () => { error?: { details?: { reason?: string } } } }) => r.json().error?.details?.reason;
  const acc = async (prefix: string) => Number((await sql<{ n: string | null }>`
    SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);
  const rev = async () => (await acc('511')) + (await acc('3331'));
  const events = async (id: string) => (await sql<{ data: { version: number; code: string } }>`
    SELECT data FROM event_outbox WHERE tenant_id = ${tenantId} AND type = 'pos.einvoice.requested' AND subject = ${`pos.order:${id}`} ORDER BY id`.execute(db)).rows.map((r) => r.data);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-110', trx as never); });
    app = await buildApp();
    for (const [sku, name] of [['SUA300', 'Sữa 300'], ['SUA100', 'Sữa 100']]) {
      expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku, name, unit: 'Hộp' }] })).status).toBeLessThan(300);
      expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    }
    await nhapTon(ctx, 'CN01', [['SUA300', 1000, 'Hộp'], ['SUA100', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA300', 'Hộp', A], ['SUA100', 'Hộp', B]]);
    // Khoá cài đặt website: phạm vi mặc định documents:write mang quyền báo kết quả phát hành.
    const created = await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Website (NT-BH-110)', scopes: ['documents:write'] });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    siteKey = created.body.data.key as string;
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: công tắc tắt — đơn không vào hàng chờ, BH27 báo tắt, bootstrap invoiceHold = false', async () => {
    const r = await post('/orders', order(ID(1), { mode: 'cash', cashGiven: 2 * A }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.einvoiceHold).toBeUndefined();
    const l = await get('/einvoice-holds');
    expect(l.statusCode).toBe(403);
    expect(l.body).toContain('POS_EINVOICE_HOLD_OFF');
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ invoiceHold: false });
  });

  it('T2: bật — bán 2 đơn → 2 dòng Chờ phát hành; đơn mang einvoiceHold', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: true, reason: 'NT-BH-110' })).status).toBeLessThan(300);
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ invoiceHold: true });
    for (const n of [2, 3]) {
      const r = await post('/orders', order(ID(n), { mode: 'cash', cashGiven: 2 * A }));
      expect(r.statusCode, r.body).toBe(201);
      expect(r.json().data.order.einvoiceHold).toEqual({ status: 'waiting' });
    }
    const l = await get('/einvoice-holds?branch=CN01');
    expect(l.statusCode, l.body).toBe(200);
    expect(l.json().data.map((x: { orderId: string; status: string; total: number; editable: boolean }) => [x.orderId, x.status, x.total, x.editable]).sort())
      .toEqual([[ID(2), 'waiting', 2 * A, true], [ID(3), 'waiting', 2 * A, true]]);
    expect(l.json().meta.late).toBe(0);
  });

  it('T3: sửa giảm 2 × 300.000 → 2 × 270.000 — sổ sửa theo; phiếu chi trả khách 60.000; nhật ký sửa', async () => {
    const before = { rev: await rev(), tm: await acc('111'), ar: await acc('131') };
    const d = (await get(`/einvoice-holds/${ID(2)}`)).json().data;
    const noMethod = await post(`/einvoice-holds/${ID(2)}/edit`, { lines: [{ ...d.lines[0], unitPrice: 270_000 }], reason: 'Sai giá bán' });
    expect(reason(noMethod), noMethod.body).toBe('POS_SPLIT_MISMATCH');
    const r = await post(`/einvoice-holds/${ID(2)}/edit`, { lines: [{ ...d.lines[0], unitPrice: 270_000 }], reason: 'Sai giá bán', methodCode: 'TM' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ status: 'waiting', total: 540_000, paidTotal: 540_000, ledgerVersion: 2, editCount: 1 });
    expect(r.json().data.edits[0]).toMatchObject({ reason: 'Sai giá bán', before: { total: 600_000 }, after: { total: 540_000 }, settle: { kind: 'refund', methodCode: 'TM', amount: 60_000, status: 'posted' } });
    expect(await rev() - before.rev).toBe(60_000);
    expect(await acc('111') - before.tm).toBe(-60_000);
    expect(await acc('131') - before.ar).toBe(0);
    const o = (await get(`/orders/${ID(2)}`)).json().data;
    expect(o).toMatchObject({ total: 540_000 });
  });

  it('T4: sửa tự do — đổi hàng, thêm dòng quà, tăng tổng → bắt chọn hình thức thu thêm (Nợ 112 / Có 131)', async () => {
    const before = { rev: await rev(), ck: await acc('112'), ar: await acc('131') };
    const lines = [
      { lineKey: 'l1', sku: 'SUA300', unitName: 'Hộp', unitQty: 2, unitPrice: A },
      { sku: 'SUA100', unitName: 'Hộp', unitQty: 1, unitPrice: B },
      { sku: 'SUA100', unitName: 'Hộp', unitQty: 1, unitPrice: 0, isGift: true },
    ];
    const r = await post(`/einvoice-holds/${ID(3)}/edit`, { lines, reason: 'Khách lấy thêm 1 hộp + quà', methodCode: 'CK' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ total: 2 * A + B, paidTotal: 2 * A + B, editCount: 1 });
    expect(r.json().data.lines.map((l: { sku: string; amount: number; isGift: boolean }) => [l.sku, l.amount, l.isGift])).toEqual([['SUA300', 2 * A, false], ['SUA100', B, false], ['SUA100', 0, true]]);
    expect(await rev() - before.rev).toBe(-B);
    expect(await acc('112') - before.ck).toBe(B);
    expect(await acc('131') - before.ar).toBe(0);
  });

  it('T5: phát hành → Đang phát hành + sự kiện mang phiên bản bản sao; website báo lỗi → Lỗi; phát hành lại; báo thành công → Đã phát hành; đơn đã phát hành không sửa', async () => {
    const r = await post('/einvoice-holds/issue', { orderIds: [ID(2)] });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toEqual([expect.objectContaining({ orderId: ID(2), ok: true })]);
    const ev = await events(ID(2));
    expect(ev).toHaveLength(1);
    const version = ev[0]!.version;
    expect(version).toBe(2);
    expect((await get(`/einvoice-holds/${ID(2)}`)).json().data.status).toBe('issuing');
    const site = { 'x-api-key': siteKey };
    const stale = await post(`/einvoice-holds/${ID(2)}/result`, { version: 1, ok: true, invoiceNo: 'X' }, site);
    expect(stale.statusCode, stale.body).toBe(409);
    expect(stale.json().error.details).toMatchObject({ stale: true });
    const bad = await post(`/einvoice-holds/${ID(2)}/result`, { version, ok: false, message: 'Viettel: sai MST' }, site);
    expect(bad.statusCode, bad.body).toBe(200);
    expect(bad.json().data).toMatchObject({ status: 'error', error: 'Viettel: sai MST' });
    expect((await post('/einvoice-holds/issue', { orderIds: [ID(2)] })).json().data[0].ok).toBe(true);
    const ok = await post(`/einvoice-holds/${ID(2)}/result`, { version, ok: true, invoiceNo: 'C26TAA-0000123', lookupCode: 'ABC' }, site);
    expect(ok.json().data).toMatchObject({ status: 'issued', invoiceNo: 'C26TAA-0000123', lookupCode: 'ABC' });
    const again = await post(`/einvoice-holds/${ID(2)}/edit`, { reason: 'Đổi người mua', buyer: { name: 'Cty A' } });
    expect(again.json().error?.details?.lock, again.body).toBe('issued');
    // Khoá chỉ đọc báo cáo (không có documents:write) không báo kết quả được.
    const ro = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Chỉ đọc', scopes: ['reports:read'] })).body.data.key as string;
    expect((await post(`/einvoice-holds/${ID(3)}/result`, { version: 1, ok: true, invoiceNo: 'X' }, { 'x-api-key': ro })).statusCode).toBe(403);
  });

  it('T6: đơn QR chờ tiền khoá sửa; chốt ca chỉ cảnh báo đơn còn chờ phát hành', async () => {
    const q = await post('/orders', order(ID(4), { mode: 'qr' }));
    expect(q.statusCode, q.body).toBe(201);
    const e = await post(`/einvoice-holds/${ID(4)}/edit`, { reason: 'Đổi người mua', buyer: { name: 'Cty B' } });
    expect(e.json().error?.details?.lock, e.body).toBe('awaiting_payment');
    expect(e.body).toContain('chờ tiền QR');
    const op = await post('/shifts/open', { openingCash: 0, branchCode: 'CN01' });
    expect(op.statusCode, op.body).toBeLessThan(300);
    const cur = (await get('/shifts/current?branch=CN01')).json().data;
    expect(cur.warnings).toEqual([expect.objectContaining({ kind: 'einvoice_waiting', count: 2 })]);
  });
});
