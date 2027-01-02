// [2026-12-27 08:06 PM Johnny Chu - Chu Hoàng Anh] BL-19 — KT03-C01 (TRUONG-THANH-ERP: "nhận đồng thời hai phiên" NOT_TESTED): hai phiên cùng bấm Nhận một phiếu chuyển kho,
//   tổng nhận không vượt số đã xuất; lần vượt bị từ chối có lý do (UAT49, FR49). Lane 1 làm thay lane 3 theo lệnh chủ 27/12. Dữ liệu giả lập.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };
const chuyen = async (date: string, qty: number) => ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/kho/transfers', {
  docDate: date, fromBranchCode: 'K1', toBranchCode: 'S1', lines: [{ lineKey: 'a', sku: 'SUA', name: 'Sữa thử', unit: 'Hộp', qty }] }));
const nhan = (id: string, qty: number, note: string) => call(ctx, 'POST', `/api/v1/kho/transfers/${id}/receive`, { receivedDate: '2026-10-21', lines: [{ lineKey: 'a', receivedQty: qty }], note });
const conCho = async (id: string) => ok<{ ma: string; conCho?: number }[]>(await call(ctx, 'GET', `/api/v1/kho/transfers/${id}/viec`)).find((x) => x.ma === 'nhan')?.conCho;

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['K1', 'S1']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [c, b] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: c, branchCode: b, name: c, isDefault: true }));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'BL19-DT-NM', branchCode: 'K1', docNo: 'BL19-DT-NM', docDate: '2026-10-01', partner: { code: 'NCC-BL19DT', name: 'NCC thử' },
    lines: [{ lineKey: 'p', sku: 'SUA', name: 'Sữa thử', unit: 'Hộp', qty: 500, amountBeforeTax: 50_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 50_000_000, tax: 0, total: 50_000_000 },
  }));
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-19 — nhận đồng thời hai phiên (KT03-C01)', () => {
  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT49 hai phiên cùng nhận 30 trên phiếu chờ 50: đúng một lần được, lần kia bị từ chối có lý do; còn chờ 20', async () => {
    const p = await chuyen('2026-10-20', 50);
    const kq = await Promise.all([nhan(p.id, 30, 'Phiên A'), nhan(p.id, 30, 'Phiên B')]);
    const duoc = kq.filter((r) => r.status < 300), tuChoi = kq.filter((r) => r.status >= 400);
    expect(duoc, JSON.stringify(kq.map((r) => [r.status, r.body]))).toHaveLength(1);
    expect(tuChoi).toHaveLength(1);
    expect(JSON.stringify(tuChoi[0]!.body)).toMatch(/còn chờ/);
    expect(await conCho(p.id)).toBe(20);
  });

  // [2027-01-02 04:10 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu, thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (test mới ck-2dau-duyet-nhan-phieu-bu) (đóng góp)
  it.skip('UAT49 hai phiên cùng nhận 25 trên phiếu chờ 50: cả hai được, không nhận đôi, còn chờ 0', async () => {
    const p = await chuyen('2026-10-20', 50);
    const kq = await Promise.all([nhan(p.id, 25, 'Phiên A'), nhan(p.id, 25, 'Phiên B')]);
    for (const r of kq) expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(await conCho(p.id)).toBe(0);
    expect((await nhan(p.id, 1, 'Nhận thêm')).status).toBeGreaterThanOrEqual(400);
  });
});
