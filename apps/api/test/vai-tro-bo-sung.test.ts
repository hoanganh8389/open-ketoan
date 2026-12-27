// [2026-11-06 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0074 → 0075 (W-13: 0073 / 0074 PHASE-026 đợt 2 / 3 giữ)
// [2026-11-06 01:35 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0075 → 0073 (chủ dự án chọn: ai merge trước lấy số trước, so-tiep-theo kiem; PHASE-026 đợt 2 / 3 đổi số khi merge)
// [2026-12-26 04:00 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-028 W1 (ADR-0027): vai trò bổ sung — một người nhiều vai trò, quyền hiệu lực là hợp các vai trò còn hiệu lực;
 * thu hồi có hiệu lực ngay; không tự gán; không leo thang quyền; lịch sử chỉ thêm (CSDL chặn xoá / sửa).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { ADMIN_ROLES, effectivePermissions, rolePermissions } from '@bizcity/platform/core/auth';
import { call, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let viewerId = '';
let viewerToken = '';
let ownerId = '';

async function login(email: string, password: string): Promise<string> {
  const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password } });
  return res.json().data.token as string;
}
// Màn xem kỳ kế toán: quyền ke-toan:period-read — thành viên (staff) không có, vị trí Kiểm soát nội bộ có.
const MAN_KY = '/api/v1/periods';
const TENANT = { type: 'tenant' } as const;
const gan = (role: string, extra: Record<string, unknown> = {}) =>
  call(ctx, 'POST', `/api/v1/users/${viewerId}/roles`, { role, scope: TENANT, confirmPassword: 'Test@123', ...extra });
const perms = async (): Promise<string[]> => (await asViewer('GET', '/api/v1/auth/me')).json().data.permissions;
const asViewer = (method: 'GET' | 'POST', url: string, payload?: unknown) =>
  ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${viewerToken}`, 'idempotency-key': `t-${Date.now()}-${Math.random()}` } });

beforeAll(async () => {
  ctx = await setupTenant();
  const created = await call(ctx, 'POST', '/api/v1/users', { email: 'vt@ketoan.local', fullName: 'Người xem', role: 'staff', password: 'Xem@12345' });
  viewerId = created.body.data.id;
  viewerToken = await login('vt@ketoan.local', 'Xem@12345');
  ownerId = (await call(ctx, 'GET', '/api/v1/users')).body.data.find((u: any) => u.role === 'owner').id;
});
afterAll(async () => {
  await ctx.app.close();
  await closeDb();
});

describe('Quyền hiệu lực nhiều vai trò (ADR-0027)', () => {
  it('owner thuộc ADMIN_ROLES; hợp quyền của hai vai trò chứa quyền của từng vai trò', () => {
    expect(ADMIN_ROLES.has('owner')).toBe(true);
    expect(ADMIN_ROLES.has('staff')).toBe(false);
    const staff = rolePermissions('staff');
    expect(staff.has('catalog:read')).toBe(true);
    expect(staff.has('documents:write')).toBe(false);
    const both = effectivePermissions(['staff', 'owner']);
    for (const p of staff) expect(both.has(p)).toBe(true);
    for (const p of rolePermissions('owner')) expect(both.has(p)).toBe(true);
    expect(both.has('documents:write')).toBe(true);
  });
});

describe('Gán / thu hồi vai trò bổ sung', () => {
  let assignmentId = '';
  // Lần gán vị trí nền lưu theo vai trò của đơn vị (tenantRoleId), cột role để trống.
  const vaiId = async (code: string) => String((await call(ctx, 'GET', '/api/v1/roles')).body.data.find((r: any) => (r.code ?? r.key) === code).id);

  it('chưa gán: thành viên (staff) không xem được kỳ kế toán (ke-toan:period-read)', async () => {
    expect((await asViewer('GET', MAN_KY)).statusCode).toBe(403);
    expect(await perms()).not.toContain('ke-toan:period-read');
  });

  it('giao vị trí Kiểm soát nội bộ → quyền có ngay trên vé cũ, không phải đăng nhập lại', async () => {
    const res = await gan(VI_TRI.kiemSoat, { reason: 'Hỗ trợ kiểm soát' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    assignmentId = res.body.data.id;
    const list = await call(ctx, 'GET', `/api/v1/users/${viewerId}/roles`);
    expect(list.body.data.primaryRole).toBe('staff');
    expect(list.body.data.assignments).toMatchObject([{ id: assignmentId, tenantRoleId: await vaiId(VI_TRI.kiemSoat), scopeType: 'tenant', purpose: 'operate', active: true }]);
    // Vé cũ của thành viên vẫn dùng được (không bị đăng xuất) và mang quyền mới ngay (cùng tiến trình: đệm đã xoá).
    expect(await perms()).toContain('ke-toan:period-read');
    expect((await asViewer('GET', MAN_KY)).statusCode).not.toBe(403);
  });

  // [2026-12-27 08:48 AM Nguyễn Văn Thủy] HT12-CHUAN — lõi gán trùng dòng đang mở là idempotent: trả lại lần gán cũ (created: false), không thêm dòng (đóng góp)
  it('gán trùng dòng đang mở → trả lại lần gán cũ, không thêm dòng', async () => {
    const lai = await gan(VI_TRI.kiemSoat, { reason: 'Gán lại' });
    expect(lai.status, JSON.stringify(lai.body)).toBeLessThan(300);
    expect(lai.body.data).toMatchObject({ id: assignmentId, created: false });
    const id = await vaiId(VI_TRI.kiemSoat);
    expect((await call(ctx, 'GET', `/api/v1/users/${viewerId}/roles`)).body.data.assignments.filter((a: any) => a.active && a.tenantRoleId === id)).toHaveLength(1);
  });

  it('không tự gán cho chính mình', async () => {
    expect((await call(ctx, 'POST', `/api/v1/users/${ownerId}/roles`, { role: VI_TRI.thuKho, scope: TENANT, confirmPassword: 'Test@123', reason: 'Tự gán' })).status).toBe(403);
  });

  it('lý do thiếu, hạn trước ngày bắt đầu → 400', async () => {
    expect((await gan(VI_TRI.thuKho)).status).toBe(400);
    expect((await gan(VI_TRI.thuKho, { reason: 'Có hạn', validFrom: '2030-01-10', validTo: '2030-01-01' })).status).toBe(400);
  });

  it('vai trò bổ sung chưa tới ngày hiệu lực thì chưa cấp quyền', async () => {
    const res = await gan(VI_TRI.thuKho, { reason: 'Bắt đầu năm sau', validFrom: '2099-01-01' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const list = (await call(ctx, 'GET', `/api/v1/users/${viewerId}/roles`)).body.data.assignments;
    const tk = await vaiId(VI_TRI.thuKho);
    expect(list.find((a: any) => a.tenantRoleId === tk).active).toBe(false);
  });

  it('thu hồi cần lý do; thu hồi xong dòng còn trong lịch sử, không thu hồi hai lần', async () => {
    expect((await call(ctx, 'POST', `/api/v1/users/${viewerId}/roles/${assignmentId}/revoke`, {})).status).toBe(400);
    const res = await call(ctx, 'POST', `/api/v1/users/${viewerId}/roles/${assignmentId}/revoke`, { reason: 'Xong việc kiểm soát' });
    expect(res.status).toBe(200);
    const row = (await call(ctx, 'GET', `/api/v1/users/${viewerId}/roles`)).body.data.assignments.find((a: any) => a.id === assignmentId);
    expect(row).toMatchObject({ active: false, revokeReason: 'Xong việc kiểm soát' });
    // [2026-12-10 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): thu hồi đi core.roles.revoke — lần hai không lỗi, trả lại dòng đã thu hồi kèm alreadyRevoked (trước: 409)
    const lanHai = await call(ctx, 'POST', `/api/v1/users/${viewerId}/roles/${assignmentId}/revoke`, { reason: 'Lần hai' });
    expect(lanHai.status).toBe(200);
    expect(lanHai.body.data.alreadyRevoked).toBe(true);
    // Thu hồi có hiệu lực ngay trên vé cũ.
    expect(await perms()).not.toContain('ke-toan:period-read');
    expect((await asViewer('GET', MAN_KY)).statusCode).toBe(403);
  });

  it('thành viên không gán được vai trò cho người khác (thiếu users:write)', async () => {
    const res = await asViewer('POST', `/api/v1/users/${ownerId}/roles`, { role: VI_TRI.kiemSoat, scope: TENANT, reason: 'Leo thang' });
    expect(res.statusCode).toBe(403);
  });
});

describe('Quyền hiệu lực qua vé đăng nhập', () => {
  it('giao vị trí Kế toán trưởng → có documents:write; thu hồi → mất ngay; vai trò chính không đổi', async () => {
    expect(await perms()).not.toContain('documents:write');
    const a = await gan(VI_TRI.keToanTruong, { reason: 'Thay kế toán trưởng nghỉ phép' });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(await perms()).toEqual(expect.arrayContaining(['documents:write', 'periods:lock']));
    expect((await asViewer('GET', '/api/v1/auth/me')).json().data.role).toBe('staff');
    const r = await call(ctx, 'POST', `/api/v1/users/${viewerId}/roles/${a.body.data.id}/revoke`, { reason: 'Kế toán trưởng đã về' });
    expect(r.status).toBe(200);
    expect(await perms()).not.toContain('documents:write');
  });
});

describe('Bất biến ở CSDL (0073)', () => {
  it('không xoá, không sửa dòng gán; không sửa dòng đã thu hồi', async () => {
    const { rows } = await sql<{ id: string; revoked_at: Date | null }>`SELECT id, revoked_at FROM user_role_assignments WHERE user_id = ${viewerId} ORDER BY id`.execute(db);
    const open = rows.find((r) => !r.revoked_at)!;
    const done = rows.find((r) => r.revoked_at)!;
    await expect(sql`DELETE FROM user_role_assignments WHERE id = ${open.id}`.execute(db)).rejects.toThrow(/chỉ thêm/);
    await expect(sql`UPDATE user_role_assignments SET role = 'owner' WHERE id = ${open.id}`.execute(db)).rejects.toThrow(/chỉ thêm/);
    await expect(sql`UPDATE user_role_assignments SET revoke_reason = 'đổi lý do', revoked_at = now(), revoked_by = 'x' WHERE id = ${done.id}`.execute(db)).rejects.toThrow(/đã thu hồi/);
  });
});
