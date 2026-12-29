// [2026-12-22 11:25 AM Võ Hoàng] L2-01 — test UAT63 + EX10 trên máy chủ thật: ghế-của-tôi trả giờ máy chủ và giờ hết của từng ghế; ghế uỷ quyền quá hạn thì gọi thẳng lệnh duyệt bị từ chối (đóng góp)
// [2026-12-26 04:06 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Số liệu: CN01 (sẵn có), CN02. Bật giới hạn theo chi nhánh. Vai trò đơn vị "Kế toán chi nhánh" (Cho lập / sửa kiểm kê) — ghế thường của Hà.
 *   - "ha1": Kế toán chi nhánh @ CN02 + Kế toán hàng hoá @ CN02 (ghi nhận kiểm kê) uỷ quyền tới HẾT HÔM NAY (còn duyệt được);
 *   - "ha2": Kế toán chi nhánh @ CN02 + Kế toán hàng hoá @ CN02 (ghi nhận kiểm kê) uỷ quyền tới HÔM QUA (quá hạn).
 * Lõi 0.9.8 chỉ có ngày: giờ hết = 00:00 giờ Việt Nam ngày sau "đến ngày". Lõi 0.9.9 (migration 0028, `valid_until`) có giờ phút:
 * ca theo giờ phút chạy khi lõi đang ghim có 0028 (L1-17); ca từ chối theo giờ phút còn cần YC-L1-L201-1 (SQL tự viết của app đọc `valid_until`).
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

/** Lõi đang ghim có giờ phút của lần gán (open-silk 0.9.9, migration 0028) chưa. */
const LOI_CO_GIO = existsSync(fileURLToPath(new URL('../../../node_modules/@bizcity/platform/db/migrations/0028_platform_lan_gan_theo_gio.sql', import.meta.url)));

let ctx: TestCtx;
const bid: Record<string, string> = {};
const uid: Record<string, string> = {};
const tok: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (ai: string, method: 'GET' | 'POST', url: string, payload?: unknown, cn?: string) => call(ctx, method, url, payload, { authorization: `Bearer ${tok[ai]}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) });
/** Ngày theo giờ Việt Nam, lệch `d` ngày so với hôm nay. */
const ngay = (d: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + d * 86_400_000));
/** 00:00 giờ Việt Nam của ngày `d` (YYYY-MM-DD), dạng ISO UTC. */
const nuaDem = (d: string) => new Date(`${d}T00:00:00+07:00`).toISOString();
/** Vị trí uỷ quyền duyệt (ghi nhận) kiểm kê: kho:stock-count-record. */
const UY_QUYEN = 'Kế toán hàng hoá (nhập – xuất)';
const draft = { countDate: ngay(0), branchCode: 'CN02', purpose: 'Thử uỷ quyền hết giờ' };

interface Ghe { id: string; vaiTro: string | null; ten: string | null; phamVi: { ma: string | null }; tuNgay: string | null; denNgay: string | null; tuLuc?: string | null; denLuc?: string | null; trangThai: string }
const gheCua = async (ai: string) => ok(await as(ai, 'GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi')) as { homNay: string; bayGio: string; ghe: Ghe[] };

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Chi nhánh 02' }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: 'KB-1', branchCode: 'CN02', name: 'Kho CN02', isDefault: true }));
  const vt = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code: 'ke_toan_cn', label: 'Kế toán chi nhánh', kind: 'job', baseRole: 'staff', reason: 'Vai trò thử' })) as { id: string };
  for (const p of ['kho:stock-count-create', 'kho:stock-count-update']) ok(await call(ctx, 'POST', `/api/v1/roles/${vt.id}/rules`, { permission: p, effect: 'allow', reason: 'Luật thử' }));
  for (const [ai, denNgay] of [['ha1', ngay(0)], ['ha2', ngay(-1)]] as const) {
    const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: `${ai}@l201.local`, fullName: ai, role: 'staff', password: 'L201@12345' })) as { id: string };
    uid[ai] = String(u.id);
    ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: vt.id, scopeType: 'branch', scopeId: bid.CN02, validFrom: ngay(-30), reason: 'Ghế thường' }));
    ok(await ganViTri(ctx, String(u.id), VI_TRI.keToanHangHoa, { type: 'branch', id: bid.CN02 }, { validFrom: ngay(-3), validTo: denNgay, reason: 'Uỷ quyền duyệt thay' }));
    tok[ai] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: `${ai}@l201.local`, password: 'L201@12345' } })).json().data.token;
  }
});

describe('L2-01 — GET /api/v1/quyen-chi-nhanh/ghe-cua-toi có giờ máy chủ và giờ hết', () => {
  it('UAT63 trả giờ bây giờ của máy chủ (trình duyệt hẹn giờ theo đó, không theo đồng hồ máy)', async () => {
    const t0 = Date.now();
    const r = await gheCua('ha1');
    expect(Math.abs(Date.parse(r.bayGio) - t0)).toBeLessThan(60_000);
    expect(r.homNay).toBe(ngay(0));
  });

  it('UAT63 ghế uỷ quyền tới hết hôm nay: còn hiệu lực, giờ hết = 00:00 giờ Việt Nam ngày mai; ghế không hạn không có giờ hết', async () => {
    const r = await gheCua('ha1');
    const uq = r.ghe.find((g) => g.ten === UY_QUYEN)!;
    expect(uq.trangThai).toBe('hieu-luc');
    expect(uq.denLuc).toBe(nuaDem(ngay(1)));
    expect(uq.tuLuc).toBe(nuaDem(ngay(-3)));
    expect(r.ghe.find((g) => g.ten === 'Kế toán chi nhánh')!.denLuc).toBeNull();
    expect(r.ghe.find((g) => g.id === 'chinh')!.denLuc).toBeNull();
  });

  it('UAT63 ghế uỷ quyền tới hôm qua: đã hết hạn, giờ hết đã qua so với giờ máy chủ', async () => {
    const r = await gheCua('ha2');
    const uq = r.ghe.find((g) => g.ten === UY_QUYEN)!;
    expect(uq.trangThai).toBe('het-han');
    expect(uq.denLuc).toBe(nuaDem(ngay(0)));
    expect(Date.parse(uq.denLuc!)).toBeLessThanOrEqual(Date.parse(r.bayGio));
  });
});

describe('L2-01 — EX10 quá hạn uỷ quyền thì gọi thẳng lệnh duyệt bị từ chối (theo ngày, lõi 0.9.8)', () => {
  it('EX10 còn trong hạn uỷ quyền: ghi nhận kiểm kê ở CN02 không bị chặn vì quyền', async () => {
    const d = ok(await as('ha1', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    expect((await as('ha1', 'POST', `/api/v1/kho/kiem-ke/${d.id}/ghi-nhan`, {})).status).not.toBe(403);
  });

  it('EX10 quá hạn uỷ quyền: vẫn lập được bằng ghế kế toán chi nhánh, gọi thẳng lệnh ghi nhận (duyệt) bị từ chối', async () => {
    const q = ok(await as('ha2', 'GET', '/api/v1/quyen-chi-nhanh')) as { theoChiNhanh: Record<string, string[]> };
    expect(q.theoChiNhanh.CN02).not.toContain('kho:stock-count-record');
    const d = ok(await as('ha2', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    expect((await as('ha2', 'POST', `/api/v1/kho/kiem-ke/${d.id}/ghi-nhan`, {})).status).toBe(403);
  });
});

describe('L2-01 — giờ phút của lần gán (chờ lõi 0.9.9, L1-17)', () => {
  /** Đặt giờ hết của lần uỷ quyền của `ai` (cột 0028, chỉ có khi lõi đã lên bản). */
  // [2026-12-28 10:20 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — ca "còn hiệu lực" chọn giờ hết trước 00:00 hôm nay (hạn theo ngày của ghế là hôm nay, dòng gán chỉ thêm nên không đổi được): trước cộng cứng 2 giờ nên chạy 22–24 giờ VN thì 00:00 đến trước — UAT63 đỏ theo giờ chạy
  /** Giờ hết còn ở tương lai mà vẫn trong hôm nay (giờ VN): tối đa 2 giờ nữa, không quá nửa quãng tới 00:00. */
  const gioConHieuLuc = () => { const nay = Date.now(); return new Date(nay + Math.min(2 * 3600_000, (Date.parse(nuaDem(ngay(1))) - nay) / 2)).toISOString(); };
  const datGioHet = async (ai: string, gio: string) => {
    await sql`UPDATE user_role_assignments SET valid_until = ${gio}::timestamptz WHERE tenant_id = (SELECT id FROM tenants WHERE code = ${ctx.tenantCode}) AND user_id = ${uid[ai]}::bigint
      AND tenant_role_id = (SELECT id FROM tenant_roles WHERE tenant_id = (SELECT id FROM tenants WHERE code = ${ctx.tenantCode}) AND code = ${VI_TRI.keToanHangHoa})`.execute(db);
  };

  it.skipIf(!LOI_CO_GIO)('UAT63 uỷ quyền tới 1 phút trước (trong ngày): ghế-của-tôi báo hết hạn, giờ hết đúng giờ phút', async () => {
    const gio = new Date(Date.now() - 60_000).toISOString();
    await datGioHet('ha1', gio);
    const uq = (await gheCua('ha1')).ghe.find((g) => g.ten === UY_QUYEN)!;
    expect(uq.trangThai).toBe('het-han');
    expect(Date.parse(uq.denLuc!)).toBe(Date.parse(gio));
  });

  it.skipIf(!LOI_CO_GIO)('UAT63 uỷ quyền tới vài giờ nữa trong hôm nay: còn hiệu lực, giờ hết đúng giờ phút', async () => {
    const gio = gioConHieuLuc();
    await datGioHet('ha1', gio);
    const uq = (await gheCua('ha1')).ghe.find((g) => g.ten === UY_QUYEN)!;
    expect(uq.trangThai).toBe('hieu-luc');
    expect(Date.parse(uq.denLuc!)).toBe(Date.parse(gio));
  });

  // Cần thêm YC-L1-L201-1: SQL tự viết của app trên user_role_assignments (quyen-chi-nhanh.ts, role-assignment.service.ts) đọc `valid_until`.
  it.skipIf(!LOI_CO_GIO)('EX10 quá giờ phút uỷ quyền trong ngày: gọi thẳng lệnh ghi nhận (duyệt) bị từ chối', async () => {
    await datGioHet('ha1', new Date(Date.now() - 60_000).toISOString());
    const d = ok(await as('ha1', 'POST', '/api/v1/kho/kiem-ke', draft)) as { id: string };
    expect((await as('ha1', 'POST', `/api/v1/kho/kiem-ke/${d.id}/ghi-nhan`, {})).status).toBe(403);
  });
  // [2026-12-28 10:20 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — SQL tự viết của app (quyen-chi-nhanh.ts) đọc giờ phút như lõi: vị trí TOÀN ĐƠN VỊ hết giờ trong ngày thì thôi làm ở mọi chi nhánh
  it.skipIf(!LOI_CO_GIO)('EX10 vị trí toàn đơn vị hết giờ phút trong ngày: phạm vi chi nhánh về đúng nơi được gán; còn giờ thì vẫn cả đơn vị', async () => {
    const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: 'ha3@l201.local', fullName: 'ha3', role: 'staff', password: 'L201@12345' })) as { id: string };
    const vt = (await sql<{ id: string }>`SELECT id::text FROM tenant_roles WHERE tenant_id = (SELECT id FROM tenants WHERE code = ${ctx.tenantCode}) AND code = 'ke_toan_cn'`.execute(db)).rows[0]!.id;
    ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: vt, scopeType: 'branch', scopeId: bid.CN02, validFrom: ngay(-30), reason: 'Ghế thường' }));
    ok(await ganViTri(ctx, String(u.id), VI_TRI.keToanHangHoa, { type: 'tenant' }, { validFrom: ngay(-3), reason: 'Uỷ quyền cả đơn vị' }));
    tok.ha3 = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'ha3@l201.local', password: 'L201@12345' } })).json().data.token;
    const gioHet = async (gio: string) => sql`UPDATE user_role_assignments SET valid_until = ${gio}::timestamptz
      WHERE user_id = ${u.id}::bigint AND scope_type = 'tenant'`.execute(db);
    const phamVi = async () => (ok(await as('ha3', 'GET', '/api/v1/quyen-chi-nhanh')) as { branches: string[] | null }).branches;
    await gioHet(new Date(Date.now() + 2 * 3600_000).toISOString());
    expect(await phamVi()).toBeNull();
    await gioHet(new Date(Date.now() - 60_000).toISOString());
    expect(await phamVi()).toEqual(['CN02']);
  });
});
