/**
 * [2026-12-08 11:00 AM Nguyễn Văn Thủy] KHO — luồng mua → chuyển kho trên sổ chứng từ (business_documents): phiếu chuyển kho là
 *   phiếu CHA của phiếu xuất (lúc lập) và phiếu nhập (lúc bên nhận xác nhận); mọi dòng sổ kho mang item_id + chi nhánh (branch_uid)
 *   + phân kho (warehouse_uid) xuyên suốt từ nhập mua tới hai đầu chuyển kho (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
const ok = (r: { status: number; body: unknown }) => expect([200, 201], JSON.stringify(r.body)).toContain(r.status);

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'KHO', name: 'Kho tổng' }, { code: 'SHOP1', name: 'Cửa hàng 1' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'KT-HH', branchCode: 'KHO', name: 'Kho hàng', isDefault: true }, { code: 'S1', branchCode: 'SHOP1', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-SCT1', branchCode: 'KHO', docNo: 'NM-SCT1', docDate: '2026-10-01', partner: { code: 'NCC-SCT', name: 'NCC' },
    lines: [{ lineKey: 'l1', sku: 'SCT-SUA', name: 'Sữa sổ chứng từ', unit: 'Lon', qty: 10, warehouseCode: 'KT-HH', amountBeforeTax: 1000000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 1000000, tax: 0, total: 1000000 },
  }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

const links = async (ref: string) => (await sql<{ from_ref: string; role: string }>`
  SELECT from_ref, role FROM document_links WHERE tenant_id = ${tid}::bigint AND to_ref = ${ref} ORDER BY from_ref`.execute(db)).rows;
const moves = async () => (await sql<{ kind: string; item_id: string | null; branch_uid: string | null; warehouse_uid: string | null; warehouse_code: string; qty: string }>`
  SELECT kind, item_id, branch_uid, warehouse_uid, warehouse_code, qty::text FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = 'SCT-SUA' ORDER BY id`.execute(db)).rows;

describe('Mua → chuyển kho: phiếu cha – con trên sổ chứng từ, item_id xuyên suốt', () => {
  it('lập phiếu chuyển → đầu xuất là con; xác nhận nhận → đầu nhập là con; sổ kho đủ item_id / chi nhánh / phân kho', async () => {
    const r = await call<{ data: { id: string; docNo: string } }>(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'SCT-SUA', name: 'Sữa sổ chứng từ', unit: 'Lon', qty: 4 }] });
    ok(r);
    const ref = `kho.transfer:${r.body.data.id}`;
    const cha = (await sql<{ doc_type: string; status: string }>`SELECT doc_type, status FROM business_documents WHERE tenant_id = ${tid}::bigint AND doc_ref = ${ref}`.execute(db)).rows[0];
    expect(cha).toMatchObject({ doc_type: 'inventory.transfer', status: 'in_progress' });
    expect((await links(ref)).filter((l) => l.role === 'source').map((l) => l.from_ref)).toEqual([`kho.xuat:erp:ck:${r.body.data.id}:out`]);

    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${r.body.data.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 4 }] }));
    expect((await links(ref)).filter((l) => l.role === 'source').map((l) => l.from_ref).sort())
      .toEqual([`kho.nhap:erp:ck:${r.body.data.id}:in`, `kho.xuat:erp:ck:${r.body.data.id}:out`]);
    const con = (await sql<{ doc_ref: string; branch_uid: string | null; warehouse_uid: string | null }>`
      SELECT doc_ref, branch_uid, warehouse_uid FROM business_documents WHERE tenant_id = ${tid}::bigint AND doc_ref LIKE ${`kho.%:erp:ck:${r.body.data.id}:%`}`.execute(db)).rows;
    expect(con).toHaveLength(2);
    for (const c of con) { expect(c.branch_uid, c.doc_ref).toBeTruthy(); expect(c.warehouse_uid, c.doc_ref).toBeTruthy(); }

    const m = await moves();
    expect(m.map((x) => x.kind)).toEqual(['purchase', 'transfer_out', 'transfer_in']);
    const item = m[0]!.item_id;
    expect(item).toBeTruthy();
    for (const x of m) { expect(x.item_id, x.kind).toBe(item); expect(x.branch_uid, x.kind).toBeTruthy(); expect(x.warehouse_uid, x.kind).toBeTruthy(); }
    expect(m.find((x) => x.kind === 'transfer_in')?.warehouse_code).toBe('S1');
  });
});
