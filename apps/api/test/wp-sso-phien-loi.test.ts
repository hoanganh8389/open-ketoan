// [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: vé SSO của trang quản trị cấp phiên lõi (lõi open-silk beta.20, issueExternalSession)
/**
 * - POST /auth/wp-sso có refreshTransport ⇒ phiên lõi: accessToken (có ssn) + vé làm mới; dòng user_sessions có granted_perms.
 * - Quyền của phiên = đúng danh sách vé gửi (không theo vai trò viewer); làm mới giữ nguyên danh sách đó.
 * - Đăng xuất thu hồi phiên vào bằng SSO (vé truy cập + vé làm mới hết dùng) — lý do của S045-23.
 * - refreshTransport 'cookie' ⇒ vé làm mới ở cookie bizcity_rt, không ở thân.
 * - Khuôn cũ (không refreshTransport) vẫn chạy, kèm Deprecation: true; vé sai chữ ký ⇒ 401 ở cả hai đường.
 */
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';

const SECRET = 'kiem-thu-wp-sso-phien-loi-0123456789';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const e = env as { WP_SSO_SECRET: string; WP_SSO_REQUIRE_SUB: string; WP_SSO_AUD: string };

function ticket(claims: Record<string, unknown>, secret = SECRET): string {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', secret).update(body).digest())}`;
}
const payload = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString('utf8'));

let ctx: TestCtx;
let old = { secret: '', require: '', aud: '' };
beforeAll(async () => {
  ctx = await setupTenant();
  old = { secret: e.WP_SSO_SECRET, require: e.WP_SSO_REQUIRE_SUB, aud: e.WP_SSO_AUD };
  e.WP_SSO_SECRET = SECRET;
  e.WP_SSO_REQUIRE_SUB = '0';
  e.WP_SSO_AUD = 'open-ketoan';
});
afterAll(async () => {
  e.WP_SSO_SECRET = old.secret;
  e.WP_SSO_REQUIRE_SUB = old.require;
  e.WP_SSO_AUD = old.aud;
  await ctx?.app.close();
});

const sso = (body: Record<string, unknown>) => ctx.app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: body });
const me = (token: string) => ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${token}` } });
const ve = (email: string, perms: string[]) => ticket({ sub: `wp:${Math.floor(Math.random() * 1e9)}`, email, name: 'Người SSO', tenant: ctx.tenantCode, aud: 'open-ketoan', perms });

describe('S045-23 — vé SSO cấp phiên lõi', () => {
  it('khuôn cũ còn chạy một bản, có Deprecation, vé không có ssn', async () => {
    const res = await sso({ ticket: ve('sso-cu@example.test', ['documents:read']) });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers.deprecation).toBe('true');
    const d = res.json().data;
    expect(typeof d.token).toBe('string');
    expect(payload(d.token).ssn).toBeUndefined();
  });

  it('phiên lõi (body): accessToken có ssn + perms, dòng user_sessions có granted_perms; quyền đúng vé; làm mới giữ quyền; đăng xuất thu hồi', async () => {
    const res = await sso({ ticket: ve('sso-loi@example.test', ['documents:read', 'documents:read']), refreshTransport: 'body' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers.deprecation).toBeUndefined();
    const d = res.json().data;
    expect(d.token).toBeUndefined();
    expect(typeof d.refreshToken).toBe('string');
    const p = payload(d.accessToken);
    expect(p.ssn).toBeTruthy();
    expect(p.perms).toEqual(['documents:read']);
    const row = await db.selectFrom('user_sessions' as never).select(['granted_perms' as never]).where('id' as never, '=', p.ssn as never).executeTakeFirst() as { granted_perms: string[] } | undefined;
    expect(row?.granted_perms).toEqual(['documents:read']);

    const m = await me(d.accessToken);
    expect(m.statusCode, m.body).toBe(200);
    expect(m.json().data.permissions).toContain('documents:read');
    expect(m.json().data.permissions).not.toContain('settings:write');

    const ref = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: d.refreshToken, refreshTransport: 'body' } });
    expect(ref.statusCode, ref.body).toBe(200);
    const d2 = ref.json().data;
    expect(payload(d2.accessToken).perms).toEqual(['documents:read']);

    const out = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { authorization: `Bearer ${d2.accessToken}` }, payload: {} });
    expect(out.statusCode, out.body).toBe(200);
    expect((await me(d2.accessToken)).statusCode, 'vé truy cập của phiên SSO đã đăng xuất').toBe(401);
    const again = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: d2.refreshToken, refreshTransport: 'body' } });
    expect(again.statusCode).toBe(401);
  });

  it('phiên lõi (cookie): vé làm mới ở cookie bizcity_rt HttpOnly, không ở thân', async () => {
    const res = await sso({ ticket: ve('sso-cookie@example.test', ['documents:read']), refreshTransport: 'cookie' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().data.refreshToken).toBeUndefined();
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('bizcity_rt='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('vé sai chữ ký ⇒ 401 ở cả hai đường, không mở phiên', async () => {
    const bad = ticket({ email: 'sso-sai@example.test', tenant: ctx.tenantCode, aud: 'open-ketoan', perms: [] }, 'khoa-khac-0123456789-khoa-khac');
    expect((await sso({ ticket: bad })).statusCode).toBe(401);
    expect((await sso({ ticket: bad, refreshTransport: 'body' })).statusCode).toBe(401);
  });
});
