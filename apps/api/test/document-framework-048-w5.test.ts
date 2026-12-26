// [2026-12-19 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14 test màn W5: HT18 sự việc + nơi nhận + phiên bản ghim, HH01 giá trị đang chờ, API cặp đơn vị
// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-048 S048-14 (W5) — phần máy chủ của các màn. Dữ liệu giả lập.
 *   1  HH01: nhận 98 / 100 → giá trị đang chờ null khi chưa tính giá vốn (không ghi 0), sau khi tính = 2 × đơn giá; nhận đủ → 0
 *   2  HT18: lọc nơi nhận ở danh sách và hành trình; chi tiết phiếu chuyển có đủ sự việc kế toán của mọi lần nhận
 *   3  HT18: liên kết settles trả phiên bản đã ghim và phiên bản hiện hành
 *   4  TC02: cặp đơn vị hạch toán khớp / lệch, số đọc thẳng từ hàm đối soát
 *   5  hàm thuần giaTriCho: làm tròn, nhận thừa, không có đầu xuất
 *   6  quyền: người bị giới hạn chi nhánh không đọc được số liệu cặp đơn vị, HH01 vẫn đọc trong phạm vi
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { giaTriCho } from '../src/phan-he/kho/stock-transfers.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
let id = '';
const ok = <T = Record<string, unknown>>(r: { status: number; body: { data?: unknown } }): T => { expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); return r.body.data as T; };
type Row = { docNo: string; pendingQty: number; pendingValue: number | null };
const hh01 = async (q = '') => ok<{ rows: Row[]; totals: { pendingLines: number; pendingValue: number; pendingUnvalued: number } }>(await call(ctx, 'GET', `/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31${q}`));

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const b of [{ code: 'KW5', name: 'Kho tổng W5' }, { code: 'SW5', name: 'Cửa hàng W5' }, { code: 'HN-A', name: 'Chi nhánh Hà Nội', accountingUnitCode: 'DV-HN' }, { code: 'HCM-B', name: 'Chi nhánh Hồ Chí Minh', accountingUnitCode: 'DV-HCM' }]) ok(await call(ctx, 'POST', '/api/v1/branches', b));
  for (const w of [{ code: 'KW5-1', branchCode: 'KW5', name: 'Kho hàng', isDefault: true }, { code: 'SW5-1', branchCode: 'SW5', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-W5', branchCode: 'KW5', docNo: 'NM-W5', docDate: '2026-10-01', partner: { code: 'NCC-W5', name: 'NCC' },
    lines: [{ lineKey: 'p1', sku: 'W5-SUA', name: 'Sữa W5', unit: 'Lon', qty: 100, amountBeforeTax: 10_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 10_000_000, tax: 0, total: 10_000_000 },
  }));
  id = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'KW5', toBranchCode: 'SW5', lines: [{ lineKey: 'a', sku: 'W5-SUA', name: 'Sữa W5', unit: 'Lon', qty: 100 }] })).id;
  ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 60 }], note: 'Xe 1' }));
  ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-07', lines: [{ lineKey: 'a', receivedQty: 38 }], note: 'Xe 2, thiếu 2' }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('S048-14 — HH01 giá trị đang chờ', () => {
  it('chưa tính giá vốn → để trống và đếm riêng, không cộng thành 0 đồng', async () => {
    const d = await hh01('&status=pending');
    expect(d.rows).toEqual([expect.objectContaining({ pendingQty: 2, pendingValue: null })]);
    expect(d.totals).toMatchObject({ pendingLines: 1, pendingValue: 0, pendingUnvalued: 1 });
  });
  it('tính giá vốn tháng → 2 × 100.000', async () => {
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));
    const d = await hh01('&status=pending');
    expect(d.rows).toEqual([expect.objectContaining({ pendingQty: 2, pendingValue: 200_000 })]);
    expect(d.totals).toMatchObject({ pendingValue: 200_000, pendingUnvalued: 0 });
  });
  it('hàm thuần: làm tròn tới xu, nhận đủ / nhận thừa / thiếu đầu xuất = 0, chưa có giá vốn = null', () => {
    expect(giaTriCho(3, 100, 1, 0)).toBe(33.33);
    expect(giaTriCho(5, 500, 0, 0)).toBe(0);
    expect(giaTriCho(5, 500, -1, 0)).toBe(0);
    expect(giaTriCho(0, 0, 0, 0)).toBe(0);
    expect(giaTriCho(5, 500, 2, 1)).toBeNull();
  });
});

describe('S048-14 — HT18', () => {
  it('lọc nơi nhận: danh sách và hành trình', async () => {
    const list = async (code: string) => ok<{ items: { docRef: string }[] }>(await call(ctx, 'GET', `/api/v1/business-documents?docType=inventory.transfer&toBranchCode=${code}`)).items.map((x) => x.docRef);
    expect(await list('SW5')).toEqual([`kho.transfer:${id}`]);
    expect(await list('KW5')).toEqual([]);
    expect(ok<{ seeds: string[] }>(await call(ctx, 'GET', '/api/v1/business-documents/journey?docType=inventory.transfer&toBranchCode=SW5')).seeds).toEqual([`kho.transfer:${id}`]);
  });
  it('chi tiết phiếu chuyển: đầu xuất và cả hai lần nhận, mở được bút toán theo id', async () => {
    const d = ok<{ events: { id: string; docKey: string; status: string; leg: string | null }[]; pinned: unknown[] }>(await call(ctx, 'GET', `/api/v1/business-documents/detail?docRef=kho.transfer:${id}`));
    expect(d.events.map((e) => e.leg)).toEqual(['out', 'in', 'in']);
    expect(d.events.map((e) => e.docKey).sort()).toEqual([`erp:ck:${id}:in`, `erp:ck:${id}:in:2`, `erp:ck:${id}:out`]);
    expect(d.pinned).toEqual([]);
    expect(ok<{ docKey: string }>(await call(ctx, 'GET', `/api/v1/documents/${d.events[0]!.id}`)).docKey).toBe(d.events[0]!.docKey);
  });
  it('liên kết đã ghim: trả phiên bản lúc nối và phiên bản hiện hành', async () => {
    // Nối khi phiếu nhập ở phiên bản 1; trigger 0258 ghim phiên bản, nơi nối không điền.
    await sql`INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by) VALUES (${tid}::bigint, ${`kho.transfer:${id}`}, 'ledger.event:NM-W5', 'adjusts', 'test')`.execute(db);
    const d = ok<{ pinned: unknown[] }>(await call(ctx, 'GET', `/api/v1/business-documents/detail?docRef=kho.transfer:${id}`));
    expect(d.pinned).toEqual([{ to: 'ledger.event:NM-W5', role: 'adjusts', version: 1, current: 1 }]);
  });
});

describe('S048-14 — TC02 cặp đơn vị hạch toán', () => {
  const chuyen = async (key: string, total: number, over: Record<string, unknown> = {}) => ok(await call(ctx, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: key, docNo: key, branchCode: 'HN-A', toBranchCode: 'HCM-B', docDate: '2026-11-02', fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total }, ...over }));
  const cap = async (to: string) => ok<{ rows: unknown[]; totals: unknown }>(await call(ctx, 'GET', `/api/v1/reports/internal-pairs?to=${to}`));
  it('khớp còn phải thanh toán, rồi một phía chưa nhận → lệch đúng số tiền; trước ngày phát sinh thì trống', async () => {
    await chuyen('W5-1', 40_000_000);
    expect(await cap('2026-11-30')).toMatchObject({ rows: [{ unitCode: 'DV-HCM', counterUnitCode: 'DV-HN', balance: -40_000_000, counterBalance: 40_000_000, diff: 0, state: 'matched_open' }], totals: { mismatched: 0, mismatchAmount: 0, open: 1 } });
    await chuyen('W5-2', 25_000_000, { status: 'sent' });
    expect(await cap('2026-11-30')).toMatchObject({ rows: [{ diff: 25_000_000, state: 'mismatch' }], totals: { mismatched: 1, mismatchAmount: 25_000_000, open: 0 } });
    expect((await cap('2026-11-01')).rows).toEqual([]);
  });
  it('thiếu ngày → 400', async () => {
    expect((await call(ctx, 'GET', '/api/v1/reports/internal-pairs')).status).toBe(400);
  });
});

describe('S048-14 — phạm vi chi nhánh', () => {
  it('người chỉ làm ở SW5: cặp đơn vị → 403, HH01 chỉ thấy phiếu của mình', async () => {
    const email = 'w5-cn@ketoan.local', password = 'W5cn@12345';
    const u = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Kế toán SW5', role: 'staff', password }));
    const sw5 = ok<{ id: string; code: string }[]>(await call(ctx, 'GET', '/api/v1/branches')).find((b) => b.code === 'SW5')!;
    ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: String(sw5.id) }, reason: 'Thử phạm vi', confirmPassword: 'Test@123' }));
    // xem toàn đơn vị (như vai chính Người xem cũ): Kiểm soát nội bộ; ghi chỉ ở SW5 (Kế toán tổng hợp tại SW5)
    ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'tenant' }, reason: 'Thử phạm vi', confirmPassword: 'Test@123' }));
    const token = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password } })).json().data.token as string;
    const nguoi = { ...ctx, token };
    expect((await call(nguoi, 'GET', '/api/v1/reports/internal-pairs?to=2026-11-30')).status).toBe(200); // chưa bật giới hạn
    ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn' }));
    expect((await call(nguoi, 'GET', '/api/v1/reports/internal-pairs?to=2026-11-30')).status).toBe(403);
    expect(ok<{ rows: unknown[] }>(await call(nguoi, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31')).rows).toHaveLength(1);
    expect((await call(nguoi, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31&branchCodes=HN-A')).status).toBe(403);
  });
});
