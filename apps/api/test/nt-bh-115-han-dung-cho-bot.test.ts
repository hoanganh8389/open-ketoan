// [2026-12-11 11:48 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-115 hạn dùng cho bot (chốt 11/12 câu C4) (đóng góp)
/**
 * NT-BH-115 — bot đọc hạn dùng hàng ở shop (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C4):
 * - khung nhìn lõi bizcity_read.lot_on_hand (0232): tồn theo chi nhánh × kho × lô;
 * - tổng theo mã: còn tốt / cần đẩy bán theo % thời hạn còn lại (thời hạn sử dụng khai ở mặt hàng, mốc bizcity.pos.expiry_push_pct mặc định 30),
 *   quá hạn, không hạn, hạn gần nhất; mặt hàng chưa khai thời hạn thì chỉ hạn gần nhất; danh sách lô khi hỏi một mã;
 * - dùng chung hoa quả (ngày) và bánh kẹo (tháng); công tắc Đơn online tắt → 403; khoá không có pos:online → 403.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.lot_on_hand'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const plus = (d: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

type Item = { sku: string; qty: number; good: number | null; push: number | null; expired: number; noExpiry: number; nearestExp: string | null; daysLeft: number | null;
  lots?: { lotNo: string; expDate: string | null; daysLeft: number | null; pctLeft: number | null; state: string; stateLabel: string; qty: number }[] };

describe.skipIf(!HAS)('NT-BH-115 — hạn dùng cho bot', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let otherKey = '';
  const bot = (url: string, key = botKey) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { 'x-api-key': key } });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };
  const line = (i: number, sku: string, qty: number, lotNo: string, expDate: string | null) => ({
    lineKey: `l${i}`, sku, name: sku, unit: 'Cái', qty, ...(lotNo ? { lotNo } : {}), ...(expDate ? { expDate } : {}), taxCode: 'V08', taxAmount: 0, amountBeforeTax: qty * 1000,
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-115', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: ['DAU', 'KEO', 'NOHSD'].map((sku) => ({ sku, name: `Hàng ${sku}`, unit: 'Cái' })) })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/catalog/products/DAU', { shelfLife: { value: 4, unit: 'day', basis: 'receipt' } })).status).toBe(200);
    expect((await call(ctx, 'PUT', '/api/v1/catalog/products/KEO', { shelfLife: { value: 12, unit: 'month', basis: 'mfg' } })).status).toBe(200);
    const lines = [
      line(1, 'DAU', 5, 'D1', plus(1)), line(2, 'DAU', 6, 'D2', plus(3)),
      line(3, 'KEO', 10, 'K1', plus(60)), line(4, 'KEO', 20, 'K2', plus(180)), line(5, 'KEO', 3, 'K0', plus(-2)),
      line(6, 'NOHSD', 7, 'N1', plus(10)), line(7, 'NOHSD', 2, '', null),
    ];
    const total = lines.reduce((s, l) => s + l.amountBeforeTax, 0);
    const r = await call(ctx, 'POST', '/api/v1/documents', {
      docType: 'purchase', docKey: 'NM-115', branchCode: 'CN01', docNo: 'NM-115', docDate: '2026-10-01', partner: { code: 'NCC-115', name: 'NCC 115' },
      lines, totals: { beforeTax: total, tax: 0, total },
    });
    expect(r.body?.data?.status, JSON.stringify(r.body)).toBe('posted');
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 115', scopes: ['pos:online'] })).body.data.key;
    otherKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Đọc báo cáo', scopes: ['reports:read'] })).body.data.key;
  });
  afterAll(async () => { await app?.close(); });

  it('T1 — công tắc Đơn online tắt: 403; khoá không có pos:online: 403', async () => {
    expect((await bot('/online/bot/expiry?branch=CN01&skus=DAU')).statusCode).toBe(403);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-115' })).status).toBeLessThan(300);
    expect((await bot('/online/bot/expiry?branch=CN01&skus=DAU', otherKey)).statusCode).toBe(403);
  });

  it('T2 — tổng theo shop: hoa quả (ngày) và bánh kẹo (tháng) cùng một mốc 30%; chưa khai thời hạn chỉ hạn gần nhất; mã lạ báo problems', async () => {
    const r = ok<{ pushPct: number; items: Item[]; problems: { sku: string }[] }>(await bot('/online/bot/expiry?branch=CN01&skus=DAU,KEO,NOHSD,KHONGCO'));
    expect(r.pushPct).toBe(30);
    const by = new Map(r.items.map((i) => [i.sku, i]));
    expect(by.get('DAU')).toMatchObject({ qty: 11, good: 6, push: 5, expired: 0, nearestExp: plus(1), daysLeft: 1 });
    expect(by.get('KEO')).toMatchObject({ qty: 33, good: 20, push: 10, expired: 3, nearestExp: plus(60), daysLeft: 60 });
    expect(by.get('NOHSD')).toMatchObject({ qty: 9, good: null, push: null, noExpiry: 2, nearestExp: plus(10), daysLeft: 10 });
    expect(r.problems.map((p) => p.sku)).toEqual(['KHONGCO']);
  });

  it('T3 — danh sách lô của một mã (hạn sớm trước, số ngày còn, % còn, trạng thái); đổi mốc 60% → lô kẹo còn 50% thành cần đẩy', async () => {
    const r = ok<{ items: Item[] }>(await bot('/online/bot/expiry/KEO?branch=CN01'));
    expect(r.items[0]!.lots!.map((l) => [l.lotNo, l.daysLeft, l.state])).toEqual([['K0', -2, 'expired'], ['K1', 60, 'push'], ['K2', 180, 'good']]);
    expect(r.items[0]!.lots![1]).toMatchObject({ pctLeft: 16.6, stateLabel: 'Cần đẩy bán', qty: 10 });
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.expiry_push_pct', { value: 60, reason: 'NT-BH-115' })).status).toBeLessThan(300);
    const r2 = ok<{ pushPct: number; items: Item[] }>(await bot('/online/bot/expiry?branch=CN01&skus=KEO'));
    expect(r2).toMatchObject({ pushPct: 60, items: [expect.objectContaining({ good: 0, push: 30 })] });
  });
});
