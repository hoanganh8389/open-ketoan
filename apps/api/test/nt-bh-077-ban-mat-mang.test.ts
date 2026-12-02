// [2026-12-01 12:20 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-077 bán khi mất mạng (khuôn outbox / inbox) (đóng góp)
/**
 * NT-BH-077 — đơn bán lúc mất mạng gửi bù (Hoàng chốt 01/12/2026, báo cáo 109): máy chủ KHÔNG từ chối vì lệch giá / khuyến mại — khớp thì ghi
 * sổ (biên nhận posted); lệch thì ghi sổ theo tiền đã thu + dòng chờ duyệt kèm lý do (PROMO_VERSION_STALE, PROMO_MISMATCH, TOTAL_MISMATCH,
 * PROMO_REF_MISSING…); gửi lại cùng id + nội dung → đơn cũ; khác nội dung → POS_ORDER_ID_REUSED; khách nhập SĐT lúc mất mạng khớp danh mục và
 * tích điểm; BH13 danh sách + duyệt. Số theo docs/nghiem-thu/ban-hang/NT-BH-077-ban-khi-mat-mang.md §5.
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
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const LOY = fileURLToPath(new URL('../../../modules/loyalty/', import.meta.url));
const HAS_LOY = existsSync(path.join(LOY, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const LP = {
  version: 'lp-test-077', settings: { enablePosEarn: true, enablePosRedeem: true, enableTierMultiplier: true, minRedeemPoints: 0, pointLabel: 'điểm' },
  tiers: [{ key: 'member', name: 'Thành viên', minPoints: 0, multiplier: 1 }],
  policies: [{ id: 1, code: 'TICH10K', title: 'TICH10K', type: 1, priority: 1, status: 1, autoApply: true, startDate: 0, endDate: 0, applyToBlogIds: [], rules: { earn_rate: 1, earn_unit: 10000, point_expiry_days: 365 } }],
};

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(77_000_000 + ++n).padStart(12, '0')}`;
type Ref = { key: string; version: number; hash: string };
type Receipt = { outcome: string; reasons: { reason: string; message: string; items?: unknown }[] };

describe.skipIf(!HAS)('NT-BH-077 — bán khi mất mạng: không từ chối đơn gửi bù, lệch thì chờ duyệt', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  let v1: Ref[] = [];
  let v2: Ref[] = [];
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, key?: string) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': key ?? `nt-bh-077-${++k}-${Date.now()}` }) },
  });
  const ok = (r: { status: number; body: unknown }) => expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  const offlineAt = new Date().toISOString();
  /** Đơn SUA77 × 1 (100.000) giảm theo KM77 — `discount` tiền giảm, `refs` căn cứ chương trình; mất mạng (offlineCreatedAt) trừ khi `online`. */
  const order = (id: string, discount: number, refs: Ref[] | { key: string; version: number }[], over: Record<string, unknown> = {}) => ({
    id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', sku: 'SUA77', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 100_000, ...(discount ? { promoDiscount: discount, policyRef: { key: 'KM77', version: refs[0]?.version ?? 1, line: 'discount' } } : {}) }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: 100_000 }, clientTotal: 100_000 - discount, coreVersion: '0.1.0', promotionsVersion: '',
    ...(refs.length ? { policyRefs: refs } : {}), offlineCreatedAt: offlineAt,
    offlinePromo: { source: 'cache', evaluatedAt: offlineAt, policiesEtag: 'etag-test' }, ...over,
  });
  /** Đơn SUB77 (50.000 / hộp, không khuyến mại). */
  const plain = (id: string, qty: number, clientTotal: number, over: Record<string, unknown> = {}) => ({
    id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', sku: 'SUB77', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 50_000 }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: clientTotal }, clientTotal, coreVersion: '0.1.0', promotionsVersion: '', offlineCreatedAt: offlineAt, ...over,
  });
  const reviewsOf = async (id: string) => (await sql<{ status: string; reasons: Receipt['reasons'] }>`
    SELECT status, reasons FROM mod_pos.offline_reviews WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows;
  const saleTotal = async (id: string) => (await sql<{ s: string; p: { totals: { total: number } } }>`
    SELECT status AS s, payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${`pos:CN01:sale:${id}`}`.execute(db)).rows[0];

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    if (HAS_LOY) await runModuleMigrations('loyalty', path.join(LOY, 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.branches'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-077', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA77', name: 'Sữa 77', unit: 'Hộp' }, { sku: 'SUB77', name: 'Sữa không KM 77', unit: 'Hộp' }] })).status).toBeLessThan(300);
    for (const sku of ['SUA77', 'SUB77']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH077', name: 'Chị Hoa 077', kind: 'customer', phone: '0909077077' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA77', 100, 'Hộp'], ['SUB77', 100, 'Hộp']]);
    await khaiGia(tenantId, [['SUA77', 'Hộp', 100_000], ['SUB77', 'Hộp', 50_000]]);
    // KM77 bản 1 (giảm 10 %) từ hôm qua; tính một lần để lấy căn cứ (mã + bản + băm) như máy bán lưu lúc có mạng.
    const pub = (pct: number, from: string) => call(ctx, 'POST', '/api/v1/policies', {
      key: 'KM77', ruleContract: 'sale.promo.price_lines@2', effectiveFrom: from, reason: `NT-BH-077 giảm ${pct} %`, params: { basis: 'qty', lines: [{ sku: 'SUA77', pct }] },
    });
    const ev = async () => (await call<{ data: { policyRefs: Ref[]; discounts: { amount: number }[] } }>(ctx, 'POST', '/api/v1/policies/evaluate', {
      docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: 'SUA77', qty: 1, price: 100_000 }],
    })).body.data;
    ok(await pub(10, vnDate(-1)));
    const e1 = await ev();
    expect(e1.discounts.map((d) => d.amount)).toEqual([10_000]);
    v1 = e1.policyRefs.map(({ key, version, hash }) => ({ key, version, hash }));
    // Đơn có mạng theo bản 1 trước khi đổi bản: ghi bình thường.
    const on = await req('POST', `${M}/orders`, order(uuid(), 10_000, v1, { offlineCreatedAt: undefined, offlinePromo: undefined }));
    expect(on.statusCode, on.body).toBe(201);
    // Bản 2 (giảm 20 %) hiệu lực từ hôm nay — bản 1 đóng ở hôm qua.
    ok(await pub(20, TODAY));
    const e2 = await ev();
    expect(e2.discounts.map((d) => d.amount)).toEqual([20_000]);
    v2 = e2.policyRefs.map(({ key, version, hash }) => ({ key, version, hash }));
    expect(v2[0]!.version).toBe(2);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§5 dòng 1: đơn mất mạng mang KM77 bản 1 (giảm 10.000, thu 90.000) → 201, ghi sổ 90.000, chờ duyệt PROMO_VERSION_STALE + PROMO_MISMATCH', async () => {
    const id = uuid();
    const key = `nt-bh-077-ban-${id}`;
    const r = await req('POST', `${M}/orders`, order(id, 10_000, v1), key);
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { code: string; total: number; offlineReview: Receipt };
    expect(o.total).toBe(90_000);
    expect(o.offlineReview.outcome).toBe('pending_approval');
    expect(o.offlineReview.reasons.map((x) => x.reason)).toEqual(['PROMO_VERSION_STALE', 'PROMO_MISMATCH']);
    expect(o.offlineReview.reasons[0]!.message).toContain('KM77 bản 1 (bản hiệu lực là 2)');
    expect(o.offlineReview.reasons[1]!.message).toContain('tiền giảm máy ghi 10.000, tính lại 20.000');
    const ev = await saleTotal(id);
    expect([ev!.s, ev!.p.totals.total]).toEqual(['posted', 90_000]);
    expect((await reviewsOf(id)).map((x) => x.status)).toEqual(['pending_approval']);

    // §5 dòng 2: gửi lại cùng khoá → kết quả cũ; khoá khác, cùng id + nội dung → đơn cũ (cùng mã), không thêm dòng.
    const again = await req('POST', `${M}/orders`, order(id, 10_000, v1), key);
    expect(again.statusCode, again.body).toBe(201);
    expect(again.json().data.order.code).toBe(o.code);
    const replay = await req('POST', `${M}/orders`, order(id, 10_000, v1));
    expect(replay.statusCode, replay.body).toBe(201);
    expect(replay.json().data.order).toMatchObject({ code: o.code, offlineReview: { outcome: 'pending_approval' } });
    expect((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]!.n).toBe('1');
    expect(await reviewsOf(id)).toHaveLength(1);

    // §5 dòng 3: cùng id, nội dung khác → POS_ORDER_ID_REUSED (không ghi đè).
    const other = await req('POST', `${M}/orders`, order(id, 20_000, v2));
    expect(other.statusCode, other.body).toBe(409);
    expect(other.json().error.details).toMatchObject({ reason: 'POS_ORDER_ID_REUSED' });
  });

  it('§5 dòng 4: đơn mất mạng đúng KM77 bản 2 (giảm 20.000, thu 80.000) → posted, không dòng chờ duyệt', async () => {
    const id = uuid();
    const r = await req('POST', `${M}/orders`, order(id, 20_000, v2));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order).toMatchObject({ total: 80_000, offlineReview: { outcome: 'posted', reasons: [] } });
    expect(await reviewsOf(id)).toHaveLength(0);
  });

  it('§5 dòng 5: đơn CÓ mạng tổng lệch vẫn bị chặn POS_PRICE_CHANGED (luồng có mạng không đổi)', async () => {
    const r = await req('POST', `${M}/orders`, plain(uuid(), 2, 90_000, { offlineCreatedAt: undefined }));
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_PRICE_CHANGED' });
  });

  it('§5 dòng 6: đơn mất mạng thu 90.000 trong khi tổng tính 100.000 → 201, ghi sổ 90.000, TOTAL_MISMATCH (không POS_PRICE_CHANGED)', async () => {
    const id = uuid();
    const r = await req('POST', `${M}/orders`, plain(id, 2, 90_000));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { total: number; offlineReview: Receipt; payment: unknown };
    expect(o.total).toBe(90_000);
    expect(o.offlineReview.reasons).toEqual([expect.objectContaining({ reason: 'TOTAL_MISMATCH', items: { clientTotal: 90_000, total: 100_000 } })]);
    expect((await saleTotal(id))!.p.totals.total).toBe(90_000);
  });

  it('§5 dòng 7: dòng giảm mà policyRefs không kèm băm → 201, PROMO_REF_MISSING', async () => {
    const id = uuid();
    const r = await req('POST', `${M}/orders`, order(id, 20_000, [{ key: 'KM77', version: 2 }]));
    expect(r.statusCode, r.body).toBe(201);
    const reasons = (r.json().data.order.offlineReview as Receipt).reasons.map((x) => x.reason);
    expect(reasons).toEqual(['PROMO_REF_MISSING']);
  });

  it('§5 dòng 8–9: khách nhập SĐT lúc mất mạng — có trong danh mục → đúng khách (tích điểm); chưa có → "Khách <SĐT>"', async () => {
    if (HAS_LOY) expect((await req('POST', '/api/v1/m/loyalty/program', { branchCode: 'CN01', storeId: 2, program: LP })).statusCode).toBe(200);
    const id = uuid();
    const r = await req('POST', `${M}/orders`, plain(id, 2, 100_000, { customer: { phone: '0909077077', name: '' } }));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.customer).toMatchObject({ id: 'KH077', name: 'Chị Hoa 077' });
    expect((await sql<{ c: string }>`SELECT customer_code AS c FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]!.c).toBe('KH077');
    if (HAS_LOY) {
      await dispatchOnce({ tenantId, consumers: ['loyalty.order-earn'] });
      const p = Number((await sql<{ p: string }>`SELECT coalesce(sum(points), 0) AS p FROM mod_loyalty.entries WHERE tenant_id = ${tenantId} AND ref_id = ${id} AND kind = 'earn'`.execute(db)).rows[0]!.p);
      expect(p).toBe(10);
    }
    const id2 = uuid();
    const r2 = await req('POST', `${M}/orders`, plain(id2, 1, 50_000, { customer: { phone: '0909077078', name: '' } }));
    expect(r2.statusCode, r2.body).toBe(201);
    expect(r2.json().data.order.customer).toMatchObject({ id: '0909077078', name: 'Khách 0909077078', phone: '0909077078' });
  });

  it('§5 dòng 10: BH13 danh sách chờ duyệt → duyệt → duyệt lại trả kết quả cũ', async () => {
    const list = await req('GET', `${M}/admin/offline-reviews?status=pending_approval&from=${TODAY}&to=${TODAY}`);
    expect(list.statusCode, list.body).toBe(200);
    const rows = list.json().data as { orderId: string; orderCode: string; clientTotal: number; reasons: { reason: string }[]; status: string }[];
    expect(rows.length).toBe(3);
    expect(list.json().meta.pending).toBe(3);
    const first = rows.find((x) => x.reasons.some((y) => y.reason === 'PROMO_VERSION_STALE'))!;
    expect(first).toMatchObject({ clientTotal: 90_000, status: 'pending_approval' });
    const a = await req('POST', `${M}/admin/offline-reviews/${first.orderId}/approve`, { note: 'Đã đối chiếu két' });
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().data).toMatchObject({ status: 'approved', note: 'Đã đối chiếu két' });
    const b = await req('POST', `${M}/admin/offline-reviews/${first.orderId}/approve`, { note: 'lần 2' });
    expect(b.json().data).toMatchObject({ status: 'approved', note: 'Đã đối chiếu két' });
    const left = await req('GET', `${M}/admin/offline-reviews?status=pending_approval&from=${TODAY}&to=${TODAY}`);
    expect(left.json().meta.pending).toBe(2);
    const none = await req('POST', `${M}/admin/offline-reviews/khong-co/approve`, {});
    expect(none.statusCode).toBe(404);
  });
});
