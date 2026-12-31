/**
 * QUY TRÌNH DUYỆT — chương trình khuyến mại (pos.promo): chưa khai cấp ⇒ một lần Duyệt cuối, phát hành; bật / tắt ở HT12 không đổi điều đó.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời khuyến mại (đóng góp)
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
import { setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!HAS)('quy trình duyệt — chương trình khuyến mại', () => {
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

  it('bật quy trình (chưa khai cấp): vẫn một lần Duyệt cuối', async () => {
    const p = await req('PUT', '/api/v1/approval-flows/pos.promo', { type: 'pos.promo', on: true, levels: {}, reason: 'Thử quy trình' });
    expect(p.statusCode, p.body).toBe(200);
    const a = await duyet(await tao('KM-VD-2', true));
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().data.status).toBe('approved');
  });
});
