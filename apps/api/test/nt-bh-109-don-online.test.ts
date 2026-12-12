// [2026-12-10 Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-109 đơn online + cổng API bot (chốt 10/12) (đóng góp)
/**
 * NT-BH-109 — đơn online (Ớt Chuông; chốt 08/12 mục 2, 09/12 đợt 2 mục 3, 10/12 docs123/ot-chuong/04-CHOT-10-12-BOT-ONLINE.md):
 * - bot dùng khoá API riêng (phạm vi pos:online): shop, tìm hàng, tính thử, khách, chốt đơn kèm hội thoại, sửa / huỷ / khiếu nại / nhắn / báo chuyển khoản,
 *   các nút được bấm, "có gì mới từ mốc X"; lệnh ghi mang eventId — gửi lại không làm lại;
 * - vòng đời Mới → Đã xác nhận → Đang giao → Hoàn tất (chỉ lúc này ghi sổ — đơn máy bán mang onlineOrderId) | Huỷ (khách huỷ / khách bom / shop huỷ);
 * - đang giao: bot sửa / huỷ thành yêu cầu shop duyệt; khách huỷ trước giao không tính bom, đang giao không nhận = bom.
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

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let n = 0;
const uuid = (p = '0') => `0193a1b2-0000-7000-8000-${p}${String(109_000 + ++n).padStart(11, '0')}`;
const order = (id: string, onlineOrderId?: string) => ({
  id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 700_000 }, clientTotal: 648_000, coreVersion: '0.1.0', promotionsVersion: '',
  ...(onlineOrderId ? { onlineOrderId } : {}),
});
const botOrder = (ref: string, over: Record<string, unknown> = {}) => ({
  branch: 'CN01', externalRef: ref, source: 'FB', customerName: 'Chị Hoa', phone: '0912345678', address: '5 Trần Phú, Hà Nội', note: 'Giao giờ hành chính',
  shipFee: 25_000, lines: [{ sku: 'SUA400', name: 'Sữa bột 400g', unitName: 'Hộp', qty: 2, price: 324_000 }],
  messages: [
    { id: `${ref}-m1`, at: '2026-12-10T02:00:00+07:00', sender: 'customer', text: 'Shop ơi lấy 2 hộp sữa 400g' },
    { id: `${ref}-m2`, at: '2026-12-10T02:01:00+07:00', sender: 'bot', text: 'Dạ 648.000đ ạ' },
    { id: `${ref}-m3`, at: '2026-12-10T02:02:00+07:00', sender: 'customer', text: '', file: { fileName: 'dia-chi.png', contentType: 'image/png', dataBase64: PNG } },
  ],
  ...over,
});

describe.skipIf(!HAS)('NT-BH-109 — đơn online + cổng API bot', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let botKey = '';
  let k = 0;
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = { authorization: `Bearer ${ctx.token}` }) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { ...headers, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-109-${++k}-${Date.now()}` }) },
  });
  const post = (url: string, payload: unknown) => req('POST', `${M}${url}`, payload);
  const get = (url: string) => req('GET', `${M}${url}`);
  const bot = (method: 'GET' | 'POST', url: string, payload?: unknown) => req(method, `${M}${url}`, payload, { 'x-api-key': botKey });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };
  const ledgerCount = async () => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM ledger_entries WHERE tenant_id = ${tenantId}`.execute(db)).rows[0]!.n);
  const newOrder = async (ref: string, over: Record<string, unknown> = {}) => ok<{ id: string; code: string }>(await bot('POST', '/online/bot/orders', botOrder(ref, over)));

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-109', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA400', { taxOutCode: 'R08' })).status).toBe(200);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 3, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
    const created = await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot Facebook', scopes: ['pos:online'] });
    expect(created.status, JSON.stringify(created.body)).toBeLessThan(300);
    botKey = created.body.data.key;
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-109' })).status).toBeLessThan(300);
  });
  afterAll(async () => { await app?.close(); });

  it('T1 — bot đọc: shop, tìm hàng, hàng / giá / tồn, tính thử đơn, khách theo SĐT; khoá bot không bán, không vào màn máy bán', async () => {
    const shops = ok<{ code: string }[]>(await bot('GET', '/online/bot/shops'));
    expect(shops.map((s) => s.code)).toContain('CN01');
    const found = ok<{ sku: string; price: number; available: number }[]>(await bot('GET', `/online/bot/products?branch=CN01&q=${encodeURIComponent('sữa 400')}`));
    expect(found[0]).toMatchObject({ sku: 'SUA400', price: 324_000, available: 3 });
    expect(ok<{ items: { sku: string }[] }>(await bot('GET', '/online/bot/catalog?branch=CN01')).items.map((i) => i.sku)).toContain('SUA400');
    const q = ok<{ total: number; subtotal: number; lines: { unitPrice: number; total: number }[]; problems: { reason?: string }[]; estimate: boolean }>(
      await bot('POST', '/online/bot/quote', { branch: 'CN01', lines: [{ sku: 'SUA400', qty: 5 }, { sku: 'KHONGCO', qty: 1 }] }));
    expect(q).toMatchObject({ subtotal: 1_620_000, total: 1_620_000, estimate: true });
    expect(q.lines[0]).toMatchObject({ unitPrice: 324_000, total: 1_620_000 });
    expect(q.problems.map((p) => p.reason).sort()).toEqual(['POS_STOCK_SHORT', 'POS_UNKNOWN_SKU']);
    expect(ok(await bot('GET', '/online/bot/customers/0912345678'))).toMatchObject({ exists: false, onlineOrders: 0, bomCount: 0 });
    expect((await bot('POST', '/orders', order(uuid()))).statusCode).toBe(403);
    expect((await bot('GET', '/online-orders?branch=CN01')).statusCode).toBe(403);
  });

  it('T2 — bot chốt đơn kèm hội thoại (chữ + ảnh); gửi lại cùng mã đơn bot không tạo đơn thứ hai; shop thấy đơn, đọc lại hội thoại, xem ảnh', async () => {
    const o = await newOrder('FB-1001', { lines: [{ sku: 'SUA400', qty: 10, price: 324_000 }] });
    expect(o).toMatchObject({ status: 'new', source: 'FB', externalRef: 'FB-1001', created: true });
    expect(o.code).toMatch(/^OL\d{6}\d{4}$/);
    expect((o as unknown as { actions: { action: string }[] }).actions.map((a) => a.action)).toEqual(['update', 'cancel', 'payment', 'messages', 'note']);
    expect(await newOrder('FB-1001')).toMatchObject({ id: o.id, created: false });
    const list = await get('/online-orders?branch=CN01');
    expect(ok<{ id: string }[]>(list).map((x) => x.id)).toEqual([o.id]);
    expect(list.json().meta).toMatchObject({ newCount: 1, counts: { new: 1, confirmed: 0, shipping: 0, requests: 0, complaints: 0 } });
    const d = ok<{ messages: { text: string; file?: { id: string; stored: boolean } }[]; events: { kind: string; side: string }[] }>(await get(`/online-orders/${o.id}`));
    expect(d.messages.map((m) => m.text)).toEqual(['Shop ơi lấy 2 hộp sữa 400g', 'Dạ 648.000đ ạ', '']);
    expect(d.messages[2]!.file).toMatchObject({ stored: true });
    expect(d.events).toEqual([expect.objectContaining({ kind: 'created', side: 'bot' })]);
    const f = ok<{ dataBase64: string; contentType: string }>(await get(`/online-orders/${o.id}/files/${d.messages[2]!.file!.id}`));
    expect(f).toMatchObject({ contentType: 'image/png', dataBase64: PNG });
    const more = ok<{ added: number }>(await bot('POST', `/online/bot/orders/${o.code}/messages`, { eventId: 'ev-msg-1', messages: [{ id: 'FB-1001-m4', at: '2026-12-10T02:05:00+07:00', text: 'Giao sau 5h nhé' }] }));
    expect(more.added).toBe(1);
  });

  it('T3 — khách huỷ trước khi giao: không tính bom; shop không được huỷ "bom" đơn chưa xác nhận', async () => {
    const o = await newOrder('FB-1002', { phone: '0900000002' });
    expect((await post(`/online-orders/${o.id}/cancel`, { kind: 'bom', reason: 'Thử bom sớm' })).statusCode).toBe(400);
    const before = await ledgerCount();
    const r = ok<{ applied: boolean; order: { status: string; cancelKind: string } }>(await bot('POST', `/online/bot/orders/${o.code}/cancel`, { eventId: 'ev-cancel-1002', reason: 'Đổi ý' }));
    expect(r).toMatchObject({ applied: true, order: { status: 'cancelled', cancelKind: 'customer' } });
    expect(ok(await bot('POST', `/online/bot/orders/${o.code}/cancel`, { eventId: 'ev-cancel-1002' }))).toMatchObject({ replayed: true });
    expect(ok(await bot('GET', '/online/bot/customers/0900000002'))).toMatchObject({ bomCount: 0, onlineOrders: 1 });
    expect(await ledgerCount()).toBe(before);
  });

  it('T4 — Đã xác nhận: bot sửa áp ngay (eventId gửi lại không làm lại); Đang giao: bot sửa / huỷ thành yêu cầu, shop duyệt; huỷ lúc đang giao = khách bom', async () => {
    const o = await newOrder('FB-1003', { phone: '0900000003' });
    ok(await post(`/online-orders/${o.id}/status`, { to: 'confirmed' }));
    const u = ok<{ applied: boolean; order: { address: string } }>(await bot('POST', `/online/bot/orders/${o.code}/update`, { eventId: 'ev-upd-1', patch: { address: '9 Hàng Bài' } }));
    expect(u).toMatchObject({ applied: true, order: { address: '9 Hàng Bài' } });
    expect(ok(await bot('POST', `/online/bot/orders/${o.code}/update`, { eventId: 'ev-upd-1', patch: { address: 'Khác' } }))).toMatchObject({ replayed: true, order: { address: '9 Hàng Bài' } });
    ok(await post(`/online-orders/${o.id}/status`, { to: 'shipping' }));
    const acts = ok<{ actions: { action: string; label: string }[] }>(await bot('GET', `/online/bot/orders/${o.code}/actions`));
    expect(acts.actions.map((a) => a.action)).toEqual(['update', 'cancel', 'payment', 'complaint', 'messages', 'note']);
    const req1 = ok<{ applied: boolean; requestId: string }>(await bot('POST', `/online/bot/orders/${o.code}/update`, { eventId: 'ev-upd-2', patch: { customerName: 'Chị Hoà' } }));
    expect(req1.applied).toBe(false);
    const req2 = ok<{ applied: boolean; requestId: string; order: { status: string; openRequests: number } }>(await bot('POST', `/online/bot/orders/${o.code}/cancel`, { eventId: 'ev-can-2', reason: 'Không nhận nữa' }));
    expect(req2).toMatchObject({ applied: false, order: { status: 'shipping', openRequests: 2 } });
    expect((await get('/online-orders?branch=CN01&status=attention')).json().data.map((x: { id: string }) => x.id)).toContain(o.id);
    ok(await post(`/online-requests/${req1.requestId}`, { accept: true }));
    const done = ok<{ status: string; cancelKind: string; customerName: string }>(await post(`/online-requests/${req2.requestId}`, { accept: true, note: 'Shipper báo khách không nhận' }));
    expect(done).toMatchObject({ status: 'cancelled', cancelKind: 'bom', customerName: 'Chị Hoà' });
    expect((await post(`/online-requests/${req2.requestId}`, { accept: false })).statusCode).toBe(409);
    expect(ok(await bot('GET', '/online/bot/customers/0900000003'))).toMatchObject({ bomCount: 1 });
    const again = await newOrder('FB-1004', { phone: '0900000003' });
    expect(ok<{ bomCount: number }>(await get(`/online-orders/${again.id}`)).bomCount).toBe(1);
    ok(await post(`/online-orders/${again.id}/cancel`, { kind: 'shop', reason: 'Hết hàng' }));
  });

  it('T5 — Hoàn tất: đơn máy bán mang onlineOrderId → đơn online "Hoàn tất" + nối số phiếu (ghi sổ lúc này); hoàn tất lần hai bị chặn; khiếu nại sau đó', async () => {
    const o = await newOrder('FB-1005', { phone: '0900000005' });
    ok(await post(`/online-orders/${o.id}/status`, { to: 'shipping' }));
    const pay = ok<{ order: { paymentNotice: { amount: number; transactionRef: string } } }>(await bot('POST', `/online/bot/orders/${o.code}/payment`,
      { eventId: 'ev-pay-1005', amount: 648_000, transactionRef: 'FT2612100001', file: { fileName: 'ck.png', contentType: 'image/png', dataBase64: PNG } }));
    expect(pay.order.paymentNotice).toMatchObject({ amount: 648_000, transactionRef: 'FT2612100001' });
    const before = await ledgerCount();
    const id = uuid('s');
    const r = await post('/orders', order(id, o.id));
    expect(r.statusCode, r.body).toBe(201);
    expect(await ledgerCount()).toBeGreaterThan(before);
    const code = r.json().data.order.code;
    const d = ok<{ status: string; orderId: string; orderCode: string; events: { kind: string }[] }>(await get(`/online-orders/${o.id}`));
    expect(d).toMatchObject({ status: 'done', orderId: id, orderCode: code });
    expect(d.events.map((e) => e.kind)).toEqual(['created', 'shipping', 'payment_notice', 'done']);
    expect((await post('/orders', order(uuid('s'), o.id))).statusCode).toBe(409);
    expect((await post(`/online-orders/${o.id}/cancel`, { kind: 'shop', reason: 'Thử huỷ' })).statusCode).toBe(409);
    expect((await bot('POST', `/online/bot/orders/${o.code}/update`, { eventId: 'ev-upd-done', patch: { note: 'x' } })).statusCode).toBe(409);
    const c = ok<{ complaintId: string; order: { openComplaints: number } }>(await bot('POST', `/online/bot/orders/${o.code}/complaints`,
      { eventId: 'ev-kn-1005', kind: 'damaged', content: 'Hộp móp', files: [{ fileName: 'hop.png', contentType: 'image/png', dataBase64: PNG }] }));
    expect(c.order.openComplaints).toBe(1);
    expect((await post(`/online-complaints/${c.complaintId}`, { status: 'resolved' })).statusCode).toBe(400);
    ok(await post(`/online-complaints/${c.complaintId}`, { status: 'resolved', result: 'Đổi hộp mới' }));
  });

  it('T6 — "có gì mới từ mốc X": việc phía shop theo thứ tự, có mốc trang sau; shop báo hết hàng; lập tay; bot không dùng nguồn "tay"', async () => {
    const o = await newOrder('FB-1006', { phone: '0900000006' });
    ok(await post(`/online-orders/${o.id}/notice`, { text: 'Hết hộp 400g, đổi 800g được không ạ?', topic: 'out_of_stock' }));
    const all = ok<{ items: { kind: string; side: string; order: { code: string } }[]; cursor: number; hasMore: boolean }>(await bot('GET', '/online/bot/updates?since=0&limit=500'));
    expect(all.items.every((e) => e.side === 'shop')).toBe(true);
    expect(all.items.at(-1)).toMatchObject({ kind: 'shop_notice', order: { code: o.code } });
    const page = ok<{ items: unknown[]; cursor: number; hasMore: boolean }>(await bot('GET', '/online/bot/updates?since=0&limit=2'));
    expect(page).toMatchObject({ hasMore: true });
    expect(ok<{ items: unknown[] }>(await bot('GET', `/online/bot/updates?since=${all.cursor}`)).items).toEqual([]);
    const tay = ok(await post('/online-orders', { branch: 'CN01', customerName: 'Anh Nam', phone: '0987654321', lines: [{ sku: 'SUA400', qty: 1 }] }));
    expect(tay).toMatchObject({ source: 'tay', status: 'new' });
    expect((await bot('POST', '/online/bot/orders', botOrder('FB-1007', { source: 'tay' }))).statusCode).toBe(400);
    expect((await post('/online-orders', { branch: 'CN01', phone: '123', lines: [{ sku: 'SUA400', qty: 1 }] })).statusCode).toBe(400);
    expect(ok<unknown[]>(await bot('GET', '/online/bot/orders?phone=0900000006'))).toHaveLength(1);
  });

  it('T7 — BH17 tắt "Đơn online": khoá bot, màn shop và đơn máy bán mang onlineOrderId đều bị từ chối (POS_ONLINE_OFF); bật lại thì chạy tiếp', async () => {
    const o = await newOrder('FB-1008', { phone: '0900000008' });
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: false, reason: 'NT-BH-109 T7' })).status).toBeLessThan(300);
    expect((await bot('GET', '/online/bot/shops')).statusCode).toBe(403);
    expect((await bot('POST', '/online/bot/orders', botOrder('FB-1009'))).statusCode).toBe(403);
    expect((await get('/online-orders?branch=CN01')).statusCode).toBe(403);
    const r = await post('/orders', order(uuid('s'), o.id));
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('POS_ONLINE_OFF');
    expect((await get('/bootstrap?branch=CN01')).json().data.features).toMatchObject({ onlineOrders: false });
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-109 T7' })).status).toBeLessThan(300);
    expect((await get('/bootstrap?branch=CN01')).json().data.features).toMatchObject({ onlineOrders: true });
    expect((await bot('GET', '/online/bot/shops')).statusCode).toBe(200);
  });
});
