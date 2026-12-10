// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: hai luồng HO / chi nhánh — màn chi nhánh, tận dụng chính sách chi nhánh khác (đóng góp)
/**
 * Chi nhánh CN02 xem hợp đồng HO áp cho mình: không thấy đăng ký / hạn mức của CN01; thấy chính sách CN01 đã khai (trừ hạn mức công nợ);
 * "Áp chung" thêm CN02 vào phạm vi chính sách đó; "Sao chép riêng" tạo bản của CN02. Hợp đồng chỉ áp CN01 không hiện với CN02.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-G12';
const cs = (code: string, kind: string, rule: Record<string, unknown>, branchCodes?: string[]) => call(t, 'POST', '/api/v1/purchase/policies', { code, kind, name: code, scope: { partnerCode: NCC, contractCode: 'HD-G12', ...(branchCodes ? { branchCodes } : {}) }, isActive: true, validFrom: '2026-01-01', rule });
type Cs = { id: string; code: string; kind: string; branches?: string[] };
type Row = { code: string; application: { creditLimit: number | null } | null; policies: { chung: Cs[]; cuaToi: Cs[]; khac: Cs[] } };
const xem = async (cn: string) => (await call(t, 'GET', `/api/v1/purchase/branch-contracts?branchCode=${cn}&asOf=2026-11-30`)).body.data as Row[];

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ12', kind: 'supplier' });
  await call(t, 'POST', '/api/v1/branches', { code: 'CN02', name: 'CN 02' });
  expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G12', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: ['CN01', 'CN02'] } })).status).toBe(200);
  expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G12-CN1', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: ['CN01'] } })).status).toBe(200);
  for (const r of [await cs('G12-CHUNG', 'trade_discount', { pct: 1 }), await cs('G12-CN1', 'trade_discount', { pct: 2 }, ['CN01']), await cs('G12-CN1-HM', 'credit_limit', { limit: 9_000_000, warnPct: 90 }, ['CN01'])]) expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
  expect((await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G12', branchCode: 'CN01', creditLimit: 5_000_000 })).status).toBeLessThan(300);
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('GĐ12 — hai luồng HO / chi nhánh', () => {
  it('CN02 chỉ thấy hợp đồng áp cho mình, không thấy đăng ký / hạn mức của CN01; thấy chính sách CN01 (trừ hạn mức công nợ)', async () => {
    const ds = await xem('CN02');
    expect(ds.map((r) => r.code)).toEqual(['HD-G12']);
    const r = ds[0]!;
    expect(r.application).toBeNull();
    expect(r.policies.chung.map((p) => p.code)).toEqual(['G12-CHUNG']);
    expect(r.policies.cuaToi).toHaveLength(0);
    expect(r.policies.khac.map((p) => p.code)).toEqual(['G12-CN1']);
    expect(JSON.stringify(ds)).not.toContain('5000000');
    const cn1 = (await xem('CN01')).find((x) => x.code === 'HD-G12')!;
    expect(cn1.application?.creditLimit).toBe(5_000_000);
  });

  it('áp chung: CN02 vào phạm vi chính sách CN01 (một bản); sao chép riêng: bản của CN02; hạn mức công nợ không dùng lại được', async () => {
    const khac = (await xem('CN02'))[0]!.policies.khac[0]!;
    expect((await call(t, 'POST', '/api/v1/purchase/policies/branch-share', { id: khac.id, branchCode: 'CN02', mode: 'join' })).status).toBeLessThan(300);
    const sau = (await xem('CN02'))[0]!.policies;
    expect(sau.cuaToi.map((p) => p.code)).toEqual(['G12-CN1']);
    expect(sau.khac).toHaveLength(0);
    const hm = (await call(t, 'GET', '/api/v1/purchase/policies')).body.data.find((p: { code: string }) => p.code === 'G12-CN1-HM');
    expect((await call(t, 'POST', '/api/v1/purchase/policies/branch-share', { id: hm.id, branchCode: 'CN02', mode: 'copy' })).status).toBe(400);
    expect((await cs('G12-CN1-B', 'trade_discount', { pct: 3 }, ['CN01'])).status).toBeLessThan(300);
    const b = (await xem('CN02'))[0]!.policies.khac.find((p) => p.code === 'G12-CN1-B')!;
    const cp = await call(t, 'POST', '/api/v1/purchase/policies/branch-share', { id: b.id, branchCode: 'CN02', mode: 'copy' });
    expect(cp.body.data).toMatchObject({ code: 'G12-CN1-B-CN02', mode: 'copy' });
    expect((await xem('CN02'))[0]!.policies.cuaToi.map((p) => p.code).sort()).toEqual(['G12-CN1', 'G12-CN1-B-CN02']);
  });
});
