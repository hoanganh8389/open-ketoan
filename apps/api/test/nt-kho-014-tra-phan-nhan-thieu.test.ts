// [2026-12-10 kiennt] NGHIEM-THU — test phiếu NT-KHO-014: nhận thiếu → nhập đủ + phiếu trả nháp đúng lô / hạn dùng (đóng góp)
// [2026-12-26 04:08 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * NT-KHO-014 — chuyển kho KHO → SHOP 8 lon không ghi lô: xuất hạn sớm trước L1 (hạn 2027-03-01) 5 + L2 (hạn 2027-06-01) 3.
 * SHOP nhận 4 → SHOP nhập đủ 8; phiếu trả nháp SHOP → KHO 4: L2 3 + L1 1 (lô xuất sau cùng trả trước), đúng hạn dùng.
 * Duyệt xuất + KHO nhận phiếu trả → SHOP còn 4 (L1), KHO được trả 4 đúng lô. Nhận thêm thiếu → lập thêm phiếu trả; bỏ nhận phiếu gốc khi
 * phiếu trả đã xuất → chặn.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let nguoiViTri: TestCtx;
let tenantId = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
const lots = async (branch: string) => Object.fromEntries((await sql<{ lot_no: string; q: string }>`
  SELECT l.lot_no, sum(m.qty)::text AS q FROM inventory_lot_moves m JOIN item_lots l ON l.id = m.lot_id JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tenantId} AND b.code = ${branch} AND m.sku = 'TR-SUA' GROUP BY l.lot_no HAVING sum(m.qty) <> 0`.execute(db)).rows.map((r) => [r.lot_no, Number(r.q)]));
type Line = { lineKey: string; sku: string; qty: number; lotNo?: string; expDate?: string };
type Doc = { id: string; docNo: string; status: string; totalReceived: number; lines: Line[]; returns: { id: string; docNo: string; status: string }[]; returnOf?: { id: string; docNo: string } };

beforeAll(async () => {
  ctx = await setupTenant();
  // [2026-12-24 04:56 PM kiennt] BL-04 — người lập không tự duyệt xuất phiếu nháp: người thứ hai duyệt (đóng góp)
  const nd = await call(ctx, 'POST', '/api/v1/users', { email: 'duyet.bl04@example.test', fullName: 'Người duyệt xuất', role: 'staff', password: 'DuyetXuat@12345' });
  expect((await ganViTri(ctx, String(nd.body.data.id), VI_TRI.keToanTruong)).status).toBeLessThan(300); // có quyền duyệt xuất
  nguoiViTri = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'duyet.bl04@example.test', password: 'DuyetXuat@12345' } })).json().data.token };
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

// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (ADR-0040 D048-8 = A1, chủ dự án chốt 19/12): nhận thiếu không còn tự lập phiếu trả — phần chưa nhận ở hàng đang chuyển
//   (receiving). Phiếu trả chỉ lập TAY cho hàng đã nhận gửi lại (POST …/return), lô lấy trong các lô đã vào kho nhận. Thay ba ca A2 cũ của NT-KHO-014.
describe('NT-KHO-014 — nhận thiếu theo A1, phiếu trả lập tay', () => {
  let goc: Doc & { pendingQty: number };
  let tra: Doc;
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('nhận 4/8 → SH nhập đúng 4 (L1, lô xuất trước), phiếu receiving còn chờ 4, không có phiếu trả', async () => {
    goc = ok<Doc & { pendingQty: number }>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'a', sku: 'TR-SUA', name: 'Sữa trả', unit: 'Lon', qty: 8 }] }));
    goc = ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 4 }], note: 'Thiếu 4 lon' }));
    expect(goc).toMatchObject({ status: 'receiving', totalReceived: 4, pendingQty: 4, returns: [] });
    expect(await lots('SH')).toEqual({ L1: 4 });
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('trả lại 1 lon đã nhận → phiếu trả nháp SH → TK lấy trong lô đã nhận (L1), nối về phiếu gốc; trả quá số đã nhận → chặn', async () => {
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/return`, { docDate: '2026-10-06', lines: [{ lineKey: 'a', qty: 5 }] })).status).toBe(400);
    const g = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/return`, { docDate: '2026-10-06', lines: [{ lineKey: 'a', qty: 1 }], note: 'Hộp móp' }));
    expect(g.returns).toHaveLength(1);
    tra = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${g.returns[0]!.id}`));
    expect(tra).toMatchObject({ status: 'draft', returnOf: { id: goc.id, docNo: goc.docNo } });
    expect(tra.lines.map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate])).toEqual([['a~1', 1, 'L1', '2027-03-01']]);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/return`, { docDate: '2026-10-06', lines: [{ lineKey: 'a', qty: 4 }] })).status).toBe(400); // còn 3
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('duyệt xuất + bên chuyển nhận phiếu trả → SH L1 3, TK L1 1; bỏ lần nhận của phiếu gốc khi phiếu trả đã xuất → chặn; nhận tiếp 4 → đủ', async () => {
    ok(await call(nguoiViTri, 'POST', `/api/v1/kho/transfers/${tra.id}/ship`, {}));
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${tra.id}/receive`, { receivedDate: '2026-10-07' }));
    expect(await lots('SH')).toEqual({ L1: 3 });
    expect(await lots('TK')).toEqual({ L1: 1 });
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/unreceive`, {})).status).toBe(409);
    const g = ok<Doc & { pendingQty: number }>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { receivedDate: '2026-10-08', note: 'Nhận phần còn lại' }));
    expect(g).toMatchObject({ status: 'received', totalReceived: 8, pendingQty: 0 });
    expect(await lots('SH')).toEqual({ L1: 4, L2: 3 });
  });
});
