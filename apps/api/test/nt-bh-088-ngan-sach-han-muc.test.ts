// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-088 ngân sách + hạn mức số lượng chương trình khuyến mại (đóng góp)
/**
 * NT-BH-088 — ngân sách / hạn mức số lượng quà và hàng được giảm qua máy chủ thật, theo bảng §3 của phiếu
 * docs/nghiem-thu/ban-hang/NT-BH-088-ngan-sach-han-muc-so-luong.md.
 * SUA hộp 1.000.000đ, QUA ly quà 100.000đ (thuế 8 %). CN01, CN02 thuộc chi nhánh PT (cơ cấu tổ chức DM16).
 *   KM88-NS: ngân sách 1.000.000đ.   KM88-Q: tối đa 3 quà tổng (sau sửa 5).   KM88-S: tổng 10 quà, CN01 riêng 1 quà.
 *   KM88-D: tối đa 5 hàng được giảm tổng (đếm theo ĐVT nhỏ nhất; promoQty khi máy bán chỉ giảm một phần dòng).
 * Kế toán xem (chỉ pos:promo-control + catalog:read + settings:write, vé website) — không thấy ngân sách.
 */
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { dispatchOnce } from '@bizcity/platform/core/events';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { loginWithWpTicket } from '../src/modules/auth/wp-sso.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const VOUCHER = fileURLToPath(new URL('../../../modules/voucher/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const SECRET = 'kiem-thu-nt-bh-088';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
type Ref = { key: string; version: number; hash: string };
const GIFT_KEYS = new Set(['KM88-Q', 'KM88-S', 'KM88-PB']);

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(88_000 + ++n).padStart(12, '0')}`;

describe.skipIf(!HAS)('NT-BH-088 — ngân sách + hạn mức số lượng chương trình khuyến mại (máy chủ)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let oldSecret = '';
  let keToan = '';
  let k = 0;
  const refs = new Map<string, Ref>();
  const req = (method: 'GET' | 'POST', url: string, token = ctx.token, payload?: unknown) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-088-${++k}-${Date.now()}` }) },
  });
  const ref = (key: string, line: 'gift' | 'discount') => ({ policyRef: { key, version: refs.get(key)!.version, line } });
  const sua = (lineId: string, qty = 1, extra: Record<string, unknown> = {}) => ({ lineId, sku: 'SUA', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 1_000_000, ...extra });
  const qua = (lineId: string, key: string, qty = 1) => ({ lineId, sku: 'QUA', unitName: 'Cái', unitQty: qty, clientUnitPrice: 100_000, isGift: true, ...ref(key, 'gift') });
  const order = (lines: Record<string, unknown>[], clientTotal: number, over: Record<string, unknown> = {}) => {
    const keys = [...new Set(lines.map((l) => (l.policyRef as { key?: string } | undefined)?.key).filter((x): x is string => Boolean(x)))];
    return {
      id: uuid(), branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true }, lines,
      promotionSelections: [], payment: { mode: 'cash', cashGiven: clientTotal }, clientTotal, coreVersion: '0.1.0', promotionsVersion: '',
      policyRefs: keys.map((x) => refs.get(x)!), ...over,
    };
  };
  const post = (o: unknown) => req('POST', '/orders', ctx.token, o);
  const saveLimits = async (key: string, limits: Record<string, unknown>, token = ctx.token) => {
    const r = await req('POST', '/promo/limits/save', token, { key, limits });
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: { key: string; limits: Record<string, any>; changes: string[] }; meta: Record<string, any> };
  };
  const posLimits = async (branch = 'CN01') => {
    const r = await req('GET', `/promo/limits?branch=${branch}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data.items as { policyKey: string; gift: { remaining: number | null }; discountQty: { remaining: number | null } }[];
  };
  const control = async (token = ctx.token) => {
    const r = await req('GET', `/reports/promo-control?from=${TODAY}&to=${TODAY}`, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: Record<string, any>; meta: Record<string, any> };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await runModuleMigrations('voucher', path.join(VOUCHER, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-088', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    for (const [code, name] of [['PT', 'Chi nhánh Phú Thọ'], ['CN02', 'Cửa hàng 02']]) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name })).status).toBe(201);
    // D9: CN01, CN02 thuộc chi nhánh PT theo cơ cấu tổ chức DM16 (unit_parent_id — NT-BH-080).
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'PT')
      WHERE tenant_id = ${tenantId} AND code IN ('CN01', 'CN02')`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA', name: 'Sữa bột', unit: 'Hộp' }, { sku: 'QUA', name: 'Ly quà', unit: 'Cái' }] })).status).toBeLessThan(300);
    for (const sku of ['SUA', 'QUA']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const b of ['CN01', 'CN02']) await nhapTon(ctx, b, [['SUA', 100, 'Hộp'], ['QUA', 100, 'Cái']], '2026-10-01', `NHAP-088-${b}`);
    await khaiGia(tenantId, [['SUA', 'Hộp', 1_000_000], ['QUA', 'Cái', 100_000]]);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH088', name: 'Đại lý Phú Thọ' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    for (const key of ['KM88-NS', 'KM88-Q', 'KM88-S', 'KM88-D', 'KM88-PB']) {
      const p = await call(ctx, 'POST', '/api/v1/policies', {
        // [2026-12-08 Võ Hoàng] NGHIEM-THU — NT-BH-100 (D1): chương trình có dòng quà phải là chương trình tặng quà thật — máy chủ tính lại quà theo Core,
        // quà gắn chương trình chỉ giảm giá bị từ chối. KM88-Q / S / PB: mua 1 SUA tặng tới 5 QUA (đủ cho số quà test gửi); hạn mức vẫn chặn như cũ (đóng góp)
        key, effectiveFrom: vnDate(-1), reason: `NT-BH-088 ${key}`,
        ...(GIFT_KEYS.has(key)
          ? { ruleContract: 'sale.promo.buy_x_get_y@2', params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(30), buy: { items: [{ sku: 'SUA', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QUA', qty: 5 }], choose: 1 }, repeat: false } }
          : { ruleContract: 'sale.promo.tiered@1', params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(30), skus: ['SUA'], basis: 'qty', tiers: [{ min: 1, pct: 1 }] } }),
      });
      expect(p.status, JSON.stringify(p.body)).toBe(201);
      const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: 'SUA', qty: 1, price: 1_000_000 }], policies: [{ key }] });
      expect(ev.status, JSON.stringify(ev.body)).toBe(200);
      const r = (ev.body.data.policyRefs as Ref[]).find((x) => x.key === key)!;
      refs.set(key, { key, version: r.version, hash: r.hash });
    }
    keToan = (await loginWithWpTicket(ticket({ email: 'ketoan-088@example.test', name: 'Kế toán xem', tenant: ctx.tenantCode, perms: ['pos:promo-control', 'catalog:read', 'settings:write'] }))).token;
  }, 180_000);
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  it('§3.1 / §3.2 ngân sách 1.000.000đ: tổng chi phí 820.000đ → Sắp hết 82 %; bán tiếp vượt → Vượt, vẫn bán', async () => {
    const s = await saveLimits('KM88-NS', { budget: 1_000_000 });
    expect(s.data.changes).toEqual(['Ngân sách: trống → 1.000.000đ']);
    const o1 = await post(order([sua('l1', 1, { promoDiscount: 820_000, ...ref('KM88-NS', 'discount') })], 180_000));
    expect(o1.statusCode, o1.body).toBe(201);
    let c = await control();
    expect(c.meta.cost).toBe(true);
    expect(c.data.budgets).toEqual([expect.objectContaining({ key: 'KM88-NS', budget: 1_000_000, used: 820_000, pct: 82, level: 'near', shops: [{ branch: 'CN01', unit: 'PT', used: 820_000 }] })]);
    expect(c.data.summary).toMatchObject({ budgetNear: 1, budgetOver: 0 });
    // Cột % ngân sách ở danh sách BH18.
    const all = await req('GET', '/promo/limits/log');
    expect(all.json().data.items.find((x: { key: string }) => x.key === 'KM88-NS').budget).toMatchObject({ pct: 82, level: 'near' });
    const o2 = await post(order([sua('l1', 1, { promoDiscount: 200_000, ...ref('KM88-NS', 'discount') })], 800_000));
    expect(o2.statusCode, o2.body).toBe(201);
    c = await control();
    expect(c.data.budgets[0]).toMatchObject({ used: 1_020_000, pct: 102, level: 'over' });
    expect(c.data.summary).toMatchObject({ budgetNear: 0, budgetOver: 1 });
    // Ngân sách không có hạn mức số lượng → máy bán không nhận mục nào.
    expect((await posLimits()).map((x) => x.policyKey)).not.toContain('KM88-NS');
  });

  it('ngân sách là số liệu chi phí: người không có pos:report không thấy, sửa hạn mức không xoá ngân sách', async () => {
    const c = await control(keToan);
    expect(c.meta.cost).toBe(false);
    expect(c.data.budgets).toEqual([]);
    const v = await req('GET', '/promo/limits/log?key=KM88-NS', keToan);
    expect(v.json().data.items[0].limits).toEqual({});
    expect(v.json().data.items[0]).not.toHaveProperty('budget');
    const s = await saveLimits('KM88-NS', { budget: 5, discountQty: { total: 100 } }, keToan);
    expect(s.data.limits).toEqual({ discountQty: { total: 100 } });
    const owner = await req('GET', '/promo/limits/log?key=KM88-NS');
    expect(owner.json().data.items[0].limits).toEqual({ budget: 1_000_000, discountQty: { total: 100 } });
    await saveLimits('KM88-NS', { budget: 1_000_000 });
  });

  it('§3.3 / §3.4 tối đa 3 quà tổng: đã tặng 2, đơn được 2 → gửi thẳng API bị chặn mã hạn mức; tặng 1 + lý do hạ quà → nhận; đơn sau bị chặn', async () => {
    await saveLimits('KM88-Q', { gift: { total: 3 } });
    for (let i = 0; i < 2; i++) expect((await post(order([sua('l1'), qua('g1', 'KM88-Q')], 1_000_000))).statusCode).toBe(201);
    expect((await posLimits()).find((x) => x.policyKey === 'KM88-Q')).toEqual({ policyKey: 'KM88-Q', gift: { remaining: 1 }, discountQty: { remaining: null } });
    const over = await post(order([sua('l1'), qua('g1', 'KM88-Q', 2)], 1_000_000));
    expect(over.statusCode, over.body).toBe(400);
    const e = over.json().error;
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.details).toMatchObject({ reason: 'POS_PROMO_QUOTA', policyKey: 'KM88-Q', kind: 'gift', remaining: 1, items: [{ policyKey: 'KM88-Q', kind: 'gift', remaining: 1, need: 2 }] });
    expect(e.message).toContain('KM88-Q — SL quà tặng còn 1, đơn 2');
    // Máy bán tặng tới phần còn lại (1), tự ghi lý do hạ quà "Hết hạn mức chương trình" (NT-BH-087).
    const ok = await post(order([sua('l1'), qua('g1', 'KM88-Q')], 1_000_000, { giftEntitlements: [{ policyKey: 'KM88-Q', sku: 'QUA', entitled: 2, given: 1, reason: 'Hết hạn mức chương trình' }] }));
    expect(ok.statusCode, ok.body).toBe(201);
    expect((await posLimits()).find((x) => x.policyKey === 'KM88-Q')!.gift.remaining).toBe(0);
    const after = await post(order([sua('l1'), qua('g1', 'KM88-Q')], 1_000_000));
    expect(after.statusCode).toBe(400);
    expect(after.json().error.details).toMatchObject({ reason: 'POS_PROMO_QUOTA', policyKey: 'KM88-Q', kind: 'gift', remaining: 0 });
    // Thẻ Kiểm soát: hạn mức số lượng tổng đã hết.
    const c = await control();
    expect(c.data.limits).toContainEqual(expect.objectContaining({ key: 'KM88-Q', kind: 'gift', branch: '', max: 3, used: 3, level: 'out' }));
    expect(c.data.summary.limitOut).toBeGreaterThanOrEqual(1);
  });

  it('§3.6 sửa tối đa quà 3 → 5 khi chương trình đang chạy: áp ngay, nhật ký người sửa, 3 → 5', async () => {
    const s = await saveLimits('KM88-Q', { gift: { total: 5 } });
    expect(s.data.changes).toEqual(['Tối đa SL quà tặng — tổng: 3 → 5']);
    expect((await posLimits()).find((x) => x.policyKey === 'KM88-Q')!.gift.remaining).toBe(2);
    expect((await post(order([sua('l1'), qua('g1', 'KM88-Q', 2)], 1_000_000))).statusCode).toBe(201);
    const log = (await req('GET', '/promo/limits/log?key=KM88-Q')).json().data.log as { note: string; actorName: string; source: string }[];
    expect(log[0]).toMatchObject({ note: 'Tối đa SL quà tặng — tổng: 3 → 5', source: 'edit' });
    expect(log[0]!.actorName).toBeTruthy();
    expect(log).toHaveLength(2);
    // Lưu lại đúng mức cũ → không ghi nhật ký.
    expect((await saveLimits('KM88-Q', { gift: { total: 5 } })).data.changes).toEqual([]);
  });

  it('§3.7 mất mạng tặng vượt, gửi bù → nhận, đếm, đánh dấu; báo cáo hạn mức cột "Vượt khi mất mạng"; trả cả đơn trả lại hạn mức', async () => {
    const off = order([sua('l1'), qua('g1', 'KM88-Q')], 1_000_000, { offlineCreatedAt: `${TODAY}T03:00:00.000Z` });
    const r = await post(off);
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.promoLimitOffline).toEqual([expect.objectContaining({ policyKey: 'KM88-Q', kind: 'gift', remaining: 0, need: 1 })]);
    expect(r.json().data.order.offlineReview.reasons).toContainEqual(expect.objectContaining({ reason: 'PROMO_QUOTA' }));
    const rep = await req('GET', `/promo/report?from=${TODAY}&to=${TODAY}&key=KM88-Q`);
    expect(rep.statusCode, rep.body).toBe(200);
    expect(rep.json().data).toEqual([expect.objectContaining({
      key: 'KM88-Q', branchCode: 'CN01', unit: 'PT', giftBaseQty: 6, offlineOver: 1, giftLimit: { total: 5, shop: null, usedTotal: 6, usedShop: 6, remaining: 0 },
    })]);
    const ret = await req('POST', '/returns', ctx.token, { id: uuid(), orderId: off.id, branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 1 }, { lineId: 'g1', qty: 1 }], refundMethod: 'TM', reason: 'Khách trả cả đơn' });
    expect(ret.statusCode, ret.body).toBe(201);
    expect((await req('GET', `/promo/report?from=${TODAY}&to=${TODAY}&key=KM88-Q`)).json().data[0].giftLimit.usedTotal).toBe(5);
  });

  it('§3.5 shop A mức 1 quà, tổng 10: shop A đã tặng 1 → shop A dừng, shop B vẫn áp', async () => {
    await saveLimits('KM88-S', { gift: { total: 10, shops: { CN01: 1 } } });
    expect((await post(order([sua('l1'), qua('g1', 'KM88-S')], 1_000_000))).statusCode).toBe(201);
    const a = await post(order([sua('l1'), qua('g1', 'KM88-S')], 1_000_000));
    expect(a.statusCode).toBe(400);
    expect(a.json().error.details).toMatchObject({ policyKey: 'KM88-S', kind: 'gift', remaining: 0 });
    expect((await posLimits('CN02')).find((x) => x.policyKey === 'KM88-S')!.gift.remaining).toBe(9);
    const b = await post(order([sua('l1'), qua('g1', 'KM88-S')], 1_000_000, { branchCode: 'CN02' }));
    expect(b.statusCode, b.body).toBe(201);
  });

  it('D6 / D10 hàng được giảm: đếm theo ĐVT nhỏ nhất, promoQty khi giảm một phần; vượt → chặn; promoQty lớn hơn dòng → lỗi kiểm', async () => {
    await saveLimits('KM88-D', { discountQty: { total: 5 } });
    expect((await post(order([sua('l1', 3, { promoDiscount: 30_000, ...ref('KM88-D', 'discount') })], 2_970_000))).statusCode).toBe(201);
    const part = await post(order([sua('l1', 4, { promoDiscount: 20_000, promoQty: 2, ...ref('KM88-D', 'discount') })], 3_980_000));
    expect(part.statusCode, part.body).toBe(201);
    const over = await post(order([sua('l1', 1, { promoDiscount: 10_000, ...ref('KM88-D', 'discount') })], 990_000));
    expect(over.statusCode).toBe(400);
    expect(over.json().error.details).toMatchObject({ reason: 'POS_PROMO_QUOTA', policyKey: 'KM88-D', kind: 'discountQty', remaining: 0 });
    await saveLimits('KM88-D', { discountQty: { total: 50 } });
    const bad = await post(order([sua('l1', 1, { promoDiscount: 10_000, promoQty: 2, ...ref('KM88-D', 'discount') })], 990_000));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details.field).toBe('promoQty');
  });

  it('§3.8 "Chọn cả chi nhánh" PT: nhóm mọi cửa hàng đang có của chi nhánh; Kiểm soát / báo cáo có chi nhánh, lọc chi nhánh', async () => {
    const g = await req('GET', '/promo/limits/log?only=groups');
    expect(g.statusCode, g.body).toBe(200);
    expect(g.json().data.groups).toEqual([{ code: 'PT', name: 'Chi nhánh Phú Thọ', shops: [{ code: 'CN01', name: expect.any(String) }, { code: 'CN02', name: 'Cửa hàng 02' }] }]);
    expect((await control()).data.groups.map((x: { code: string }) => x.code)).toEqual(['PT']);
    const byUnit = await req('GET', `/promo/report?from=${TODAY}&to=${TODAY}&unit=PT`);
    expect(new Set((byUnit.json().data as { unit: string }[]).map((x) => x.unit))).toEqual(new Set(['PT']));
    expect((await req('GET', `/promo/report?from=${TODAY}&to=${TODAY}&unit=KHONG`)).json().data).toEqual([]);
  });

  it('D7: bản nháp mang hạn mức (bước Hạn mức của form) → đặt lúc duyệt, nhật ký "Theo bản duyệt"; nháp không mang → giữ mức đang có', async () => {
    const tiered = { ruleContract: 'sale.promo.tiered@1', effectiveFrom: TODAY, branchCodes: ['CN01'],
      params: { priority: 0, exclusive: false, validFrom: TODAY, validTo: vnDate(10), skus: ['SUA'], basis: 'qty', tiers: [{ min: 1, pct: 2 }] } };
    const c = await req('POST', '/promo/drafts', ctx.token, { key: 'KM88-NHAP', ...tiered, reason: 'Nháp có hạn mức', quota: { limits: { gift: { total: 7 }, budget: 300_000 } }, submit: true });
    expect(c.statusCode, c.body).toBe(200);
    const a = await req('POST', `/promo/drafts/${c.json().data.draft.id}/approve`, ctx.token, { note: 'ok' });
    expect(a.statusCode, a.body).toBe(200);
    const v = (await req('GET', '/promo/limits/log?key=KM88-NHAP')).json().data;
    expect(v.items[0].limits).toEqual({ budget: 300_000, gift: { total: 7 } });
    expect(v.log[0]).toMatchObject({ source: 'approve', note: 'Ngân sách: trống → 300.000đ; Tối đa SL quà tặng — tổng: trống → 7' });
  });

  it('BH10: phiếu bán vượt hạn mức số lượng → duyệt bị chặn PHIEU_BAN_PROMO_QUOTA { policyKey, kind, remaining }; vừa đủ → duyệt được, đếm chung', async () => {
    await saveLimits('KM88-PB', { gift: { total: 3 } });
    expect((await post(order([sua('l1'), qua('g1', 'KM88-PB')], 1_000_000))).statusCode).toBe(201);
    const doc = async (giftQty: number) => {
      const r = await app.inject({
        method: 'POST', url: '/api/v1/m/phieu-ban/docs', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-088-pb-${++k}-${Date.now()}` },
        payload: {
          docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH088' }, payments: [], policyRefs: [refs.get('KM88-PB')!],
          lines: [{ lineKey: 'L1', sku: 'SUA', qty: 1, unitPrice: 1_000_000 },
            { lineKey: 'L2', sku: 'QUA', qty: giftQty, unitPrice: 0, isGift: true, policyRef: { key: 'KM88-PB', version: refs.get('KM88-PB')!.version, line: 'gift' } }],
        } as never,
      });
      expect(r.statusCode, r.body).toBe(200);
      return r.json().data.id as string;
    };
    const approve = (id: string) => app.inject({ method: 'POST', url: `/api/v1/m/phieu-ban/docs/${id}/approve`, payload: {} as never,
      headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-088-pa-${++k}-${Date.now()}` } });
    const big = await approve(await doc(3));
    expect(big.statusCode, big.body).toBe(400);
    expect(big.json().error.details).toMatchObject({ reason: 'PHIEU_BAN_PROMO_QUOTA', policyKey: 'KM88-PB', kind: 'gift', remaining: 2, items: [{ policyKey: 'KM88-PB', kind: 'gift', remaining: 2, need: 3 }] });
    expect(big.json().error.message).toContain('KM88-PB — SL quà tặng còn 2, phiếu 3');
    const ok = await approve(await doc(2));
    expect(ok.statusCode, ok.body).toBe(200);
    await dispatchOnce({ consumers: ['pos.promo-use-phieu-ban'], limit: 100 });
    expect((await posLimits()).find((x) => x.policyKey === 'KM88-PB')!.gift.remaining).toBe(0);
  });

  it('quyền: sửa hạn mức cần settings:write; máy bán đọc /promo/limits bằng pos:sell', async () => {
    const pos = (await loginWithWpTicket(ticket({ email: 'thu-ngan-088@example.test', name: 'Thu ngân', tenant: ctx.tenantCode, perms: ['pos:sell'] }))).token;
    expect((await req('GET', '/promo/limits?branch=CN01', pos)).statusCode).toBe(200);
    expect((await req('POST', '/promo/limits/save', pos, { key: 'KM88-Q', limits: {} })).statusCode).toBe(403);
    expect((await req('POST', '/promo/limits/save', ctx.token, { key: 'KM88-Q', limits: { gift: { total: -1 } } })).statusCode).toBe(400);
  });
});
