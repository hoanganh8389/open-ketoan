// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: đăng ký áp dụng hợp đồng của đơn vị (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * HO lập hợp đồng khung (giá trị, chi nhánh, hạn mức tối đa / đơn vị, chính sách); đơn vị đăng ký → gửi → HO duyệt; sổ chứng từ có
 * contract.application liên kết applies. Lệch chuẩn: đơn vị ngoài danh sách, vượt khung hạn mức, chính sách ngoài khung, trùng đơn vị,
 * vượt giá trị (cứng chặn / dự kiến cảnh báo), ngoài hiệu lực, tự duyệt, duyệt khi hợp đồng chưa hiệu lực, huỷ đã duyệt cần quyền duyệt.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

let ctx: TestCtx;
let ktToken = '';
let tid = '';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
const dk = (over: Record<string, unknown> = {}) => ({ contractCode: 'HD-DK-01', branchCode: 'CNDK1', allocatedValue: 300_000_000, creditLimit: 50_000_000, purchaseLimit: 20_000_000, purchasePeriod: 'week', paymentTermDays: 30, validFrom: '2026-02-01', validTo: '2026-11-30', ...over });

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id);
  await call(ctx, 'PUT', '/api/v1/partners/NCC-DK', { name: 'NCC đăng ký', isSupplier: true });
  for (const c of ['CNDK1', 'CNDK2', 'CNDK3', 'CNDK9']) await call(ctx, 'POST', '/api/v1/branches', { code: c, name: `Chi nhánh ${c}` });
  // Người đăng ký: lập / gửi đăng ký (Bộ phận Mua hàng — mua-hang:contract-update) và giữ quyền duyệt (Kế toán trưởng) để thử chặn tự duyệt
  const kt = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-dk@ketoan.local', fullName: 'Kế toán ĐK', role: 'staff', password: 'KeToan@123' });
  for (const v of [VI_TRI.muaHang, VI_TRI.keToanTruong]) expect((await ganViTri(ctx, String(kt.body.data.id), v)).status).toBeLessThan(300);
  ktToken = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt-dk@ketoan.local', password: 'KeToan@123' } })).json().data.token;
  const hd = { partnerCode: 'NCC-DK', status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', value: 1_000_000_000, valueMode: 'cap', branchCodes: ['CNDK1', 'CNDK2', 'CNDK3'], branchCreditMax: 100_000_000 };
  expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-DK-01', isNew: true, contract: hd })).status).toBeLessThan(300);
  expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-DK-02', isNew: true, contract: { ...hd, valueMode: 'estimate', branchCodes: [] } })).status).toBeLessThan(300);
  expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-DK-NHAP', isNew: true, contract: { ...hd, status: 'draft' } })).status).toBeLessThan(300);
});
afterAll(async () => { await ctx.app.close(); await closeDb(); });

describe('Đăng ký áp dụng hợp đồng của đơn vị', () => {
  it('đơn vị đăng ký → gửi → HO duyệt; sổ chứng từ có contract.application liên kết applies', async () => {
    const s = await as(ktToken, 'PUT', '/api/v1/purchase/contract-applications', dk());
    expect(s.status, JSON.stringify(s.body)).toBeLessThan(300);
    const id = s.body.data.id as string;
    expect((await as(ktToken, 'POST', `/api/v1/purchase/contract-applications/${id}/submit`, {})).status).toBeLessThan(300);
    expect((await as(ktToken, 'POST', `/api/v1/purchase/contract-applications/${id}/approve`, {})).status).toBe(400);
    expect((await call(ctx, 'POST', `/api/v1/purchase/contract-applications/${id}/approve`, {})).status).toBeLessThan(300);
    const rows = (await call(ctx, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-DK-01')).body.data.rows;
    expect(rows[0]).toMatchObject({ branchCode: 'CNDK1', status: 'approved', creditLimit: 50_000_000, purchaseLimit: 20_000_000, purchasePeriod: 'week', validFrom: '2026-02-01' });
    const doc = (await sql<{ doc_type: string; status: string }>`SELECT doc_type, status FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${'hop-dong.application:' + id}`.execute(db)).rows[0];
    expect(doc).toMatchObject({ doc_type: 'contract.application', status: 'done' });
    const link = (await sql<{ n: string }>`SELECT count(*) AS n FROM document_links WHERE tenant_id = ${tid} AND role = 'applies' AND to_ref = 'hop-dong.contract:HD-DK-01'`.execute(db)).rows[0];
    expect(Number(link?.n)).toBe(1);
  });

  it('lệch chuẩn: ngoài danh sách chi nhánh, vượt khung hạn mức, trùng đơn vị, ngoài hiệu lực, chính sách ngoài khung, hợp đồng nháp vẫn đăng ký được', async () => {
    const ngoai = await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ branchCode: 'CNDK9' }));
    expect(ngoai.status).toBe(400);
    expect(JSON.stringify(ngoai.body)).toContain('chi nhánh áp dụng');
    const vuot = await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ branchCode: 'CNDK2', creditLimit: 150_000_000 }));
    expect(vuot.status).toBe(400);
    expect(JSON.stringify(vuot.body)).toContain('khung HO');
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk())).status).toBe(409);
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ branchCode: 'CNDK2', validTo: '2027-03-01' }))).status).toBe(400);
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ branchCode: 'CNDK2', policyCodes: ['KHONG-CO'] }))).status).toBe(400);
    const nhap = await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ contractCode: 'HD-DK-NHAP' }));
    expect(nhap.status, JSON.stringify(nhap.body)).toBeLessThan(300);
    await call(ctx, 'POST', `/api/v1/purchase/contract-applications/${nhap.body.data.id}/submit`, {});
    const r = await as(ktToken, 'POST', `/api/v1/purchase/contract-applications/${nhap.body.data.id}/approve`, {});
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('duyệt hợp đồng trước');
  });

  it('tổng phân bổ: hạn mức cứng chặn, dự kiến chỉ cảnh báo', async () => {
    const chan = await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ branchCode: 'CNDK2', allocatedValue: 800_000_000 }));
    expect(chan.status).toBe(400);
    expect(JSON.stringify(chan.body)).toContain('vượt giá trị hợp đồng');
    await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ contractCode: 'HD-DK-02', branchCode: 'CNDK1', allocatedValue: 700_000_000 }));
    const canh = await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ contractCode: 'HD-DK-02', branchCode: 'CNDK9', allocatedValue: 400_000_000 }));
    expect(canh.status, JSON.stringify(canh.body)).toBeLessThan(300);
    expect(canh.body.data.warnings[0]).toContain('chỉ cảnh báo');
  });

  it('huỷ: cần lý do; huỷ đăng ký đã duyệt cần quyền duyệt; huỷ xong đăng ký lại được', async () => {
    const id = (await call(ctx, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-DK-01&status=approved')).body.data.rows[0].id as string;
    expect((await call(ctx, 'POST', `/api/v1/purchase/contract-applications/${id}/cancel`, {})).status).toBe(400);
    await call(ctx, 'POST', '/api/v1/users', { email: 'xem-dk@ketoan.local', fullName: 'Xem', role: 'staff', password: 'KeToan@123' });
    const xem = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'xem-dk@ketoan.local', password: 'KeToan@123' } })).json().data.token;
    expect((await as(xem, 'POST', `/api/v1/purchase/contract-applications/${id}/cancel`, { reason: 'x' })).status).toBe(403);
    expect((await call(ctx, 'POST', `/api/v1/purchase/contract-applications/${id}/cancel`, { reason: 'Đơn vị ngừng bán nhãn' })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-applications', dk({ creditLimit: 80_000_000 }))).status).toBeLessThan(300);
  });
});
