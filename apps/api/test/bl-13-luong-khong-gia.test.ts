// [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-13 — L3-C02 thủ kho thấy lượng, không thấy giá: báo cáo kho, HT18, dòng tổng (Q-07, UAT40 D3) (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * BL-13 (lane 3) — mức quyền "thấy lượng, không thấy giá" (Q-07: có, mặc định cho thủ kho).
 *  - Thủ kho = vai Nhân viên (staff) + vai đơn vị "Thủ kho" cho xem chứng từ (HT18). Không có kho:stock-value-read.
 *  - Báo cáo kho (ACC83 nhập xuất tồn, gom nhóm, ACC82 / KHO06 sổ chi tiết) và HT18: số lượng đúng; giá, thành tiền, giá vốn và
 *    dòng tổng tiền là null ngay từ máy chủ (maskFields của lõi); `masked` báo cột bị che để màn bỏ cột và tệp xuất không có giá.
 *  - Kế toán (có quyền) vẫn thấy giá như cũ.
 * Dữ liệu giả lập.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

let ctx: TestCtx;
let thuKho: TestCtx;
let keToan: TestCtx;
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };
const SKU = 'BL13-HANG';
const KY = 'from=2026-12-01&to=2026-12-31';

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'K13', name: 'Kho BL-13' }));
  ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: 'K13-1', branchCode: 'K13', name: 'Kho chính', isDefault: true }));
  ok(await call(ctx, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng BL-13', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] }));
  const tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id;
  await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'NK-BL13', 'Nhập hàng thử BL-13', 'increase', '7118', true)
    ON CONFLICT DO NOTHING`.execute(db);
  keToan = await nguoiViTri(ctx, VI_TRI.keToanTruong); // duyệt phiếu nhập kho (kho:adjustment-approve) + thấy giá
  // Phiếu nhập kho lập ở Kho (HT18 có dòng stock.receipt với số lượng + thành tiền dòng): 98 hộp × 103.000 (giá nhập gồm cước, UAT40).
  const nk = ok<{ docKey: string }>(await call(ctx, 'POST', '/api/v1/kho/phieu-nhap', { key: 'bl13-nk-0001-abcdef', docDate: '2026-12-02', branchCode: 'K13', purposeCode: 'NK-BL13',
    lines: [{ lineKey: '1', sku: SKU, name: 'Hàng BL-13', unit: 'Hộp', qty: 98, price: 103_000 }] }));
  ok(await call(keToan, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: nk.docKey }));
  // Thủ kho: vai Nhân viên + vai đơn vị cho xem chứng từ (HT18), như nhóm Thủ kho của TGS.
  const email = 'thukho-bl13@ketoan.local';
  const uid = String(ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Thủ kho BL-13', role: 'staff', password: 'Kho@12345' })).id);
  const role = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/roles', { code: 'thu_kho_bl13', label: 'Thủ kho', kind: 'job', baseRole: 'staff', reason: 'BL-13 thử' })).id;
  expect((await call(ctx, 'POST', `/api/v1/roles/${role}/rules`, { permission: 'documents:read', effect: 'allow', reason: 'BL-13 thử', confirmPassword: 'Test@123' })).status).toBe(201);
  expect((await call(ctx, 'POST', `/api/v1/users/${uid}/roles`, { tenantRoleId: role, reason: 'BL-13 thử', confirmPassword: 'Test@123' })).status).toBe(201);
  const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Kho@12345' } });
  thuKho = { ...ctx, token: (res.json() as { data: { token: string } }).data.token };
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

const VALUE_KEYS = ['openingValue', 'inValue', 'outValue', 'closingValue', 'purchaseValue', 'cogsValue', 'transferInValue', 'transferOutValue', 'internalInValue', 'internalOutValue'];

describe('BL-13 thấy lượng, không thấy giá', () => {
  it('L3-C02 thủ kho thấy số lượng ở báo cáo kho và HT18; API, dòng tổng không có giá — kế toán vẫn thấy giá', async () => {
    // ACC83 nhập xuất tồn theo mặt hàng
    const tk = ok<any>(await call(thuKho, 'GET', `/api/v1/inventory/stock-movement?${KY}`));
    const r = tk.rows.find((x: any) => x.sku === SKU);
    expect(r, JSON.stringify(tk.rows).slice(0, 300)).toMatchObject({ inQty: 98, closingQty: 98 });
    for (const k of VALUE_KEYS) expect(r[k], k).toBeNull();
    for (const k of Object.keys(tk.totals)) expect(tk.totals[k], `totals.${k}`).toBeNull();
    expect(tk.masked).toEqual(expect.arrayContaining(['rows.*.closingValue', 'totals.closingValue']));
    expect(JSON.stringify(tk)).not.toContain(String(98 * 103_000));

    const kt = ok<any>(await call(keToan, 'GET', `/api/v1/inventory/stock-movement?${KY}`));
    expect(kt.rows.find((x: any) => x.sku === SKU)).toMatchObject({ closingQty: 98, closingValue: 98 * 103_000, inValue: 98 * 103_000 });
    expect(kt.totals.closingValue).toBe(98 * 103_000);
    expect(kt.masked).toEqual([]);

    // ACC83 gom theo chi nhánh
    const g = ok<any>(await call(thuKho, 'GET', `/api/v1/inventory/stock-summary?${KY}&groupBy=branch`));
    const gr = g.rows.find((x: any) => x.key === 'K13');
    expect(gr).toMatchObject({ closingQty: 98 });
    for (const k of VALUE_KEYS) expect(gr[k], k).toBeNull();
    for (const k of Object.keys(g.totals)) expect(g.totals[k], `totals.${k}`).toBeNull();
    expect(ok<any>(await call(keToan, 'GET', `/api/v1/inventory/stock-summary?${KY}&groupBy=branch`)).rows.find((x: any) => x.key === 'K13').closingValue).toBe(98 * 103_000);

    // ACC82 / KHO06 sổ chi tiết một mặt hàng
    const l = ok<any>(await call(thuKho, 'GET', `/api/v1/inventory/item-ledger?sku=${SKU}&${KY}`));
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0]).toMatchObject({ inQty: 98, balanceQty: 98, inValue: null, outValue: null, balanceValue: null });
    expect(l.opening).toEqual({ qty: 0, value: null });
    expect(l.closing).toEqual({ qty: 98, value: null });
    expect(ok<any>(await call(keToan, 'GET', `/api/v1/inventory/item-ledger?sku=${SKU}&${KY}`)).closing).toEqual({ qty: 98, value: 98 * 103_000 });

    // HT18 Sổ chứng từ tra theo mặt hàng: thấy phiếu và số lượng dòng kho, không có tổng tiền / thành tiền dòng
    const ht = ok<any>(await call(thuKho, 'GET', `/api/v1/business-documents?${KY}&item=${SKU}`));
    expect(ht.items.length).toBeGreaterThan(0);
    for (const d of ht.items) {
      expect(d.total, d.docRef).toBeNull();
      for (const ln of (d.meta?.lines ?? []) as any[]) expect(ln.amount ?? null, d.docRef).toBeNull();
    }
    const kho = ht.items.find((d: any) => d.docType === 'stock.receipt');
    expect(kho, JSON.stringify(ht.items.map((d: any) => d.docType))).toBeTruthy();
    expect((kho.meta.lines as any[]).find((x) => x.sku === SKU).qty).toBe(98);
    expect(JSON.stringify(ht.items)).not.toContain(String(98 * 103_000));
    const ct = ok<any>(await call(thuKho, 'GET', `/api/v1/business-documents/detail?docRef=${encodeURIComponent(kho.docRef)}`));
    expect(ct.document.total).toBeNull();
    expect(JSON.stringify(ct.document)).not.toContain(String(98 * 103_000));
    const jr = ok<any>(await call(thuKho, 'GET', `/api/v1/business-documents/journey?${KY}&item=${SKU}`));
    for (const d of jr.items) expect(d.total, d.docRef).toBeNull();

    const htKt = ok<any>(await call(keToan, 'GET', `/api/v1/business-documents?${KY}&item=${SKU}`));
    expect(htKt.items.find((d: any) => d.docType === 'stock.receipt').total).toBe(98 * 103_000);
  });

  it('L3-C02 quyền xem giá kho: khai ở tệp quyền; vị trí kế toán có, Thủ kho không có sẵn', async () => {
    const r = await call<{ data: { groups: { permissions: { key: string }[] }[] }[] }>(ctx, 'GET', '/api/v1/permissions');
    const p = r.body.data.flatMap((f) => f.groups.flatMap((g) => g.permissions)).find((x) => x.key === 'kho:stock-value-read');
    expect(p).toBeTruthy();
    // Vị trí giữ quyền nào khai ở vai trò nền (modules/phan-quyen/vai-tro-nen.json); staff chỉ có catalog:read.
    const nen = (JSON.parse(readFileSync(new URL('../../../modules/phan-quyen/vai-tro-nen.json', import.meta.url), 'utf8')) as { items: { code: string; permissions: string[] }[] }).items;
    const co = (code: string) => nen.find((i) => i.code === code)!.permissions.includes('kho:stock-value-read');
    expect(co(VI_TRI.keToanTongHop)).toBe(true);
    expect(co(VI_TRI.keToanTruong)).toBe(true);
    expect(co(VI_TRI.thuKho)).toBe(false);
  });
});
