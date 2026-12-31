/**
 * NT-BH-130 P3 — BH10 nút Phát hành hoá đơn: phiếu đã ghi sổ + người mua đủ luật → Đang phát hành + sự kiện phieu-ban.einvoice.requested
 * (phiên bản sổ, người mua, dòng bỏ tích Xuất VAT); website (khoá documents:write) báo lỗi → Lỗi, phát hành lại; báo thành công → Đã phát hành,
 * số hoá đơn vào phiếu, khoá ô Xuất VAT; đang / đã phát hành chặn Huỷ + Lập điều chỉnh; kết quả sai phiên bản → 409 stale.
 */
// [2026-12-17 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P3: test tích hợp phát hành hoá đơn BH10 (đóng góp)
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

const DIR = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/phieu-ban';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** Phiếu bán 2 hộp SUA330 giá trước thuế 300.000 (thuế 8 %) = 648.000, ghi nợ khách KH001. */
const sale = (over: Record<string, unknown> = {}) => ({
  docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH001' },
  lines: [{ lineKey: 'L1', sku: 'SUA330', qty: 2, unitPrice: 300_000 }], payments: [], note: 'Bán buôn', ...over,
});

describe.skipIf(!HAS)('NT-BH-130 P3 — BH10 phát hành hoá đơn', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let siteKey = '';
  let k = 0;
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown, headers?: Record<string, string>) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { ...(headers ?? auth()), ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-130-p3-${++k}-${Date.now()}` }) },
  });
  const events = async (id: string) => (await sql<{ data: Record<string, unknown> }>`
    SELECT data FROM event_outbox WHERE tenant_id = ${tenantId} AND type = 'phieu-ban.einvoice.requested' AND subject = ${`phieu-ban.doc:${id}`} ORDER BY id`.execute(db)).rows.map((r) => r.data);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('phieu-ban', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-130-p3', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA330', name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA330', { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH001', name: 'Đại lý An' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    const created = await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Website (NT-BH-130 P3)', scopes: ['documents:write'] });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    siteKey = created.body.data.key as string;
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  const lap = async (over: Record<string, unknown> = {}) => {
    const r = await req('POST', '/docs', sale(over));
    expect(r.statusCode, r.body).toBeLessThan(300);
    const id = r.json().data.id as string;
    const a = await req('POST', `/docs/${id}/approve`);
    expect(a.statusCode, a.body).toBe(200);
    return id;
  };

  it('T1: nháp chưa phát hành được; người mua thiếu địa chỉ khi có MST → chặn, chỉ ô', async () => {
    const r = await req('POST', '/docs', sale());
    const draft = r.json().data.id as string;
    const n = await req('POST', `/docs/${draft}/einvoice`);
    expect(n.statusCode).toBe(409);
    expect(n.json().error.message).toContain('chưa ghi sổ');
    const id = await lap({ buyer: { companyName: 'Công ty A', taxCode: '0101234567' } });
    const b = await req('POST', `/docs/${id}/einvoice`);
    expect(b.statusCode).toBe(409);
    expect(b.json().error.details).toMatchObject({ field: 'buyer.address' });
    expect(await events(id)).toHaveLength(0);
  });

  let id = '';
  let version = 0;
  it('T2: phát hành (sửa người mua lúc bấm) → Đang phát hành + sự kiện mang phiên bản sổ, người mua, dòng bỏ tích Xuất VAT', async () => {
    // Phiếu đã ghi sổ thiếu địa chỉ người mua: sửa người mua ngay lúc bấm Phát hành (người mua không vào sổ).
    id = await lap({ buyer: { companyName: 'Công ty A', taxCode: '0101234567' } });
    const r = await req('POST', `/docs/${id}/einvoice`, { buyer: { companyName: 'Công ty A', taxCode: '0101234567', address: 'Hà Nội', email: 'a@a.vn' } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ einvoice: { status: 'issuing' }, buyer: { address: 'Hà Nội' } });
    version = r.json().data.einvoice.version as number;
    expect(version).toBeGreaterThan(0);
    const ev = await events(id);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ docId: id, branchCode: 'CN01', version, buyer: { taxCode: '0101234567', address: 'Hà Nội' }, excludedLineKeys: [] });
    // Đang phát hành: bấm lại, huỷ, lập điều chỉnh đều chặn.
    expect((await req('POST', `/docs/${id}/einvoice`)).statusCode).toBe(409);
    const h = await req('POST', `/docs/${id}/cancel`, { reason: 'thử' });
    expect(h.statusCode).toBe(409);
    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] GHI-SO-CHOT — phiếu đã duyệt cuối là chốt: huỷ bị chặn trước cả khâu xét đang phát hành (đóng góp)
    expect(h.json().error.message).toMatch(/đang phát hành|duyệt cuối là chốt/);
    const dc = await req('POST', '/docs', sale({ adjustOf: { id, reason: 'thử' } }));
    expect(dc.statusCode).toBe(409);
  });

  it('T3: website báo lỗi → Lỗi; sai phiên bản → 409 stale; phát hành lại; báo thành công → Đã phát hành, số hoá đơn vào phiếu, khoá Xuất VAT', async () => {
    const site = { 'x-api-key': siteKey };
    const stale = await req('POST', `/docs/${id}/einvoice-result`, { version: version + 5, ok: true, invoiceNo: 'X' }, site);
    expect(stale.statusCode, stale.body).toBe(409);
    expect(stale.json().error.details).toMatchObject({ stale: true });
    const bad = await req('POST', `/docs/${id}/einvoice-result`, { version, ok: false, message: 'Viettel: sai MST' }, site);
    expect(bad.statusCode, bad.body).toBe(200);
    expect(bad.json().data.einvoice).toMatchObject({ status: 'error', error: 'Viettel: sai MST' });
    const again = await req('POST', `/docs/${id}/einvoice`);
    expect(again.statusCode, again.body).toBe(200);
    expect(await events(id)).toHaveLength(2);
    const ok = await req('POST', `/docs/${id}/einvoice-result`, { version, ok: true, invoiceNo: 'C26TAA-0000130', serial: 'C26TAA' }, site);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().data).toMatchObject({ accepted: true, einvoice: { status: 'issued', invoiceNo: 'C26TAA-0000130' }, invoice: { no: 'C26TAA-0000130', serial: 'C26TAA' }, xuatVatKhoa: true });
    // Báo lại cùng kết quả: nhận, không đổi.
    const dup = await req('POST', `/docs/${id}/einvoice-result`, { version, ok: true, invoiceNo: 'C26TAA-0000130' }, site);
    expect(dup.statusCode).toBe(200);
    expect(dup.json().data.accepted).toBe(true);
    // Đã phát hành: không phát hành lại, không huỷ, không lập điều chỉnh.
    expect((await req('POST', `/docs/${id}/einvoice`)).json().error.message).toContain('đã phát hành');
    expect((await req('POST', `/docs/${id}/cancel`, { reason: 'thử' })).json().error.message).toMatch(/đã phát hành hoá đơn số C26TAA-0000130|duyệt cuối là chốt/);
    expect((await req('POST', '/docs', sale({ adjustOf: { id, reason: 'thử' } }))).statusCode).toBe(409);
  });

  it('T4: khoá chỉ đọc không báo kết quả được', async () => {
    const ro = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Chỉ đọc', scopes: ['reports:read'] })).body.data.key as string;
    expect((await req('POST', `/docs/${id}/einvoice-result`, { version, ok: true, invoiceNo: 'X' }, { 'x-api-key': ro })).statusCode).toBe(403);
  });
});
