// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-13a: test W4a nhận chuyển kho nhiều lần (ADR-0040 D048-8 = A1, chữ chốt 17 §2, §6)
/**
 * Dữ liệu giả. Giao 100 lon một mã.
 *   A6   nhận 60 rồi 38 → receiving, đối chiếu qty_in 98, chờ 2; lần 2 là sự việc <in_doc_key>:2; tồn kho nhận 98
 *   T06  bỏ lần nhận cuối (38) → sự việc lần 2 huỷ, chờ 40, tồn kho nhận 60; nhận lại được
 *   T07  hai yêu cầu cùng nhận phần cuối (40) → một thành công, một bị từ chối (vượt số chờ); tồn kho nhận đúng 100
 *   ngày nhận trước lần nhận trước → chặn; dòng lạ → chặn
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
type Doc = { id: string; status: string; totalReceived: number; pendingQty: number; receipts: { n: number; docKeys: string[] }[]; ledger: { receipts: { n: number; legs: { docKey: string; status: string }[] }[] } };
const recon = async (id: string) => (await sql<{ qty_in: string; pending_qty: string }>`
  SELECT qty_in::text, pending_qty::text FROM bizcity_transfer_reconciliation(${tid}::bigint, '2026-10-01'::date, '2026-10-31'::date)
   WHERE transfer_group = ${`erp:ck:${id}`}`.execute(db)).rows.map((r) => ({ qty_in: Number(r.qty_in), pending_qty: Number(r.pending_qty) }))[0];
const ton = async (branch: string) => Number((await sql<{ q: string | null }>`
  SELECT sum(m.qty)::text AS q FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tid}::bigint AND b.code = ${branch} AND m.sku = 'W4-SUA'`.execute(db)).rows[0]?.q ?? 0);

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'KW4', name: 'Kho tổng W4' }, { code: 'SW4', name: 'Cửa hàng W4' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'KW4-1', branchCode: 'KW4', name: 'Kho hàng', isDefault: true }, { code: 'SW4-1', branchCode: 'SW4', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-W4', branchCode: 'KW4', docNo: 'NM-W4', docDate: '2026-10-01', partner: { code: 'NCC-W4', name: 'NCC' },
    lines: [{ lineKey: 'p1', sku: 'W4-SUA', name: 'Sữa W4', unit: 'Lon', qty: 100, amountBeforeTax: 10_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 10_000_000, tax: 0, total: 10_000_000 },
  }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('PHASE-048 W4a — nhận chuyển kho nhiều lần (A1)', () => {
  let id = '';

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('A6 giao 100, nhận 60 rồi 38 → receiving, đối chiếu nhận 98 chờ 2, lần 2 là sự việc riêng', async () => {
    id = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'KW4', toBranchCode: 'SW4', lines: [{ lineKey: 'a', sku: 'W4-SUA', name: 'Sữa W4', unit: 'Lon', qty: 100 }] })).id;
    const r1 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 60 }], note: 'Xe 1' }));
    expect(r1).toMatchObject({ status: 'receiving', totalReceived: 60, pendingQty: 40 });
    const r2 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-07', lines: [{ lineKey: 'a', receivedQty: 38 }], note: 'Xe 2, thiếu 2' }));
    expect(r2).toMatchObject({ status: 'receiving', totalReceived: 98, pendingQty: 2 });
    expect(r2.receipts.map((x) => [x.n, x.docKeys])).toEqual([[1, [`erp:ck:${id}:in`]], [2, [`erp:ck:${id}:in:2`]]]);
    expect(r2.ledger.receipts.flatMap((x) => x.legs.map((l) => l.status))).toEqual(['posted', 'posted']);
    expect(await recon(id)).toEqual({ qty_in: 98, pending_qty: 2 });
    expect(await ton('SW4')).toBe(98);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('ngày nhận trước lần nhận trước, dòng lạ → chặn', async () => {
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 1 }] })).status).toBe(400);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-08', lines: [{ lineKey: 'zz', receivedQty: 1 }] })).status).toBe(400);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('T06 bỏ lần nhận cuối (38) → sự việc lần 2 huỷ, chờ 40, tồn kho nhận 60', async () => {
    const r = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/unreceive`, {}));
    expect(r).toMatchObject({ status: 'receiving', totalReceived: 60, pendingQty: 40 });
    const ev = (await sql<{ status: string }>`SELECT status FROM accounting_events WHERE tenant_id = ${tid}::bigint AND doc_key = ${`erp:ck:${id}:in:2`}`.execute(db)).rows[0];
    expect(ev?.status).toBe('cancelled');
    expect(await recon(id)).toEqual({ qty_in: 60, pending_qty: 40 });
    expect(await ton('SW4')).toBe(60);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, không còn nhận từng phần (đóng góp)
  it.skip('T07 hai yêu cầu cùng nhận phần cuối 40 → một thành công, một bị từ chối; tồn kho nhận đúng 100', async () => {
    const body = { receivedDate: '2026-10-08', lines: [{ lineKey: 'a', receivedQty: 40 }], note: 'Nhận phần cuối' };
    const rs = await Promise.all([1, 2].map(() => call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, body)));
    expect(rs.map((x) => x.status).sort()).toEqual([200, 409]);
    const d = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}`));
    expect(d).toMatchObject({ status: 'received', totalReceived: 100, pendingQty: 0 });
    expect(await ton('SW4')).toBe(100);
    expect(await recon(id)).toEqual({ qty_in: 100, pending_qty: 0 });
  });
});
