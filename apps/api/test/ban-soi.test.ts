/**
 * [2026-12-09 07:49 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — Bàn soi gắn trên đường cũ (buildApp), docs/core/07-ban-soi.md bước 2:
 *   - không phiên ⇒ 401; chủ đơn vị (devtools:read) ⇒ 200, Bàn soi tắt vẫn 200 + enabled:false (test chạy NODE_ENV=test ⇒ tắt);
 *   - các route đọc trace / links / caches có; action GHI core.inspect.sample KHÔNG gắn (giống createServer của lõi, AT-26).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const T = '/api/v1/system/inspect/traces';
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); });

describe('Bàn soi trên đường buildApp', () => {
  it('không phiên ⇒ 401', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: T })).statusCode).toBe(401);
  });
  it('chủ đơn vị ⇒ 200; test chạy NODE_ENV=test nên Bàn soi tắt ⇒ enabled:false, không lỗi', async () => {
    const r = await call(ctx, 'GET', `${T}?limit=5`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.enabled).toBe(false);
  });
  it('route đọc đủ; action ghi lấy mẫu không gắn', async () => {
    expect((await call(ctx, 'GET', '/api/v1/system/inspect/caches')).status).toBe(200);
    const tid = 'df9de1e0a1b2c3d4e5f60718293a4b5c';
    expect((await call(ctx, 'GET', `${T}/${tid}`)).status).not.toBe(404);
    expect((await call(ctx, 'GET', `${T}/${tid}/links`)).status).not.toBe(404);
    expect((await call(ctx, 'POST', '/api/v1/system/inspect/sample', { off: true })).status).toBe(404);
  });
});
