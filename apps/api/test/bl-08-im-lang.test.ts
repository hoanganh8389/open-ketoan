// [2026-12-21 09:55 PM Johnny Chu - Chu Hoàng Anh] BL-08 — chống tái diễn open-silk L-234 qua máy chủ thật: cửa hàng im lặng quá 30 ngày vẫn bị báo thiếu
// [2026-12-22 02:26 PM Johnny Chu - Chu Hoàng Anh] FL-SO — open-silk đổi số bài học L-229 → L-234 (#904)
/**
 * GET /api/v1/m/pos/data-completeness, ngày D = 2026-12-20. Ca đặt thẳng vào bảng của module.
 *   A1 gửi hôm nay · A2 ca cuối cách 40 ngày · A3 ca cuối cách 40 ngày nhưng đã ngừng hoạt động · A4 chưa bao giờ mở ca (kho) · A5 ca đầu tiên mở sau ngày D.
 *   Đơn vị thứ hai có cùng mã A4 và có ca: không được lẫn sang đơn vị thứ nhất.
 */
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

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = existsSync(path.join(MOD('pos'), 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const D = '2026-12-20';

describe.skipIf(!HAS)('BL-08 — cửa hàng im lặng lâu vẫn phải gửi (máy chủ)', () => {
  let a: TestCtx; let b: TestCtx; let app: FastifyInstance;
  const tenantOf = async (c: TestCtx) => String((await db.selectFrom('tenants').select('id').where('code', '=', c.tenantCode).executeTakeFirstOrThrow()).id);
  const get = async (c: TestCtx, q = '') => {
    const r = await app.inject({ method: 'GET', url: `/api/v1/m/pos/data-completeness?date=${D}${q}`, headers: { authorization: `Bearer ${c.token}` } });
    expect(r.statusCode, r.body).toBe(200); return r.json().data as { expected: number; sent: number; missing: { code: string }[]; stores: { code: string; lastReceivedAt: string | null }[] };
  };

  beforeAll(async () => {
    a = await setupTenant(); b = await setupTenant();
    const [ta, tb] = [await tenantOf(a), await tenantOf(b)];
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-08', trx as never); });
    app = await buildApp();
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      for (const [t, code, active] of [[ta, 'A1', true], [ta, 'A2', true], [ta, 'A3', false], [ta, 'A4', true], [ta, 'A5', true], [tb, 'A4', true]] as const) {
        await sql`INSERT INTO branches (tenant_id, code, name, is_active) VALUES (${t}, ${code}, ${`Nơi ${code}`}, ${active})`.execute(trx);
      }
      for (const [t, code, at] of [[ta, 'A1', `${D}T01:00:00Z`], [ta, 'A2', '2026-11-10T01:00:00Z'], [ta, 'A2', '2026-11-01T01:00:00Z'], [ta, 'A3', '2026-11-10T01:00:00Z'], [ta, 'A5', '2026-12-21T01:00:00Z'], [tb, 'A4', '2026-11-05T01:00:00Z']] as const) {
        await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
          VALUES (${t}, ${`${code}-${at}`}, ${code}, 'closed', ${at}, 'test', 'Test', 0, ${at}::timestamptz + interval '8 hours', 'test', 0, 0, 0, '{"total": 100}')`.execute(trx);
      }
    });
  }, 300_000);
  afterAll(async () => { await Promise.all([app?.close(), a?.app.close(), b?.app.close()]); });

  it('ca cuối cách 40 ngày ⇒ vẫn bị báo thiếu, kèm lần gửi cuối; nơi đã ngừng, kho, và nơi mở sau ngày D thì không', async () => {
    const r = await get(a);
    expect(r).toMatchObject({ expected: 2, sent: 1 });
    expect(r.missing.map((m) => m.code)).toEqual(['A2']);
    expect(r.stores.find((s) => s.code === 'A2')!.lastReceivedAt).toBe('2026-11-10T09:00:00.000Z');
  });
  it('lọc chi nhánh áp cả cho phần ca cũ', async () => {
    expect((await get(a, '&branches=A1')).missing).toEqual([]);
    expect((await get(a, '&branches=A2')).missing.map((m) => m.code)).toEqual(['A2']);
  });
  it('đơn vị khác cùng mã chi nhánh không lẫn sang nhau', async () => {
    expect((await get(b)).missing.map((m) => m.code)).toEqual(['A4']);
  });
});
