// [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c test W3-1, W3-2 (D048-9 = c; 17 §3, §6)
/**
 * PHASE-048 W3c — phiếu chuyển kho một đầu mà chi nhánh bên kia chưa có trong danh mục (D048-9 = phương án c):
 *   W3-1  lượng vào sổ kho; phiếu giá vốn tháng KHÔNG định khoản dòng đó, trả unresolvedTransfers; khoá kỳ bị chặn
 *         (TRANSFER_COUNTER_UNRESOLVED, L3 error) và việc cuối kỳ có "chuyen-chua-xac-dinh".
 *   W3-2  khai mã tham chiếu ngoài cho chi nhánh bên kia rồi tính lại → dòng được định khoản theo đơn vị hạch toán của chi nhánh đó,
 *         khoá kỳ qua.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { periodCloseGaps } from '@ketoan/kernel/modules/periods/period.diagnostics';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'KHO-MB', name: 'Kho miền Bắc', accountingUnitCode: 'DV-MB' })).status).toBe(201);
  const p = await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'w3:NM-1', branchCode: 'CN01', docNo: 'NM-1', docDate: '2026-10-02', partner: { code: 'NCC01' },
    lines: [{ lineKey: '1', sku: 'SUA01', qty: 10, amountBeforeTax: 700000, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 700000, tax: 0, total: 700000 },
  });
  expect(p.body.data?.status, JSON.stringify(p.body)).toBe('posted');
  // Phiếu xuất một đầu sang chi nhánh mà nguồn ghi mã "POS-LA" — chưa có trong danh mục.
  const o = await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'transfer', leg: 'out', docKey: 'w3:BNB-1', branchCode: 'CN01', toBranchCode: 'POS-LA', docNo: 'BNB-1', docDate: '2026-10-08',
    lines: [{ lineKey: 'l1', sku: 'SUA01', qty: 2, amount: 0 }], totals: { total: 0 },
  });
  expect(o.body.data?.status, JSON.stringify(o.body)).toBe('posted');
});
afterAll(async () => {
  await ctx.app.close();
});

const costing = async () => {
  const r = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as { branches: { branchCode: string; status: string; total: number }[]; unresolvedTransfers: { branchCode: string; kind: string; otherCode: string | null; sku: string; qty: number }[] };
};
const lock = () => call(ctx, 'POST', '/api/v1/periods/locks', { year: 2026, month: 10, branchCode: 'CN01' });

describe('PHASE-048 W3c — phiếu chuyển một đầu chưa xác định chi nhánh bên kia (D048-9 = c)', () => {
  it('W3-1: lượng vào kho, giá vốn tháng không định khoản dòng đó, khoá kỳ bị chặn', async () => {
    const mv = await db.selectFrom('inventory_movements').select(['kind', 'qty', 'counter_branch_id'])
      .where('tenant_id', '=', tenantId).where('kind', '=', 'transfer_out').execute();
    expect(mv.map((m) => ({ kind: m.kind, qty: Number(m.qty), counter: m.counter_branch_id }))).toEqual([{ kind: 'transfer_out', qty: -2, counter: null }]);

    const r = await costing();
    expect(r.unresolvedTransfers).toEqual([expect.objectContaining({ branchCode: 'CN01', kind: 'transfer_out', otherCode: 'POS-LA', sku: 'SUA01', qty: -2 })]);
    expect(r.branches.find((b) => b.branchCode === 'CN01')?.total ?? 0).toBe(0);

    const gaps = await periodCloseGaps(db, { tenantId }, '2026-10-01');
    expect(gaps).toContain('CN01:2026-10:chuyen-chua-xac-dinh');

    const l = await lock();
    expect(l.status, JSON.stringify(l.body)).toBe(409);
    expect(JSON.stringify(l.body)).toContain('TRANSFER_COUNTER_UNRESOLVED');
    expect(JSON.stringify(l.body)).toContain('POS-LA');
  });

  it('W3-2: khai mã tham chiếu ngoài cho chi nhánh bên kia rồi tính lại → định khoản theo đơn vị hạch toán bên kia, khoá kỳ qua', async () => {
    const u = await call(ctx, 'PATCH', '/api/v1/branches/KHO-MB', { externalRef: 'POS-LA' });
    expect(u.status, JSON.stringify(u.body)).toBe(200);

    const r = await costing();
    expect(r.unresolvedTransfers).toEqual([]);
    // 2 hộp × 70.000 (đơn giá bình quân tháng 10) vào phiếu giá vốn tháng của CN01.
    expect(r.branches.find((b) => b.branchCode === 'CN01')).toMatchObject({ status: 'posted', total: 140000 });
    // Khác đơn vị hạch toán (KHO-MB thuộc DV-MB): đối tượng là chi nhánh bên kia, không qua hàng đang chuyển cùng đơn vị.
    const lines = await db.selectFrom('ledger_lines as l').innerJoin('ledger_entries as e', 'e.id', 'l.entry_id')
      .innerJoin('accounting_events as a', 'a.id', 'e.event_id').leftJoin('partners as p', 'p.id', 'l.partner_id')
      .select(['l.account_code', 'l.debit', 'p.code as partner'])
      .where('a.tenant_id', '=', tenantId).where('e.doc_type', '=', 'cogs')
      .where('e.status', '=', 'posted').where('e.is_reversal', '=', false).where('l.debit', '>', 0 as never).execute();
    expect(lines.map((x) => ({ debit: Number(x.debit), partner: x.partner }))).toContainEqual({ debit: 140000, partner: 'CN-KHO-MB' });

    expect(await periodCloseGaps(db, { tenantId }, '2026-10-01')).not.toContain('CN01:2026-10:chuyen-chua-xac-dinh');
    const l = await lock();
    expect(JSON.stringify(l.body)).not.toContain('TRANSFER_COUNTER_UNRESOLVED');
    expect(l.status, JSON.stringify(l.body)).toBe(200);
  });
});
