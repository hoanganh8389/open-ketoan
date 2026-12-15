// [2026-12-10 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): đăng nhập theo lõi trên đường cũ, khuôn cũ còn một bản
/**
 * - /auth/login có refreshTransport ⇒ core.auth.login: accessToken + vé làm mới; làm mới được; đăng xuất thu hồi vé làm mới.
 * - refreshTransport 'cookie' ⇒ Set-Cookie bizcity_rt HttpOnly, không có vé làm mới trong thân.
 * - /auth/me: khuôn lõi + ba trường phẳng cũ; khoá API ⇒ 403 như trước.
 * - /auth/change-password có refreshTransport ⇒ core.auth.change-password, vé cũ không còn đăng nhập được bằng mật khẩu cũ.
 * - Khuôn cũ (không có refreshTransport) vẫn chạy, kèm Deprecation: true.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const EMAIL = 'tester@ketoan.local';
const PASS = 'Test@123';
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

const login = (body: Record<string, unknown>) => ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: EMAIL, password: PASS, ...body } });

describe('S046-5d-2a — đăng nhập theo lõi', () => {
  it('khuôn cũ còn chạy một bản, có Deprecation', async () => {
    const res = await login({});
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers.deprecation).toBe('true');
    expect(typeof res.json().data.token).toBe('string');
  });

  it('luồng lõi (body): accessToken + vé làm mới; làm mới; đăng xuất thu hồi', async () => {
    const res = await login({ refreshTransport: 'body' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers.deprecation).toBeUndefined();
    const d = res.json().data;
    expect(d).toMatchObject({ user: { email: EMAIL }, mustChangePassword: false });
    expect(typeof d.accessToken).toBe('string');
    expect(typeof d.refreshToken).toBe('string');
    expect(d.token).toBeUndefined();

    const me = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${d.accessToken}` } });
    expect(me.statusCode, me.body).toBe(200);

    const ref = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: d.refreshToken, refreshTransport: 'body' } });
    expect(ref.statusCode, ref.body).toBe(200);
    const d2 = ref.json().data;
    expect(d2.refreshToken).not.toBe(d.refreshToken);

    const out = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { authorization: `Bearer ${d2.accessToken}` }, payload: {} });
    expect(out.statusCode, out.body).toBe(200);
    const again = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: d2.refreshToken, refreshTransport: 'body' } });
    expect(again.statusCode).toBe(401);
    const meAfter = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${d2.accessToken}` } });
    expect(meAfter.statusCode, 'vé truy cập của phiên đã đăng xuất').toBe(401);
  });

  it('luồng lõi (cookie): vé làm mới ở cookie bizcity_rt HttpOnly, không ở thân', async () => {
    const res = await login({ refreshTransport: 'cookie' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().data.refreshToken).toBeUndefined();
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('bizcity_rt='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('/auth/me: khuôn lõi + trường phẳng cũ; khoá API ⇒ 403', async () => {
    const me = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${ctx.token}` } });
    expect(me.statusCode, me.body).toBe(200);
    const d = me.json().data;
    expect(d).toMatchObject({ email: EMAIL, user: { email: EMAIL }, tenant: { code: ctx.tenantCode } });
    expect(d.id).toBe(d.user.id);
    expect(typeof d.fullName).toBe('string');
    expect(Array.isArray(d.permissions)).toBe(true);
    const key = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { 'x-api-key': ctx.apiKey } });
    expect(key.statusCode).toBe(403);
  });

  it('người dùng tạo qua /users (mật khẩu do quản trị đặt) đăng nhập được theo luồng lõi — password_set_at có', async () => {
    const email = `moi-${Date.now()}@ketoan.local`;
    const cr = await ctx.app.inject({ method: 'POST', url: '/api/v1/users', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `tao-${email}` }, payload: { email, fullName: 'Người mới', role: 'viewer', password: 'Nguoi@Moi-2026' } });
    expect(cr.statusCode, cr.body).toBe(201);
    const li = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Nguoi@Moi-2026', refreshTransport: 'body' } });
    expect(li.statusCode, li.body).toBe(200);
  });

  it('đổi mật khẩu theo lõi: khuôn lõi, mật khẩu cũ hết dùng', async () => {
    const first = (await login({ refreshTransport: 'body' })).json().data;
    const NEW = 'Moi@Kiem-thu-2026';
    const ch = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: { authorization: `Bearer ${first.accessToken}` }, payload: { currentPassword: PASS, newPassword: NEW, refreshTransport: 'body' } });
    expect(ch.statusCode, ch.body).toBe(200);
    expect(typeof ch.json().data.accessToken).toBe('string');
    expect((await login({ refreshTransport: 'body' })).statusCode).toBe(401);
    const back = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: EMAIL, password: NEW, refreshTransport: 'body' } });
    expect(back.statusCode, back.body).toBe(200);
  });
});
