// [2026-12-25 11:45 PM Võ Hoàng] BL-20 — test máy chủ cho UAT81: An kết phiên, Cường vào cùng máy (cùng đơn vị) không thấy thẻ
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
//   (`core.me.meta`, khoá `ketoan.ui.tabs`) và phiếu dở (`core.draft.*`) nào của An, gọi thẳng theo mã cũng không; đơn vị khác không thấy.
//   Chỉ là bằng chứng cho hành vi đã có (BL-20 web, BL-22, BL-24), không đổi mã chạy (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

/** Lõi đang ghim đã có phiếu làm dở trên máy chủ chưa — như bl-24-phieu-do-may-chu.test.ts. */
const DUONG_DRAFT = '@bizcity/platform/core/draft-actions';
// nuot-loi: lõi đang ghim chưa có draft-actions — phần phiếu dở bỏ qua, không phải lỗi
const LOI_CO_DRAFT = await import(/* @vite-ignore */ DUONG_DRAFT).then(() => true, () => false);

const MAT_KHAU = 'Pass@12345';
const MAN = '/kho/chuyen-kho';
const THE_CUA_AN = [{ pathname: MAN, search: '' }, { pathname: '/mua-hang/tong-hop', search: '?f.status.eq=draft' }];

type Phien = TestCtx & { userId: string; email: string };
type Head = { id: string; docType: string };

let ctx: TestCtx, khac: TestCtx, an: Phien, cuong: Phien, nguoiDonViKhac: Phien;
let idPhieuAn = '';

async function taoNguoi(base: TestCtx, email: string, viTri: string): Promise<string> {
  const r = await call(base, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: MAT_KHAU });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const id = String((r.body as { data: { id: string | number } }).data.id);
  const g = await ganViTri(base, id, viTri);
  expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  return id;
}
/**
 * Mỗi lần đăng nhập là một phiên mới — như người đó ngồi vào máy. Đăng nhập như giao diện ở chế độ phiên lõi
 * (`refreshTransport: 'cookie'`, apps/web/src/lib/api.ts `theoPhienLoi`): có dòng phiên, đăng xuất thu hồi được.
 */
async function dangNhap(base: TestCtx, email: string, userId: string): Promise<Phien> {
  const r = await base.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: base.tenantCode, email, password: MAT_KHAU, refreshTransport: 'cookie' } });
  expect(r.statusCode, r.body).toBe(200);
  const d = r.json().data as { accessToken: string };
  expect(typeof d.accessToken).toBe('string');
  return { ...base, token: d.accessToken, userId, email };
}
const ok = <T>(r: { status: number; body: unknown }) => { expect(r.status, JSON.stringify(r.body)).toBe(200); return (r.body as { data: T }).data; };
const theCua = async (c: TestCtx) => ok<{ values: Record<string, unknown> }>(await call(c, 'GET', `/api/v1/me/meta?prefix=${encodeURIComponent('ketoan.ui.')}`)).values;
const phieuCua = async (c: TestCtx) => ok<{ drafts: Head[]; incoming: Head[] }>(await call(c, 'GET', '/api/v1/me/drafts'));

beforeAll(async () => {
  ctx = await setupTenant();
  khac = await setupTenant();
  const idAn = await taoNguoi(ctx, 'an-uat81@ketoan.local', VI_TRI.keToanTongHop);
  const idCuong = await taoNguoi(ctx, 'cuong-uat81@ketoan.local', VI_TRI.keToanTongHop);
  const idKhac = await taoNguoi(khac, 'an-uat81@ketoan.local', VI_TRI.keToanTongHop); // cùng email, đơn vị (bộ sổ) khác
  an = await dangNhap(ctx, 'an-uat81@ketoan.local', idAn);
  cuong = await dangNhap(ctx, 'cuong-uat81@ketoan.local', idCuong);
  nguoiDonViKhac = await dangNhap(khac, 'an-uat81@ketoan.local', idKhac);
}, 60_000);
afterAll(async () => { await ctx.app.close(); await khac.app.close(); });

describe('BL-20 — thẻ và phiếu dở trên máy chủ tách theo người và bộ sổ (UAT81)', () => {
  it('UAT81 An mở thẻ và nhập dở một phiếu: máy chủ lưu theo tài khoản của An', async () => {
    expect((await call(an, 'PUT', '/api/v1/me/meta/ketoan.ui.tabs', { value: THE_CUA_AN })).status).toBe(200);
    expect((await theCua(an))['ketoan.ui.tabs']).toEqual(THE_CUA_AN);
    if (!LOI_CO_DRAFT) return;
    const d = ok<Head>(await call(an, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Phiếu của An', payload: { ghiChu: 'Phiếu của An' } }));
    idPhieuAn = d.id;
    expect((await phieuCua(an)).drafts.map((x) => x.id)).toContain(idPhieuAn);
  });

  it('UAT81 An kết phiên: vé cũ của An không còn đọc được thẻ, phiếu dở', async () => {
    const out = await an.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { authorization: `Bearer ${an.token}` }, payload: {} });
    expect(out.statusCode, out.body).toBe(200);
    expect((await call(an, 'GET', `/api/v1/me/meta?prefix=${encodeURIComponent('ketoan.ui.')}`)).status).toBe(401);
    expect((await call(an, 'GET', '/api/v1/me/drafts')).status).toBe(401);
  });

  it('UAT81 Cường vào cùng máy (cùng đơn vị): không có thẻ, không có phiếu dở nào của An', async () => {
    expect(await theCua(cuong)).toEqual({});
    if (!LOI_CO_DRAFT) return;
    const p = await phieuCua(cuong);
    expect(p.drafts).toEqual([]);
    expect(p.incoming).toEqual([]);
  });

  it.skipIf(!LOI_CO_DRAFT)('UAT81 Cường gọi thẳng phiếu dở của An theo mã: không đọc, không xoá được', async () => {
    expect((await call(cuong, 'GET', `/api/v1/me/drafts/${idPhieuAn}`)).status).toBe(404);
    expect((await call(cuong, 'DELETE', `/api/v1/me/drafts/${idPhieuAn}`)).status).toBe(404);
  });

  it('UAT81 người ở bộ sổ khác (cùng email) không thấy thẻ, phiếu dở của An', async () => {
    expect(await theCua(nguoiDonViKhac)).toEqual({});
    if (!LOI_CO_DRAFT) return;
    expect((await phieuCua(nguoiDonViKhac)).drafts).toEqual([]);
    expect((await call(nguoiDonViKhac, 'GET', `/api/v1/me/drafts/${idPhieuAn}`)).status).toBe(404);
  });

  it('UAT81 An đăng nhập lại: thẻ và phiếu dở của An vẫn còn, chỉ An thấy', async () => {
    const lai = await dangNhap(ctx, an.email, an.userId);
    expect((await theCua(lai))['ketoan.ui.tabs']).toEqual(THE_CUA_AN);
    if (!LOI_CO_DRAFT) return;
    expect((await phieuCua(lai)).drafts.map((x) => x.id)).toContain(idPhieuAn);
  });
});
