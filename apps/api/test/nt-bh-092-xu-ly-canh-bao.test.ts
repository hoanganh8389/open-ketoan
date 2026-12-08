// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-092 xử lý cảnh báo khuyến mại BH18 thẻ Kiểm soát (đóng góp)
/**
 * NT-BH-092 — xử lý cảnh báo khuyến mại qua máy chủ thật, theo bảng §3 của phiếu docs/nghiem-thu/ban-hang/NT-BH-092-xu-ly-canh-bao-km.md
 * (các dòng của open-ketoan; ba dòng "Website" thuộc plugin tgs_selling_policy, kiểm ở plugin).
 * SUA hộp 1.000.000đ, QUA ly quà 100.000đ (thuế 8 %). CN01, CN02.
 *   KM92-A: giảm SUA (mọi cửa hàng) — đơn bán QUA có áp KM92-A = mã ngoài phạm vi.
 *   KM92-L: tối đa 20 quà tổng → tặng 17 (85 %) → nâng 40 (43 %) → tặng thêm 15 (80 %).
 *   KM92-PB: chỉ CN01 — phiếu bán BH10 ở CN02 có áp = cửa hàng ngoài phạm vi.
 * Kế toán xem: chỉ pos:promo-control + catalog:read (vé website) — thấy trạng thái, không xử lý được.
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
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const SECRET = 'kiem-thu-nt-bh-092';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
type Ref = { key: string; version: number; hash: string };
type Alert = { id: number; status: string; note: string | null; handledBy: string | null; handledAt: string | null; closedReason: string | null; canHandle: boolean };

let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(92_000 + ++n).padStart(12, '0')}`;

describe.skipIf(!HAS)('NT-BH-092 — xử lý cảnh báo khuyến mại BH18 thẻ Kiểm soát (máy chủ)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let oldSecret = '';
  let keToan = '';
  let k = 0;
  const refs = new Map<string, Ref>();
  const req = (method: 'GET' | 'POST', url: string, token = ctx.token, payload?: unknown) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-092-${++k}-${Date.now()}` }) },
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
  const post = async (o: unknown) => {
    const r = await req('POST', '/orders', ctx.token, o);
    expect(r.statusCode, r.body).toBe(201);
    return r.json().data.order as { code: string };
  };
  const control = async (token = ctx.token) => {
    const r = await req('GET', `/reports/promo-control?from=${TODAY}&to=${TODAY}`, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: Record<string, any>; meta: Record<string, any> };
  };
  const update = (ids: number[], status: string, note?: string, token = ctx.token) =>
    req('POST', '/reports/promo-control/alerts', token, { ids, status, ...(note === undefined ? {} : { note }) });
  const history = async (id: number, token = ctx.token) => {
    const r = await req('GET', `/reports/promo-control/alerts/log?id=${id}`, token);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as { alert: Alert & { detail: Record<string, unknown> }; history: { from: string | null; to: string; note: string | null; actor: string; at: string }[] };
  };
  const limitAlert = (d: Record<string, any>) => (d.limits as { key: string; branch: string; level: string; alert: Alert | null }[]).find((x) => x.key === 'KM92-L' && x.branch === '');
  const saveLimits = async (key: string, limits: Record<string, unknown>) => {
    const r = await req('POST', '/promo/limits/save', ctx.token, { key, limits });
    expect(r.statusCode, r.body).toBe(200);
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-092', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA', name: 'Sữa bột', unit: 'Hộp' }, { sku: 'QUA', name: 'Ly quà', unit: 'Cái' }] })).status).toBeLessThan(300);
    for (const sku of ['SUA', 'QUA']) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const b of ['CN01', 'CN02']) await nhapTon(ctx, b, [['SUA', 100, 'Hộp'], ['QUA', 100, 'Cái']], '2026-10-01', `NHAP-092-${b}`);
    await khaiGia(tenantId, [['SUA', 'Hộp', 1_000_000], ['QUA', 'Cái', 100_000]]);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH092', name: 'Khách BH10' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    for (const [key, branchCodes] of [['KM92-A', []], ['KM92-L', []], ['KM92-PB', ['CN01']]] as const) {
      const p = await call(ctx, 'POST', '/api/v1/policies', {
        // [2026-12-08 Võ Hoàng] NGHIEM-THU — NT-BH-100 (D1): KM92-L có dòng quà → chương trình tặng quà thật (mua 1 SUA tặng tới 20 QUA), máy chủ tính lại quà theo Core (đóng góp)
        key, effectiveFrom: vnDate(-1), reason: `NT-BH-092 ${key}`, ...(branchCodes.length ? { scope: { branchCodes } } : {}),
        ...(key === 'KM92-L'
          ? { ruleContract: 'sale.promo.buy_x_get_y@2', params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(30), buy: { items: [{ sku: 'SUA', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QUA', qty: 20 }], choose: 1 }, repeat: false } }
          : { ruleContract: 'sale.promo.tiered@1', params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(30), skus: ['SUA'], basis: 'qty', tiers: [{ min: 1, pct: 1 }] } }),
      });
      expect(p.status, JSON.stringify(p.body)).toBe(201);
      const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: 'SUA', qty: 1, price: 1_000_000 }], policies: [{ key }] });
      expect(ev.status, JSON.stringify(ev.body)).toBe(200);
      const r = (ev.body.data.policyRefs as Ref[]).find((x) => x.key === key)!;
      refs.set(key, { key, version: r.version, hash: r.hash });
    }
    keToan = (await loginWithWpTicket(ticket({ email: 'ketoan-092@example.test', name: 'Kế toán xem', tenant: ctx.tenantCode, perms: ['pos:promo-control', 'catalog:read'] }))).token;
  }, 180_000);
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  let skuAlert = 0;

  it('§3.1 máy bán gửi đơn bán mã ngoài phạm vi CT → cảnh báo "Mới" ghi ngay lúc nhận đơn (trước khi mở thẻ)', async () => {
    const o = await post(order([sua('l1'), { lineId: 'l2', sku: 'QUA', unitName: 'Cái', unitQty: 1, clientUnitPrice: 100_000, promoDiscount: 1_000, ...ref('KM92-A', 'discount') }], 1_099_000));
    const rows = (await sql<{ kind: string; status: string; ref_code: string; alert_key: string }>`
      SELECT kind, status, ref_code, alert_key FROM mod_pos.promo_alerts WHERE tenant_id = ${tenantId} AND scope = 'order'`.execute(db)).rows;
    expect(rows).toEqual([expect.objectContaining({ kind: 'sku', status: 'new', ref_code: o.code })]);
    const c = await control();
    const f = (c.data.findings as { kind: string; sku: string; code: string; alert: Alert }[]).find((x) => x.kind === 'sku' && x.code === o.code)!;
    expect(f).toMatchObject({ sku: 'QUA', alert: { status: 'new', note: null, handledBy: null, canHandle: true } });
    expect(c.data.canHandleAlerts).toBe(true);
    expect(c.data.summary.alertsOpen).toBe(1);
    skuAlert = f.alert.id;
    // Mở thẻ lần nữa: không sinh trùng (nạp bù chỉ thêm cảnh báo còn thiếu).
    expect((await control()).meta.alertsAdded).toBe(0);
    const h = await history(skuAlert);
    expect(h.history.map((x) => [x.from, x.to, x.note])).toEqual([[null, 'new', 'Phát sinh']]);
  });

  it('§3.2 mở chi tiết (người xử lý được) → "Đã xem", lịch sử ghi người xem; xem lịch sử không đổi trạng thái', async () => {
    const r = await update([skuAlert], 'seen');
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ changed: 1, items: [{ id: skuAlert, status: 'seen' }] });
    const h = await history(skuAlert);
    expect(h.alert.status).toBe('seen');
    expect(h.history.map((x) => [x.from, x.to])).toEqual([[null, 'new'], ['new', 'seen']]);
    expect(h.history[1]!.actor).toBeTruthy();
    // Mở lại: đã xem rồi → không ghi thêm.
    expect((await update([skuAlert], 'seen')).json().data.changed).toBe(0);
    expect((await history(skuAlert)).history).toHaveLength(2);
  });

  it('§3.6 lọc "Chưa xử lý" = Mới + Đã xem: cảnh báo Đã xem vẫn đếm là chưa xử lý', async () => {
    const c = await control();
    expect(c.data.summary.alertsOpen).toBe(1);
  });

  it('§3.3 bấm Đã xử lý không ghi chú → không cho; ghi "shop nhầm, đã nhắc" → "Đã xử lý", người / giờ xử lý', async () => {
    const bad = await update([skuAlert], 'done');
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error).toMatchObject({ code: 'VALIDATION_ERROR', details: { field: 'note' } });
    expect((await update([skuAlert], 'ignored', '   ')).statusCode).toBe(400);
    const ok = await update([skuAlert], 'done', 'shop nhầm, đã nhắc');
    expect(ok.statusCode, ok.body).toBe(200);
    const h = await history(skuAlert);
    expect(h.alert).toMatchObject({ status: 'done', note: 'shop nhầm, đã nhắc', closedReason: 'user' });
    expect(h.alert.handledBy).toBeTruthy();
    expect(h.alert.handledAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(h.history.map((x) => [x.from, x.to, x.note])).toEqual([[null, 'new', 'Phát sinh'], ['new', 'seen', null], ['seen', 'done', 'shop nhầm, đã nhắc']]);
    // Đã đóng → không đổi nữa; cảnh báo theo đơn không tự mở lại khi mở thẻ.
    expect((await update([skuAlert], 'ignored', 'đổi ý')).statusCode).toBe(400);
    const c = await control();
    expect(c.data.summary.alertsOpen).toBe(0);
    expect((c.data.findings as { alert: Alert }[]).find((x) => x.alert?.id === skuAlert)!.alert.status).toBe('done');
    // Không chọn cảnh báo → các lần đổi trạng thái gần nhất.
    const recent = await req('GET', '/reports/promo-control/alerts/log');
    expect(recent.statusCode, recent.body).toBe(200);
    expect(recent.json().data.items[0]).toMatchObject({ alertId: skuAlert, from: 'seen', to: 'done', note: 'shop nhầm, đã nhắc' });
  });

  it('§3.4 người chỉ có pos:promo-control: thấy trạng thái, không có nút xử lý; gọi API đổi → 403', async () => {
    const c = await control(keToan);
    expect(c.data.canHandleAlerts).toBe(false);
    const f = (c.data.findings as { alert: Alert }[]).find((x) => x.alert?.id === skuAlert)!;
    expect(f.alert).toMatchObject({ status: 'done', note: 'shop nhầm, đã nhắc', canHandle: false });
    expect((await history(skuAlert, keToan)).history).toHaveLength(3);
    expect((await update([skuAlert], 'seen', undefined, keToan)).statusCode).toBe(403);
    expect((await update([skuAlert], 'done', 'x', keToan)).statusCode).toBe(403);
    // NT-BH-085: phản hồi của người không được xem giá vốn vẫn không có giá vốn.
    expect(JSON.stringify(c.data)).not.toMatch(/cost|giaVon|giá vốn/i);
    expect((await req('GET', '/reports/promo-control/alerts/log?id=999999')).statusCode).toBe(404);
    expect((await update([999_999], 'seen')).statusCode).toBe(404);
  });

  it('§3.5 hạn mức 85 % → nâng hạn mức còn 43 % → tự "Đã xử lý" ghi "Hết điều kiện"; bán tới ≥ 80 % lại → cảnh báo mới', async () => {
    await saveLimits('KM92-L', { gift: { total: 20 } });
    await post(order([sua('l1'), qua('g1', 'KM92-L', 17)], 1_000_000));
    let c = await control();
    const first = limitAlert(c.data)!;
    expect(first).toMatchObject({ level: 'near', used: 17, max: 20, alert: { status: 'new' } });
    const firstId = first.alert!.id;
    await saveLimits('KM92-L', { gift: { total: 40 } });
    c = await control();
    expect(limitAlert(c.data)).toBeUndefined();
    expect(c.meta.alertsAutoClosed).toBe(1);
    const h = await history(firstId);
    expect(h.alert).toMatchObject({ status: 'done', note: 'Hết điều kiện', closedReason: 'auto', handledBy: 'Phần mềm (tự đóng)' });
    expect(h.history.at(-1)).toMatchObject({ from: 'new', to: 'done', note: 'Hết điều kiện' });
    // Đợt đã kết thúc vẫn xem lại được (lọc Đã xử lý / Tất cả).
    expect(c.data.closedAlerts.limits).toEqual([expect.objectContaining({ key: 'KM92-L', used: 17, alert: expect.objectContaining({ id: firstId, status: 'done' }) })]);
    await post(order([sua('l1'), qua('g1', 'KM92-L', 15)], 1_000_000));
    c = await control();
    const again = limitAlert(c.data)!;
    expect(again).toMatchObject({ level: 'near', used: 32, max: 40, alert: { status: 'new' } });
    expect(again.alert!.id).not.toBe(firstId);
    // Người dùng đóng đợt đang chạy mà điều kiện còn → mở thẻ không sinh lại.
    expect((await update([again.alert!.id], 'ignored', 'đã biết, chờ hết CT')).statusCode).toBe(200);
    c = await control();
    expect(limitAlert(c.data)!.alert).toMatchObject({ id: again.alert!.id, status: 'ignored' });
  });

  it('§3.6 chọn nhiều dòng: Bỏ qua cả lô bắt ghi chú; một dòng đã đóng → cả lô không đổi', async () => {
    // Đơn mất mạng gửi bù (người gửi chưa có tên trong danh sách giảm tay → vẫn nhận, chờ duyệt BH13 — NT-BH-087).
    const off = { offlineCreatedAt: `${TODAY}T03:00:00.000Z` };
    await post(order([sua('l1', 1, { manualDiscount: { kind: 'amount', value: 10_000 }, manualReason: 'khách quen' })], 990_000, off));
    await post(order([sua('l1', 1, { manualDiscount: { kind: 'amount', value: 20_000 }, manualReason: 'khách quen' })], 980_000, off));
    const c = await control();
    const ids = (c.data.manual as { alert: Alert }[]).map((x) => x.alert.id);
    expect(ids).toHaveLength(2);
    expect((c.data.manual as { alert: Alert }[]).map((x) => x.alert.status)).toEqual(['new', 'new']);
    expect((await update([...ids, skuAlert], 'ignored', 'giảm theo chỉ đạo')).statusCode).toBe(400);
    expect((await update(ids, 'ignored')).statusCode).toBe(400);
    const ok = await update(ids, 'ignored', 'giảm theo chỉ đạo');
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().data.changed).toBe(2);
    const after = await control();
    expect((after.data.manual as { alert: Alert }[]).map((x) => x.alert.status)).toEqual(['ignored', 'ignored']);
  });

  it('E6 duyệt phiếu bán BH10 có áp CT ngoài cửa hàng → cảnh báo theo phiếu (Mới)', async () => {
    const pol = refs.get('KM92-PB')!;
    const r = await app.inject({
      method: 'POST', url: '/api/v1/m/phieu-ban/docs', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-092-pb-${++k}-${Date.now()}` },
      payload: {
        docType: 'sale', docDate: TODAY, branchCode: 'CN02', partner: { code: 'KH092' }, payments: [], policyRefs: [pol],
        lines: [{ lineKey: 'L1', sku: 'SUA', qty: 1, unitPrice: 1_000_000 },
          { lineKey: 'L2', sku: 'QUA', qty: 1, unitPrice: 0, isGift: true, policyRef: { key: 'KM92-PB', version: pol.version, line: 'gift' } }],
      } as never,
    });
    expect(r.statusCode, r.body).toBe(200);
    const id = r.json().data.id as string;
    const a = await app.inject({ method: 'POST', url: `/api/v1/m/phieu-ban/docs/${id}/approve`, payload: {} as never,
      headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-092-pa-${++k}-${Date.now()}` } });
    expect(a.statusCode, a.body).toBe(200);
    await dispatchOnce({ consumers: ['pos.promo-use-phieu-ban'], limit: 100 });
    const c = await control();
    expect(c.data.docFindings).toEqual([expect.objectContaining({ kind: 'branch', key: 'KM92-PB', branch: 'CN02', orderId: id, source: 'phieu-ban', alert: expect.objectContaining({ status: 'new' }) })]);
    // Sự kiện giao lại không sinh trùng.
    const n0 = (await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.promo_alerts WHERE tenant_id = ${tenantId} AND source = 'phieu-ban'`.execute(db)).rows[0]!.n;
    expect(Number(n0)).toBe(1);
  });
});
