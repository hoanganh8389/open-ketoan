// [2026-11-30 09:50 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-073 đơn giao (trả trước) trên máy bán (đóng góp)
/**
 * NT-BH-073 — đơn giao trên máy bán (chốt G1–G7 29/11/2026): đơn trả trước ghi bán ngay, dòng dịch vụ phí ship theo phí nhập; màn Đơn giao
 * đổi trạng thái Chờ lấy → Đang giao → Đã giao | Không thành; Không thành trả hàng không tính hạn trả; BH13 lọc trạng thái giao + cảnh báo
 * treo quá N ngày (BH17). Gọi HTTP như máy bán / màn kế toán vào module pos. Số theo docs/nghiem-thu/ban-hang/NT-BH-073-don-giao-may-ban.md §5.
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
// [2026-11-30 11:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (Hoàng chốt 30/11 câu 3): ca voucher — phí ship không tính vào ngưỡng / không bị trừ voucher (đóng góp)
const VOUCHER = fileURLToPath(new URL('../../../modules/voucher/', import.meta.url));
const HAS_VOUCHER = existsSync(path.join(VOUCHER, 'bizcity.module.json'));
// [2026-11-30 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (chốt 30/11 câu 3): ca sổ điểm = điểm in bill, voucher đổi điểm không trừ vào dòng phí ship (đóng góp)
const LOY = fileURLToPath(new URL('../../../modules/loyalty/', import.meta.url));
const HAS_LOY = existsSync(path.join(LOY, 'bizcity.module.json'));
const lpPolicy = (pid: number, code: string, type: number, rules: Record<string, unknown>) =>
  ({ id: pid, code, title: code, type, priority: pid, status: 1, autoApply: true, startDate: 0, endDate: 0, applyToBlogIds: [], rules });
const LP = {
  version: 'lp-test-073', settings: { enablePosEarn: true, enablePosRedeem: true, enableTierMultiplier: true, minRedeemPoints: 0, pointLabel: 'điểm' },
  tiers: [{ key: 'member', name: 'Thành viên', minPoints: 0, multiplier: 1 }],
  policies: [
    lpPolicy(1, 'TICH10K', 1, { earn_rate: 1, earn_unit: 10000, point_expiry_days: 365 }),
    lpPolicy(3, 'DOIVC', 6, { rules: { rewards: [{ reward_code: 'VC50K', name: 'Voucher 50.000đ', points_required: 100, voucher_prefix: 'TGS50-', discount_type: 'fixed', discount_value: 50000, expires_in_days: 30 }] } }),
  ],
};
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const FEE_SKU = 'bizcity.pos.delivery_fee_sku';
const STALE = 'bizcity.pos.delivery_stale_days';

let n = 0;
const uuid = (p = '0') => `0193a1b2-0000-7000-8000-${p}${String(73_000 + ++n).padStart(11, '0')}`;
const giao = { receiver: 'Chị Lan', phone: '0901234567', address: '12 Lý Thường Kiệt, Hà Nội', note: 'Gọi trước 30 phút', fee: 30_000 };
// Đơn mẫu: SUA400 2 × 324.000 + phí ship 30.000 = 678.000, tiền mặt 700.000, CN01.
const order = (id: string, over: Record<string, unknown> = {}, fee = 30_000) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [
    { lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 324_000 },
    ...(fee ? [{ lineId: 'ship', sku: 'PHISHIP', unitName: 'Lần', unitQty: 1, clientUnitPrice: fee }] : []),
  ],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 700_000 }, clientTotal: 648_000 + fee, coreVersion: '0.1.0', promotionsVersion: '',
  delivery: { ...giao, fee }, ...over,
});

describe.skipIf(!HAS)('NT-BH-073 — đơn giao (trả trước) trên máy bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, key?: string) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': key ?? `nt-bh-073-${++k}-${Date.now()}` }) },
  });
  const post = (url: string, payload: unknown, key?: string) => req('POST', `${M}${url}`, payload, key);
  const get = (url: string) => req('GET', `${M}${url}`);
  const setting = async (key: string, value: unknown) => {
    const r = await req('PUT', `/api/v1/settings/values/${key}`, { key, value });
    expect(r.statusCode, r.body).toBeLessThan(300);
  };
  const sell = async (id: string, over: Record<string, unknown> = {}, fee = 30_000) => {
    const r = await post('/orders', order(id, over, fee));
    expect(r.statusCode, r.body).toBe(201);
    return r.json().data.order as { code: string; total: number; status: string; delivery?: unknown };
  };
  const move = (orderId: string, body: Record<string, unknown>, key?: string) => post(`/deliveries/${orderId}`, body, key);
  /** Lùi ngày bán và lúc vào trạng thái của đơn giao (bảng của module pos) — không chạm sổ. */
  const age = async (id: string, days: number) => {
    await sql`UPDATE mod_pos.orders SET business_date = ${vnDate(-days)}::date WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db);
    await sql`UPDATE mod_pos.deliveries SET business_date = ${vnDate(-days)}::date, status_at = now() - make_interval(days => ${days}) WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db);
  };
  const ret = (orderId: string, lines: unknown[]) =>
    post('/returns', { id: uuid('r'), orderId, branchCode: 'CN01', lines, refundMethod: 'TM', reason: 'Giao không thành' });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    if (HAS_LOY) await runModuleMigrations('loyalty', path.join(LOY, 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.branches'] });
    if (HAS_VOUCHER) await runModuleMigrations('voucher', path.join(VOUCHER, 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.products', 'bizcity_read.payment_methods'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-073', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [
      { sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp' }, { sku: 'PHISHIP', name: 'Phí ship thu khách', unit: 'Lần' },
    ] })).status).toBeLessThan(300);
    for (const sku of ['SUA400', 'PHISHIP']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    // PHISHIP là mặt hàng dịch vụ (phân loại đang mở) — như NT-BH-035.
    await sql`UPDATE item_classification c SET kind = 'service' FROM products p
      WHERE p.tenant_id = ${tenantId} AND p.sku = 'PHISHIP' AND c.tenant_id = p.tenant_id AND c.item_id = p.item_id AND c.valid_to IS NULL`.execute(db);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 1000, 'Hộp']]);
    // PHISHIP không có giá ở bảng giá: dòng phí ship của đơn giao lấy giá theo phí nhập.
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§5: phí ship > 0 mà BH17 chưa khai mã dịch vụ → PHIEU_BAN_NO_SHIP_FEE_ITEM; phí 0 thì bán được, không dòng phí ship', async () => {
    const r = await post('/orders', order(uuid()));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.details).toMatchObject({ reason: 'PHIEU_BAN_NO_SHIP_FEE_ITEM', fee: 30_000 });
    const boot = (await get('/bootstrap?branch=CN01')).json().data;
    expect(boot.delivery).toEqual({ feeSku: null, feeName: 'Phí ship', feeUnit: '', staleDays: 5 });
    const id = uuid();
    const o = await sell(id, {}, 0);
    expect(o.total).toBe(648_000);
  });

  it('§5 dòng 1: đơn giao trả trước ghi bán ngay — 678.000, dòng PHISHIP 30.000 (27.778 + 2.222), không thẻ kho PHISHIP, dòng giao Chờ lấy hàng', async () => {
    await setting(FEE_SKU, 'PHISHIP');
    const boot = (await get('/bootstrap?branch=CN01')).json().data;
    expect(boot.delivery).toEqual({ feeSku: 'PHISHIP', feeName: 'Phí ship thu khách', feeUnit: 'Lần', staleDays: 5 });
    const id = uuid();
    const key = `nt-bh-073-ban-${id}`;
    const r = await post('/orders', order(id), key);
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;
    expect(o).toMatchObject({ total: 678_000, status: 'completed', delivery: { receiver: 'Chị Lan', fee: 30_000 } });
    const ev = (await sql<{ status: string; p: { lines: { sku: string; qty: number; amountBeforeTax: number; taxAmount: number }[] } }>`
      SELECT status, payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${`pos:CN01:sale:${id}`}`.execute(db)).rows[0]!;
    expect(ev.status).toBe('posted');
    expect(ev.p.lines.find((l) => l.sku === 'PHISHIP')).toMatchObject({ qty: 1, amountBeforeTax: 27_778, taxAmount: 2_222 });
    const mv = (await sql<{ n: string }>`SELECT count(*) AS n FROM inventory_movements WHERE tenant_id = ${tenantId} AND sku = 'PHISHIP'`.execute(db)).rows[0]!.n;
    expect(Number(mv)).toBe(0);
    const d = (await sql<{ status: string; receiver: string; phone: string; address: string; fee: string; order_code: string }>`
      SELECT status, receiver, phone, address, fee, order_code FROM mod_pos.deliveries WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows;
    expect(d).toEqual([{ status: 'waiting', receiver: 'Chị Lan', phone: '0901234567', address: '12 Lý Thường Kiệt, Hà Nội', fee: '30000.00', order_code: o.code }]);
    // Gửi lại cùng id, cùng khoá → đơn cũ, không thêm dòng giao.
    const again = await post('/orders', order(id), key);
    expect(again.json().data.order.code).toBe(o.code);
    expect(Number((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.deliveries WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]!.n)).toBe(1);
  });

  it('§5: dòng phí ship lệch phí khai → POS_PRICE_CHANGED; PHISHIP ngoài đơn giao vẫn theo bảng giá (POS_NO_PRICE); ghi nợ bị chặn', async () => {
    const bad = order(uuid());
    (bad.lines[1] as { clientUnitPrice: number }).clientUnitPrice = 25_000;
    bad.clientTotal = 673_000;
    const r1 = await post('/orders', bad);
    expect(r1.statusCode, r1.body).toBe(409);
    expect(r1.json().error.details).toMatchObject({ reason: 'POS_PRICE_CHANGED', fee: 30_000, shipLines: 25_000 });
    const { delivery: _d, ...plain } = order(uuid());
    const r2 = await post('/orders', plain);
    expect(r2.json().error.details).toMatchObject({ reason: 'POS_NO_PRICE' });
    const r3 = await post('/orders', order(uuid(), { payment: { mode: 'credit' }, customer: { phone: '0912000073', name: 'Khách nợ' } }));
    expect(r3.json().error.details).toMatchObject({ reason: 'POS_NOT_SUPPORTED_YET' });
  });

  it('§5: đổi trạng thái — sai bước, thiếu hãng, đơn QR chưa nhận tiền bị chặn; Chờ lấy → Đang giao → Đã giao, gửi lại không ghi thêm', async () => {
    const id = uuid();
    await sell(id);
    const skip = await move(id, { status: 'delivered' });
    expect(skip.statusCode, skip.body).toBe(409);
    expect(skip.json().error.details).toMatchObject({ reason: 'PHIEU_BAN_SHIPMENT_STATE', status: 'waiting' });
    expect((await move(id, { status: 'shipping' })).statusCode).toBe(400);
    const key = `nt-bh-073-ship-${id}`;
    const s1 = await move(id, { status: 'shipping', carrier: 'GHN', trackingNo: 'GHN123' }, key);
    expect(s1.statusCode, s1.body).toBe(200);
    expect(s1.json().data).toMatchObject({ status: 'shipping', statusName: 'Đang giao', carrier: 'GHN', trackingNo: 'GHN123' });
    expect((await move(id, { status: 'shipping', carrier: 'GHN', trackingNo: 'GHN123' }, key)).json().data.status).toBe('shipping');
    const s2 = await move(id, { status: 'delivered' });
    expect(s2.json().data).toMatchObject({ status: 'delivered', log: [{ to: 'waiting' }, { from: 'waiting', to: 'shipping', carrier: 'GHN' }, { from: 'shipping', to: 'delivered' }] });
    expect((await move(id, { status: 'failed', note: 'x' })).json().error.details).toMatchObject({ reason: 'PHIEU_BAN_SHIPMENT_STATE', status: 'delivered' });

    const qr = uuid();
    const q = await sell(qr, { payment: { mode: 'qr' } });
    expect(q.status).toBe('awaiting_payment');
    const blocked = await move(qr, { status: 'shipping', carrier: 'GHN' });
    expect(blocked.statusCode, blocked.body).toBe(409);
    expect(blocked.json().error).toMatchObject({ details: { reason: 'PHIEU_BAN_SHIPMENT_STATE', status: 'awaiting_payment' } });
    expect(blocked.json().error.message).toMatch(/chưa thu đủ tiền/);
  });

  it('§5: Không thành phải có lý do; đơn Không thành lùi 5 ngày trả không tính hạn — phiếu trả 678.000; đơn Đã giao lùi 5 ngày vẫn quá hạn', async () => {
    const id = uuid();
    await sell(id);
    expect((await move(id, { status: 'failed' })).statusCode).toBe(400);
    const f = await move(id, { status: 'failed', note: 'Khách không nhận' });
    expect(f.json().data).toMatchObject({ status: 'failed', failReason: 'Khách không nhận' });
    await age(id, 5);
    const able = (await get(`/orders/${id}/returnable?branch=CN01`)).json().data;
    expect(able).toMatchObject({ late: false, delivery: { status: 'failed', noDeadline: true }, blockers: [] });
    const r = await ret(id, [{ lineId: 'l1', qty: 2 }, { lineId: 'ship', qty: 1 }]);
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data).toMatchObject({ refundTotal: 678_000 });
    expect(r.json().data).not.toHaveProperty('approval');

    const ok = uuid();
    await sell(ok);
    await move(ok, { status: 'shipping', carrier: 'SHOP' });
    await move(ok, { status: 'delivered' });
    await age(ok, 5);
    expect((await get(`/orders/${ok}/returnable?branch=CN01`)).json().data).toMatchObject({ late: true, delivery: { status: 'delivered', noDeadline: false } });
    expect((await ret(ok, [{ lineId: 'l1', qty: 1 }])).json().error.details).toMatchObject({ reason: 'POS_RETURN_EXPIRED' });
  });

  it('§5: màn Đơn giao của shop (mặc định chưa xong) + BH13 lọc trạng thái giao / treo quá N ngày', async () => {
    const old = uuid();
    const o = await sell(old);
    await age(old, 6);
    const list = await get('/deliveries?branch=CN01');
    expect(list.statusCode, list.body).toBe(200);
    const items = list.json().data as { orderId: string; status: string; days: number; stale: boolean; total: number }[];
    expect(items.every((x) => x.status === 'waiting' || x.status === 'shipping')).toBe(true);
    expect(items.find((x) => x.orderId === old)).toMatchObject({ days: 6, stale: true, total: 678_000 });
    expect(list.json().meta).toMatchObject({ staleDays: 5, sums: { stale: 1 } });
    const failed = (await get('/deliveries?branch=CN01&status=failed')).json().data as { status: string }[];
    expect(failed.length).toBe(1);

    const stale = await get('/admin/orders?delivery=stale');
    expect(stale.statusCode, stale.body).toBe(200);
    expect((stale.json().data as { code: string }[]).map((x) => x.code)).toEqual([o.code]);
    expect(stale.json().meta.deliveryStale).toEqual({ days: 5, count: 1 });
    const any = (await get(`/admin/orders?from=${TODAY}&to=${TODAY}&delivery=any`)).json().data as { delivery: { status: string } | null }[];
    expect(any.length).toBeGreaterThan(0);
    expect(any.every((x) => x.delivery !== null)).toBe(true);
    // Đơn tại quầy (không giao) vẫn hiện ở BH13 với delivery = null.
    const { delivery: _d, ...counter } = order(uuid(), {}, 0);
    expect((await post('/orders', counter)).statusCode).toBe(201);
    const all = (await get(`/admin/orders?from=${TODAY}&to=${TODAY}`)).json().data as { total: number; delivery: unknown }[];
    expect(all.some((x) => x.delivery === null)).toBe(true);
    // N = 7 ở BH17 → đơn 6 ngày hết treo.
    await setting(STALE, 7);
    expect((await get('/admin/orders?delivery=stale')).json().meta.deliveryStale).toEqual({ days: 7, count: 0 });
  });
  it.skipIf(!HAS_VOUCHER)('chốt 30/11 câu 3: voucher TGS — phí ship không làm đủ đơn tối thiểu, không bị trừ voucher', async () => {
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH-073', name: 'Chị Lan 073', phone: '0907300073' })).status).toBeLessThan(300);
    const camp = await req('POST', '/api/v1/m/voucher/campaigns', { code: 'TGS20K073', name: 'TGS 20K (đơn từ 330K)', kind: 'cash', issuer: 'tgs', faceValue: 20_000, minOrder: 330_000, validFrom: TODAY });
    expect(camp.statusCode, camp.body).toBe(200);
    const g = await req('POST', `/api/v1/m/voucher/campaigns/${camp.json().data.id}/generate`, { phones: ['0907300073'], perPhone: 2 });
    expect(g.statusCode, g.body).toBe(200);
    const [c1, c2] = (g.json().data.created as { code: string }[]).map((x) => x.code);
    const kh = { customer: { phone: '0907300073', name: 'Chị Lan 073' } };
    // Hàng 1 × 324.000 + ship 30.000 = 354.000 ≥ 330.000 nhưng hàng < 330.000 → không đủ đơn tối thiểu.
    const one = order(uuid(), { ...kh, vouchers: [c1] });
    (one.lines[0] as { unitQty: number }).unitQty = 1;
    const low = await post('/orders', { ...one, clientTotal: 334_000, payment: { mode: 'cash', cashGiven: 334_000 } });
    expect(low.json().error?.details?.reason, low.body).toBe('VOUCHER_MIN_ORDER');
    // Hàng 2 × 324.000 = 648.000 + ship 30.000: trừ 20.000 chỉ vào dòng hàng, dòng phí ship giữ 30.000 (27.778 + 2.222).
    const id = uuid();
    const r = await post('/orders', order(id, { ...kh, vouchers: [c2], clientTotal: 658_000, payment: { mode: 'cash', cashGiven: 700_000 } }));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { total: number; voucherUses: { amount: number }[]; lines: { lineId: string; voucherDiscount?: number }[] };
    expect(o.total).toBe(658_000);
    expect(o.voucherUses).toEqual([expect.objectContaining({ code: c2, amount: 20_000 })]);
    expect(o.lines.find((l) => l.lineId === 'ship')?.voucherDiscount ?? 0).toBe(0);
    expect(o.lines.find((l) => l.lineId === 'l1')?.voucherDiscount).toBe(20_000);
    const ev = (await sql<{ p: { lines: { sku: string; amountBeforeTax: number; taxAmount: number }[] } }>`
      SELECT payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${`pos:CN01:sale:${id}`}`.execute(db)).rows[0]!;
    expect(ev.p.lines.find((l) => l.sku === 'PHISHIP')).toMatchObject({ amountBeforeTax: 27_778, taxAmount: 2_222 });
  });
  it.skipIf(!HAS_LOY)('chốt 30/11 câu 3: sổ điểm = điểm in bill (bỏ phí ship); voucher đổi điểm không trừ vào dòng phí ship', async () => {
    expect((await req('POST', '/api/v1/m/loyalty/program', { branchCode: 'CN01', storeId: 2, program: LP })).statusCode).toBe(200);
    const kh = { customer: { phone: '0907300074', name: 'Anh Minh 073' } };
    const earn = () => dispatchOnce({ tenantId, consumers: ['loyalty.order-earn'] });
    const earned = async (oid: string) => Number((await sql<{ p: string }>`SELECT coalesce(sum(points), 0) AS p FROM mod_loyalty.entries WHERE tenant_id = ${tenantId} AND ref_id = ${oid} AND kind = 'earn'`.execute(db)).rows[0]!.p);
    // Tích sẵn: 4 × 324.000 = 1.296.000 → 129 điểm (đơn không giao).
    const seed = uuid();
    const { delivery: _d0, ...plain } = order(seed, { ...kh, lines: [{ lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 4, clientUnitPrice: 324_000 }], clientTotal: 1_296_000, payment: { mode: 'cash', cashGiven: 1_296_000 } }, 0);
    expect((await post('/orders', plain)).statusCode).toBe(201);
    await earn();
    expect(await earned(seed)).toBe(129);
    // Đơn giao 2 × 324.000 + ship 30.000 = 678.000: bill 64 điểm (648.000), sổ điểm 64 — không phải 67.
    const g = uuid();
    const r = await post('/orders', order(g, kh));
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.order.loyalty).toMatchObject({ earned: 64 });
    await earn();
    expect(await earned(g)).toBe(64);
    // Đổi 100 điểm lấy voucher 50.000 (đơn thường) rồi dùng ở đơn giao: 648.000 − 50.000 + ship 30.000 = 628.000; voucher chia hết vào dòng hàng.
    const rd = uuid();
    const { delivery: _d1, ...redeemOrder } = order(rd, { ...kh, lines: [{ lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 324_000 }], clientTotal: 324_000, payment: { mode: 'cash', cashGiven: 324_000 }, loyalty: { redeem: ['lp_3_vc50k'] } }, 0);
    const rr = await post('/orders', redeemOrder);
    expect(rr.statusCode, rr.body).toBe(201);
    await earn();
    const code = rr.json().data.order.loyalty.vouchers[0].code as string;
    const v = uuid();
    const rv = await post('/orders', order(v, { ...kh, promotionSelections: [{ kind: 'coupon', code }], clientTotal: 628_000, payment: { mode: 'cash', cashGiven: 628_000 } }));
    expect(rv.statusCode, rv.body).toBe(201);
    const lines = rv.json().data.order.lines as { lineId: string; voucherDiscount?: number; pointVoucherNet?: number; amount: number; taxAmount: number }[];
    expect(rv.json().data.order.total).toBe(628_000);
    const ship = lines.find((l) => l.lineId === 'ship')!;
    expect([ship.voucherDiscount ?? 0, ship.pointVoucherNet ?? 0, ship.amount + ship.taxAmount]).toEqual([0, 0, 30_000]);
    expect(lines.find((l) => l.lineId === 'l1')?.voucherDiscount).toBe(50_000);
  });
});
