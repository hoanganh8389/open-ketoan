// [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-13b: test W4b biên bản chênh lệch (ADR-0040 D048-8 = A1, chữ chốt 17 §2.4, §6)
/**
 * Dữ liệu giả. Mỗi ca một phiếu giao 100 lon.
 *   A6b  nhận 98, biên bản 2 "mất trên đường" theo Mục đích xuất → received; đối chiếu nhận 100 chờ 0; kho nhận còn 98 (nhận 2 rồi giảm 2);
 *        phiếu điều chỉnh giảm :bb:<n>:x mang mục đích; bỏ biên bản → chờ 2 trở lại, hai sự việc huỷ
 *   T04  biên bản 2 "bên xuất giao thiếu" → đầu xuất phiên bản mới 98; kho xuất được trả 2; bỏ biên bản → đầu xuất 100 trở lại
 *   chặn: thiếu Mục đích xuất, vượt số chờ, mục đích lạ, phiếu đã nhận đủ
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { INVENTORY_DIAGNOSTICS } from '@ketoan/kernel/modules/inventory/inventory.diagnostics';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
let purpose = '';
let purposeAcc = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
type Doc = { id: string; status: string; totalReceived: number; pendingQty: number; receipts: { n: number; kind: string; docKeys: string[] }[] };
const recon = async (id: string) => (await sql<{ qty_out: string; qty_in: string; pending_qty: string }>`
  SELECT qty_out::text, qty_in::text, pending_qty::text FROM bizcity_transfer_reconciliation(${tid}::bigint, '2026-10-01'::date, '2026-10-31'::date)
   WHERE transfer_group = ${`erp:ck:${id}`}`.execute(db)).rows.map((r) => ({ qty_out: Number(r.qty_out), qty_in: Number(r.qty_in), pending_qty: Number(r.pending_qty) }))[0];
const ton = async (branch: string) => Number((await sql<{ q: string | null }>`
  SELECT sum(m.qty)::text AS q FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tid}::bigint AND b.code = ${branch} AND m.sku = 'W4B-SUA'`.execute(db)).rows[0]?.q ?? 0);
const ev = async (key: string) => (await sql<{ status: string; version: number; purpose: string | null }>`
  SELECT status, version, payload->>'purposeCode' AS purpose FROM accounting_events WHERE tenant_id = ${tid}::bigint AND doc_key = ${key}`.execute(db)).rows[0];
const giao = async (no: string) => ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', {
  docNo: no, docDate: '2026-10-05', fromBranchCode: 'KW4B', toBranchCode: 'SW4B', lines: [{ lineKey: 'a', sku: 'W4B-SUA', name: 'Sữa W4B', unit: 'Lon', qty: 100 }] })).id;

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'KW4B', name: 'Kho tổng W4B' }, { code: 'SW4B', name: 'Cửa hàng W4B' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'KW4B-1', branchCode: 'KW4B', name: 'Kho hàng', isDefault: true }, { code: 'SW4B-1', branchCode: 'SW4B', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-W4B', branchCode: 'KW4B', docNo: 'NM-W4B', docDate: '2026-10-01', partner: { code: 'NCC-W4B', name: 'NCC' },
    lines: [{ lineKey: 'p1', sku: 'W4B-SUA', name: 'Sữa W4B', unit: 'Lon', qty: 300, amountBeforeTax: 30_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 30_000_000, tax: 0, total: 30_000_000 },
  }));
  const md = ok<{ code: string; direction: string; accountCode?: string }[]>(await call(ctx, 'GET', '/api/v1/posting/purposes'));
  const pick = md.find((x) => x.direction === 'decrease') as { code: string; accountCode?: string } | undefined;
  purpose = pick?.code ?? '';
  purposeAcc = pick?.accountCode ?? '';
  expect(purpose, JSON.stringify(md)).not.toBe('');
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('PHASE-048 W4b — biên bản chênh lệch', () => {
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('A6b nhận 98, biên bản 2 mất trên đường → received, đối chiếu đủ, kho nhận 98; bỏ biên bản → chờ 2', async () => {
    const id = await giao('CK-W4B-1');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 98 }] }));
    const r = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/settle`, { date: '2026-10-07', note: 'Biên bản xe 1: vỡ 2 lon', lines: [{ lineKey: 'a', qty: 2, cause: 'transit_loss', purposeCode: purpose }] }));
    expect(r).toMatchObject({ status: 'received', totalReceived: 98, pendingQty: 0 });
    expect(r.receipts[1]).toMatchObject({ n: 2, kind: 'settle', docKeys: [`erp:ck:${id}:bb:2`, `erp:ck:${id}:bb:2:x`] });
    expect(await ev(`erp:ck:${id}:bb:2:x`)).toMatchObject({ status: 'posted', purpose });
    expect(await recon(id)).toEqual({ qty_out: 100, qty_in: 100, pending_qty: 0 });
    expect(await ton('SW4B')).toBe(98);

    const u = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/unreceive`, {}));
    expect(u).toMatchObject({ status: 'receiving', totalReceived: 98, pendingQty: 2 });
    expect((await ev(`erp:ck:${id}:bb:2`))?.status).toBe('cancelled');
    expect((await ev(`erp:ck:${id}:bb:2:x`))?.status).toBe('cancelled');
    expect(await recon(id)).toEqual({ qty_out: 100, qty_in: 98, pending_qty: 2 });
    expect(await ton('SW4B')).toBe(98);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('T04 biên bản 2 bên xuất giao thiếu → đầu xuất phiên bản mới 98, kho xuất được trả 2; bỏ biên bản → đầu xuất 100', async () => {
    const id = await giao('CK-W4B-2');
    const truoc = await ton('KW4B');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 98 }] }));
    const v1 = (await ev(`erp:ck:${id}:out`))!.version;
    const r = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/settle`, { date: '2026-10-07', note: 'Kho tổng xếp thiếu 2 lon', lines: [{ lineKey: 'a', qty: 2, cause: 'sender_short' }] }));
    expect(r).toMatchObject({ status: 'received', pendingQty: 0 });
    expect((await ev(`erp:ck:${id}:out`))!.version).toBe(v1 + 1);
    expect(await recon(id)).toEqual({ qty_out: 98, qty_in: 98, pending_qty: 0 });
    expect(await ton('KW4B')).toBe(truoc + 2);

    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/unreceive`, {}));
    expect(await recon(id)).toEqual({ qty_out: 100, qty_in: 98, pending_qty: 2 });
    expect(await ton('KW4B')).toBe(truoc);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('A6b giá trị: tính giá vốn tháng → Nợ tài khoản của Mục đích xuất 2 × 100.000 ở kho nhận (theo giá vốn, mã không viết số tài khoản)', async () => {
    const id = await giao('CK-W4B-4');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 98 }] }));
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/settle`, { date: '2026-10-07', note: 'Biên bản xe 4: mất 2 lon', lines: [{ lineKey: 'a', qty: 2, cause: 'transit_loss', purposeCode: purpose }] }));
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));
    const no = (await sql<{ v: string | null }>`
      SELECT sum(l.debit - l.credit)::text AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events a ON a.id = e.event_id
        JOIN branches b ON b.id = l.branch_id
       WHERE a.tenant_id = ${tid}::bigint AND e.doc_type = 'cogs' AND e.status = 'posted' AND NOT e.is_reversal
         AND b.code = 'SW4B' AND l.account_code = ${purposeAcc}`.execute(db)).rows[0]?.v;
    expect(purposeAcc).not.toBe('');
    expect(Number(no ?? 0)).toBe(200_000);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('chặn: thiếu Mục đích xuất, vượt số chờ, mục đích lạ, phiếu đã nhận đủ', async () => {
    const id = await giao('CK-W4B-3');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 97 }] }));
    const bb = (lines: unknown[]) => call(ctx, 'POST', `/api/v1/kho/transfers/${id}/settle`, { date: '2026-10-07', note: 'Biên bản thử chặn', lines });
    const thieu = await bb([{ lineKey: 'a', qty: 1, cause: 'liable' }]);
    expect(thieu.status).toBe(400);
    expect((thieu.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    expect((await bb([{ lineKey: 'a', qty: 4, cause: 'norm_loss', purposeCode: purpose }])).status).toBe(400);
    expect((await bb([{ lineKey: 'a', qty: 1, cause: 'norm_loss', purposeCode: 'KHONG-CO' }])).status).toBe(400);
    ok(await bb([{ lineKey: 'a', qty: 3, cause: 'norm_loss', purposeCode: purpose }]));
    const du = await bb([{ lineKey: 'a', qty: 1, cause: 'returned' }]);
    expect(du.status).toBe(409);
    expect((du.body as { error: { code: string } }).error.code).toBe('CONFLICT');
  });

  // [2026-12-19 06:16 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: TRANSFER_IN_TRANSIT_STALE (S048-13b, chữ chốt 17 §2.4)
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('TRANSFER_IN_TRANSIT_STALE: phiếu còn chờ quá N ngày → cảnh báo; chưa quá hạn hoặc nâng N → không', async () => {
    const check = INVENTORY_DIAGNOSTICS.find((c) => c.code === 'TRANSFER_IN_TRANSIT_STALE')!;
    expect(check).toMatchObject({ layer: 'L3', level: 'warn', closeRef: 'PC-008' });
    const id = await giao('CK-W4B-STALE');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 60 }] }));
    const run = (to: string) => db.transaction().execute((trx) => check.run(trx as never, { tenantId: tid, to } as never)) as Promise<{ examined: number; count: number; sample: string[] }>;
    const late = await run('2026-11-30');
    expect(late.sample.filter((k) => k.startsWith(`KW4B:erp:ck:${id}`))).toEqual([`KW4B:erp:ck:${id}:out:con 40`]);
    expect((await run('2026-10-20')).count).toBe(0);
    ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.kho.transit_stale_days', { value: 3650, reason: 'Thử nâng hạn treo hàng đang chuyển' }));
    expect((await run('2026-11-30')).count).toBe(0);
  });
});
