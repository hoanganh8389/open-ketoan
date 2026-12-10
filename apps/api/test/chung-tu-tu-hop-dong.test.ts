// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: mọi chứng từ từ hợp đồng (đóng góp)
/**
 * Bật "Bắt buộc theo hợp đồng": phiếu mới không hợp đồng bị chặn; hồ sơ mua lẻ (HD10) tự lập một lần / NCC / năm và dùng được ngay.
 * Hợp đồng chỉ áp dụng chi nhánh / đã có đăng ký áp dụng: chi nhánh khác hoặc ngoài thời gian đăng ký bị chặn. Hạn mức công nợ theo đăng ký
 * của đơn vị (theo tháng) hiện ở phân tích phiếu. Tắt công tắc: phiếu không hợp đồng như cũ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-CTHD';
const SKU = 'CTHD-A';
const phieu = (o: Record<string, unknown> = {}) => ({ kind: 'order', docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false,
  lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }], ...o });
// GĐ6.3: quy tắc kiểm soát 3 mức — mặc định thiếu hợp đồng Không kiểm, phạm vi chi nhánh / đăng ký Cảnh báo.
const caiDat = (controls: Record<string, string> = {}) => call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, controls: { 'hd.thieu': 'off', 'hd.chi-nhanh': 'warn', 'hd.dang-ky': 'warn', ...controls } });
type Ck = { code: string; level: string; blocking?: boolean };
const kiem = async (body: Record<string, unknown>) => (await call<{ data: { checks: Ck[] } }>(t, 'POST', '/api/v1/purchase/analyze', body)).body.data.checks;

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC chứng từ từ hợp đồng', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'POST', '/api/v1/branches', { code: 'CN-CT2', name: 'Chi nhánh 2' });
  const hd = (code: string, extra: Record<string, unknown> = {}) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { partnerCode: NCC, status: 'active', signedDate: '2026-01-01', startDate: '2026-01-01', endDate: '2026-12-31', ...extra } });
  expect((await hd('HD-CT-CN', { branchCodes: ['CN-CT2'] })).status).toBe(200);
  expect((await hd('HD-CT-DK')).status).toBe(200);
}, 90_000);
afterAll(async () => { await caiDat(); await t.app.close(); });

describe('Mọi chứng từ từ hợp đồng', () => {
  it('thiếu hợp đồng: Không kiểm → không có kiểm tra; Cảnh báo → cảnh báo; Chặn → lưu Nháp được, không duyệt được', async () => {
    expect((await caiDat()).status).toBeLessThan(300);
    expect((await kiem(phieu())).some((c) => c.code === 'hd_missing')).toBe(false);
    await caiDat({ 'hd.thieu': 'warn' });
    expect((await kiem(phieu())).find((c) => c.code === 'hd_missing')).toMatchObject({ level: 'warn', blocking: false });
    await caiDat({ 'hd.thieu': 'block' });
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu());
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
    const duyet = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`, {});
    expect(duyet.status).toBe(409);
    expect(JSON.stringify(duyet.body)).toContain('chưa theo hợp đồng');
    const cai = (await call(t, 'GET', '/api/v1/purchase/settings')).body.data;
    expect(cai.controls['hd.thieu']).toBe('block');
    // Lưu cài đặt cũ không gửi bảng kiểm soát → giữ nguyên bảng đang lưu
    await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false });
    expect((await call(t, 'GET', '/api/v1/purchase/settings')).body.data.controls['hd.thieu']).toBe('block');
    await caiDat();
  });

  it('hồ sơ mua lẻ: tự lập ML-<NCC>-<năm> Đang hiệu lực, gọi lại dùng chung; phiếu theo hồ sơ ghi được', async () => {
    const a = await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: NCC, docDate: '2026-11-10' });
    expect(a.status, JSON.stringify(a.body)).toBeLessThan(300);
    expect(a.body.data).toEqual({ code: `ML-${NCC}-2026`, created: true, status: 'active' });
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: NCC, docDate: '2026-03-01' })).body.data.created).toBe(false);
    const c = (await call(t, 'GET', `/api/v1/purchase/contracts/detail?code=ML-${NCC}-2026`)).body.data.contract;
    expect(c).toMatchObject({ type: 'retail', status: 'active', startDate: '2026-01-01', endDate: '2026-12-31' });
    expect(c.approvedBy).toBeTruthy();
    expect(c.submittedBy).toBeTruthy();
    const p = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: `ML-${NCC}-2026` }));
    expect(p.status, JSON.stringify(p.body)).toBeLessThan(300);
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: 'KHONG-CO', docDate: '2026-11-10' })).status).toBe(400);
  });

  it('phạm vi chi nhánh / đăng ký: mặc định Cảnh báo (shop không bị chặn — chuyển tiếp dữ liệu cũ); Chặn → không duyệt được', async () => {
    const cn = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-CN' }));
    expect(cn.status, JSON.stringify(cn.body).slice(0, 200)).toBeLessThan(300);
    expect((await kiem(phieu({ contractCode: 'HD-CT-CN' }))).find((c) => c.code === 'hd_branch')).toMatchObject({ level: 'warn', blocking: false });
    const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-CT-DK', branchCode: 'CN-CT2', validFrom: '2026-06-01', validTo: '2026-12-31' });
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    expect((await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {})).status).toBeLessThan(300);
    expect((await kiem(phieu({ contractCode: 'HD-CT-DK' }))).find((c) => c.code === 'hd_application')?.level).toBe('warn');
    expect(JSON.stringify(await kiem(phieu({ contractCode: 'HD-CT-DK', branchCode: 'CN-CT2', docDate: '2026-05-10' })))).toContain('ngoài khoảng');
    expect((await kiem(phieu({ contractCode: 'HD-CT-DK', branchCode: 'CN-CT2' }))).some((c) => c.code === 'hd_application' || c.code === 'hd_branch')).toBe(false);
    await caiDat({ 'hd.chi-nhanh': 'block' });
    const duyet = await call(t, 'POST', `/api/v1/purchase/documents/${cn.body.data.id}/approve`, {});
    expect(duyet.status).toBe(409);
    expect(JSON.stringify(duyet.body)).toContain('ngoài phạm vi');
    await caiDat();
  });

  it('hạn mức công nợ theo đăng ký của đơn vị (theo tháng) hiện ở phân tích phiếu', async () => {
    const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-CT-DK', branchCode: 'CN01', purchaseLimit: 500_000, purchasePeriod: 'month' });
    expect(dk.status, JSON.stringify(dk.body)).toBeLessThan(300);
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {});
    const r = await call<{ data: { credit: { scope: string; limit: number }[] } }>(t, 'POST', '/api/v1/purchase/analyze', phieu({ kind: 'receipt', contractCode: 'HD-CT-DK', outsideOrder: { reason: 'Thử' } }));
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const c = r.body.data.credit.find((x) => x.scope.startsWith('Mua hàng đơn vị CN01'));
    expect(c?.limit).toBe(500_000);
    expect(c?.scope).toContain('tháng từ 01/11/2026');
  });
});
