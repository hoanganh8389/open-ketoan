// [2027-01-02 05:25 PM Johnny Chu - Chu Hoàng Anh] LOI-KHOA-HOC — F15 (vốn góp không phải nợ quá hạn), F38 (Sổ công nợ theo hạn hiện đủ ngày phải thanh toán)
/** Cửa hàng mẫu của khoá học: chủ góp vốn, bán chịu một đơn khách không khai hạn. CN01 và ACC39 phải nói cùng một hạn, cùng một số nợ quá hạn. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const voucher = async (docType: string, docDate: string, partnerCode: string, lines: Record<string, unknown>[], extra: Record<string, unknown> = {}) => {
  const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType, branchCode: 'CN01', docDate, description: 'Phép thử', partnerCode, lines, ...extra });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
};
const khoan = async (q: string) => (await call(ctx, 'GET', `/api/v1/debt-items?asOf=2026-11-10&${q}`)).body;

beforeAll(async () => {
  ctx = await setupTenant();
  await call(ctx, 'PUT', '/api/v1/partners/CHU', { name: 'Chủ cửa hàng', kind: 'other' });
  await call(ctx, 'PUT', '/api/v1/partners/KH-BINH', { name: 'Khách mẫu Bình', kind: 'customer' });
  await call(ctx, 'PUT', '/api/v1/partners/KH-HAN', { name: 'Khách có hạn', kind: 'customer', paymentTermDays: 60 });
  await voucher('receipt', '2026-10-01', 'CHU', [{ debitAccount: '1111', creditAccount: '41111', amount: 20_000_000 }]);
  await voucher('manual', '2026-10-05', 'KH-BINH', [{ debitAccount: '1311', creditAccount: '51111', amount: 6_000_000 }]);
  await voucher('manual', '2026-10-05', 'KH-HAN', [{ debitAccount: '1311', creditAccount: '51111', amount: 1_000_000 }]);
});
afterAll(async () => { await ctx.app.close(); });

describe('CN01 — quá hạn chỉ tính công nợ', () => {
  it('xem cả hai bên: vốn chủ góp không cộng vào quá hạn, không có ngày quá hạn', async () => {
    const r = await khoan('status=open');
    expect(r.meta).toMatchObject({ debitRemaining: 7_000_000, creditRemaining: 20_000_000, overdue: 6_000_000 });
    expect(r.data.find((x: { accountCode: string }) => x.accountCode === '41111')).toMatchObject({ remaining: 20_000_000, overdueDays: 0 });
    expect(r.data.find((x: { partnerCode: string }) => x.partnerCode === 'KH-BINH')).toMatchObject({ overdueDays: 36 });
  });
});

describe('ACC39 — ngày phải thanh toán', () => {
  it('khách không khai hạn: ngày phải thanh toán = ngày chứng từ, khớp hạn ở CN01', async () => {
    const so = (await call(ctx, 'GET', '/api/v1/reports/debt-by-term?from=2026-10-01&to=2026-10-31&account=131')).body.data.rows
      .filter((x: { kind: string }) => x.kind === 'doc');
    const cn01 = (await khoan('status=all&account=131')).data;
    expect(so).toHaveLength(2);
    for (const d of so) expect([d.partnerCode, d.dueDate]).toEqual([d.partnerCode, cn01.find((x: { docNo: string }) => x.docNo === d.docNo).dueDate]);
    expect(so.find((x: { partnerCode: string }) => x.partnerCode === 'KH-BINH')).toMatchObject({ termDays: 0, dueDate: '2026-10-05' });
  });
});
