// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: phụ lục hợp đồng (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Hợp đồng duyệt qua quy trình → sửa thẳng trường điều khoản bị chặn; lập phụ lục (cũ → mới) → gửi → duyệt → áp vào hợp đồng, sổ chứng từ có
 * contract.appendix liên kết adjusts. Lệch chuẩn: phụ lục cho hợp đồng nháp, giá trị mới trùng cũ, trường lạ, phạt > 8%, thiếu lý do,
 * tự duyệt, hợp đồng đổi sau khi lập phụ lục (không áp đè), chỉ sửa phụ lục nháp.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

let ctx: TestCtx;
let ktToken = '';
let tid = '';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id);
  await call(ctx, 'PUT', '/api/v1/partners/NCC-PL', { name: 'NCC phụ lục', isSupplier: true });
  // Người lập: lập / gửi hợp đồng, phụ lục (Bộ phận Mua hàng) và giữ quyền duyệt (Kế toán trưởng) để thử chặn tự duyệt
  const kt = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-pl@ketoan.local', fullName: 'Kế toán PL', role: 'staff', password: 'KeToan@123' });
  for (const v of [VI_TRI.muaHang, VI_TRI.keToanTruong]) expect((await ganViTri(ctx, String(kt.body.data.id), v)).status).toBeLessThan(300);
  ktToken = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt-pl@ketoan.local', password: 'KeToan@123' } })).json().data.token;
  // Hợp đồng đi đủ quy trình: kế toán lập nháp, gửi; chủ đơn vị duyệt.
  expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-PL-01', isNew: true, contract: { partnerCode: 'NCC-PL', status: 'draft', startDate: '2026-01-01', endDate: '2026-12-31', value: 1_000_000_000, penaltyPct: 5, paymentTermDays: 30 } })).status).toBeLessThan(300);
  expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-PL-01' })).status).toBeLessThan(300);
  expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-PL-01' })).status).toBeLessThan(300);
});
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const hd = async () => (await call(ctx, 'GET', '/api/v1/purchase/contracts/detail?code=HD-PL-01')).body.data.contract;
const pl = (over: Record<string, unknown> = {}) => ({ contractCode: 'HD-PL-01', kind: 'thoi-han', effectiveDate: '2026-12-01', reason: 'Gia hạn theo thoả thuận', changes: [{ field: 'endDate', value: '2027-06-30' }, { field: 'paymentTermDays', value: 45 }], ...over });

describe('Phụ lục hợp đồng', () => {
  // [2026-12-05 10:26 PM Johnny Chu - Chu Hoàng Anh] DON-LOI-804 — #804: ed6f2e9 (GĐ4): tên, mô tả (note) và điều khoản bổ sung sau duyệt cũng chỉ qua phụ lục ⇒ sửa mô tả bị chặn như hiệu lực / hạn thanh toán
  it('hợp đồng đã duyệt: sửa thẳng hiệu lực / hạn thanh toán / mô tả bị chặn, nhắc dùng Phụ lục', async () => {
    const c = await hd();
    const r = await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-PL-01', contract: { partnerCode: 'NCC-PL', status: 'active', startDate: '2026-01-01', endDate: '2027-03-31', value: c.value, penaltyPct: 5, paymentTermDays: 30 } });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('Phụ lục');
    const g = await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-PL-01', contract: { partnerCode: 'NCC-PL', status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', value: c.value, penaltyPct: 5, paymentTermDays: 30, note: 'ghi chú mới' } });
    expect(g.status, JSON.stringify(g.body)).toBe(409);
    expect(JSON.stringify(g.body)).toContain('Mô tả hợp đồng');
    expect(JSON.stringify(g.body)).toContain('Phụ lục');
  });

  it('lập phụ lục → gửi → duyệt: áp vào hợp đồng; sổ chứng từ có contract.appendix liên kết adjusts', async () => {
    const s = await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', pl());
    expect(s.status, JSON.stringify(s.body)).toBeLessThan(300);
    const id = s.body.data.id as string;
    expect(s.body.data.appendixNo).toBe('PL-01');
    const ds = (await call(ctx, 'GET', '/api/v1/purchase/contracts/appendices?code=HD-PL-01')).body.data.rows;
    expect(ds[0].changes).toEqual([expect.objectContaining({ field: 'endDate', old: '2026-12-31', new: '2027-06-30' }), expect.objectContaining({ field: 'paymentTermDays', old: 30, new: 45 })]);
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id })).status).toBeLessThan(300);
    const tu = await as(ktToken, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id });
    expect(tu.status).toBe(400);
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id })).status).toBeLessThan(300);
    const c = await hd();
    expect(c.endDate).toBe('2027-06-30');
    expect(c.paymentTermDays).toBe(45);
    const doc = (await sql<{ doc_type: string; status: string }>`SELECT doc_type, status FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${'hop-dong.appendix:' + id}`.execute(db)).rows[0];
    expect(doc).toMatchObject({ doc_type: 'contract.appendix', status: 'done' });
    const link = (await sql<{ n: string }>`SELECT count(*) AS n FROM document_links WHERE tenant_id = ${tid} AND role = 'adjusts' AND to_ref = 'hop-dong.contract:HD-PL-01'`.execute(db)).rows[0];
    expect(Number(link?.n)).toBeGreaterThanOrEqual(1);
  });

  // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — phụ lục đổi % đổi trả theo nhãn + số lượng trả tối đa (đóng góp)
  it('phụ lục: % đổi trả theo nhãn (bảng nhãn → %) + số lượng trả tối đa — duyệt xong áp vào hợp đồng; > 100% bị chặn', async () => {
    const base = { contractCode: 'HD-PL-01', kind: 'dieu-khoan', effectiveDate: '2026-12-01', reason: 'Thoả thuận đổi trả' };
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', { ...base, changes: [{ field: 'returnBrandPct', value: { N1: 150 } }] })).status).toBe(400);
    const s = await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', { ...base, changes: [{ field: 'returnBrandPct', value: { N1: 30, N2: 0 } }, { field: 'returnQtyPct', value: 10 }] });
    expect(s.status, JSON.stringify(s.body)).toBeLessThan(300);
    const id = s.body.data.id as string;
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id })).status).toBeLessThan(300);
    const c = await hd();
    expect([c.returnBrandPct, c.returnQtyPct]).toEqual([{ N1: 30 }, 10]);
  });

  it('lệch chuẩn: giá trị trùng cũ, trường lạ, phạt > 8%, thiếu lý do, hợp đồng nháp', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ changes: [{ field: 'paymentTermDays', value: 45 }] }))).status).toBe(400);
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ changes: [{ field: 'partnerCode', value: 'X' }] }))).status).toBe(400);
    const phat = await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ changes: [{ field: 'penaltyPct', value: 12 }] }));
    expect(phat.status).toBe(400);
    expect(JSON.stringify(phat.body)).toContain('tối đa 8');
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ reason: '' }))).status).toBe(400);
    await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-PL-NHAP', isNew: true, contract: { partnerCode: 'NCC-PL', status: 'draft' } });
    const nhap = await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ contractCode: 'HD-PL-NHAP' }));
    expect(nhap.status).toBe(400);
    expect(JSON.stringify(nhap.body)).toContain('Đang hiệu lực');
  });

  it('lệch chuẩn: hợp đồng đổi sau khi lập phụ lục → không áp đè; chỉ sửa phụ lục nháp; từ chối cần lý do', async () => {
    const a = (await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ kind: 'gia-tri', changes: [{ field: 'value', value: 1_500_000_000 }] }))).body.data.id as string;
    const b = (await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', pl({ kind: 'gia-tri', changes: [{ field: 'value', value: 2_000_000_000 }] }))).body.data.id as string;
    await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id: a });
    await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id: b });
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id: a })).status).toBeLessThan(300);
    const r = await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id: b });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('lập lại phụ lục');
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contracts/appendices', { ...pl({ changes: [{ field: 'value', value: 3 }] }), id: b })).status).toBe(409);
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/reject', { id: b })).status).toBe(400);
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/reject', { id: b, reason: 'Trùng phụ lục trước' })).status).toBeLessThan(300);
    expect((await hd()).value).toBe(1_500_000_000);
  });
});
