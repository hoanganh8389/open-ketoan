// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — test UAT71: phiếu nhận hàng chuyển kho lưu dở nhớ phiên bản gốc; gốc đổi (phần thiếu đã lập biên bản) thì ghi bị từ chối,
//   nêu chỗ đã đổi, không sinh lần nhận, không sinh sự việc kế toán (đóng góp)
/**
 * Dữ liệu giả. Giao 10 thùng một mã từ kho tổng sang cửa hàng.
 *   Lần 1 nhận 6 (còn chờ 4). Lan mở hộp nhận, lưu dở "nhận 2" với phiên bản gốc lúc đó (`rev`).
 *   Kế toán lập biên bản phần thiếu 2 (bên xuất giao thiếu) → phiếu đổi, `rev` đổi.
 *   Lan bấm ghi với `expectedRev` cũ → 409, câu báo nêu dòng đã đổi; số lần nhận, sự việc kế toán, phát sinh kho không đổi.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
type Doc = { id: string; status: string; rev?: string; pendingQty: number; receipts: { n: number; kind: string }[] };
/** Đếm những thứ một lần nhận sinh ra: sự việc kế toán, phát sinh kho của đơn vị. */
const dem = async () => {
  const ev = await sql<{ n: string }>`SELECT count(*)::text AS n FROM accounting_events WHERE tenant_id = ${tid}::bigint`.execute(db);
  const mv = await sql<{ n: string }>`SELECT count(*)::text AS n FROM inventory_movements WHERE tenant_id = ${tid}::bigint`.execute(db);
  return { suViec: Number(ev.rows[0]?.n ?? 0), phatSinhKho: Number(mv.rows[0]?.n ?? 0) };
};

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'K24', name: 'Kho tổng 24' }, { code: 'S24', name: 'Cửa hàng 24' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'K24-1', branchCode: 'K24', name: 'Kho hàng', isDefault: true }, { code: 'S24-1', branchCode: 'S24', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-24', branchCode: 'K24', docNo: 'NM-24', docDate: '2026-10-01', partner: { code: 'NCC-24', name: 'NCC' },
    lines: [{ lineKey: 'p1', sku: 'BL24-THUNG', name: 'Thùng sữa 24', unit: 'Thùng', qty: 10, amountBeforeTax: 5_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 5_000_000, tax: 0, total: 5_000_000 },
  }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-24 — chứng từ gốc đã đổi thì dừng lại (UAT71, FR71)', () => {
  let id = '';
  let revLuuDo = '';

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT71 phiếu chuyển kho có phiên bản gốc (rev); lần nhận / biên bản làm rev đổi', async () => {
    id = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'K24', toBranchCode: 'S24', lines: [{ lineKey: 'a', sku: 'BL24-THUNG', name: 'Thùng sữa 24', unit: 'Thùng', qty: 10 }] })).id;
    const r0 = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}`));
    expect(typeof r0.rev).toBe('string');
    const r1 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 6 }], note: 'Xe 1' }));
    expect(r1).toMatchObject({ status: 'receiving', pendingQty: 4 });
    expect(r1.rev).not.toBe(r0.rev);
    // Lan mở hộp nhận và lưu dở "nhận 2": giữ rev lúc đó.
    revLuuDo = r1.rev!;
    const lai = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}`));
    expect(lai.rev).toBe(revLuuDo); // đọc lại không đổi gì thì rev giữ nguyên
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT71 phần thiếu được lập biên bản trong lúc phiếu còn dở: ghi với rev cũ bị từ chối, nêu chỗ khác, không sinh lần nhận / sự việc', async () => {
    const bb = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/settle`, { date: '2026-10-07', note: 'Kho tổng xếp thiếu 2 thùng', lines: [{ lineKey: 'a', qty: 2, cause: 'sender_short' }] }));
    expect(bb.rev).not.toBe(revLuuDo);
    const truoc = await dem();
    const r = await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-08', lines: [{ lineKey: 'a', receivedQty: 2 }], note: 'Lan nhận 2', expectedRev: revLuuDo });
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    const err = (r.body as { error: { code: string; message: string; details?: { changes?: { lineKey: string; sku: string }[] } } }).error;
    expect(err.code).toBe('CONFLICT');
    expect(err.message).toContain('BL24-THUNG'); // nêu dòng đã đổi
    expect(err.message).toMatch(/biên bản/i);
    expect(err.details?.changes?.map((c) => c.lineKey)).toEqual(['a']);
    expect(await dem()).toEqual(truoc);
    const sau = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}`));
    expect(sau.receipts.map((x) => x.kind)).toEqual(['receipt', 'settle']); // không có lần nhận thứ ba
    expect(sau.pendingQty).toBe(2);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT71 mở lại với rev mới nhất thì ghi được; không gửi expectedRev vẫn ghi như cũ (tương thích)', async () => {
    const cur = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}`));
    const r = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-08', lines: [{ lineKey: 'a', receivedQty: 1 }], note: 'Lan nhận 1', expectedRev: cur.rev }));
    expect(r).toMatchObject({ status: 'receiving', pendingQty: 1 });
    const r2 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-09', lines: [{ lineKey: 'a', receivedQty: 1 }], note: 'Nhận nốt' }));
    expect(r2).toMatchObject({ status: 'received', pendingQty: 0 });
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT71 bản đồ lỗi hộp nhận: nhận quá số còn chờ → VALIDATION_ERROR; người không có quyền nhận → FORBIDDEN; không ghi gì', async () => {
    const id2 = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'K24', toBranchCode: 'S24', lines: [{ lineKey: 'a', sku: 'BL24-THUNG', name: 'Thùng sữa 24', unit: 'Thùng', qty: 1 }] })).id;
    const truoc = await dem();
    const qua = await call(ctx, 'POST', `/api/v1/kho/transfers/${id2}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 5 }] });
    expect([qua.status, (qua.body as { error: { code: string } }).error.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect((await call(ctx, 'POST', '/api/v1/users', { email: 'xem-bl24k@ketoan.local', fullName: 'Chỉ xem', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    const dn = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'xem-bl24k@ketoan.local', password: 'Pass@12345' } });
    const xem = { ...ctx, token: dn.json().data.token as string };
    const cam = await call(xem, 'POST', `/api/v1/kho/transfers/${id2}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 1 }] });
    expect([cam.status, (cam.body as { error: { code: string } }).error.code]).toEqual([403, 'FORBIDDEN']);
    expect(await dem()).toEqual(truoc);
  });
});
