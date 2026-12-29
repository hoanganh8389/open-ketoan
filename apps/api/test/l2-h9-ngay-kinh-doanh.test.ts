// [2026-12-27 12:45 AM Võ Hoàng] L2-H9 — chốt ngày, việc cần làm, làm mới mã QR theo ngày kinh doanh của cửa hàng (mốc cắt), chạy trên API thật (đóng góp)
/**
 * Phần còn lại của L2-H9 (BL-30-HOI-TU-LANE-2 §3, §4; ghi chú L2-H9-NOI): chỗ so `business_date` với "hôm nay" dùng ngày kinh doanh
 * của cửa hàng theo mốc cắt (`modules/pos/api/business-day.ts`), không dùng ngày lịch giờ Việt Nam.
 * Ca: CN01 mốc 04:00, CN02 để 00:00; lúc 01:30 ngày D (giờ Việt Nam):
 *   - CN01 đang ở ngày D-1: chốt ngày D bị chặn ("ngày chưa tới"); ngày D-1 chưa là việc cần làm; đơn QR bán ngày D-1 vẫn làm mới mã được.
 *   - CN02 đã sang ngày D: ngày D-1 là việc cần làm; đơn QR bán ngày D-1 không làm mới mã được (POS_QR_EXPIRED).
 * Giờ máy chủ giả lập bằng đồng hồ giả chỉ cho `Date` (vitest), đặt 01:30 giờ Việt Nam của ngày lịch hôm nay — chạy ở giờ nào cũng cùng kết quả.
 * CSDL, đơn vị, module POS, chứng từ là thật; không mock cổng sổ.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
/** Ngày lịch giờ Việt Nam hôm nay (D) và hôm trước (D-1), tính một lần lúc nạp tệp. */
const D = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const D1 = new Date(Date.parse(`${D}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
/** 01:30 sáng ngày D giờ Việt Nam. */
const LUC_0130 = new Date(`${D}T01:30:00+07:00`);
const ID = (n: number) => `0193a1b2-0000-7000-8000-000000b029${String(n).padStart(2, '0')}`;

const order = (id: string, branchCode: string, businessDate: string, payment: unknown = { mode: 'cash', cashGiven: 330_000 }) => ({
  id, branchCode, businessDate, shiftId: `l2h9-${branchCode}-${businessDate}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA330', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }], promotionSelections: [],
  payment, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('L2-H9 ngày kinh doanh theo mốc cắt: chốt ngày, việc cần làm, làm mới mã QR', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: auth() });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...auth(), 'idempotency-key': `l2-h9-${++k}-${Date.now()}` } });
  /** Đặt giờ máy chủ 01:30 ngày D (chỉ `Date`; hẹn giờ, CSDL vẫn chạy thật). */
  const luc0130 = () => vi.useFakeTimers({ toFake: ['Date'], now: LUC_0130 });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    // Mặc định chủ chốt: ghi sổ sau khi chốt ngày (helper đặt "ngay" cho phép thử cũ) ⇒ đơn tiền mặt vào hàng chờ của ngày bán.
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantId}`.execute(db);
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l2-h9-ngay-kinh-doanh', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA330', name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA330', { taxOutCode: 'R08' })).status).toBe(200);
    for (const b of ['CN01', 'CN02']) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: `${b}-K1`, branchCode: b, name: `Kho ${b}`, isDefault: true })).status).toBeLessThan(300);
      await nhapTon(ctx, b, [['SUA330', 100, 'Hộp']]);
    }
    await khaiGia(tenantId, [['SUA330', 'Hộp', 330_000]]);
    // CN01 cắt ngày 04:00, CN02 để mốc chung 00:00 (ghi phiên bản có lịch sử qua API cài đặt thật).
    const put = await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.day_cutoff_by_shop', { value: ['CN01=04:00'], reason: 'L2-H9 (thử): CN01 cắt ngày 04:00' });
    expect(put.status, JSON.stringify(put.body)).toBeLessThan(300);
    // Mỗi cửa hàng một đơn tiền mặt và một đơn QR chờ tiền, bán ngày D-1.
    for (const [n, b] of [[1, 'CN01'], [2, 'CN02']] as const) {
      const r = await post('/orders', order(ID(n), b, D1));
      expect(r.statusCode, r.body).toBe(201);
      const q = await post('/orders', order(ID(n + 10), b, D1, { mode: 'qr' }));
      expect(q.statusCode, q.body).toBe(201);
    }
  }, 180_000);
  afterEach(() => { vi.useRealTimers(); });
  afterAll(async () => {
    vi.useRealTimers();
    await app?.close();
    await ctx?.app.close();
  });

  it('L2-H9 bootstrap lúc 01:30: CN01 (mốc 04:00) ở ngày D-1, CN02 (mốc 00:00) ở ngày D', async () => {
    luc0130();
    const b1 = (await get('/bootstrap?branch=CN01')).json().data as { businessDate: string; dayCutoff: string };
    const b2 = (await get('/bootstrap?branch=CN02')).json().data as { businessDate: string; dayCutoff: string };
    expect(b1).toMatchObject({ businessDate: D1, dayCutoff: '04:00' });
    expect(b2).toMatchObject({ businessDate: D, dayCutoff: '00:00' });
  });

  it('L2-H9 chốt ngày D lúc 01:30: CN01 chưa tới ngày D ⇒ chặn vì ngày; CN02 đã sang ngày D ⇒ qua bước kiểm ngày', async () => {
    luc0130();
    const c1 = await post('/chot-ngay', { branch: 'CN01', date: D });
    expect(c1.statusCode, c1.body).toBe(400);
    expect(c1.json().error).toMatchObject({ code: 'VALIDATION_ERROR', details: { field: 'date', businessDate: D1 } });
    expect((await sql<{ n: string }>`SELECT count(*)::text AS n FROM mod_pos.chot_ngay WHERE tenant_id = ${tenantId} AND branch_code = 'CN01' AND business_date = ${D}`.execute(db)).rows[0]!.n).toBe('0');
    // CN02 qua được bước kiểm ngày; dừng ở bước kiểm của chốt ngày vì ngày D-1 còn chứng từ chờ (đúng luật cũ, không phải "ngày chưa tới").
    const c2 = await post('/chot-ngay', { branch: 'CN02', date: D });
    expect(c2.statusCode, c2.body).toBe(409);
    expect(c2.json().error.details.kiem).toEqual(expect.arrayContaining([expect.objectContaining({ ma: 'ngay-truoc', muc: 'chan' })]));
  });

  it('L2-H9 việc cần làm lúc 01:30: chỉ ngày kinh doanh đã qua — CN02 ngày D-1 là việc, CN01 ngày D-1 chưa', async () => {
    luc0130();
    const v1 = await get('/chot-ngay/viec?branches=CN01');
    expect(v1.statusCode, v1.body).toBe(200);
    expect(v1.json().data).toMatchObject({ so: 0, cuNhat: null });
    const v2 = await get('/chot-ngay/viec?branches=CN02');
    expect(v2.json().data).toMatchObject({ so: 1, cuNhat: D1 });
  });

  it('L2-H9 làm mới mã QR lúc 01:30: đơn ngày D-1 của CN01 vẫn trong ngày bán; của CN02 đã qua ngày bán ⇒ POS_QR_EXPIRED', async () => {
    luc0130();
    const r1 = await post(`/orders/${ID(11)}/qr/renew`, {});
    expect(r1.statusCode, r1.body).toBe(200);
    expect(r1.json().data.qr).toMatchObject({ status: 'waiting' });
    const r2 = await post(`/orders/${ID(12)}/qr/renew`, {});
    expect(r2.statusCode, r2.body).toBe(409);
    expect(r2.json().error.details).toMatchObject({ reason: 'POS_QR_EXPIRED', businessDate: D1 });
  });
});
