// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-075 bảng điều hành theo kênh (BH16) (đóng góp)
/**
 * NT-BH-075 — BH16 qua máy chủ thật (`GET /api/v1/m/pos/admin/dashboard`): `view=channels` thẻ số + theo kênh (thuần, đơn TB, khách, khách mới,
 * % online, lãi gộp theo giá vốn tháng / tạm tính), kỳ so (tháng trước / liền trước / năm trước), lọc online, `view=overview` có kỳ so, kỳ dài
 * (bỏ trần 92 ngày từ NT-BH-123: CSDL tự cộng, so khớp bản nạp từng đơn), 403 khi thiếu pos:report. Số theo docs/nghiem-thu/ban-hang/NT-BH-075-bang-dieu-hanh-theo-kenh.md §4.
 * Dữ liệu (CN01; SUA075 thuế 8 %, giá 216.000 gồm thuế; giá vốn tháng T−1 = 150.000, tháng T−2 và tháng này chưa tính):
 *   O1 T−1 ngày 05 Gần shop K1 × 2 · O2 T−1 ngày 06 Shopee K2 × 1 · O3 T−1 ngày 07 Shopee khách lẻ × 1 · R1 T−1 ngày 08 trả 1 của O1
 *   P1 T−2 ngày 15 Gần shop K2 × 1 · O4 hôm nay Gần shop K1 × 1.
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
import { khaiGia, nhapTon } from './pos-nhap-ton.js';
import { adminDashboard } from '../../../modules/pos/api/admin.js';
import { posFacts } from '../../../modules/pos/api/channel-dashboard.js';
import { listChannels } from '../../../modules/pos/api/channels.js';
import { adminDashboardSql, posFactsSql } from '../../../modules/pos/api/dashboard-sql.js';
import { channelDashboard } from '../../../modules/pos/api/domain/channel-dashboard.js';
import { costLookup } from '../../../modules/pos/api/domain/promo-cost.js';
import { costRows } from '../../../modules/pos/api/promo-cost.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = ['pos', 'phieu-ban'].every((k) => existsSync(path.join(MOD(k), 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const Y = Number(TODAY.slice(0, 4));
const MO = Number(TODAY.slice(5, 7));
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const SUA = 'SUA075';
const K1 = '0909075001';
const K2 = '0909075002';
/** Kỳ xem T−1 ngày 01–20; kỳ so cùng kỳ tháng trước = T−2 ngày 01–20. */
const FROM = day(Y, MO - 1, 1);
const TO = day(Y, MO - 1, 20);
let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(75_000 + ++n).padStart(12, '0')}`;

describe.skipIf(!HAS)('NT-BH-075 — bảng điều hành theo kênh BH16 (máy chủ)', () => {
  let ctx: TestCtx;
  let staff: TestCtx;
  let app: FastifyInstance;
  const get = async (q: string, who = () => ctx) => app.inject({ method: 'GET', url: `${M}/admin/dashboard?${q}`, headers: { authorization: `Bearer ${who().token}` } });
  const data = async (q: string) => { const r = await get(q); expect(r.statusCode, r.body).toBe(200); return r.json().data as Record<string, any>; };

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(MOD('phieu-ban'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-075', trx as never); });
    app = await buildApp();
    const email = 'staff-nt-bh-075@ketoan.local';
    expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nhân viên', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    staff = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } })).json().data.token };
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SUA, name: 'Sữa 075', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SUA}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const k of [K1, K2]) expect((await call(ctx, 'POST', '/api/v1/partners', { code: k, name: `Khách ${k.slice(-1)}`, phone: k })).status).toBeLessThan(300);
    await nhapTon(ctx, 'CN01', [[SUA, 100, 'Hộp']], day(Y, MO - 2, 1), 'NHAP-075');
    await khaiGia(tenantId, [[SUA, 'Hộp', 216_000]]);
    // Giá vốn tháng T−1 đã tính (chi nhánh chưa gắn cơ cấu = điểm tính giá ''): SUA075 150.000.
    const run = (await sql<{ id: string }>`INSERT INTO costing_runs (tenant_id, center_code, year, month, date_from, date_to, run_at)
      VALUES (${tenantId}, '', ${Number(FROM.slice(0, 4))}, ${Number(FROM.slice(5, 7))}, ${FROM}, ${day(Y, MO, 0)}, now()) RETURNING id`.execute(db)).rows[0]!.id;
    await sql`INSERT INTO costing_run_lines (tenant_id, run_id, sku, item_id, unit_cost)
      SELECT ${tenantId}, ${run}, sku, item_id, 150000 FROM products WHERE tenant_id = ${tenantId} AND sku = ${SUA}`.execute(db);

    const sell = async (date: string, saleSource: string, customer: unknown, qty: number) => {
      const id = uuid();
      const r = await app.inject({
        method: 'POST', url: `${M}/orders`, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-075-${id}` },
        payload: {
          id, branchCode: 'CN01', businessDate: date, shiftId: `ngay-${date}`, exportReasonCode: 'XBA', customer, saleSource,
          lines: [{ lineId: 'l1', sku: SUA, unitName: 'Hộp', unitQty: qty, clientUnitPrice: 216_000 }], promotionSelections: [],
          payment: { mode: 'cash', cashGiven: 216_000 * qty }, clientTotal: 216_000 * qty, coreVersion: '0.1.0', promotionsVersion: '',
        } as never,
      });
      expect(r.statusCode, r.body).toBe(201);
      return id;
    };
    const o1 = await sell(day(Y, MO - 1, 5), 'GAN_SHOP', { partnerId: K1 }, 2);
    await sell(day(Y, MO - 1, 6), 'TMDT_SHOPEE', { partnerId: K2 }, 1);
    await sell(day(Y, MO - 1, 7), 'TMDT_SHOPEE', { retail: true }, 1);
    await sell(day(Y, MO - 2, 15), 'GAN_SHOP', { partnerId: K2 }, 1);
    await sell(TODAY, 'GAN_SHOP', { partnerId: K1 }, 1);
    // R1: trả 1 hộp của O1 (216.000 = 200.000 chưa thuế + 16.000 thuế).
    await sql`INSERT INTO mod_pos.returns (tenant_id, return_id, order_id, branch_code, code, business_date, refund_method, refund_total, refund_net, refund_tax, reason, doc_key, doc_status, snapshot, draft, created_by)
      VALUES (${tenantId}, 'R075', ${o1}, 'CN01', 'TR075', ${day(Y, MO - 1, 8)}, 'TM', 216000, 200000, 16000, 'Khách trả', 'pos:return:R075', 'posted', '{}'::jsonb, '{}'::jsonb, 'test')`.execute(db);
    await sql`INSERT INTO mod_pos.return_lines (tenant_id, return_id, order_id, line_key, sku, unit_qty, refund, refund_net, refund_tax)
      VALUES (${tenantId}, 'R075', ${o1}, 'l1', ${SUA}, 1, 216000, 200000, 16000)`.execute(db);
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  it('thẻ số kỳ T−1 01–20 so cùng kỳ tháng trước: thuần 648.000 (↑ 200 %) · 3 đơn · đơn TB 288.000 · 2 khách · 1 khách mới · % online 66,7 · lãi gộp 150.000 (25 %)', async () => {
    const d = await data(`view=channels&from=${FROM}&to=${TO}`);
    expect(d.compare).toEqual({ mode: 'month', from: day(Y, MO - 2, 1), to: day(Y, MO - 2, 20) });
    expect(d.kpi).toMatchObject({
      orders: 3, revenue: 864_000, returns: 216_000, net: 648_000, avgOrder: 288_000, customers: 2, newCustomers: 1, onlineShare: 66.7,
      netBeforeTax: 600_000, cost: 450_000, grossProfit: 150_000, margin: 25, provisional: 0, uncosted: 0,
    });
    expect(d.prevKpi).toMatchObject({ orders: 1, net: 216_000, customers: 1, newCustomers: 1 });
    expect(d.change).toMatchObject({ net: 200, orders: 200 });
    expect(d.phieuBan).toBe('ok');
  });

  it('theo kênh: Shopee 2 đơn · thuần 432.000 · "mới"; Gần shop thuần 216.000 · lãi gộp 50.000 · 0 %; theo ngày tách online / offline', async () => {
    const d = await data(`view=channels&from=${FROM}&to=${TO}`);
    expect(d.channels.map((c: { code: string }) => c.code)).toEqual(['TMDT_SHOPEE', 'GAN_SHOP']);
    expect(d.channels[0]).toMatchObject({ kind: 'online', orders: 2, net: 432_000, avgOrder: 216_000, customers: 1, newCustomers: 0, grossProfit: 100_000, share: 66.7, netChange: null });
    expect(d.channels[1]).toMatchObject({
      name: 'Gần shop', orders: 1, revenue: 432_000, returns: 216_000, net: 216_000, customers: 1, newCustomers: 1, netBeforeTax: 200_000, cost: 150_000,
      grossProfit: 50_000, margin: 25, prevNet: 216_000, netChange: 0,
    });
    expect(d.channels[1].top).toEqual([{ sku: SUA, name: 'Sữa 075', qty: 2, revenue: 432_000 }]);
    expect(d.byDay).toHaveLength(20);
    expect(d.byDay.filter((x: { online: number; offline: number }) => x.online || x.offline).map((x: { online: number; offline: number }) => [x.online, x.offline]))
      .toEqual([[0, 432_000], [216_000, 0], [216_000, 0]]);
  });

  it('kỳ liền trước gồm ngày 15 tháng T−2 (thuần kỳ so 216.000); cùng kỳ năm trước = 0 → "mới"; lọc online chỉ Shopee', async () => {
    const p = await data(`view=channels&from=${FROM}&to=${TO}&compare=prev`);
    expect(p.compare).toMatchObject({ mode: 'prev', to: day(Y, MO - 1, 0) });
    expect(p.prevKpi).toMatchObject({ net: 216_000 });
    const y = await data(`view=channels&from=${FROM}&to=${TO}&compare=year`);
    expect(y.compare).toMatchObject({ mode: 'year', from: day(Y - 1, MO - 1, 1), to: day(Y - 1, MO - 1, 20) });
    expect(y.change).toMatchObject({ net: null, orders: null });
    const o = await data(`view=channels&from=${FROM}&to=${TO}&kind=online`);
    expect(o.channels.map((c: { code: string }) => c.code)).toEqual(['TMDT_SHOPEE']);
    expect(o.kpi).toMatchObject({ net: 432_000, orders: 2, onlineShare: 100 });
  });

  it('kỳ tháng này (chưa tính giá vốn): lãi gộp 50.000 · tạm tính 1', async () => {
    const d = await data(`view=channels&from=${day(Y, MO, 1)}&to=${TODAY}`);
    expect(d.kpi).toMatchObject({ orders: 1, netBeforeTax: 200_000, cost: 150_000, grossProfit: 50_000, provisional: 1 });
  });

  it('view=overview như cũ + kỳ so: 3 đơn · đơn TB 288.000; kỳ so 1 đơn · 216.000', async () => {
    const d = await data(`from=${FROM}&to=${TO}`);
    expect(d).toMatchObject({ orderCount: 3, total: 864_000, returnTotal: 216_000, net: 648_000, avgOrder: 288_000 });
    expect(d.compare).toMatchObject({ mode: 'month', from: day(Y, MO - 2, 1), orderCount: 1, total: 216_000, net: 216_000, avgOrder: 216_000 });
    expect(d.bySaleSource.map((x: { code: string }) => x.code).sort()).toEqual(['GAN_SHOP', 'TMDT_SHOPEE']);
    expect(d.bySaleSource.find((x: { code: string }) => x.code === 'GAN_SHOP')).toMatchObject({ total: 432_000, returns: 216_000, net: 216_000 });
  });

  // [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6: máy bán (pos.report.dashboard) có trả hàng + thuần theo kênh (đóng góp)
  it('máy bán CN01 kỳ T−1 01–20: Gần shop doanh thu 432.000 · trả 216.000 · thuần 216.000; Shopee thuần 432.000 (T6)', async () => {
    const r = await app.inject({ method: 'GET', url: `${M}/reports/dashboard?branch=CN01&from=${FROM}&to=${TO}`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body).toBe(200);
    const by = Object.fromEntries((r.json().data.bySaleSource as { code: string }[]).map((x) => [x.code, x]));
    expect(by.GAN_SHOP).toMatchObject({ orders: 1, total: 432_000, returns: 216_000, net: 216_000 });
    expect(by.TMDT_SHOPEE).toMatchObject({ orders: 2, total: 432_000, returns: 0, net: 432_000 });
  });

  // [2026-12-14 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: CSDL tự cộng, bỏ trần 92 ngày — kỳ dài trả 200, số khớp bản nạp từng đơn (đóng góp)
  it('kỳ > 92 ngày (T−4 → hôm nay) → 200, đủ 5 đơn; số CSDL tự cộng khớp bản nạp từng đơn (tổng quan + theo kênh)', async () => {
    const from = day(Y, MO - 4, 1);
    const ov = await data(`from=${from}&to=${TODAY}`);
    expect(ov).toMatchObject({ orderCount: 5, total: 1_296_000, returnCount: 1, returnTotal: 216_000, net: 1_080_000 });
    const ch = await data(`view=channels&from=${from}&to=${TODAY}`);
    expect(ch.kpi).toMatchObject({ orders: 5, revenue: 1_296_000, returns: 216_000, net: 1_080_000, customers: 2 });
    expect(ch.byDay.length).toBeGreaterThan(92);
    // So với bản cũ (nạp từng đơn) trên cùng dữ liệu, trong giao dịch của module (vai trò mod_pos_rw, đúng đơn vị).
    const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    const cmp = await db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('bizcity.tenant_id', ${tenantId}, true)`.execute(trx);
      await sql`SET LOCAL ROLE mod_pos_rw`.execute(trx);
      const tx = trx as never;
      const out = [];
      for (const r of [{ from: FROM, to: TO }, { from, to: TODAY }, { from: day(Y, MO, 1), to: TODAY }]) {
        const f = { ...r, branches: [] as string[] };
        const names = { GAN_SHOP: 'Gần shop', TMDT_SHOPEE: 'Shopee' };
        const old = await adminDashboard(tx, f, names);
        const neu = await adminDashboardSql(tx, f, names);
        const facts = [await posFacts(tx, r, []), await posFactsSql(tx, r, [])];
        const dash = [];
        for (const fx of facts) {
          const costOf = costLookup(await costRows(tx, fx.flatMap((x) => x.lines.map((l) => ({ sku: l.sku, itemId: l.itemId, branchCode: x.branchCode })))));
          const firstDates = new Map([[K1, day(Y, MO - 1, 5)], [K2, day(Y, MO - 2, 15)]]);
          dash.push(channelDashboard({ facts: fx, prevFacts: [], channels: await listChannels(tx, tenantId), costOf, firstDates, range: r, prevRange: r }));
        }
        out.push({ old, neu, dash });
      }
      return out;
    });
    for (const c of cmp) {
      expect(c.neu).toEqual({ ...c.old, byBranch: c.old.byBranch });
      // [2026-12-14 08:15 PM Võ Hoàng] SUA-LOI — TS2532: lấy hai bản dashboard qua biến đã kiểm có (noUncheckedIndexedAccess) (đóng góp)
      const [cu, moi] = c.dash;
      expect(cu && moi).toBeTruthy();
      expect(moi!.kpi).toEqual(cu!.kpi);
      expect(moi!.channels).toEqual(cu!.channels);
      expect(moi!.byDay).toEqual(cu!.byDay);
    }
  });

  it('từ ngày sau đến ngày → 400; thiếu pos:report → 403', async () => {
    expect((await get(`from=${TO}&to=${FROM}`)).statusCode).toBe(400);
    expect((await get(`view=channels&from=${FROM}&to=${TO}`, () => staff)).statusCode).toBe(403);
  });
});
