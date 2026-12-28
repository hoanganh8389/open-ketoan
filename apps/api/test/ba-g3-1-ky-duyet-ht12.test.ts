// [2026-12-28 07:45 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — chủ dự án chốt 28/12 phương án (a): HT12 gán vai trò có lựa chọn "Được ký duyệt" ⇒ thêm lần gán mục đích approve cùng vai, cùng nơi
/**
 * Màn Tài khoản (HT12) gán / thu hồi lần gán ký duyệt qua `POST /api/v1/users/:id/roles` (core.roles.assign có `purpose: 'approve'`),
 * đọc lại qua `GET /api/v1/quyen-chi-nhanh/phan-cong`. Chạy API + PostgreSQL thật, dữ liệu giả.
 *   KY-01 bảng phân công: một dòng làm việc mỗi nơi, kèm kyDuyetId; lần gán ký duyệt không thành dòng thứ hai; gán lại không nhân đôi
 *   KY-02 lần gán ký duyệt toàn đơn vị không mở phạm vi mọi chi nhánh (chỉ lần gán làm việc mới mở)
 *   KY-03 thu hồi lần gán ký duyệt: dòng làm việc còn, kyDuyetId về null
 */
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type R = { status: number; body: { data?: unknown } };
interface PhanCong { id: string; ma: string | null; tenantRoleId: string | null; scopeType: string; scopeId: string | null; kyDuyetId: string | null }

let C: TestCtx;
const bid: Record<string, string> = {};
const uid: Record<string, string> = {};
const tok: Record<string, string> = {};
const MK = 'KyDuyet@12345';
const ROLE = 'cua-hang-truong';
let roleId = '';

const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const gan = (ai: string, scope: { type: string; id?: string }, purpose?: 'approve') =>
  call(C, 'POST', `/api/v1/users/${uid[ai]}/roles`, { role: ROLE, scope, ...(purpose ? { purpose } : {}), reason: purpose ? 'KY (thử): được ký duyệt' : 'KY (thử)' }) as Promise<R>;
const phanCong = async (ai: string) => (ok<Record<string, PhanCong[]>>(await call(C, 'GET', '/api/v1/quyen-chi-nhanh/phan-cong') as R))[uid[ai]!] ?? [];
const nguoi = async (ai: string) => {
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email: `${ai}@ky.local`, fullName: ai, role: 'staff', password: MK }) as R);
  uid[ai] = String(u.id);
};
const dangNhap = async (ai: string) => {
  tok[ai] = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email: `${ai}@ky.local`, password: MK } })).json().data.token;
};

beforeAll(async () => {
  C = await setupTenant();
  for (const code of ['CN02', 'CN03']) ok(await call(C, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }) as R);
  for (const b of ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R)) bid[b.code] = String(b.id);
  roleId = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code: ROLE, label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'KY (thử)' }) as R).id;
  for (const ai of ['cht', 'toan', 'thu']) await nguoi(ai);
});

describe('BA-G3-1 ký duyệt — HT12 gán lần gán mục đích approve', () => {
  it('KY-01 · gán làm việc + ký duyệt ở CN02, chỉ làm việc ở CN03: bảng phân công có hai dòng làm việc, CN02 kèm kyDuyetId', async () => {
    expect((await gan('cht', { type: 'branch', id: bid.CN02 })).status).toBe(201);
    expect((await gan('cht', { type: 'branch', id: bid.CN03 })).status).toBe(201);
    expect((await gan('cht', { type: 'branch', id: bid.CN02 }, 'approve')).status).toBe(201);
    const ds = await phanCong('cht');
    expect(ds).toHaveLength(2);
    const cn02 = ds.find((p) => p.scopeId === bid.CN02)!;
    const cn03 = ds.find((p) => p.scopeId === bid.CN03)!;
    expect(String(cn02.tenantRoleId)).toBe(String(roleId));
    expect(cn02.kyDuyetId).toBeTruthy();
    expect(cn02.kyDuyetId).not.toBe(cn02.id);
    expect(cn03.kyDuyetId).toBeNull();
    const dong = (await sql<{ purpose: string }>`SELECT purpose FROM user_role_assignments WHERE id = ${cn02.kyDuyetId!}::bigint`.execute(db)).rows[0];
    expect(dong?.purpose).toBe('approve');
  });

  it('KY-01 · gán ký duyệt lần nữa ở nơi đang có (bấm Lưu hai lần): lõi trả lại đúng lần gán cũ, không thêm dòng', async () => {
    const truoc = (await phanCong('cht')).find((p) => p.scopeId === bid.CN02)!.kyDuyetId;
    const r = await gan('cht', { type: 'branch', id: bid.CN02 }, 'approve');
    expect(r.status).toBeLessThan(300);
    expect((r.body.data as { id: string; created?: boolean }).id).toBe(truoc);
    const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM user_role_assignments WHERE user_id = ${uid.cht}::bigint AND purpose = 'approve' AND revoked_at IS NULL`.execute(db)).rows[0]!.n;
    expect(n).toBe(1);
  });

  it('KY-02 · lần gán ký duyệt toàn đơn vị không mở mọi chi nhánh; thêm lần gán làm việc toàn đơn vị thì mở', async () => {
    expect((await gan('toan', { type: 'branch', id: bid.CN02 })).status).toBe(201);
    expect((await gan('toan', { type: 'tenant' }, 'approve')).status).toBe(201);
    await dangNhap('toan');
    const pv = async () => (ok<{ branches: string[] | null }>(await call(C, 'GET', '/api/v1/quyen-chi-nhanh', undefined, { authorization: `Bearer ${tok.toan}` }) as R)).branches;
    expect(await pv()).toEqual(['CN02']);
    expect((await gan('toan', { type: 'tenant' })).status).toBe(201);
    await dangNhap('toan');
    expect(await pv()).toBeNull();
    const ds = await phanCong('toan');
    expect(ds.find((p) => p.scopeType === 'tenant')?.kyDuyetId).toBeTruthy();
  });

  it('KY-03 · thu hồi lần gán ký duyệt: dòng làm việc còn nguyên, kyDuyetId về null', async () => {
    expect((await gan('thu', { type: 'branch', id: bid.CN02 })).status).toBe(201);
    expect((await gan('thu', { type: 'branch', id: bid.CN02 }, 'approve')).status).toBe(201);
    const truoc = (await phanCong('thu'))[0]!;
    expect(truoc.kyDuyetId).toBeTruthy();
    ok(await call(C, 'POST', `/api/v1/users/${uid.thu}/roles/${truoc.kyDuyetId}/revoke`, { reason: 'KY (thử): bỏ ký duyệt' }) as R);
    const sau = await phanCong('thu');
    expect(sau).toHaveLength(1);
    expect(sau[0]!.id).toBe(truoc.id);
    expect(sau[0]!.kyDuyetId).toBeNull();
  });
});
