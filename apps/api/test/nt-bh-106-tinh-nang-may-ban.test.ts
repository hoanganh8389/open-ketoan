/**
 * NT-BH-106 — khối "Tính năng máy bán" ở BH17 (mặc định tắt):
 *   - BH17 đọc / ghi ba công tắc; bootstrap của máy bán trả `features`; bật "mọi nhân viên quà tay / giảm tay" → `manualPromo` bật (chốt 09/12);
 *   - xem tồn cửa hàng cùng chi nhánh / vùng (`GET /m/pos/stock/others`): tắt → 403; bật → các cửa hàng cùng cấp cha, không gồm
 *     cửa hàng mình, không gồm cửa hàng khác vùng; chỉ số lượng.
 */
// [2026-12-08 09:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-106: test tích hợp (đóng góp)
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
import { nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const SKU = 'SUA106';

describe.skipIf(!HAS)('NT-BH-106 — tính năng máy bán (BH17)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: auth() });
  const setKey = async (key: string, value: unknown) => expect((await call(ctx, 'PUT', `/api/v1/settings/values/${key}`, { key, value })).status).toBeLessThan(300);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-106', trx as never); });
    app = await buildApp();
    // Vùng CN01: CH02, CH03; HN01 không thuộc vùng nào.
    for (const b of [{ code: 'CH02', name: 'Cửa hàng 02' }, { code: 'CH03', name: 'Cửa hàng 03' }, { code: 'HN01', name: 'Hà Nội 01' }]) expect((await call(ctx, 'POST', '/api/v1/branches', b)).status).toBe(201);
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'), level = 'shop'
               WHERE tenant_id = ${tenantId} AND code IN ('CH02', 'CH03')`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 106', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const [code, branchCode] of [['CH02-K1', 'CH02'], ['CH03-K1', 'CH03'], ['HN01-K1', 'HN01']] as const) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name: `Kho bán ${branchCode}`, isDefault: true })).status).toBe(201);
    }
    await nhapTon(ctx, 'CH03', [[SKU, 7, 'Hộp']], '2026-10-01', 'NHAP-106-CH03', 'CH03-K1');
    await nhapTon(ctx, 'HN01', [[SKU, 9, 'Hộp']], '2026-10-01', 'NHAP-106-HN01', 'HN01-K1');
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T1: mặc định tắt — BH17 và bootstrap báo tắt; xem tồn shop khác bị chặn', async () => {
    const s = (await get('/admin/settings')).json().data;
    expect(s.values).toMatchObject({ featureCustomerEdit: false, featureStockOthers: false, featureManualPromoAll: false });
    expect(s.keys).toMatchObject({ featureCustomerEdit: 'bizcity.pos.feature_customer_edit', featureStockOthers: 'bizcity.pos.feature_stock_others', featureManualPromoAll: 'bizcity.pos.feature_manual_promo_all' });
    const b = await get('/bootstrap?branch=CH02');
    expect(b.statusCode, b.body).toBe(200);
    // [2026-12-11 11:24 AM Võ Hoàng] NGHIEM-THU — NT-BH-110 / NT-BH-111: thêm hai công tắc hoá đơn chờ phát hành / tiền ship thu hộ, mặc định tắt (đóng góp)
    expect(b.json().data.features).toEqual({ customerEdit: false, stockOthers: false, sellOnCredit: false, onlineOrders: false, invoiceHold: false, shipCollect: false, giftZ: true, decimalQty: false });
    expect(b.json().data.manualPromo).toBe(false); // chưa có tên trong danh sách BH18 thẻ Kiểm soát
    expect((await get(`/stock/others?skus=${SKU}&branch=CH02`)).statusCode).toBe(403);
  });

  it('T2: bật ở BH17 — bootstrap trả features bật; bật quà tay / giảm tay cho mọi nhân viên thì manualPromo bật dù không có tên trong danh sách', async () => {
    await setKey('bizcity.pos.feature_customer_edit', true);
    await setKey('bizcity.pos.feature_stock_others', true);
    await setKey('bizcity.pos.feature_manual_promo_all', true);
    const d = (await get('/bootstrap?branch=CH02')).json().data;
    expect(d.features).toEqual({ customerEdit: true, stockOthers: true, sellOnCredit: false, onlineOrders: false, invoiceHold: false, shipCollect: false, giftZ: true, decimalQty: false });
    expect(d.manualPromo).toBe(true);
  });

  it('T3: tồn cửa hàng cùng vùng — CH02 thấy CH03 (7), không thấy chính mình, không thấy HN01 khác vùng', async () => {
    const r = await get(`/stock/others?skus=${SKU}&branch=CH02`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toEqual({ region: 'CN01', shops: [{ branch: 'CH03', branchName: 'Cửa hàng 03', stock: [{ sku: SKU, available: 7 }] }] });
  });

  it('T4: cửa hàng không thuộc vùng nào → danh sách rỗng; thiếu mã hàng → báo lỗi', async () => {
    expect((await get(`/stock/others?skus=${SKU}&branch=HN01`)).json().data).toEqual({ region: null, shops: [] });
    expect((await get('/stock/others?branch=CH02')).statusCode).toBe(400);
    // [2026-12-10 11:50 PM Johnny Chu - Chu Hoàng Anh] POS-SKUS — mọi dạng "không có mã" đều 400 và chỉ ra ô skus: thiếu / rỗng / chỉ khoảng
    // trắng bị chặn ở khuôn input (lỗi chuẩn của lõi, fields[].path = skus); chỉ dấu phẩy qua khuôn, bị handler chặn bằng câu riêng
    for (const q of ['', 'skus=', 'skus=%20%20']) {
      const r = await get(`/stock/others?${q}${q ? '&' : ''}branch=CH02`);
      expect(r.statusCode, `${q}: ${r.body}`).toBe(400);
      expect(r.json().error.fields?.map((f: { path: string }) => f.path), q).toEqual(['skus']);
    }
    const commas = await get('/stock/others?skus=,%20,&branch=CH02');
    expect(commas.statusCode, commas.body).toBe(400);
    expect(commas.json().error.message).toBe('Chọn mã hàng để xem tồn');
  });
});
