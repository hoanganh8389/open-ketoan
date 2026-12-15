// [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): người dùng theo lõi trên đường cũ, khuôn cũ còn một bản
/**
 * - POST /users không có password ⇒ core.users.create: mật khẩu tạm trả một lần, đòi xác thực lại (confirmPassword).
 * - Người có mật khẩu tạm: luồng lõi đăng nhập được với mustChangePassword, bị cổng lõi chặn tới khi đổi; khuôn cũ bị từ chối.
 * - PATCH chỉ fullName ⇒ core.users.update; khoá / mở khoá / đặt lại mật khẩu đi action lõi.
 * - Khuôn cũ POST (có password) / PATCH (có isActive) còn chạy, kèm Deprecation: true.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const PASS = 'Test@123';
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

let n = 0;
const send = (method: 'POST' | 'PATCH', url: string, payload: Record<string, unknown>, token = ctx.token) =>
  ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `nd-loi-${Date.now()}-${n++}` }, payload });
const login = (email: string, password: string, body: Record<string, unknown> = {}) =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password, ...body } });

describe('S046-5d-2b — người dùng theo lõi', () => {
  it('tạo theo lõi: thiếu xác thực lại ⇒ 403; có ⇒ mật khẩu tạm một lần, id phẳng cho bản cũ', async () => {
    const email = `tam-${Date.now()}@ketoan.local`;
    const no = await send('POST', '/api/v1/users', { email, fullName: 'Người tạm', role: 'viewer' });
    expect(no.statusCode, no.body).toBe(403);
    expect(no.json().error.details.reason).toBe('AUTH_STEP_UP_REQUIRED');

    const cr = await send('POST', '/api/v1/users', { email, fullName: 'Người tạm', role: 'viewer', confirmPassword: PASS });
    expect(cr.statusCode, cr.body).toBe(201);
    expect(cr.headers.deprecation).toBeUndefined();
    const d = cr.json().data;
    expect(d.user).toMatchObject({ email, status: 'must_change_password' });
    expect(d.id).toBe(d.user.id);
    expect(typeof d.temporaryPassword).toBe('string');

    // khuôn cũ không cấp vé cho người còn mật khẩu tạm
    const old = await login(email, d.temporaryPassword);
    expect(old.statusCode, old.body).toBe(403);
    expect(old.json().error.details.reason).toBe('AUTH_PASSWORD_CHANGE_REQUIRED');

    // luồng lõi: đăng nhập được, phải đổi mật khẩu trước khi làm việc khác
    const li = await login(email, d.temporaryPassword, { refreshTransport: 'body' });
    expect(li.statusCode, li.body).toBe(200);
    const s = li.json().data;
    expect(s.mustChangePassword).toBe(true);
    const blocked = await ctx.app.inject({ method: 'GET', url: '/api/v1/users', headers: { authorization: `Bearer ${s.accessToken}` } });
    expect(blocked.statusCode).toBe(403);
    const NEW = 'Da@Doi-Mat-Khau-2026';
    const ch = await send('POST', '/api/v1/auth/change-password', { currentPassword: d.temporaryPassword, newPassword: NEW, refreshTransport: 'body' }, s.accessToken);
    expect(ch.statusCode, ch.body).toBe(200);
    const again = await login(email, NEW);
    expect(again.statusCode, 'đã đổi ⇒ khuôn cũ đăng nhập được').toBe(200);
  });

  it('khuôn cũ: POST có password, PATCH có isActive vẫn chạy và có Deprecation', async () => {
    const email = `cu-${Date.now()}@ketoan.local`;
    const cr = await send('POST', '/api/v1/users', { email, fullName: 'Người cũ', role: 'viewer', password: 'Nguoi@Cu-2026' });
    expect(cr.statusCode, cr.body).toBe(201);
    expect(cr.headers.deprecation).toBe('true');
    const id = cr.json().data.id;
    const off = await send('PATCH', `/api/v1/users/${id}`, { isActive: false });
    expect(off.statusCode, off.body).toBe(200);
    expect(off.headers.deprecation).toBe('true');
    expect((await login(email, 'Nguoi@Cu-2026')).statusCode).toBe(401);
  });

  it('sửa theo lõi, khoá / mở khoá, đặt lại mật khẩu tạm', async () => {
    const email = `sua-${Date.now()}@ketoan.local`;
    const id = (await send('POST', '/api/v1/users', { email, fullName: 'Người sửa', role: 'viewer', password: 'Nguoi@Sua-2026' })).json().data.id;

    const up = await send('PATCH', `/api/v1/users/${id}`, { fullName: 'Tên mới' });
    expect(up.statusCode, up.body).toBe(200);
    expect(up.headers.deprecation).toBeUndefined();
    expect(up.json().data).toMatchObject({ id, user: { fullName: 'Tên mới' } });

    const lock = await send('POST', `/api/v1/users/${id}/lock`, { reason: 'Nghỉ việc', confirmPassword: PASS });
    expect(lock.statusCode, lock.body).toBe(200);
    expect((await login(email, 'Nguoi@Sua-2026')).statusCode).toBe(401);
    const unlock = await send('POST', `/api/v1/users/${id}/unlock`, { reason: 'Đi làm lại' });
    expect(unlock.statusCode, unlock.body).toBe(200);
    expect((await login(email, 'Nguoi@Sua-2026')).statusCode).toBe(200);

    const reset = await send('POST', `/api/v1/users/${id}/reset-password`, { mode: 'temporary', confirmPassword: PASS });
    expect(reset.statusCode, reset.body).toBe(200);
    const r = reset.json().data;
    expect(r).toMatchObject({ mode: 'temporary', mustChangePassword: true });
    expect((await login(email, r.temporaryPassword)).statusCode, 'mật khẩu tạm ⇒ khuôn cũ từ chối').toBe(403);
  });
});
