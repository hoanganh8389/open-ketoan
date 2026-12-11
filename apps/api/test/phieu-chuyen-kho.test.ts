// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho lập trên phần mềm kế toán (KHO01) (đóng góp)
// [2026-12-10 kiennt] NT-KHO-014 — nhận thiếu: bên nhận nhập đủ, phần lệch thành phiếu trả nháp đúng lô; điều chỉnh khi còn phiếu trả bị chặn (đóng góp)
/**
 * Phiếu chuyển kho KHO01 (0099) — lưu là xuất, thủ kho nhập xác nhận mới nhập:
 *   - lập phiếu khác chi nhánh → tồn bên chuyển giảm ngay, bên nhận chưa tăng (hàng đang chuyển); xác nhận nhận → bên nhận tăng
 *     đúng phân kho nhập, vào đúng lô bên xuất đã lấy;
 *   - nhận thiếu → bên nhận nhập đủ số xuất, phần lệch lập phiếu trả nháp chuyển ngược đúng lô (NT-KHO-014);
 *   - sửa phiếu đã nhận (đổi số lượng) → hai đầu ghi lại; bỏ xác nhận nhận; từ chối → trả tồn bên chuyển; huỷ → trả hết;
 *   - cùng chi nhánh hai kho → nhận luôn khi lưu; trùng kho thì chặn;
 *   - tồn ở màn (stock) không tính chính phiếu đang sửa.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';
const D = (n: number) => new Date(Date.UTC(2026, 9, n)).toISOString().slice(0, 10); // tháng 10/2026
const ok = (r: { status: number; body: unknown }) => expect([200, 201], JSON.stringify(r.body)).toContain(r.status);

/** Tồn theo thẻ kho của lõi: chi nhánh + phân kho. */
const stock = async (branch: string, wh: string, sku = 'CK-SUA') => Number((await sql<{ q: string | null }>`
  SELECT sum(im.qty)::text AS q FROM inventory_movements im JOIN branches b ON b.id = im.branch_id
   WHERE im.tenant_id = ${tenantId} AND b.code = ${branch} AND im.warehouse_code = ${wh} AND im.sku = ${sku}`.execute(db)).rows[0]?.q ?? 0);
const lotStock = async (branch: string, wh: string) => Object.fromEntries((await sql<{ lot_no: string; q: string }>`
  SELECT l.lot_no, sum(m.qty)::text AS q FROM inventory_lot_moves m JOIN item_lots l ON l.id = m.lot_id JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tenantId} AND b.code = ${branch} AND m.warehouse_code = ${wh} AND m.sku = 'CK-SUA' GROUP BY l.lot_no HAVING sum(m.qty) <> 0`.execute(db)).rows.map((r) => [r.lot_no, Number(r.q)]));

type T = { id: string; docNo: string; status: string; totalQty: number; totalReceived: number; short: boolean; lines: { lineKey: string; qty: number; receivedQty?: number }[]; ledger: { out: { status: string } | null; in: { status: string } | null } };
const create = (body: Record<string, unknown>) => call<{ data: T }>(ctx, 'POST', '/api/v1/kho/transfers', body);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const b of [{ code: 'KHO', name: 'Kho tổng' }, { code: 'SHOP1', name: 'Cửa hàng 1' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'KT-HH', branchCode: 'KHO', name: 'Kho hàng', isDefault: true }, { code: 'KT-KM', branchCode: 'KHO', name: 'Kho khuyến mại' }, { code: 'S1', branchCode: 'SHOP1', name: 'Kho cửa hàng', isDefault: true }]) {
    ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  }
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-CK1', branchCode: 'KHO', docNo: 'NM-CK1', docDate: D(1), partner: { code: 'NCC-CK', name: 'NCC' },
    lines: [
      { lineKey: 'l1', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 6, lotNo: 'L1', expDate: '2026-12-31', amountBeforeTax: 600000, taxCode: 'V08', taxAmount: 0 },
      { lineKey: 'l2', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 10, lotNo: 'L2', expDate: '2027-06-30', amountBeforeTax: 1000000, taxCode: 'V08', taxAmount: 0 },
    ],
    totals: { beforeTax: 1600000, tax: 0, total: 1600000 },
  }));
});
afterAll(async () => { await ctx.app.close(); });

describe('Phiếu chuyển kho KHO01', () => {
  let id = '';
  it('lập phiếu = xuất: tồn bên chuyển giảm ngay, bên nhận chưa tăng; số phiếu tự cấp CK', async () => {
    const r = await create({ docDate: D(5), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', note: 'Bổ sung hàng', lines: [{ lineKey: 'a', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 8 }] });
    ok(r);
    id = r.body.data.id;
    expect(r.body.data.docNo).toMatch(/^CK26\d{5}$/);
    expect(r.body.data).toMatchObject({ status: 'shipped', ledger: { out: { status: 'posted' }, in: null } });
    expect(await stock('KHO', 'KT-HH')).toBe(8);
    expect(await stock('SHOP1', 'S1')).toBe(0);
    // Không ghi lô → xuất hạn sớm trước: hết L1 (6), lấy 2 ở L2.
    expect(await lotStock('KHO', 'KT-HH')).toEqual({ L2: 8 });
  });

  it('tồn ở màn không tính chính phiếu đang sửa', async () => {
    const s = await call<{ data: { warehouse: string; stock: Record<string, number> } }>(ctx, 'GET', `/api/v1/kho/transfers/stock?branchCode=KHO&skus=CK-SUA&date=${D(5)}&exceptId=${id}`);
    expect(s.body.data).toEqual({ warehouse: 'KT-HH', stock: { 'CK-SUA': 16 }, stockZ: { 'CK-SUA': 0 } });
  });

  it('nhận thiếu (NT-KHO-014): bên nhận nhập đủ đúng lô bên xuất; phần lệch thành phiếu trả nháp chuyển ngược, đúng lô / hạn; huỷ phiếu trả thì về nhận đủ', async () => {
    type Tra = T & { returns: { id: string; docNo: string; status: string }[] };
    const r = await call<{ data: Tra }>(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: D(6), lines: [{ lineKey: 'a', receivedQty: 7 }], note: 'Thiếu 1 lon' });
    ok(r);
    expect(r.body.data).toMatchObject({ status: 'received', totalQty: 8, totalReceived: 7, short: true });
    expect(await stock('SHOP1', 'S1')).toBe(8);
    expect(await lotStock('SHOP1', 'S1')).toEqual({ L1: 6, L2: 2 });
    expect(r.body.data.returns).toHaveLength(1);
    const tra = await call<{ data: T & { fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string; returnOf: { docNo: string }; lines: { lineKey: string; qty: number; lotNo?: string; expDate?: string }[] } }>(ctx, 'GET', `/api/v1/kho/transfers/${r.body.data.returns[0]!.id}`);
    expect(tra.body.data).toMatchObject({ status: 'draft', fromBranchCode: 'SHOP1', fromWarehouse: 'S1', toBranchCode: 'KHO', toWarehouse: 'KT-HH', returnOf: { docNo: r.body.data.docNo } });
    expect(tra.body.data.lines).toEqual([expect.objectContaining({ lineKey: 'a~1', qty: 1, lotNo: 'L2', expDate: '2027-06-30' })]);
    // Nhận nhiều hơn số đang giữ (7) khi còn phiếu trả → chặn; điều chỉnh khi còn phiếu trả → chặn.
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { lines: [{ lineKey: 'a', receivedQty: 8 }], note: 'Nhận thêm 1 lon' })).status).toBe(400);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/adjust`, { reason: 'Xuất nhầm số lượng' })).status).toBe(409);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${r.body.data.returns[0]!.id}/cancel`, { reason: 'Tìm thấy lon thiếu' }));
    const g = await call<{ data: Tra }>(ctx, 'GET', `/api/v1/kho/transfers/${id}`);
    expect(g.body.data).toMatchObject({ totalReceived: 8, short: false, returns: [] });
  });

  // [2026-11-15 Nguyễn Văn Thủy] đã nhận thì không sửa thẳng: đề nghị điều chỉnh hai đầu, bên nhận xác nhận, duyệt mới ghi lại (đóng góp)
  it('sửa phiếu đã nhận: không sửa thẳng; điều chỉnh hai đầu cần bên nhận xác nhận; duyệt thì số xuất 8 → 5, số nhận giữ 5', async () => {
    const body = { docDate: D(5), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', note: 'Bổ sung hàng', lines: [{ lineKey: 'a', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 5 }] };
    expect((await call(ctx, 'PUT', `/api/v1/kho/transfers/${id}`, body)).status).toBe(409);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/adjust`, { reason: 'Xuất nhầm số lượng, đúng là 5 lon' }));
    ok(await call(ctx, 'PUT', `/api/v1/kho/transfers/${id}`, body));
    expect(await stock('KHO', 'KT-HH')).toBe(8); // sổ chưa đổi khi đang điều chỉnh
    expect(await stock('SHOP1', 'S1')).toBe(8);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/adjust-approve`, {})).status).toBe(409); // chờ bên nhận xác nhận
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/adjust-confirm`, {}));
    const r = await call<{ data: T & { adjustments: { kind: string; changes: string[] }[] } }>(ctx, 'POST', `/api/v1/kho/transfers/${id}/adjust-approve`, {});
    ok(r);
    expect(r.body.data).toMatchObject({ status: 'received', totalQty: 5, totalReceived: 5 });
    const adj = r.body.data.adjustments.find((x) => x.kind === 'adjust'); // trước đó: lịch sử nhận thiếu (tra_nhan_thieu)
    expect(adj).toBeDefined();
    expect(adj!.changes.join(' ')).toContain('8 → 5');
    expect(await stock('KHO', 'KT-HH')).toBe(11);
    expect(await stock('SHOP1', 'S1')).toBe(5);
  });

  it('nháp chưa trừ tồn, chưa nhận được; duyệt xuất mới trừ; đã duyệt xuất thì sửa phải qua điều chỉnh, đang điều chỉnh khoá nhận; huỷ điều chỉnh về bản cũ', async () => {
    const r = await create({ mode: 'draft', docDate: D(7), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 2 }] });
    ok(r);
    const k = r.body.data.id;
    expect(r.body.data).toMatchObject({ status: 'draft', ledger: { out: null, in: null } });
    const before = await stock('KHO', 'KT-HH');
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/receive`, {})).status).toBe(409);
    ok(await call(ctx, 'PUT', `/api/v1/kho/transfers/${k}`, { docDate: D(7), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 3 }] }));
    expect(await stock('KHO', 'KT-HH')).toBe(before);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/ship`, {}));
    expect(await stock('KHO', 'KT-HH')).toBe(before - 3);
    const edit = { docDate: D(7), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', name: 'Sữa chuyển kho', unit: 'Lon', qty: 1 }] };
    expect((await call(ctx, 'PUT', `/api/v1/kho/transfers/${k}`, edit)).status).toBe(409);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/adjust`, { reason: 'Shop chỉ cần 1 lon' }));
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/receive`, {})).status).toBe(409); // khoá nhận
    ok(await call(ctx, 'PUT', `/api/v1/kho/transfers/${k}`, edit));
    const c = await call<{ data: T }>(ctx, 'POST', `/api/v1/kho/transfers/${k}/adjust-cancel`, {});
    ok(c);
    expect(c.body.data.totalQty).toBe(3);
    expect(await stock('KHO', 'KT-HH')).toBe(before - 3);
    // Phiếu điện tử đã phát hành: duyệt điều chỉnh phải ghi số phiếu thay thế.
    ok(await call(ctx, 'PUT', `/api/v1/kho/transfers/${k}/einvoice`, { no: '0000123', serial: '6K26NAB' }));
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/adjust`, { reason: 'Shop chỉ cần 1 lon' }));
    ok(await call(ctx, 'PUT', `/api/v1/kho/transfers/${k}`, edit));
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/adjust-approve`, {})).status).toBe(400);
    const a = await call<{ data: T & { einvoice: { no: string }; adjustments: { einvoiceOld: { no: string }; einvoiceNew: { no: string } }[] } }>(ctx, 'POST', `/api/v1/kho/transfers/${k}/adjust-approve`, { einvoiceReplacement: { no: '0000124', serial: '6K26NAB' } });
    ok(a);
    expect(a.body.data.einvoice.no).toBe('0000124');
    expect(a.body.data.adjustments[0]).toMatchObject({ einvoiceOld: { no: '0000123' }, einvoiceNew: { no: '0000124' } });
    expect(await stock('KHO', 'KT-HH')).toBe(before - 1);
    // Nhận rồi sửa số nhận = biên bản chênh lệch: bắt buộc lý do, lưu lịch sử.
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/receive`, {}));
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/receive`, { lines: [{ lineKey: 'a', receivedQty: 0 }], note: '' })).status).toBe(400);
    const d = await call<{ data: T & { adjustments: { kind: string }[] } }>(ctx, 'POST', `/api/v1/kho/transfers/${k}/receive`, { lines: [{ lineKey: 'a', receivedQty: 0 }], note: 'Hộp móp, trả lại kho' });
    ok(d);
    expect(d.body.data.adjustments.map((x) => x.kind)).toEqual(['adjust', 'tra_nhan_thieu']); // nhận 0/1 → phiếu trả nháp 1 (huỷ phiếu gốc thì huỷ theo)
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${k}/cancel`, { reason: 'Dọn phép thử' }));
    expect(await stock('KHO', 'KT-HH')).toBe(before);
  });

  it('bỏ xác nhận nhận → bên nhận trả lại; từ chối → bên chuyển được trả lại tồn', async () => {
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/unreceive`, {}));
    expect(await stock('SHOP1', 'S1')).toBe(0);
    expect(await stock('KHO', 'KT-HH')).toBe(11);
    const r = await call<{ data: T }>(ctx, 'POST', `/api/v1/kho/transfers/${id}/reject`, { reason: 'Sai hàng' });
    ok(r);
    expect(r.body.data).toMatchObject({ status: 'rejected', ledger: { out: { status: 'cancelled' } } });
    expect(await stock('KHO', 'KT-HH')).toBe(16);
    expect((await call(ctx, 'PUT', `/api/v1/kho/transfers/${id}`, { docDate: D(5), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', qty: 1 }] })).status).toBe(409);
  });

  it('dòng ghi lô thì xuất đúng lô đó; nhận đủ; huỷ phiếu trả cả hai đầu', async () => {
    const r = await create({ docDate: D(7), fromBranchCode: 'KHO', fromWarehouse: 'KT-HH', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', qty: 3, lotNo: 'L2', expDate: '2027-06-30' }] });
    ok(r);
    expect(await lotStock('KHO', 'KT-HH')).toEqual({ L1: 6, L2: 7 });
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${r.body.data.id}/receive`, {}));
    expect(await lotStock('SHOP1', 'S1')).toEqual({ L2: 3 });
    const c = await call<{ data: T }>(ctx, 'POST', `/api/v1/kho/transfers/${r.body.data.id}/cancel`, { reason: 'Lập nhầm' });
    ok(c);
    expect(c.body.data).toMatchObject({ status: 'cancelled', ledger: { out: { status: 'cancelled' }, in: { status: 'cancelled' } } });
    expect(await stock('KHO', 'KT-HH')).toBe(16);
    expect(await stock('SHOP1', 'S1')).toBe(0);
  });

  it('cùng chi nhánh hai kho: nhận luôn khi lưu; trùng kho thì chặn', async () => {
    const same = await create({ docDate: D(8), fromBranchCode: 'KHO', toBranchCode: 'KHO', lines: [{ lineKey: 'a', sku: 'CK-SUA', qty: 2 }] });
    expect(same.status).toBe(400);
    const r = await create({ docDate: D(8), fromBranchCode: 'KHO', fromWarehouse: 'KT-HH', toBranchCode: 'KHO', toWarehouse: 'KT-KM', lines: [{ lineKey: 'a', sku: 'CK-SUA', qty: 2 }] });
    ok(r);
    expect(r.body.data.status).toBe('received');
    expect(await stock('KHO', 'KT-HH')).toBe(14);
    expect(await stock('KHO', 'KT-KM')).toBe(2);
    expect(await lotStock('KHO', 'KT-KM')).toEqual({ L1: 2 });
  });

  it('danh sách lọc theo chi nhánh, trạng thái chờ nhận, tìm mã hàng', async () => {
    ok(await create({ docDate: D(9), fromBranchCode: 'KHO', toBranchCode: 'SHOP1', lines: [{ lineKey: 'a', sku: 'CK-SUA', qty: 1 }] }));
    const all = (await call<{ data: T[] }>(ctx, 'GET', `/api/v1/kho/transfers?from=${D(1)}&to=${D(31)}&branchCodes=SHOP1`)).body.data;
    // Bỏ hai phiếu trả nhận thiếu (NT-KHO-014, đã huỷ) — phiếu thường: phiếu 09/10, phiếu thử điều chỉnh 07/10 (đã huỷ), 0x/10
    expect(all.filter((x) => !(x as T & { returnOfId?: string }).returnOfId).map((x) => x.status)).toEqual(['shipped', 'cancelled', 'cancelled', 'rejected']);
    expect(all.filter((x) => (x as T & { returnOfId?: string }).returnOfId).map((x) => x.status)).toEqual(['cancelled', 'cancelled']);
    const pending = (await call<{ data: T[] }>(ctx, 'GET', `/api/v1/kho/transfers?status=pending&search=ck-sua`)).body.data;
    expect(pending).toHaveLength(1);
  });
});
