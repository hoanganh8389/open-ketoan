// [2026-12-25 09:40 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-145 / 146 / 147 đơn online: phản hồi khách + sửa đơn, fanpage / nhân viên trực, Chờ chia (đóng góp)
/**
 * NT-BH-145 — máy bán sửa đơn Mới / Đã xác nhận; việc phía khách (bot) sau mốc đã xem là "chưa xem" (unseen, bộ lọc feedback, số tab); mở chi tiết → seen.
 * NT-BH-146 — bot gửi pageName / agentName (không bắt buộc), BH30 tìm được theo hai trường.
 * NT-BH-147 — bot gửi dispatch: true → Chờ chia (máy bán chưa thấy); người có pos:online-order-assign chia / chuyển cửa hàng; giới hạn chi nhánh vẫn áp.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';

type Order = {
  id: string; code: string; branchCode: string; status: string; unseen: number; lastFeedbackKind: string | null; waiting: boolean;
  pageName: string | null; agentName: string | null; quoteBranch: string | null; assignedByName: string | null; assignedAuto: boolean; noBranch: boolean; phone: string; lines: { sku: string; qty: number }[];
  events?: { kind: string; side: string; data: Record<string, unknown> }[];
};

describe.skipIf(!HAS)('NT-BH-145 / 146 / 147 — đơn online: phản hồi khách, fanpage, Chờ chia', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let tokPt = '';
  let tokNoDispatch = '';
  let k = 0;
  let ev = 0;
  const auth = () => ({ authorization: `Bearer ${ctx.token}` });
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = auth()) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { ...headers, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-145-${++k}-${Date.now()}` }) },
  });
  const ok = <T = Order>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };
  const botKeyH = () => ({ 'x-api-key': botKey });
  const botOrder = (ref: string, extra: Record<string, unknown>) => req('POST', `${M}/online/bot/orders`, {
    externalRef: ref, source: 'FB', customerName: `Khách ${ref}`, phone: '0900001450', address: '5 Trần Phú', messages: [{ id: `${ref}-m1`, at: new Date().toISOString(), text: 'Chốt đơn' }],
    lines: [{ sku: 'SUA400', name: 'Sữa 400g', unitName: 'Hộp', qty: 2, price: 50_000 }], ...extra,
  }, botKeyH());
  const botDo = (code: string, action: string, body: Record<string, unknown>) => req('POST', `${M}/online/bot/orders/${code}/${action}`, { eventId: `ev-145-${++ev}`, ...body }, botKeyH());
  const list = async (q: string) => {
    const r = await req('GET', `${M}/online-orders?${q}`);
    expect(r.statusCode, r.body).toBe(200);
    const j = r.json() as { data: Order[]; meta: { newCount: number; counts: Record<string, number> } };
    return { items: j.data, meta: j.meta };
  };
  const detail = async (id: string) => ok(await req('GET', `${M}/online-orders/${id}`));

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-145', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    botKey = (await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 145', scopes: ['pos:online'] })).body.data.key;
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.feature_online_orders', { value: true, reason: 'NT-BH-145' })).status).toBeLessThan(300);
    // Người điều phối bị giới hạn vùng PT (chỉ CN01) và người chỉ có pos:report (không quyền điều phối).
    for (const [code, name] of [['PT', 'Chi nhánh Phú Thọ'], ['MN', 'Miền Nam']]) expect((await call(ctx, 'POST', '/api/v1/co-cau/units', { code, name, parentCode: '' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CN01', { parentCode: 'PT' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PATCH', '/api/v1/co-cau/units/CH02', { parentCode: 'MN' })).status).toBeLessThan(300);
    const nid: Record<string, string> = {};
    for (const v of (await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/vung')).body.data as { code: string; id: string }[]) nid[v.code] = String(v.id);
    const role = async (code: string, perms: string[]) => {
      const r = (await call(ctx, 'POST', '/api/v1/roles', { code, label: code, kind: 'job', baseRole: 'staff', reason: 'NT-BH-147' })).body.data;
      for (const p of perms) expect((await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { permission: p, effect: 'allow', reason: 'NT-BH-147' })).status).toBeLessThan(300);
      return r;
    };
    const user = async (email: string, pw: string, r: { id: string }, scope?: string) => {
      const u = (await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: pw })).body.data;
      expect((await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: r.id, ...(scope ? { scopeType: 'org_unit', scopeId: scope } : {}), reason: 'NT-BH-147' })).status).toBeLessThan(300);
      return (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: pw } })).json().data.token as string;
    };
    const dpt = await role('dieu_phoi_pt_147', ['pos:report', 'pos:online-order-assign']);
    const xem = await role('xem_147', ['pos:report']);
    tokNoDispatch = await user('xem@nt-bh-147.local', 'Xem147@12345', xem);
    tokPt = await user('dppt@nt-bh-147.local', 'Dp147@12345', dpt, nid.PT);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (NT-BH-147)' })).status).toBeLessThan(300);
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  let a: Order;
  it('145 T1/T3/T5 — đơn mới chưa có phản hồi; bot sửa hàng / nhắn / báo chuyển khoản cộng unseen; việc phía shop không cộng', async () => {
    a = ok(await botOrder('FB-145-A', { branch: 'CN01' }));
    expect(a).toMatchObject({ unseen: 0, lastFeedbackKind: null, waiting: false });
    ok(await req('POST', `${M}/online-orders/${a.id}/notice`, { text: 'Shop đang soạn hàng', topic: 'info' }));
    ok(await req('POST', `${M}/online-orders/${a.id}/status`, { to: 'confirmed' }));
    expect((await detail(a.id)).unseen).toBe(0);
    const before = (await list('branch=CN01')).meta.newCount;

    ok(await botDo(a.code, 'update', { patch: { lines: [{ sku: 'SUA400', name: 'Sữa 400g', unitName: 'Hộp', qty: 3, price: 50_000 }] } }));
    let d = await detail(a.id);
    expect(d).toMatchObject({ unseen: 1, lastFeedbackKind: 'lines_changed' });
    ok(await botDo(a.code, 'notes', { text: 'Giao sau 17h giúp em' }));
    ok(await botDo(a.code, 'messages', { messages: [{ id: 'FB-145-A-m2', at: new Date().toISOString(), text: 'Shop ơi' }] }));
    ok(await botDo(a.code, 'payment', { amount: 150_000, transactionRef: 'CK145' }));
    d = await detail(a.id);
    expect(d).toMatchObject({ unseen: 4, lastFeedbackKind: 'payment_notice' });
    const fb = await list('branch=CN01&status=feedback');
    expect(fb.items.map((o) => o.id)).toEqual([a.id]);
    expect(fb.meta.counts.feedback).toBe(1);
    expect(fb.meta.newCount).toBe(before + 1);
  });

  it('145 T4 — mở chi tiết → seen: unseen = 0, ra khỏi bộ lọc; gọi lại không lỗi', async () => {
    const s = ok<{ changed: boolean; seenEventId: number }>(await req('POST', `${M}/online-orders/${a.id}/seen`, {}));
    expect(s.changed).toBe(true);
    expect((await detail(a.id)).unseen).toBe(0);
    expect((await list('branch=CN01&status=feedback')).items).toHaveLength(0);
    expect(ok<{ changed: boolean }>(await req('POST', `${M}/online-orders/${a.id}/seen`, {})).changed).toBe(false);
  });

  it('145 T6 — shop sửa đơn Đã xác nhận (SĐT + hàng): áp, nhật ký phía shop, bot thấy ở /updates; sửa trùng → không đổi', async () => {
    const since = (ok<{ cursor: number }>(await req('GET', `${M}/online/bot/updates?since=0&limit=500`, undefined, botKeyH()))).cursor;
    const d = ok(await req('POST', `${M}/online-orders/${a.id}/update`, { patch: { phone: '0900001459', lines: [{ sku: 'SUA400', name: 'Sữa 400g', unitName: 'Hộp', qty: 1, price: 50_000 }] } }));
    expect(d).toMatchObject({ phone: '0900001459', unseen: 0 });
    expect(d.lines[0]!.qty).toBe(1);
    expect(d.events!.at(-1)).toMatchObject({ kind: 'lines_changed', side: 'shop' });
    const up = ok<{ items: { kind: string; order: { code: string } }[] }>(await req('GET', `${M}/online/bot/updates?since=${since}`, undefined, botKeyH()));
    expect(up.items.map((i) => [i.kind, i.order.code])).toContainEqual(['lines_changed', a.code]);
    expect((await req('POST', `${M}/online-orders/${a.id}/update`, { patch: { phone: '0900001459' } })).statusCode).toBeLessThan(300);
  });

  it('145 T7 — shop sửa đơn Đang giao → 409; bot xin sửa lúc đang giao → yêu cầu + phản hồi chưa xem', async () => {
    ok(await req('POST', `${M}/online-orders/${a.id}/status`, { to: 'shipping' }));
    const r = await req('POST', `${M}/online-orders/${a.id}/update`, { patch: { note: 'thử' } });
    expect(r.statusCode, r.body).toBe(409);
    const w = ok<{ applied: boolean; requestId: string }>(await botDo(a.code, 'update', { patch: { address: '9 Lê Lợi' } }));
    expect(w.applied).toBe(false);
    expect(await detail(a.id)).toMatchObject({ unseen: 1, lastFeedbackKind: 'request' });
  });

  it('145 T2 — bot huỷ đơn Đã xác nhận → Đã huỷ nhưng vẫn trong bộ lọc feedback', async () => {
    const b = ok(await botOrder('FB-145-B', { branch: 'CN01' }));
    ok(await req('POST', `${M}/online-orders/${b.id}/status`, { to: 'confirmed' }));
    ok(await botDo(b.code, 'cancel', { reason: 'Khách đổi ý' }));
    const d = await detail(b.id);
    expect(d).toMatchObject({ status: 'cancelled', unseen: 1, lastFeedbackKind: 'cancelled' });
    expect((await list('branch=CN01&status=feedback')).items.map((o) => o.id)).toContain(b.id);
    expect((await list('branch=CN01')).items.map((o) => o.id)).not.toContain(b.id);
  });

  it('145 T8 — đơn có sẵn trước migration lấy mốc đã xem = việc cuối (mô phỏng: đặt lại mốc như migration)', async () => {
    const c = ok(await botOrder('FB-145-C', { branch: 'CN01' }));
    ok(await botDo(c.code, 'notes', { text: 'nhắn cũ' }));
    await sql`UPDATE mod_pos.online_orders o SET seen_event_id = coalesce((SELECT max(e.event_id) FROM mod_pos.online_order_events e WHERE e.online_id = o.online_id), 0)
               WHERE o.online_id = ${c.id}`.execute(db);
    expect((await detail(c.id)).unseen).toBe(0);
  });

  let w: Order;
  it('146 T1/T2 — bot gửi pageName / agentName → lưu và trả; không gửi → rỗng', async () => {
    w = ok(await botOrder('FB-147-W', { dispatch: true, branch: 'CH02', pageName: 'Sữa Mẹ Bé Phú Thọ', agentName: 'Lan' }));
    expect(w).toMatchObject({ pageName: 'Sữa Mẹ Bé Phú Thọ', agentName: 'Lan' });
    expect(a.pageName).toBeNull();
    expect(a.agentName).toBeNull();
  });

  it('147 T1/T2 — dispatch: true → Chờ chia, cửa hàng báo giá lưu lại, máy bán CH02 / CN01 không thấy, có trong queue', async () => {
    expect(w).toMatchObject({ branchCode: '', waiting: true, quoteBranch: 'CH02', status: 'new' });
    expect((await list('branch=CH02&status=any')).items.map((o) => o.id)).not.toContain(w.id);
    expect((await list('branch=CN01&status=any')).items.map((o) => o.id)).not.toContain(w.id);
    const w2 = ok(await botOrder('FB-147-W2', { dispatch: true }));
    expect(w2).toMatchObject({ waiting: true, quoteBranch: null });
    const q = await req('GET', `${M}/online-orders/queue`);
    expect(q.statusCode, q.body).toBe(200);
    expect((q.json() as { data: Order[]; meta: { waiting: number } }).data.map((o) => o.code)).toEqual([w.code, w2.code]);
    expect((q.json() as { meta: { waiting: number } }).meta.waiting).toBe(2);
  });

  it('147 T3 — không dispatch, không branch → 400', async () => {
    const r = await botOrder('FB-147-X', {});
    expect(r.statusCode, r.body).toBe(400);
  });

  it('146 T3 + 147 BH30 — tìm theo nhân viên trực page; lọc Chờ chia; đếm waiting', async () => {
    const r = await req('GET', `${M}/online-orders/browse?q=Lan`);
    expect(r.statusCode, r.body).toBe(200);
    expect((r.json() as { data: Order[] }).data.map((o) => o.code)).toEqual([w.code]);
    const b = await req('GET', `${M}/online-orders/browse?status=waiting`);
    const j = b.json() as { data: Order[]; meta: { waiting: number; listed: number } };
    expect(j.data.map((o) => o.code)).toContain(w.code);
    expect(j.data.every((o) => o.branchCode === '' && o.waiting)).toBe(true);
    expect(j.meta.waiting).toBe(2);
    expect(j.meta.listed).toBe(2);
  });

  it('147 T9 — bot sửa đơn đang Chờ chia như đơn Mới', async () => {
    const r = ok<{ applied: boolean }>(await botDo(w.code, 'update', { patch: { note: 'Giao giờ hành chính' } }));
    expect(r.applied).toBe(true);
  });

  it('147 T7 — không có quyền điều phối → 403 ở queue và assign', async () => {
    const h = { authorization: `Bearer ${tokNoDispatch}` };
    expect((await req('GET', `${M}/online-orders/queue`, undefined, h)).statusCode).toBe(403);
    expect((await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CN01' }, h)).statusCode).toBe(403);
  });

  it('147 T8 — người điều phối giới hạn CN01 chia cho CH02 → 403; chia cho CN01 được', async () => {
    const h = { authorization: `Bearer ${tokPt}` };
    const r = await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CH02' }, h);
    expect(r.statusCode, r.body).toBe(403);
    const okr = ok<{ applied: boolean; order: Order }>(await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CN01', note: 'Gần khách' }, h));
    expect(okr.applied).toBe(true);
    expect(okr.order).toMatchObject({ branchCode: 'CN01', waiting: false });
  });

  it('147 T4/T5 — máy bán CN01 thấy đơn, nhật ký assigned, bot thấy; chuyển Đã xác nhận sang CH02 → CN01 mất, CH02 thấy', async () => {
    expect((await list('branch=CN01')).items.map((o) => o.id)).toContain(w.id);
    const d = await detail(w.id);
    expect(d.events!.find((e) => e.kind === 'assigned')).toMatchObject({ side: 'shop', data: { from: null, to: 'CN01', note: 'Gần khách' } });
    const up = ok<{ items: { kind: string; order: { code: string } }[] }>(await req('GET', `${M}/online/bot/updates?since=0&limit=500`, undefined, botKeyH()));
    expect(up.items.map((i) => [i.kind, i.order.code])).toContainEqual(['assigned', w.code]);
    ok(await req('POST', `${M}/online-orders/${w.id}/status`, { to: 'confirmed' }));
    const mv = ok<{ applied: boolean; order: Order; message: string }>(await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CH02' }));
    expect(mv.applied).toBe(true);
    expect(mv.message).toContain('CN01');
    expect((await list('branch=CN01&status=any')).items.map((o) => o.id)).not.toContain(w.id);
    expect((await list('branch=CH02')).items.map((o) => o.id)).toContain(w.id);
    expect(ok<{ applied: boolean }>(await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CH02' })).applied).toBe(false);
  });

  it('147 T8b — đơn đang ở CH02: người điều phối giới hạn CN01 không kéo về CN01 được (nơi lấy từ đơn đã lưu)', async () => {
    const r = await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'CN01' }, { authorization: `Bearer ${tokPt}` });
    expect(r.statusCode, r.body).toBe(403);
    expect((await detail(w.id)).branchCode).toBe('CH02');
  });

  it('147 T6 — chia đơn Đang giao / Đã huỷ → 409; cửa hàng không có → 400', async () => {
    expect((await req('POST', `${M}/online-orders/${a.id}/assign`, { branchCode: 'CH02' })).statusCode).toBe(409);
    const r = await req('POST', `${M}/online-orders/${w.id}/assign`, { branchCode: 'KHONG-CO' });
    expect(r.statusCode, r.body).toBe(400);
  });

  // [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147 T11: menu / ô tìm màn đọc công tắc qua khoá cài đặt của lõi — người chỉ có pos:report đọc được (đóng góp)
  it('147 T11 — người xem BH30 (pos:report) đọc được công tắc Đơn online; tắt → false và API BH30 chặn; bật lại → true', async () => {
    const h = { authorization: `Bearer ${tokNoDispatch}` };
    const KEY = '/api/v1/settings/values/bizcity.pos.feature_online_orders';
    expect(ok<{ value: unknown }>(await req('GET', KEY, undefined, h)).value).toBe(true);
    expect((await call(ctx, 'PUT', KEY, { value: false, reason: 'NT-BH-147 T11 tắt' })).status).toBeLessThan(300);
    expect(ok<{ value: unknown }>(await req('GET', KEY, undefined, h)).value).toBe(false);
    const off = await req('GET', `${M}/online-orders?branch=CN01`);
    expect(off.statusCode, off.body).toBe(403);
    expect(off.body).toContain('POS_ONLINE_OFF');
    expect((await call(ctx, 'PUT', KEY, { value: true, reason: 'NT-BH-147 T11 bật' })).status).toBeLessThan(300);
    expect(ok<{ value: unknown }>(await req('GET', KEY, undefined, h)).value).toBe(true);
  });

  // [2026-12-25 01:47 PM Võ Hoàng] NGHIEM-THU — NT-BH-148: công tắc Tự động chia theo bot (đóng góp)
  type Auto = { on: boolean; byName: string | null; at: string | null; applied?: boolean };
  const AUTO = `${M}/online-orders/auto-assign`;
  it('148 T1 — mặc định tắt: đơn dispatch + branch vào Chờ chia', async () => {
    expect(ok<Auto>(await req('GET', AUTO))).toMatchObject({ on: false, byName: null });
    const o = ok(await botOrder('FB-148-T1', { dispatch: true, branch: 'CN01' }));
    expect(o).toMatchObject({ waiting: true, branchCode: '', quoteBranch: 'CN01', assignedAuto: false, noBranch: false });
  });

  let byName = '';
  it('148 T2 — người điều phối toàn đơn vị bật: ghi tên + giờ; bật lại → không đổi', async () => {
    const r = ok<Auto>(await req('POST', AUTO, { on: true }));
    expect(r).toMatchObject({ on: true, applied: true });
    expect(r.byName).toBeTruthy();
    expect(r.at).toBeTruthy();
    byName = r.byName!;
    expect(ok<Auto>(await req('POST', AUTO, { on: true })).applied).toBe(false);
    expect(ok<Auto>(await req('GET', AUTO)).on).toBe(true);
  });

  it('148 T3 — đang bật: dispatch + branch CN01 → vào thẳng CN01, người chia = người bật, nhật ký auto, giữ page / nhân viên, bot thấy assigned', async () => {
    const o = ok(await botOrder('FB-148-T3', { dispatch: true, branch: 'CN01', pageName: 'Page Sữa', agentName: 'Lan' }));
    expect(o).toMatchObject({ branchCode: 'CN01', waiting: false, assignedAuto: true, assignedByName: byName, pageName: 'Page Sữa', agentName: 'Lan', quoteBranch: 'CN01' });
    expect((await list('branch=CN01')).items.map((x) => x.id)).toContain(o.id);
    const q = ok<Order[]>(await req('GET', `${M}/online-orders/queue`));
    expect(q.map((x) => x.id)).not.toContain(o.id);
    expect((await detail(o.id)).events!.find((e) => e.kind === 'assigned')).toMatchObject({ side: 'shop', data: { from: null, to: 'CN01', auto: true, by: byName } });
    const up = ok<{ items: { kind: string; order: { code: string } }[] }>(await req('GET', `${M}/online/bot/updates?since=0&limit=500`, undefined, botKeyH()));
    expect(up.items.map((i) => [i.kind, i.order.code])).toContainEqual(['assigned', o.code]);
  });

  it('148 T4 — đang bật mà bot không gửi / gửi cửa hàng không có → Chờ chia, noBranch, không lỗi cho bot', async () => {
    expect(ok(await botOrder('FB-148-T4a', { dispatch: true }))).toMatchObject({ waiting: true, noBranch: true, assignedAuto: false });
    expect(ok(await botOrder('FB-148-T4b', { dispatch: true, branch: 'KHONG-CO' }))).toMatchObject({ waiting: true, noBranch: true, quoteBranch: null });
  });

  it('148 T5 — người điều phối giới hạn chi nhánh đọc được, đổi → 403; người không có quyền chia → 403 cả hai', async () => {
    const pt = { authorization: `Bearer ${tokPt}` };
    expect(ok<Auto>(await req('GET', AUTO, undefined, pt)).on).toBe(true);
    expect((await req('GET', `${M}/online-orders/queue`, undefined, pt)).statusCode).toBe(200); // NT-BH-147: hàng Chờ chia cũng đọc được
    const r = await req('POST', AUTO, { on: false }, pt);
    expect(r.statusCode, r.body).toBe(403);
    const no = { authorization: `Bearer ${tokNoDispatch}` };
    expect((await req('GET', AUTO, undefined, no)).statusCode).toBe(403);
    expect((await req('POST', AUTO, { on: false }, no)).statusCode).toBe(403);
    expect(ok<Auto>(await req('GET', AUTO)).on).toBe(true);
  });

  it('148 T6 — tắt lại → đơn dispatch mới vào Chờ chia', async () => {
    expect(ok<Auto>(await req('POST', AUTO, { on: false }))).toMatchObject({ on: false, applied: true });
    expect(ok(await botOrder('FB-148-T6', { dispatch: true, branch: 'CN01' }))).toMatchObject({ waiting: true, assignedAuto: false });
  });
});
