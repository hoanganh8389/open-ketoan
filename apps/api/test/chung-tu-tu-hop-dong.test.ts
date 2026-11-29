// [2026-11-29 Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: mọi chứng từ từ hợp đồng (đóng góp)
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
const caiDat = (requireContract: boolean) => call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, requireContract });

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC chứng từ từ hợp đồng', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'POST', '/api/v1/branches', { code: 'CN-CT2', name: 'Chi nhánh 2' });
  const hd = (code: string, extra: Record<string, unknown> = {}) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { partnerCode: NCC, status: 'active', signedDate: '2026-01-01', startDate: '2026-01-01', endDate: '2026-12-31', ...extra } });
  expect((await hd('HD-CT-CN', { branchCodes: ['CN-CT2'] })).status).toBe(200);
  expect((await hd('HD-CT-DK')).status).toBe(200);
}, 90_000);
afterAll(async () => { await caiDat(false); await t.app.close(); });

describe('Mọi chứng từ từ hợp đồng', () => {
  it('bật bắt buộc: phiếu không hợp đồng bị chặn; tắt: như cũ', async () => {
    expect((await caiDat(true)).status).toBeLessThan(300);
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu());
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Hồ sơ mua lẻ');
    await caiDat(false);
    expect((await call(t, 'POST', '/api/v1/purchase/documents', phieu())).status).toBeLessThan(300);
    await caiDat(true);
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

  it('hợp đồng chỉ áp dụng chi nhánh khác → chặn; đã có đăng ký áp dụng → chỉ đơn vị đã duyệt, trong thời gian đăng ký', async () => {
    const cn = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-CN' }));
    expect(cn.status).toBe(400);
    expect(JSON.stringify(cn.body)).toContain('chỉ áp dụng cho CN-CT2');
    expect((await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-DK' }))).status).toBeLessThan(300);
    const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-CT-DK', branchCode: 'CN-CT2', validFrom: '2026-06-01', validTo: '2026-12-31' });
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    expect((await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {})).status).toBeLessThan(300);
    const chua = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-DK' }));
    expect(chua.status).toBe(400);
    expect(JSON.stringify(chua.body)).toContain('chưa đăng ký áp dụng');
    const som = await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-DK', branchCode: 'CN-CT2', docDate: '2026-05-10' }));
    expect(JSON.stringify(som.body)).toContain('ngoài khoảng');
    expect((await call(t, 'POST', '/api/v1/purchase/documents', phieu({ contractCode: 'HD-CT-DK', branchCode: 'CN-CT2' }))).status).toBeLessThan(300);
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
