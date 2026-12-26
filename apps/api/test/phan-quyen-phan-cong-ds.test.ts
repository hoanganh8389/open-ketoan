// [2026-12-22 10:45 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-1: GET /api/v1/quyen-chi-nhanh/phan-cong trả nhóm quyền + nơi của từng người; người không có quyền quản trị bị chặn (đóng góp)
// [2026-12-26 05:02 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };

async function addUser(key: string, role: string) {
  const email = `${key}@pcds.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role, password: 'Pcds@12345' }));
  ids[key] = String(u.id);
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pcds@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  await addUser('thungan', 'staff');
  const cn = ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))[0]!;
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.thungan}/roles`, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'branch', id: String(cn.id) }, reason: 'Gán thử theo chi nhánh' }));
});

describe('HT12-CHUAN P1-1 — phân công hiện hành cho bảng Tài khoản', () => {
  it('trả vai gán thêm kèm tên nơi làm việc', async () => {
    const d = ok(await call<{ data: Record<string, { ma: string | null; ten: string; tenantRoleId: string | null; scopeType: string; noi: string | null }[]> }>(ctx, 'GET', '/api/v1/quyen-chi-nhanh/phan-cong'));
    const pc = d[ids.thungan!]!;
    expect(pc).toHaveLength(1);
    // Vị trí (vai trò nền) lưu như vai trò của đơn vị: ma (vai trò hệ thống) trống, tên = tên vị trí
    expect(pc[0]).toMatchObject({ ma: null, ten: 'Kiểm soát nội bộ', scopeType: 'branch' });
    expect(pc[0]!.tenantRoleId).toBeTruthy();
    expect(pc[0]!.noi).toMatch(/ · /);
  });
  it('người không có users:write bị chặn', async () => {
    const r = await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/phan-cong', undefined, { authorization: `Bearer ${tokens.thungan}` });
    expect(r.status).toBe(403);
  });
});
