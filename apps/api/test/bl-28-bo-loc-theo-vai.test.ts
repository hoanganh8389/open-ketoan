// [2026-12-22 09:05 AM Võ Hoàng] BL-28 — bộ lọc dùng chung theo vai trên máy chủ thật (UAT80): kế toán trưởng chia sẻ, người khác chỉ đọc; bộ lọc chỉ là chuỗi lọc,
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
//   không mang số liệu; vai khác không thấy bộ lọc của vai được chọn. Ca theo vai chạy khi lõi đang ghim có `roles` (open-silk #895) (đóng góp)
// [2026-12-23 09:26 AM Võ Hoàng] BL-28 — lõi 0.9.11 đã có `roles`: bỏ điều kiện bỏ qua (ca theo vai luôn chạy); thêm ca mọi vai ở ô chọn đều được máy chủ nhận, vai lạ bị từ chối (đóng góp)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

// [2026-12-28 11:12 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI — lõi đang ghim đã nhận vai trò của đơn vị ở bộ lọc dùng chung chưa (open-backend #1095: lưu kiểm tenant_roles)
const LOI_NHAN_VI_TRI = readFileSync(fileURLToPath(new URL('../../../node_modules/@bizcity/platform/dist/core/shared-views.js', import.meta.url)), 'utf8').includes('tenant_roles');

let ctx: TestCtx, other: TestCtx, keToan: TestCtx, chiXem: TestCtx;
const MAT_KHAU = 'Pass@12345';
const MAN = 'mua-hang.chung-tu';

/** Thành viên (staff); viTri: vị trí (vai trò nền) giao toàn đơn vị — bỏ trống = chưa giao vị trí nào. */
async function nguoi(email: string, viTri?: string): Promise<TestCtx> {
  const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: MAT_KHAU });
  expect(u.status).toBe(201);
  if (viTri) expect((await ganViTri(ctx, String(u.body.data.id), viTri)).status).toBeLessThan(300);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...ctx, token: r.json().data.token };
}
const ds = async (c: TestCtx) => {
  const r = await call(c, 'GET', `/api/v1/views/shared/${MAN}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as { items: { name: string; search: string; roles?: string[] }[]; canWrite: boolean };
};

beforeAll(async () => {
  ctx = await setupTenant();
  other = await setupTenant();
  keToan = await nguoi('kt-bl28@ketoan.local', VI_TRI.keToanTongHop);
  chiXem = await nguoi('xem-bl28@ketoan.local');
});
afterAll(async () => { await ctx.app.close(); await other.app.close(); });

describe('BL-28 — bộ lọc dùng chung theo vai (UAT80)', () => {
  it('UAT80 chủ đơn vị chia sẻ bộ lọc cho cả đơn vị; kế toán và người chỉ xem cùng thấy, không ghi được', async () => {
    const r = await call(ctx, 'POST', `/api/v1/views/shared/${MAN}`, { name: 'Tháng này', search: 'f.ngay.gte=2026-12-01', scope: 'tenant' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    for (const c of [keToan, chiXem]) {
      const v = await ds(c);
      expect(v.items.map((x) => x.name)).toContain('Tháng này');
      expect(v.canWrite).toBe(false);
    }
    expect((await call(keToan, 'POST', `/api/v1/views/shared/${MAN}`, { name: 'X', search: '', scope: 'tenant' })).status).toBe(403);
  });

  it('UAT80 bộ lọc dùng chung chỉ lưu cách lọc: không có dòng hay số liệu, mỗi người mở ra theo quyền của mình', async () => {
    const v = (await ds(chiXem)).items.find((x) => x.name === 'Tháng này')!;
    expect(Object.keys(v).sort()).toEqual(expect.arrayContaining(['name', 'search']));
    expect(Object.keys(v).filter((k) => !['name', 'search', 'scope', 'branchId', 'branchCode', 'roles', 'by', 'at'].includes(k))).toEqual([]);
  });

  it('UAT80 đơn vị khác không thấy bộ lọc dùng chung', async () => {
    expect((await ds(other)).items).toEqual([]);
  });

  it('UAT80 chia sẻ cho vị trí Kế toán tổng hợp: người giữ vị trí thấy, vai khác không thấy (kể cả gọi thẳng API)', async () => {
    const r = await call(ctx, 'POST', `/api/v1/views/shared/${MAN}`, { name: 'Chờ ghi sổ', search: 'f.status.eq=cho', scope: 'tenant', roles: [VI_TRI.keToanTongHop] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect((await ds(keToan)).items.map((x) => x.name)).toContain('Chờ ghi sổ');
    expect((await ds(chiXem)).items.map((x) => x.name)).not.toContain('Chờ ghi sổ');
    expect((await ds(ctx)).items.find((x) => x.name === 'Chờ ghi sổ')?.roles).toEqual([VI_TRI.keToanTongHop]);
  });

  // [2026-12-28 10:43 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI — ô chọn vai lấy GET /api/v1/views/share-roles (vai trò loại công việc của đơn vị), không còn ROLES
  it('UAT80 ô chọn vai: người chia sẻ (settings:write) đọc được vai trò loại công việc đang dùng; người khác bị từ chối', async () => {
    const r = await call(ctx, 'GET', '/api/v1/views/share-roles');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const ma = (r.body.data as { items: { code: string; label: string }[] }).items.map((x) => x.code);
    expect(ma).toContain(VI_TRI.keToanTongHop);
    expect(ma.every((x) => !['owner', 'staff'].includes(x))).toBe(true);
    expect((await call(keToan, 'GET', '/api/v1/views/share-roles')).status).toBe(403);
  });

  // Cần lõi có #1095 (chờ đợt phát hành chung): lõi cũ chỉ nhận vai hệ thống nên mọi vị trí ở ô chọn bị từ chối. Ca bỏ qua không tính đạt.
  it.skipIf(!LOI_NHAN_VI_TRI)('UAT80 mọi vai ở ô chọn đều được máy chủ nhận; vai lạ bị từ chối, không lưu', async () => {
    const ma = ((await call(ctx, 'GET', '/api/v1/views/share-roles')).body.data as { items: { code: string }[] }).items.map((x) => x.code).slice(0, 20);
    const r = await call(ctx, 'POST', `/api/v1/views/shared/${MAN}`, { name: 'Mọi vai', search: 'f.kho.eq=K1', scope: 'tenant', roles: ma });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const bad = await call(ctx, 'POST', `/api/v1/views/shared/${MAN}`, { name: 'Vai lạ', search: '', scope: 'tenant', roles: ['khong-co-vai'] });
    expect(bad.status).toBe(400);
    expect((await ds(ctx)).items.map((x) => x.name)).not.toContain('Vai lạ');
  });
});
