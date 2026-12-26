// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: phụ lục theo ngày hiệu lực, mua lẻ theo khung, tỷ lệ đổi trả, mức kiểm soát giá / hạn mức (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, type TestCtx, khaiKho, VI_TRI } from './helpers.js';

let t: TestCtx;
let kt = '';
const NCC = 'NCC-G63';
const SKU = 'G63-A';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => t.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
const dong = (qty: number, price = 100_000) => [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty, price, taxCode: 'V08', lineType: 'buy' }];
const phieu = (o: Record<string, unknown> = {}) => ({ kind: 'order', docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, lines: dong(2), ...o });
const caiDat = (controls: Record<string, string>) => call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, controls });
type Ck = { code: string; level: string; blocking?: boolean; text: string };
type Cr = { scope: string; limit: number };
const phanTich = async (body: Record<string, unknown>) => (await call<{ data: { checks: Ck[]; credit: Cr[] } }>(t, 'POST', '/api/v1/purchase/analyze', body)).body.data;

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t); // hàng hoá bắt buộc phân kho (09/12)
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ6.3', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  // Nhân viên Bộ phận Mua hàng: lập / gửi hợp đồng, phụ lục (mua-hang:contract-update)
  const nv = await call(t, 'POST', '/api/v1/users', { email: 'nv-g63@ketoan.local', fullName: 'Nhân viên', role: 'staff', password: 'KeToan@123' });
  expect((await ganViTri(t, String(nv.body.data.id), VI_TRI.muaHang)).status).toBeLessThan(300);
  kt = (await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'nv-g63@ketoan.local', password: 'KeToan@123' } })).json().data.token;
}, 90_000);
afterAll(async () => { await caiDat({}); await t.app.close(); });

describe('GĐ6.3', () => {
  it('phụ lục theo ngày hiệu lực: gia hạn hiệu lực từ 01/12 — phiếu 15/12 lập được (phiên bản 2), phiếu 20/11 vẫn phiên bản 1', async () => {
    await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G63-PL', isNew: true, contract: { partnerCode: NCC, status: 'draft', startDate: '2026-01-01', endDate: '2026-11-30' } });
    await as(kt, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-G63-PL' });
    await call(t, 'POST', '/api/v1/purchase/contracts/approve', { code: 'HD-G63-PL' });
    const pl = await as(kt, 'PUT', '/api/v1/purchase/contracts/appendices', { contractCode: 'HD-G63-PL', kind: 'thoi-han', effectiveDate: '2026-12-01', reason: 'Gia hạn', changes: [{ field: 'endDate', value: '2027-06-30' }] });
    await as(kt, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id: pl.body.data.id });
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/appendices/approve', { id: pl.body.data.id })).status).toBeLessThan(300);
    const truoc = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G63-PL', docDate: '2026-11-20' }));
    expect(truoc.body.data.contractVersion).toBe(1);
    const sau = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G63-PL', docDate: '2026-12-15' }));
    expect(sau.status, JSON.stringify(sau.body).slice(0, 200)).toBeLessThan(300);
    expect(sau.body.data.contractVersion).toBe(2);
  });

  it('mua lẻ theo khung: hạn mức mỗi giao dịch — trong khung không chặn, vượt khung cần duyệt ngoại lệ', async () => {
    await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'ML-G63', isNew: true, contract: { type: 'retail', partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', txLimit: 500_000 } });
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: NCC, docDate: '2026-11-10' })).body.data).toEqual({ code: 'ML-G63', created: false, status: 'active' });
    const trong = await phanTich(phieu({ contractCode: 'ML-G63', lines: dong(3) }));
    expect(trong.checks.some((c) => c.code === 'credit_exceeded')).toBe(false);
    const vuot = await phanTich(phieu({ contractCode: 'ML-G63', lines: dong(8) }));
    expect(vuot.credit.find((c) => c.scope.startsWith('Mỗi giao dịch'))?.limit).toBe(500_000);
    expect(vuot.checks.find((c) => c.code === 'credit_exceeded')).toMatchObject({ level: 'error', blocking: true });
  });

  it('mức kiểm soát vượt hạn mức: Cảnh báo → không chặn; Không kiểm → không hiện', async () => {
    await caiDat({ 'han-muc': 'warn' });
    expect((await phanTich(phieu({ contractCode: 'ML-G63', lines: dong(8) }))).checks.find((c) => c.code === 'credit_exceeded')).toMatchObject({ level: 'warn', blocking: false });
    await caiDat({ 'han-muc': 'off' });
    expect((await phanTich(phieu({ contractCode: 'ML-G63', lines: dong(8) }))).checks.some((c) => c.code === 'credit_exceeded')).toBe(false);
    await caiDat({});
  });

  it('tỷ lệ đổi trả: trả quá % hợp đồng → cảnh báo; Chặn → chặn duyệt', async () => {
    await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G63-TR', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', returnPct: 5 } });
    const n = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ kind: 'receipt', contractCode: 'HD-G63-TR', lines: dong(10), outsideOrder: { reason: 'Thử' } }));
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${n.body.data.id}/approve`, {})).status, JSON.stringify(n.body).slice(0, 200)).toBeLessThan(300);
    const tra = { kind: 'return', docDate: '2026-11-12', branchCode: 'CN01', partnerCode: NCC, contractCode: 'HD-G63-TR', priceIncludesVat: false, lines: dong(1), refIds: [n.body.data.id] };
    expect((await phanTich(tra)).checks.find((c) => c.code === 'return_ratio')).toMatchObject({ level: 'warn' });
    await caiDat({ 'doi-tra': 'block' });
    expect((await phanTich(tra)).checks.find((c) => c.code === 'return_ratio')).toMatchObject({ level: 'error', blocking: true });
    await caiDat({ 'doi-tra': 'off' });
    expect((await phanTich(tra)).checks.some((c) => c.code === 'return_ratio')).toBe(false);
    await caiDat({});
  });

  it('rà soát trước chuyển đổi (MH36): đếm phiếu thiếu hợp đồng / sai chi nhánh / vượt hạn mức, kèm nguyên nhân; chỉ đọc', async () => {
    await call(t, 'POST', '/api/v1/purchase/documents', phieu());
    await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G63-CN', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: ['CN-KHAC'] } });
    await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-G63-CN' }));
    await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'ML-G63', lines: dong(8) }));
    const r = await call(t, 'GET', '/api/v1/purchase/contract-audit?from=2026-11-01&to=2026-11-30');
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    const dem = Object.fromEntries((r.body.data.rules as { rule: string; count: number }[]).map((x) => [x.rule, x.count]));
    expect(dem['hd.thieu']).toBeGreaterThanOrEqual(1);
    expect(dem['hd.chi-nhanh']).toBeGreaterThanOrEqual(1);
    expect(dem['han-muc']).toBeGreaterThanOrEqual(1);
    const row = (r.body.data.rows as { rule: string; reason: string; contractCode: string }[]).find((x) => x.rule === 'hd.chi-nhanh');
    expect(row?.reason).toContain('CN-KHAC');
  });
});
