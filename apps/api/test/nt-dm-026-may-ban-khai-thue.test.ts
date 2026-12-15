/**
 * NT-DM-026 — máy bán với mặt hàng Không khai thuế (chốt 14/12):
 *   - danh mục máy bán (catalog/snapshot) trả declareTax; mã thường mặc định true, bỏ tích ở DM10 → false; sendTax (ô Gửi lên thuế, mã Z) giữ nguyên;
 *   - đơn có dòng thu tiền của mặt hàng Không khai thuế: dòng ở bill chính nhưng sendTax = false (website / plugin hoá đơn loại khỏi hoá đơn
 *     điện tử → không vào tờ khai GTGT), dòng khai thuế giữ sendTax = true; không tách bill Z (có tiền, phiếu thu khớp tổng);
 *   - mod_pos.order_lines.send_tax = false cho dòng đó; doanh thu vẫn đủ tổng đơn; sổ kho dòng đó cờ khong_hoa_don (trừ tồn không HĐ).
 */
// [2026-12-14 11:22 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: máy bán đọc ô Khai thuế (đóng góp)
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
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000826${String(n).padStart(4, '0')}`;

describe.skipIf(!HAS)('NT-DM-026 — máy bán và mặt hàng Không khai thuế', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-dm-026-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  type P = { sku: string; sendTax: boolean; declareTax: boolean };
  const product = async (sku: string) => ((await get('/catalog/snapshot?branch=CN01')).json().data.items as P[]).find((p) => p.sku === sku);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-dm-026', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'KT-CO', name: 'Sữa khai thuế', unit: 'Hộp' }, { sku: 'KT-KHONG', name: 'Sữa không khai thuế', unit: 'Hộp' }] })).status).toBeLessThan(300);
    for (const sku of ['KT-CO', 'KT-KHONG']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['KT-CO', 50, 'Hộp'], ['KT-KHONG', 50, 'Hộp']]);
    await khaiGia(tenantId, [['KT-CO', 'Hộp', 108_000], ['KT-KHONG', 'Hộp', 54_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('danh mục máy bán: mặc định declareTax = true; bỏ tích ở DM10 → false, sendTax giữ true', async () => {
    expect(await product('KT-KHONG')).toMatchObject({ sendTax: true, declareTax: true });
    const r = await call(ctx, 'PUT', '/api/v1/catalog/products/KT-KHONG', { declareTax: false });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(await product('KT-KHONG')).toMatchObject({ sendTax: true, declareTax: false });
    expect(await product('KT-CO')).toMatchObject({ sendTax: true, declareTax: true });
  });

  it('đơn có dòng Không khai thuế thu tiền: ở bill chính, sendTax = false (không lên hoá đơn); dòng khai thuế giữ true; không tách bill Z', async () => {
    const total = 108_000 + 54_000;
    const r = await post('/orders', {
      id: ID(1), branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
      lines: [{ lineId: 'l1', sku: 'KT-CO', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 108_000 }, { lineId: 'l2', sku: 'KT-KHONG', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 54_000 }],
      promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '',
    });
    expect(r.statusCode, r.body).toBeLessThan(300);
    const o = r.json().data.order as { total: number; lines: { sku: string; sendTax: boolean }[]; zBill?: unknown };
    expect(o.total).toBe(total);
    expect(Object.fromEntries(o.lines.map((l) => [l.sku, l.sendTax]))).toEqual({ 'KT-CO': true, 'KT-KHONG': false });
    expect(o.zBill).toBeUndefined();
    const rows = await sql<{ sku: string; send_tax: boolean }>`SELECT sku, send_tax FROM mod_pos.order_lines WHERE tenant_id = ${tenantId} ORDER BY sku`.execute(db);
    expect(Object.fromEntries(rows.rows.map((x) => [x.sku, x.send_tax]))).toEqual({ 'KT-CO': true, 'KT-KHONG': false });
    // Sổ kho: dòng xuất bán của mặt hàng Không khai thuế mang cờ không hoá đơn (trừ tồn không HĐ), dòng khai thuế có hoá đơn.
    const kho = await sql<{ sku: string; hoa_don: string }>`
      SELECT sku, hoa_don FROM inventory_movements
       WHERE tenant_id = ${tenantId} AND qty < 0 AND sku IN ('KT-CO', 'KT-KHONG') ORDER BY sku`.execute(db);
    expect(Object.fromEntries(kho.rows.map((x) => [x.sku, x.hoa_don]))).toEqual({ 'KT-CO': 'co_hoa_don', 'KT-KHONG': 'khong_hoa_don' });
  });
});
