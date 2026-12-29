// [2026-12-16 Nguyễn Văn Thủy] HD-DK — phép kiểm điều khoản bổ sung dùng chung hợp đồng / phụ lục (DK-05, DK-06) (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { describe, expect, it } from 'vitest';
import { kiemDieuKhoan } from '../src/phan-he/mua-hang/dieu-khoan-bo-sung.js';

const loi = (f: () => unknown) => { try { f(); return null; } catch (e) { return e as { message: string; details?: { path: string }[] }; } };

describe('kiemDieuKhoan', () => {
  it('giữ nhiều dòng, nội dung xuống dòng, bỏ dòng trống hoàn toàn', () => {
    const r = kiemDieuKhoan([{ title: ' Bảo trì phát sinh ', content: 'Phản hồi trong 48 giờ.' }, { title: '', content: '  ' }, { title: 'Bàn giao chìa khoá', content: 'Bàn giao 02 bộ.\nBiên bản ký.' }]);
    expect(r).toEqual([{ title: 'Bảo trì phát sinh', content: 'Phản hồi trong 48 giờ.' }, { title: 'Bàn giao chìa khoá', content: 'Bàn giao 02 bộ.\nBiên bản ký.' }]);
  });
  it('dòng mới thiếu nội dung → lỗi đúng dòng, ô', () => {
    const e = loi(() => kiemDieuKhoan([{ title: 'A', content: 'x' }, { title: 'B', content: '' }]));
    expect(e?.message).toContain('Dòng 2: thiếu nội dung');
    expect(e?.details?.[0]?.path).toBe('otherTerms.1.content');
  });
  it('dòng cũ thiếu nội dung giữ nguyên thì không bắt; sửa thì bắt', () => {
    const cu = [{ title: 'Cũ', content: '' }];
    expect(kiemDieuKhoan([{ title: 'Cũ', content: '' }], cu)).toEqual([{ title: 'Cũ', content: '' }]);
    expect(loi(() => kiemDieuKhoan([{ title: 'Cũ sửa', content: '' }], cu))?.message).toContain('thiếu nội dung');
  });
  it('51 dòng, 201 ký tự tiêu đề, 2.001 ký tự nội dung → từ chối', () => {
    expect(loi(() => kiemDieuKhoan(Array.from({ length: 51 }, (_, i) => ({ title: `T${i}`, content: 'x' }))))?.message).toContain('Tối đa 50');
    expect(loi(() => kiemDieuKhoan([{ title: 'a'.repeat(201), content: 'x' }]))?.message).toContain('tiêu đề tối đa 200');
    expect(loi(() => kiemDieuKhoan([{ title: 'a', content: 'x'.repeat(2001) }]))?.message).toContain('nội dung tối đa 2.000');
    expect(kiemDieuKhoan([{ title: 'a', content: 'x'.repeat(2000) }])[0]!.content.length).toBe(2000);
  });
});

// ---- DK-04 / DK-05 / DK-02 tích hợp: phụ lục điều khoản bổ sung, tra theo ngày; danh mục mẫu theo bộ sổ
import { afterAll, beforeAll } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { contractTermsAt } from '../src/phan-he/mua-hang/kiem-soat-hop-dong.js';

let ctx: TestCtx; let tid = ''; let ktToken = '';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id);
  await call(ctx, 'PUT', '/api/v1/partners/NCC-DK', { name: 'NCC điều khoản', isSupplier: true });
  // Người lập hợp đồng / phụ lục: Bộ phận Mua hàng (không quản trị mẫu điều khoản)
  const u = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-dk@ketoan.local', fullName: 'Kế toán DK', role: 'staff', password: 'KeToan@123' });
  expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.muaHang)).status).toBeLessThan(300);
  ktToken = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt-dk@ketoan.local', password: 'KeToan@123' } })).json().data.token;
}, 240_000);
afterAll(async () => { await ctx.app.close(); await closeDb(); });

describe('Điều khoản bổ sung — hợp đồng, phụ lục, mẫu', () => {
  it('DK-02/03: mẫu theo bộ sổ, mã trùng chặn, ngừng mẫu không đổi hợp đồng; kế toán không quản trị mẫu', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-term-templates', { code: 'bt-01', title: 'Bảo trì phát sinh', content: 'Phản hồi trong 48 giờ.' })).status).toBe(200);
    const trung = await call(ctx, 'PUT', '/api/v1/purchase/contract-term-templates', { code: 'BT-01', title: 'X', content: 'Y' });
    expect(trung.status).toBe(400); expect(JSON.stringify(trung.body)).toContain('đã có');
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contract-term-templates', { code: 'BT-02', title: 'X', content: 'Y' })).status).toBe(403);
    expect((await as(ktToken, 'GET', '/api/v1/purchase/contract-term-templates')).body.data.map((m: { code: string }) => m.code)).toEqual(['BT-01']);
    // chèn = chép nội dung vào hợp đồng
    expect((await as(ktToken, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-DK-01', isNew: true, contract: { partnerCode: 'NCC-DK', status: 'draft', startDate: '2026-01-01', endDate: '2027-12-31', otherTerms: [{ title: 'Bảo trì phát sinh', content: 'Phản hồi trong 48 giờ.' }, { title: 'Bàn giao chìa khoá', content: 'Bàn giao 02 bộ.\nBiên bản ký.' }] } })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/purchase/contract-term-templates', { goc: 'BT-01', code: 'BT-01', title: 'Bảo trì phát sinh', content: 'Đổi 24 giờ', isActive: false })).status).toBe(200);
    const c = (await call(ctx, 'GET', '/api/v1/purchase/contracts/detail?code=HD-DK-01')).body.data.contract;
    expect(c.otherTerms[0].content).toBe('Phản hồi trong 48 giờ.');
    expect(c.otherTerms[1].content).toBe('Bàn giao 02 bộ.\nBiên bản ký.');
    // bộ sổ khác không thấy mẫu
    const ctx2 = await setupTenant();
    expect((await call(ctx2, 'GET', '/api/v1/purchase/contract-term-templates')).body.data).toEqual([]);
    await ctx2.app.close();
  }, 240_000);

  it('DK-04/05: HĐ đã duyệt chỉ đổi qua phụ lục; phụ lục kiểm cùng quy tắc; chờ duyệt giữ 48 giờ; duyệt xong tra 31/12/2026 = 48, 01/01/2027 = 72', async () => {
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-DK-01' })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-DK-01' })).status).toBeLessThan(300);
    const c = (await call(ctx, 'GET', '/api/v1/purchase/contracts/detail?code=HD-DK-01')).body.data.contract;
    const moi = [{ title: 'Bảo trì phát sinh', content: 'Phản hồi trong 72 giờ.' }, c.otherTerms[1]];
    const thang = await call(ctx, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-DK-01', contract: { partnerCode: 'NCC-DK', status: 'active', startDate: '2026-01-01', endDate: '2027-12-31', otherTerms: moi } });
    expect(thang.status).toBe(409);
    const base = { contractCode: 'HD-DK-01', kind: 'dieu-khoan', effectiveDate: '2027-01-01', reason: 'Cập nhật thời gian phản hồi' };
    const loi1 = await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', { ...base, changes: [{ field: 'otherTerms', value: [...moi, { title: 'Mới', content: '' }] }] });
    expect(loi1.status).toBe(400); expect(JSON.stringify(loi1.body)).toContain('thiếu nội dung');
    const loi2 = await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', { ...base, changes: [{ field: 'otherTerms', value: [{ title: 'A', content: 'x'.repeat(2001) }] }] });
    expect(loi2.status).toBe(400);
    const s = await as(ktToken, 'PUT', '/api/v1/purchase/contracts/appendices', { ...base, changes: [{ field: 'otherTerms', value: moi }] });
    expect(s.status, JSON.stringify(s.body)).toBeLessThan(300);
    const id = s.body.data.id as string;
    expect((await as(ktToken, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id })).status).toBeLessThan(300);
    const cho = (await call(ctx, 'GET', '/api/v1/purchase/contracts/detail?code=HD-DK-01')).body.data.contract;
    expect(cho.otherTerms[0].content).toBe('Phản hồi trong 48 giờ.');
    expect((await call(ctx, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id })).status).toBeLessThan(300);
    const t31 = await contractTermsAt(db, tid, 'HD-DK-01', '2026-12-31');
    const t01 = await contractTermsAt(db, tid, 'HD-DK-01', '2027-01-01');
    const nd = (t: { terms: Record<string, unknown> }) => ((t.terms.otherTerms ?? []) as { content: string }[])[0]?.content;
    expect(nd(t31)).toBe('Phản hồi trong 48 giờ.');
    expect(nd(t01)).toBe('Phản hồi trong 72 giờ.');
  }, 240_000);
});
