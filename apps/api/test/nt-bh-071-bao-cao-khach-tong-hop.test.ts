// [2026-11-30 12:01 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-071 báo cáo khách hàng tổng hợp + lọc nhóm / loại khách (đóng góp)
/**
 * NT-BH-071 — BH23 thêm quà 3 loại (KM / đổi điểm / hàng 0đ), khách mới / cũ (lần mua đầu toàn hệ thống), voucher 4 cột (được phát / đã dùng /
 * còn hạn / hết hạn chưa dùng), điểm cuối kỳ, hạng, tên cửa hàng, cửa hàng / kênh mua nhiều nhất; thẻ Khách × mặt hàng (kỳ ≤ 92 ngày); lọc
 * nhóm DM08 / thành viên – vãng lai / cá nhân – DN / mới – cũ / hạng lúc mua ở BH23 và BH22. Số theo
 * docs/nghiem-thu/ban-hang/NT-BH-071-bao-cao-khach-tong-hop-loc-nhom-loai.md §3–§4.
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

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = ['pos', 'phieu-ban', 'voucher', 'loyalty'].every((k) => existsSync(path.join(MOD(k), 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const D = vnDate();
const Y = vnDate(-1);
const LAN = '0909071071';
const MINH = '0909071072';
const SUA = 'SUA071';
const QKM = 'QKM071';
const TUI = 'TUI071Z';
const QDD = 'QDD071';
const PROGRAM = {
  version: 'lp-071',
  settings: { enablePosEarn: true, enablePosRedeem: true, enableTierMultiplier: false, minRedeemPoints: 0, pointLabel: 'điểm' },
  tiers: [{ key: 'member', name: 'Thành viên', minPoints: 0, multiplier: 1 }, { key: 'silver', name: 'Bạc', minPoints: 50, multiplier: 1 }],
  policies: [
    { id: 1, code: 'TICH10K', title: '1 điểm / 10.000đ', type: 1, priority: 1, status: 1, autoApply: true, startDate: 0, endDate: 0, applyToBlogIds: [], rules: { earn_rate: 1, earn_unit: 10000, point_expiry_days: 365 } },
    { id: 4, code: 'DOIQUA', title: 'Đổi quà', type: 5, priority: 4, status: 1, autoApply: true, startDate: 0, endDate: 0, applyToBlogIds: [], rules: { rules: { rewards: [{ reward_code: 'QDD', name: 'Bình nước', sku: QDD, quantity: 1, points_required: 50 }] } } },
  ],
};

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(71_000 + ++n).padStart(12, '0')}`;
type Line = Record<string, unknown>;
const sua = (qty: number, lineId = 'l1'): Line => ({ lineId, sku: SUA, unitName: 'Lon', unitQty: qty, clientUnitPrice: 300_000 });
const order = (lines: Line[], total: number, over: Record<string, unknown> = {}) => ({
  id: uuid(), branchCode: 'CN01', businessDate: D, shiftId: `ngay-${D}`, exportReasonCode: 'XBA', customer: { partnerId: LAN },
  lines, promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '', ...over,
});

describe.skipIf(!HAS)('NT-BH-071 — báo cáo khách hàng tổng hợp + lọc nhóm / loại khách', () => {
  let ctx: TestCtx;
  let staff: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-071-${++k}-${Date.now()}` }) },
  });
  const deliver = () => dispatchOnce({ tenantId, consumers: ['voucher.pos-order', 'voucher.pos-return', 'voucher.phieu-ban-doc', 'loyalty.order-earn', 'loyalty.return-reverse'], limit: 200 });
  const sell = async (o: ReturnType<typeof order>) => {
    const r = await req(ctx, 'POST', `${M}/orders`, o);
    expect(r.statusCode, r.body).toBe(201);
    await deliver();
    return r.json().data.order as { id: string; code: string; total: number; loyalty?: { tierName?: string }; zBill?: unknown };
  };
  const report = async (q: string) => {
    const r = await req(ctx, 'GET', `${M}/reports/customers?from=${Y}&to=${D}&byBranch=0${q}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: Record<string, unknown>[]; meta: Record<string, unknown> & { totals: Record<string, number> } };
  };
  const codes = (rows: Record<string, unknown>[]) => rows.map((x) => x.customerCode).sort();
  let o1 = '';

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(MOD('phieu-ban'), 'migrations'), { reads: READS });
    await runModuleMigrations('voucher', path.join(MOD('voucher'), 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.products', 'bizcity_read.payment_methods'] });
    await runModuleMigrations('loyalty', path.join(MOD('loyalty'), 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.branches'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-071', trx as never); });
    app = await buildApp();
    const email = 'staff071@ketoan.local';
    expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nhân viên', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    staff = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } })).json().data.token };
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 071 Hà Đông' })).status).toBe(201);
    await sql`UPDATE branches SET name = 'Cửa hàng 071 Lê Lợi' WHERE tenant_id = ${tenantId} AND code = 'CN01'`.execute(db);
    const put = await call(ctx, 'PUT', '/api/v1/products', { products: [
      { sku: SUA, name: 'Sữa 071', unit: 'Lon' }, { sku: QKM, name: 'Quà KM 071', unit: 'Hộp' }, { sku: QDD, name: 'Bình nước 071', unit: 'Bình' },
    ] });
    expect(put.status, JSON.stringify(put.body)).toBeLessThan(300);
    for (const s of [SUA, QKM, QDD]) expect((await call(ctx, 'PUT', `/api/v1/products/${s}`, { taxOutCode: 'R08' })).status).toBe(200);
    // Túi giấy nội bộ 0đ (không gửi thuế) → bill Z.
    await sql`INSERT INTO products (tenant_id, sku, name, unit, tax_out_code, variant_code) VALUES (${tenantId}, ${TUI}, 'Túi giấy 071', 'Cái', 'R08', 'internal')`.execute(db);
    for (const [g, name] of [['KLE', 'Khách lẻ'], ['KBUON', 'Khách buôn']]) expect((await call(ctx, 'PUT', `/api/v1/partner-groups/${g}`, { name, kind: 'customer', isActive: true })).status).toBeLessThan(300);
    const p1 = await call(ctx, 'POST', '/api/v1/partners', { code: LAN, name: 'Chị Lan', phone: LAN, groupCode: 'KLE' });
    expect(p1.status, JSON.stringify(p1.body)).toBeLessThan(300);
    const p2 = await call(ctx, 'POST', '/api/v1/partners', { code: MINH, name: 'Anh Minh', phone: MINH, groupCode: 'KBUON', taxCode: '0107100710' });
    expect(p2.status, JSON.stringify(p2.body)).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [[SUA, 500, 'Lon'], [QKM, 50, 'Hộp'], [TUI, 50, 'Cái'], [QDD, 50, 'Bình']], vnDate(-60), 'NHAP-TON-071-CN01');
    await nhapTon(ctx, 'CN02', [[SUA, 500, 'Lon']], vnDate(-60), 'NHAP-TON-071-CN02');
    await khaiGia(tenantId, [[SUA, 'Lon', 300_000], [QKM, 'Hộp', 150_000], [TUI, 'Cái', 5_000], [QDD, 'Bình', 90_000]]);
    for (const b of ['CN01', 'CN02']) expect((await req(ctx, 'POST', '/api/v1/m/loyalty/program', { branchCode: b, storeId: b === 'CN01' ? 1 : 2, program: PROGRAM })).statusCode).toBe(200);

    // Anh Minh mua TRƯỚC kỳ (phiếu BH10 ngày D − 40) → khách cũ.
    const doc = await req(ctx, 'POST', '/api/v1/m/phieu-ban/docs', {
      docType: 'sale', docDate: vnDate(-40), branchCode: 'CN01', partner: { code: MINH }, lines: [{ lineKey: 'L1', sku: SUA, qty: 1, unitPrice: 250_000 }], payments: [{ methodCode: 'TM', amount: 270_000 }],
    });
    expect(doc.statusCode, doc.body).toBe(200);
    expect((await req(ctx, 'POST', `/api/v1/m/phieu-ban/docs/${doc.json().data.id}/approve`, {})).statusCode).toBe(200);

    // Voucher của Chị Lan: 2 mã Tri ân 30.000 (một mã đã hết hạn hôm qua), 1 mã 50.000.
    const camp = async (code: string, face: number) => {
      const c = await req(ctx, 'POST', '/api/v1/m/voucher/campaigns', { validFrom: Y, code, name: code, kind: 'cash', issuer: 'tgs', faceValue: face });
      expect(c.statusCode, c.body).toBe(200);
      return c.json().data.id as string;
    };
    const gen = async (id: string) => ((await req(ctx, 'POST', `/api/v1/m/voucher/campaigns/${id}/generate`, { phones: [LAN] })).json().data.created[0].code as string);
    const tri = await camp('TRIAN071', 30_000);
    const ta1 = await gen(tri);
    const ta2 = await gen(tri);
    const v50 = await gen(await camp('TGS50K071', 50_000));
    await sql`UPDATE mod_voucher.codes SET expires_on = ${vnDate(30)}::date WHERE tenant_id = ${tenantId} AND code IN (${ta1}, ${v50})`.execute(db);
    await sql`UPDATE mod_voucher.codes SET issued_at = now() - interval '1 day', expires_on = ${Y}::date WHERE tenant_id = ${tenantId} AND code = ${ta2}`.execute(db);

    // Đơn 1 (CN01, Zalo): 2 lon + quà KM theo chương trình "Mua 2 tặng 1" + túi 0đ nội bộ (bill Z).
    const prog = await call(ctx, 'POST', '/api/v1/sale-programs', {
      programKind: 'KM-CTY', validFrom: vnDate(-14), validTo: vnDate(42), code: 'CT-071-QUA', name: 'Mua 2 tặng 1', mode: 'gift',
      sku: SUA, buyQty: 2, giftSku: QKM, giftQty: 1, quotas: [{ branchCode: 'CN01', quotaQty: 10 }],
    });
    expect(prog.status, JSON.stringify(prog.body)).toBe(200);
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: D, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: SUA, qty: 2, price: 300_000 }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    const policyRefs = ev.body.data.policyRefs.map(({ key, version, hash }: { key: string; version: number; hash: string }) => ({ key, version, hash }));
    o1 = (await sell(order([
      sua(2), { lineId: 'l2', sku: QKM, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 0, isGift: true, policyRef: { key: 'CT-071-QUA', version: policyRefs[0].version, line: 'gift' } },
      { lineId: 'l3', sku: TUI, unitName: 'Cái', unitQty: 1, clientUnitPrice: 0 },
    ], 600_000, { saleSource: 'ZALO', policyRefs }))).id;
    // Đơn 2 (CN01, Gần shop): đổi 50 điểm lấy bình nước + 1 lon.
    const o2 = await sell(order([sua(1), { lineId: 'g1', sku: QDD, unitName: 'Bình', unitQty: 1, clientUnitPrice: 0, isGift: true, giftKey: 'lp:lp_4_qdd' }], 300_000, { loyalty: { redeem: ['lp_4_qdd'] } }));
    expect(o2.loyalty?.tierName).toBe('Bạc');
    // Đơn 3 (CN02): 1 lon dùng voucher 50.000.
    expect((await sell(order([sua(1)], 250_000, { branchCode: 'CN02', vouchers: [v50] }))).total).toBe(250_000);
    // Anh Minh mua lại trong kỳ ở CN02; một đơn khách lẻ ở CN01.
    await sell(order([sua(1)], 300_000, { branchCode: 'CN02', customer: { partnerId: MINH } }));
    await sell(order([sua(1)], 300_000, { customer: { retail: true } }));
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§4 KH1–KH4: Chị Lan — quà 3 loại, Mới, voucher 4 cột, điểm cuối kỳ, hạng, nơi / kênh mua nhiều nhất', async () => {
    const r = await report('');
    const lan = r.data.find((x) => x.customerCode === LAN)!;
    const pts = (await req(ctx, 'GET', `/api/v1/m/loyalty/customers/${LAN}?branch=CN01`)).json().data;
    expect(lan).toMatchObject({
      branchCode: '', orders: 3, goods: 1_200_000, discount: 50_000, net: 1_150_000, avgOrder: 383_333,
      giftPromoQty: 1, giftPromoValue: 150_000, giftPointsQty: 1, giftPointsValue: 90_000, giftZeroQty: 1, giftZeroValue: 5_000, giftQty: 3, giftValue: 245_000,
      customerKind: 'member', groupCode: 'KLE', customerType: 'personal', newOld: 'Mới', firstPurchase: D, lastPurchase: D, daysSinceLast: 0,
      vouchersIssued: 3, vouchersIssuedValue: 110_000, voucherCount: 1, voucherAmount: 50_000, vouchersActive: 1, vouchersActiveValue: 30_000,
      vouchersExpired: 1, vouchersExpiredValue: 30_000, voucherNextExpiry: vnDate(30), tierEnd: 'Bạc', pointsEnd: pts.balance,
      shopNames: 'Cửa hàng 071 Lê Lợi (CN01), Cửa hàng 071 Hà Đông (CN02)', topShop: 'Cửa hàng 071 Lê Lợi (2 đơn)', topChannel: 'Gần shop (2 đơn)',
    });
    expect(r.data.find((x) => x.customerCode === MINH)).toMatchObject({ newOld: 'Cũ', customerType: 'business', groupCode: 'KBUON', firstPurchase: vnDate(-40), orders: 1 });
    expect(r.data.find((x) => x.customerCode === '')).toMatchObject({ customerKind: 'guest', customerName: 'Khách lẻ', newOld: '', orders: 1 });
    expect(r.meta.totals).toMatchObject({ newCustomers: 1, oldCustomers: 1, giftPromoValue: 150_000, giftPointsValue: 90_000, giftZeroValue: 5_000 });
    expect(r.meta).toMatchObject({ phieuBan: 'ok', voucher: 'ok', loyalty: 'ok', firstLast: 'ok', points: 'ok', vouchers: 'ok', tiers: ['Thành viên', 'Bạc'] });
    // Mặc định vẫn tách theo cửa hàng (NT-BH-034).
    const split = (await req(ctx, 'GET', `${M}/reports/customers?from=${Y}&to=${D}`)).json().data as Record<string, unknown>[];
    expect(split.filter((x) => x.customerCode === LAN).map((x) => [x.branchCode, x.orders]).sort()).toEqual([['CN01', 2], ['CN02', 1]]);
  });

  it('§4 NK: lọc nhóm / thành viên – vãng lai / cá nhân – DN / mới – cũ / hạng lúc mua / tìm khách / voucher sắp hết hạn', async () => {
    expect(codes((await report('&groups=KLE')).data)).toEqual([LAN]);
    expect(codes((await report('&member=guest')).data)).toEqual(['']);
    expect(codes((await report('&ctype=business')).data)).toEqual([MINH]);
    expect(codes((await report('&newOld=new')).data)).toEqual([LAN]);
    expect(codes((await report('&newOld=old')).data)).toEqual([MINH]);
    expect(codes((await report('&q=minh')).data)).toEqual([MINH]);
    // Hạng lúc mua: đơn 1 của Chị Lan lúc còn Thành viên; đơn 2, 3 đã Bạc.
    expect((await report(`&tiers=${encodeURIComponent('Bạc')}`)).data.find((x) => x.customerCode === LAN)).toMatchObject({ orders: 2, net: 550_000 });
    expect((await report(`&tiers=${encodeURIComponent('thanh vien')}`)).data.find((x) => x.customerCode === LAN)).toMatchObject({ orders: 1, net: 600_000 });
    expect(codes((await report('&voucherExpiringDays=30')).data)).toEqual([LAN]);
    expect(codes((await report('&voucherExpiringDays=10')).data)).toEqual([]);
    expect(codes((await report('&minDaysSince=1')).data)).toEqual([]);
  });

  it('§4 KH6: khách × mặt hàng — SL, số lần mua, đơn giá thấp / cao / bình quân; kỳ 93 ngày bị từ chối', async () => {
    const r = await req(ctx, 'GET', `${M}/reports/customer-items?from=${Y}&to=${D}&skus=${SUA}`);
    expect(r.statusCode, r.body).toBe(200);
    const rows = r.json().data as Record<string, unknown>[];
    expect(rows.find((x) => x.customerCode === LAN)).toMatchObject({ sku: SUA, qty: 4, times: 3, minPrice: 250_000, maxPrice: 300_000, avgPrice: 287_500, amount: 1_150_000, shops: 'CN01, CN02' });
    expect(rows.every((x) => x.sku === SUA)).toBe(true);
    // Lọc khách cũng áp ở thẻ này.
    expect(((await req(ctx, 'GET', `${M}/reports/customer-items?from=${Y}&to=${D}&member=guest`)).json().data as Record<string, unknown>[]).map((x) => x.customerCode)).toEqual(['']);
    const long = await req(ctx, 'GET', `${M}/reports/customer-items?from=${vnDate(-92)}&to=${D}`);
    expect(long.statusCode).toBe(400);
    expect(long.json().error.details).toMatchObject({ field: 'to', maxDays: 92 });
  });

  it('§3 bước 1: từng lần mua có tên cửa hàng, kênh, loại quà', async () => {
    const d = await req(ctx, 'GET', `${M}/reports/customer-detail?customer=${LAN}&from=${Y}&to=${D}`);
    expect(d.statusCode, d.body).toBe(200);
    const list = d.json().data as { refId: string; branchName: string; channelName: string; lines: { sku: string; giftKind?: string }[] }[];
    const first = list.find((x) => x.refId === o1)!;
    expect(first).toMatchObject({ branchName: 'Cửa hàng 071 Lê Lợi', channelName: 'Zalo' });
    expect(first.lines.filter((l) => l.giftKind).map((l) => [l.sku, l.giftKind]).sort()).toEqual([[QKM, 'promo'], [TUI, 'zero']]);
    expect(list.flatMap((x) => x.lines).find((l) => l.sku === QDD)).toMatchObject({ giftKind: 'points' });
  });

  it('§4 BH22: lọc Thành viên + Vãng lai cộng lại = không lọc; Vãng lai chỉ có đơn khách lẻ', async () => {
    type Sums = { orders: number; revenue: number; discount: number; returns: number; net: number };
    const kind = async (q: string) => {
      const r = await req(ctx, 'GET', `${M}/reports/channels?from=${Y}&to=${D}${q}`);
      expect(r.statusCode, r.body).toBe(200);
      return r.json().meta.byKind.all as Sums;
    };
    const all = await kind('');
    const mem = await kind('&member=member');
    const guest = await kind('&member=guest');
    expect(guest).toMatchObject({ orders: 1, revenue: 300_000 });
    for (const key of ['orders', 'revenue', 'discount', 'returns', 'net'] as const) expect(mem[key] + guest[key]).toBe(all[key]);
    expect(await kind('&groups=KBUON')).toMatchObject({ orders: 1, revenue: 300_000 });
  });

  it('§4: người không có pos:report → 403', async () => {
    expect((await req(staff, 'GET', `${M}/reports/customers?from=${D}&to=${D}`)).statusCode).toBe(403);
    expect((await req(staff, 'GET', `${M}/reports/customer-items?from=${D}&to=${D}`)).statusCode).toBe(403);
  });
});
