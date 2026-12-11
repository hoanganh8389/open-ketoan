// [2026-12-11 11:50 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-116 điều chuyển cho đơn tạm (chốt 11/12 câu C3) (đóng góp)
/**
 * NT-BH-116 — BH28 Điều chuyển cho đơn tạm (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C3):
 * - theo cửa hàng × mã: đơn online còn mở tới hạn trong 3 · 5 · 7 · 10 giờ (giờ hẹn lại NT-BH-114, chưa hẹn thì giờ lập), quy đổi ĐVT;
 * - cần = đơn tạm + dự trữ (bán 7 ngày ÷ 7 × số ngày); thiếu = cần − tồn kho bán; nguồn = cửa hàng khác / kho tổng còn dư, chia phần thiếu;
 * - lập đề nghị điều chuyển bằng API sẵn có của KHO04 (đúng thân màn BH28 gửi); công tắc Đơn online tắt → 403.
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
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const DNDC = fileURLToPath(new URL('../../../modules/de-nghi-dieu-chuyen/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(DNDC, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type Source = { branch: string; isHub: boolean; available: number; ownNeed: number; spare: number; suggest: number };
type Row = { branch: string; sku: string; unit: string; orderQty: number; orderCodes: string[]; sold7: number; reserve: number; need: number; available: number; short: number; sources: Source[]; uncovered: number };
type Data = { coverDays: number; defaultCoverDays: number; rows: Row[]; byHorizon: { hours: number; orders: number; shortRows: number }[]; problems: unknown[] };

describe.skipIf(!HAS)('NT-BH-116 — điều chuyển cho đơn tạm', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let k = 0;
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = { authorization: `Bearer ${ctx.token}` }) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { ...headers, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-116-${++k}-${Date.now()}` }) },
  });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };
  const bot = (payload: unknown) => req('POST', `${M}/online/bot/orders`, payload, { 'x-api-key': botKey });
  const botOrder = (ref: string, branch: string, unitName: string, qty: number) => ({
    branch, externalRef: ref, source: 'FB', customerName: 'Khách', phone: '0900000116', address: '', note: '', messages: [],
    lines: [{ sku: 'TRUNG', name: 'Trứng gà', unitName, qty, price: 0 }],
  });
  const suggest = async (q: string) => ok<Data>(await app.inject({ method: 'GET', url: `${M}/transfer-suggest?${q}`, headers: { authorization: `Bearer ${ctx.token}` } }));

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('de-nghi-dieu-chuyen', path.join(DNDC, 'migrations'), { reads: ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.stock_on_hand', 'bizcity_read.partners'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-116', trx as never); });
    app = await buildApp();
    for (const b of [{ code: 'CH02', name: 'Tuệ Tĩnh' }, { code: 'CH03', name: 'Cầu Giấy' }]) expect((await call(ctx, 'POST', '/api/v1/branches', b)).status).toBe(201);
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'), level = 'shop'
               WHERE tenant_id = ${tenantId} AND code IN ('CH02', 'CH03')`.execute(db);
    await sql`UPDATE branches SET level = 'branch' WHERE tenant_id = ${tenantId} AND code = 'CN01'`.execute(db);
    for (const [code, branchCode, name] of [['CN01-KT', 'CN01', 'Kho tổng'], ['CH02-K1', 'CH02', 'Kho bán Tuệ Tĩnh'], ['CH03-K1', 'CH03', 'Kho bán Cầu Giấy']] as const) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name, isDefault: true })).status).toBe(201);
    }
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'TRUNG', name: 'Trứng gà', unit: 'Quả' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/TRUNG', { taxOutCode: 'R08' })).status).toBe(200);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['TRUNG', 500, 'Quả']], '2026-10-01', 'NHAP-116-CN01', 'CN01-KT');
    await nhapTon(ctx, 'CH02', [['TRUNG', 30, 'Quả']], '2026-10-01', 'NHAP-116-CH02', 'CH02-K1');
    await nhapTon(ctx, 'CH03', [['TRUNG', 200, 'Quả']], '2026-10-01', 'NHAP-116-CH03', 'CH03-K1');
    await khaiGia(tenantId, [['TRUNG', 'Quả', 3_000], ['TRUNG', 'Vỉ', 30_000, 10]]);
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 116', scopes: ['pos:online'] })).body.data.key;
  });
  afterAll(async () => { await app?.close(); });

  it('T1 — công tắc Đơn online tắt: 403', async () => {
    const r = await app.inject({ method: 'GET', url: `${M}/transfer-suggest`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body).toBe(403);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-116' })).status).toBeLessThan(300);
  });

  it('T2 — thiếu theo khung giờ: quy đổi Vỉ → Quả, dự trữ theo bán 7 ngày, đơn hẹn lại ngoài khung không tính; kho tổng nhiều dư gợi ý trước', async () => {
    const sale = await req('POST', `${M}/orders`, {
      id: '0193a1b2-0000-7000-8000-000000116001', branchCode: 'CH02', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
      lines: [{ lineId: 'l1', sku: 'TRUNG', unitName: 'Quả', unitQty: 7, clientUnitPrice: 3_000 }], promotionSelections: [], payment: { mode: 'cash', cashGiven: 21_000 },
      clientTotal: 21_000, coreVersion: '0.1.0', promotionsVersion: '',
    });
    expect(sale.statusCode, sale.body).toBe(201);
    ok(await bot(botOrder('FB-116-1', 'CH02', 'Vỉ', 30)));
    ok(await bot(botOrder('FB-116-2', 'CH02', 'Quả', 50)));
    const later = ok<{ id: string }>(await bot(botOrder('FB-116-3', 'CH02', 'Quả', 1000)));
    ok(await req('POST', `${M}/online-orders/${later.id}/reschedule`, { at: new Date(Date.now() + 8 * 3600_000).toISOString(), note: 'Giao tối' }));
    ok(await bot(botOrder('FB-116-4', 'CH03', 'Quả', 20)));
    const d = await suggest('hours=5&coverDays=5');
    const ch02 = d.rows.find((r) => r.branch === 'CH02')!;
    expect(ch02).toMatchObject({ sku: 'TRUNG', unit: 'Quả', orderQty: 350, sold7: 7, reserve: 5, need: 355, available: 23, short: 332, uncovered: 0 });
    expect(ch02.orderCodes).toHaveLength(2);
    expect(ch02.sources.map((s) => [s.branch, s.isHub, s.spare, s.suggest])).toEqual([['CN01', true, 500, 332], ['CH03', false, 180, 0]]);
    expect(d.rows.find((r) => r.branch === 'CH03')).toMatchObject({ orderQty: 20, short: 0 });
    expect(d.byHorizon).toEqual([{ hours: 3, orders: 3, shortRows: 1 }, { hours: 5, orders: 3, shortRows: 1 }, { hours: 7, orders: 3, shortRows: 1 }, { hours: 10, orders: 4, shortRows: 1 }]);
    const d10 = await suggest('hours=10&coverDays=0&branch=CH02');
    expect(d10.rows).toHaveLength(1);
    expect(d10.rows[0]).toMatchObject({ orderQty: 1350, reserve: 0, need: 1350, short: 1327, uncovered: 1327 - 500 - 180 });
    // [2026-12-11 02:11 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: không truyền coverDays → cài đặt bizcity.pos.transfer_reserve_days (mặc định 5; Hoàng chốt 11/12) (đóng góp)
    const dDef = await suggest('hours=5&branch=CH02');
    expect(dDef).toMatchObject({ coverDays: 5, defaultCoverDays: 5 });
    expect(dDef.rows[0]).toMatchObject({ reserve: 5, need: 355 });
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.transfer_reserve_days', { value: 0, reason: 'NT-BH-116' })).status).toBeLessThan(300);
    const dZero = await suggest('hours=5&branch=CH02');
    expect(dZero).toMatchObject({ coverDays: 0, defaultCoverDays: 0 });
    expect(dZero.rows[0]).toMatchObject({ reserve: 0, need: 350, short: 327 });
    expect(ok<{ values: { transferReserveDays: number; expiryPushPct: number } }>(await app.inject({ method: 'GET', url: `${M}/admin/settings`, headers: { authorization: `Bearer ${ctx.token}` } })).values)
      .toMatchObject({ transferReserveDays: 0, expiryPushPct: 30 });
    expect((await app.inject({ method: 'GET', url: `${M}/transfer-suggest?hours=4`, headers: { authorization: `Bearer ${ctx.token}` } })).statusCode).toBe(400);
  });

  it('T3 — lập đề nghị điều chuyển KHO04 từ nguồn cùng cấp (thân như màn BH28) → Chờ duyệt', async () => {
    const r = ok<{ docNo: string; status: string; branchCode: string; toBranchCode: string; totalQty: number }>(await req('POST', '/api/v1/m/de-nghi-dieu-chuyen/phieu', {
      branchCode: 'CH03', toBranchCode: 'CH02', source: 'ketoan', note: 'Cho đơn tạm (BH28)', lines: [{ sku: 'TRUNG', name: 'Trứng gà', unit: 'Quả', qty: 100 }],
    }));
    expect(r).toMatchObject({ branchCode: 'CH03', toBranchCode: 'CH02', totalQty: 100 });
    // Kho tổng → cửa hàng con: KHO04 chỉ nhận chi nhánh nhận là cấp trên / cùng cấp của nơi lập (NT-BH-080) → màn BH28 mở phiếu chuyển kho KHO01 cho nguồn kho tổng.
    const hub = await req('POST', '/api/v1/m/de-nghi-dieu-chuyen/phieu', {
      branchCode: 'CN01', toBranchCode: 'CH02', source: 'ketoan', note: 'Cho đơn tạm (BH28)', lines: [{ sku: 'TRUNG', name: 'Trứng gà', unit: 'Quả', qty: 100 }],
    });
    expect(hub.statusCode).toBe(400);
    expect(hub.body).toContain('DNDC_TO_NOT_ALLOWED');
  });
});
