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
  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT47 tính lại giá nối nét đứt; các bước từ phiếu tới điều chỉnh của biên bản nối nét liền', async () => {
    const p = await chuyen('2026-10-05', 100);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 98 }], note: 'Nhận thiếu 2' }));
    const md = ok<any[]>(await call(ctx, 'GET', '/api/v1/posting/purposes')).find((x) => x.direction === 'decrease');
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/settle`, { date: '2026-10-07', note: 'Mất 2 hộp trên đường', lines: [{ lineKey: 'a', qty: 2, cause: 'transit_loss', purposeCode: md.code }] }));
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));

    const h = await hanhTrinh(p.id);
    const loai = (k: string) => h.buoc.find((b) => b.key === k)?.loai;
    expect(h.buoc.map((b) => b.loai)).toEqual(expect.arrayContaining(['phieu', 'xuat', 'nhan', 'bien_ban', 'dieu_chinh', 'gia_von']));
    // Nét liền: phiếu → xuất → nhận / biên bản → điều chỉnh. Không có nét liền nào chạm lần tính giá.
    const lien = h.noi.filter((n) => n.quanHe === 'sinh_ra').map((n) => `${loai(n.tu)}>${loai(n.den)}`).sort();
    expect(lien).toEqual(['bien_ban>dieu_chinh', 'phieu>xuat', 'xuat>bien_ban', 'xuat>nhan'].sort());
    const dut = h.noi.filter((n) => n.quanHe === 'cung_giao_dich');
    expect(dut.length).toBeGreaterThan(0);
    for (const n of dut) expect(loai(n.den), JSON.stringify(n)).toBe('gia_von');
    for (const n of h.noi.filter((x) => loai(x.den) === 'gia_von')) expect(n.quanHe).toBe('cung_giao_dich');

    // Tính lại giá (giá mua đổi → lần 2): vẫn nét đứt, không thêm bước sinh ra, lần tính ghi "lần 2".
    ok(await muaVao('BL19-NM', '2026-10-01', 1000, 105_000, 2));
    ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' }));
    const h2 = await hanhTrinh(p.id);
    const l2 = (k: string) => h2.buoc.find((b) => b.key === k)?.loai;
    expect(h2.noi.filter((n) => n.quanHe === 'sinh_ra').map((n) => `${l2(n.tu)}>${l2(n.den)}`).sort()).toEqual(lien);
    const gv = h2.buoc.filter((b) => b.loai === 'gia_von');
    expect(gv.length).toBe(h.buoc.filter((b) => b.loai === 'gia_von').length);
    expect(gv.some((b) => /lần 2/.test(b.ghiChu)), JSON.stringify(gv)).toBe(true);
    for (const n of h2.noi.filter((x) => l2(x.den) === 'gia_von')) expect(n.quanHe).toBe('cung_giao_dich');
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT49 nhận quá số chờ bị từ chối có lý do; việc làm được báo số còn chờ', async () => {
    const p = await chuyen('2026-10-10', 50);
    const r = await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-10-11', lines: [{ lineKey: 'a', receivedQty: 60 }], note: 'Nhận quá' });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body)).toMatch(/lớn hơn số còn chờ \(50\)/);
    expect((await viec(p.id)).find((x) => x.ma === 'nhan')).toMatchObject({ duoc: true, conCho: 50 });
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-10-11', lines: [{ lineKey: 'a', receivedQty: 50 }], note: 'Nhận đủ' }));
    const v = await viec(p.id);
    expect(v.find((x) => x.ma === 'nhan')).toMatchObject({ duoc: false, lyDo: expect.stringMatching(/Không còn số chờ/), conCho: 0 });
    expect(v.find((x) => x.ma === 'bien_ban')?.duoc).toBe(false);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-10-12', lines: [], note: 'Nhận lại' })).status).toBeGreaterThanOrEqual(400);
  });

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
