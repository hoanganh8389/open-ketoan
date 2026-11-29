// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: vòng đời và duyệt hợp đồng (đóng góp)
/**
 * Nháp → Gửi duyệt → (Từ chối có lý do → Nháp) → Gửi lại → Duyệt → Đang hiệu lực; Huỷ (nháp / chờ duyệt) có lý do.
 * Lệch chuẩn: kế toán thường không đặt thẳng "Đang hiệu lực", không tự duyệt hợp đồng mình gửi, không duyệt (thiếu quyền);
 * chờ duyệt không sửa; chứng từ không lập theo hợp đồng nháp / chờ duyệt / đã huỷ / hết hạn / chưa tới hiệu lực.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let ktToken = '';
let kttToken = '';
let xemToken = '';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
const login = async (email: string, password: string) => (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password } })).json().data.token as string;

beforeAll(async () => {
  ctx = await setupTenant();
  await call(ctx, 'PUT', '/api/v1/partners/NCC-DUYET', { name: 'NCC duyệt', isSupplier: true });
  expect((await call(ctx, 'POST', '/api/v1/users', { email: 'kt-hd@ketoan.local', fullName: 'Kế toán HĐ', role: 'accountant', password: 'KeToan@123' })).status).toBeLessThan(300);
  expect((await call(ctx, 'POST', '/api/v1/users', { email: 'ktt-hd@ketoan.local', fullName: 'Kế toán trưởng HĐ', role: 'chief_accountant', password: 'KeToan@123' })).status).toBeLessThan(300);
  expect((await call(ctx, 'POST', '/api/v1/users', { email: 'xem-hd@ketoan.local', fullName: 'Người xem HĐ', role: 'viewer', password: 'Xem@12345' })).status).toBeLessThan(300);
  xemToken = await login('xem-hd@ketoan.local', 'Xem@12345');
  ktToken = await login('kt-hd@ketoan.local', 'KeToan@123');
  kttToken = await login('ktt-hd@ketoan.local', 'KeToan@123');
});
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const hd = (over: Record<string, unknown> = {}) => ({ partnerCode: 'NCC-DUYET', status: 'draft', startDate: '2026-01-01', endDate: '2026-12-31', ...over });
const trangThai = async (code: string) => (await call(ctx, 'GET', `/api/v1/purchase/contracts/detail?code=${encodeURIComponent(code)}`)).body.data.contract;
const phieu = (contractCode: string, docDate = '2026-11-20') => ({ kind: 'order', docDate, branchCode: 'CN01', partnerCode: 'NCC-DUYET', contractCode, lines: [] });

describe('Vòng đời hợp đồng', () => {
  it('kế toán ghi nháp được; không ghi thẳng trạng thái Chờ duyệt / Đã huỷ', async () => {
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-01', isNew: true, contract: hd() })).status).toBeLessThan(300);
    const r = await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-02', isNew: true, contract: hd({ status: 'pending' }) });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Gửi duyệt');
  });

  it('gửi duyệt → chờ duyệt không sửa được; người gửi không tự duyệt; người chỉ xem không có quyền duyệt', async () => {
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-D-01' })).status).toBeLessThan(300);
    expect((await trangThai('HD-D-01')).status).toBe('pending');
    const sua = await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-01', contract: hd({ note: 'sửa khi chờ' }) });
    expect(sua.status).toBe(409);
    const tuDuyet = await as(ktToken, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-D-01' });
    expect(tuDuyet.status).toBe(400);
    expect(JSON.stringify(tuDuyet.body)).toContain('Không tự duyệt');
    expect((await as(xemToken, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-D-01' })).status).toBe(403);
  });

  it('từ chối bắt buộc lý do → về Nháp, lý do lưu lại; gửi lại rồi kế toán trưởng duyệt → Đang hiệu lực', async () => {
    expect((await as(kttToken, 'POST', '/api/v1/purchase/contracts/reject', { code: 'HD-D-01' })).status).toBe(400);
    expect((await as(kttToken, 'POST', '/api/v1/purchase/contracts/reject', { code: 'HD-D-01', reason: 'Thiếu phụ lục giá' })).status).toBeLessThan(300);
    let c = await trangThai('HD-D-01');
    expect(c).toMatchObject({ status: 'draft', rejectReason: 'Thiếu phụ lục giá' });
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-D-01' })).status).toBeLessThan(300);
    expect((await as(kttToken, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-D-01' })).status).toBeLessThan(300);
    c = await trangThai('HD-D-01');
    expect(c).toMatchObject({ status: 'active', statusText: 'Đang hiệu lực', approvedBy: 'Kế toán trưởng HĐ', submittedBy: 'Kế toán HĐ' });
  });

  it('người gửi là kế toán trưởng: không tự duyệt hợp đồng mình gửi', async () => {
    expect((await as(kttToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-03', isNew: true, contract: hd() })).status).toBeLessThan(300);
    expect((await as(kttToken, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-D-03' })).status).toBeLessThan(300);
    const r = await as(kttToken, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-D-03' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Không tự duyệt');
    // Chủ đơn vị duyệt được.
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-D-03' })).status).toBeLessThan(300);
  });

  it('huỷ: nháp / chờ duyệt huỷ được (bắt buộc lý do); đã duyệt không huỷ (dùng thanh lý); đã huỷ không sửa', async () => {
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-04', isNew: true, contract: hd() })).status).toBeLessThan(300);
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/cancel', { code: 'HD-D-04' })).status).toBe(400);
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/cancel', { code: 'HD-D-04', reason: 'Không ký nữa' })).status).toBeLessThan(300);
    expect((await trangThai('HD-D-04')).status).toBe('cancelled');
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-04', contract: hd() })).status).toBe(409);
    const r = await as(ktToken, 'POST', '/api/v1/purchase/contracts/cancel', { code: 'HD-D-01', reason: 'thử' });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('Thanh lý');
  });

  it('chứng từ chỉ theo hợp đồng đã duyệt, còn hiệu lực ở ngày phiếu', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-D-05', isNew: true, contract: hd() })).status).toBeLessThan(300);
    const nhap = await call(ctx, 'POST', '/api/v1/purchase/documents', phieu('HD-D-05'));
    expect(nhap.status).toBe(400);
    expect(JSON.stringify(nhap.body)).toContain('còn là nháp');
    const huy = await call(ctx, 'POST', '/api/v1/purchase/documents', phieu('HD-D-04'));
    expect(JSON.stringify(huy.body)).toContain('đã huỷ');
    const het = await call(ctx, 'POST', '/api/v1/purchase/documents', phieu('HD-D-01', '2027-01-05'));
    expect(het.status).toBe(400);
    expect(JSON.stringify(het.body)).toContain('hết hạn');
    const som = await call(ctx, 'POST', '/api/v1/purchase/documents', phieu('HD-D-01', '2025-12-20'));
    expect(JSON.stringify(som.body)).toContain('chưa tới');
    const dung = await call(ctx, 'POST', '/api/v1/purchase/documents', phieu('HD-D-01'));
    expect(dung.status, JSON.stringify(dung.body)).toBeLessThan(300);
  });
});
