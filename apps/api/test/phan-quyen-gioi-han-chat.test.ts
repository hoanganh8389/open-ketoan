// [2026-12-22 09:50 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-8: mức giới hạn chi nhánh "chat" — chưa giao nơi = không thấy số liệu; giao nơi = chỉ nơi đó; Toàn đơn vị / Chủ đơn vị = mọi nơi; mức "on" giữ như cũ (đóng góp)
// [2026-12-26 04:06 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const bid: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, url: string) => call(ctx, 'GET', url, undefined, { authorization: `Bearer ${tokens[who]}` });
const TB = '/api/v1/reports/trial-balance?from=2026-10-01&to=2026-10-31';
const datCheDo = async (v: 'on' | 'chat' | 'off') => { ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.phan_quyen.gioi_han_chat', { value: v === 'chat' ? 'on' : 'off', reason: 'thử' })); return datCongTac(v === 'off' ? 'off' : 'on'); };
const datCongTac = async (v: 'on' | 'off') => ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: v, reason: `Đặt mức ${v} (thử)` }));

/** Thành viên (staff); `viTri` giao tại toàn đơn vị — lần gán toàn đơn vị cấp quyền nhưng KHÔNG phải nơi làm việc (chi nhánh / vùng). */
async function addUser(key: string, viTri?: string) {
  const email = `${key}@ghchat.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Ghchat@12345' }));
  ids[key] = String(u.id);
  if (viTri) ok(await ganViTri(ctx, ids[key]!, viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Ghchat@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  await addUser('chuagiao', VI_TRI.keToanTongHop); // có quyền xem báo cáo, không lần gán theo chi nhánh / vùng nào
  await addUser('cn01');                           // giao Kiểm soát nội bộ tại CN01
  await addUser('ktt', VI_TRI.keToanTruong);       // đánh dấu Toàn đơn vị
  ok(await ganViTri(ctx, ids.cn01!, VI_TRI.kiemSoat, { type: 'branch', id: bid.CN01 }, { reason: 'Gán tại CN01' }));
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.phan_quyen.toan_don_vi', { value: [ids.ktt], reason: 'Kế toán trưởng xem toàn đơn vị' }));
});

describe('HT12-CHUAN P0-8 — giới hạn chi nhánh mức chat', () => {
  it('mức on (cũ): người chưa giao nơi vẫn xem toàn đơn vị', async () => {
    await datCheDo('on');
    expect((await as('chuagiao', TB)).status).toBe(200);
  });

  it('mức chat: chưa giao nơi → 403 NO_WORKPLACE khi đọc theo chi nhánh', async () => {
    await datCheDo('chat');
    const r = await as('chuagiao', TB);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('NO_WORKPLACE');
  });

  it('mức chat: lệnh phạm vi của giao diện trả rong + branches rỗng (không mã giả)', async () => {
    const d = ok(await as('chuagiao', '/api/v1/quyen-chi-nhanh')) as { branches: string[]; rong?: boolean };
    expect(d).toMatchObject({ branches: [], rong: true });
  });

  it('mức chat: giao tại CN01 → xem CN01, không xem CN02', async () => {
    expect((await as('cn01', `${TB}&branchCodes=CN01`)).status).toBe(200);
    expect((await as('cn01', `${TB}&branchCodes=CN02`)).status).toBe(403);
  });

  it('mức chat: đánh dấu Toàn đơn vị → xem mọi chi nhánh', async () => {
    expect((await as('ktt', `${TB}&branchCodes=CN02`)).status).toBe(200);
  });

  it('mức chat: Chủ đơn vị không bị giới hạn', async () => {
    expect((await call(ctx, 'GET', `${TB}&branchCodes=CN02`)).status).toBe(200);
  });

  it('bảng rà: liệt kê người sẽ không thấy số liệu (chưa giao nơi), không liệt kê người đã giao / Toàn đơn vị', async () => {
    const d = ok(await call<{ data: { cheDo: string; chuaGiao: { userId: string }[]; toanDonVi: string[] } }>(ctx, 'GET', '/api/v1/quyen-chi-nhanh/ra-soat'));
    expect(d.cheDo).toBe('chat');
    const chua = d.chuaGiao.map((x) => x.userId);
    expect(chua).toContain(ids.chuagiao);
    expect(chua).not.toContain(ids.cn01);
    expect(chua).not.toContain(ids.ktt);
    expect(d.toanDonVi).toEqual([ids.ktt]);
  });
});
