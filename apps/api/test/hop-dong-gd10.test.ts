// [2026-11-29 11:30 PM Nguyễn Văn Thủy] HD — GĐ10 tài liệu 30: chuẩn hoá trước chuyển đổi — phiếu nội bộ không cần hợp đồng, rà soát gom NCC thiếu hợp đồng (đóng góp)
/**
 * NCC nội bộ (loại Nội bộ, hoặc MST cùng gốc với công ty): không báo "thiếu hợp đồng", MH36 bỏ qua và đếm riêng.
 * NCC ngoài thiếu hợp đồng: MH36 gom một dòng (số phiếu, tổng tiền, hợp đồng đang có); lập hồ sơ mua lẻ xong dòng hiện hồ sơ đó, phiếu cũ giữ nguyên.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const SKU = 'G10-A';
const phieu = (partnerCode: string) => ({ kind: 'order', docDate: '2026-11-10', branchCode: 'CN01', partnerCode, priceIncludesVat: false, lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }] });
const caiDat = (controls: Record<string, string>) => call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], brandOpening: {}, warnDays: 3, priceWarnPct: 2, requireOrder: false, blockOverOrder: false, controls });
type Ck = { code: string; level: string };
const kiem = async (partnerCode: string) => (await call<{ data: { checks: Ck[] } }>(t, 'POST', '/api/v1/purchase/analyze', phieu(partnerCode))).body.data.checks;

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', '/api/v1/partners/NB-G10', { name: 'Chi nhánh nội bộ', kind: 'internal' });
  await call(t, 'PUT', '/api/v1/partners/NCC-G10', { name: 'NCC ngoài', kind: 'supplier' });
  for (const p of ['NB-G10', 'NCC-G10', 'NCC-G10']) expect((await call(t, 'POST', '/api/v1/purchase/documents', phieu(p))).status).toBeLessThan(300);
  await caiDat({ 'hd.thieu': 'warn' });
}, 90_000);
afterAll(async () => { await caiDat({}); await t.app.close(); });

describe('GĐ10 — chuẩn hoá trước chuyển đổi', () => {
  it('NCC nội bộ không báo thiếu hợp đồng; NCC ngoài báo cảnh báo', async () => {
    expect((await kiem('NB-G10')).some((c) => c.code === 'hd_missing')).toBe(false);
    expect((await kiem('NCC-G10')).find((c) => c.code === 'hd_missing')).toMatchObject({ level: 'warn' });
    expect((await call(t, 'GET', '/api/v1/purchase/internal-partner/NB-G10')).body.data).toEqual({ internal: true });
    expect((await call(t, 'GET', '/api/v1/purchase/internal-partner/NCC-G10')).body.data).toEqual({ internal: false });
  });

  it('MH36 bỏ qua phiếu nội bộ, gom NCC thiếu hợp đồng; lập hồ sơ mua lẻ xong dòng hiện hồ sơ, phiếu cũ vẫn trong rà soát', async () => {
    const ra = async () => (await call(t, 'GET', '/api/v1/purchase/contract-audit?from=2026-11-01&to=2026-11-30')).body.data as { total: number; internal: number; rows: { partnerCode: string; rule: string }[]; byPartner: { partnerCode: string; docs: number; total: number; contracts: { type: string }[] }[] };
    const a = await ra();
    expect(a.internal).toBe(1);
    expect(a.total).toBe(2);
    expect(a.rows.some((r) => r.partnerCode === 'NB-G10')).toBe(false);
    expect(a.byPartner).toHaveLength(1);
    expect(a.byPartner[0]).toMatchObject({ partnerCode: 'NCC-G10', docs: 2, contracts: [] });
    expect(a.byPartner[0]!.total).toBeGreaterThan(0);
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/retail', { partnerCode: 'NCC-G10', docDate: '2026-11-10' })).status).toBeLessThan(300);
    const b = await ra();
    expect(b.byPartner[0]!.docs).toBe(2);
    expect(b.byPartner[0]!.contracts.map((c) => c.type)).toEqual(['retail']);
  });
});
