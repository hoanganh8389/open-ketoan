// [2026-12-16 12:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-126: khoá kết nối bot tạo từ BH17 — đúng phạm vi, thu hồi có hiệu lực ngay, chặn người không quyền (đóng góp)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const KEYS = '/api/v1/api-keys';
const FLAG = '/api/v1/settings/values/bizcity.pos.feature_online_orders';

describe('NT-BH-126 — khoá kết nối bot', () => {
  let ctx: TestCtx;
  const bot = (key: string, url: string) => ctx.app.inject({ method: 'GET', url, headers: { 'x-api-key': key } });
  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-126', trx as never); });
  });

  it('tạo khoá → bật công tắc → bot đọc được shop; khoá chỉ hiện một lần; thu hồi → 401 ngay', async () => {
    const made = await call(ctx, 'POST', KEYS, { name: 'Bot bán online', scopes: ['pos:online'] });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { id, key } = made.body.data as { id: string; key: string };
    const shops = '/api/v1/m/pos/online/bot/shops';
    expect((await bot(key, shops)).statusCode).toBe(403); // công tắc BH17 đang tắt
    expect((await call(ctx, 'PUT', FLAG, { value: true, reason: 'NT-BH-126' })).status).toBeLessThan(300);
    const r = await bot(key, shops);
    expect(r.statusCode, r.body).toBe(200);
    expect((await bot(key, '/api/v1/api-keys')).statusCode).toBe(403);
    const list = await call(ctx, 'GET', KEYS);
    expect(JSON.stringify(list.body)).not.toContain(key);
    expect(list.body.data.find((k: { id: string }) => k.id === id)).toMatchObject({ name: 'Bot bán online', scopes: ['pos:online'], revokedAt: null });
    expect((await call(ctx, 'DELETE', `${KEYS}/${id}`)).status).toBeLessThan(300);
    expect((await bot(key, shops)).statusCode).toBe(401);
  });

  it('người không có quyền users:write không xem, không tạo được khoá (FORBIDDEN)', async () => {
    const kt = await nguoiViTri(ctx);
    expect((await call(kt, 'GET', KEYS)).status).toBe(403);
    expect((await call(kt, 'POST', KEYS, { name: 'x', scopes: ['pos:online'] })).status).toBe(403);
  });
});
