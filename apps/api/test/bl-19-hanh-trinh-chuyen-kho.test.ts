// [2026-12-20 11:00 PM Nguyễn Văn Thủy] BL-19 — hành trình phiếu chuyển kho: sinh ra nhau / cùng giao dịch; việc làm được có lý do (UAT47, UAT49) (đóng góp)
/**
 * BL-19 (lane 3):
 *  - UAT47: các bước của phiếu (xuất → nhận → biên bản → điều chỉnh giảm) nối nét liền "sinh ra"; lần tính giá vốn nối nét đứt "cùng giao dịch",
 *    tính lại giá vẫn là nét đứt, không thêm bước sinh ra.
 *  - UAT49: nhận quá số chờ, gửi trùng mã, đảo phiếu kỳ 11 đã khoá đều bị từ chối có lý do; màn việc làm được nói vì sao.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };
const doc = (b: Record<string, unknown>) => call(ctx, 'POST', '/api/v1/documents', b);
const muaVao = (key: string, date: string, qty: number, price: number, version?: number) => doc({
  docType: 'purchase', docKey: key, branchCode: 'K1', docNo: key, docDate: date, partner: { code: 'NCC-BL19', name: 'NCC thử' }, ...(version ? { version } : {}),
  lines: [{ lineKey: 'p', sku: 'SUA', name: 'Sữa thử', unit: 'Hộp', qty, amountBeforeTax: qty * price, taxCode: 'V08', taxAmount: 0 }],
  totals: { beforeTax: qty * price, tax: 0, total: qty * price },
});
const chuyen = async (date: string, qty: number) => ok<{ id: string; docNo: string }>(await call(ctx, 'POST', '/api/v1/kho/transfers', {
  docDate: date, fromBranchCode: 'K1', toBranchCode: 'S1', lines: [{ lineKey: 'a', sku: 'SUA', name: 'Sữa thử', unit: 'Hộp', qty }] }));
type HanhTrinh = { buoc: { key: string; loai: string; soCt: string; ghiChu: string; daHuy?: boolean }[]; noi: { tu: string; den: string; quanHe: string; viSao: string }[] };
const hanhTrinh = async (id: string) => ok<HanhTrinh>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}/hanh-trinh`));
const viec = async (id: string) => ok<{ ma: string; duoc: boolean; lyDo?: string; conCho?: number }[]>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}/viec`));

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['K1', 'S1']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [c, b] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: c, branchCode: b, name: c, isDefault: true }));
  ok(await muaVao('BL19-NM', '2026-10-01', 1000, 100_000));
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-19 hành trình phiếu chuyển kho', () => {


  // Cửa nạp lõi idempotent theo docKey + version: gửi lại cùng mã, cùng phiên bản mà nội dung khác trước đây trả "unchanged", không từ chối, không nói lý do.
  // [2026-12-24 02:26 PM Johnny Chu - Chu Hoàng Anh] L-233 — lõi đã sửa theo BIZCITY-DOCUMENT-v1 §7.3: từ chối 409 VERSION_CONTENT_MISMATCH; ca này đổi từ ghi hiện trạng [lỗ còn] sang khẳng định đã sửa
  it('UAT49 [đã sửa L-233] gửi trùng mã: cùng mã chứng từ, cùng phiên bản mà nội dung khác — lõi từ chối 409 có lý do, sổ giữ bản đầu', async () => {
    const leg = (qty: number) => doc({
      docType: 'transfer', leg: 'out', docKey: 'BL19-X-TRUNG', docNo: 'BL19-X-TRUNG', docDate: '2026-10-15', branchCode: 'K1', toBranchCode: 'S1', status: 'received',
      lines: [{ lineKey: 'l1', sku: 'SUA', qty, amount: 0 }], totals: { total: 0 },
    });
    ok(await leg(5));
    const lai = await leg(5);
    expect(lai.status, 'gửi lại y hệt: không ghi hai lần').toBeLessThan(300);
    const trung = await leg(7);
    // Không ghi đè (vẫn 5) và báo lý do.
    expect(trung.status).toBe(409);
    expect(trung.body.error?.details?.reason).toBe('VERSION_CONTENT_MISMATCH');
    const rs = ok<{ rows: any[] }>(await call(ctx, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-15&to=2026-10-15')).rows.filter((x) => x.docNo === 'BL19-X-TRUNG');
    expect(rs.map((x) => x.outQty)).toEqual([5]);
  });

  it('UAT49 đảo phiếu kỳ 11 đã khoá bị từ chối có lý do; việc làm được nói vì sao', async () => {
    const p = await chuyen('2026-11-10', 10);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-11-11', lines: [{ lineKey: 'a', receivedQty: 10 }], note: 'Nhận đủ' }));
    ok(await call(ctx, 'POST', '/api/v1/periods/locks', { year: 2026, month: 11 }));
    const huy = await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/cancel`, { reason: 'Đảo thử' });
    expect(huy.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(huy.body)).toMatch(/khoá|PERIOD_LOCKED/i);
    const v = await viec(p.id);
    expect(v.find((x) => x.ma === 'huy')).toMatchObject({ duoc: false, lyDo: expect.stringMatching(/Kỳ 11\/2026 của K1 đã khoá/) });
    expect(v.find((x) => x.ma === 'bo_nhan')).toMatchObject({ duoc: false, lyDo: expect.stringMatching(/11\/2026 của S1 đã khoá/) });
    // Phiếu vẫn còn nguyên: không bị đảo một nửa.
    expect(ok<{ status: string }>(await call(ctx, 'GET', `/api/v1/kho/transfers/${p.id}`)).status).toBe('received');
  });
});
