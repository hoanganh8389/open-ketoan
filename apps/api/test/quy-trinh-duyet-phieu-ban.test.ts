/**
 * QUY TRÌNH DUYỆT — phiếu bán nhập tay (phieu-ban.doc, mặc định bật): Ghi nháp → Trình duyệt → Duyệt cấp 1 → Duyệt cuối, ghi sổ.
 * Sửa phiếu đang trình ⇒ chạy lại từ đầu. Đơn vị tắt cấp / tắt quy trình ở HT12 ⇒ Duyệt cuối thẳng.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời chung trên module (đóng góp)
// [2026-12-30 02:57 PM Nguyễn Văn Thủy] APPROVAL-FLOW — viết lại theo /api/v1/approval-flows (đóng góp)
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
const sale = (over: Record<string, unknown> = {}) => ({
  docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH001' },
  lines: [{ lineKey: 'L1', sku: 'SUA330', qty: 2, unitPrice: 300_000 }], payments: [], ...over,
});

describe.skipIf(!HAS)('quy trình duyệt — phiếu bán nhập tay', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url: url.startsWith('/api/') ? url : `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `vd-pb-${++k}-${Date.now()}` }) },
  });
  const buoc = async (id: string) => (await req('GET', `/docs/${id}/approval`)).json().data.buoc.map((b: { ten: string; trangThai: string }) => `${b.ten}:${b.trangThai}`);

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('phieu-ban', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:vong-doi-pb', trx as never); });
    app = await buildApp();
    void tenantId;
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA330', name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA330', { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH001', name: 'Đại lý An' })).status).toBeLessThan(300);
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  const quyTrinh = (body: { on: boolean; levels?: Record<string, boolean> }) => req('PUT', '/api/v1/approval-flows/phieu-ban.doc', { type: 'phieu-ban.doc', levels: {}, reason: 'Thử quy trình', ...body });

  it('bật: Trình duyệt → Duyệt cấp 1 → Duyệt cuối; sửa phiếu đang trình thì chạy lại', async () => {
    expect((await quyTrinh({ on: true })).statusCode).toBe(200); // helpers tắt sẵn cho phép thử cũ
    const ds = (await req('GET', '/api/v1/approval-flows')).json().data.items as { type: string; on: boolean }[];
    expect(ds.find((x) => x.type === 'phieu-ban.doc')).toMatchObject({ on: true });
    const d = (await req('POST', '/docs', sale())).json().data;
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:dang', 'Duyệt cấp 1:cho', 'Duyệt cuối, ghi sổ:cho']);
    const som = await req('POST', `/docs/${d.id}/approve`);
    expect(som.statusCode).toBe(409);
    expect(som.json().error.message).toMatch(/chưa trình duyệt/);
    expect((await req('POST', `/docs/${d.id}/submit`)).statusCode).toBe(200);
    expect((await req('POST', `/docs/${d.id}/approve`)).json().error.message).toMatch(/đang chờ "Duyệt cấp 1"/);
    expect((await req('PUT', `/docs/${d.id}`, sale({ id: d.id, note: 'sửa' }))).statusCode).toBe(200);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:dang', 'Duyệt cấp 1:cho', 'Duyệt cuối, ghi sổ:cho']);
    expect((await req('POST', `/docs/${d.id}/approve-step`)).statusCode).toBe(409);
    expect((await req('POST', `/docs/${d.id}/submit`)).statusCode).toBe(200);
    expect((await req('POST', `/docs/${d.id}/approve-step`)).statusCode).toBe(200);
    const lichSu = (await req('GET', `/docs/${d.id}/approval`)).json().data.lichSu.map((v: { ten: string }) => v.ten);
    expect(lichSu).toEqual(['Trình duyệt', 'Sửa phiếu — duyệt lại từ đầu', 'Trình duyệt', 'Duyệt cấp 1']);
    const a = await req('POST', `/docs/${d.id}/approve`);
    expect(a.statusCode, a.body).toBe(200);
  });

  it('đã duyệt cuối là chốt: không huỷ, không lập điều chỉnh', async () => {
    expect((await quyTrinh({ on: false })).statusCode).toBe(200);
    const d = (await req('POST', '/docs', sale())).json().data;
    expect((await req('POST', `/docs/${d.id}/approve`)).statusCode).toBe(200);
    expect((await req('POST', '/docs', sale({ adjustOf: { id: d.id, reason: 'Thử điều chỉnh' } }))).statusCode).toBe(409);
    expect((await quyTrinh({ on: true })).statusCode).toBe(200);
  });

  it('tắt cấp 1 hoặc tắt quy trình: Duyệt cuối thẳng', async () => {
    expect((await quyTrinh({ on: true, levels: { 'level-1': false } })).statusCode).toBe(200);
    const a = (await req('POST', '/docs', sale())).json().data;
    expect(await buoc(a.id)).toEqual(['Ghi nháp & trình duyệt:dang', 'Duyệt cuối, ghi sổ:dang']);
    expect((await req('POST', `/docs/${a.id}/approve`)).statusCode).toBe(200);
    expect((await quyTrinh({ on: false })).statusCode).toBe(200);
    const b = (await req('POST', '/docs', sale())).json().data;
    expect((await req('POST', `/docs/${b.id}/approve`)).statusCode).toBe(200);
    expect((await quyTrinh({ on: true })).statusCode).toBe(200);
  });
});
