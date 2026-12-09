// [2026-12-09 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5b: thông báo dùng action của lõi (core.notify.mine / read), mã cũ là bí danh; hành vi theo Q046-11
/**
 * Chuông thông báo sau S046-5b:
 *   - cùng đường, cùng khuôn ra: GET /api/v1/notifications → { items, unread }; POST …/read → { marked };
 *   - mã chính là của lõi, mã cũ (core.notification.list / read) tra ra đúng action đó (bí danh);
 *   - Q046-11: khoá API không có hộp thư ⇒ 403; tối đa 100 mã mỗi lần đánh dấu; mở cho MCP.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@bizcity/platform/db/client';
import { sendNotification } from '@bizcity/platform/core/notify';
import { findAction } from '@bizcity/platform/core/actions';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

describe('S046-5b — thông báo theo lõi', () => {
  it('mã lõi là mã chính; mã cũ là bí danh, mở MCP', () => {
    for (const [cu, moi] of [['core.notification.list', 'core.notify.mine'], ['core.notification.read', 'core.notify.read']] as const) {
      const a = findAction(cu);
      expect(a?.id, `${cu} ⇒ ${moi}`).toBe(moi);
      expect(a?.expose.mcp).toBe(true);
    }
  });

  it('người dùng: thấy thông báo theo quyền, đánh dấu đã đọc, số chưa đọc về 0', async () => {
    const t = await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow();
    await db.transaction().execute((trx) => sendNotification(trx, String(t.id), 'kiem-thu', { to: { permission: 'documents:read' }, title: 'Thông báo kiểm thử', link: '/app' }));
    const list = await call(ctx, 'GET', '/api/v1/notifications');
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    const mine = list.body.data.items.filter((i: { source: string }) => i.source === 'kiem-thu');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: 'Thông báo kiểm thử', link: '/app', read: false });
    const r = await call(ctx, 'POST', '/api/v1/notifications/read', { ids: [mine[0].id] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.marked).toBe(1);
    expect((await call(ctx, 'GET', '/api/v1/notifications')).body.data.unread).toBe(0);
  });

  it('Q046-11: quá 100 mã một lần ⇒ từ chối (VALIDATION)', async () => {
    const ids = Array.from({ length: 101 }, (_, i) => String(i + 1));
    const r = await call(ctx, 'POST', '/api/v1/notifications/read', { ids });
    expect(r.status).toBe(400);
  });

  it('Q046-11: khoá API không có hộp thư ⇒ 403', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/notifications', headers: { 'x-api-key': ctx.apiKey } });
    expect(res.statusCode, res.body).toBe(403);
  });
});
