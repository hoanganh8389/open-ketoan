// [2026-12-21 11:52 PM Võ Hoàng] BL-22 — thẻ đang mở, mục ghim, bộ lọc của tôi lưu trên máy chủ, đi theo tài khoản: đăng nhập phiên khác (máy khác) vẫn thấy;
//   người khác cùng đơn vị và đơn vị khác không thấy (L2-C02) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx, other: TestCtx, mayA: TestCtx, mayB: TestCtx, dongNghiep: TestCtx;
const MAT_KHAU = 'Pass@12345';
const THE = [{ pathname: '/danh-muc/nha-cung-cap', search: '' }, { pathname: '/mua-hang/tong-hop', search: '?f.status.eq=draft' }];
const GHIM = ['so-nhat-ky-chung', 'so-cai'];
const BO_LOC = { 'mua-hang.chung-tu': { views: [{ name: 'Nháp tháng 12', search: 'f.status.eq=draft' }] } };

async function taoNguoi(base: TestCtx, email: string, role: string) {
  expect((await call(base, 'POST', '/api/v1/users', { email, fullName: email, role, password: MAT_KHAU })).status).toBe(201);
}
/** Mỗi lần đăng nhập là một phiên mới — như mở trên một máy khác. */
async function dangNhap(base: TestCtx, email: string): Promise<TestCtx> {
  const r = await base.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: base.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...base, token: r.json().data.token };
}
const doc = async (c: TestCtx, prefix: string) => {
  const r = await call(c, 'GET', `/api/v1/me/meta?prefix=${encodeURIComponent(prefix)}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.values as Record<string, unknown>;
};

beforeAll(async () => {
  ctx = await setupTenant();
  other = await setupTenant();
  await taoNguoi(ctx, 'nv-bl22@ketoan.local', 'staff');
  await taoNguoi(ctx, 'nv2-bl22@ketoan.local', 'staff');
  mayA = await dangNhap(ctx, 'nv-bl22@ketoan.local');
  mayB = await dangNhap(ctx, 'nv-bl22@ketoan.local');
  dongNghiep = await dangNhap(ctx, 'nv2-bl22@ketoan.local');
});
afterAll(async () => { await ctx.app.close(); await other.app.close(); });

describe('BL-22 — thẻ, mục ghim, bộ lọc của tôi lưu trên máy chủ (L2-C02)', () => {
  it('L2-C02 vai staff lưu thẻ đang mở, mục ghim, bộ lọc của tôi ở máy A', async () => {
    for (const [key, value] of [['ketoan.ui.tabs', THE], ['ketoan.ui.pins', GHIM], ['bizcity.list.saved_views', BO_LOC]] as const) {
      const r = await call(mayA, 'PUT', `/api/v1/me/meta/${key}`, { value });
      expect(r.status, `${key}: ${JSON.stringify(r.body)}`).toBe(200);
    }
  });

  it('L2-C02 đăng nhập ở máy B (phiên khác) vẫn thấy thẻ, mục ghim, bộ lọc của mình', async () => {
    const ui = await doc(mayB, 'ketoan.ui.');
    expect(ui['ketoan.ui.tabs']).toEqual(THE);
    expect(ui['ketoan.ui.pins']).toEqual(GHIM);
    expect((await doc(mayB, 'bizcity.list.'))['bizcity.list.saved_views']).toEqual(BO_LOC);
  });

  it('L2-C02 người khác cùng đơn vị và người ở đơn vị khác không thấy', async () => {
    for (const c of [dongNghiep, ctx, other]) {
      expect(await doc(c, 'ketoan.ui.')).toEqual({});
      expect((await doc(c, 'bizcity.list.'))['bizcity.list.saved_views']).toBeUndefined();
    }
  });

  it('L2-C02 khoá thẻ / ghim nhận đúng kiểu json; khoá lạ dưới ketoan.ui vẫn bị từ chối', async () => {
    expect((await call(mayA, 'PUT', '/api/v1/me/meta/ketoan.ui.tabs', { value: [] })).status).toBe(200);
    expect(await doc(mayB, 'ketoan.ui.tabs')).toEqual({ 'ketoan.ui.tabs': [] });
    expect((await call(mayA, 'PUT', '/api/v1/me/meta/ketoan.ui.khac', { value: 1 })).status).toBe(400);
  });
});
