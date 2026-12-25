/**
 * NT-BH-139 — lệnh đọc hẹp cài đặt bán hàng cho cầu nối website: GET /api/v1/m/pos/sale-settings (pos.settings.read, quyền pos:settings-read
 * trong phạm vi khoá documents:write). Chỉ 11 khoá an toàn, cùng khuôn { values, keys } với admin/settings; khoá thiếu phạm vi → 403;
 * khoá của đơn vị nào đọc cài đặt của đơn vị đó. Dữ liệu giả.
 */
// [2026-12-23 11:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-139: test tích hợp lệnh đọc hẹp cài đặt bán hàng (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import * as auth from '@bizcity/platform/core/auth';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
/** 11 khoá cầu nối giữ (SAFE_VALUES + FEATURES của class-tgs-acc-masterdata-sync.php). */
const SAFE = ['featureCustomerEdit', 'featureInvoiceHold', 'featureManualPromoAll', 'featureOnlineOrders', 'featureSellOnCredit', 'featureShipCollect',
  'featureStockOthers', 'returnCrossShop', 'returnCrossShopOffShops', 'returnDays', 'returnDaysByShop'];

describe.skipIf(!HAS)('NT-BH-139 — pos.settings.read cho cầu nối website', () => {
  let A: TestCtx;
  let B: TestCtx;
  let app: FastifyInstance;
  let keyA = '';
  let keyB = '';
  let roKey = '';
  const get = (url: string, headers: Record<string, string>) => app.inject({ method: 'GET', url: `${M}${url}`, headers });
  const set = (ctx: TestCtx, key: string, value: unknown) => call(ctx, 'PUT', `/api/v1/settings/values/${key}`, { key, value });
  const newKey = async (ctx: TestCtx, scopes: string[]) => {
    const r = await call(ctx, 'POST', '/api/v1/api-keys', { name: `Website NT-BH-139 ${scopes.join('+')}`, scopes });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.data.key as string;
  };

  beforeAll(async () => {
    A = await setupTenant();
    B = await setupTenant();
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-139', trx as never); });
    app = await buildApp();
    for (const [k, v] of [['bizcity.pos.return_days', 7], ['bizcity.pos.return_cross_shop', false], ['bizcity.pos.feature_sell_on_credit', true],
      ['bizcity.pos.return_days_by_shop', ['CN02=10']], ['bizcity.pos.cash_diff_alert', 50_000]] as const) {
      const r = await set(A, k, v);
      expect(r.status, `${k} ${JSON.stringify(r.body)}`).toBe(200);
    }
    keyA = await newKey(A, ['documents:write']);
    keyB = await newKey(B, ['documents:write']);
    roKey = await newKey(A, ['reports:read']);
  });
  afterAll(async () => {
    await app?.close();
    await A?.app.close();
    await B?.app.close();
  });

  it('phạm vi khoá documents:write có pos:settings-read; reports:read không có', () => {
    expect(auth.scopePermissions(['documents:write'])).toContain('pos:settings-read');
    expect(auth.scopePermissions(['reports:read'])).not.toContain('pos:settings-read');
  });

  it('khoá website đọc được đúng 11 khoá an toàn, giá trị đang áp của đơn vị, cùng tên khoá cài đặt', async () => {
    const r = await get('/sale-settings', { 'x-api-key': keyA });
    expect(r.statusCode, r.body).toBe(200);
    const d = r.json().data as { values: Record<string, unknown>; keys: Record<string, string> };
    expect(Object.keys(d.values).sort()).toEqual(SAFE);
    expect(Object.keys(d.keys).sort()).toEqual(SAFE);
    expect(d.values).toMatchObject({ returnDays: 7, returnCrossShop: false, featureSellOnCredit: true, returnDaysByShop: ['CN02=10'] });
    expect(d.keys.returnDays).toBe('bizcity.pos.return_days');
    // khoá ngoài danh sách (két, kho, lý do, chế độ ghi sổ) không lộ
    for (const k of ['cashDiffAlert', 'cashShortReason', 'giftWarehouses', 'returnBadWarehouses', 'postingMode', 'billZMode', 'receiptLogoUrl']) expect(d.values, k).not.toHaveProperty(k);
  });

  it('cùng giá trị với admin/settings trên 11 khoá (cầu nối băm hai đường như nhau)', async () => {
    const narrow = (await get('/sale-settings', { 'x-api-key': keyA })).json().data;
    const full = await get('/admin/settings', { authorization: `Bearer ${A.token}` });
    expect(full.statusCode, full.body).toBe(200);
    const fv = full.json().data.values as Record<string, unknown>;
    expect(narrow.values).toEqual(Object.fromEntries(SAFE.map((k) => [k, fv[k]])));
  });

  it('khoá website không có quyền quản trị: admin/settings vẫn 403 (lệnh hẹp không mở rộng pos:report)', async () => {
    expect((await get('/admin/settings', { 'x-api-key': keyA })).statusCode).toBe(403);
  });

  it('khoá thiếu phạm vi (reports:read) → 403; không khoá → 401', async () => {
    expect((await get('/sale-settings', { 'x-api-key': roKey })).statusCode).toBe(403);
    expect((await get('/sale-settings', {})).statusCode).toBe(401);
  });

  it('cô lập đơn vị: khoá của đơn vị B đọc cài đặt của B (mặc định), không thấy giá trị của A', async () => {
    const r = await get('/sale-settings', { 'x-api-key': keyB });
    expect(r.statusCode, r.body).toBe(200);
    const v = r.json().data.values as Record<string, unknown>;
    expect(v).toMatchObject({ returnDays: 3, returnCrossShop: true, featureSellOnCredit: false, returnDaysByShop: [] });
  });

  it('không theo chi nhánh: cài đặt cả đơn vị, tham số chi nhánh không đổi kết quả và không lọc ra chi nhánh khác', async () => {
    const a = (await get('/sale-settings', { 'x-api-key': keyA })).json().data;
    const b = await get('/sale-settings?branch=CN02', { 'x-api-key': keyA });
    if (b.statusCode === 200) expect(b.json().data).toEqual(a);
    else expect(b.statusCode).toBe(400);
  });
});
