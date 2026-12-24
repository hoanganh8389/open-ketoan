// [2026-12-24 04:58 AM Nguyễn Văn Thủy] BL-07 — nối ca bán với phiếu nộp, ghi số thực nhận: ca UAT41, UAT42 qua máy chủ thật (đóng góp)
/**
 * BL-07 (FR41, FR42 · M07). Ca đặt thẳng vào bảng của module pos (biên bản chốt ca), phiếu nộp gửi qua cửa nạp thật `POST /api/v1/documents`.
 *   GET  /api/v1/m/pos/admin/shifts/:id/doi-chieu  — đối chiếu một ca: tiền theo hình thức (biên bản), phiếu nộp của ca, số thực nhận, tiền đang treo
 *   POST /api/v1/m/pos/admin/shifts/:id/thuc-nhan  — ghi số thực nhận của một phiếu nộp (phiếu cũ không mã ca: nối vào ca này)
 * Dữ liệu giả: CH Sơn Dương (SD), ca SD-20270110-C1.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = existsSync(path.join(MOD('pos'), 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs', 'bizcity_read.cash_transfers'];
const CA = 'SD-20270110-C1';
const CA2 = 'SD-20270111-C1';
const M = '/api/v1/m/pos/admin/shifts';

type DoiChieu = {
  shiftId: string; total: number; byPayment: { method: string; amount: number }[];
  deposits: { docKey: string; amount: number; received: number | null; short: number; exceptionNo: string | null; linkedBy: 'shiftCode' | 'manual' }[];
  unlinked: { docKey: string; amount: number }[];
  deposited: number; received: number; waiting: number; hanging: number;
  exceptions: { no: string; kind: string; docKey: string; amount: number }[];
  refundsAfterClose: { code: string; amount: number; businessDate: string }[];
};

describe.skipIf(!HAS)('BL-07 — nối ca bán với phiếu nộp, ghi số thực nhận', () => {
  let ctx: TestCtx; let tid = '';
  const ok = <T>(r: { status: number; body: any }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return r.body.data as T; };
  const doiChieu = async (id = CA) => ok<DoiChieu>(await call(ctx, 'GET', `${M}/${id}/doi-chieu`));
  const nop = (key: string, amount: number, shiftCode?: string) => ({
    docType: 'cash_transfer', docKey: key, docNo: key, branchCode: 'SD', toBranchCode: 'SD', docDate: '2027-01-11',
    fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total: amount }, ...(shiftCode ? { shiftCode } : {}),
  });
  const send = async (doc: unknown) => { const r = await call(ctx, 'POST', '/api/v1/documents', doc); expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted'); };

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-07', trx as never); });
    await ctx.app.close();
    ctx = { ...ctx, app: await buildApp() };
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'SD', name: 'CH Sơn Dương' })).status).toBe(201);
    const report = (total: number, byPayment: { method: string; name: string; amount: number }[]) => JSON.stringify({ total, byPayment, orderCount: 3 });
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      // Ca 10/01 (08:00–21:00 giờ VN) đã chốt: tiền mặt 2.400.000 + QR 1.000.000 + thẻ 1.600.000.
      await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
        VALUES (${tid}, ${CA}, 'SD', 'closed', '2027-01-10T01:00:00Z', 'test', 'Thu ngân', 0, '2027-01-10T14:00:00Z', 'test', 2400000, 2400000, 0,
                ${report(5_000_000, [{ method: 'TM', name: 'Tiền mặt', amount: 2_400_000 }, { method: 'QR', name: 'QR', amount: 1_000_000 }, { method: 'THE', name: 'Thẻ', amount: 1_600_000 }])}::jsonb)`.execute(trx);
      await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
        VALUES (${tid}, ${CA2}, 'SD', 'closed', '2027-01-11T01:00:00Z', 'test', 'Thu ngân', 0, '2027-01-11T14:00:00Z', 'test', 0, 0, 0, ${report(0, [])}::jsonb)`.execute(trx);
      // Đơn của ca 10/01, phiếu hoàn 150.000 hôm sau (11/01, sau khi ca đã chốt).
      const snap = JSON.stringify({ code: 'HD-SD-1', status: 'completed', total: 2_400_000 });
      await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by, created_at)
        VALUES (${tid}, 'o-sd-1', 'SD', 'HD-SD-1', '2027-01-10', 'completed', 2400000, 0, 2400000, 'pos:SD:sale:o-sd-1', 'posted', ${snap}::jsonb, '{}'::jsonb, 'test', '2027-01-10T03:00:00Z')`.execute(trx);
      await sql`INSERT INTO mod_pos.returns (tenant_id, return_id, order_id, branch_code, code, business_date, refund_method, refund_total, refund_net, refund_tax, reason, doc_key, doc_status, snapshot, draft, created_by, created_at)
        VALUES (${tid}, 'r-sd-1', 'o-sd-1', 'SD', 'TH-SD-1', '2027-01-11', 'TM', 150000, 150000, 0, 'Khách đổi ý', 'pos:SD:ret:r-sd-1', 'posted', '{}'::jsonb, '{}'::jsonb, 'test', '2027-01-11T03:00:00Z')`.execute(trx);
    });
  }, 300_000);
  afterAll(async () => { await ctx?.app.close(); });

  it('UAT41 ca Sơn Dương: 2.400.000 + 1.000.000 + 1.600.000 = 5.000.000; hoàn 150.000 hôm sau không sửa ca cũ', async () => {
    const d = await doiChieu();
    expect(d.byPayment.map((p) => [p.method, p.amount])).toEqual([['TM', 2_400_000], ['QR', 1_000_000], ['THE', 1_600_000]]);
    expect(d.total).toBe(5_000_000);
    // Hoàn 150.000 ngày 11/01 của đơn thuộc ca 10/01: nêu riêng là "hoàn sau chốt ca", số của ca cũ giữ nguyên
    expect(d.refundsAfterClose).toEqual([{ code: 'TH-SD-1', amount: 150_000, businessDate: '2027-01-11' }]);
    const report = (await sql<{ r: { total: number } }>`SELECT report AS r FROM mod_pos.shifts WHERE tenant_id = ${tid}::bigint AND shift_id = ${CA}`.execute(db)).rows[0]!.r;
    expect(report.total).toBe(5_000_000);
  });

  it('UAT42 nhận 2.390.000 trên 2.400.000: còn 10.000 đang treo và có hồ sơ ngoại lệ', async () => {
    await send(nop('NOP-SD-C1', 2_400_000, CA));
    const truoc = await doiChieu();
    expect(truoc.deposits).toMatchObject([{ docKey: 'NOP-SD-C1', amount: 2_400_000, received: null, linkedBy: 'shiftCode' }]);
    expect(truoc).toMatchObject({ deposited: 2_400_000, received: 0, waiting: 2_400_000, hanging: 0 });
    ok(await call(ctx, 'POST', `${M}/${CA}/thuc-nhan`, { docKey: 'NOP-SD-C1', amount: 2_390_000, note: 'Ngân hàng báo thiếu' }));
    const d = await doiChieu();
    expect(d).toMatchObject({ deposited: 2_400_000, received: 2_390_000, waiting: 0, hanging: 10_000 });
    expect(d.exceptions).toHaveLength(1);
    expect(d.exceptions[0]).toMatchObject({ kind: 'nhan-thieu', docKey: 'NOP-SD-C1', amount: 10_000 });
    expect(d.exceptions[0]!.no).toMatch(/^EXC-\d{4,}$/);
    // Ghi lại lần hai bị từ chối (không sửa đè dấu vết)
    expect((await call(ctx, 'POST', `${M}/${CA}/thuc-nhan`, { docKey: 'NOP-SD-C1', amount: 2_400_000 })).status).toBe(409);
  });

  it('BL-07 phiếu nộp có mã ca chỉ nối đúng ca đó, không nối sang ca khác', async () => {
    expect((await doiChieu(CA2)).deposits).toEqual([]);
    expect((await doiChieu(CA2)).unlinked.map((u) => u.docKey)).not.toContain('NOP-SD-C1');
    expect((await call(ctx, 'POST', `${M}/${CA2}/thuc-nhan`, { docKey: 'NOP-SD-C1', amount: 2_400_000 })).status).toBe(409);
  });

  it('BL-07 phiếu nộp cũ không mã ca vẫn nhận, hiện ở "chưa nối"; ghi thực nhận thì nối vào ca, ca khác không thấy nữa', async () => {
    await send(nop('NOP-SD-CU', 500_000));
    expect((await doiChieu(CA2)).unlinked.map((u) => u.docKey)).toContain('NOP-SD-CU');
    ok(await call(ctx, 'POST', `${M}/${CA2}/thuc-nhan`, { docKey: 'NOP-SD-CU', amount: 500_000 }));
    const d2 = await doiChieu(CA2);
    expect(d2.deposits).toMatchObject([{ docKey: 'NOP-SD-CU', amount: 500_000, received: 500_000, short: 0, exceptionNo: null, linkedBy: 'manual' }]);
    expect(d2.exceptions).toEqual([]);
    expect((await doiChieu(CA)).unlinked.map((u) => u.docKey)).not.toContain('NOP-SD-CU');
  });
});
