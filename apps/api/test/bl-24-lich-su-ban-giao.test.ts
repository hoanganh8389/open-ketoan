// [2026-12-26 06:50 PM Nguyễn Văn Thủy] PHAN-QUYEN — vai trò hệ thống chỉ còn owner / staff: người dùng và vai công việc nền staff (đóng góp)
// [2026-12-26 03:30 PM Johnny Chu - Chu Hoàng Anh] GN-B — Q-GN-5: bàn giao phiếu dở để lại lịch sử, định danh người giao / người nhận / người chịu trách nhiệm (điều kiện đóng BL-24)
/**
 * Bản yêu cầu gỡ nghẽn (BLOCK-05) đòi "có lịch sử bàn giao và định danh người chịu trách nhiệm". Lõi không có bảng lịch sử riêng cho phiếu dở:
 * mỗi lệnh ghi qua bộ chạy action để lại đúng MỘT bằng chứng `audit_logs` (bizcity_evidence@1) — người làm, lệnh, đầu vào, kết quả.
 * Test này giữ điều đó cho `core.draft.handover` / `core.draft.accept`, kể cả lần bàn giao bị từ chối, và chủ phiếu đổi sang người nhận.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MAT_KHAU = 'Pass@12345';
const QUYEN = 'kho:transfer-receive';
type Draft = { id: string; status: 'draft' | 'handover'; handoverTo: string | null };
type Dong = { actor: string; action: string; result_ok: boolean; result_code: string | null; input: Record<string, unknown> | null };

let ctx: TestCtx;
let tenantId = '';
let binh: TestCtx & { userId: string };
let dung: TestCtx & { userId: string };
let em: TestCtx & { userId: string };
let k106 = '';

const ok = <T>(r: { status: number; body: unknown }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return (r.body as { data: T }).data; };
const dangNhap = async (email: string, id: string | number) => {
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...ctx, token: r.json().data.token as string, userId: String(id) };
};
async function nguoi(ma: string, role: string, quyen?: { perms: string[]; branchId: string }) {
  const email = `${ma}-bl24ls@ketoan.local`;
  const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: `Người ${ma}`, role, password: MAT_KHAU });
  expect(u.status, JSON.stringify(u.body)).toBe(201);
  const id = (u.body as { data: { id: string | number } }).data.id;
  if (quyen) {
    const vai = (await call(ctx, 'POST', '/api/v1/roles', { code: `bl24ls_${ma}`, label: `BL-24 LS ${ma}`, kind: 'job', baseRole: 'staff', reason: 'BL-24 lịch sử' })).body.data.id;
    for (const permission of quyen.perms) expect((await call(ctx, 'POST', `/api/v1/roles/${vai}/rules`, { permission, effect: 'allow', reason: 'BL-24 lịch sử' })).status).toBe(201);
    expect((await call(ctx, 'POST', `/api/v1/users/${id}/roles`, { tenantRoleId: vai, scopeType: 'branch', scopeId: quyen.branchId, reason: 'BL-24 lịch sử' })).status).toBe(201);
  }
  return dangNhap(email, id);
}
/** Bằng chứng của các lệnh phiếu dở nhắm vào phiếu `id`, theo thứ tự ghi. */
const lichSu = async (id: string) => (await sql<Dong>`
  SELECT actor, action, result_ok, result_code, after_data -> 'input' AS input FROM audit_logs
  WHERE tenant_id = ${tenantId} AND action IN ('core.draft.handover', 'core.draft.accept') AND after_data -> 'input' ->> 'id' = ${id}
  ORDER BY id`.execute(db)).rows;

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  const branch = async (code: string) => {
    expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Kho ${code}` })).status).toBe(201);
    return (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(db)).rows[0]!.id;
  };
  k106 = await branch('K106');
  const k109 = await branch('K109');
  expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'BL-24 lịch sử' })).status).toBeLessThan(300);
  binh = await nguoi('binh', 'staff');
  dung = await nguoi('dung', 'staff', { perms: [QUYEN, 'kho:transfer-read'], branchId: k106 });
  em = await nguoi('em', 'staff', { perms: [QUYEN, 'kho:transfer-read'], branchId: k109 });
}, 90_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-24 — lịch sử bàn giao phiếu dở (Q-GN-5)', () => {
  it('giao sai người (ngoài phạm vi kho) bị từ chối và vẫn có dấu vết; giao đúng rồi nhận: mỗi bước một dòng, đúng người làm, đúng người nhận', async () => {
    const d = ok<Draft>(await call(binh, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106 — lịch sử', payload: { so: 1 }, branchId: k106 }));

    const sai = await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: em.userId, permission: QUYEN });
    expect(sai.status).toBe(400);
    const h = ok<Draft>(await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: dung.userId, permission: QUYEN }));
    expect(h).toMatchObject({ status: 'handover', handoverTo: dung.userId });
    ok<Draft>(await call(dung, 'POST', `/api/v1/me/drafts/${d.id}/accept`, {}));

    const ls = await lichSu(d.id);
    expect(ls.map((x) => [x.action, x.actor, x.result_ok])).toEqual([
      ['core.draft.handover', `user:${binh.userId}`, false], // giao cho người kho 109: từ chối, vẫn ghi
      ['core.draft.handover', `user:${binh.userId}`, true],
      ['core.draft.accept', `user:${dung.userId}`, true],
    ]);
    expect(ls[0]!.result_code).toBe('VALIDATION_ERROR');
    expect(ls[0]!.input).toMatchObject({ to: em.userId, permission: QUYEN });
    expect(ls[1]!.input).toMatchObject({ to: dung.userId, permission: QUYEN });

    // người chịu trách nhiệm sau khi nhận: chủ phiếu là người nhận, không còn chờ ai
    const cur = (await sql<{ owner: string; handover_to: string | null }>`SELECT owner_user_id::text AS owner, handover_to::text AS handover_to FROM document_drafts WHERE tenant_id = ${tenantId} AND id = ${d.id}`.execute(db)).rows[0]!;
    expect(cur).toEqual({ owner: dung.userId, handover_to: null });
  });
});
