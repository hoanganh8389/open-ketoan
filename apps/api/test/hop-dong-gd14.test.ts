// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.3: thừa hưởng theo cây đơn vị (đóng góp)
/**
 * Hợp đồng ghi phạm vi đơn vị cấp trên CHA14 → đơn vị con CON14 thuộc phạm vi; CHA14 đăng ký đã duyệt → CON14 thừa hưởng
 * (hạn mức, thời hạn thanh toán); chính sách khai cho CHA14 hiện ở nhóm "cấp trên" của CON14. Đơn vị ngoài nhánh không thấy hợp đồng.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { db } from '../src/db/client.js';
import { ownerOf, scopeMatch, type BranchTree } from '../src/phan-he/mua-hang/cay-don-vi.js';

let t: TestCtx;
const NCC = 'NCC-G14';
type Row = { code: string; scopeVia: { code: string } | null; application: unknown; inherited: { branchCode: string; creditLimit: number | null; status: string } | null; policies: { capTren: { code: string }[]; cuaToi: { code: string }[] } };
const xem = async (cn: string) => (await call(t, 'GET', `/api/v1/purchase/branch-contracts?branchCode=${cn}&asOf=2026-11-30`)).body.data as Row[];

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ14', kind: 'supplier' });
  for (const [code, cha] of [['CHA14', null], ['CON14', 'CHA14'], ['NGOAI14', null]] as const) {
    const r = await call(t, 'POST', '/api/v1/branches', { code, name: code });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
    if (cha) {
      const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
      const p = await db.selectFrom('branches').select('id').where('tenant_id', '=', tid).where('code', '=', cha).executeTakeFirstOrThrow();
      await db.updateTable('branches').set({ unit_parent_id: p.id } as never).where('tenant_id', '=', tid).where('code', '=', code).execute();
    }
  }
  expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G14', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: ['CHA14'] } })).status).toBe(200);
  expect((await call(t, 'POST', '/api/v1/purchase/policies', { code: 'G14-CHA', kind: 'trade_discount', name: 'CK CHA14', scope: { partnerCode: NCC, contractCode: 'HD-G14', branchCodes: ['CHA14'] }, isActive: true, validFrom: '2026-01-01', rule: { pct: 2 } })).status).toBeLessThan(300);
  const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G14', branchCode: 'CHA14', creditLimit: 7_000_000, paymentTermDays: 20 });
  expect(dk.status, JSON.stringify(dk.body).slice(0, 200)).toBeLessThan(300);
  const id = (dk.body.data as { id: string }).id;
  expect((await call(t, 'POST', `/api/v1/purchase/contract-applications/${id}/submit`, {})).status).toBeLessThan(300);
  const ap = await call(t, 'POST', `/api/v1/purchase/contract-applications/${id}/approve`, {});
  expect(ap.status, JSON.stringify(ap.body).slice(0, 200)).toBeLessThan(300);
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('GĐ14 — thừa hưởng theo cây đơn vị', () => {
  it('cây: phạm vi theo cấp trên, đăng ký của chính mình trước, không có thì cấp trên gần nhất', () => {
    const cha: Record<string, string> = { B: 'A', C: 'B' };
    const tree: BranchTree = { up: (c) => { const o = [c]; let x = cha[c]; while (x) { o.push(x); x = cha[x]; } return o; }, down: (c) => [c], name: (c) => c };
    expect(scopeMatch(tree, [], 'C')).toBe('');
    expect(scopeMatch(tree, ['A'], 'C')).toBe('A');
    expect(scopeMatch(tree, ['X'], 'C')).toBeNull();
    const apps = [{ branch_code: 'A', id: 1 }, { branch_code: 'B', id: 2 }];
    expect(ownerOf(tree, apps, 'C')).toMatchObject({ owner: 'B', inherited: true });
    expect(ownerOf(tree, apps, 'A')).toMatchObject({ owner: 'A', inherited: false });
    expect(ownerOf(tree, [], 'C')).toBeNull();
  });

  it('đơn vị con thấy hợp đồng ghi cấp trên, thừa hưởng đăng ký đã duyệt và chính sách cấp trên', async () => {
    const r = (await xem('CON14')).find((x) => x.code === 'HD-G14');
    expect(r).toBeTruthy();
    expect(r!.scopeVia?.code).toBe('CHA14');
    expect(r!.application).toBeNull();
    expect(r!.inherited).toMatchObject({ branchCode: 'CHA14', creditLimit: 7_000_000, status: 'approved' });
    expect(r!.policies.capTren.map((p) => p.code)).toEqual(['G14-CHA']);
    expect(r!.policies.cuaToi).toHaveLength(0);
    const goc = (await xem('CHA14')).find((x) => x.code === 'HD-G14')!;
    expect(goc.scopeVia).toBeNull();
    expect(goc.inherited).toBeNull();
    expect(goc.policies.cuaToi.map((p) => p.code)).toEqual(['G14-CHA']);
  });

  it('đơn vị ngoài nhánh không thấy hợp đồng', async () => {
    expect((await xem('NGOAI14')).map((x) => x.code)).not.toContain('HD-G14');
  });
});
