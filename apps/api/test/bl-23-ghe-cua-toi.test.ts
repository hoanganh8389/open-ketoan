// [2026-12-21 03:20 PM Võ Hoàng] BL-23 — test UAT66: ghế của tôi (năm trạng thái, có lý do, chỉ của người gọi); ghế không còn hiệu lực bị máy chủ từ chối (đóng góp)
// [2026-12-26 04:07 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Số liệu: CN01 (sẵn có), CN02, CN03; kho KB-1 ở CN02. "nv" vai trò chính Nhân viên (staff):
 *   - vị trí Kế toán tổng hợp tại CN02 (đang hiệu lực);
 *   - vai trò đơn vị "Duyệt thay" tại CN03, hết hạn hôm kia;
 *   - Kế toán tổng hợp tại kho KB-1, từ 3 ngày nữa (chưa tới ngày);
 *   - Kế toán tổng hợp tại CN03, đã thu hồi (lý do "Chuyển công tác");
 *   - vai trò đơn vị "Tạm ngừng" tại CN02, vai trò bị tắt;
 *   - vai trò đơn vị "Duyệt thay" tại CN02, hết hạn 40 ngày trước (quá 30 ngày: không trả).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let nv = '';
let tok = '';
const bid: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (method: 'GET' | 'POST', url: string, payload?: unknown, cn?: string) => call(ctx, method, url, payload, { authorization: `Bearer ${tok}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) });
/** Ngày theo giờ Việt Nam, lệch `d` ngày so với hôm nay. */
const ngay = (d: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + d * 86_400_000));

interface Ghe { id: string; vaiTro: string | null; vaiTroDonVi: string | null; ten: string | null; loai: string; phamVi: { kieu: string; ma: string | null; ten: string | null; chiNhanh: string[] | null }; tuNgay: string | null; denNgay: string | null; trangThai: string; lyDo: string | null }

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, name] of [['CN02', 'Chi nhánh 02'], ['CN03', 'Chi nhánh 03']]) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: 'KB-1', branchCode: 'CN02', name: 'Kho CN02', isDefault: true }));
  const kho = (ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/warehouses')) as { id: string; code: string }[]).find((w) => w.code === 'KB-1')!;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: 'nv@ghe.local', fullName: 'Nhân viên', role: 'staff', password: 'Ghe@123456' }));
  nv = String(u.id);
  const vaiTro = async (code: string, label: string) => String((ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label, kind: 'job', baseRole: 'staff', reason: 'Vai trò thử' })) as { id: string }).id);
  const duyet = await vaiTro('duyet_thay', 'Duyệt thay');
  const ngung = await vaiTro('tam_ngung', 'Tạm ngừng');
  const gan = async (p: Record<string, unknown>) => String((ok(await call<{ data: { id: string } }>(ctx, 'POST', `/api/v1/users/${nv}/roles`, { reason: 'Gán thử', confirmPassword: 'Test@123', ...p })) as { id: string }).id);
  await gan({ role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: bid.CN02 }, validFrom: ngay(-30) });
  await gan({ tenantRoleId: duyet, scopeType: 'branch', scopeId: bid.CN03, validFrom: ngay(-10), validTo: ngay(-2) });
  await gan({ role: 'vitri-ke-toan-tong-hop', scope: { type: 'warehouse', id: String(kho.id) }, validFrom: ngay(3) });
  const thuHoi = await gan({ role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: bid.CN03 } });
  ok(await call(ctx, 'POST', `/api/v1/users/${nv}/roles/${thuHoi}/revoke`, { reason: 'Chuyển công tác' }));
  await gan({ tenantRoleId: ngung, scopeType: 'branch', scopeId: bid.CN02 });
  const ban = (ok(await call<{ data: { id: string; version: number }[] }>(ctx, 'GET', '/api/v1/roles')) as { id: string; version: number }[]).find((x) => String(x.id) === ngung)!;
  ok(await call(ctx, 'PATCH', `/api/v1/roles/${ngung}`, { isActive: false, version: ban.version, reason: 'Tắt vai trò thử' }));
  await gan({ tenantRoleId: duyet, scopeType: 'branch', scopeId: bid.CN02, validFrom: ngay(-60), validTo: ngay(-40) });
  tok = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'nv@ghe.local', password: 'Ghe@123456' } })).json().data.token;
});

describe('BL-23 — GET /api/v1/quyen-chi-nhanh/ghe-cua-toi', () => {
  it('UAT66 ghế hết hạn, chưa tới ngày, bị thu hồi, vai trò ngừng vẫn hiện, có trạng thái và lý do', async () => {
    const r = ok(await as('GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi')) as { homNay: string; ghe: Ghe[] };
    expect(r.homNay).toBe(ngay(0));
    const tom = r.ghe.map((g) => [g.vaiTro ?? g.ten, g.phamVi.kieu, g.phamVi.ma, g.trangThai]);
    expect(tom).toEqual(expect.arrayContaining([
      ['staff', 'tenant', null, 'hieu-luc'],
      ['Kế toán tổng hợp', 'branch', 'CN02', 'hieu-luc'],
      ['Duyệt thay', 'branch', 'CN03', 'het-han'],
      ['Kế toán tổng hợp', 'warehouse', 'KB-1', 'chua-toi'],
      ['Kế toán tổng hợp', 'branch', 'CN03', 'thu-hoi'],
      ['Tạm ngừng', 'branch', 'CN02', 'vai-tro-ngung'],
    ]));
    expect(r.ghe).toHaveLength(6); // ghế hết hạn quá 30 ngày không trả
    expect(r.ghe[0]!.id).toBe('chinh');
    expect(r.ghe.find((g) => g.trangThai === 'thu-hoi')!.lyDo).toBe('Chuyển công tác');
    const kho = r.ghe.find((g) => g.phamVi.kieu === 'warehouse')!;
    expect(kho.phamVi).toMatchObject({ ten: 'Kho CN02', chiNhanh: ['CN02'] });
    expect(kho.tuNgay).toBe(ngay(3));
    expect(r.ghe.find((g) => g.id === 'chinh')!.phamVi.chiNhanh).toBeNull();
    expect(r.ghe.find((g) => g.phamVi.ma === 'CN02' && g.trangThai === 'hieu-luc')!.phamVi.ten).toBe('Chi nhánh 02');
  });

  it('UAT66 chỉ trả ghế của chính người gọi; chưa đăng nhập thì bị từ chối', async () => {
    const chu = ok(await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi')) as { ghe: Ghe[] };
    expect(chu.ghe.map((g) => g.id)).toEqual(['chinh']);
    expect((await call(ctx, 'GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi', undefined, { authorization: '' })).status).toBe(401);
  });

  it('UAT66 gọi thẳng API với ghế không còn hiệu lực bị từ chối: chi nhánh của ghế hết hạn / thu hồi ngoài phạm vi', async () => {
    ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (test)' }));
    const q = ok(await as('GET', '/api/v1/quyen-chi-nhanh')) as { branches: string[] };
    expect(q.branches).toEqual(['CN02']); // CN03 chỉ có ghế hết hạn / thu hồi; kho KB-1 chưa tới ngày
    const r = await as('POST', '/api/v1/kho/kiem-ke', { countDate: ngay(0), branchCode: 'CN03', purpose: 'Thử ghế hết hạn' }, 'CN03');
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('BRANCH_OUT_OF_SCOPE');
  });
});
