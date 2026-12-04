// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-087 quà tay / giảm tay trên máy bán (đóng góp)
/**
 * NT-BH-087 — quà tay / giảm tay qua máy chủ thật, theo bảng §3 của phiếu docs/nghiem-thu/ban-hang/NT-BH-087-qua-tay-giam-tay.md.
 * Chị Lan (quản lý shop) và thu ngân Minh đăng nhập máy bán bằng vé website (wp-sso); người chỉ có pos:promo-control là kế toán xem.
 * SUA500 hộp 500.000đ (thuế 8 %), BINH bình giữ nhiệt 150.000đ; CN01 có kho bán KHO01 + kho quà KHO01-KM (KKM).
 */
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { loginWithWpTicket } from '../src/modules/auth/wp-sso.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const SECRET = 'kiem-thu-nt-bh-087';
const KHO = 'KHO01';
const KM = 'KHO01-KM';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(87_000 + ++n).padStart(12, '0')}`;
const SUA = { sku: 'SUA500', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 500_000 };
const GIFT = { lineId: 'g1', sku: 'BINH', unitName: 'Cái', unitQty: 1, clientUnitPrice: 150_000, isGift: true, giftKey: 'tay:g1', warehouseCode: KM };
const order = (lines: unknown[], clientTotal: number, over: Record<string, unknown> = {}) => ({
  id: uuid(), branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true }, lines,
  promotionSelections: [], payment: { mode: 'cash', cashGiven: clientTotal }, clientTotal, coreVersion: '0.1.0', promotionsVersion: '', ...over,
});

describe.skipIf(!HAS)('NT-BH-087 — quà tay / giảm tay trên máy bán (máy chủ)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let oldSecret = '';
  let k = 0;
  let lan = '';
  let minh = '';
  let keToan = '';
  let lanId = '';
  let orderA = '';
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, token: string, payload?: unknown) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-087-${++k}-${Date.now()}` }) },
  });
  const login = async (email: string, name: string, perms: string[]) => (await loginWithWpTicket(ticket({ email, name, tenant: ctx.tenantCode, perms }))).token;
  const payload = async (docKey: string) => (await sql<{ p: { lines: Record<string, unknown>[]; totals: { total: number } } }>`
    SELECT payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(db)).rows[0]!.p;
  const control = async (token = ctx.token) => {
    const r = await req('GET', `/reports/promo-control?from=${TODAY}&to=${TODAY}`, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: Record<string, any>; meta: Record<string, any> };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-087', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA500', name: 'Sữa bột 500g', unit: 'Hộp' }, { sku: 'BINH', name: 'Bình giữ nhiệt', unit: 'Cái' }] })).status).toBeLessThan(300);
    for (const sku of ['SUA500', 'BINH']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: KHO, branchCode: 'CN01', name: 'Kho bán CN01', isDefault: true })).status).toBe(201);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: KM, branchCode: 'CN01', name: 'Kho khuyến mại CN01', typeCode: 'KKM' })).status).toBe(201);
    await nhapTon(ctx, 'CN01', [['SUA500', 20, 'Hộp']], '2026-10-01', 'NHAP-087', KHO);
    await nhapTon(ctx, 'CN01', [['BINH', 10, 'Cái']], '2026-10-01', 'NHAP-087-KM', KM);
    await khaiGia(tenantId, [['SUA500', 'Hộp', 500_000], ['BINH', 'Cái', 150_000]]);
    const set = await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.gift_warehouses', { key: 'bizcity.pos.gift_warehouses', value: [`CN01=${KM}`] });
    expect(set.status, JSON.stringify(set.body)).toBeLessThan(300);
    lan = await login('lan-087@example.test', 'Chị Lan', ['pos:sell', 'pos:return']);
    minh = await login('minh-087@example.test', 'Thu ngân Minh', ['pos:sell', 'pos:return']);
    keToan = await login('ketoan-087@example.test', 'Kế toán xem', ['pos:promo-control', 'catalog:read']);
    // Hai người đã dùng máy bán (mở ca / bán) → có trong danh sách người dùng máy bán để chọn.
    expect((await req('POST', '/shifts/open', lan, { openingCash: 0, branchCode: 'CN02' })).statusCode).toBe(201);
    const plain = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }], 500_000));
    expect(plain.statusCode, plain.body).toBe(201);
  }, 180_000);
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  it('§3.1 C1 / C2: người có pos:manual-promo-grant chọn chị Lan; người chỉ có pos:promo-control xem được, không sửa được', async () => {
    const v = await req('GET', '/manual-promo/staff', ctx.token);
    expect(v.statusCode, v.body).toBe(200);
    const cands = v.json().data.candidates as { userId: string; name: string }[];
    expect(cands.map((c) => c.name).sort()).toEqual(['Chị Lan', 'Thu ngân Minh']);
    lanId = cands.find((c) => c.name === 'Chị Lan')!.userId;
    expect((await req('PUT', '/manual-promo/staff', ctx.token, { userIds: ['user:999999'] })).statusCode).toBe(400);
    const put = await req('PUT', '/manual-promo/staff', ctx.token, { userIds: [lanId] });
    expect(put.statusCode, put.body).toBe(200);
    expect(put.json().data.staff).toEqual([expect.objectContaining({ userId: lanId, name: 'Chị Lan' })]);
    const seen = await req('GET', '/manual-promo/staff', keToan);
    expect(seen.statusCode, seen.body).toBe(200);
    expect(seen.json().data.staff.map((s: { userId: string }) => s.userId)).toEqual([lanId]);
    expect(seen.json().meta.canEdit).toBe(false);
    expect((await req('PUT', '/manual-promo/staff', keToan, { userIds: [] })).statusCode).toBe(403);
  });

  it('§3.2 C3: máy bán biết quyền — chị Lan manualPromo = true, thu ngân Minh = false', async () => {
    expect((await req('GET', '/bootstrap?branch=CN01', lan)).json().data.manualPromo).toBe(true);
    expect((await req('GET', '/bootstrap?branch=CN01', minh)).json().data.manualPromo).toBe(false);
  });

  it('§3.5 C5: bỏ trống lý do — gửi thẳng API → lỗi kiểm dữ liệu chỉ ô lý do (không mã lỗi mới)', async () => {
    const r = await req('POST', '/orders', lan, order([{ lineId: 'l1', ...SUA, manualDiscount: { kind: 'amount', value: 50_000 }, manualReason: '  ' }], 450_000));
    expect(r.statusCode, r.body).toBe(400);
    const e = r.json().error;
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.details.field).toBe('manualReason');
    expect(e.details.items[0].path).toBe('lines[0].manualReason');
    expect(e.message).toContain('Thiếu lý do');
    const g = await req('POST', '/orders', lan, order([{ lineId: 'l1', ...SUA }, GIFT], 500_000));
    expect(g.statusCode, g.body).toBe(400);
    expect(g.json().error.details.field).toBe('manualReason');
    expect(g.json().error.details.items[0].path).toBe('lines[1].manualReason');
  });

  it('§3.3 / §3.4 C7 / C8 / C9: chị Lan giảm 50.000đ hộp 500.000đ + quà tay bình giữ nhiệt → doanh thu 450.000đ, quà 0đ kho KKM', async () => {
    const o = order([
      { lineId: 'l1', ...SUA, manualDiscount: { kind: 'amount', value: 50_000 }, manualReason: 'khách VIP' },
      { ...GIFT, manualReason: 'khai trương' },
    ], 450_000);
    const r = await req('POST', '/orders', lan, o);
    expect(r.statusCode, r.body).toBe(201);
    orderA = o.id;
    expect(r.json().data.order).toMatchObject({ total: 450_000 });
    const doc = await payload(`pos:CN01:sale:${o.id}`);
    expect(doc.totals.total).toBe(450_000);
    const [l1, g1] = doc.lines;
    expect(Number(l1!.amountBeforeTax) + Number(l1!.taxAmount)).toBe(450_000);
    expect(l1).toMatchObject({ warehouseCode: KHO, note: 'Giảm tay: khách VIP' });
    expect(g1).toMatchObject({ isGift: true, amountBeforeTax: 0, taxAmount: 0, warehouseCode: KM, note: 'Quà ngoài CTKM: khai trương' });
    expect(g1).not.toHaveProperty('policyRef');
    // Bản chụp đơn giữ lý do + cờ quà tay trên dòng (bản sao website / báo cáo tách được).
    const lines = r.json().data.order.lines as Record<string, unknown>[];
    expect(lines.find((l) => l.lineId === 'g1')).toMatchObject({ giftKey: 'tay:g1', manualReason: 'khai trương', warehouseCode: KM });
  });

  it('§3.6 C1: thu ngân Minh gửi thẳng API đơn giảm tay / quà tay → POS_MANUAL_DISCOUNT', async () => {
    const d = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA, manualDiscount: { kind: 'percent', value: 10 }, manualReason: 'quen' }], 450_000));
    expect(d.statusCode, d.body).toBe(400);
    expect(d.json().error.details).toMatchObject({ reason: 'POS_MANUAL_DISCOUNT', items: [{ lineId: 'l1', sku: 'SUA500' }] });
    const g = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }, { ...GIFT, manualReason: 'quen' }], 500_000));
    expect(g.statusCode, g.body).toBe(400);
    expect(g.json().error.details).toMatchObject({ reason: 'POS_MANUAL_DISCOUNT', items: [{ lineId: 'g1', sku: 'BINH', gift: true }] });
    expect(g.json().error.message).toContain('quà ngoài chương trình BINH');
  });

  it('§3.7 C6: hạ quà chương trình từ 3 xuống 1 — thiếu lý do bị từ chối (không cần quyền); có lý do thì nhận', async () => {
    const ent = (reason?: string) => ({ giftEntitlements: [{ policyKey: 'KM087', sku: 'QUA087', entitled: 3, given: 1, ...(reason ? { reason } : {}) }] });
    const bad = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }], 500_000, ent()));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details.field).toBe('giftEntitlements');
    expect(bad.json().error.details.items[0].path).toBe('giftEntitlements[0].reason');
    const ok = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }], 500_000, ent('khách không lấy')));
    expect(ok.statusCode, ok.body).toBe(201);
  });

  it('§3.3 / §3.4 / §3.7 C12: thẻ Kiểm soát — chiết khấu tay có người giảm + lý do, bảng Quà tay, tặng thiếu có lý do, chi tiết đơn', async () => {
    const { data: d, meta } = await control();
    expect(meta.cost).toBe(true);
    expect(d.summary).toMatchObject({ manualLines: 1, manualAmount: 50_000, manualGiftLines: 1, manualGiftValue: 150_000, giftShortOrders: 1 });
    expect(d.manual).toEqual([expect.objectContaining({ sku: 'SUA500', amount: 50_000, giver: 'Chị Lan', reason: 'khách VIP' })]);
    expect(d.manualGifts).toEqual([expect.objectContaining({ sku: 'BINH', qty: 1, saleValue: 150_000, giver: 'Chị Lan', reason: 'khai trương', date: TODAY })]);
    expect(d.manualGifts[0]).toHaveProperty('costAmount');
    expect(d.findings.filter((f: { kind: string }) => f.kind === 'gift-short')).toEqual([expect.objectContaining({ sku: 'QUA087', reason: 'khách không lấy' })]);
    const o = (await req('GET', `/reports/promo-control?orderId=${orderA}`, ctx.token)).json().data;
    expect(o.lines.map((l: Record<string, unknown>) => [l.lineId, l.manualDiscount, l.manualGift, l.reason])).toEqual([['l1', 50_000, false, 'khách VIP'], ['g1', 0, true, 'khai trương']]);
    // Người không có quyền xem giá vốn (pos:report): không có cột giá vốn.
    const k2 = await control(keToan);
    expect(k2.meta.cost).toBe(false);
    expect(JSON.stringify(k2.data.manualGifts)).not.toMatch(/cost/i);
  });

  it('C12 BH24: quà tay gom nhóm "Quà ngoài chương trình"', async () => {
    const r = await req('GET', `/reports/promo-cost?from=${TODAY}&to=${TODAY}`, ctx.token);
    expect(r.statusCode, r.body).toBe(200);
    const row = (r.json().data as { key: string; name: string; giftQty: number }[]).find((x) => x.key === '@qua-tay');
    expect(row).toMatchObject({ name: 'Quà ngoài chương trình', giftQty: 1 });
  });

  it('§3.8 C10: mất mạng, chị Lan tặng quà tay rồi bị bỏ khỏi danh sách — gửi bù vẫn nhận, vào chờ duyệt BH13 (MANUAL_PROMO_NO_RIGHT)', async () => {
    const on = await req('POST', '/orders', lan, order([{ lineId: 'l1', ...SUA }, { ...GIFT, manualReason: 'khai trương' }], 500_000, { offlineCreatedAt: new Date().toISOString() }));
    expect(on.statusCode, on.body).toBe(201);
    expect(on.json().data.order.offlineReview).toMatchObject({ outcome: 'posted', reasons: [] });
    expect((await req('PUT', '/manual-promo/staff', ctx.token, { userIds: [] })).statusCode).toBe(200);
    // Mất mạng: vẫn nhận kể cả thiếu lý do (hàng đã giao).
    const off = order([{ lineId: 'l1', ...SUA }, GIFT], 500_000, { offlineCreatedAt: new Date().toISOString() });
    const r = await req('POST', '/orders', lan, off);
    expect(r.statusCode, r.body).toBe(201);
    const review = r.json().data.order.offlineReview as { outcome: string; reasons: { reason: string; message: string }[] };
    expect(review.outcome).toBe('pending_approval');
    expect(review.reasons.map((x) => x.reason)).toEqual(['MANUAL_PROMO_NO_RIGHT']);
    expect(review.reasons[0]!.message).toContain('Chị Lan');
    const row = (await sql<{ status: string }>`SELECT status FROM mod_pos.offline_reviews WHERE tenant_id = ${tenantId} AND order_id = ${off.id}`.execute(db)).rows;
    expect(row).toEqual([{ status: 'pending_approval' }]);
    expect((await req('GET', '/bootstrap?branch=CN01', lan)).json().data.manualPromo).toBe(false);
    // Có mạng sau khi bị bỏ → từ chối.
    const again = await req('POST', '/orders', lan, order([{ lineId: 'l1', ...SUA }, { ...GIFT, manualReason: 'khai trương' }], 500_000));
    expect(again.json().error.details.reason).toBe('POS_MANUAL_DISCOUNT');
  });

  it('§3.9 C11: trả hết hộp sữa của đơn có quà tay → bắt trả kèm quà tay; hoàn 450.000đ', async () => {
    const ret = (lines: unknown[]) => req('POST', '/returns', ctx.token, { id: uuid(), orderId: orderA, branchCode: 'CN01', lines, refundMethod: 'TM', reason: 'Khách trả hàng' });
    // Máy bán nhận quà tay ở dòng trả được qua giftKey.
    const able = await req('GET', `/orders/${orderA}/returnable?branch=CN01`, ctx.token);
    expect(able.statusCode, able.body).toBe(200);
    expect((able.json().data.lines as Record<string, unknown>[]).find((l) => l.lineId === 'g1')).toMatchObject({ isGift: true, giftKey: 'tay:g1', manualGift: true, returnableQty: 1 });
    const bad = await ret([{ lineId: 'l1', qty: 1 }]);
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details).toMatchObject({ reason: 'POS_GIFT_REQUIRED', gifts: [{ lineId: 'g1', qty: 1 }] });
    const ok = await ret([{ lineId: 'l1', qty: 1 }, { lineId: 'g1', qty: 1 }]);
    expect(ok.statusCode, ok.body).toBe(201);
    expect(ok.json().data.refundTotal).toBe(450_000);
  });

  // [2026-12-04 02:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C6: hạ quà chương trình Core (dòng quà có policyRef) có mạng — máy chủ nhận, không cần quyền (đóng góp)
  it('§3.7 C6: chương trình Core mua 1 tặng 2 BINH — thu ngân Minh hạ còn 1, hoặc về 0 (bỏ dòng quà), kèm lý do → nhận', async () => {
    const vnDate = (d: number) => new Date(Date.now() + 7 * 3600_000 + d * 86_400_000).toISOString().slice(0, 10);
    const cp = await call(ctx, 'POST', '/api/v1/sale-programs', { programKind: 'KM-CTY', validFrom: vnDate(-1), validTo: vnDate(30), code: 'CT087', name: 'Mua 1 tặng 2 bình', mode: 'gift',
      sku: 'SUA500', buyQty: 1, giftSku: 'BINH', giftQty: 2, quotas: [{ branchCode: 'CN01', quotaQty: 100 }] });
    expect(cp.status, JSON.stringify(cp.body)).toBe(200);
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: 'SUA500', qty: 1, price: 500_000 }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    expect(ev.body.data.gifts.map((g: { sku: string; qty: number }) => [g.sku, g.qty])).toEqual([['BINH', 2]]);
    const policyRefs = ev.body.data.policyRefs.filter((r: { key: string }) => r.key === 'CT087').map(({ key, version, hash }: { key: string; version: number; hash: string }) => ({ key, version, hash }));
    const version = policyRefs[0].version as number;
    const ent = (given: number, reason?: string) => ({ policyRefs, giftEntitlements: [{ policyKey: 'CT087', sku: 'BINH', entitled: 2, given, ...(reason ? { reason } : {}) }] });
    const coreGift = (qty: number) => ({ lineId: 'c1', sku: 'BINH', unitName: 'Cái', unitQty: qty, clientUnitPrice: 0, isGift: true, policyRef: { key: 'CT087', version, line: 'gift' } });
    // Hạ 2 → 1: thiếu lý do bị từ chối (ô giftEntitlements); có lý do (máy tự điền khi tồn quà thiếu) → nhận, chứng từ 1 bình quà.
    const bad = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }, coreGift(1)], 500_000, ent(1)));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details.field).toBe('giftEntitlements');
    const o1 = order([{ lineId: 'l1', ...SUA }, coreGift(1)], 500_000, ent(1, 'Tồn quà không đủ'));
    const one = await req('POST', '/orders', minh, o1);
    expect(one.statusCode, one.body).toBe(201);
    const doc = await payload(`pos:CN01:sale:${o1.id}`);
    expect(doc.lines.find((l) => l.lineKey === 'c1')).toMatchObject({ isGift: true, qty: 1, warehouseCode: KM, policyRef: { key: 'CT087' } });
    // Hạ về 0: máy bỏ dòng quà, vẫn gửi entitlements given 0 + lý do → nhận.
    const zero = await req('POST', '/orders', minh, order([{ lineId: 'l1', ...SUA }], 500_000, ent(0, 'Kho quà chung không đủ')));
    expect(zero.statusCode, zero.body).toBe(201);
  });
});
