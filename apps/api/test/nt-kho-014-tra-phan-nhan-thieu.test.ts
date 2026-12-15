// [2026-12-10 kiennt] NGHIEM-THU — test phiếu NT-KHO-014: nhận thiếu → nhập đủ + phiếu trả nháp đúng lô / hạn dùng (đóng góp)
/**
 * NT-KHO-014 — chuyển kho KHO → SHOP 8 lon không ghi lô: xuất hạn sớm trước L1 (hạn 2027-03-01) 5 + L2 (hạn 2027-06-01) 3.
 * SHOP nhận 4 → SHOP nhập đủ 8; phiếu trả nháp SHOP → KHO 4: L2 3 + L1 1 (lô xuất sau cùng trả trước), đúng hạn dùng.
 * Duyệt xuất + KHO nhận phiếu trả → SHOP còn 4 (L1), KHO được trả 4 đúng lô. Nhận thêm thiếu → lập thêm phiếu trả; bỏ nhận phiếu gốc khi
 * phiếu trả đã xuất → chặn.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
const lots = async (branch: string) => Object.fromEntries((await sql<{ lot_no: string; q: string }>`
  SELECT l.lot_no, sum(m.qty)::text AS q FROM inventory_lot_moves m JOIN item_lots l ON l.id = m.lot_id JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tenantId} AND b.code = ${branch} AND m.sku = 'TR-SUA' GROUP BY l.lot_no HAVING sum(m.qty) <> 0`.execute(db)).rows.map((r) => [r.lot_no, Number(r.q)]));
type Line = { lineKey: string; sku: string; qty: number; lotNo?: string; expDate?: string };
type Doc = { id: string; docNo: string; status: string; totalReceived: number; lines: Line[]; returns: { id: string; docNo: string; status: string }[]; returnOf?: { id: string; docNo: string } };

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const b of [{ code: 'TK', name: 'Kho tổng' }, { code: 'SH', name: 'Cửa hàng' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'TK-1', branchCode: 'TK', name: 'Kho hàng', isDefault: true }, { code: 'SH-1', branchCode: 'SH', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-TR1', branchCode: 'TK', docNo: 'NM-TR1', docDate: '2026-10-01', partner: { code: 'NCC-TR', name: 'NCC' },
    lines: [
      { lineKey: 'l1', sku: 'TR-SUA', name: 'Sữa trả', unit: 'Lon', qty: 5, lotNo: 'L1', expDate: '2027-03-01', amountBeforeTax: 500000, taxCode: 'V08', taxAmount: 0 },
      { lineKey: 'l2', sku: 'TR-SUA', name: 'Sữa trả', unit: 'Lon', qty: 3, lotNo: 'L2', expDate: '2027-06-01', amountBeforeTax: 300000, taxCode: 'V08', taxAmount: 0 },
    ],
    totals: { beforeTax: 800000, tax: 0, total: 800000 },
  }));
});
afterAll(async () => { await ctx.app.close(); });

describe('NT-KHO-014 — trả phần nhận thiếu', () => {
  let goc: Doc;
  let tra: Doc;
  it('nhận 4/8 → bên nhận nhập đủ 8; phiếu trả nháp SH → TK 4 = L2 3 + L1 1, đúng hạn dùng; tồn SH chưa đổi', async () => {
    goc = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'a', sku: 'TR-SUA', name: 'Sữa trả', unit: 'Lon', qty: 8 }] }));
    goc = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 4 }], note: 'Thiếu 4 lon' }));
    expect(goc).toMatchObject({ status: 'received', totalReceived: 4 });
    expect(await lots('SH')).toEqual({ L1: 5, L2: 3 });
    tra = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${goc.returns[0]!.id}`));
    expect(tra).toMatchObject({ status: 'draft', returnOf: { id: goc.id, docNo: goc.docNo } });
    expect(tra.lines.map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate])).toEqual([['a~1', 3, 'L2', '2027-06-01'], ['a~2', 1, 'L1', '2027-03-01']]);
  });

  it('duyệt xuất phiếu trả + bên chuyển nhận → SH còn L1 4, TK được trả L1 1 + L2 3', async () => {
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${tra.id}/ship`, {}));
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${tra.id}/receive`, { receivedDate: '2026-10-07' }));
    expect(await lots('SH')).toEqual({ L1: 4 });
    expect(await lots('TK')).toEqual({ L1: 1, L2: 3 });
  });

  it('nhận lại còn 3 → lập thêm phiếu trả 1 (L1, phần lô còn lại); bỏ nhận phiếu gốc khi phiếu trả đã xuất → chặn', async () => {
    const g = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { lines: [{ lineKey: 'a', receivedQty: 3 }], note: 'Kiểm lại thiếu thêm 1' }));
    expect(g.totalReceived).toBe(3);
    expect(g.returns).toHaveLength(2);
    const t2 = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${g.returns[1]!.id}`));
    expect(t2.lines.map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate])).toEqual([['a~3', 1, 'L1', '2027-03-01']]);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/unreceive`, {})).status).toBe(409);
  });
});
