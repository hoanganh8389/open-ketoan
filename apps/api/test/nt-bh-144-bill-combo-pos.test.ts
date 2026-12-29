// [2026-12-25 08:36 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 T4/T5: máy bán bán giỏ V1 theo combo@2 — evaluate trả detail.bundles, đơn gửi lines[].combo, bản chụp đơn
//   giữ combo (bill in "Combo <tên> × n"), phiếu bán hai dòng hàng thật không có dòng mã combo, chứng từ sale không mang combo (đóng góp)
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
import { comboV2Vectors } from '../src/modules/system/rule-contracts/sale-promo-v2.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000001${String(4400 + n).padStart(4, '0')}`;
const V1 = (comboV2Vectors as unknown as { name: string; params: unknown }[]).find((v) => v.name.startsWith('NT-BH-144 V1'))!;

type Line = { lineId: string; sku: string; combo?: unknown[]; promoDiscount: number };

describe.skipIf(!HAS)('NT-BH-144 — máy bán: bill combo + bản chụp đơn', () => {
  const s = { ctx: null as unknown as TestCtx, app: null as unknown as FastifyInstance, tenantId: '', k: 0 };
  let refs: { key: string; version: number; hash: string }[] = [];
  let bundles: { code: string; name: string; times: number; lines: { lineKey: string; qty: number; amount: number }[] }[] = [];
  const post = (url: string, payload: unknown) =>
    s.app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${s.ctx.token}`, 'idempotency-key': `nt144b-${++s.k}-${Date.now()}` } });
  const order = (id: string, lines: unknown[], clientTotal: number) => ({
    id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true }, lines, promotionSelections: [],
    payment: { mode: 'cash', cashGiven: clientTotal }, clientTotal, coreVersion: '0.1.0', promotionsVersion: '', policyRefs: refs,
  });

  beforeAll(async () => {
    s.ctx = await setupTenant();
    s.tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', s.ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-144-bill', trx as never); });
    s.app = await buildApp();
    const products = [['BI-DO', 'Bí đỏ', 'Quả'], ['THIT', 'Thịt ba chỉ', 'Gam']];
    expect((await call(s.ctx, 'PUT', '/api/v1/products', { products: products.map(([sku, name, unit]) => ({ sku, name, unit })) })).status).toBeLessThan(300);
    for (const [sku] of products) expect((await call(s.ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(s.ctx, 'CN01', [['BI-DO', 100, 'Quả'], ['THIT', 100_000, 'Gam']]);
    await khaiGia(s.tenantId, [['BI-DO', 'Quả', 60_000], ['THIT', 'Gam', 360]]);
    const pub = await call(s.ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144B', ruleContract: 'sale.promo.combo@2', params: V1.params, effectiveFrom: '2026-01-01', reason: 'NT-BH-144 bill' });
    expect(pub.status, JSON.stringify(pub.body)).toBe(201);
  });
  afterAll(async () => {
    await s.app?.close();
    await s.ctx?.app.close();
  });

  it('T4: evaluate giỏ V1 trả applied[].ruleContract combo@2 + result.detail.bundles (máy bán đọc ra dòng combo)', async () => {
    const ev = await call(s.ctx, 'POST', '/api/v1/policies/evaluate', {
      docDate: TODAY, branchCode: 'CN01', policies: [{ key: 'COMBO-144B' }],
      lines: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, price: 60_000 }, { lineKey: 'thit', sku: 'THIT', qty: 500, price: 360 }],
    });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    const a = ev.body.data.applied[0];
    expect(a.ruleContract).toBe('sale.promo.combo@2');
    // [2026-12-26 10:53 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 26/12: diễn giải in tên bộ như khai, không thêm chữ "Combo" phía trước (đóng góp)
    expect(a.explain).toBe('Bí đỏ + thịt 500 g × 1: −40.000');
    bundles = a.result.detail.bundles;
    expect(bundles).toMatchObject([{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, lines: [{ lineKey: 'bi', qty: 1 }, { lineKey: 'thit', qty: 500 }] }]);
    expect(ev.body.data.discounts.map((d: { lineKey: string; amount: number }) => [d.lineKey, d.amount])).toEqual([['bi', 10_000], ['thit', 30_000]]);
    refs = ev.body.data.policyRefs.map(({ key, version, hash }: { key: string; version: number; hash: string }) => ({ key, version, hash }));
  });

  it('T4/T5: đơn gửi lines[].combo → bản chụp đơn giữ combo, khách trả 200.000; phiếu bán hai dòng hàng thật, chứng từ không mang combo', async () => {
    const combo = (lineKey: string) => bundles.flatMap((b) => b.lines.filter((l) => l.lineKey === lineKey).map((l) => ({ key: 'COMBO-144B', code: b.code, name: b.name, times: b.times, qty: l.qty, amount: l.amount })));
    const ref = { key: 'COMBO-144B', version: refs[0]!.version, line: 'discount' };
    const lines = [
      { lineId: 'bi', sku: 'BI-DO', unitName: 'Quả', unitQty: 1, clientUnitPrice: 60_000, promoDiscount: 10_000, policyRef: ref, combo: combo('bi') },
      { lineId: 'thit', sku: 'THIT', unitName: 'Gam', unitQty: 500, clientUnitPrice: 360, promoDiscount: 30_000, policyRef: ref, combo: combo('thit') },
    ];
    const r = await post('/orders', order(ID(1), lines, 200_000));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { total: number; lines: Line[] };
    expect(o.total).toBe(200_000);
    expect(o.lines.map((l) => [l.sku, l.promoDiscount, l.combo])).toEqual([
      ['BI-DO', 10_000, [{ key: 'COMBO-144B', code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, qty: 1, amount: 10_000 }]],
      ['THIT', 30_000, [{ key: 'COMBO-144B', code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, qty: 500, amount: 30_000 }]],
    ]);
    // Đọc lại đơn (in lại bill) vẫn có combo.
    const again = await s.app.inject({ method: 'GET', url: `${M}/orders/${ID(1)}`, headers: { authorization: `Bearer ${s.ctx.token}` } });
    expect(again.statusCode, again.body).toBe(200);
    expect((again.json().data.lines as Line[]).map((l) => l.combo?.length)).toEqual([1, 1]);
    // Chốt 26/12: bản chụp giữ tiền giảm của dòng cho bộ (bill in lại gom bộ thành một dòng giá bộ).
    expect((again.json().data.lines as { combo?: { amount?: number }[] }[]).map((l) => l.combo?.[0]?.amount)).toEqual([10_000, 30_000]);

    const ev = (await sql<{ status: string; payload: { lines: { sku: string }[] } }>`
      SELECT status, payload FROM accounting_events WHERE tenant_id = ${s.tenantId} AND doc_key = ${`pos:CN01:sale:${ID(1)}`}`.execute(db)).rows[0]!;
    expect(ev.status).toBe('posted');
    expect(ev.payload.lines.map((l) => l.sku).sort()).toEqual(['BI-DO', 'THIT']);
    expect(JSON.stringify(ev.payload)).not.toContain('BO-BI-THIT');
  });

  it('đơn không gửi combo (máy cũ) vẫn nhận như trước, cùng tiền', async () => {
    const ref = { key: 'COMBO-144B', version: refs[0]!.version, line: 'discount' };
    const r = await post('/orders', order(ID(2), [
      { lineId: 'bi', sku: 'BI-DO', unitName: 'Quả', unitQty: 1, clientUnitPrice: 60_000, promoDiscount: 10_000, policyRef: ref },
      { lineId: 'thit', sku: 'THIT', unitName: 'Gam', unitQty: 500, clientUnitPrice: 360, promoDiscount: 30_000, policyRef: ref },
    ], 200_000));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { total: number; lines: Line[] };
    expect(o.total).toBe(200_000);
    expect(o.lines.every((l) => !('combo' in l))).toBe(true);
  });

  it('combo sai khuôn → VALIDATION_ERROR chuẩn (không mã lỗi riêng), không đơn', async () => {
    const r = await post('/orders', order(ID(3), [
      { lineId: 'bi', sku: 'BI-DO', unitName: 'Quả', unitQty: 1, clientUnitPrice: 60_000, combo: [{ key: 'COMBO-144B', code: 'BO-BI-THIT', name: 'x', times: 0 }] },
    ], 60_000));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.code).toBe('VALIDATION_ERROR');
  });
});
