// [2026-12-23 11:30 PM Nguyễn Văn Thủy] BL-09 — so bốn bên khi mua HO giao thẳng cửa hàng: đặt, nhận, hoá đơn, trả tiền; phần khớp, phần chờ chốt; nơi ghi tồn (UAT38–40) (đóng góp)
/**
 * BL-09 (lane 3) — M06 "Mua HO, giao thẳng cửa hàng" trên MH21:
 *  - HO (CN01) đặt 100 hộp × 100.000 (chưa thuế, VAT 8%), giao thẳng cửa hàng CH01 (đơn vị con); CH01 nhận 98; hoá đơn NCC 100;
 *    HO trả 5.000.000; cước 294.000 chia theo thực nhận (Q-03, đề xuất).
 *  - UAT38: hiện 100, 98, 100 và 5.000.000 đã trả; chỉ 98 là căn cứ ghi kho (sổ kho CH01 có 98, HO không có).
 *  - UAT39: phần chờ chốt 216.000 gồm thuế; chốt "NCC điều chỉnh giảm" thì về 0, nợ phần khớp không đổi 5.584.000.
 *  - UAT40: tổng tồn toàn chuỗi của đơn 98, giá nhập 103.000 gồm cước; vai kho không thấy cột giá.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, khaiKho, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let keToan: TestCtx;
let thuKho: TestCtx;
let orderId = '';
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const NCC = 'NCC-BL09';
const VT = 'NCC-VT-BL09';
const SKU = 'BL09-HOP';
const HOP = { sku: SKU, name: 'Sữa hộp BL-09', unit: 'Hộp', price: 100_000, taxCode: 'V08', lineType: 'buy' };
const bonBen = async (c: TestCtx) => ok<any>(await call(c, 'GET', `/api/v1/purchase/order-four-way?orderId=${orderId}`));
const duyet = async (id: string) => ok(await call(ctx, 'POST', `/api/v1/purchase/documents/${id}/approve`, {}));
const lap = async (b: Record<string, unknown>) => ok<{ id: string; docNo: string }>(await call(ctx, 'POST', '/api/v1/purchase/documents', b));

beforeAll(async () => {
  ctx = await setupTenant();
  // HO = CN01 (đứng tên mua, chịu nợ); cửa hàng CH01 là đơn vị con của HO (nơi nhận, nơi ghi tồn).
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'CH01', name: 'Cửa hàng 01' }));
  await sql`UPDATE branches b SET unit_parent_id = (SELECT p.id FROM branches p WHERE p.tenant_id = b.tenant_id AND p.code = 'CN01')
    WHERE b.tenant_id = (SELECT id FROM tenants WHERE code = ${ctx.tenantCode}) AND b.code = 'CH01'`.execute(db);
  await khaiKho(ctx, 'CN01');
  await khaiKho(ctx, 'CH01');
  ok(await call(ctx, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC sữa BL-09', kind: 'supplier' }));
  ok(await call(ctx, 'PUT', `/api/v1/partners/${VT}`, { name: 'Vận tải BL-09', kind: 'supplier' }));
  ok(await call(ctx, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: HOP.name, unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] }));
  // Hoá đơn NCC (MH22): 100 hộp — NCC xuất theo số đặt.
  ok(await call(ctx, 'POST', '/api/v1/purchase/invoices', {
    partnerCode: NCC, form: '1', series: 'C26TBL', no: '9001', date: '2026-12-05', sellerTaxCode: '0109000009', totalBeforeTax: 10_000_000, totalTax: 800_000, total: 10_800_000, source: 'excel',
    lines: [{ nccSku: 'H', nccName: 'Sua hop', nccUnit: 'HOP', qty: 100, price: 100_000, amount: 10_000_000, taxRate: 8, taxAmount: 800_000, sku: SKU, unit: 'Hộp', matchSource: 'manual' }],
  }));
  // Đơn đặt ở HO, giao thẳng cửa hàng CH01.
  const dh = await lap({ kind: 'order', docDate: '2026-12-02', branchCode: 'CN01', receiveBranches: ['CH01'], partnerCode: NCC, priceIncludesVat: false,
    lines: [{ lineKey: 'a', ...HOP, qty: 100 }] });
  orderId = dh.id;
  await duyet(dh.id);
  // Cửa hàng nhận 98 (phiếu nhập ở CH01 theo đơn), hoá đơn 100 gắn trên phiếu — lệch SL vẫn ghi sổ được.
  const pn = await lap({ kind: 'receipt', docDate: '2026-12-05', branchCode: 'CH01', partnerCode: NCC, priceIncludesVat: false, refIds: [dh.id],
    invoices: [{ no: '9001', serial: 'C26TBL', date: '2026-12-05' }], lines: [{ lineKey: 'r', ...HOP, qty: 98 }] });
  await duyet(pn.id);
  // HO trả NCC 5.000.000.
  const tt = await lap({ kind: 'payment', docDate: '2026-12-06', branchCode: 'CN01', partnerCode: NCC, amount: 5_000_000, method: 'bank', refIds: [pn.id], lines: [] });
  await duyet(tt.id);
  // Cước 294.000 chia theo SL thực nhận (Q-03 đề xuất).
  const cuoc = await lap({ kind: 'cost', docDate: '2026-12-05', branchCode: 'CH01', partnerCode: VT, amount: 294_000, costType: 'van_chuyen', basis: 'qty', refIds: [pn.id], lines: [] });
  await duyet(cuoc.id);
  keToan = await nguoiViTri(ctx, 'vitri_ke_toan_tong_hop');
  // Vai kho: Nhân viên + quyền xem MH21 (thấy số lượng), không có quyền xem giá kho.
  const email = 'thukho-bl09@ketoan.local';
  const uid = String(ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Thủ kho BL-09', role: 'staff', password: 'Kho@12345' })).id);
  const role = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/roles', { code: 'thu_kho_bl09', label: 'Thủ kho', kind: 'job', baseRole: 'staff', reason: 'BL-09 thử' })).id;
  expect((await call(ctx, 'POST', `/api/v1/roles/${role}/rules`, { permission: 'mua-hang:order-match-read', effect: 'allow', reason: 'BL-09 thử', confirmPassword: 'Test@123' })).status).toBe(201);
  expect((await call(ctx, 'POST', `/api/v1/users/${uid}/roles`, { tenantRoleId: role, reason: 'BL-09 thử', confirmPassword: 'Test@123' })).status).toBe(201);
  const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Kho@12345' } });
  thuKho = { ...ctx, token: (res.json() as { data: { token: string } }).data.token };
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-09 so bốn bên khi mua HO giao thẳng cửa hàng', () => {
  it('UAT38 hiện 100, 98, 100 và 5.000.000 đã trả; chỉ 98 là căn cứ ghi kho', async () => {
    const r = await bonBen(keToan);
    expect(r.orders).toHaveLength(1);
    const o = r.orders[0];
    expect(o).toMatchObject({ orderId, buyerBranch: 'CN01', paid: 5_000_000 });
    expect(o.lines).toHaveLength(1);
    expect(o.lines[0]).toMatchObject({ sku: SKU, ordered: 100, received: 98, invoiced: 100, stockQty: 98 });
    // Căn cứ ghi kho: chỉ phiếu nhập (98) ở cửa hàng nhận; HO đứng tên mua nhưng không ghi tồn.
    expect(o.lines[0].stockPlaces).toEqual([{ branchCode: 'CH01', qty: 98 }]);
    const sm = ok<any>(await call(keToan, 'GET', '/api/v1/inventory/stock-movement?from=2026-12-01&to=2026-12-31&branchCodes=CH01'));
    expect(sm.rows.find((x: any) => x.sku === SKU)?.closingQty).toBe(98);
    const ho = ok<any>(await call(keToan, 'GET', '/api/v1/inventory/stock-movement?from=2026-12-01&to=2026-12-31&branchCodes=CN01'));
    expect(ho.rows.find((x: any) => x.sku === SKU)?.closingQty ?? 0).toBe(0);
  });

  it('UAT39 phần chờ chốt 216.000 gồm thuế; chốt "NCC điều chỉnh giảm" thì về 0, nợ phần khớp không đổi 5.584.000', async () => {
    const o = (await bonBen(keToan)).orders[0];
    expect(o.lines[0]).toMatchObject({ matchedQty: 98, overQty: 2, pendingQty: 2 });
    expect(o).toMatchObject({ matchedValue: 10_584_000, pendingValue: 216_000, debt: 5_584_000, close: null });
    const c = await call(ctx, 'POST', `/api/v1/purchase/order-four-way/${orderId}/close`, { method: 'ncc_giam', note: 'NCC hứa xuất hoá đơn điều chỉnh giảm 2 hộp' });
    expect(c.status, JSON.stringify(c.body).slice(0, 400)).toBe(200);
    const s = (await bonBen(keToan)).orders[0];
    expect(s).toMatchObject({ pendingValue: 0, matchedValue: 10_584_000, debt: 5_584_000 });
    expect(s.close).toMatchObject({ method: 'ncc_giam' });
    expect(s.lines[0]).toMatchObject({ overQty: 2, pendingQty: 0 });
    // Vai kho không chốt được.
    expect((await call(thuKho, 'POST', `/api/v1/purchase/order-four-way/${orderId}/close`, { method: 'ncc_giam' })).status).toBe(403);
  });

  it('UAT40 tổng tồn toàn chuỗi của đơn 98, giá nhập 103.000 gồm cước; vai kho không thấy cột giá', async () => {
    const o = (await bonBen(keToan)).orders[0];
    expect(o.lines[0]).toMatchObject({ stockQty: 98, freight: 294_000, unitCost: 103_000 });
    expect(o.stockQty).toBe(98);
    const k = await bonBen(thuKho);
    const ko = k.orders[0];
    expect(ko.lines[0]).toMatchObject({ ordered: 100, received: 98, invoiced: 100, stockQty: 98, price: null, unitCost: null, freight: null, pendingValue: null });
    expect(ko).toMatchObject({ stockQty: 98, paid: null, matchedValue: null, pendingValue: null, debt: null });
    expect(k.masked).toEqual(expect.arrayContaining(['orders.*.lines.*.unitCost', 'orders.*.paid']));
    expect(JSON.stringify(k)).not.toContain('103000');
    expect((await bonBen(keToan)).masked).toEqual([]);
  });
});
