/**
 * VÒNG ĐỜI CHUNG — phiếu bán nhập tay (module phieu-ban) qua ctx.port(APPROVAL).vongDoi: chưa bật khâu ⇒ Duyệt như cũ; đơn vị thêm khâu ở HT12
 * (PUT /api/v1/vong-doi/phieu-ban.doc) ⇒ phải Trình duyệt, làm khâu bằng đúng mã quyền, rồi mới Duyệt cuối; sửa phiếu đang trình ⇒ chạy lại từ đầu;
 * khâu theo ngưỡng tiền chỉ áp khi tổng tiền đạt ngưỡng.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời chung trên module (đóng góp)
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

describe.skipIf(!HAS)('vòng đời chung — phiếu bán nhập tay', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url: url.startsWith('/api/') ? url : `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `vd-pb-${++k}-${Date.now()}` }) },
  });
  const buoc = async (id: string) => (await req('GET', `/docs/${id}/trinh-duyet`)).json().data.buoc.map((b: { ten: string; trangThai: string }) => `${b.ten}:${b.trangThai}`);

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

  it('chưa bật khâu: Duyệt như cũ; HT12 liệt kê loại khai ở tệp quyền', async () => {
    const ds = (await req('GET', '/api/v1/vong-doi')).json().data.items as { type: string; moduleLabel: string; ban: { khau: unknown[] }[] }[];
    expect(ds.find((x) => x.type === 'phieu-ban.doc')).toMatchObject({ ban: [{ khau: [] }] });
    const d = (await req('POST', '/docs', sale())).json().data;
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:dang', 'Duyệt cuối, ghi sổ:cho']);
    const a = await req('POST', `/docs/${d.id}/approve`);
    expect(a.statusCode, a.body).toBe(200);
  });

  it('có khâu: Trình duyệt → làm khâu (đúng mã quyền) → Duyệt cuối; sửa phiếu đang trình thì chạy lại', async () => {
    const p = await req('PUT', '/api/v1/vong-doi/phieu-ban.doc', { type: 'phieu-ban.doc', khau: [
      { key: 'ktt', label: 'Kế toán trưởng duyệt', permission: 'phieu-ban:order-approve', enabled: true },
      { key: 'gd', label: 'Giám đốc duyệt', permission: 'phieu-ban:order-approve', enabled: true, minAmount: 10_000_000 },
    ] });
    expect(p.statusCode, p.body).toBe(200);
    const d = (await req('POST', '/docs', sale())).json().data;
    const som = await req('POST', `/docs/${d.id}/approve`);
    expect(som.statusCode).toBe(409);
    expect(som.json().error.message).toMatch(/chưa trình duyệt/);
    expect((await req('POST', `/docs/${d.id}/trinh`)).statusCode).toBe(200);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:xong', 'Kế toán trưởng duyệt:dang', 'Duyệt cuối, ghi sổ:cho']);
    expect((await req('POST', `/docs/${d.id}/approve`)).json().error.message).toMatch(/đang chờ khâu "Kế toán trưởng duyệt"/);
    // sửa phiếu đang trình → về chưa trình
    expect((await req('PUT', `/docs/${d.id}`, sale({ id: d.id, note: 'sửa' }))).statusCode).toBe(200);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:dang', 'Kế toán trưởng duyệt:cho', 'Duyệt cuối, ghi sổ:cho']);
    expect((await req('POST', `/docs/${d.id}/khau`)).statusCode).toBe(409);
    expect((await req('POST', `/docs/${d.id}/trinh`)).statusCode).toBe(200);
    expect((await req('POST', `/docs/${d.id}/khau`)).statusCode).toBe(200);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:xong', 'Kế toán trưởng duyệt:xong', 'Duyệt cuối, ghi sổ:dang']);
    const lichSu = (await req('GET', `/docs/${d.id}/trinh-duyet`)).json().data.lichSu.map((v: { ten: string }) => v.ten);
    expect(lichSu).toEqual(['Trình duyệt', 'Sửa phiếu — duyệt lại từ đầu', 'Trình duyệt', 'Kế toán trưởng duyệt']);
    const a = await req('POST', `/docs/${d.id}/approve`);
    expect(a.statusCode, a.body).toBe(200);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:xong', 'Kế toán trưởng duyệt:xong', 'Duyệt cuối, ghi sổ:xong']);
  });

  it('khâu theo ngưỡng tiền: phiếu lớn mới phải qua Giám đốc', async () => {
    const d = (await req('POST', '/docs', sale({ lines: [{ lineKey: 'L1', sku: 'SUA330', qty: 50, unitPrice: 300_000 }] }))).json().data;
    await req('POST', `/docs/${d.id}/trinh`);
    expect(await buoc(d.id)).toEqual(['Ghi nháp & trình duyệt:xong', 'Kế toán trưởng duyệt:dang', 'Giám đốc duyệt:cho', 'Duyệt cuối, ghi sổ:cho']);
  });
});
