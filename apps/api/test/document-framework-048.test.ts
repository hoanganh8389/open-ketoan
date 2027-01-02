// [2026-12-18 09:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-7: test W1 Document Framework lean (0255): line_key, đối chiếu chuyển kho hai chân, vai returns, từ chối → cancelled, đọc dòng theo phiên bản
/**
 * PHASE-048 W1 (ADR-0040, 03-DATABASE-DESIGN). Dữ liệu giả.
 *   T-a  xuất: inventory_movements.line_key = lineKey của dòng; đối chiếu nhóm: qty_out 6, qty_in 0, còn treo 6; giá trị NULL,
 *        value_basis = monthly_costing (giá trị hàng chuyển nằm ở phiếu giá vốn tháng, không ở bút toán từng phiếu)
 *   T-b  nhận đủ: còn treo 0, in_doc_key có, line_key đầu nhận theo dòng gốc (a hoặc a.<lô>)
 *   T-c  nhận thiếu (A1, [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a): phiếu receiving, nhóm còn treo; lần nhận 2 khác tháng vẫn vào nhóm; phiếu trả lập tay nối `returns`
 *   T-d  bên nhận từ chối: business_documents.status = cancelled, status_raw = rejected; nhóm không còn trong đối chiếu
 *   T-e  bizcity_doc_lines đọc được dòng theo docRef (ảnh chụp) và theo ledger.event:<docKey> (payload), có document_item_id
 *   T-f  gọi lại hàm đối chiếu cho cùng kết quả (chỉ đọc)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
type Doc = { id: string; docNo: string; status: string; returns: { id: string }[] };
type Recon = { transfer_group: string; out_doc_key: string | null; in_doc_key: string | null; qty_out: string; qty_in: string; value_out: string | null; value_in: string | null; pending_qty: string; pending_value: string | null; value_basis: string };

const recon = async () => (await sql<Recon>`
  SELECT * FROM bizcity_transfer_reconciliation(${tid}::bigint, '2026-10-01'::date, '2026-10-31'::date)`.execute(db)).rows;
const group = async (id: string) => (await recon()).find((r) => r.transfer_group === `erp:ck:${id}`);
const lines = async (ref: string) => (await sql<{ document_item_id: string | null; line_no: number; line_key: string | null; sku: string | null; qty: string | null }>`
  SELECT document_item_id, line_no, line_key, sku, qty::text AS qty FROM bizcity_doc_lines(${tid}::bigint, ${ref})`.execute(db)).rows;
const transfer = (lineKey: string, qty: number) => ({ docDate: '2026-10-05', fromBranchCode: 'K48', toBranchCode: 'S48', lines: [{ lineKey, sku: 'DF-SUA', name: 'Sữa 048', unit: 'Lon', qty }] });

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'K48', name: 'Kho tổng 048' }, { code: 'S48', name: 'Cửa hàng 048' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'K48-1', branchCode: 'K48', name: 'Kho hàng', isDefault: true }, { code: 'S48-1', branchCode: 'S48', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-048', branchCode: 'K48', docNo: 'NM-048', docDate: '2026-10-01', partner: { code: 'NCC-048', name: 'NCC' },
    lines: [{ lineKey: 'p1', sku: 'DF-SUA', name: 'Sữa 048', unit: 'Lon', qty: 30, amountBeforeTax: 3000000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 3000000, tax: 0, total: 3000000 },
  }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('PHASE-048 W1 — danh tính dòng và đối chiếu chuyển kho hai chân', () => {
  let goc: Doc;

  it('T-a xuất: line_key ghi vào sổ kho; nhóm treo đúng lượng; giá trị chờ phiếu giá vốn tháng', async () => {
    goc = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', transfer('a', 6)));
    const mv = (await sql<{ kind: string; line_key: string | null }>`
      SELECT kind, line_key FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = 'DF-SUA' ORDER BY id`.execute(db)).rows;
    expect(mv).toEqual([{ kind: 'purchase', line_key: 'p1' }, { kind: 'transfer_out', line_key: 'a' }]);
    const g = await group(goc.id);
    expect(g).toMatchObject({ out_doc_key: `erp:ck:${goc.id}:out`, in_doc_key: null, value_out: null, pending_value: null, value_basis: 'monthly_costing' });
    expect(Number(g!.qty_out)).toBe(6);
    expect(Number(g!.qty_in)).toBe(0);
    expect(Number(g!.pending_qty)).toBe(6);
  });

  it('T-b nhận đủ: còn treo 0; line_key đầu nhận theo dòng gốc', async () => {
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { receivedDate: '2026-10-06' }));
    const g = await group(goc.id);
    expect(g).toMatchObject({ in_doc_key: `erp:ck:${goc.id}:in` });
    expect(Number(g!.qty_in)).toBe(6);
    expect(Number(g!.pending_qty)).toBe(0);
    const inKeys = (await sql<{ line_key: string | null }>`
      SELECT line_key FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = 'DF-SUA' AND kind = 'transfer_in'`.execute(db)).rows;
    expect(inKeys.length).toBeGreaterThan(0);
    for (const r of inKeys) expect(r.line_key).toMatch(/^a(\.\d+)?$/);
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('T-c nhận thiếu (A1): receiving, còn treo 2; lần nhận 2 (tháng sau) vào nhóm; phiếu trả lập tay nối returns về phiếu gốc', async () => {
    const d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', transfer('b', 5)));
    const r1 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'b', receivedQty: 3 }] }));
    expect(r1).toMatchObject({ status: 'receiving', returns: [] });
    expect(Number((await group(d.id))!.pending_qty)).toBe(2);
    const bd = (await sql<{ status: string; status_raw: string }>`
      SELECT status, status_raw FROM business_documents WHERE tenant_id = ${tid}::bigint AND doc_ref = ${`kho.transfer:${d.id}`}`.execute(db)).rows[0];
    expect(bd).toEqual({ status: 'in_progress', status_raw: 'receiving' });
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-11-02', lines: [{ lineKey: 'b', receivedQty: 1 }] }));
    const g = await group(d.id);
    expect(g).toMatchObject({ in_doc_key: `erp:ck:${d.id}:in:2` });
    expect([Number(g!.qty_in), Number(g!.pending_qty)]).toEqual([4, 1]);
    const ledger = (await sql<{ to_ref: string }>`
      SELECT to_ref FROM document_links WHERE tenant_id = ${tid}::bigint AND from_ref = ${`kho.transfer:${d.id}`} AND role = 'ledger' ORDER BY to_ref`.execute(db)).rows.map((x) => x.to_ref);
    expect(ledger).toEqual([`ledger.event:erp:ck:${d.id}:in`, `ledger.event:erp:ck:${d.id}:in:2`, `ledger.event:erp:ck:${d.id}:out`]);
    const r = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/return`, { docDate: '2026-11-02', lines: [{ lineKey: 'b', qty: 1 }] }));
    expect(r.returns).toHaveLength(1);
    const l = (await sql<{ from_ref: string; to_ref: string }>`
      SELECT from_ref, to_ref FROM document_links WHERE tenant_id = ${tid}::bigint AND role = 'returns'`.execute(db)).rows;
    expect(l).toEqual([{ from_ref: `kho.transfer:${r.returns[0]!.id}`, to_ref: `kho.transfer:${d.id}` }]);
  });

  it('T-d bên nhận từ chối: nhóm cancelled (status_raw rejected), không còn trong đối chiếu', async () => {
    const d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', transfer('c', 2)));
    expect(await group(d.id)).toBeTruthy();
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/reject`, { reason: 'Sai hàng' }));
    const b = (await sql<{ status: string; status_raw: string }>`
      SELECT status, status_raw FROM business_documents WHERE tenant_id = ${tid}::bigint AND doc_ref = ${`kho.transfer:${d.id}`}`.execute(db)).rows[0];
    expect(b).toEqual({ status: 'cancelled', status_raw: 'rejected' });
    expect(await group(d.id)).toBeUndefined();
  });

  it('T-e bizcity_doc_lines: theo docRef và theo ledger.event, có document_item_id', async () => {
    const byRef = await lines(`kho.transfer:${goc.id}`);
    expect(byRef).toEqual([{ document_item_id: `kho.transfer:${goc.id}#a`, line_no: 1, line_key: 'a', sku: 'DF-SUA', qty: '6' }]);
    const byEvent = await lines(`ledger.event:erp:ck:${goc.id}:out`);
    expect(byEvent.map((x) => [x.document_item_id, x.line_key, x.sku, Number(x.qty)])).toEqual([[`ledger.event:erp:ck:${goc.id}:out#a`, 'a', 'DF-SUA', 6]]);
    expect(await lines('ledger.event:khong-co')).toEqual([]);
  });

  it('T-f gọi lại đối chiếu cho cùng kết quả', async () => {
    expect(await recon()).toEqual(await recon());
  });
});
