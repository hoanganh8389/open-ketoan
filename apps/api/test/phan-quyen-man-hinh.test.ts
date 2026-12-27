// [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: phân quyền theo màn × thao tác do phân hệ đăng ký (Kho: KHO01, KHO02) (đóng góp)
// [2026-12-26 04:03 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Quyền Kho khai ở modules/phan-quyen/permissions/kho.json, route gác bằng perm(...). Kiểm:
 * - danh mục quyền (GET /api/v1/permissions) có quyền gác từng thao tác;
 * - không ai mất quyền: Thủ kho (vị trí nền) làm đủ thao tác kho của mình; Kiểm soát nội bộ (vị trí chỉ xem) chỉ xem;
 * - vai trò của đơn vị chỉ Cho quyền chi tiết → chỉ làm đúng thao tác đó; Cấm quyền chi tiết → thao tác đó bị chặn.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx, permissionCatalog, ganViTri, VI_TRI } from './helpers.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tokens[who]}` });
const draft = { countDate: '2026-11-30', branchCode: 'CN01', purpose: 'Thử phân quyền' };

async function addUser(key: string, viTri: string) {
  const email = `${key}@pqmh.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Pqmh@12345' }));
  ids[key] = String(u.id);
  if (viTri !== 'staff') ok(await ganViTri(ctx, ids[key]!, viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pqmh@12345' } })).json().data.token;
}
async function role(code: string, kind: 'job' | 'restriction', rules: { permission: string; effect: 'allow' | 'deny' }[], baseRole?: string) {
  const r = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label: code, kind, ...(baseRole ? { baseRole } : {}), reason: 'Vai trò thử phân quyền màn' }));
  for (const x of rules) ok(await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { ...x, reason: 'Luật thử phân quyền màn', confirmPassword: 'Test@123' }));
  return r.id;
}

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: 'KA-1', branchCode: 'CN01', name: 'Kho hàng', isDefault: true }));
  await addUser('ketoan', VI_TRI.thuKho);
  await addUser('xem', VI_TRI.kiemSoat);
  await addUser('lapkk', 'staff');
  await addUser('kthan', VI_TRI.keToanHangHoa);
  // Nhân viên (chưa giao vị trí) + vai trò "Lập biên bản kiểm kê": chỉ Cho thêm / sửa nháp, không Cho ghi nhận
  const lap = await role('lap_kiem_ke', 'job', [{ permission: 'kho:stock-count-create', effect: 'allow' }, { permission: 'kho:stock-count-update', effect: 'allow' }], 'staff');
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.lapkk}/roles`, { tenantRoleId: lap, reason: 'Gán thử', confirmPassword: 'Test@123' }));
  // Kế toán hàng hoá + vai trò hạn chế: Cấm quyết định xử lý kiểm kê, Cấm huỷ phiếu chuyển kho
  const han = await role('han_che_kho', 'restriction', [{ permission: 'kho:stock-count-decide', effect: 'deny' }, { permission: 'kho:transfer-cancel', effect: 'deny' }]);
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.kthan}/roles`, { tenantRoleId: han, reason: 'Gán thử' }));
});

describe('Sổ đăng ký màn hình', () => {
  it('danh mục quyền có quyền Kho gác từng thao tác', async () => {
    const ds = await permissionCatalog(ctx);
    expect(['kho:transfer-update','kho:transfer-receive','kho:stock-count-decide'].filter((k) => !ds.has(k))).toEqual([]);
  });


  // [2026-12-09 kiennt] NT-KHO-011 — KHO02 thôi kéo theo: quyết định / huỷ quyết định / bỏ ghi nhận kiểm kê chỉ Kế toán trưởng (theo `roles` của manifest) (đóng góp)
  it('quyền hiệu lực ở /auth/me: Thủ kho có quyền chi tiết theo vị trí (không tự có quyết định xử lý kiểm kê), Kiểm soát nội bộ chỉ quyền xem', async () => {
    const kt = (ok(await as('ketoan', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(kt).toEqual(expect.arrayContaining(['kho:transfer-update', 'kho:transfer-receive', 'kho:stock-count-record']));
    expect(kt).not.toContain('kho:stock-count-decide');
    expect(kt).not.toContain('kho:stock-count-decide-cancel');
    expect(kt).not.toContain('kho:stock-count-unrecord');
    const xem = (ok(await as('xem', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(xem).toEqual(expect.arrayContaining(['kho:transfer-read', 'kho:stock-count-read']));
    expect(xem).not.toContain('kho:stock-count-create');
    expect(xem).not.toContain('kho:transfer-update');
  });
});

describe('Máy chủ gác từng thao tác', () => {
  it('Kiểm soát nội bộ (chỉ xem): xem được, thêm biên bản bị chặn', async () => {
    ok(await as('xem', 'GET', '/api/v1/kho/kiem-ke'));
    expect((await as('xem', 'POST', '/api/v1/kho/kiem-ke', draft)).status).toBe(403);
  });

  it('Vai trò chỉ Cho "lập / sửa nháp": thêm, sửa được; ghi nhận chênh lệch bị chặn', async () => {
    const d = ok(await as('lapkk', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    ok(await as('lapkk', 'PUT', `/api/v1/kho/kiem-ke/${d.id}`, { ...draft, purpose: 'Sửa nháp' }));
    expect((await as('lapkk', 'POST', `/api/v1/kho/kiem-ke/${d.id}/ghi-nhan`, {})).status).toBe(403);
  });

  it('Thủ kho (không hạn chế) làm thao tác kho của mình — không bị 403', async () => {
    const d = ok(await as('ketoan', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    const r = await as('ketoan', 'POST', `/api/v1/kho/kiem-ke/${d.id}/ghi-nhan`, {});
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).not.toBe(403);
  });

  it('Cấm quyền chi tiết: Kế toán hàng hoá có vai trò hạn chế bị chặn đúng thao tác bị Cấm', async () => {
    const d = ok(await as('kthan', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    expect((await as('kthan', 'POST', `/api/v1/kho/kiem-ke/${d.id}/quyet-dinh`, { decisionNo: 'QD1', decisionDate: '2026-11-30', signer: 'A', reasons: {} })).status).toBe(403);
    expect((await as('kthan', 'POST', '/api/v1/kho/transfers/1/cancel', { reason: 'Thử huỷ phiếu' })).status).toBe(403);
    const me = (ok(await as('kthan', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(me).not.toContain('kho:stock-count-decide');
    expect(me).toContain('kho:stock-count-record');
  });

  // [2026-12-27 07:23 AM Nguyễn Văn Thủy] HT12-CHUAN — Sơ đồ ERP 'ai làm': mỗi quyền kèm vị trí nền đang giữ, lấy từ vai-tro-nen.json (đóng góp)
  it('danh mục quyền kèm vị trí nền đang giữ từng quyền (thay vai trò mặc định đã bỏ)', async () => {
    const r = await call<{ data: { groups: { permissions: { key: string; viTri: string[]; roles?: unknown; apiOnly?: true; reservedFor?: string }[] }[] }[] }>(ctx, 'GET', '/api/v1/permissions');
    expect(r.status).toBe(200);
    const ds = r.body.data.flatMap((f) => f.groups.flatMap((g) => g.permissions));
    expect(ds.every((p) => Array.isArray(p.viTri) && p.roles === undefined)).toBe(true);
    expect(ds.find((p) => p.key === 'he-thong:account-read')?.viTri).toContain('Kế toán trưởng');
    // trực tiếp hoặc qua quyền lõi impliedBy (cùng luật P10); miễn quyền chỉ cho khoá API / khai trước
    expect(ds.find((p) => p.key === 'ban-hang:invoice-create')?.viTri.length).toBeGreaterThan(0);
    expect(ds.filter((p) => p.viTri.length === 0 && !p.apiOnly && !p.reservedFor).map((p) => p.key)).toEqual([]);
  });
});
