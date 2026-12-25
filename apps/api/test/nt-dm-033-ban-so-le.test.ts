/**
 * NT-DM-033 — bán số lẻ theo đơn vị tính: cờ "Cho bán số lẻ" ở DM15 (unit_names.allow_decimal, 0269) + công tắc BH17 ⑦
 * "Bán số lượng lẻ" (bizcity.pos.feature_decimal_qty, mặc định tắt). Bật: ĐVT có tích nhận tối đa 3 chữ số lẻ, ĐVT khác số nguyên.
 */
// [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: test tích hợp bán số lẻ (đóng góp)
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
import { decimalsOf, qtyDecimalIssues, returnQtyDecimalIssues, roundQty } from '../../../modules/pos/api/domain/qty-decimals.js';
import { refundFor, returnableLines } from '../../../modules/pos/api/domain/returns.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.unit_names'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const KEY = 'bizcity.pos.feature_decimal_qty';
const KG = 25_000;
const HOP = 30_000;
type Line = { sku: string; unitName: string; unitQty: number; unitRatio: number; price: number };
const order = (id: string, lines: readonly Line[]) => {
  const total = lines.reduce((t, l) => t + Math.round(l.price * l.unitQty), 0);
  return {
    id, branchCode: 'CN01', businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
    lines: lines.map((l, i) => ({ lineId: `l${i + 1}`, sku: l.sku, unitName: l.unitName, unitQty: l.unitQty, unitRatio: l.unitRatio, clientUnitPrice: l.price })),
    promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '',
  };
};
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000330${String(n).padStart(4, '0')}`;
const rau = (qty: number): Line => ({ sku: 'RAU033', unitName: 'Kg', unitQty: qty, unitRatio: 1000, price: KG });
const sua = (qty: number): Line => ({ sku: 'SUA033', unitName: 'Hộp', unitQty: qty, unitRatio: 1, price: HOP });

describe('NT-DM-033 — hàm kiểm số lẻ (thuần)', () => {
  it('đếm chữ số lẻ bỏ sai số dấu phẩy động; ĐVT không tích chỉ số nguyên; tích thì tối đa 3', () => {
    expect([decimalsOf(1), decimalsOf(0.3), decimalsOf(0.1 + 0.2), decimalsOf(0.155), decimalsOf(0.1555), decimalsOf(1e-7)]).toEqual([0, 1, 1, 3, 4, 7]);
    const kg = new Set(['kg']);
    const l = (unitName: string, unitQty: number) => ({ lineId: 'x', sku: 'S', unitName, unitQty });
    expect(qtyDecimalIssues([l('Kg', 0.3), l('KG', 0.155), l('Hộp', 2)], kg)).toEqual([]);
    expect(qtyDecimalIssues([l('Hộp', 0.3), l('Kg', 0.1555)], kg).map((i) => [i.unitName, i.allowDecimal])).toEqual([['Hộp', false], ['Kg', true]]);
  });

  // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033: phiếu trả cùng luật số lẻ; số lẻ cộng dồn không lệch dấu phẩy động (đóng góp)
  it('phiếu trả: theo ĐVT dòng bán; trả đúng phần còn lại luôn nhận; gộp dòng trùng; 0,3 − 0,1 còn trả 0,2', () => {
    const kg = new Set(['kg']);
    const sold = [{ lineId: 'a', sku: 'RAU', unitName: 'Kg', soldQty: 0.3 }, { lineId: 'b', sku: 'SUA', unitName: 'Hộp', soldQty: 0.5 }, { lineId: 'c', sku: 'SUA', unitName: 'Hộp', soldQty: 3 }];
    const none = new Map<string, { qty: number }>();
    expect(returnQtyDecimalIssues([{ lineId: 'a', qty: 0.1 }, { lineId: 'a', qty: 0.05 }, { lineId: 'c', qty: 1 }], sold, none, kg)).toEqual([]);
    expect(returnQtyDecimalIssues([{ lineId: 'a', qty: 0.1555 }, { lineId: 'c', qty: 1.5 }], sold, none, kg).map((i) => [i.lineId, i.allowDecimal])).toEqual([['a', true], ['c', false]]);
    // Hộp bán 0,5 (đơn mất mạng / trước khi bỏ tích): trả đúng 0,5 còn lại nhận, trả 0,3 thì không
    expect(returnQtyDecimalIssues([{ lineId: 'b', qty: 0.5 }], sold, none, kg)).toEqual([]);
    expect(returnQtyDecimalIssues([{ lineId: 'b', qty: 0.3 }], sold, none, kg).map((i) => i.lineId)).toEqual(['b']);
    expect(returnQtyDecimalIssues([{ lineId: 'a', qty: 0.2 }], sold, new Map([['a', { qty: 0.1 }]]), new Set())).toEqual([]);
    expect(roundQty(0.3 - 0.1)).toBe(0.2);
    const line = { lineId: 'a', sku: 'RAU', name: 'Rau', unitName: 'Kg', unitRatio: 1000, soldQty: 0.8, net: 18_519, tax: 1_481, taxRate: 8, taxCode: 'R08', itemId: null, isGift: false };
    const [r] = returnableLines([line], new Map([['a', { qty: 0.7, refund: 17_500, net: 16_204 }]]));
    expect(r!.returnableQty).toBe(0.1);
    expect(refundFor(r!, 0.1)).toBe(2_500); // trả hết phần còn lại → đúng số còn lại, không chia tỉ lệ (0,7 + 0,1 = 0,7999…)
  });
});

describe.skipIf(!HAS)('NT-DM-033 — bán số lẻ theo đơn vị tính', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const headers = () => ({ authorization: `Bearer ${ctx.token}` });
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...headers(), 'idempotency-key': `nt-dm-033-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: headers() });
  const units = async () => ok<{ id: string; name: string; allowDecimal: boolean }[]>(await call(ctx, 'GET', '/api/v1/unit-names'));
  const ok = <T>(r: { status: number; body: unknown }): T => { expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); return (r.body as { data: T }).data; };
  const setSwitch = async (value: boolean) => ok(await call(ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value, reason: 'NT-DM-033' }));

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-dm-033', trx as never); });
    app = await buildApp();
    ok(await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'RAU033', name: 'Cải ngọt', unit: 'Gam' }, { sku: 'SUA033', name: 'Sữa hộp', unit: 'Hộp' }] }));
    for (const sku of ['RAU033', 'SUA033']) ok(await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' }));
    await nhapTon(ctx, 'CN01', [['RAU033', 10_000, 'Gam'], ['SUA033', 100, 'Hộp']]);
    await khaiGia(tenantId, [['RAU033', 'Gam', 25], ['RAU033', 'Kg', KG, 1000], ['SUA033', 'Hộp', HOP]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('T2: ĐVT khởi tạo — Kg, Gam, Lít, Mét có tích; Ml, Hộp, Thùng, Lon, Cái không', async () => {
    const m = new Map((await units()).map((u) => [u.name, u.allowDecimal]));
    expect(['Kg', 'Gam', 'Lít', 'Mét'].map((n) => m.get(n))).toEqual([true, true, true, true]);
    expect(['Ml', 'Hộp', 'Thùng', 'Lon', 'Cái'].map((n) => m.get(n))).toEqual([false, false, false, false, false]);
    // ĐVT tự thêm khi khai mặt hàng theo cùng mặc định (unit_names_decimal_default)
    expect(Number((await sql<{ n: string }>`SELECT count(*) AS n FROM unit_names WHERE tenant_id = ${tenantId} AND allow_decimal`.execute(db)).rows[0]!.n)).toBe(4);
  });

  it('T1: DM15 tích / bỏ tích Cho bán số lẻ (ĐVT đang có mặt hàng dùng vẫn sửa được cờ), có nhật ký; thêm mới theo tên', async () => {
    const hop = (await units()).find((u) => u.name === 'Hộp')!;
    expect(ok<{ allowDecimal: boolean }>(await call(ctx, 'PATCH', `/api/v1/unit-names/${hop.id}`, { allowDecimal: true })).allowDecimal).toBe(true);
    expect(ok<{ allowDecimal: boolean }>(await call(ctx, 'PATCH', `/api/v1/unit-names/${hop.id}`, { allowDecimal: false })).allowDecimal).toBe(false);
    const log = await sql<{ n: string }>`SELECT count(*) AS n FROM audit_logs WHERE tenant_id = ${tenantId} AND action = 'core.unit-name.update' AND object_id = ${hop.id} AND after_data->'input' ? 'allowDecimal'`.execute(db);
    expect(Number(log.rows[0]!.n)).toBe(2);
    expect(ok<{ allowDecimal: boolean }>(await call(ctx, 'POST', '/api/v1/unit-names', { name: 'Kilogam' })).allowDecimal).toBe(true);
    expect(ok<{ allowDecimal: boolean }>(await call(ctx, 'POST', '/api/v1/unit-names', { name: 'Bó' })).allowDecimal).toBe(false);
  });

  it('T3: catalog-snapshot — units[].allowDecimal theo DM15; đổi cờ → version đổi', async () => {
    const snap = async () => (await get('/catalog/snapshot?branchCode=CN01')).json().data as { version: string; items: { sku: string; units: { unit: string; allowDecimal: boolean }[] }[] };
    const a = await snap();
    expect(a.items.find((i) => i.sku === 'RAU033')!.units.map((u) => [u.unit, u.allowDecimal])).toEqual([['Gam', true], ['Kg', true]]);
    expect(a.items.find((i) => i.sku === 'SUA033')!.units.map((u) => [u.unit, u.allowDecimal])).toEqual([['Hộp', false]]);
    await new Promise((r) => setTimeout(r, 5));
    const gam = (await units()).find((u) => u.name === 'Gam')!;
    ok(await call(ctx, 'PATCH', `/api/v1/unit-names/${gam.id}`, { allowDecimal: false }));
    const b = await snap();
    expect(b.version).not.toBe(a.version);
    expect(b.items.find((i) => i.sku === 'RAU033')!.units.find((u) => u.unit === 'Gam')!.allowDecimal).toBe(false);
  });

  it('T4 + T7: công tắc mặc định tắt — bootstrap decimalQty false; đơn số lẻ chạy như hôm nay (không thêm lỗi mới)', async () => {
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ decimalQty: false });
    const r = await post('/orders', order(ID(1), [sua(0.5)]));
    expect(r.statusCode, r.body).toBe(201);
  });

  it('T5: bật — 0,3 Kg cải = 7.500; 0,155 Kg = 3.875; tồn trừ 455 Gam', async () => {
    await setSwitch(true);
    expect((await get('/bootstrap?branchCode=CN01')).json().data.features).toMatchObject({ decimalQty: true });
    const r = await post('/orders', order(ID(2), [rau(0.3), rau(0.155), sua(2)]));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;
    expect(o.total).toBe(7_500 + 3_875 + 2 * HOP);
    const lines = (await sql<{ unit_qty: string }>`SELECT unit_qty FROM mod_pos.order_lines WHERE tenant_id = ${tenantId} AND order_id = ${ID(2)} ORDER BY line_key`.execute(db)).rows;
    expect(lines.map((l) => Number(l.unit_qty))).toEqual([0.3, 0.155, 2]);
    const stock = await sql<{ q: string }>`SELECT sum(qty) AS q FROM bizcity_read.stock_on_hand WHERE tenant_id = ${tenantId} AND sku = 'RAU033'`.execute(db);
    expect(Number(stock.rows[0]!.q)).toBe(10_000 - 455);
  });

  it('T6: bật — 0,3 Hộp và 0,1555 Kg bị từ chối (VALIDATION_ERROR, field lines.unitQty, đúng dòng)', async () => {
    const a = await post('/orders', order(ID(3), [rau(0.3), sua(0.3)]));
    expect(a.statusCode, a.body).toBe(400);
    expect(a.json().error).toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('Hộp không bán số lẻ'), details: { field: 'lines.unitQty', items: [{ lineId: 'l2', sku: 'SUA033', allowDecimal: false }] } });
    expect(a.json().error.details.reason).toBeUndefined();
    const b = await post('/orders', order(ID(4), [rau(0.1555)]));
    expect(b.statusCode, b.body).toBe(400);
    expect(b.json().error).toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('tối đa 3 chữ số lẻ'), details: { field: 'lines.unitQty', items: [{ lineId: 'l1', allowDecimal: true }] } });
  });

  it('T7: tắt lại — 0,3 Hộp nhận như hôm nay', async () => {
    await setSwitch(false);
    const r = await post('/orders', order(ID(5), [sua(0.3)]));
    expect(r.statusCode, r.body).toBe(201);
  });

  // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033 R6: đơn mất mạng gửi bù sai luật số lẻ (ĐVT đã bỏ tích / công tắc vừa bật) — máy chủ nhận, không mất đơn (đóng góp)
  // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033 R6 cách B (chốt 25/12): nhận + chờ duyệt BH13 lý do QTY_DECIMAL; duyệt như lý do mất mạng khác (đóng góp)
  type Review = { outcome: string; reasons: { reason: string; message: string; items?: unknown }[]; offlineCreatedAt: string };
  it('T8 (R6): bật — đơn mất mạng gửi bù 0,5 Hộp (ĐVT không tích) vẫn nhận, ghi đúng số lượng đã bán, chờ duyệt BH13 lý do QTY_DECIMAL', async () => {
    await setSwitch(true);
    const r = await post('/orders', { ...order(ID(7), [sua(0.5)]), offlineCreatedAt: new Date().toISOString() });
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order as { total: number; offlineReview: Review };
    expect(o.total).toBe(15_000); // ghi theo tiền đã thu
    expect(o.offlineReview.outcome).toBe('pending_approval');
    expect(o.offlineReview.reasons.map((x) => x.reason)).toEqual(['QTY_DECIMAL']);
    expect(o.offlineReview.reasons[0]!.message).toBe('Số lượng lẻ không còn hợp lệ: Hộp không bán số lẻ (mã SUA033: 0,5)');
    expect(o.offlineReview.reasons[0]!.items).toEqual([{ lineId: 'l1', sku: 'SUA033', unitName: 'Hộp', unitQty: 0.5, allowDecimal: false }]);
    const lines = (await sql<{ unit_qty: string }>`SELECT unit_qty FROM mod_pos.order_lines WHERE tenant_id = ${tenantId} AND order_id = ${ID(7)}`.execute(db)).rows;
    expect(lines.map((l) => Number(l.unit_qty))).toEqual([0.5]);
    // gửi lại cùng đơn (outbox thử lại) → trả bản đã nhận, không tạo trùng (đơn, dòng chờ duyệt)
    const again = await post('/orders', { ...order(ID(7), [sua(0.5)]), offlineCreatedAt: o.offlineReview.offlineCreatedAt });
    expect(again.statusCode, again.body).toBeLessThan(300);
    expect((again.json().data.order as { offlineReview: Review }).offlineReview.reasons.map((x) => x.reason)).toEqual(['QTY_DECIMAL']);
    const n = await sql<{ o: string; v: string }>`SELECT (SELECT count(*) FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${ID(7)}) AS o,
      (SELECT count(*) FROM mod_pos.offline_reviews WHERE tenant_id = ${tenantId} AND order_id = ${ID(7)}) AS v`.execute(db);
    expect([Number(n.rows[0]!.o), Number(n.rows[0]!.v)]).toEqual([1, 1]);
  });

  it('T8b (R6): BH13 thẻ Đơn mất mạng chờ duyệt hiện lý do QTY_DECIMAL kèm ĐVT + số lượng; duyệt được như lý do khác', async () => {
    const list = await get(`/admin/offline-reviews?status=pending_approval&from=${TODAY}&to=${TODAY}`);
    expect(list.statusCode, list.body).toBe(200);
    const row = (list.json().data as { orderId: string; status: string; clientTotal: number; reasons: { reason: string; message: string }[] }[]).find((x) => x.orderId === ID(7))!;
    expect(row).toMatchObject({ status: 'pending_approval', clientTotal: 15_000, reasons: [{ reason: 'QTY_DECIMAL', message: expect.stringContaining('Hộp không bán số lẻ (mã SUA033: 0,5)') }] });
    const a = await post(`/admin/offline-reviews/${ID(7)}/approve`, { note: 'Đã xem số lẻ' });
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().data).toMatchObject({ status: 'approved', note: 'Đã xem số lẻ' });
    const left = (await get(`/admin/offline-reviews?status=pending_approval&from=${TODAY}&to=${TODAY}`)).json().data as { orderId: string }[];
    expect(left.some((x) => x.orderId === ID(7))).toBe(false);
  });

  it('T8c (R6): bật — đơn mất mạng gửi bù số lẻ hợp lệ (0,25 Kg cải) ghi như thường, không chờ duyệt', async () => {
    const r = await post('/orders', { ...order(ID(8), [rau(0.25)]), offlineCreatedAt: new Date().toISOString() });
    expect(r.statusCode, r.body).toBe(201);
    expect((r.json().data.order as { offlineReview: Review }).offlineReview).toMatchObject({ outcome: 'posted', reasons: [] });
    const v = await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.offline_reviews WHERE tenant_id = ${tenantId} AND order_id = ${ID(8)}`.execute(db);
    expect(Number(v.rows[0]!.n)).toBe(0);
  });

  // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033: phiếu trả cùng luật số lẻ với dòng bán (đóng góp)
  it('T9: bật — phiếu trả: 0,5 Hộp / 0,1555 Kg bị từ chối (VALIDATION_ERROR, field lines.qty); 0,1 rồi 0,2 Kg nhận, hoàn đủ 7.500', async () => {
    const o = await post('/orders', order(ID(6), [rau(0.3), sua(2)]));
    expect(o.statusCode, o.body).toBe(201);
    const ret = (id: string, orderId: string, lines: { lineId: string; qty: number }[]) =>
      post('/returns', { id, orderId, branchCode: 'CN01', lines, refundMethod: 'TM', reason: 'NT-DM-033' });
    const a = await ret('nt-dm-033-r1', ID(6), [{ lineId: 'l2', qty: 0.5 }]);
    expect(a.statusCode, a.body).toBe(400);
    expect(a.json().error).toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('Hộp không trả số lẻ'), details: { field: 'lines.qty', items: [{ lineId: 'l2', allowDecimal: false }] } });
    expect(a.json().error.details.reason).toBeUndefined();
    const b = await ret('nt-dm-033-r2', ID(6), [{ lineId: 'l1', qty: 0.1555 }]);
    expect(b.statusCode, b.body).toBe(400);
    expect(b.json().error).toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('tối đa 3 chữ số lẻ'), details: { field: 'lines.qty' } });
    const c = await ret('nt-dm-033-r3', ID(6), [{ lineId: 'l1', qty: 0.1 }]);
    expect(c.statusCode, c.body).toBe(201);
    const d = await ret('nt-dm-033-r4', ID(6), [{ lineId: 'l1', qty: 0.2 }]);
    expect(d.statusCode, d.body).toBe(201);
    expect(c.json().data.refundTotal + d.json().data.refundTotal).toBe(7_500);
  });

  it('T10: bật — dòng 0,5 Hộp của đơn mất mạng: trả 0,3 bị từ chối, trả đúng 0,5 còn lại nhận', async () => {
    const a = await post('/returns', { id: 'nt-dm-033-r5', orderId: ID(7), branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 0.3 }], refundMethod: 'TM', reason: 'NT-DM-033' });
    expect(a.statusCode, a.body).toBe(400);
    expect(a.json().error.details).toMatchObject({ field: 'lines.qty' });
    const b = await post('/returns', { id: 'nt-dm-033-r6', orderId: ID(7), branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 0.5 }], refundMethod: 'TM', reason: 'NT-DM-033' });
    expect(b.statusCode, b.body).toBe(201);
    expect(b.json().data.refundTotal).toBe(15_000);
  });
});
