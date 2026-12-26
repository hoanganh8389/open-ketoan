// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — test máy chủ thật cho phiếu dở theo người (`core.draft.*` của lõi, ADR-0023): người khác không thấy (UAT70),
//   nơi của phiếu không đổi theo ghế (UAT68), gốc đổi thì báo (UAT71), bàn giao cho người đủ quyền và chỉ chuyển khi người nhận bấm nhận (UAT82).
//   Chạy khi lõi đang ghim có `core/draft-actions` (open-silk ≥ 0.9.9, migration lõi 0032); lõi cũ thì bỏ qua — YC-L1-BL24-1 (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

/** Lõi đang ghim đã có phiếu làm dở trên máy chủ chưa (đường xuất `@bizcity/platform/core/draft-actions`). Đường để trong biến: lõi cũ không có thì không vỡ typecheck. */
const DUONG_DRAFT = '@bizcity/platform/core/draft-actions';
// nuot-loi: lõi đang ghim chưa có draft-actions (0.9.8) — ca dưới đây bỏ qua, không phải lỗi
const LOI_CO_DRAFT = await import(/* @vite-ignore */ DUONG_DRAFT).then(() => true, () => false);

let ctx: TestCtx, an: TestCtx, cuong: TestCtx, binh: TestCtx, dung: TestCtx, xem: TestCtx;
const MAT_KHAU = 'Pass@12345';
type Head = { id: string; docType: string; branchId: string | null; version: number; status: 'draft' | 'handover'; handoverTo: string | null };
type Draft = Head & { payload: Record<string, unknown> };

/** Người dùng staff; `viTri` khác 'staff' thì giao vị trí (vai trò nền) toàn đơn vị. */
async function nguoi(email: string, viTri: string): Promise<TestCtx & { userId: string }> {
  const tao = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: MAT_KHAU });
  expect(tao.status, JSON.stringify(tao.body)).toBe(201);
  if (viTri !== 'staff') {
    const g = await ganViTri(ctx, String((tao.body as { data: { id: string | number } }).data.id), viTri);
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  }
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...ctx, token: r.json().data.token, userId: String((tao.body as { data: { id: string | number } }).data.id) };
}
const ok = <T>(r: { status: number; body: unknown }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return (r.body as { data: T }).data; };
const mine = async (c: TestCtx) => ok<{ drafts: Head[]; incoming: Head[] }>(await call(c, 'GET', '/api/v1/me/drafts'));
const luu = (c: TestCtx, b: Record<string, unknown>) => call(c, 'PUT', '/api/v1/me/drafts', b);

let branchId = '';
let idDung = '';

beforeAll(async () => {
  ctx = await setupTenant();
  if (!LOI_CO_DRAFT) return;
  const b = await call(ctx, 'POST', '/api/v1/branches', { code: 'K106', name: 'Kho 106' });
  branchId = String((b.body as { data: { id: string | number } }).data.id);
  an = await nguoi('an-bl24@ketoan.local', VI_TRI.keToanTongHop);
  cuong = await nguoi('cuong-bl24@ketoan.local', VI_TRI.keToanTongHop);
  binh = await nguoi('binh-bl24@ketoan.local', VI_TRI.keToanTongHop);
  const d = await nguoi('dung-bl24@ketoan.local', VI_TRI.keToanTongHop);
  dung = d; idDung = d.userId;
  xem = await nguoi('xem-bl24@ketoan.local', 'staff');
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-24 — phiếu dở trên máy chủ theo người (core.draft.*)', () => {
  it.skipIf(!LOI_CO_DRAFT)('UAT70 phiếu dở của An không hiện cho Cường cùng đơn vị, kể cả gọi thẳng theo mã', async () => {
    const d = ok<Draft>(await luu(an, { docType: 'ketoan.ck-nhan', title: 'Nhận hàng CK-1', payload: { ghiChu: 'Phiếu của An' } }));
    expect((await mine(an)).drafts.map((x) => x.id)).toContain(d.id);
    expect((await mine(cuong)).drafts).toEqual([]);
    expect((await call(cuong, 'GET', `/api/v1/me/drafts/${d.id}`)).status).toBe(404);
    expect((await call(cuong, 'DELETE', `/api/v1/me/drafts/${d.id}`)).status).toBe(404);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT68 phiếu dở giữ nguyên nơi lúc lập: lưu lại từ ghế khác không đổi được chi nhánh, không mất phiếu', async () => {
    const d = ok<Draft>(await luu(an, { docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106', payload: { so: 2 }, branchId }));
    const doi = await luu(an, { id: d.id, expectedVersion: d.version, docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106', payload: { so: 3 } });
    expect(doi.status).toBe(400); // không gửi nơi cũ = đổi nơi ⇒ từ chối
    const giu = ok<Draft>(await luu(an, { id: d.id, expectedVersion: d.version, docType: 'ketoan.ck-nhan', title: 'Nhận hàng kho 106', payload: { so: 3 }, branchId }));
    expect(giu).toMatchObject({ branchId, version: d.version + 1, payload: { so: 3 } });
    expect((await mine(an)).drafts.map((x) => x.id)).toContain(d.id);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT71 mở phiếu dở kèm phiên bản gốc hiện tại: khác lúc lưu thì máy chủ báo gốc đã đổi', async () => {
    const d = ok<Draft>(await luu(an, { docType: 'ketoan.ck-nhan', docRef: 'ck:1', title: 'Nhận CK-1', payload: {}, baseRev: '1-aaaa' }));
    expect(ok<{ sourceChanged: boolean }>(await call(an, 'GET', `/api/v1/me/drafts/${d.id}?currentRev=1-aaaa`)).sourceChanged).toBe(false);
    expect(ok<{ sourceChanged: boolean }>(await call(an, 'GET', `/api/v1/me/drafts/${d.id}?currentRev=2-bbbb`)).sourceChanged).toBe(true);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT82 Bình giao phiếu dở cho người không đủ quyền: bị từ chối, câu báo nêu quyền thiếu', async () => {
    const d = ok<Draft>(await luu(binh, { docType: 'ketoan.ck-nhan', title: 'Phiếu dở kho 106', payload: { so: 2 } }));
    const idXem = String(((await call(ctx, 'GET', '/api/v1/users')).body as { data: { id: string | number; email: string }[] }).data.find((u) => u.email === 'xem-bl24@ketoan.local')!.id);
    const r = await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: idXem, permission: 'documents:write' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('documents:write');
    expect((await mine(xem)).incoming).toEqual([]);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT82 Bình giao phiếu dở kho 106 cho Dũng; Dũng bấm nhận mới chuyển, Bình không còn thấy', async () => {
    const d = ok<Draft>(await luu(binh, { docType: 'ketoan.ck-nhan', title: 'Phiếu dở kho 106 — giao Dũng', payload: { so: 2 } }));
    const h = ok<Head>(await call(binh, 'POST', `/api/v1/me/drafts/${d.id}/handover`, { to: idDung, permission: 'documents:write' }));
    expect(h).toMatchObject({ status: 'handover', handoverTo: idDung });
    // Chưa nhận: phiếu vẫn của Bình, Dũng thấy ở danh sách chờ nhận.
    expect((await mine(binh)).drafts.map((x) => x.id)).toContain(d.id);
    expect((await mine(dung)).incoming.map((x) => x.id)).toContain(d.id);
    ok<Draft>(await call(dung, 'POST', `/api/v1/me/drafts/${d.id}/accept`, {}));
    expect((await mine(binh)).drafts.map((x) => x.id)).not.toContain(d.id);
    expect((await mine(dung)).drafts.map((x) => x.id)).toContain(d.id);
    expect((await call(binh, 'GET', `/api/v1/me/drafts/${d.id}`)).status).toBe(404);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT70 vai thủ kho / thu ngân (không có documents:read) vẫn lưu được phiếu dở của mình', async () => {
    const staff = await nguoi('staff-bl24@ketoan.local', 'staff');
    expect((await luu(staff, { docType: 'ketoan.ck-nhan', title: 'Phiếu của thủ kho', payload: {} })).status).toBe(200);
  });

  it('BL-24 lõi đang ghim chưa có core.draft.* thì máy chủ không có đường /api/v1/me/drafts (giao diện tự lùi về bộ nhớ máy)', async () => {
    const r = await call(ctx, 'GET', '/api/v1/me/drafts');
    expect(r.status).toBe(LOI_CO_DRAFT ? 200 : 404);
  });
});
