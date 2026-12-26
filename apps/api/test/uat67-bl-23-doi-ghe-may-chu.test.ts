// [2026-12-26 12:07 AM Võ Hoàng] BL-23 — test UAT67 (đề mới 26/12) trên máy chủ thật: đổi chi nhánh / ghế thì tình trạng thẻ (dùng tiếp / chỉ xem / khoá) tính từ quyền máy chủ trả về khớp đúng điều máy chủ cho làm (đóng góp)
/**
 * UAT67 (FR67, W02), đề viết lại 26/12/2026 (hộp "Đổi nơi làm việc" + bảng báo trước đã gỡ ở 53d2fd376, HT12-CHUAN):
 *   "Đổi chi nhánh / ghế: mỗi thẻ đang mở tự xét lại quyền theo nơi làm việc mới — dùng tiếp, chỉ xem hay khoá — và quyền máy chủ
 *    trả về khớp tình trạng đó: dùng tiếp thì đọc và ghi được, chỉ xem thì đọc được nhưng ghi bị từ chối, khoá thì đọc bị từ chối."
 *
 * Tình trạng thẻ tính như giao diện (`apps/web/src/lib/ghe.ts`: `xetTheTheoGhe` → `tinhTrangThe`), từ dữ liệu máy chủ trả:
 *   chi nhánh ngoài phạm vi ghế (GET /api/v1/quyen-chi-nhanh `branches`) ⇒ khoá; mất quyền xem của màn ⇒ khoá;
 *   còn xem, không còn quyền ghi nào của màn ⇒ chỉ xem; còn ít nhất một quyền ghi ⇒ dùng tiếp.
 * Quyền ở chi nhánh = quyền toàn đơn vị (`/auth/me`) + quyền thêm tại chi nhánh − Cấm tại chi nhánh (cùng công thức `quyenTai`).
 * Thẻ thử: màn KHO02 "Kiểm kê kho" (`/kho/kiem-ke`, khai ở apps/web/src/screens/kho.ts): xem = kho:stock-count-read, ghi = các thao tác còn lại.
 *
 * Số liệu (giả): CN02, CN03, CN04. Lan, vai trò chính Người xem, bật giới hạn theo chi nhánh:
 *   - vai trò đơn vị "Thủ kho" (xem + lập + sửa kiểm kê) @ CN02;
 *   - vai trò đơn vị "Xem kho" (chỉ xem kiểm kê) @ CN03;
 *   - CN04: không có ghế.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tok = '';
const bid: Record<string, string> = {};
const bb: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const lan = (method: 'GET' | 'POST', url: string, payload?: unknown, cn?: string) => call(ctx, method, url, payload, { authorization: `Bearer ${tok}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) });
const ngay = (d: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + d * 86_400_000));

/** Thao tác của màn KHO02 (bản chép từ apps/web/src/screens/kho.ts). */
const KHO02 = {
  xem: 'kho:stock-count-read',
  ghi: ['kho:stock-count-create', 'kho:stock-count-update', 'kho:stock-count-record', 'kho:stock-count-unrecord', 'kho:stock-count-verify', 'kho:stock-count-decide', 'kho:stock-count-decide-cancel'],
};
type TinhTrang = 'dung-tiep' | 'chi-xem' | 'khoa';
interface QuyenCn { branches: string[] | null; theoChiNhanh: Record<string, string[]>; camTheoChiNhanh: Record<string, string[]> }

/** Tình trạng thẻ KHO02 khi làm việc ở `cn`, chỉ từ dữ liệu máy chủ trả (như giao diện tính). */
async function tinhTrangTai(cn: string): Promise<TinhTrang> {
  const me = ok(await lan('GET', '/api/v1/auth/me')) as { permissions: string[] };
  const q = ok(await lan('GET', '/api/v1/quyen-chi-nhanh')) as QuyenCn;
  if (q.branches && !q.branches.includes(cn)) return 'khoa';
  const cam = q.camTheoChiNhanh[cn] ?? [];
  const co = (p: string) => !cam.includes(p) && (me.permissions.includes(p) || !!q.theoChiNhanh[cn]?.includes(p));
  if (!co(KHO02.xem)) return 'khoa';
  return KHO02.ghi.some(co) ? 'dung-tiep' : 'chi-xem';
}
/** Điều máy chủ thật sự cho làm ở `cn`: đọc biên bản của chi nhánh đó, lập biên bản mới ở chi nhánh đó. */
async function mayChuChoLam(cn: string): Promise<{ doc: number; ghi: number }> {
  const doc = await lan('GET', `/api/v1/kho/kiem-ke/${bb[cn]}`, undefined, cn);
  const ghi = await lan('POST', '/api/v1/kho/kiem-ke', { countDate: ngay(0), branchCode: cn, purpose: `Thử ghi ở ${cn} (giả)` }, cn);
  return { doc: doc.status, ghi: ghi.status };
}
const MONG: Record<TinhTrang, (r: { doc: number; ghi: number }) => void> = {
  'dung-tiep': (r) => { expect(r.doc).toBe(200); expect(r.ghi).toBeLessThan(300); },
  'chi-xem': (r) => { expect(r.doc).toBe(200); expect(r.ghi).toBe(403); },
  khoa: (r) => { expect(r.doc).toBe(403); expect(r.ghi).toBe(403); },
};

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['CN02', 'CN03', 'CN04']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  const vaiTro = async (code: string, label: string, quyen: string[]) => {
    const v = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label, kind: 'job', baseRole: 'viewer', reason: 'Vai trò thử' })) as { id: string };
    for (const p of quyen) ok(await call(ctx, 'POST', `/api/v1/roles/${v.id}/rules`, { permission: p, effect: 'allow', reason: 'Luật thử' }));
    return v.id;
  };
  const thuKho = await vaiTro('thu_kho', 'Thủ kho', ['kho:stock-count-read', 'kho:stock-count-create', 'kho:stock-count-update']);
  const xemKho = await vaiTro('xem_kho', 'Xem kho', ['kho:stock-count-read']);
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: 'lan@uat67.local', fullName: 'Lan', role: 'viewer', password: 'Uat67@12345' })) as { id: string };
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: thuKho, scopeType: 'branch', scopeId: bid.CN02, validFrom: ngay(-30), reason: 'Ghế thủ kho CN02' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: xemKho, scopeType: 'branch', scopeId: bid.CN03, validFrom: ngay(-30), reason: 'Ghế xem kho CN03' }));
  for (const cn of ['CN02', 'CN03', 'CN04']) {
    const d = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/kho/kiem-ke', { countDate: ngay(-1), branchCode: cn, purpose: `Kiểm kê ${cn} (giả)` }, { 'x-chi-nhanh': cn })) as { id: string };
    bb[cn] = String(d.id);
  }
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (test)' }));
  tok = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'lan@uat67.local', password: 'Uat67@12345' } })).json().data.token;
});

describe('BL-23 — đổi nơi làm việc: tình trạng thẻ khớp quyền máy chủ', () => {
  it('UAT67 quyền máy chủ trả về cho từng nơi làm việc: CN02 dùng tiếp, CN03 chỉ xem, CN04 khoá', async () => {
    const q = ok(await lan('GET', '/api/v1/quyen-chi-nhanh')) as QuyenCn;
    expect([...(q.branches ?? [])].sort()).toEqual(['CN02', 'CN03']);
    expect(await tinhTrangTai('CN02')).toBe('dung-tiep');
    expect(await tinhTrangTai('CN03')).toBe('chi-xem');
    expect(await tinhTrangTai('CN04')).toBe('khoa');
  });

  it('UAT67 đổi liên tục CN02 → CN03 → CN04 → CN02: mỗi lần đổi, điều máy chủ cho làm đúng như tình trạng thẻ đã tính', async () => {
    const duong = ['CN02', 'CN03', 'CN04', 'CN02'];
    const ket: string[] = [];
    for (const cn of duong) {
      const tt = await tinhTrangTai(cn);
      MONG[tt](await mayChuChoLam(cn));
      ket.push(`${cn}:${tt}`);
    }
    expect(ket).toEqual(['CN02:dung-tiep', 'CN03:chi-xem', 'CN04:khoa', 'CN02:dung-tiep']);
  });

  it('UAT67 thẻ khoá: máy chủ nêu lý do bằng mã, không trả số liệu của biên bản', async () => {
    const r = await lan('GET', `/api/v1/kho/kiem-ke/${bb.CN04}`, undefined, 'CN04');
    expect(r.status).toBe(403);
    const than = JSON.stringify(r.body);
    expect(than).toContain('BRANCH_OUT_OF_SCOPE');
    expect(than).not.toContain('Kiểm kê CN04 (giả)');
  });

  it('UAT67 thẻ chỉ xem: đọc được biên bản, lệnh ghi bị từ chối vì thiếu quyền (không phải ngoài phạm vi)', async () => {
    const d = ok(await lan('GET', `/api/v1/kho/kiem-ke/${bb.CN03}`, undefined, 'CN03')) as { branchCode: string };
    expect(d.branchCode).toBe('CN03');
    const r = await lan('POST', '/api/v1/kho/kiem-ke', { countDate: ngay(0), branchCode: 'CN03', purpose: 'Thử ghi chỉ xem (giả)' }, 'CN03');
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toContain('BRANCH_OUT_OF_SCOPE');
  });
});
