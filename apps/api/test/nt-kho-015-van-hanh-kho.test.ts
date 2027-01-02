// [2026-12-10 kiennt] NGHIEM-THU — test phiếu NT-KHO-015: KHO12 Kiểm soát nội bộ — cận date, điều chuyển trong kỳ, lệch điều chuyển (đóng góp)
/**
 * Kho TK nhập 3 lô của mã VH-SUA: LA hạn hôm nay + 5 ngày (10 lon), LB hạn + 60 ngày (10 lon), LC đã hết hạn 2 ngày (2 lon).
 *  - Cận date (/api/v1/lots expWithin=30): có LA, LC; không có LB.
 *  - Hôm nay: P1 TK → SH 3 lon lô LA, nhận đủ; P2 2 lon lô LB, nhận 1 (thiếu 1 → phiếu trả nháp); P3 1 lon, bị từ chối.
 *    Ba ngày trước: P4 1 lon lô LB đã xuất, chưa nhận.
 *  - Điều chuyển trong kỳ (hôm nay): P1, P2, P3 và phiếu trả của P2; lô / hạn dùng đúng; SL nhận đúng.
 *  - Lệch: P2 nhận thiếu 1 kèm phiếu trả nháp; P3 từ chối; P4 đi đường 3 ngày (quaNgay 1), không hiện khi quaNgay 3.
 *  - Lọc chi nhánh khác → rỗng.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let today = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body).slice(0, 400)).toContain(r.status); return (r.body as { data: T }).data; };
const qs = (o: Record<string, string>) => `?${new URLSearchParams(o).toString()}`;
const cong = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
type Doc = { id: string; docNo: string; status: string; returns: { id: string; docNo: string; status: string }[] };
type Dong = { id: string; docNo: string; status: string; sku: string; qty: number; receivedQty: number | null; lots: { lotNo: string; expDate: string | null; qty: number }[]; returnOfId?: string };
type Lech = Dong & { kind: string; lech: number; days?: number; returns: { id: string; docNo: string; status: string; qty: number }[] };
const dong = (lineKey: string, qty: number, lot?: [string, string]) => ({ lineKey, sku: 'VH-SUA', name: 'Sữa vận hành', unit: 'Lon', qty, ...(lot ? { lotNo: lot[0], expDate: lot[1] } : {}) });
let p1: Doc; let p2: Doc; let p3: Doc; let p4: Doc;
let LA: [string, string]; let LB: [string, string];

beforeAll(async () => {
  ctx = await setupTenant();
  today = (await sql<{ d: string }>`SELECT current_date::text AS d`.execute(db)).rows[0]!.d;
  LA = ['LA', cong(today, 5)]; LB = ['LB', cong(today, 60)];
  for (const b of [{ code: 'TK', name: 'Kho tổng' }, { code: 'SH', name: 'Cửa hàng' }, { code: 'KH', name: 'Chi nhánh khác' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'TK-1', branchCode: 'TK', name: 'Kho hàng', isDefault: true }, { code: 'SH-1', branchCode: 'SH', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-VH1', branchCode: 'TK', docNo: 'NM-VH1', docDate: cong(today, -10), partner: { code: 'NCC-VH', name: 'NCC' },
    lines: [
      { lineKey: 'l1', sku: 'VH-SUA', name: 'Sữa vận hành', unit: 'Lon', qty: 10, lotNo: 'LA', expDate: LA[1], amountBeforeTax: 1_000_000, taxCode: 'V08', taxAmount: 0 },
      { lineKey: 'l2', sku: 'VH-SUA', name: 'Sữa vận hành', unit: 'Lon', qty: 10, lotNo: 'LB', expDate: LB[1], amountBeforeTax: 1_000_000, taxCode: 'V08', taxAmount: 0 },
      { lineKey: 'l3', sku: 'VH-SUA', name: 'Sữa vận hành', unit: 'Lon', qty: 2, lotNo: 'LC', expDate: cong(today, -2), amountBeforeTax: 200_000, taxCode: 'V08', taxAmount: 0 },
    ],
    totals: { beforeTax: 2_200_000, tax: 0, total: 2_200_000 },
  }));
  const lap = async (docDate: string, l: ReturnType<typeof dong>) => ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate, fromBranchCode: 'TK', toBranchCode: 'SH', lines: [l] }));
  p4 = await lap(cong(today, -3), dong('a', 1, LB));
  p1 = await lap(today, dong('a', 3, LA));
  ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p1.id}/receive`, { receivedDate: today }));
  p2 = await lap(today, dong('a', 2, LB));
  p2 = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${p2.id}/receive`, { receivedDate: today, lines: [{ lineKey: 'a', receivedQty: 1 }], note: 'Thiếu 1 lon' }));
  p3 = await lap(today, dong('a', 1, LA));
  ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p3.id}/reject`, { reason: 'Sai hàng' }));
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('NT-KHO-015 — Kiểm soát nội bộ (KHO12)', () => {
  it('cận date: lô còn ≤ 30 ngày và lô hết hạn còn tồn; lô còn 60 ngày không có', async () => {
    const ds = ok<{ lotNo: string; daysLeft: number; stock: number; branch: string }[]>(await call(ctx, 'GET', `/api/v1/lots${qs({ split: '1', stock: '1', expWithin: '30', branchCodes: 'TK' })}`));
    const m = Object.fromEntries(ds.filter((l) => l.stock > 0).map((l) => [l.lotNo, [l.daysLeft, l.stock]]));
    // LA: 10 − 3 (P1) − 1 (P3 từ chối → về lại) + 1 = 7; LC hết hạn 2.
    expect(m).toEqual({ LA: [5, 7], LC: [-2, 2] });
  });

  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8 = A1): p2 nhận 1/2 → receiving, không còn phiếu trả tự lập
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('điều chuyển trong kỳ (hôm nay): đủ phiếu, lô / hạn dùng đầu xuất, SL nhận; phiếu nhận một phần là receiving', async () => {
    const ds = ok<Dong[]>(await call(ctx, 'GET', `/api/v1/kho/van-hanh/dieu-chuyen${qs({ from: today, to: today, branchCodes: 'TK,SH' })}`));
    const by = (id: string) => ds.filter((d) => d.id === id);
    expect(by(p1.id)).toMatchObject([{ status: 'received', qty: 3, receivedQty: 3, lots: [{ lotNo: 'LA', expDate: LA[1], qty: 3 }] }]);
    expect(by(p2.id)).toMatchObject([{ status: 'receiving', qty: 2, receivedQty: 1, lots: [{ lotNo: 'LB', expDate: LB[1], qty: 2 }] }]);
    expect(by(p3.id)).toMatchObject([{ status: 'rejected', receivedQty: 0 }]);
    expect(ds.some((d) => d.id === p4.id)).toBe(false);
    expect(ds.filter((d) => d.returnOfId === p2.id)).toEqual([]);
    expect(ok<Dong[]>(await call(ctx, 'GET', `/api/v1/kho/van-hanh/dieu-chuyen${qs({ from: today, to: today, branchCodes: 'KH' })}`))).toEqual([]);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('lệch: nhận thiếu (phiếu receiving, lệch = số chưa nhận), từ chối, đi đường quá 1 ngày; quá 3 ngày thì không còn phiếu đi đường', async () => {
    const ds = ok<Lech[]>(await call(ctx, 'GET', `/api/v1/kho/van-hanh/lech${qs({ from: cong(today, -30), to: today, quaNgay: '1', branchCodes: 'TK,SH' })}`));
    const k = (kind: string) => ds.filter((d) => d.kind === kind);
    expect(k('thieu')).toMatchObject([{ id: p2.id, qty: 2, receivedQty: 1, lech: 1, returns: [] }]);
    expect(k('tu-choi')).toMatchObject([{ id: p3.id, lech: 1 }]);
    expect(k('treo')).toMatchObject([{ id: p4.id, lech: 1, days: 3, lots: [{ lotNo: 'LB' }] }]);
    const quaBa = ok<Lech[]>(await call(ctx, 'GET', `/api/v1/kho/van-hanh/lech${qs({ from: cong(today, -30), to: today, quaNgay: '3', branchCodes: 'TK,SH' })}`));
    expect(quaBa.some((d) => d.kind === 'treo')).toBe(false);
  });
});
