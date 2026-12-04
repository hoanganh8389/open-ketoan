// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-085 BH18 thẻ Kiểm soát (đóng góp)
/**
 * NT-BH-085 — `GET /api/v1/m/pos/reports/promo-control` qua máy chủ thật. Chương trình phát hành qua POST /api/v1/policies; đơn máy bán,
 * lượt dùng, hạn mức đặt thẳng vào bảng của module (như test NT-BH-076).
 *   KM085-A: chỉ CN01, mã A085, hết hạn sau 2 ngày; hạn mức CN01 = 1.   KM085-B: mọi cửa hàng, mã B085, "áp riêng"; hạn mức CN01 = 5.
 *   KM085-C: mọi cửa hàng, mã C085, không có đơn.
 *   o1 CN01: A085 theo KM085-A + chiết khấu tay 5.000 ở X085; quà KM085-A: CT cho 3, tặng 1.   o2 CN02: A085 theo KM085-A (cửa hàng ngoài phạm vi).
 *   o3 CN01: B085 theo KM085-B + A085 theo KM085-A (chồng CT áp riêng).   o4 CN01: Z085 theo KM085-B (mã ngoài phạm vi).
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
import { call, setupTenant, type TestCtx } from './helpers.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = existsSync(path.join(MOD('pos'), 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const MONTH_START = `${TODAY.slice(0, 8)}01`;

describe.skipIf(!HAS)('NT-BH-085 — BH18 thẻ Kiểm soát (máy chủ)', () => {
  let ctx: TestCtx;
  let staff: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  const get = (q: string, who = () => ctx) => app.inject({ method: 'GET', url: `${M}/reports/promo-control${q ? `?${q}` : ''}`, headers: { authorization: `Bearer ${who().token}` } });
  const data = async (q = '') => { const r = await get(q); expect(r.statusCode, r.body).toBe(200); return r.json() as { data: Record<string, any>; meta: Record<string, any> }; };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-085', trx as never); });
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Cửa hàng 02') ON CONFLICT DO NOTHING`.execute(db);
    const email = 'staff-nt-bh-085@ketoan.local';
    expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nhân viên', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    staff = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } })).json().data.token };

    const publish = async (key: string, sku: string, validTo: string, branchCodes: string[], exclusive = false) => {
      const r = await call(ctx, 'POST', '/api/v1/policies', {
        key, ruleContract: 'sale.promo.tiered@1', effectiveFrom: vnDate(-1), scope: { branchCodes }, reason: 'NT-BH-085',
        params: { priority: 0, exclusive, validFrom: vnDate(-1), validTo, skus: [sku], basis: 'qty', tiers: [{ min: 1, pct: 10 }] },
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
    };
    await publish('KM085-A', 'A085', vnDate(2), ['CN01']);
    await publish('KM085-B', 'B085', vnDate(30), [], true);
    await publish('KM085-C', 'C085', vnDate(30), []);

    const ref = (key: string) => ({ policyRef: { key, version: 1, line: 'discount' } });
    const order = async (id: string, branch: string, lines: Record<string, unknown>[], draftExtra: Record<string, unknown> = {}) => {
      const snapshot = { lines: lines.map((l, i) => ({ lineId: `l${i + 1}`, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 100_000, amount: 90_000, taxAmount: 0, ...l })) };
      await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by, cashier_name)
        VALUES (${tenantId}, ${id}, ${branch}, ${`HD085-${id}`}, ${TODAY}, 'completed', 100000, 0, 100000, ${`pos:${branch}:sale:${id}`}, 'posted',
                ${JSON.stringify(snapshot)}::jsonb, ${JSON.stringify(draftExtra)}::jsonb, 'test', 'Thu ngân Lan')`.execute(db);
    };
    await order('o1', 'CN01', [{ sku: 'A085', ...ref('KM085-A'), promoDiscount: 10_000 }, { sku: 'X085', manualDiscount: { kind: 'amount', value: 5_000 } }],
      { giftEntitlements: [{ policyKey: 'KM085-A', sku: 'QUA085', entitled: 3, given: 1 }] });
    await order('o2', 'CN02', [{ sku: 'A085', ...ref('KM085-A'), promoDiscount: 10_000 }]);
    await order('o3', 'CN01', [{ sku: 'B085', ...ref('KM085-B'), promoDiscount: 10_000 }, { sku: 'A085', ...ref('KM085-A'), promoDiscount: 10_000 }]);
    await order('o4', 'CN01', [{ sku: 'Z085', ...ref('KM085-B'), promoDiscount: 10_000 }]);
    const use = async (key: string, branch: string, refId: string) => {
      await sql`INSERT INTO mod_pos.promo_uses (tenant_id, policy_key, branch_code, source, ref_id, ref_code, business_date, discount, gift_qty)
        VALUES (${tenantId}, ${key}, ${branch}, 'pos', ${refId}, ${refId}, ${TODAY}, 10000, 0)`.execute(db);
    };
    await use('KM085-A', 'CN01', 'o1');
    await use('KM085-A', 'CN02', 'o2');
    for (const id of ['o3', 'o4', 'x1', 'x2']) await use('KM085-B', 'CN01', id);
    await sql`INSERT INTO mod_pos.promo_quotas (tenant_id, policy_key, branch_code, quota) VALUES (${tenantId}, 'KM085-A', 'CN01', 1), (${tenantId}, 'KM085-B', 'CN01', 5)`.execute(db);
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('K10: không có quyền pos:promo-control → 403', async () => {
    const r = await get('', () => staff);
    expect(r.statusCode, r.body).toBe(403);
  });

  it('K11: kỳ mặc định tháng này; K2 tổng quan; không có giá vốn', async () => {
    const { data: d, meta } = await data();
    expect([meta.from, meta.to]).toEqual([MONTH_START, TODAY]);
    expect(d.summary).toMatchObject({ orders: 4, manualLines: 1, manualAmount: 5_000, giftShortOrders: 1 });
    expect(d.running.map((p: { key: string }) => p.key)).toEqual(expect.arrayContaining(['KM085-A', 'KM085-B', 'KM085-C']));
    expect(d.unused.map((p: { key: string }) => p.key)).toContain('KM085-C');
    expect(d.unused.map((p: { key: string }) => p.key)).not.toContain('KM085-A');
    expect(JSON.stringify(d)).not.toMatch(/cost|giaVon|giá vốn/i);
  });

  it('K5: sắp hết hạn theo cài đặt (mặc định 3 ngày); đổi về 1 → không còn', async () => {
    let d = (await data()).data;
    expect(d.expiryDays).toBe(3);
    expect(d.expiring.map((p: { key: string }) => p.key)).toEqual(['KM085-A']);
    const put = await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.promo_expiry_days', { key: 'bizcity.pos.promo_expiry_days', value: 1 });
    expect(put.status, JSON.stringify(put.body)).toBeLessThan(300);
    d = (await data()).data;
    expect(d.expiryDays).toBe(1);
    expect(d.expiring).toEqual([]);
    await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.promo_expiry_days', { key: 'bizcity.pos.promo_expiry_days', value: 3 });
  });

  it('K4: hạn mức lượt — KM085-A CN01 1/1 đã hết, KM085-B CN01 4/5 sắp hết', async () => {
    const q = (await data()).data.quotas.map((x: Record<string, unknown>) => [x.key, x.branch, x.used, x.quota, x.level]);
    expect(q).toEqual([['KM085-A', 'CN01', 1, 1, 'out'], ['KM085-B', 'CN01', 4, 5, 'near']]);
  });

  it('K6 / K7: đơn lệch phạm vi, chồng áp riêng, tặng thiếu quà', async () => {
    const f = (await data()).data.findings.map((x: Record<string, unknown>) => [x.code, x.kind, x.key, x.sku ?? null]);
    expect(f).toEqual(expect.arrayContaining([
      ['HD085-o2', 'branch', 'KM085-A', null],
      ['HD085-o3', 'exclusive', 'KM085-B', null],
      ['HD085-o4', 'sku', 'KM085-B', 'Z085'],
      ['HD085-o1', 'gift-short', 'KM085-A', 'QUA085'],
    ]));
    expect(f).toHaveLength(4);
  });

  it('lọc cửa hàng CN02: chỉ số của CN02', async () => {
    const d = (await data('branchCodes=CN02')).data;
    expect(d.summary.orders).toBe(1);
    expect(d.findings.map((x: { branch: string }) => x.branch)).toEqual(['CN02']);
    expect(d.manual).toEqual([]);
  });

  it('K9: bấm dòng → chi tiết đơn (dòng, chương trình, chiết khấu tay, quà được hưởng)', async () => {
    const o = (await data('orderId=o1')).data;
    expect(o).toMatchObject({ code: 'HD085-o1', branch: 'CN01', cashier: 'Thu ngân Lan', gifts: [{ policyKey: 'KM085-A', sku: 'QUA085', entitled: 3, given: 1 }] });
    expect(o.lines.map((l: Record<string, unknown>) => [l.sku, l.policyKey, l.promoDiscount, l.manualDiscount])).toEqual([['A085', 'KM085-A', 10_000, 0], ['X085', '', 0, 5_000]]);
    expect((await get('orderId=khong-co')).statusCode).toBe(404);
  });
});
