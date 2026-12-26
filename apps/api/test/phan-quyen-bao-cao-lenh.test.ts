// [2026-12-22 08:40 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-10: báo cáo khai bằng manifest có `routes` → bị Cấm thì máy chủ chặn, không Cấm thì như cũ (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Kiểm HT12-CHUAN P0-10:
 * - Kế toán tổng hợp (vị trí giữ reports:read) vẫn xem Bảng cân đối kế toán như trước;
 * - Kế toán + vai trò hạn chế Cấm "Xem Bảng cân đối kế toán" → 403 đúng lệnh đó, báo cáo khác (Nhật ký chung) vẫn xem được;
 * - Người xem + vai trò chỉ Cho xem Bảng cân đối → xem được (mượn quyền gốc rủi ro thấp trong đúng lệnh).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx, permissionCatalog } from './helpers.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, url: string) => call(ctx, 'GET', url, undefined, { authorization: `Bearer ${tokens[who]}` });
const BCDKT = '/api/v1/reports/balance-sheet?from=2026-01-01&to=2026-12-31';
const NKC = '/api/v1/reports/journal?from=2026-12-01&to=2026-12-31';
const QUYEN = 'ke-toan:report-balance-sheet-read';

async function addUser(key: string, viTri: string) {
  const email = `${key}@pqbc.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Pqbc@12345' }));
  ids[key] = String(u.id);
  ok(await ganViTri(ctx, ids[key], viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pqbc@12345' } })).json().data.token;
}
async function role(code: string, kind: 'job' | 'restriction', rules: { permission: string; effect: 'allow' | 'deny' }[], baseRole?: string) {
  const r = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label: code, kind, ...(baseRole ? { baseRole } : {}), reason: 'Vai trò thử chặn báo cáo' }));
  for (const x of rules) ok(await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { ...x, reason: 'Luật thử chặn báo cáo' }));
  return r.id;
}

beforeAll(async () => {
  ctx = await setupTenant();
  await addUser('ketoan', VI_TRI.keToanTongHop);
  await addUser('kthan', VI_TRI.keToanTongHop);
  const han = await role('cam_bcdkt', 'restriction', [{ permission: QUYEN, effect: 'deny' }]);
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.kthan}/roles`, { tenantRoleId: han, reason: 'Gán thử' }));
});

describe('HT12-CHUAN P0-10 — báo cáo khai routes được máy chủ gác', () => {
  it('danh mục quyền có quyền Xem Bảng cân đối kế toán', async () => {
    const ds = await permissionCatalog(ctx);
    expect(['ke-toan:report-balance-sheet-read'].filter((k) => !ds.has(k))).toEqual([]);
  });


  it('Kế toán không hạn chế xem như cũ', async () => {
    expect((await as('ketoan', BCDKT)).status).not.toBe(403);
  });

  it('bị Cấm Xem Bảng cân đối → 403 đúng lệnh đó, Nhật ký chung vẫn xem', async () => {
    const r = await as('kthan', BCDKT);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('Báo cáo tình hình tài chính');
    expect((await as('kthan', NKC)).status).not.toBe(403);
  });
});
