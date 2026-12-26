// [2026-12-25 11:42 PM Võ Hoàng] BL-26 — test UAT69 trên máy chủ thật: ghế Kho 109 gọi thẳng dữ liệu Kho 106 bị từ chối, không trả số liệu; ghế đúng kho thì đọc được (đóng góp)
// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * UAT69 (FR69, W03): "Bình chuyển sang kho 109 ngày 20/12: thẻ của kho 106 khoá, nêu lý do, không hiện số liệu."
 * Giao diện khoá thẻ (apps/web/src/lib/bl-26-xet-quyen-the.test.ts); tệp này chứng minh phần máy chủ: thẻ cũ còn mở mà gọi thẳng
 * API thì máy chủ vẫn chặn — ẩn ở giao diện không thay được chặn ở máy chủ.
 *
 * Số liệu (giả): chi nhánh K106, K109, mỗi chi nhánh một kho (KHO-106, KHO-109). Vai trò đơn vị "Thủ kho" (xem / lập kiểm kê).
 * Bình, vai trò chính Người xem:
 *   - Thủ kho @ kho KHO-106 tới HÔM QUA (đã hết hạn — đã chuyển đi);
 *   - Thủ kho @ kho KHO-109 từ HÔM NAY.
 * Chủ đơn vị lập sẵn một biên bản kiểm kê ở mỗi chi nhánh. Bật giới hạn theo chi nhánh (`bizcity.authz.branch_scope`).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tok = '';
const bid: Record<string, string> = {};
const wid: Record<string, string> = {};
const bb: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
/** Bình gọi API; `cn` = chi nhánh đang làm việc gửi trong header (giao diện gửi theo ghế đang ngồi). */
const binh = (method: 'GET' | 'POST', url: string, payload?: unknown, cn?: string) => call(ctx, method, url, payload, { authorization: `Bearer ${tok}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) });
/** Ngày theo giờ Việt Nam, lệch `d` ngày so với hôm nay. */
const ngay = (d: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + d * 86_400_000));
const MUC_DICH = { K106: 'Kiểm kê định kỳ kho 106 (giả)', K109: 'Kiểm kê định kỳ kho 109 (giả)' } as const;

interface Ghe { vaiTro: string | null; ten: string | null; phamVi: { kieu: string; ma: string | null; chiNhanh: string[] | null }; trangThai: string }

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['K106', 'K109']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const [code, cn] of [['KHO-106', 'K106'], ['KHO-109', 'K109']] as const) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: cn, name: `Kho ${code.slice(4)}`, isDefault: true }));
  for (const w of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/warehouses')) as { id: string; code: string }[]) wid[w.code] = String(w.id);

  const vt = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code: 'thu_kho', label: 'Thủ kho', kind: 'job', baseRole: 'staff', reason: 'Vai trò thử' })) as { id: string };
  for (const p of ['kho:stock-count-read', 'kho:stock-count-create']) ok(await call(ctx, 'POST', `/api/v1/roles/${vt.id}/rules`, { permission: p, effect: 'allow', reason: 'Luật thử' }));
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: 'binh@uat69.local', fullName: 'Bình', role: 'staff', password: 'Uat69@12345' })) as { id: string };
  // xem toàn đơn vị như vai chính Người xem cũ (Kiểm soát nội bộ, chỉ xem); ghi theo ghế Thủ kho từng kho bên dưới
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'tenant' }, reason: 'Xem toàn đơn vị (test)', confirmPassword: 'Test@123' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: vt.id, scopeType: 'warehouse', scopeId: wid['KHO-106'], validFrom: ngay(-60), validTo: ngay(-1), reason: 'Thủ kho kho 106 (đã chuyển đi)' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: vt.id, scopeType: 'warehouse', scopeId: wid['KHO-109'], validFrom: ngay(0), reason: 'Thủ kho kho 109 từ hôm nay' }));

  for (const cn of ['K106', 'K109'] as const) {
    const d = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/kho/kiem-ke', { countDate: ngay(-2), branchCode: cn, warehouseCode: `KHO-${cn.slice(1)}`, purpose: MUC_DICH[cn] }, { 'x-chi-nhanh': cn })) as { id: string };
    bb[cn] = String(d.id);
  }
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (test)' }));
  tok = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'binh@uat69.local', password: 'Uat69@12345' } })).json().data.token;
});

describe('BL-26 — máy chủ xét quyền theo ghế: ghế Kho 109 không đọc được dữ liệu Kho 106', () => {
  it('UAT69 ghế của Bình: Thủ kho @ KHO-109 đang hiệu lực, Thủ kho @ KHO-106 đã hết hạn; phạm vi làm việc chỉ còn K109', async () => {
    const g = ok(await binh('GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi')) as { ghe: Ghe[] };
    const tk = g.ghe.filter((x) => x.ten === 'Thủ kho').map((x) => [x.phamVi.ma, x.phamVi.chiNhanh, x.trangThai]);
    expect(tk).toEqual(expect.arrayContaining([['KHO-109', ['K109'], 'hieu-luc'], ['KHO-106', ['K106'], 'het-han']]));
    const q = ok(await binh('GET', '/api/v1/quyen-chi-nhanh')) as { branches: string[] };
    expect(q.branches).toEqual(['K109']);
  });

  it('UAT69 thẻ Kho 106 còn mở, gọi thẳng biên bản của Kho 106: 403 BRANCH_OUT_OF_SCOPE, không trả số liệu', async () => {
    const r = await binh('GET', `/api/v1/kho/kiem-ke/${bb.K106}`, undefined, 'K109');
    expect(r.status).toBe(403);
    const than = JSON.stringify(r.body);
    expect(than).toContain('BRANCH_OUT_OF_SCOPE');
    expect(than).not.toContain(MUC_DICH.K106);
    expect((r.body as { data?: unknown }).data).toBeUndefined();
  });

  it('UAT69 gửi header chi nhánh của kho cũ (K106) cũng không qua: chi nhánh lấy từ bản ghi, ghế K106 đã hết hạn', async () => {
    const r = await binh('GET', `/api/v1/kho/kiem-ke/${bb.K106}`, undefined, 'K106');
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toContain(MUC_DICH.K106);
  });

  it('UAT69 danh sách lọc theo chi nhánh Kho 106: 403; không lọc: chỉ có biên bản Kho 109', async () => {
    const r = await binh('GET', '/api/v1/kho/kiem-ke?branchCodes=K106', undefined, 'K109');
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('BRANCH_OUT_OF_SCOPE');
    const ds = ok(await binh('GET', '/api/v1/kho/kiem-ke', undefined, 'K109')) as { id: string | number; branchCode: string }[];
    expect(ds.map((x) => String(x.id))).toContain(bb.K109);
    expect(ds.map((x) => String(x.id))).not.toContain(bb.K106);
    expect(ds.every((x) => x.branchCode === 'K109')).toBe(true);
  });

  it('UAT69 ghế đang ngồi đúng kho (Kho 109): đọc được biên bản của Kho 109', async () => {
    const d = ok(await binh('GET', `/api/v1/kho/kiem-ke/${bb.K109}`, undefined, 'K109')) as { branchCode: string; purpose: string };
    expect(d).toMatchObject({ branchCode: 'K109', purpose: MUC_DICH.K109 });
  });

  it('UAT69 ghi vào Kho 106 bằng ghế đã hết hạn: 403 BRANCH_OUT_OF_SCOPE', async () => {
    const r = await binh('POST', '/api/v1/kho/kiem-ke', { countDate: ngay(0), branchCode: 'K106', warehouseCode: 'KHO-106', purpose: 'Thử ghi bằng ghế cũ' }, 'K106');
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('BRANCH_OUT_OF_SCOPE');
  });
});
