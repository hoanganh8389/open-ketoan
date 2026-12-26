// [2026-12-26 06:50 PM Nguyễn Văn Thủy] PHAN-QUYEN — vai trò hệ thống chỉ còn owner / staff: người dùng và vai công việc nền staff (đóng góp)
// [2026-12-26 10:15 AM Võ Hoàng] BL-24 — UAT82 danh sách người nhận bàn giao phiếu dở qua lệnh lõi `core.draft.candidates` (lõi 0.9.15, YC-L1-BL24-3):
//   chỉ người làm được bước đó ở nơi của phiếu, cùng phép kiểm với bàn giao; chủ phiếu vai thủ kho (không có documents:read) vẫn hỏi được (đóng góp)
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MAT_KHAU = 'Pass@12345';
const QUYEN = 'kho:transfer-receive';
type Draft = { id: string; branchId: string | null; status: 'draft' | 'handover'; handoverTo: string | null };
type UngVien = { items: { id: string; name: string }[]; truncated: boolean };

let ctx: TestCtx;
let tenantId = '';
let binh: TestCtx & { userId: string };
let dung: TestCtx & { userId: string };
let em: TestCtx & { userId: string };
let xem: TestCtx & { userId: string };
let k106 = '';

const ok = <T>(r: { status: number; body: unknown }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return (r.body as { data: T }).data; };
const dangNhap = async (email: string, id: string | number) => {
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...ctx, token: r.json().data.token as string, userId: String(id) };
};
/** Người có vai cơ bản `role`; `quyen` (nếu có) cấp qua vai công việc gán tại một chi nhánh. */
async function nguoi(ma: string, role: string, quyen?: { perms: string[]; branchId: string }) {
  const email = `${ma}-bl24@ketoan.local`;
  const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: `Người ${ma}`, role, password: MAT_KHAU });
  expect(u.status, JSON.stringify(u.body)).toBe(201);
  const id = (u.body as { data: { id: string | number } }).data.id;
  if (quyen) {
    const vai = (await call(ctx, 'POST', '/api/v1/roles', { code: `bl24_${ma}`, label: `BL-24 ${ma}`, kind: 'job', baseRole: 'staff', reason: 'BL-24 UAT82' })).body.data.id;
    for (const permission of quyen.perms) expect((await call(ctx, 'POST', `/api/v1/roles/${vai}/rules`, { permission, effect: 'allow', reason: 'BL-24 UAT82' })).status).toBe(201);
    expect((await call(ctx, 'POST', `/api/v1/users/${id}/roles`, { tenantRoleId: vai, scopeType: 'branch', scopeId: quyen.branchId, reason: 'BL-24 UAT82' })).status).toBe(201);
  }
  return dangNhap(email, id);
}
const ungVien = (c: TestCtx, id: string, permission = QUYEN) => call(c, 'GET', `/api/v1/me/drafts/${id}/candidates?permission=${encodeURIComponent(permission)}`);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  const branch = async (code: string) => {
    expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Kho ${code}` })).status).toBe(201);
    return (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(db)).rows[0]!.id;
  };
  k106 = await branch('K106');
  const k109 = await branch('K109');
  expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'BL-24 UAT82' })).status).toBeLessThan(300);
  binh = await nguoi('binh', 'staff');
  dung = await nguoi('dung', 'staff', { perms: [QUYEN, 'kho:transfer-read'], branchId: k106 });
  em = await nguoi('em', 'staff', { perms: [QUYEN, 'kho:transfer-read'], branchId: k109 });
  xem = await nguoi('xem', 'staff');
}, 90_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-24 UAT82 — người nhận bàn giao lấy từ core.draft.candidates', () => {
  it('UAT82 Bình (thủ kho) giao phiếu dở kho 106: danh sách chỉ có người nhận hàng được ở kho 106, không có Bình, người kho 109, người chỉ xem', async () => {
    const d = ok<Draft>(await call(binh, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106', payload: { so: 2 }, branchId: k106 }));
    const r = ok<UngVien>(await ungVien(binh, d.id));
    const ids = r.items.map((x) => x.id);
    expect(ids).toContain(dung.userId);
    expect(ids).not.toContain(binh.userId);
    expect(ids).not.toContain(em.userId);
    expect(ids).not.toContain(xem.userId);
    expect(r.items.find((x) => x.id === dung.userId)?.name).toBe('Người dung');
    expect(r.truncated).toBe(false);
  });

  it('UAT82 người trong danh sách nhận được bàn giao; người ngoài danh sách bị máy chủ từ chối cùng lý do', async () => {
    const d = ok<Draft>(await call(binh, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106 — giao', payload: {}, branchId: k106 }));
    const ids = ok<UngVien>(await ungVien(binh, d.id)).items.map((x) => x.id);
    expect(ids).not.toContain(em.userId);
    const tuChoi = await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: em.userId, permission: QUYEN });
    expect(tuChoi.status).toBe(400);
    expect(JSON.stringify(tuChoi.body)).toContain(QUYEN);
    expect(ids).toContain(dung.userId);
    const h = ok<Draft>(await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: dung.userId, permission: QUYEN }));
    expect(h).toMatchObject({ status: 'handover', handoverTo: dung.userId });
  });

  it('UAT82 người khác hỏi danh sách người nhận cho phiếu của Bình: không thấy phiếu (404), không lộ tên ai', async () => {
    const d = ok<Draft>(await call(binh, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Phiếu riêng của Bình', payload: {}, branchId: k106 }));
    const r = await ungVien(dung, d.id);
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain('Người');
  });

  it('UAT82 phiếu không có nơi: chỉ người có quyền toàn đơn vị được liệt kê; người chỉ có quyền ở một kho thì không', async () => {
    const d = ok<Draft>(await call(binh, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Phiếu không có nơi', payload: {} }));
    const ids = ok<UngVien>(await ungVien(binh, d.id)).items.map((x) => x.id);
    expect(ids).not.toContain(dung.userId);
    expect(ids).not.toContain(em.userId);
  });
});
