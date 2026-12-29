/**
 * PHASE-044 — NT-NS-017: chức vụ đồng bộ từ vai trò vị trí công việc; hồ sơ có chức vụ, nơi làm việc, email đăng nhập; cấp tài khoản qua lệnh của lõi.
 * Trên CSDL test, dữ liệu giả: vùng VUNG-T (cấp Vùng) gồm cửa hàng CN01, CN02T (cấp Cửa hàng); vai r-ban-hang, r-truong-vung (loại job), r-dac-quyen (privilege).
 * Kiểm: đồng bộ chỉ lấy vai job, cần users:write; nơi làm việc sai số đơn vị / mã không có → chặn; người không có users:write lưu → Chờ cấp, không
 * ghi được kết quả cấp; luồng màn thật: tạo người dùng (mật khẩu tạm), gán vai theo chi nhánh của lõi, ghi về hồ sơ → Đã cấp; đổi nơi làm việc → Chờ cấp.
 * Nghỉ việc: duyệt → Chờ thu hồi, khoá từ ngày sau ngày làm việc cuối; hiện ở Việc cần làm của người có users:write; thu hồi mọi vai + khoá ở lõi rồi
 * ghi → Đã khoá, mã nhân viên và user_id giữ nguyên; ngừng dùng hồ sơ chưa có người dùng → bỏ email nháp; dùng lại → Chờ cấp, mở khoá người dùng cũ.
 */
// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: test nghỉ việc thu hồi quyền, khoá tài khoản (đóng góp)
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: test chức vụ, nơi làm việc, cấp tài khoản theo chức vụ (đóng góp)
// [2026-12-26 04:52 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PASS = 'Test@123';

type Res = { statusCode: number; body: string; json: () => { data: any } };
type Emp = Record<string, any>;

describe.skipIf(!HAS)('PHASE-044 — chức vụ, nơi làm việc, cấp tài khoản theo chức vụ', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const branchId: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-chuc-vu-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data; };
  const positions = async () => (ok(await req(ctx, 'GET', `${M}/chuc-vu`)).items as any[]);
  const pos = async (key: string) => (await positions()).find((p) => p.roleKey === key);
  const emp = async (id: string): Promise<Emp> => ok(await req(ctx, 'GET', `${M}/nhan-vien/${id}`));

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-chuc-vu', trx as never); });
    app = await buildApp();
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-chuc-vu@ketoan.local', fullName: 'Kế toán', role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.keToanLuong)).status).toBeLessThan(300); // hồ sơ nhân viên, không users:write
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'kt-chuc-vu@ketoan.local', password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    kt = { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
    // Cơ cấu thử: VUNG-T (Vùng) ⊃ CN01, CN02T (Cửa hàng)
    for (const [code, name] of [['VUNG-T', 'Vùng thử'], ['CN02T', 'Cửa hàng thử 02']]) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name })).status).toBe(201);
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`UPDATE branches SET level_label = 'Vùng' WHERE tenant_id = ${tenantId} AND code = 'VUNG-T'`.execute(trx);
      await sql`UPDATE branches SET level_label = 'Cửa hàng', unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'VUNG-T')
        WHERE tenant_id = ${tenantId} AND code IN ('CN01', 'CN02T')`.execute(trx);
    });
    for (const b of ok(await req(ctx, 'GET', '/api/v1/branches')) as { id: string; code: string }[]) branchId[b.code] = String(b.id);
    for (const [code, label, kind] of [['r-ban-hang', 'Nhân viên bán hàng', 'job'], ['r-truong-vung', 'Giám đốc vùng', 'job'], ['r-dac-quyen', 'Đặc quyền thử', 'privilege']]) {
      ok(await req(ctx, 'POST', '/api/v1/roles', { code, label, kind, ...(kind === 'job' ? { baseRole: 'staff' } : {}), reason: 'Lập vai thử' }));
    }
    for (const code of ['NV801', 'NV802']) {
      ok(await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` }));
      ok(await req(ctx, 'POST', `${M}/nhan-vien`, { code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] }));
    }
  });

  /** Màn NSU09: đọc vai của lõi bằng phiên người dùng rồi gửi về module. */
  const dongBo = async (who: TestCtx) => {
    const roles = (ok(await req(ctx, 'GET', '/api/v1/roles')) as any[]).map((r) => ({ key: r.code ?? r.key, label: r.label, kind: r.kind, isActive: r.isActive !== false }));
    return req(who, 'POST', `${M}/chuc-vu/dong-bo`, { roles });
  };
  const empId = async (code: string) => ((ok(await req(ctx, 'GET', `${M}/nhan-vien`)).items as any[]).find((e) => e.code === code)!.id as string);

  it('đồng bộ: chỉ vai loại job thành chức vụ; người không có users:write → 403; khai cấp + cách chọn; đồng bộ lại giữ cấp đã khai', async () => {
    expect((await dongBo(kt)).statusCode).toBe(403);
    // Vai trò nền (vitri_…) cũng là vai loại job của đơn vị ⇒ cũng thành chức vụ.
    const nen = (ok(await req(ctx, 'GET', '/api/v1/roles')) as any[]).filter((x) => String(x.code ?? x.key).startsWith('vitri_')).length;
    expect(nen).toBeGreaterThan(0);
    const r = ok(await dongBo(ctx));
    expect([r.created, r.updated]).toEqual([nen + 2, 0]);
    expect((await positions()).map((p) => p.roleKey).filter((k) => !k.startsWith('vitri_')).sort()).toEqual(['r-ban-hang', 'r-truong-vung']);
    const bh = await pos('r-ban-hang');
    ok(await req(ctx, 'POST', `${M}/chuc-vu`, { id: bh.id, rowVersion: bh.rowVersion, scopeLevel: 'Cửa hàng', scopeMode: 'one', isActive: true }));
    const tv = await pos('r-truong-vung');
    ok(await req(ctx, 'POST', `${M}/chuc-vu`, { id: tv.id, rowVersion: tv.rowVersion, scopeLevel: 'Vùng', scopeMode: 'subtree', isActive: true }));
    const again = ok(await dongBo(ctx));
    expect([again.created, again.updated, again.unchanged]).toEqual([0, 0, nen + 2]);
    expect([(await pos('r-ban-hang')).scopeLevel, (await pos('r-truong-vung')).scopeMode]).toEqual(['Cửa hàng', 'subtree']);
  });

  it('hồ sơ: chức vụ một đơn vị chọn hai → NS_CV_SCOPE_ONE; mã không có → NS_CV_SCOPE_UNKNOWN; không chức vụ mà có nơi làm việc → chặn; email trùng hồ sơ khác → chặn', async () => {
    const id = await empId('NV801');
    const bh = await pos('r-ban-hang');
    const e = await emp(id);
    const send = (b: Record<string, unknown>) => req(kt, 'POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, loginEmail: null, ...b });
    const code = async (b: Record<string, unknown>) => { const r = await send(b); expect(r.statusCode).toBe(400); return (r.json() as any).error?.details?.findings?.map((f: any) => f.code) ?? r.body; };
    expect(await code({ positionId: bh.id, scopeCodes: ['CN01', 'CN02T'] })).toEqual(['NS_CV_SCOPE_ONE']);
    expect(await code({ positionId: bh.id, scopeCodes: ['KHONG-CO'] })).toEqual(['NS_CV_SCOPE_UNKNOWN']);
    expect(await code({ positionId: null, scopeCodes: ['CN01'] })).toEqual(['NS_CV_SCOPE_NO_POSITION']);
    expect(await code({ positionId: bh.id, scopeCodes: [] })).toEqual(['NS_CV_SCOPE_EMPTY']);
    const id2 = await empId('NV802');
    const e2 = await emp(id2);
    ok(await req(kt, 'POST', `${M}/nhan-vien/${id2}/quyen`, { id: id2, version: e2.version, positionId: null, scopeCodes: [], loginEmail: 'nv802@ketoan.local' }));
    const dup = await send({ positionId: bh.id, scopeCodes: ['CN01'], loginEmail: 'NV802@ketoan.local' });
    expect(dup.statusCode).toBe(400);
    expect(dup.body).toContain('NS_TK_EMAIL_TAKEN');
  });

  it('người không có users:write lưu → Chờ cấp, không ghi được kết quả cấp; người có quyền: tạo người dùng + gán vai theo chi nhánh của lõi → Đã cấp', async () => {
    const id = await empId('NV801');
    const bh = await pos('r-ban-hang');
    let e = await emp(id);
    e = ok(await req(kt, 'POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, positionId: bh.id, scopeCodes: ['CN01'], loginEmail: 'NV801@KETOAN.local' })).employee;
    expect([e.positionName, e.scopeCodes, e.loginEmail, e.accountState]).toEqual(['Nhân viên bán hàng', ['CN01'], 'nv801@ketoan.local', 'pending']);
    expect((await req(kt, 'POST', `${M}/nhan-vien/${id}/tai-khoan`, { id, version: e.version, userId: '1', accountRole: null })).statusCode).toBe(403);
    expect((await req(kt, 'POST', '/api/v1/users', { email: e.loginEmail, fullName: e.fullName, role: 'staff' })).statusCode).toBe(403); // lõi chặn: cần users:write
    // Luồng màn của người có quyền phân quyền (web/tai-khoan.ts): tạo người dùng (mật khẩu tạm), ghi về hồ sơ, gán vai × chi nhánh, ghi về hồ sơ.
    const u = ok(await req(ctx, 'POST', '/api/v1/users', { email: e.loginEmail, fullName: e.fullName, role: 'staff', confirmPassword: PASS }));
    const userId = String(u.user?.id ?? u.id);
    expect(typeof u.temporaryPassword).toBe('string');
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/tai-khoan`, { id, version: e.version, userId, accountRole: null })).employee;
    expect([e.userId, e.accountState]).toEqual([userId, 'pending']);
    const a = ok(await req(ctx, 'POST', `/api/v1/users/${userId}/roles`, { role: 'r-ban-hang', scope: { type: 'branch', id: branchId.CN01 }, reason: 'Chức vụ theo hồ sơ NV801', confirmPassword: PASS }));
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/tai-khoan`, { id, version: e.version, userId, accountRole: 'r-ban-hang', accountScope: ['CN01'], assignmentIds: [String(a.id)] })).employee;
    expect([e.accountState, e.accountRole, e.accountScope, e.assignmentIds]).toEqual(['active', 'r-ban-hang', ['CN01'], [String(a.id)]]);
    const roles = ok(await req(ctx, 'GET', `/api/v1/users/${userId}/roles`));
    const bhId = String((ok(await req(ctx, 'GET', '/api/v1/roles')) as any[]).find((r) => r.code === 'r-ban-hang').id);
    const g = (roles as any).assignments.find((x: any) => String(x.id) === String(a.id));
    expect([g.active, String(g.tenantRoleId), g.scopeType, String(g.scopeId)]).toEqual([true, bhId, 'branch', branchId.CN01]);
    // Đã có tài khoản: không đổi email ở hồ sơ; một người dùng không gắn hai hồ sơ
    const fixed = await req(kt, 'POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, positionId: bh.id, scopeCodes: ['CN01'], loginEmail: 'khac@ketoan.local' });
    expect(fixed.body).toContain('NS_TK_EMAIL_FIXED');
    const id2 = await empId('NV802');
    const taken = await req(ctx, 'POST', `${M}/nhan-vien/${id2}/tai-khoan`, { id: id2, version: (await emp(id2)).version, userId, accountRole: null });
    expect(taken.body).toContain('NS_TK_USER_TAKEN');
    // Đổi nơi làm việc → Chờ cấp (lần cấp cũ giữ ở hồ sơ để màn thu hồi đúng dòng)
    e = ok(await req(kt, 'POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, positionId: bh.id, scopeCodes: ['CN02T'], loginEmail: 'nv801@ketoan.local' })).employee;
    expect([e.accountState, e.accountScope, e.assignmentIds]).toEqual(['pending', ['CN01'], [String(a.id)]]);
  });

  it('nghỉ việc: duyệt → Chờ thu hồi từ ngày sau ngày cuối; chặn đổi chức vụ / cấp vai; Việc cần làm; thu hồi mọi vai + khoá ở lõi → Đã khoá, giữ mã + user_id; dùng lại → Chờ cấp', async () => {
    const id = await empId('NV801');
    let e = await emp(id);
    const userId = e.userId as string;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: id, contractNo: 'HD-NV801', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 7_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    const t = ok(await req(kt, 'POST', `${M}/nghi-viec`, { employeeId: id, reason: 'resign', requestDate: '2026-11-15', lastDay: '2026-12-15', basis: 'Đơn xin nghỉ' }));
    ok(await req(ctx, 'POST', `${M}/nghi-viec/${t.id}/duyet`, { version: t.version }));
    e = await emp(id);
    expect([e.code, e.userId, e.accountState, e.accountRevokeFrom]).toEqual(['NV801', userId, 'revoke', '2026-12-16']);
    const bh = await pos('r-ban-hang');
    const leave = await req(kt, 'POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, positionId: bh.id, scopeCodes: ['CN01'], loginEmail: e.loginEmail });
    expect([leave.statusCode, leave.body.includes('NS_TK_LEAVING')]).toEqual([400, true]);
    const grant = await req(ctx, 'POST', `${M}/nhan-vien/${id}/tai-khoan`, { id, version: e.version, userId, accountRole: 'r-ban-hang', accountScope: ['CN01'] });
    expect(grant.body).toContain('NS_TK_LEAVING');
    // Việc cần làm: chỉ người có users:write thấy
    const todo = (who: TestCtx) => req(who, 'GET', `${M}/viec-can-lam?kinds=tk`).then((r) => (ok(r).items as any[]).map((x) => x.key));
    expect(await todo(ctx)).toContain(`tk:${id}`);
    expect(await todo(kt)).toEqual([]);
    expect((await req(kt, 'POST', `${M}/nhan-vien/${id}/khoa-tai-khoan`, { id, version: e.version, userId })).statusCode).toBe(403);
    // Luồng màn (web/tai-khoan.ts khoaTaiKhoan): thu hồi mọi lần gán đang hiệu lực, khoá người dùng, ghi về hồ sơ
    const live = ((ok(await req(ctx, 'GET', `/api/v1/users/${userId}/roles`)) as any).assignments as any[]).filter((a) => a.active !== false);
    expect(live.length).toBeGreaterThan(0);
    for (const a of live) ok(await req(ctx, 'POST', `/api/v1/users/${userId}/roles/${a.id}/revoke`, { reason: 'Nghỉ việc NV801' }));
    ok(await req(ctx, 'POST', `/api/v1/users/${userId}/lock`, { reason: 'Nghỉ việc NV801', confirmPassword: PASS }));
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/khoa-tai-khoan`, { id, version: e.version, userId })).employee;
    expect([e.code, e.userId, e.accountState, e.accountRole, e.assignmentIds, typeof e.accountLockedAt]).toEqual(['NV801', userId, 'locked', null, [], 'string']);
    const u = ok(await req(ctx, 'GET', `/api/v1/users/${userId}`));
    expect((u.user ?? u).isActive).toBe(false);
    expect(((ok(await req(ctx, 'GET', `/api/v1/users/${userId}/roles`)) as any).assignments as any[]).filter((a) => a.active !== false)).toEqual([]);
    expect(await todo(ctx)).not.toContain(`tk:${id}`);
    expect((await req(ctx, 'POST', `${M}/nhan-vien/${id}/khoa-tai-khoan`, { id, version: e.version, userId })).statusCode).toBe(409);
    // Hồ sơ chưa có người dùng ngừng dùng → bỏ email nháp khỏi hàng chờ cấp
    const id2 = await empId('NV802');
    const e2 = await emp(id2);
    expect(e2.accountState).toBe('pending');
    expect((ok(await req(ctx, 'POST', `${M}/nhan-vien/${id2}/ngung`, { version: e2.version, active: false }))).accountState).toBe('none');
    // Dùng lại hồ sơ đã khoá → Chờ cấp; màn mở khoá đúng người dùng cũ rồi ghi → hết dấu khoá
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/ngung`, { version: e.version, active: false }));
    expect(e.accountState).toBe('locked');
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/ngung`, { version: e.version, active: true }));
    expect([e.accountState, e.userId]).toEqual(['pending', userId]);
    ok(await req(ctx, 'POST', `/api/v1/users/${userId}/unlock`, { reason: 'Dùng lại hồ sơ NV801' }));
    e = ok(await req(ctx, 'POST', `${M}/nhan-vien/${id}/tai-khoan`, { id, version: e.version, userId, accountRole: null })).employee;
    expect([e.accountState, e.accountLockedAt, e.userId]).toEqual(['pending', null, userId]);
  });
});
