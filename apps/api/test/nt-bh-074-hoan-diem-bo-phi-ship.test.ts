// [2026-11-30 02:23 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-074 hoàn điểm khi trả hàng không tính dòng phí ship (đóng góp)
/**
 * NT-BH-074 — đơn giao (NT-BH-073) tích điểm trên tiền hàng; trả hàng thì hoàn điểm cũng trên tiền hàng: phiếu trả của module pos ghi kèm
 * `shipFeeRefund`, module loyalty bỏ phần đó trước khi tính tỉ lệ hoàn. Gọi HTTP như máy bán vào module pos, chạy subscriber của loyalty.
 * Số theo docs/nghiem-thu/ban-hang/NT-BH-074-hoan-diem-bo-phi-ship.md §4.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { dispatchOnce } from '@bizcity/platform/core/events';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const LOY = fileURLToPath(new URL('../../../modules/loyalty/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(LOY, 'bizcity.module.json'));
const LP = {
  version: 'lp-test-074', settings: { enablePosEarn: true, enablePosRedeem: true, enableTierMultiplier: true, minRedeemPoints: 0, pointLabel: 'điểm' },
  tiers: [{ key: 'member', name: 'Thành viên', minPoints: 0, multiplier: 1 }],
  policies: [{ id: 1, code: 'TICH10K', title: 'TICH10K', type: 1, priority: 1, status: 1, autoApply: true, startDate: 0, endDate: 0, applyToBlogIds: [],
    rules: { earn_rate: 1, earn_unit: 10000, point_expiry_days: 365 } }],
};
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

let n = 0;
const uuid = (p = '0') => `0193a1b2-0000-7000-8000-${p}${String(74_000 + ++n).padStart(11, '0')}`;
const kh = { phone: '0907400074', name: 'Anh Minh 074' };
// Đơn giao SUA400 × 2 (648.000) + phí ship 30.000 = 678.000, tiền mặt, khách KH.
const order = (id: string) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: kh,
  lines: [
    { lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 324_000 },
    { lineId: 'ship', sku: 'PHISHIP', unitName: 'Lần', unitQty: 1, clientUnitPrice: 30_000 },
  ],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 678_000 }, clientTotal: 678_000, coreVersion: '0.1.0', promotionsVersion: '',
  delivery: { receiver: 'Anh Minh', phone: '0907400074', address: '12 Lý Thường Kiệt, Hà Nội', fee: 30_000 },
});

describe.skipIf(!HAS)('NT-BH-074 — hoàn điểm khi trả hàng không tính dòng phí ship', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-074-${++k}-${Date.now()}` }) },
  });
  const sell = async () => {
    const id = uuid();
    const r = await req('POST', `${M}/orders`, order(id));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order).toMatchObject({ total: 678_000, loyalty: { earned: 64 } });
    await dispatchOnce({ tenantId, consumers: ['loyalty.order-earn'] });
    return id;
  };
  const ret = async (orderId: string, lines: { lineId: string; qty: number }[]) => {
    const id = uuid('r');
    const r = await req('POST', `${M}/returns`, { id, orderId, branchCode: 'CN01', lines, refundMethod: 'TM', reason: 'Khách trả' });
    expect(r.statusCode, r.body).toBe(201);
    await dispatchOnce({ tenantId, consumers: ['loyalty.return-reverse'] });
    const snap = (await sql<{ s: { refundTotal: number; shipFeeRefund?: number } }>`
      SELECT snapshot AS s FROM mod_pos.returns WHERE tenant_id = ${tenantId} AND return_id = ${id}`.execute(db)).rows[0]!.s;
    const rows = (await sql<{ points: number; meta: Record<string, unknown> }>`
      SELECT points, meta FROM mod_loyalty.entries WHERE tenant_id = ${tenantId} AND kind = 'reverse' AND ref_id = ${id}`.execute(db)).rows;
    return { refundTotal: r.json().data.refundTotal as number, snap, reverse: rows.map((x) => ({ points: Number(x.points), meta: x.meta })) };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('loyalty', path.join(LOY, 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.branches'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-074', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [
      { sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp' }, { sku: 'PHISHIP', name: 'Phí ship thu khách', unit: 'Lần' },
    ] })).status).toBeLessThan(300);
    for (const sku of ['SUA400', 'PHISHIP']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    await sql`UPDATE item_classification c SET kind = 'service' FROM products p
      WHERE p.tenant_id = ${tenantId} AND p.sku = 'PHISHIP' AND c.tenant_id = p.tenant_id AND c.item_id = p.item_id AND c.valid_to IS NULL`.execute(db);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
    const s = await req('PUT', '/api/v1/settings/values/bizcity.pos.delivery_fee_sku', { key: 'bizcity.pos.delivery_fee_sku', value: 'PHISHIP' });
    expect(s.statusCode, s.body).toBeLessThan(300);
    expect((await req('POST', '/api/v1/m/loyalty/program', { branchCode: 'CN01', storeId: 2, program: LP })).statusCode).toBe(200);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§4: đơn giao tích 64 trên tiền hàng; trả riêng dòng phí ship → không hoàn điểm; trả từng hộp → 32 + 32', async () => {
    const a = await sell();
    const earn = (await sql<{ points: number; meta: Record<string, unknown> }>`
      SELECT points, meta FROM mod_loyalty.entries WHERE tenant_id = ${tenantId} AND kind = 'earn' AND ref_id = ${a}`.execute(db)).rows[0]!;
    expect(Number(earn.points)).toBe(64);
    expect(earn.meta).toMatchObject({ orderTotal: 678_000, shipFee: 30_000, earnBase: 648_000 });

    const ship = await ret(a, [{ lineId: 'ship', qty: 1 }]);
    expect(ship.refundTotal).toBe(30_000);
    expect(ship.snap).toMatchObject({ refundTotal: 30_000, shipFeeRefund: 30_000 });
    expect(ship.reverse).toEqual([]);

    const h1 = await ret(a, [{ lineId: 'l1', qty: 1 }]);
    expect(h1.snap).not.toHaveProperty('shipFeeRefund');
    expect(h1.reverse).toEqual([{ points: -32, meta: expect.objectContaining({ refundTotal: 324_000, orderTotal: 648_000 }) }]);
    expect(h1.reverse[0]!.meta).not.toHaveProperty('shipFeeRefund');
    const h2 = await ret(a, [{ lineId: 'l1', qty: 1 }]);
    expect(h2.reverse.map((x) => x.points)).toEqual([-32]);
  });

  it('§4: trả cả đơn (hàng + ship 678.000) → hoàn đủ 64; meta ghi tiền hàng 648.000 + phí ship 30.000', async () => {
    const b = await sell();
    const all = await ret(b, [{ lineId: 'l1', qty: 2 }, { lineId: 'ship', qty: 1 }]);
    expect(all.refundTotal).toBe(678_000);
    expect(all.snap).toMatchObject({ refundTotal: 678_000, shipFeeRefund: 30_000 });
    expect(all.reverse).toEqual([{ points: -64, meta: expect.objectContaining({ refundTotal: 648_000, shipFeeRefund: 30_000, orderTotal: 648_000 }) }]);
  });

  it('§4: trả SUA400 × 1 + dòng phí ship (354.000) → hoàn 32 theo tỉ lệ trên tiền hàng (trước sửa 34)', async () => {
    const c = await sell();
    const part = await ret(c, [{ lineId: 'l1', qty: 1 }, { lineId: 'ship', qty: 1 }]);
    expect(part.refundTotal).toBe(354_000);
    expect(part.reverse).toEqual([{ points: -32, meta: expect.objectContaining({ refundTotal: 324_000, shipFeeRefund: 30_000 }) }]);
  });
});
