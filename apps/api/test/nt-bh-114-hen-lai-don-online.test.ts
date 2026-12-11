// [2026-12-11 11:47 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-114 Hẹn lại đơn online (chốt 11/12 câu C5) (đóng góp)
/**
 * NT-BH-114 — Hẹn lại (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C5):
 * - shop bấm Hẹn lại (giờ hẹn + ghi chú) trên đơn Mới / Đã xác nhận → đơn giữ trạng thái, không tính bom, ghi nhật ký `rescheduled`;
 * - bot thấy giờ hẹn trong chi tiết đơn và việc `rescheduled` trong "có gì mới từ mốc X" (phía shop) để nhắn khách;
 * - đơn Đang giao / đã đóng không hẹn lại; công tắc Đơn online tắt → 403.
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
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/pos';
const FEATURE = '/api/v1/settings/values/bizcity.pos.feature_online_orders';
const botOrder = (ref: string, phone: string) => ({
  branch: 'CN01', externalRef: ref, source: 'FB', customerName: 'Chị Lan', phone, address: '1 Tuệ Tĩnh', note: '',
  lines: [{ sku: 'SUA114', name: 'Sữa 114', unitName: 'Hộp', qty: 1, price: 100_000 }], messages: [],
});

describe.skipIf(!HAS)('NT-BH-114 — Hẹn lại đơn online', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let botKey = '';
  let k = 0;
  const req = (method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = { authorization: `Bearer ${ctx.token}` }) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { ...headers, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-114-${++k}-${Date.now()}` }) },
  });
  const post = (url: string, payload: unknown) => req('POST', `${M}${url}`, payload);
  const get = (url: string) => req('GET', `${M}${url}`);
  const bot = (method: 'GET' | 'POST', url: string, payload?: unknown) => req(method, `${M}${url}`, payload, { 'x-api-key': botKey });
  const ok = <T = Record<string, unknown>>(r: { statusCode: number; body: string; json: () => { data: T } }) => {
    expect(r.statusCode, r.body).toBeLessThan(300);
    return r.json().data;
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-114', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA114', name: 'Sữa 114', unit: 'Hộp' }] })).status).toBeLessThan(300);
    await nhapTon(ctx, 'CN01', [['SUA114', 5, 'Hộp']]);
    await khaiGia(tenantId, [['SUA114', 'Hộp', 100_000]]);
    const created = await call(ctx, 'POST', '/api/v1/api-keys', { name: 'Bot 114', scopes: ['pos:online'] });
    expect(created.status, JSON.stringify(created.body)).toBeLessThan(300);
    botKey = created.body.data.key;
  });
  afterAll(async () => { await app?.close(); });

  it('T1 — công tắc Đơn online tắt (mặc định): Hẹn lại bị chặn 403', async () => {
    const r = await post('/online-orders/khong-co/reschedule', { at: '2026-12-12T10:00:00+07:00', note: 'x' });
    expect(r.statusCode, r.body).toBe(403);
    expect(r.body).toContain('POS_ONLINE_OFF');
    expect((await call(ctx, 'PUT', FEATURE, { value: true, reason: 'NT-BH-114' })).status).toBeLessThan(300);
  });

  it('T2 — Hẹn lại đơn Mới: giữ trạng thái, có giờ hẹn + ghi chú, nhật ký rescheduled; bot thấy trong chi tiết và "có gì mới"; không tính bom', async () => {
    const o = ok<{ id: string; code: string }>(await bot('POST', '/online/bot/orders', botOrder('FB-114-1', '0900000114')));
    const since = ok<{ cursor: number }>(await bot('GET', '/online/bot/updates?since=0&limit=500')).cursor;
    const d = ok<{ status: string; appointmentAt: string; appointmentNote: string; events: { kind: string; side: string; data: { note: string } }[] }>(
      await post(`/online-orders/${o.id}/reschedule`, { at: '2026-12-12T17:00:00+07:00', note: 'Khách bận, gọi lại sau 17h' }));
    expect(d).toMatchObject({ status: 'new', appointmentAt: '2026-12-12T10:00:00.000Z', appointmentNote: 'Khách bận, gọi lại sau 17h' });
    expect(d.events.at(-1)).toMatchObject({ kind: 'rescheduled', side: 'shop', data: { note: 'Khách bận, gọi lại sau 17h' } });
    const news = ok<{ items: { kind: string; data: { at: string }; order: { code: string; status: string } }[] }>(await bot('GET', `/online/bot/updates?since=${since}`));
    expect(news.items).toEqual([expect.objectContaining({ kind: 'rescheduled', data: expect.objectContaining({ at: '2026-12-12T10:00:00.000Z' }), order: expect.objectContaining({ code: o.code, status: 'new' }) })]);
    expect(ok(await bot('GET', `/online/bot/orders/${o.code}`))).toMatchObject({ appointmentAt: '2026-12-12T10:00:00.000Z' });
    ok(await post(`/online-orders/${o.id}/status`, { to: 'confirmed' }));
    const again = ok<{ status: string; appointmentAt: string; events: { kind: string; data: { previousAt?: string } }[] }>(
      await post(`/online-orders/${o.id}/reschedule`, { at: '2026-12-13T09:00:00+07:00' }));
    expect(again).toMatchObject({ status: 'confirmed', appointmentAt: '2026-12-13T02:00:00.000Z' });
    expect(again.events.at(-1)!.data.previousAt).toBe('2026-12-12T10:00:00.000Z');
    expect(ok(await bot('GET', '/online/bot/customers/0900000114'))).toMatchObject({ bomCount: 0 });
  });

  it('T3 — đơn Đang giao / đã huỷ không hẹn lại (409); giờ sai dạng 400', async () => {
    const o = ok<{ id: string }>(await bot('POST', '/online/bot/orders', botOrder('FB-114-2', '0900000115')));
    expect((await post(`/online-orders/${o.id}/reschedule`, { at: 'mai 9h' })).statusCode).toBe(400);
    ok(await post(`/online-orders/${o.id}/status`, { to: 'shipping' }));
    expect((await post(`/online-orders/${o.id}/reschedule`, { at: '2026-12-12T17:00:00+07:00' })).statusCode).toBe(409);
    const c = ok<{ id: string }>(await bot('POST', '/online/bot/orders', botOrder('FB-114-3', '0900000116')));
    ok(await post(`/online-orders/${c.id}/cancel`, { kind: 'customer', reason: 'Không liên lạc được' }));
    expect((await post(`/online-orders/${c.id}/reschedule`, { at: '2026-12-12T17:00:00+07:00' })).statusCode).toBe(409);
    expect(ok(await get(`/online-orders/${c.id}`))).toMatchObject({ cancelKind: 'customer' });
  });
});
