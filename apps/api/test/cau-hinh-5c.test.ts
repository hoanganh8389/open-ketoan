// [2026-12-12 01:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c: cài đặt theo lõi — quyền đọc của staff, MCP đóng, khuôn lịch sử cũ, scope + scopeId (DOT-2 §5c)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_SETTINGS_ACTIONS } from '../src/modules/system/settings-groups.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx, staff: TestCtx;
const KEY = 'bizcity.kho.negative_stock';

beforeAll(async () => {
  ctx = await setupTenant();
  const email = 'nv-cau-hinh@ketoan.local';
  expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'nv', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
  const login = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } });
  staff = { ...ctx, token: login.json().data.token };
});
afterAll(async () => { await ctx.app.close(); });

describe('S046-5c — cài đặt đi action của lõi', () => {
  it('đủ sáu action; bốn action đọc gác catalog:read và không mở MCP / trợ lý; ghi và xem tác động giữ settings:write', () => {
    expect(APP_SETTINGS_ACTIONS.map((a) => [a.id, a.permission, a.expose.mcp, a.expose.ai])).toEqual([
      ['core.settings.values', 'catalog:read', false, 'deny'],
      ['core.settings.get', 'catalog:read', false, 'deny'],
      ['core.settings.history', 'catalog:read', false, 'deny'],
      ['core.settings.impact', 'settings:write', false, 'deny'],
      ['core.settings.set', 'settings:write', false, 'deny'],
      ['core.settings.overview', 'catalog:read', false, 'deny'],
    ]);
  });
  it('vai staff (chỉ catalog:read) vẫn đọc được giá trị, lịch sử, tổng quan như trước; không ghi, không xem tác động', async () => {
    for (const url of ['/api/v1/settings/values', `/api/v1/settings/values/${KEY}`, `/api/v1/settings/values/${KEY}/history`, '/api/v1/settings/overview']) {
      const r = await call(staff, 'GET', url);
      expect(r.status, `${url} ${JSON.stringify(r.body)}`).toBe(200);
    }
    expect((await call(staff, 'GET', `/api/v1/settings/values/${KEY}/impact`)).status).toBe(403);
    expect((await call(staff, 'PUT', `/api/v1/settings/values/${KEY}`, { value: 'block', reason: 'thử' })).status).toBe(403);
  });
  it('lịch sử trả cả `versions` (khuôn cũ) và `items` (lõi); đọc theo scope + scopeId; bậc lạ ⇒ 400', async () => {
    const h = (await call(ctx, 'GET', `/api/v1/settings/values/${KEY}/history`)).body.data;
    expect(h.key).toBe(KEY);
    expect(h.versions).toEqual(h.items);
    expect((await call(ctx, 'GET', `/api/v1/settings/values/${KEY}?scope=tenant`)).status).toBe(200);
    expect((await call(ctx, 'GET', `/api/v1/settings/values/${KEY}?scope=bac_la&scopeId=1`)).status).toBe(400);
  });
});
