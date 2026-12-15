// [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11 "khai là dùng": giá một nguồn, hạn mức một ô, đổi trả trong N ngày (đóng góp)
/**
 * Giá NCC khai ngoài hợp đồng → "Đưa vào hợp đồng" gắn số hợp đồng cho chính dòng đó (không trùng, không khai lại); hợp đồng có danh sách mã thì mã tự thêm.
 * Hạn mức công nợ cả hợp đồng (chính sách credit_limit của hợp đồng) là trần cho hạn mức từng đơn vị đăng ký.
 * Đổi trả trong N ngày: phiếu trả quá N ngày kể từ phiếu nhập gốc → kiểm tra đổi trả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-G11';
const sp = (sku: string) => call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=true`, { name: `Hàng ${sku}`, unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
const gia = (sku: string, contractCode?: string) => ({ partnerCode: NCC, sku, unit: 'Hộp', price: 100_000, priceIncludesVat: false, nccSku: '', nccName: '', note: '', isActive: true, warnPct: 2, isDefaultUnit: false, ...(contractCode ? { contractCode } : {}) });
type Row = { sku: string; contractCode?: string; partnerCode: string | null };
const giaNcc = async () => ((await call(t, 'GET', `/api/v1/purchase/supplier-products?partnerCode=${NCC}`)).body.data.rows as Row[]).filter((r) => r.partnerCode === NCC);

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t); // hàng hoá bắt buộc phân kho (09/12)
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ11', kind: 'supplier' });
  for (const s of ['G11-A', 'G11-B', 'G11-C']) await sp(s);
  expect((await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [gia('G11-A'), gia('G11-B')] })).status).toBeLessThan(300);
  expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G11', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', skus: ['G11-C'], returnDays: 10 } })).status).toBe(200);
}, 90_000);
afterAll(async () => { await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, controls: {} }); await t.app.close(); });

describe('GĐ11 — khai là dùng', () => {
  it('giá ngoài hợp đồng đưa vào hợp đồng: cùng dòng (không trùng), mã tự thêm vào hàng hoá hợp đồng; lần hai không còn gì để đưa', async () => {
    expect((await giaNcc()).filter((r) => !r.contractCode)).toHaveLength(2);
    const r = await call(t, 'POST', '/api/v1/purchase/contracts/adopt-prices', { code: 'HD-G11' });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
    expect(r.body.data).toMatchObject({ moved: 2 });
    const sau = await giaNcc();
    expect(sau).toHaveLength(2);
    expect(sau.every((x) => x.contractCode === 'HD-G11')).toBe(true);
    const hd = (await call(t, 'GET', `/api/v1/purchase/contracts/detail?code=HD-G11`)).body.data;
    expect([...(hd.contract?.skus ?? hd.skus)].sort()).toEqual(['G11-A', 'G11-B', 'G11-C']);
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/adopt-prices', { code: 'HD-G11' })).body.data).toMatchObject({ moved: 0 });
  });

  it('giá khai kèm hợp đồng (như Thêm mặt hàng khi NCC có hợp đồng): mã tự vào hàng hoá hợp đồng', async () => {
    await sp('G11-D');
    expect((await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [gia('G11-D', 'HD-G11')] })).status).toBeLessThan(300);
    const hd = (await call(t, 'GET', `/api/v1/purchase/contracts/detail?code=HD-G11`)).body.data;
    expect(hd.contract?.skus ?? hd.skus).toContain('G11-D');
  });

  it('hạn mức đơn vị không vượt hạn mức công nợ cả hợp đồng', async () => {
    expect((await call(t, 'POST', '/api/v1/purchase/policies', { code: 'NCC-G11-HM', kind: 'credit_limit', name: 'Hạn mức HĐ', scope: { partnerCode: NCC, contractCode: 'HD-G11' }, isActive: true, validFrom: '2026-01-01', rule: { limit: 5_000_000, warnPct: 90 } })).status).toBeLessThan(300);
    const vuot = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G11', branchCode: 'CN01', creditLimit: 6_000_000 });
    expect(vuot.status).toBe(400);
    expect(JSON.stringify(vuot.body)).toContain('cả hợp đồng');
    expect((await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G11', branchCode: 'CN01', creditLimit: 4_000_000 })).status).toBeLessThan(300);
  });

  it('hạn thanh toán của đăng ký đơn vị (đã duyệt) được dùng: phiếu chi nhánh đó hạn trả theo số ngày đăng ký', async () => {
    const cu = ((await call(t, 'GET', '/api/v1/purchase/contract-applications?contractCode=HD-G11')).body.data.rows as { id: string; branchCode: string }[]).find((x) => x.branchCode === 'CN01')!;
    const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { id: cu.id, contractCode: 'HD-G11', branchCode: 'CN01', creditLimit: 4_000_000, paymentTermDays: 7 });
    expect(dk.status, JSON.stringify(dk.body).slice(0, 200)).toBeLessThan(300);
    await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    expect((await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {})).status).toBeLessThan(300);
    const a = (await call(t, 'POST', '/api/v1/purchase/analyze', { kind: 'receipt', docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, contractCode: 'HD-G11', priceIncludesVat: false, lines: [{ lineKey: 'a', sku: 'G11-A', name: 'Hàng', unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy' }] })).body.data;
    expect(a.calc.dueDate).toBe('2026-11-17');
  });

  it('đổi trả trong 10 ngày: phiếu trả sau 20 ngày kể từ phiếu nhập gốc → kiểm tra đổi trả', async () => {
    const dong = [{ lineKey: 'a', sku: 'G11-A', name: 'Hàng', unit: 'Hộp', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }];
    const nhap = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', docDate: '2026-11-01', branchCode: 'CN01', partnerCode: NCC, contractCode: 'HD-G11', priceIncludesVat: false, outsideOrder: { reason: 'Thử' }, lines: dong });
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${nhap.body.data.id}/approve`, {})).status).toBeLessThan(300);
    const kiem = async (docDate: string) => ((await call(t, 'POST', '/api/v1/purchase/analyze', { kind: 'return', docDate, branchCode: 'CN01', partnerCode: NCC, contractCode: 'HD-G11', priceIncludesVat: false, refIds: [nhap.body.data.id], lines: [{ ...dong[0], qty: 1 }] })).body.data.checks as { code: string; text: string }[]);
    expect((await kiem('2026-11-21')).find((c) => c.code === 'return_ratio' && c.text.includes('10 ngày'))).toBeTruthy();
    expect((await kiem('2026-11-05')).some((c) => c.text.includes('10 ngày'))).toBe(false);
  });
});
