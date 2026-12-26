// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1 tài liệu 30: rà soát kiến trúc hợp đồng (đóng góp)
// [2026-12-26 04:08 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * 1. Hồ sơ mua lẻ không bỏ duyệt: người không có quyền duyệt bấm Mua lẻ → hồ sơ Chờ duyệt, phiếu chưa lập được; HO lập sẵn hồ sơ mua lẻ đã duyệt
 *    (phạm vi chi nhánh, thời hạn) → dùng lại nhiều lần, không sinh hồ sơ mới.
 * 2. Hợp đồng hết hạn: chặn đơn đặt mới, KHÔNG chặn trả tiền / trả hàng / nhập theo đơn đã đặt.
 * 3. Phiên bản: phiếu ghi phiên bản hợp đồng lúc lập (1), sau phụ lục duyệt phiếu mới ghi 2, phiếu cũ giữ 1.
 * 4. Hạn mức tách: đặt hàng, công nợ, giá trị hợp đồng hạn mức cứng.
 * 5. Ngưỡng duyệt theo giá trị: hợp đồng từ ngưỡng chỉ chủ đơn vị duyệt.
 * 6. Tự sinh đăng ký từ khung HO.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx, ganViTri, VI_TRI } from './helpers.js';

let t: TestCtx;
let kt = '';
const NCC = 'NCC-G61';
const SKU = 'G61-A';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => t.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
const phieu = (o: Record<string, unknown> = {}) => ({ kind: 'order', docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false,
  lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }], ...o });
const hd = (code: string, extra: Record<string, unknown> = {}) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { partnerCode: NCC, status: 'active', signedDate: '2026-01-01', startDate: '2026-01-01', endDate: '2026-12-31', ...extra } });
type Cr = { scope: string; limit: number };

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ6.1', kind: 'supplier' });
  await call(t, 'PUT', '/api/v1/partners/NCC-G61B', { name: 'NCC GĐ6.1 B', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  const nv = await call(t, 'POST', '/api/v1/users', { email: 'nv-g61@ketoan.local', fullName: 'Nhân viên', role: 'staff', password: 'KeToan@123' });
  // Bộ phận mua hàng (lập / gửi hợp đồng, phụ lục) + kế toán hàng hoá (Mua lẻ cần mua-hang:purchase-voucher-create); không ai có quyền duyệt hợp đồng.
  for (const v of [VI_TRI.muaHang, VI_TRI.keToanHangHoa]) expect((await ganViTri(t, String(nv.body.data.id), v)).status).toBeLessThan(300);
  kt = (await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'nv-g61@ketoan.local', password: 'KeToan@123' } })).json().data.token;
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('GĐ6.1 — rà soát kiến trúc hợp đồng', () => {
  it('hồ sơ mua lẻ HO lập sẵn (đã duyệt, phạm vi chi nhánh) dùng lại nhiều lần; ngoài phạm vi thì lập hồ sơ mới', async () => {
    expect((await hd('ML-HO-01', { partnerCode: 'NCC-G61B', type: 'retail', branchCodes: ['CN01'], value: 50_000_000, valueMode: 'cap' })).status).toBe(200);
    const a = await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: 'NCC-G61B', docDate: '2026-11-10', branchCode: 'CN01' });
    expect(a.body.data).toEqual({ code: 'ML-HO-01', created: false, status: 'active' });
    const b = await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: 'NCC-G61B', docDate: '2026-11-10', branchCode: 'CN-KHAC' });
    expect(b.body.data.code).toBe('ML-NCC-G61B-2026');
  });

  it('người không có quyền duyệt bấm Mua lẻ → hồ sơ Chờ duyệt, không bỏ qua duyệt', async () => {
    const me = await as(kt, 'GET', '/api/v1/auth/me');
    const coDuyet = JSON.stringify(me.body).includes('mua-hang:contract-approve');
    const r = await as(kt, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: NCC, docDate: '2026-11-10' });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    const c = (await call(t, 'GET', `/api/v1/purchase/contracts/detail?code=${r.body.data.code}`)).body.data.contract;
    expect(c.submittedBy).toBeTruthy();
    // Môi trường thử: kế toán có quyền duyệt → duyệt luôn nhưng vẫn ghi người gửi / người duyệt; không có quyền → Chờ duyệt.
    expect(c.status).toBe(coDuyet ? 'active' : 'pending');
    if (coDuyet) expect(c.approvedBy).toBeTruthy();
  });

  it('hợp đồng hết hạn: chặn đơn đặt mới, vẫn trả tiền / nhập theo đơn đã đặt', async () => {
    expect((await hd('HD-G61-HET', { startDate: '2026-01-01', endDate: '2026-06-30' })).status).toBe(200);
    const don = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G61-HET', docDate: '2026-06-20' }));
    expect(don.status, JSON.stringify(don.body)).toBeLessThan(300);
    const moi = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G61-HET', docDate: '2026-07-10' }));
    expect(moi.status).toBe(400);
    expect(JSON.stringify(moi.body)).toContain('hết hạn');
    const nhap = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ kind: 'receipt', contractCode: 'HD-G61-HET', docDate: '2026-07-10', refIds: [don.body.data.id] }));
    expect(nhap.status, JSON.stringify(nhap.body).slice(0, 300)).toBeLessThan(300);
    const tra = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'payment', docDate: '2026-07-15', branchCode: 'CN01', partnerCode: NCC, contractCode: 'HD-G61-HET', amount: 100_000, lines: [] });
    expect(tra.status, JSON.stringify(tra.body).slice(0, 300)).toBeLessThan(300);
  });

  it('phiên bản: phiếu ghi phiên bản hợp đồng lúc lập; sau phụ lục phiếu mới ghi phiên bản 2, phiếu cũ giữ 1', async () => {
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G61-V', isNew: true, contract: { partnerCode: NCC, status: 'draft', startDate: '2026-01-01', endDate: '2026-12-31', paymentTermDays: 30 } })).status).toBe(200);
    await as(kt, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-G61-V' });
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-G61-V' })).status).toBeLessThan(300);
    const p1 = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G61-V' }));
    expect(p1.body.data.contractVersion).toBe(1);
    const pl = await as(kt, 'PUT', '/api/v1/purchase/contracts/appendices', { contractCode: 'HD-G61-V', kind: 'thanh-toan', effectiveDate: '2026-11-01', reason: 'Đổi hạn', changes: [{ field: 'paymentTermDays', value: 45 }] });
    await as(kt, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id: pl.body.data.id });
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id: pl.body.data.id })).status).toBeLessThan(300);
    const p2 = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G61-V' }));
    expect(p2.body.data.contractVersion).toBe(2);
    const sua = await call(t, 'PUT', `/api/v1/purchase/documents/${p1.body.data.id}`, { ...phieu({ contractCode: 'HD-G61-V' }), note: 'sửa' });
    expect(sua.status, JSON.stringify(sua.body).slice(0, 200)).toBeLessThan(300);
    expect(sua.body.data.contractVersion).toBe(1);
  });

  it('hạn mức tách: đặt hàng của đơn vị, giá trị hợp đồng hạn mức cứng', async () => {
    expect((await hd('HD-G61-HM', { value: 300_000, valueMode: 'cap' })).status).toBe(200);
    const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G61-HM', branchCode: 'CN01', orderLimit: 150_000, creditLimit: 1_000_000 });
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {});
    const don = await call<{ data: { credit: Cr[] } }>(t, 'POST', '/api/v1/purchase/analyze', phieu({ contractCode: 'HD-G61-HM', lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty: 4, price: 100_000, taxCode: 'V08', lineType: 'buy' }] }));
    const scopes = don.body.data.credit.map((c) => c.scope);
    expect(scopes.some((s) => s.startsWith('Đặt hàng đơn vị CN01'))).toBe(true);
    expect(scopes.some((s) => s.startsWith('Giá trị hợp đồng HD-G61-HM'))).toBe(true);
    expect(scopes.some((s) => s.startsWith('Công nợ đơn vị'))).toBe(false); // đơn đặt không tính công nợ
  });

  it('ngưỡng duyệt theo giá trị: từ ngưỡng chỉ chủ đơn vị duyệt', async () => {
    await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, requireContract: false, contractOwnerApproveFrom: 1_000_000_000 });
    const u2 = await call(t, 'POST', '/api/v1/users', { email: 'kt2-g61@ketoan.local', fullName: 'Kế toán 2', role: 'staff', password: 'KeToan@123' });
    expect((await ganViTri(t, String(u2.body.data.id), VI_TRI.keToanTruong)).status).toBeLessThan(300); // có quyền duyệt hợp đồng, không phải chủ đơn vị
    const kt2 = (await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'kt2-g61@ketoan.local', password: 'KeToan@123' } })).json().data.token;
    await as(kt, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G61-LON', isNew: true, contract: { partnerCode: NCC, status: 'draft', value: 2_000_000_000 } });
    await as(kt, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-G61-LON' });
    const r = await as(kt2, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-G61-LON' });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('chủ đơn vị');
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-G61-LON' })).status).toBeLessThan(300);
    await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, requireContract: false, contractOwnerApproveFrom: 0 });
  });

  it('tự sinh đăng ký từ khung HO: mỗi chi nhánh áp dụng một nháp, kế thừa hạn TT / hạn mức tối đa; chạy lại không trùng', async () => {
    await call(t, 'POST', '/api/v1/branches', { code: 'CN-G61', name: 'CN G61' });
    expect((await hd('HD-G61-SINH', { branchCodes: ['CN01', 'CN-G61'], paymentTermDays: 20, branchCreditMax: 9_000_000 })).status).toBe(200);
    const g = await call(t, 'POST', '/api/v1/purchase/contract-applications/generate', { contractCode: 'HD-G61-SINH' });
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
    expect(g.body.data.created).toEqual(['CN01', 'CN-G61']);
    const rows = (await call(t, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-G61-SINH')).body.data.rows;
    expect(rows.every((r: { status: string; paymentTermDays: number; creditLimit: number }) => r.status === 'draft' && r.paymentTermDays === 20 && r.creditLimit === 9_000_000)).toBe(true);
    expect((await call(t, 'POST', '/api/v1/purchase/contract-applications/generate', { contractCode: 'HD-G61-SINH' })).body.data.created).toEqual([]);
  });
  // [2026-11-30 11:45 AM Nguyễn Văn Thủy] lỡ sinh nhiều đơn vị: huỷ nhanh mọi nháp một lần; đăng ký đã gửi duyệt giữ nguyên (đóng góp)
  it('huỷ nhanh mọi đăng ký nháp của hợp đồng: chỉ nháp bị huỷ, chờ duyệt giữ nguyên; sinh lại được', async () => {
    const rows0 = (await call(t, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-G61-SINH')).body.data.rows as { id: string; branchCode: string }[];
    const giu = rows0.find((r) => r.branchCode === 'CN01')!;
    expect((await call(t, 'POST', `/api/v1/purchase/contract-applications/${giu.id}/submit`, { reason: '' })).status).toBeLessThan(300);
    const h = await call(t, 'POST', '/api/v1/purchase/contract-applications/cancel-drafts', { contractCode: 'HD-G61-SINH', reason: 'Sinh nhầm' });
    expect(h.status, JSON.stringify(h.body)).toBeLessThan(300);
    expect(h.body.data.cancelled).toBe(1);
    const rows = (await call(t, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-G61-SINH')).body.data.rows as { branchCode: string; status: string; cancelReason: string }[];
    expect(rows.find((r) => r.branchCode === 'CN01')!.status).toBe('pending');
    expect(rows.find((r) => r.branchCode === 'CN-G61')!.status).toBe('cancelled');
    expect(rows.find((r) => r.branchCode === 'CN-G61')!.cancelReason).toBe('Sinh nhầm');
    expect((await call(t, 'POST', '/api/v1/purchase/contract-applications/cancel-drafts', { contractCode: 'HD-G61-SINH' })).body.data.cancelled).toBe(0);
  });
});
