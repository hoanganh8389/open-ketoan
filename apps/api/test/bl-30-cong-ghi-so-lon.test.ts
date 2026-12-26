// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day: ngày lớn ghi một phần, kỳ đã khoá, cửa hàng độc lập, mất quyền lúc ký (API + PostgreSQL thật)
// [2026-12-26 04:07 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Tách khỏi bl-30-cong-ghi-so.test.ts vì ca 1.250 chứng từ chạy lâu (chạy riêng được, không phải chạy lại cả bộ).
 * Lỗi ghi sổ tạo bằng dữ liệu thật, không mock: hai phiếu trả bằng hình thức thanh toán CHƯA khai báo → Kernel từ chối định khoản;
 * khai báo hình thức rồi chạy lại lần chuyển → chỉ ghi phần còn thiếu.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerStoreDayScope } from '@ketoan/kernel';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import { call, setupTenant, type TestCtx, VI_TRI } from './helpers.js';
import { bill, chuanBi, close, ev, expected, k, NGAY, so, tenantIdOf, transfer, view } from './bl-30-khung.js';

let C: TestCtx; let tenantC = '';
const SO_PHIEU = 1250;
const LOI = [600, 1200]; // hai phiếu trả bằng hình thức chưa khai báo
const MOT = Math.round(200000 / 1.08);
type T = { id: string; status: string; total: number; posted: number; failed: number; pending: number; reconciledAt: string | null; reconciliation: { ok: boolean } | null;
  docs: { docKey: string; status: string; error: string | null }[] };

/** Chạy lần chuyển theo lượt (limit) tới khi không còn chứng từ chờ; trả kết quả lượt cuối và số lượt. */
async function chuyenHet(c: TestCtx, o: { branch?: string; date?: string } = {}): Promise<{ t: T; luot: number }> {
  let luot = 0;
  for (;;) {
    luot += 1;
    const r = await transfer(c, { ...o, limit: 500 });
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
    const t = r.body.data as T;
    if (t.pending === 0 || luot > 10) return { t, luot };
  }
}

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  C = await setupTenant(); tenantC = await tenantIdOf(C); await chuanBi(C, tenantC);
  for (const store of ['CN01', 'CN02']) expected.set(k(tenantC, store, NGAY), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
});
afterAll(async () => {
  registerStoreDayScope(undefined);
  registerStoreDaySource(undefined);
  await C?.app.close();
});

describe('BL-30 ngày lớn: 1.250 chứng từ, 2 lỗi', () => {
  it('nhận 1.250 phiếu trước chốt: tất cả chờ, sổ không đổi', async () => {
    const truoc = await so(tenantC);
    for (let i = 0; i < SO_PHIEU; i += 125) {
      const docs = Array.from({ length: 125 }, (_, j) => i + j + 1).map((n) => bill(n, LOI.includes(n) ? { method: 'VIDIENTU' } : {}));
      const r = await call(C, 'POST', '/api/v1/documents/batch', { documents: docs });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
      expect(r.body.data.every((x: { status: string }) => x.status === 'pending')).toBe(true);
    }
    for (const n of [1, 2, 3]) await call(C, 'POST', '/api/v1/documents', bill(5000 + n, { branch: 'CN02' }));
    expect(await so(tenantC)).toEqual(truoc);
    expect((await view(C)).docs.pending).toHaveLength(SO_PHIEU);
  }, 600_000);

  it('đóng ngày rồi chuyển theo lượt: 1.248 ghi, 2 lỗi có lý do; KHÔNG "đã ghi đủ", không đối soát; cửa hàng B vẫn ghi đủ', async () => {
    expect((await close(C, 0)).status).toBe(200);
    expect((await close(C, 0, { branch: 'CN02' })).status).toBe(200);
    const truoc = await so(tenantC);
    const { t, luot } = await chuyenHet(C);
    expect(luot).toBe(3); // 500 + 500 + 250
    expect(t).toMatchObject({ status: 'ghi-mot-phan', total: SO_PHIEU, posted: SO_PHIEU - 2, failed: 2, pending: 0, reconciledAt: null, reconciliation: null });
    const loi = t.docs.filter((d) => d.status === 'loi');
    expect(loi.map((d) => d.docKey).sort()).toEqual(['pos:CN01:HD00600', 'pos:CN01:HD01200']);
    for (const d of loi) expect(d.error).toContain('VIDIENTU');
    const sau = await so(tenantC);
    expect(sau.sales - truoc.sales).toBe(SO_PHIEU - 2);
    expect(sau.revenue - truoc.revenue).toBe((SO_PHIEU - 2) * MOT);
    // ACC14 thấy hai chứng từ lỗi, không coi là đã ghi
    expect(await ev(tenantC, 'pos:CN01:HD00600')).toMatchObject({ status: 'error', posted_version: null });
    const v = await view(C);
    expect(v.docs.error.map((d: { docKey: string }) => d.docKey).sort()).toEqual(['pos:CN01:HD00600', 'pos:CN01:HD01200']);
    expect(v.docs.posted).toHaveLength(SO_PHIEU - 2);
    // cửa hàng B không bị cửa hàng A kéo theo
    const b = await transfer(C, { branch: 'CN02' });
    expect(b.body.data).toMatchObject({ status: 'da-ghi-du', total: 3, posted: 3, failed: 0 });
    expect(b.body.data.reconciliation).toMatchObject({ ok: true });
  }, 900_000);

  it('sửa nguyên nhân rồi chạy lại CÙNG lần chuyển: chỉ ghi 2 chứng từ còn thiếu, không ghi lại 1.248; đã ghi đủ và đối soát khớp', async () => {
    const id = (await view(C)).transfers[0].id;
    const pm = await call(C, 'PUT', '/api/v1/posting/payment-methods/VIDIENTU', { name: 'Ví điện tử', accountCode: '1111' });
    expect(pm.status, JSON.stringify(pm.body)).toBeLessThan(300);
    const truoc = await so(tenantC);
    const { t } = await chuyenHet(C);
    expect(t).toMatchObject({ id, status: 'da-ghi-du', total: SO_PHIEU, posted: SO_PHIEU, failed: 0, pending: 0 });
    expect(t.reconciledAt).not.toBeNull();
    expect(t.reconciliation).toMatchObject({ ok: true, docs: SO_PHIEU, matchedVersion: SO_PHIEU, withEntries: SO_PHIEU });
    const sau = await so(tenantC);
    expect(sau.sales - truoc.sales).toBe(2);
    expect(sau.revenue - truoc.revenue).toBe(2 * MOT);
    // gửi lại sau khi đã xong: không ghi thêm
    const again = await transfer(C);
    expect(again.body.data).toMatchObject({ id, status: 'da-ghi-du' });
    expect(await so(tenantC)).toEqual(sau);
  }, 600_000);
});

describe('BL-30 kỳ đã khoá và quyền lúc ký', () => {
  const D2 = '2026-10-06';
  it('L1-C25 U30-09 kỳ kế toán khoá sau khi đóng ngày: lần chuyển không ghi vào kỳ khoá, nêu lý do; mở lại ngày không mở kỳ đã khoá; sổ không đổi', async () => {
    expected.set(k(tenantC, 'CN01', D2), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    for (const n of [7001, 7002]) expect((await call(C, 'POST', '/api/v1/documents', bill(n, { date: D2 }))).body.data.status).toBe('pending');
    expect((await close(C, 0, { date: D2 })).status).toBe(200);
    const lock = await call(C, 'PUT', '/api/v1/periods/locks', { year: 2026, month: 10, changes: [{ branchCode: 'CN01', docType: 'sale', locked: true }] });
    expect(lock.status, JSON.stringify(lock.body)).toBe(200);
    const truoc = await so(tenantC);
    const r = await transfer(C, { date: D2 });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'ghi-mot-phan', posted: 0, failed: 2, reconciledAt: null });
    expect(r.body.data.docs[0].error).toMatch(/khoá|PERIOD_LOCKED/i);
    expect(await so(tenantC)).toEqual(truoc);
    expect((await view(C, 'CN01', D2)).docs.posted).toEqual([]);
    // mở lại ngày (lý do bắt buộc) rồi đóng lại: kỳ vẫn khoá, lần chuyển mới vẫn không ghi được
    const mo = await call(C, 'POST', '/api/v1/ke-toan/store-day/reopen', { branchCode: 'CN01', date: D2, expectedRev: 1, reason: 'Kiểm lại sau khoá kỳ' });
    expect(mo.body.data).toMatchObject({ opensPeriod: false });
    expect((await close(C, 2, { date: D2 })).status).toBe(200);
    const lai = await transfer(C, { date: D2 });
    expect(lai.body.data).toMatchObject({ decisionRev: 3, status: 'ghi-mot-phan', posted: 0, failed: 2 });
    expect(await so(tenantC)).toEqual(truoc);
    await call(C, 'PUT', '/api/v1/periods/locks', { year: 2026, month: 10, changes: [{ branchCode: 'CN01', docType: 'sale', locked: false }] });
  });

  it('U30-10 người ký có quyền lúc xem nhưng bị thu hồi trước khi ký: máy chủ từ chối, ngày không đổi', async () => {
    const D3 = '2026-10-07';
    expected.set(k(tenantC, 'CN01', D3), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    await call(C, 'POST', '/api/v1/documents', bill(8001, { date: D3 }));
    const email = 'ky-bl30@ketoan.local';
    const u = await call(C, 'POST', '/api/v1/users', { email, fullName: 'Người ký thử', role: 'staff', password: 'Ky@123456' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    const uid = String(u.body.data.id);
    // Xem ngày (GET store-day) đòi documents:read mà vị trí giữ pos:close-day (Quản lý shop) không có → giao thêm vị trí chỉ xem, giữ nguyên lúc thu hồi
    expect((await call(C, 'POST', `/api/v1/users/${uid}/roles`, { role: VI_TRI.kiemSoat, scope: { type: 'tenant' }, reason: 'Xem ngày', confirmPassword: 'Test@123' })).status).toBe(201);
    const g = await call(C, 'POST', `/api/v1/users/${uid}/roles`, { role: VI_TRI.quanLyShop, scope: { type: 'tenant' }, reason: 'Ký thay trong ngày', confirmPassword: 'Test@123' });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const login = await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email, password: 'Ky@123456' } });
    const ky: TestCtx = { ...C, token: (login.json() as { data: { token: string } }).data.token };
    const eff = await call(C, 'GET', `/api/v1/users/${uid}/effective-permissions`);
    expect(JSON.stringify(eff.body)).toContain('pos:close-day');
    const v = await view(ky, 'CN01', D3); // người ký xem ngày khi còn quyền
    expect(v).toMatchObject({ state: 'chua-dong', rev: 0 });
    expect((await call(C, 'POST', `/api/v1/users/${uid}/roles/${g.body.data.id}/revoke`, { reason: 'Hết ủy quyền' })).status).toBe(200);
    const c = await close(ky, 0, { date: D3, watermark: v.watermark });
    expect(c.status, JSON.stringify(c.body)).toBe(403);
    // L1-C23 chưa đạt: lõi trả 403 chung, không nêu quyền còn thiếu (core/actions.js `Errors.forbidden()`) — ghi ở BL-30-BAN-GIAO-LANE-2 §6
    expect(await view(C, 'CN01', D3)).toMatchObject({ state: 'chua-dong', rev: 0 });
  });
});

