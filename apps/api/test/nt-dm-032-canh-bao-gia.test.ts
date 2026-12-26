// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — mốc giá nhập để DM14 cảnh báo giá bán thấp hơn giá nhập (chốt 23/12) (đóng góp)
/**
 * Phiếu docs/nghiem-thu/danh-muc/NT-DM-032-canh-bao-gia-ban-duoi-gia-nhap.md.
 *   T1  giá mua lần cuối = phiếu nhập mua đã duyệt mới nhất (chưa thuế, sau CK), giá vốn BQ = kỳ đã tính gần nhất; cả hai × quy đổi ĐVT (Hộp 1, Thùng 12).
 *   T2  lọc skus; mã không có mốc nào thì không có dòng; mã chỉ có một mốc thì mốc kia null.
 *   T3  bảng giá không có → 404. Ghi giá thấp hơn mốc vẫn ghi bình thường (chỉ cảnh báo ở màn).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, khaiKho, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

interface Moc { sku: string; unit: string; avgCost: number | null; avgPeriod: string | null; lastPurchase: number | null; lastPurchaseAt: string | null }

describe('NT-DM-032 — mốc giá nhập (API cost-refs)', () => {
  let t: TestCtx;
  let tid = '';
  const NCC = 'NCC-D32';
  const moc = async (code: string, qs = '') => {
    const r = await call<{ data: Moc[] }>(t, 'GET', `/api/v1/catalog/price-lists/${code}/cost-refs${qs}`);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    return r.body.data;
  };
  const nhap = async (sku: string, docDate: string, price: number) => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'Phép thử' }, docDate,
      lines: [{ lineKey: 'a', sku, name: `Hàng ${sku}`, unit: 'Hộp', qty: 10, price, taxCode: 'V08', lineType: 'buy' }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 500)).toBe(200);
  };

  beforeAll(async () => {
    t = await setupTenant();
    await khaiKho(t);
    await nguoiViTri(t);
    tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC cảnh báo giá', kind: 'supplier' });
    for (const sku of ['D32-A', 'D32-B', 'D32-C']) {
      const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Hộp', taxInCode: 'V08',
        units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 12 }] });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    }
    await db.insertInto('price_lists').values([{ tenant_id: tid, code: 'D32-BG', name: 'Bảng thử' }]).execute();
    // D32-A: nhập 100.000 ngày 01/12 rồi 90.000 ngày 10/12 → giá mua lần cuối 90.000 / Hộp; giá vốn BQ kỳ 11 = 95.000, kỳ 10 = 80.000 → lấy kỳ 11
    await nhap('D32-A', '2026-12-01', 100_000);
    await nhap('D32-A', '2026-12-10', 90_000);
    const von = (sku: string, year: number, month: number, qty: number, value: number) => ({ tenant_id: tid, sku, year, month, opening_qty: '0', opening_value: '0', in_qty: String(qty), in_value: String(value),
      unit_cost: String(value / qty), out_qty: '0', closing_qty: String(qty), closing_value: String(value) });
    // D32-B: chỉ có giá vốn BQ; D32-C: không có mốc nào
    await db.insertInto('inventory_costs').values([von('D32-A', 2026, 10, 10, 800_000), von('D32-A', 2026, 11, 10, 950_000), von('D32-B', 2026, 11, 4, 200_000)]).execute();
  }, 180_000);
  afterAll(async () => { await t.app.close(); });

  it('T1: giá mua lần cuối + giá vốn BQ kỳ gần nhất, quy theo ĐVT', async () => {
    const ds = await moc('D32-BG', '?skus=D32-A');
    expect(ds).toEqual([
      { sku: 'D32-A', unit: 'Hộp', avgCost: 95_000, avgPeriod: '11/2026', lastPurchase: 90_000, lastPurchaseAt: '2026-12-10' },
      { sku: 'D32-A', unit: 'Thùng', avgCost: 1_140_000, avgPeriod: '11/2026', lastPurchase: 1_080_000, lastPurchaseAt: '2026-12-10' },
    ]);
  });

  it('T2: lọc skus; mã không có mốc thì bỏ; thiếu một mốc thì null', async () => {
    const ds = await moc('D32-BG', '?skus=D32-A,D32-B,D32-C');
    expect(ds.map((d) => `${d.sku}/${d.unit}`)).toEqual(['D32-A/Hộp', 'D32-A/Thùng', 'D32-B/Hộp', 'D32-B/Thùng']);
    expect(ds.find((d) => d.sku === 'D32-B' && d.unit === 'Hộp')).toEqual({ sku: 'D32-B', unit: 'Hộp', avgCost: 50_000, avgPeriod: '11/2026', lastPurchase: null, lastPurchaseAt: null });
    const tatCa = await moc('D32-BG');
    expect(tatCa.filter((d) => d.sku.startsWith('D32-')).length).toBe(4);
    expect(await moc('D32-BG', '?skus=')).toEqual([]);
  });

  it('T3: bảng giá không có → 404; ghi giá thấp hơn mốc vẫn ghi (chỉ cảnh báo)', async () => {
    expect((await call(t, 'GET', '/api/v1/catalog/price-lists/KHONG-CO/cost-refs')).status).toBe(404);
    const g = await call(t, 'PUT', '/api/v1/catalog/price-lists/D32-BG/prices', { rows: [{ sku: 'D32-A', unit: 'Hộp', price: 50_000 }], source: 'sua-gia' });
    expect(g.status, JSON.stringify(g.body).slice(0, 300)).toBe(200);
    expect(g.body.data.saved).toBe(1);
  });
});
