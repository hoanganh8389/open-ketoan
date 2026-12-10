// [2026-12-10 kiennt] NT-MH-057 — giá / chính sách thuộc hợp đồng theo đơn vị: Chủ đơn vị khai / xem mọi đơn vị; người dùng khác chỉ khai cho
//   chi nhánh đang làm việc, chỉ xem Công ty + chi nhánh đó + cấp trên (đóng góp)
/**
 * Cây: CHA57 → CON57; KHAC57 ngoài nhánh. Hợp đồng HD57 có giá + chính sách của Công ty, CHA57, CON57, KHAC57.
 * Kế toán trưởng làm việc ở CON57: xem Công ty / CHA57 / CON57, không thấy KHAC57; chỉ khai được cho CON57; Chủ đơn vị khai mọi đơn vị.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, nguoiDuyet, setupTenant, type TestCtx } from './helpers.js';
import { db } from '../src/db/client.js';

let chu: TestCtx;
let kt: TestCtx;
const NCC = 'NCC57';
const HD = 'HD57';
const O_CON = { 'x-chi-nhanh': 'CON57' };
type Gia = { id: string; branchCode: string; contractCode: string; price: number };
type Cs = { id: string; code: string; scope: { branchCodes?: string[] } };

const giaCua = async (ctx: TestCtx, h: Record<string, string> = {}) =>
  ((await call(ctx, 'GET', `/api/v1/purchase/supplier-products?partnerCode=${NCC}`, undefined, h)).body.data.rows as Gia[]).filter((r) => r.contractCode === HD);
const csCua = async (ctx: TestCtx, h: Record<string, string> = {}) =>
  ((await call(ctx, 'GET', '/api/v1/purchase/policies', undefined, h)).body.data as Cs[]).filter((p) => p.code.startsWith('CS57'));
const dong = (branchCode: string, price: number) => ({ partnerCode: NCC, sku: 'P57', unit: 'Hộp', price, contractCode: HD, branchCode });
const cs = (code: string, branchCodes: string[]) => ({ code, kind: 'trade_discount', name: code, scope: { partnerCode: NCC, contractCode: HD, ...(branchCodes.length ? { branchCodes } : {}) }, isActive: true, validFrom: '2026-01-01', rule: { pct: 1 } });

beforeAll(async () => {
  chu = await setupTenant();
  await call(chu, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC 57', kind: 'supplier' });
  expect((await call(chu, 'PUT', '/api/v1/catalog/products/P57?new=1', { name: 'Hàng 57', unit: 'Hộp', taxInCode: 'V08' })).status).toBe(200);
  const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', chu.tenantCode).executeTakeFirstOrThrow()).id);
  for (const [code, cha] of [['CHA57', null], ['CON57', 'CHA57'], ['KHAC57', null]] as const) {
    expect((await call(chu, 'POST', '/api/v1/branches', { code, name: code })).status).toBeLessThan(300);
    if (cha) {
      const p = await db.selectFrom('branches').select('id').where('tenant_id', '=', tid).where('code', '=', cha).executeTakeFirstOrThrow();
      await db.updateTable('branches').set({ unit_parent_id: p.id } as never).where('tenant_id', '=', tid).where('code', '=', code).execute();
    }
  }
  expect((await call(chu, 'PUT', '/api/v1/purchase/contracts', { code: HD, isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: ['CHA57', 'KHAC57'] } })).status).toBe(200);
  const g = await call(chu, 'POST', '/api/v1/purchase/supplier-products', { rows: [dong('', 100), dong('CHA57', 99), dong('CON57', 98), dong('KHAC57', 97)] });
  expect(g.status, JSON.stringify(g.body).slice(0, 300)).toBe(200);
  for (const [code, dv] of [['CS57-CTY', []], ['CS57-CHA', ['CHA57']], ['CS57-KHAC', ['KHAC57']]] as const) {
    const r = await call(chu, 'POST', '/api/v1/purchase/policies', cs(code, [...dv]));
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
  }
  kt = await nguoiDuyet(chu, 'chief_accountant');
}, 120_000);
afterAll(async () => { await chu.app.close(); });

describe('NT-MH-057 — phạm vi xem / khai giá thuộc hợp đồng', () => {
  it('pham-vi-gia: Chủ đơn vị không giới hạn; kế toán ở CON57 xem CON57 + cấp trên, khai CON57', async () => {
    expect((await call(chu, 'GET', '/api/v1/purchase/pham-vi-gia', undefined, O_CON)).body.data).toMatchObject({ chu: true });
    const pv = (await call(kt, 'GET', '/api/v1/purchase/pham-vi-gia', undefined, O_CON)).body.data as { chu: boolean; dangLam: string; xem: string[]; khai: string[] };
    expect(pv).toMatchObject({ chu: false, dangLam: 'CON57' });
    expect(pv.xem.sort()).toEqual(['CHA57', 'CON57']);
    expect(pv.khai).toEqual(['CON57']);
    const khong = (await call(kt, 'GET', '/api/v1/purchase/pham-vi-gia')).body.data as { khai: string[]; xem: string[] };
    expect(khong).toMatchObject({ khai: [], xem: [] });
  });

  it('đọc: kế toán ở CON57 không nhận giá / chính sách của KHAC57; Chủ đơn vị nhận đủ', async () => {
    expect((await giaCua(chu)).map((r) => r.branchCode).sort()).toEqual(['', 'CHA57', 'CON57', 'KHAC57']);
    expect((await giaCua(kt, O_CON)).map((r) => r.branchCode).sort()).toEqual(['', 'CHA57', 'CON57']);
    expect((await giaCua(kt)).map((r) => r.branchCode)).toEqual(['']);
    expect((await csCua(kt, O_CON)).map((p) => p.code).sort()).toEqual(['CS57-CHA', 'CS57-CTY']);
    const ct = (await call(kt, 'GET', `/api/v1/purchase/contracts/detail?code=${HD}`, undefined, O_CON)).body.data as { prices: Gia[]; policies: Cs[] };
    expect(ct.prices.map((r) => r.branchCode).sort()).toEqual(['', 'CHA57', 'CON57']);
    expect(ct.policies.map((p) => p.code).sort()).toEqual(['CS57-CHA', 'CS57-CTY']);
    expect((await csCua(chu)).map((p) => p.code).sort()).toEqual(['CS57-CHA', 'CS57-CTY', 'CS57-KHAC']);
  });

  it('ghi giá: kế toán chỉ khai cho CON57; giá Công ty / chi nhánh khác → 403, không ghi', async () => {
    expect((await call(kt, 'POST', '/api/v1/purchase/supplier-products', { rows: [dong('CON57', 90)] }, O_CON)).status).toBe(200);
    for (const bc of ['', 'CHA57', 'KHAC57']) {
      const r = await call(kt, 'POST', '/api/v1/purchase/supplier-products', { rows: [dong(bc, 1)] }, O_CON);
      expect(r.status, `${bc}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(403);
    }
    // Không chọn chi nhánh làm việc: không khai được cả CON57
    expect((await call(kt, 'POST', '/api/v1/purchase/supplier-products', { rows: [dong('CON57', 2)] })).status).toBe(403);
    // Sửa dòng Công ty theo id thành dòng CON57: dòng cũ là của Công ty → 403
    const cty = (await giaCua(chu)).find((r) => r.branchCode === '')!;
    expect((await call(kt, 'POST', '/api/v1/purchase/supplier-products', { rows: [{ ...dong('CON57', 3), id: cty.id }] }, O_CON)).status).toBe(403);
    expect((await call(kt, 'DELETE', `/api/v1/purchase/supplier-products/${cty.id}`, undefined, O_CON)).status).toBe(403);
    expect((await call(kt, 'POST', '/api/v1/purchase/contracts/adopt-prices', { code: HD }, O_CON)).status).toBe(403);
    const sau = await giaCua(chu);
    expect(sau.map((r) => [r.branchCode, Number(r.price)]).sort()).toEqual([['', 100], ['CHA57', 99], ['CON57', 90], ['KHAC57', 97]]);
  });

  it('ghi chính sách: kế toán chỉ khai cho CON57; Công ty / chi nhánh khác → 403; Chủ đơn vị khai mọi đơn vị', async () => {
    expect((await call(kt, 'POST', '/api/v1/purchase/policies', cs('CS57-CON', ['CON57']), O_CON)).status).toBeLessThan(300);
    expect((await call(kt, 'POST', '/api/v1/purchase/policies', cs('CS57-X1', []), O_CON)).status).toBe(403);
    expect((await call(kt, 'POST', '/api/v1/purchase/policies', cs('CS57-X2', ['CON57', 'KHAC57']), O_CON)).status).toBe(403);
    const ds = await csCua(chu);
    const khac = ds.find((p) => p.code === 'CS57-KHAC')!;
    const cha = ds.find((p) => p.code === 'CS57-CHA')!;
    expect((await call(kt, 'PUT', `/api/v1/purchase/policies/${khac.id}`, cs('CS57-KHAC', ['CON57']), O_CON)).status).toBe(403);
    expect((await call(kt, 'DELETE', `/api/v1/purchase/policies/${cha.id}`, undefined, O_CON)).status).toBe(403);
    expect((await call(kt, 'POST', '/api/v1/purchase/policies/branch-share', { id: cha.id, branchCode: 'CON57', mode: 'join' }, O_CON)).status).toBe(403);
    expect((await call(kt, 'POST', '/api/v1/purchase/policies/branch-share', { id: cha.id, branchCode: 'CON57', mode: 'copy' }, O_CON)).status).toBeLessThan(300);
    expect((await csCua(chu)).map((p) => p.code)).toEqual(expect.arrayContaining(['CS57-CHA', 'CS57-KHAC', 'CS57-CON']));
    expect((await call(chu, 'POST', '/api/v1/purchase/policies', cs('CS57-CTY2', []))).status).toBeLessThan(300);
    expect((await call(chu, 'POST', '/api/v1/purchase/supplier-products', { rows: [dong('KHAC57', 96)] })).status).toBe(200);
  });
});
