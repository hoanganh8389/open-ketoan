// [2026-12-22 09:50 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-8: phạm vi chi nhánh theo nơi được giao (đóng góp)
// [2026-12-26 05:24 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ công tắc branch_scope / mức chặt / danh sách Toàn đơn vị: gán vị trí tại chi nhánh = làm ở chi nhánh đó; gán toàn đơn vị = mọi nơi (đóng góp)
import { beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const bid: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, url: string) => call(ctx, 'GET', url, undefined, { authorization: `Bearer ${tokens[who]}` });
const TB = '/api/v1/reports/trial-balance?from=2026-10-01&to=2026-10-31';

async function addUser(key: string) {
  const email = `${key}@noilv.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Noilv@12345' }));
  ids[key] = String(u.id);
}
const dangNhap = async (key: string) => {
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: `${key}@noilv.local`, password: 'Noilv@12345' } })).json().data.token;
};

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  await addUser('cn01'); // Kiểm soát nội bộ tại CN01
  await addUser('ktt');  // Kế toán trưởng toàn đơn vị, thêm một vị trí tại CN01
  ok(await ganViTri(ctx, ids.cn01!, VI_TRI.kiemSoat, { type: 'branch', id: bid.CN01 }, { reason: 'Gán tại CN01' }));
  ok(await ganViTri(ctx, ids.ktt!, VI_TRI.keToanTruong));
  ok(await ganViTri(ctx, ids.ktt!, VI_TRI.kiemSoat, { type: 'branch', id: bid.CN01 }, { reason: 'Gán thêm tại CN01' }));
  for (const k of ['cn01', 'ktt']) await dangNhap(k);
});

describe('HT12 — nơi làm việc theo lần gán vị trí (không công tắc)', () => {
  it('gán tại CN01 → chỉ CN01', async () => {
    expect(ok(await as('cn01', '/api/v1/quyen-chi-nhanh'))).toMatchObject({ branches: ['CN01'] });
    expect((await as('cn01', `${TB}&branchCodes=CN01`)).status).toBe(200);
    expect((await as('cn01', `${TB}&branchCodes=CN02`)).status).toBe(403);
  });

  it('có vị trí toàn đơn vị → mọi chi nhánh, kể cả khi gán thêm tại một chi nhánh', async () => {
    expect(ok(await as('ktt', '/api/v1/quyen-chi-nhanh'))).toMatchObject({ branches: null });
    expect((await as('ktt', `${TB}&branchCodes=CN02`)).status).toBe(200);
  });

  it('Chủ đơn vị không bị giới hạn', async () => {
    expect((await call(ctx, 'GET', `${TB}&branchCodes=CN02`)).status).toBe(200);
  });

  it('bảng rà: liệt kê phạm vi từng người, không còn cờ công tắc', async () => {
    const d = ok(await call<{ data: Record<string, unknown> & { nguoi: { userId: string; branches: string[] | null }[] } }>(ctx, 'GET', '/api/v1/quyen-chi-nhanh/ra-soat'));
    expect(Object.keys(d)).toEqual(['nguoi']);
    expect(d.nguoi.find((x) => x.userId === ids.cn01)!.branches).toEqual(['CN01']);
  });
});
