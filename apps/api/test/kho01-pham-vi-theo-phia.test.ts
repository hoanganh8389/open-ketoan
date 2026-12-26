// [2026-12-19 03:26 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-24 (P0 B-lite): KHO01 tính phạm vi chi nhánh theo phía của bản ghi; ca đang sai viết it.fails
// [2026-12-26 05:01 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-028 · 82 §4 — KHO01 PHẠM VI THEO PHÍA. Công tắc `bizcity.authz.branch_scope` bật; kho tổng PT và cửa hàng SD; Bình là thủ kho
 * chỉ ở PT, Lan là thủ kho chỉ ở SD. Mỗi lệnh `/api/v1/kho/transfers/:id…` phải tính phạm vi theo phía của BẢN GHI:
 *   một trong hai phía:       GET /:id;
 *   nguồn (from_branch_code): PUT /:id, cancel, ship, split-z, adjust, adjust-approve, adjust-cancel, einvoice;
 *   đích (to_branch_code):    receive, unreceive, reject, adjust-confirm, return, settle.
 * Header X-Chi-Nhanh không bao giờ quyết định phạm vi của lệnh theo mã.
 * P0 (S028-24) viết H1, H2, H5–H7 bằng `it.fails` (đỏ đúng câu kiểm quyền); P1 (S028-25) vá và lật sang `it`. Còn `it.fails`: H4 (tự duyệt), chờ SoD ở P4.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const D = (n: number) => new Date(Date.UTC(2026, 9, n)).toISOString().slice(0, 10);
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};
type T = { id: string; status: string };
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, cn?: string) =>
  call(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) });
const line = (qty: number) => [{ lineKey: 'a', sku: 'PV-SUA', name: 'Sữa thử phạm vi', unit: 'hộp', qty }];
/** Phiếu PT → SD do chủ đơn vị lập (không qua hook phạm vi). `draft` = nháp, còn lại = đã duyệt xuất. */
const phieu = async (n: number, draft = false) =>
  ok(await call<{ data: T }>(ctx, 'POST', '/api/v1/kho/transfers', { docDate: D(n), fromBranchCode: 'PT', toBranchCode: 'SD', ...(draft ? { mode: 'draft' } : {}), lines: line(2) }));

async function thuKho(key: string, email: string, fullName: string, cn: string) {
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName, role: 'staff', password: 'PhamVi@12345' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: bid[cn] }, reason: `Thủ kho tại ${cn} (thử)`, confirmPassword: 'Test@123' }));
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'PhamVi@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, name] of [['PT', 'Kho tổng Phú Thọ'], ['SD', 'CH Sơn Dương'], ['TD', 'CH Tam Dương']]) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const [code, cn] of [['PT-HH', 'PT'], ['SD-HH', 'SD']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: cn, name: `Kho ${cn}`, isDefault: true }));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-PV1', branchCode: 'PT', docNo: 'NM-PV1', docDate: D(1), partner: { code: 'NCC-PV', name: 'NCC' },
    lines: [{ lineKey: 'l1', sku: 'PV-SUA', name: 'Sữa thử phạm vi', unit: 'hộp', qty: 500, lotNo: 'L1', expDate: '2027-12-31', amountBeforeTax: 50000000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 50000000, tax: 0, total: 50000000 },
  }));
  await thuKho('binh', 'binh@pham-vi.local', 'Bình Thủ Kho PT', 'PT');
  await thuKho('lan', 'lan@pham-vi.local', 'Lan Thủ Kho SD', 'SD');
  await thuKho('hoa', 'hoa@pham-vi.local', 'Hoa Thủ Kho TD', 'TD');
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (thử)' }));
});
afterAll(async () => { await ctx.app.close(); });

describe('KHO01 — phạm vi chi nhánh theo phía của bản ghi (công tắc bật)', () => {
  it('H0 đối chứng: Lan (chỉ SD) lập phiếu xuất từ PT → 403', async () => {
    const r = await as('lan', 'POST', '/api/v1/kho/transfers', { docDate: D(5), fromBranchCode: 'PT', toBranchCode: 'SD', mode: 'draft', lines: line(1) });
    expect(r.status).toBe(403);
  });

  it('đối chứng dương: Bình (PT) duyệt xuất phiếu nháp ở PT do người khác lập → được', async () => {
    const d = await phieu(5, true);
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${d.id}/ship`, {}, 'PT')).status).toBeLessThan(300);
  });

  it('H1 ship: Lan (chỉ SD) + header SD duyệt xuất phiếu nháp xuất từ PT → 403', async () => {
    const d = await phieu(6, true);
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${d.id}/ship`, {}, 'SD')).status).toBe(403);
  });

  it('H2a reject: Lan (bên nhận SD) từ chối được', async () => {
    const a = await phieu(7);
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/reject`, { reason: 'Không nhận hàng' }, 'SD')).status).toBeLessThan(300);
  });

  it('H2b reject: Bình (bên xuất PT) không từ chối thay bên nhận → 403', async () => {
    const a = await phieu(8);
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/reject`, { reason: 'Bên xuất tự từ chối' }, 'PT')).status).toBe(403);
  });

  it('H3 receive: Bình (chỉ PT) nhận thay ở SD → 403', async () => {
    const a = await phieu(9);
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/receive`, {}, 'PT')).status).toBe(403);
  });

  // [2026-12-24 04:56 PM kiennt] BL-04 — đã có luật tách người lập và người duyệt (lyDoKhongDuyetXuat): it.fails → it (đóng góp)
  it('L4-C01 · H4 tự duyệt: Bình lập nháp ở PT rồi tự duyệt xuất → bị chặn', async () => {
    const d = ok(await as('binh', 'POST', '/api/v1/kho/transfers', { docDate: D(10), fromBranchCode: 'PT', toBranchCode: 'SD', mode: 'draft', lines: line(1) })) as T;
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${d.id}/ship`, {}, 'PT')).status).toBe(403);
  });

  it('H5 adjust / adjust-approve: Lan (SD) + header SD mở và duyệt điều chỉnh phiếu xuất ở PT → 403', async () => {
    const a = await phieu(11);
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Điều chỉnh thử từ bên nhận' }, 'SD')).status).toBe(403);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Chủ mở điều chỉnh để thử duyệt' }));
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-approve`, {}, 'SD')).status).toBe(403);
  });

  it('H6 adjust-confirm: Bình (bên xuất PT) không xác nhận thay bên nhận → 403', async () => {
    const a = await phieu(12);
    ok(await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/receive`, {}, 'SD'));
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Điều chỉnh hai đầu (thử)' }));
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-confirm`, {}, 'PT')).status).toBe(403);
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-confirm`, {}, 'SD')).status).toBeLessThan(300);
  });

  it('H7 einvoice / adjust-cancel: Lan (SD) + header SD sửa phiếu xuất ở PT → 403', async () => {
    const a = await phieu(13);
    expect((await as('lan', 'PUT', `/api/v1/kho/transfers/${a.id}/einvoice`, { no: '0000123' }, 'SD')).status).toBe(403);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Chủ mở điều chỉnh để thử huỷ' }));
    expect((await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-cancel`, {}, 'SD')).status).toBe(403);
  });

  // [2026-12-19 05:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-26: lập phiếu trả hàng đã nhận là việc của bên nhận (đích)
  it('H8 return: Lan (SD) nhận rồi lập phiếu trả được; Bình (PT) + header PT lập phiếu trả thay → 403', async () => {
    const a = await phieu(15);
    ok(await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/receive`, { receivedDate: D(16) }, 'SD'));
    const tra = { docDate: D(17), lines: [{ lineKey: 'a', qty: 1 }] };
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/return`, tra, 'PT')).status).toBe(403);
    const r = await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/return`, tra, 'SD');
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  });

  // [2026-12-19 09:04 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-28: biên bản chênh lệch (settle, PHASE-048 W4b) là việc của bên nhận (đích)
  it('H9 settle: Bình (PT) + header PT lập biên bản thay → 403; Lan (SD) lập biên bản phần chờ nhận được', async () => {
    const a = await phieu(18);
    const bb = { date: D(19), note: 'Biên bản giao thiếu (thử)', lines: [{ lineKey: 'a', qty: 1, cause: 'sender_short' }] };
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/settle`, bb, 'PT')).status).toBe(403);
    const r = await as('lan', 'POST', `/api/v1/kho/transfers/${a.id}/settle`, bb, 'SD');
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  });

  // [2026-12-19 10:54 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-29: đọc phiếu theo mã — làm việc ở MỘT trong hai phía là đọc được (hộp Nhận hàng, Biên bản, In đều đọc theo mã trước)
  it('H10 đọc theo mã: bên nhận và bên xuất đều mở được phiếu; người ở chi nhánh thứ ba → 403, kể cả khi đổi header', async () => {
    const a = await phieu(20);
    for (const [u, cn] of [['binh', 'PT'], ['lan', 'SD']] as const) {
      const r = await as(u, 'GET', `/api/v1/kho/transfers/${a.id}`, undefined, cn);
      expect(r.status, `${u}: ${JSON.stringify(r.body).slice(0, 300)}`).toBe(200);
    }
    for (const cn of [undefined, 'TD', 'SD']) expect((await as('hoa', 'GET', `/api/v1/kho/transfers/${a.id}`, undefined, cn)).status).toBe(403);
    // Đọc được không có nghĩa là sửa được phần của bên xuất.
    expect((await as('lan', 'PUT', `/api/v1/kho/transfers/${a.id}/einvoice`, { no: '0000126' }, 'SD')).status).toBe(403);
  });

  it('đối chứng dương bên nguồn: Bình (PT) ghi phiếu điện tử, mở / huỷ / mở lại và duyệt điều chỉnh phiếu xuất ở PT → được', async () => {
    const a = await phieu(14);
    expect((await as('binh', 'PUT', `/api/v1/kho/transfers/${a.id}/einvoice`, { no: '0000124' }, 'PT')).status).toBeLessThan(300);
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Bên xuất điều chỉnh (thử)' }, 'PT')).status).toBeLessThan(300);
    expect((await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-cancel`, {}, 'PT')).status).toBeLessThan(300);
    ok(await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/adjust`, { reason: 'Bên xuất điều chỉnh lần hai' }, 'PT'));
    const r = await as('binh', 'POST', `/api/v1/kho/transfers/${a.id}/adjust-approve`, { einvoiceReplacement: { no: '0000125' } }, 'PT');
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  });
});
