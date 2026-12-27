// [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-18 — sao kê, ghép và bỏ ghép bill QR với dòng báo có trừ phí: ca UAT43, UAT44, UAT45 qua máy chủ thật (đóng góp)
/**
 * BL-18 (FR43–FR45 · M08), mở rộng S048-23 (modules/doi-soat-qr). Dữ liệu giả.
 * HO và CN là hai đơn vị công nợ; S1, S2 thuộc CN. Tiền QR vào tài khoản công ty (chế độ `mapping` từ 01/12/2026, S048-21): bill của S1 làm
 * HO nợ cửa hàng (336 HO ↔ 136 S1) và treo ở tiền đang chuyển của HO, chờ dòng báo có trên sao kê.
 *   POST /api/v1/m/doi-soat-qr/sao-ke        nhập dòng sao kê (cặp tài khoản + mã giao dịch đã có thì từ chối)
 *   GET  /api/v1/m/doi-soat-qr/sao-ke        dòng sao kê, trạng thái chờ / đã ghép
 *   POST /api/v1/m/doi-soat-qr/lan           ghép bill với một dòng báo có: tổng bill = báo có + phí
 *   POST /api/v1/m/doi-soat-qr/lan/:id/bo    bỏ ghép: phải có lý do, giữ dấu vết, kỳ khoá thì không bỏ được
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx; let id = ''; let acc: Record<string, string> = {}; let bank = '';
type R = { status: number; body: any };
const M = '/api/v1/m/doi-soat-qr';
const ok = <T>(r: R) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return r.body.data as T; };
const posted = (r: R) => { expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted'); return r; };
const doc = (body: Record<string, unknown>) => call(ctx, 'POST', '/api/v1/documents', body);
const KH = { code: 'KH-B18', name: 'Khách thử' };
/** Phiếu bán thu QR (không lập hoá đơn, một dòng 0%): tiền vào tài khoản công ty. */
const ban = (key: string, day: string, amount: number, over: Record<string, unknown> = {}) => doc(saleDoc({
  docKey: key, docNo: key, docDate: day, branchCode: 'S1', invoice: undefined, partner: KH,
  lines: [{ lineKey: 'l1', sku: 'B18', name: 'Hàng thử', unit: 'Cái', qty: 1, amountBeforeTax: amount, taxCode: 'R00', taxAmount: 0 }],
  payments: [{ methodCode: 'QR', amount }], totals: { beforeTax: amount, tax: 0, total: amount }, ...over,
}));
/** Nợ − Có theo nhóm tài khoản; `branch` / `partner` lọc thêm. */
async function so(account: string, f: { branch?: string; partner?: string } = {}) {
  return Number((await sql<{ v: string }>`
    SELECT COALESCE(sum(l.debit - l.credit), 0)::text AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
      JOIN branches b ON b.id = l.branch_id LEFT JOIN partners p ON p.id = l.partner_id
     WHERE e.tenant_id = ${id}::bigint AND l.account_code LIKE ${account + '%'}
       ${f.branch ? sql`AND b.code = ${f.branch}` : sql``} ${f.partner ? sql`AND p.code = ${f.partner}` : sql``}`.execute(db)).rows[0]!.v);
}
const doanhThu = () => so('511');
/** HO còn phải trả cửa hàng S1 (dương). */
const hoNoS1 = async () => -(await so(acc.internal_payable!, { branch: 'HO', partner: 'CN-S1' }));
const choGhep = async (branchCode = 'HO') => ok<{ items: { docKey: string; amount: number }[] }>(await call(ctx, 'GET', `${M}/bill?branchCode=${branchCode}`)).items;
type Dong = { id: string; bankCode: string; txnRef: string; amount: number; status: string; batchId: string | null };
const saoKe = async () => ok<{ items: Dong[] }>(await call(ctx, 'GET', `${M}/sao-ke`)).items;
const dong = (txnRef: string, amount: number, bookedOn = '2027-01-06') => ({ bankCode: bank, txnRef, bookedOn, direction: 'in', amount, description: `Bao co ${txnRef}` });

beforeAll(async () => {
  ctx = await setupTenant();
  await runModuleMigrations('doi-soat-qr', path.join(fileURLToPath(new URL('../../../modules/doi-soat-qr/', import.meta.url)), 'migrations'), { reads: ['bizcity_read.money_in_transit', 'bizcity_read.branches'] });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-18', trx as never); });
  await ctx.app.close();
  ctx = { ...ctx, app: await buildApp() };
  id = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  acc = Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${id}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));
  for (const code of ['HO', 'CN', 'S1', 'S2']) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` })).status).toBe(201);
  const ids = new Map((await db.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', id as never).execute()).map((r) => [r.code, String(r.id)]));
  for (const [b, u] of [['HO', 'HO'], ['CN', 'CN'], ['S1', 'CN'], ['S2', 'CN']] as const)
    await sql`SELECT bizcity_put_link_version(${id}::bigint, 'internal_unit', ${ids.get(b)}::bigint, ${ids.get(u)}::bigint, '2026-01-01'::date)`.execute(db);
  await sql`INSERT INTO partners (tenant_id, code, name, kind) VALUES (${id}::bigint, 'CN-HO', 'CN-HO', 'internal') ON CONFLICT DO NOTHING`.execute(db);
  expect((await call(ctx, 'PUT', '/api/v1/posting/payment-methods/QR', { name: 'QR công ty', accountCode: acc.internal_receivable, partnerCode: 'CN-HO' })).status).toBeLessThan(300);
  expect((await call(ctx, 'POST', '/api/v1/posting/policy/publish', { effectiveFrom: '2026-12-01', note: 'Kiểm thử BL-18' })).status).toBe(201);
  expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.ke_toan.internal_unit_boundary', { value: 'mapping', validFrom: '2026-12-01', reason: 'Kiểm thử BL-18' })).status).toBe(200);
  // Hình thức đại diện tiền đang chuyển (để lần tiền về có fromMethodCode) và tài khoản ngân hàng của HO.
  expect((await call(ctx, 'PUT', '/api/v1/posting/payment-methods/CHO-VE', { name: 'Tiền đang chuyển', accountCode: acc.cash_in_transit })).status).toBeLessThan(300);
  bank = (await sql<{ code: string }>`SELECT code FROM bank_accounts WHERE tenant_id = ${id}::bigint ORDER BY code LIMIT 1`.execute(db)).rows[0]?.code ?? '';
  if (!bank) { ok(await call(ctx, 'PUT', '/api/v1/bank-accounts/NH-B18', { bankName: 'Ngân hàng thử', accountNo: '0001', accountCode: '11210001' })); bank = 'NH-B18'; }
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-18 — sao kê, ghép và bỏ ghép bill QR', () => {
  let lan = '';
  let line = '';

  it('UAT43 600.000 + 400.000 ghép 995.000 + phí 5.000; doanh thu giữ nguyên', async () => {
    posted(await ban('B18-1', '2027-01-05', 600_000));
    posted(await ban('B18-2', '2027-01-05', 400_000));
    expect((await choGhep()).map((b) => [b.docKey, b.amount])).toEqual([['B18-1', 600_000], ['B18-2', 400_000]]);
    // Nhập sao kê: cặp tài khoản + mã giao dịch đã có thì từ chối, tổng không đổi
    expect(ok<{ inserted: number }>(await call(ctx, 'POST', `${M}/sao-ke`, { lines: [dong('FT-B18-1', 995_000)] })).inserted).toBe(1);
    const lai = ok<{ inserted: number; rejected: { txnRef: string }[] }>(await call(ctx, 'POST', `${M}/sao-ke`, { lines: [dong('FT-B18-1', 995_000)] }));
    expect(lai.inserted).toBe(0);
    expect(lai.rejected.map((x) => x.txnRef)).toEqual(['FT-B18-1']);
    const ds = await saoKe();
    expect(ds.map((d) => [d.txnRef, d.amount, d.status])).toEqual([['FT-B18-1', 995_000, 'cho']]);
    line = ds[0]!.id;

    const dt = await doanhThu();
    const nh = await so('112');
    // Tổng bill phải bằng báo có cộng phí
    const lech = await call(ctx, 'POST', `${M}/lan`, { branchCode: 'HO', statementLineId: line, fee: 0, docKeys: ['B18-1', 'B18-2'] });
    expect(lech.status, JSON.stringify(lech.body)).toBe(400);
    const d = ok<{ id: string; total: number; fee: number; received: number; billCount: number }>(await call(ctx, 'POST', `${M}/lan`, { branchCode: 'HO', statementLineId: line, fee: 5_000, docKeys: ['B18-1', 'B18-2'] }));
    lan = d.id;
    expect(d).toMatchObject({ total: 1_000_000, fee: 5_000, received: 995_000, billCount: 2 });
    expect(await so('112') - nh).toBe(995_000);
    expect(await doanhThu()).toBe(dt);
    expect(await choGhep()).toEqual([]);
    expect((await saoKe()).map((x) => [x.txnRef, x.status, x.batchId])).toEqual([['FT-B18-1', 'da-ghep', lan]]);
  });

  // [2026-12-27 08:04 PM Johnny Chu - Chu Hoàng Anh] BL-18 — UAT43: phí vào chi phí theo khoá bank_fee (chủ chốt 27/12, luật L1-13 của phiếu chuyển tiền)
  it('UAT43 phí 5.000 vào chi phí, tiền đang chuyển của hai bill về 0', async () => {
    expect(await so(acc.cash_in_transit!, { branch: 'HO' })).toBe(0);
    expect(await so(acc.bank_fee!, { branch: 'HO' })).toBe(5_000);
  });

  it('UAT45 bỏ ghép không lý do bị từ chối; dòng cũ vẫn còn; kỳ khoá thì không bỏ ghép được', async () => {
    const khongLyDo = await call(ctx, 'POST', `${M}/lan/${lan}/bo`, { reason: '' });
    expect(khongLyDo.status, JSON.stringify(khongLyDo.body)).toBe(400);
    expect((await saoKe()).find((x) => x.id === line)).toMatchObject({ status: 'da-ghep', batchId: lan });

    ok(await call(ctx, 'POST', `${M}/lan/${lan}/bo`, { reason: 'Ghép nhầm ngày' }));
    // Dòng sao kê trở lại chờ, lần ghép cũ còn nguyên kèm lý do (không xoá dấu)
    expect((await saoKe()).find((x) => x.id === line)).toMatchObject({ status: 'cho', batchId: null });
    const cu = ok<{ items: { id: string; status: string; cancelReason: string; statementLineId: string | null; fee: number }[] }>(await call(ctx, 'GET', `${M}/lan`)).items.find((x) => x.id === lan);
    expect(cu).toMatchObject({ status: 'cancelled', cancelReason: 'Ghép nhầm ngày', statementLineId: line, fee: 5_000 });
    expect((await choGhep()).map((b) => b.docKey)).toEqual(['B18-1', 'B18-2']);

    // Ghép lại, khoá kỳ 01/2027 → bỏ ghép bị từ chối, không đổi gì
    lan = ok<{ id: string }>(await call(ctx, 'POST', `${M}/lan`, { branchCode: 'HO', statementLineId: line, fee: 5_000, docKeys: ['B18-1', 'B18-2'] })).id;
    const khoa = await call(ctx, 'POST', '/api/v1/periods/locks', { year: 2027, month: 1, acceptDiagnostics: 'Kiểm thử BL-18: chấp nhận cảnh báo của dữ liệu giả' });
    expect(khoa.status, JSON.stringify(khoa.body)).toBe(200);
    const bo = await call(ctx, 'POST', `${M}/lan/${lan}/bo`, { reason: 'Thử bỏ sau khoá kỳ' });
    expect(bo.status, JSON.stringify(bo.body)).toBe(409);
    expect(bo.body.error?.code).toBe('PERIOD_LOCKED');
    expect((await saoKe()).find((x) => x.id === line)).toMatchObject({ status: 'da-ghep', batchId: lan });
    expect(await choGhep()).toEqual([]);
  });

  it('UAT44 sau ghép còn 1.000.000; hoàn 200.000 sau khoá kỳ ghi ở 02/2027, còn 800.000', async () => {
    // Tiền về HO không xoá nghĩa vụ HO trả cửa hàng
    expect(await hoNoS1()).toBe(1_000_000);
    const hoan = (key: string, day: string) => doc({ ...saleDoc({ docKey: key, docNo: key, docDate: day, branchCode: 'S1', invoice: undefined, partner: KH,
      lines: [{ lineKey: 'l1', sku: 'B18', name: 'Hàng thử', unit: 'Cái', qty: 1, amountBeforeTax: 200_000, taxCode: 'R00', taxAmount: 0 }],
      payments: [{ methodCode: 'QR', amount: 200_000 }], totals: { beforeTax: 200_000, tax: 0, total: 200_000 } }), docType: 'sale_return', originalDocKey: 'B18-1' });
    // Kỳ 01/2027 đã khoá: không ghi vào kỳ cũ
    const cu = await hoan('B18-HOAN-T1', '2027-01-20');
    expect(cu.body.data?.status, JSON.stringify(cu.body)).not.toBe('posted');
    expect(await hoNoS1()).toBe(1_000_000);
    posted(await hoan('B18-HOAN', '2027-02-03'));
    expect(await hoNoS1()).toBe(800_000);
  });

  // [2026-12-27 08:04 PM Johnny Chu - Chu Hoàng Anh] BL-18 — UAT43: bill trùng mã thanh toán đến từ hai cửa gửi (phiếu bán + phiếu thu cùng TT-7712). BL-03 nhận ra bằng collectionId do bên nhận tiền cấp
  //   (mã giao dịch QR): phiếu thu đến sau bị giữ chờ, không ghi tiền lần hai, nên danh sách chờ ghép chỉ có một bill.
  it('UAT43 bill trùng TT-7712 không chọn được', async () => {
    posted(await doc(saleDoc({ docKey: 'B18-TT', docNo: 'B18-TT', docDate: '2027-02-07', branchCode: 'S2', invoice: undefined, partner: KH,
      lines: [{ lineKey: 'l1', sku: 'B18', name: 'Hàng thử', unit: 'Cái', qty: 1, amountBeforeTax: 300_000, taxCode: 'R00', taxAmount: 0 }],
      payments: [{ methodCode: 'QR', amount: 300_000, reference: 'TT-7712', collectionId: 'TT-7712' }], totals: { beforeTax: 300_000, tax: 0, total: 300_000 } })));
    const thu = await doc({ docType: 'customer_payment', docKey: 'B18-TT-THU', docNo: 'TT-7712', branchCode: 'S2', docDate: '2027-02-07', partner: KH, methodCode: 'QR', collectionId: 'TT-7712',
      lines: [{ lineKey: 'l1', amount: 300_000, invoiceDocKey: 'B18-TT' }], totals: { total: 300_000 } });
    expect(thu.body.data?.status, JSON.stringify(thu.body)).not.toBe('posted');
    const tt = (await choGhep()).filter((b) => b.docKey.startsWith('B18-TT'));
    expect(tt).toHaveLength(1);
  });
});
