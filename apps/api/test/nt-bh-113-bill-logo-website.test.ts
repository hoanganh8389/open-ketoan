/**
 * NT-BH-113 — bill máy bán: logo + website / Facebook chung cả công ty khai ở BH17 (2 khoá bizcity.pos.receipt_*), máy bán đọc qua bootstrap.
 * Tên shop + SĐT mỗi shop khai ở màn Cài đặt của máy bán (website shop) — không qua kế toán.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-113: test tích hợp cài đặt bill máy bán (đóng góp)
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

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const LOGO = 'bizcity.pos.receipt_logo_url';
const WEB = 'bizcity.pos.receipt_website';

describe.skipIf(!HAS)('NT-BH-113 — logo + website trên bill máy bán (BH17)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  const boot = async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/m/pos/bootstrap?branchCode=CN01', headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data;
  };
  const put = async (key: string, value: unknown) => (await call(ctx, 'PUT', `/api/v1/settings/values/${key}`, { value, reason: 'NT-BH-113' })).status;

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-113', trx as never); });
    app = await buildApp();
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: chưa khai → bootstrap receipt trống (bill không in logo / website)', async () => {
    expect((await boot()).receipt).toEqual({ logoUrl: '', website: '' });
  });

  it('T2: BH17 ghi logo + website → máy bán đọc được', async () => {
    expect(await put(LOGO, 'https://cdn.example.vn/logo.png')).toBeLessThan(300);
    expect(await put(WEB, 'fb.com/otchuong')).toBeLessThan(300);
    expect((await boot()).receipt).toEqual({ logoUrl: 'https://cdn.example.vn/logo.png', website: 'fb.com/otchuong' });
  });

  it('T3: logo không phải đường dẫn ảnh (http/https hoặc /…) → bỏ, website vẫn in', async () => {
    expect(await put(LOGO, 'javascript:alert(1)')).toBeLessThan(300);
    expect((await boot()).receipt).toEqual({ logoUrl: '', website: 'fb.com/otchuong' });
  });
});
