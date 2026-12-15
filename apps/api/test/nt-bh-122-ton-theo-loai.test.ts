/**
 * NT-BH-122 — máy bán kiểm tồn theo loại hoá đơn (W-17, chốt Hoàng 13/12/2026): dòng hàng bán trừ tồn CÓ HOÁ ĐƠN, thiếu thì chặn
 * POS_STOCK_SHORT; API tồn trả available = tồn có HĐ + total + z; đơn mất mạng gửi bù vẫn nhận, đánh dấu invoiced. Phần quà Z trừ tồn
 * tổng và phần Z âm tính 0: kiểm ở hàm thuần (modules/pos/test/stock.test.ts).
 */
// [2026-12-13 Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-122 (đóng góp)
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

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.warehouses'];
const SKU = 'Z122A';
const SKU2 = 'Z122B';
const DAY = '2026-12-13';
let seq = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(122_000_000 + ++seq).padStart(12, '0')}`;

const order = (lines: { sku: string; qty: number; ratio?: number; gift?: boolean }[], over: Record<string, unknown> = {}) => {
  const priced = lines.map((l, i) => ({
    lineId: `l${i + 1}`, productId: l.sku, sku: l.sku, unitName: l.ratio ? 'Thùng' : 'Hộp', unitQty: l.qty, ...(l.ratio ? { unitRatio: l.ratio } : {}),
    clientUnitPrice: 10_800 * (l.ratio ?? 1),
  }));
  const total = priced.reduce((s, l) => s + l.unitQty * l.clientUnitPrice, 0);
  return {
    id: uuid(), branchCode: 'CN01', businessDate: DAY, shiftId: `ngay-${DAY}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: priced, promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '', ...over,
  };
};

describe.skipIf(!HAS)('NT-BH-122 — máy bán kiểm tồn theo loại hoá đơn', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-122-${++k}-${Date.now()}` }) },
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-122', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa A', unit: 'Hộp' }, { sku: SKU2, name: 'Sữa B', unit: 'Hộp' }] })).status).toBeLessThan(300);
    for (const s of [SKU, SKU2]) expect((await call(ctx, 'PUT', `/api/v1/products/${s}`, { taxOutCode: 'R08' })).status).toBe(200);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    // Sữa A: 4 hộp có hoá đơn + 6 hộp mua không hoá đơn (phiếu đuôi Z → dòng sổ kho khong_hoa_don, 0231). Sữa B: 3 hộp có hoá đơn.
    await nhapTon(ctx, 'CN01', [[SKU, 4, 'Hộp'], [SKU2, 3, 'Hộp']]);
    await nhapTon(ctx, 'CN01', [[SKU, 6, 'Hộp']], '2026-10-02', 'NHAP-TON-CN01-Z');
    await khaiGia(tenantId, [[SKU, 'Hộp', 10_800], [SKU2, 'Hộp', 10_800]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('GET /stock: available = tồn có HĐ, total = tồn tổng, z = phần không hoá đơn', async () => {
    const r = await req('GET', `/api/v1/m/pos/stock?skus=${SKU},${SKU2}&branch=CN01`);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toEqual([
      { sku: SKU, available: 4, held: 0, total: 10, z: 6 },
      { sku: SKU2, available: 3, held: 0, total: 3, z: 0 },
    ]);
  });

  it('tồn 10 (Z 6): bán 6 hộp thường → POS_STOCK_SHORT thiếu tồn có hoá đơn, không ghi đơn', async () => {
    const r = await req('POST', '/api/v1/m/pos/orders', order([{ sku: SKU, qty: 6 }]));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_STOCK_SHORT', items: [{ sku: SKU, need: 6, have: 4, invoiced: true, z: 6 }] });
    expect(r.json().error.message).toContain('tồn có hoá đơn 4 (còn 6 không hoá đơn');
  });

  it('bán 4 hộp thường → nhận; tồn có HĐ còn 0, phần Z giữ 6', async () => {
    const r = await req('POST', '/api/v1/m/pos/orders', order([{ sku: SKU, qty: 4 }]));
    expect(r.statusCode, r.body).toBe(201);
    expect((await req('GET', `/api/v1/m/pos/stock?skus=${SKU}&branch=CN01`)).json().data).toEqual([{ sku: SKU, available: 0, held: 0, total: 6, z: 6 }]);
  });

  it('đơn mất mạng gửi bù thiếu tồn có HĐ → vẫn nhận, đánh dấu invoiced', async () => {
    const r = await req('POST', '/api/v1/m/pos/orders', order([{ sku: SKU, qty: 1 }], { offlineCreatedAt: `${DAY}T03:00:00.000Z` }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.stockShortOffline).toEqual([{ sku: SKU, need: 1, have: 0, invoiced: true, z: 6 }]);
  });

  it('hàng chỉ có hoá đơn (Z 0): như NT-BH-021 — thiếu tồn tổng báo câu cũ', async () => {
    const r = await req('POST', '/api/v1/m/pos/orders', order([{ sku: SKU2, qty: 4 }]));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_STOCK_SHORT', items: [{ sku: SKU2, need: 4, have: 3 }] });
    expect(r.json().error.details.items[0].invoiced).toBeUndefined();
  });
});
