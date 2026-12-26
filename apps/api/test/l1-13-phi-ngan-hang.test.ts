// [2026-12-25 10:55 AM Johnny Chu - Chu Hoàng Anh] L1-13 — luật định khoản phí ngân hàng trên phiếu chuyển tiền (gỡ lỗ (b) của BL-18 / UAT43), qua máy chủ thật
/**
 * Hợp đồng lõi 0.9.14: `cash_transfer.fee` = phí ngân hàng giữ lại khi tiền về; `totals.total` là số tiền về, nơi chuyển mất `total + fee`.
 * Luật của app: phí vào tài khoản của khoá `bank_fee` (gợi ý 64275 "Phí ngân hàng, phí chuyển tiền"), không ghi số tài khoản trong mã.
 * Dữ liệu giả. HO và S1 cùng nhóm giá vốn (cùng đơn vị hạch toán ⇒ qua tiền đang chuyển); KX ở nhóm khác (công nợ nội bộ).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type R = { status: number; body: any };
let ctx: TestCtx; let id = ''; let acc: Record<string, string> = {};
const posted = (r: R) => { expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted'); return r.body.data; };
const ct = (key: string, from: string, to: string, total: number, over: Record<string, unknown> = {}) => call(ctx, 'POST', '/api/v1/documents', {
  docType: 'cash_transfer', docKey: key, docNo: key, branchCode: from, toBranchCode: to, docDate: '2027-01-06',
  fromMethodCode: 'CHO-VE', toBankCode: 'NH-PHI', status: 'received', totals: { total }, ...over,
});
/** Nợ − Có của tài khoản (theo tiền tố) trên các bút toán của một phiếu; `branch` lọc thêm. */
async function so(docKey: string, account: string, branch?: string) {
  return Number((await sql<{ v: string }>`
    SELECT COALESCE(sum(l.debit - l.credit), 0)::text AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
     WHERE e.tenant_id = ${id}::bigint AND e.doc_no = ${docKey} AND l.account_code LIKE ${account + '%'} ${branch ? sql`AND b.code = ${branch}` : sql``}`.execute(db)).rows[0]!.v);
}

beforeAll(async () => {
  ctx = await setupTenant();
  id = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const [code, group] of [['HO', 'DV-A'], ['S1', 'DV-A'], ['KX', 'DV-B']]) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}`, accountingUnitCode: group });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  acc = Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${id}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));
  expect((await call(ctx, 'PUT', '/api/v1/posting/payment-methods/CHO-VE', { name: 'Tiền đang chuyển', accountCode: acc.cash_in_transit })).status).toBeLessThan(300);
  const nh = await call(ctx, 'PUT', '/api/v1/bank-accounts/NH-PHI', { bankName: 'Ngân hàng thử', accountNo: '0001', accountCode: '11210001' });
  expect(nh.status, JSON.stringify(nh.body)).toBeLessThan(300);
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('L1-13 — phí ngân hàng trên phiếu chuyển tiền', () => {
  it('L1-13 phiếu không có phí: như cũ, chỉ tiền về đổi chỗ', async () => {
    posted(await ct('PHI-0', 'HO', 'HO', 995_000));
    expect(await so('PHI-0', '112')).toBe(995_000);
    expect(await so('PHI-0', acc.cash_in_transit!)).toBe(-995_000);
    expect(await so('PHI-0', '6')).toBe(0);
  });

  it('L1-13 chưa đặt tài khoản phí ngân hàng ⇒ không ghi bút toán đoán, câu lỗi nêu tài khoản còn thiếu', async () => {
    await sql`DELETE FROM posting_defaults WHERE tenant_id = ${id}::bigint AND key = 'bank_fee'`.execute(db);
    const r = await ct('PHI-THIEU', 'HO', 'HO', 995_000, { fee: 5_000 });
    expect(r.body.data?.status, JSON.stringify(r.body)).not.toBe('posted');
    expect(JSON.stringify(r.body)).toContain('phí ngân hàng');
    expect(await so('PHI-THIEU', '1')).toBe(0);
  });

  it('L1-13 cùng nơi: 995.000 về ngân hàng, phí 5.000 vào chi phí, tiền đang chuyển giảm đủ 1.000.000', async () => {
    const d = await call(ctx, 'PUT', '/api/v1/posting/defaults', { bank_fee: '64275' });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300);
    posted(await ct('PHI-1', 'HO', 'HO', 995_000, { fee: 5_000 }));
    expect(await so('PHI-1', '112')).toBe(995_000);
    expect(await so('PHI-1', '64275')).toBe(5_000);
    expect(await so('PHI-1', acc.cash_in_transit!)).toBe(-1_000_000);
  });

  it('L1-13 khác nơi cùng đơn vị: nơi chuyển mất 1.000.000; nơi nhận 995.000 về ngân hàng và 5.000 phí; tiền đang chuyển về 0', async () => {
    posted(await ct('PHI-2', 'S1', 'HO', 995_000, { fromMethodCode: 'TM', fee: 5_000 }));
    expect(await so('PHI-2', '111', 'S1')).toBe(-1_000_000);
    expect(await so('PHI-2', '112', 'HO')).toBe(995_000);
    expect(await so('PHI-2', '64275', 'HO')).toBe(5_000);
    expect(await so('PHI-2', acc.cash_in_transit!)).toBe(0);
  });

  it('L1-13 khác đơn vị: công nợ nội bộ hai bên bằng nhau (1.000.000), phí ở nơi nhận', async () => {
    posted(await ct('PHI-3', 'KX', 'HO', 995_000, { fromMethodCode: 'TM', fee: 5_000 }));
    expect(await so('PHI-3', '111', 'KX')).toBe(-1_000_000);
    expect(await so('PHI-3', acc.internal_receivable!, 'KX')).toBe(1_000_000);
    expect(await so('PHI-3', acc.internal_payable!, 'HO')).toBe(-1_000_000);
    expect(await so('PHI-3', '64275', 'HO')).toBe(5_000);
    expect(await so('PHI-3', '112', 'HO')).toBe(995_000);
  });

  it('L1-13 phí bằng 0 hoặc âm ⇒ cửa nạp từ chối, không ghi gì', async () => {
    for (const [k, fee] of [['PHI-AM', -5_000], ['PHI-0D', 0]] as const) {
      const r = await ct(k, 'HO', 'HO', 995_000, { fee });
      expect(r.status, JSON.stringify(r.body)).toBe(400);
      expect(await so(k, '1')).toBe(0);
    }
  });
});
