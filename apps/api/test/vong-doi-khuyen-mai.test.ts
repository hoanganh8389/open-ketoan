/**
 * VÒNG ĐỜI CHUNG — chương trình khuyến mại (module pos, loại `pos.promo`): chưa bật khâu ⇒ Duyệt như cũ; bật khâu ở HT12 ⇒ phải Gửi duyệt,
 * mỗi lần bấm Duyệt làm đúng một khâu (chưa phát hành), xong hết khâu mới Đã duyệt; sửa nháp đang trình ⇒ chạy lại từ đầu.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời khuyến mại (đóng góp)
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
import { setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!HAS)('vòng đời chung — chương trình khuyến mại', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `vd-km-${++k}-${Date.now()}` }) },
  });
  const nhap = (key: string, submit: boolean) => ({
    key, ruleContract: 'sale.promo.tiered@1', effectiveFrom: vnDate(-1), branchCodes: ['CN01'], submit,
    params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(10), skus: ['SUA330'], basis: 'qty', tiers: [{ min: 1, pct: 5 }] },
  });
  const tao = async (key: string, submit: boolean) => {
    const r = await req('POST', `${M}/promo/drafts`, nhap(key, submit));
    expect(r.statusCode, r.body).toBeLessThan(300);
    return String(r.json().data.draft.id);
  };
  const duyet = (id: string) => req('POST', `${M}/promo/drafts/${id}/approve`, {});

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:vong-doi-km', trx as never); });
    app = await buildApp();
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  it('chưa bật khâu: Duyệt một lần như cũ', async () => {
    const a = await duyet(await tao('KM-VD-1', true));
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().data.status).toBe('approved');
  });

  it('bật khâu: phải Gửi duyệt; mỗi lần Duyệt làm một khâu; sửa nháp đang trình chạy lại', async () => {
    const p = await req('PUT', '/api/v1/vong-doi/pos.promo', { type: 'pos.promo', khau: [{ key: 'mkt', label: 'Marketing duyệt', permission: 'pos:promo-approve', enabled: true }], reason: 'Thử' });
    expect(p.statusCode, p.body).toBe(200);
    const nhapChuaGui = await duyet(await tao('KM-VD-2', false));
    expect(nhapChuaGui.statusCode).toBe(409);
    expect(nhapChuaGui.json().error.message).toMatch(/Gửi duyệt trước/);

    const id = await tao('KM-VD-3', true);
    const k1 = await duyet(id);
    expect(k1.statusCode, k1.body).toBe(200);
    expect(k1.json().data).toMatchObject({ status: 'pending', khau: 'Marketing duyệt' });
    // Sửa và gửi lại ⇒ khâu chạy lại từ đầu.
    expect((await req('PUT', `${M}/promo/drafts/${id}`, nhap('KM-VD-3', true))).statusCode).toBeLessThan(300);
    expect((await duyet(id)).json().data).toMatchObject({ status: 'pending', khau: 'Marketing duyệt' });
    expect((await duyet(id)).json().data.status).toBe('approved');
  });
});
