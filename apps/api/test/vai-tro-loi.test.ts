// [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): vai trò theo lõi trên đường cũ, khuôn cũ còn một bản
/**
 * - Vai cũ (mã không tiền tố r-) trỏ được bằng mã qua core.roles.get / update; thêm / gỡ luật trong update.
 * - Tạo vai mã r-<slug> ⇒ core.roles.create; gán / thu hồi theo lõi.
 * - Khuôn cũ (trỏ bằng số, tạo mã không tiền tố, gán có tenantRoleId) còn chạy, kèm Deprecation: true.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

const send = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: Record<string, unknown>) =>
  ctx.app.inject({ method, url, headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `vai-loi-${randomUUID()}` }) }, ...(payload ? { payload } : {}) });

describe('S046-5d-2c — vai trò theo lõi', () => {
  it('vai cũ: tạo khuôn cũ (Deprecation), đọc / thêm / gỡ luật theo mã qua lõi', async () => {
    const cr = await send('POST', '/api/v1/roles', { code: 'thu_kho_cu', label: 'Thủ kho (cũ)', kind: 'job', baseRole: 'staff', reason: 'Lập vai thử' });
    expect(cr.statusCode, cr.body).toBe(201);
    expect(cr.headers.deprecation).toBe('true');
    const id = String(cr.json().data.id);

    const old = await send('GET', `/api/v1/roles/${id}`);
    expect(old.statusCode, old.body).toBe(200);
    expect(old.headers.deprecation).toBe('true');

    const get = await send('GET', '/api/v1/roles/thu_kho_cu');
    expect(get.statusCode, get.body).toBe(200);
    expect(get.headers.deprecation).toBeUndefined();
    expect(get.json().data).toMatchObject({ key: 'thu_kho_cu', label: 'Thủ kho (cũ)' });

    const add = await send('PATCH', '/api/v1/roles/thu_kho_cu', { addRules: [{ permission: 'catalog:write', effect: 'allow' }], reason: 'Thêm luật' });
    expect(add.statusCode, add.body).toBe(200);
    const rules = (await send('GET', '/api/v1/roles/thu_kho_cu')).json().data.rules as { id: string; permission: string; effect: string }[];
    const rule = rules.find((r) => r.permission === 'catalog:write');
    expect(rule, JSON.stringify(rules)).toBeDefined();

    const rm = await send('PATCH', '/api/v1/roles/thu_kho_cu', { removeRules: [{ ruleId: rule!.id, reason: 'Gỡ luật thử' }], reason: 'Gỡ luật' });
    expect(rm.statusCode, rm.body).toBe(200);

    const off = await send('PATCH', `/api/v1/roles/${id}`, { isActive: false, version: (await send('GET', `/api/v1/roles/${id}`)).json().data.version, reason: 'Tắt vai' });
    expect(off.statusCode, off.body).toBe(200);
    expect(off.headers.deprecation).toBe('true');
  });

  it('vai mới r-<slug> theo lõi; gán / thu hồi theo lõi; gán khuôn cũ còn chạy', async () => {
    const cr = await send('POST', '/api/v1/roles', { code: 'r-thu-quy', label: 'Thủ quỹ', kind: 'job', baseRole: 'staff', reason: 'Lập vai theo lõi' });
    expect(cr.statusCode, cr.body).toBe(201);
    expect(cr.headers.deprecation).toBeUndefined();
    expect(cr.json().data).toMatchObject({ key: 'r-thu-quy' });

    const email = `vai-${Date.now()}@ketoan.local`;
    const user = await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Người gán vai', role: 'staff', password: 'Nguoi@Vai-2026' });
    expect(user.status).toBe(201);
    const uid = String(user.body.data.id);

    const as = await send('POST', `/api/v1/users/${uid}/roles`, { role: 'r-thu-quy', reason: 'Gán vai theo lõi' });
    expect(as.statusCode, as.body).toBe(201);
    expect(as.headers.deprecation).toBeUndefined();
    const assignmentId = String(as.json().data.assignment?.id ?? as.json().data.id);

    const rv = await send('POST', `/api/v1/users/${uid}/roles/${assignmentId}/revoke`, { reason: 'Thu hồi thử' });
    expect(rv.statusCode, rv.body).toBe(200);

    const roleId = String((await call(ctx, 'GET', '/api/v1/roles')).body.data.find((r: { code: string }) => r.code === 'r-thu-quy')?.id);
    const old = await send('POST', `/api/v1/users/${uid}/roles`, { tenantRoleId: roleId, reason: 'Gán khuôn cũ' });
    expect(old.statusCode, old.body).toBe(201);
    expect(old.headers.deprecation).toBe('true');
  });

  // [2026-12-10 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c)
  it('gán theo lõi: phạm vi phải thuộc đơn vị (bộ kiểm của app); vai mã cũ gán được; thu hồi hai lần không lỗi', async () => {
    const email = `pham-vi-${Date.now()}@ketoan.local`;
    const uid = String((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Người phạm vi', role: 'staff', password: 'Nguoi@PhamVi-2026' })).body.data.id);
    const la = await send('POST', `/api/v1/users/${uid}/roles`, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'branch', id: '999999999' }, reason: 'Chi nhánh lạ' });
    expect(la.statusCode, la.body).toBe(404);
    const kho = await send('POST', `/api/v1/users/${uid}/roles`, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'warehouse', id: '999999999' }, reason: 'Kho lạ' });
    expect(kho.statusCode, kho.body).toBe(404);

    expect((await send('POST', '/api/v1/roles', { code: 'dem_kho_cu', label: 'Đếm kho (cũ)', kind: 'job', baseRole: 'staff', reason: 'Lập vai cũ' })).statusCode).toBe(201);
    const as = await send('POST', `/api/v1/users/${uid}/roles`, { role: 'dem_kho_cu', scope: { type: 'tenant' }, reason: 'Gán vai mã cũ' });
    expect(as.statusCode, as.body).toBe(201);
    const aid = String(as.json().data.id);
    const r1 = await send('POST', `/api/v1/users/${uid}/roles/${aid}/revoke`, { reason: 'Thu hồi lần một' });
    expect(r1.statusCode, r1.body).toBe(200);
    const r2 = await send('POST', `/api/v1/users/${uid}/roles/${aid}/revoke`, { reason: 'Thu hồi lần hai' });
    expect(r2.statusCode, r2.body).toBe(200);
    expect(r2.json().data.alreadyRevoked).toBe(true);
  });

  it('đường mới của lõi: danh mục quyền, lịch sử', async () => {
    expect((await send('GET', '/api/v1/roles/permissions')).statusCode).toBe(200);
    expect((await send('GET', '/api/v1/roles/history')).statusCode).toBe(200);
  });
});
