// [2026-12-24 05:30 AM Nguyễn Văn Thủy] BL-10 — mục đích chuyển tiền; bảng vốn, giá vốn, chi phí, nghĩa vụ; phân bổ theo tỷ lệ có phiên bản: UAT53, UAT54, UAT55 (đóng góp)
/**
 * M11 (van-hanh-chuoi.md): bốn bản chất, bốn cột (FR53), phân bổ có phiên bản (FR54), chi phí chuỗi không cộng trùng (FR55).
 * Dữ liệu giả lập, tên chỉ để dễ đọc.
 *   T  chi nhánh HO, NA hai nhóm giá vốn khác nhau (khác đơn vị công nợ, chính sách mặc định).
 *   P  cơ cấu HO → CH1, CH2 (cửa hàng) để chạy phân bổ chi phí chung ACC11.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
let T: TestCtx;
let P: TestCtx;
let ktqt: TestCtx; // kế toán: lập (chạy) phân bổ
let ktt: TestCtx; // kế toán trưởng: duyệt
const PB = '/api/v1/ke-toan/phan-bo-chi-phi';

const ok = async (c: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status = 200) => {
  const r = await call(c, method, url, body);
  expect(r.status, `${method} ${url}: ${JSON.stringify(r.body)}`).toBe(status);
  return r.body.data;
};
const bonCot = (c: TestCtx) => ok(c, 'GET', '/api/v1/ke-toan/von-noi-bo?from=2026-11-01&to=2026-11-30');

beforeAll(async () => {
  T = await setupTenant();
  for (const [code, group] of [['HO', 'DV-HO'], ['NA', 'DV-NA']] as const) await ok(T, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, accountingUnitCode: group }, 201);
  await ok(T, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'HO', docDate: '2026-11-05', description: 'Chi phí quản lý tháng 11', lines: [{ debitAccount: '64278', creditAccount: '1111', amount: 1 * M }] }, 201);

  P = await setupTenant();
  const unit = (code: string, parentCode: string, levelLabel: string) => ok(P, 'POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel }, 201);
  await unit('HO', '', 'Công ty');
  await unit('CH1', 'HO', 'Cửa hàng');
  await unit('CH2', 'HO', 'Cửa hàng');
  await ok(P, 'PUT', '/api/v1/dimensions/cost_item/KM-VC', { name: 'Vận chuyển chung (nhà xe)', extra: { account: '64278', allocation: 'shared' } });
  // HO trả nhà xe một lần cho cả chuỗi
  await ok(P, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'HO', docDate: '2026-11-20', description: 'HO trả nhà xe tháng 11', lines: [{ debitAccount: '64278', creditAccount: '1111', amount: 1_200_000, costItem: 'KM-VC' }] }, 201);
  ktqt = await nguoiViTri(P, 'vitri-ke-toan-tong-hop');
  ktt = await nguoiViTri(P, 'vitri-ke-toan-truong');
}, 180_000);
afterAll(async () => { for (const c of [T, P]) await c?.app.close(); });

describe('BL-10 — mục đích chuyển tiền; bốn bản chất, bốn cột', () => {
  it('UAT53 Cấp vốn 50 triệu không làm đổi cột Chi phí kỳ; trả nợ 40 triệu chỉ ở cột nghĩa vụ.', async () => {
    const truoc = await bonCot(T);
    expect(truoc).toMatchObject({ capital: 0, goods: 0, expense: { recorded: 1 * M, eliminated: 0, external: 1 * M }, obligation: { settled: 0, offset: 0, open: 0 } });

    await ok(T, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: 'U53-CAP', docNo: 'U53-CAP', branchCode: 'HO', toBranchCode: 'NA', docDate: '2026-11-10', fromMethodCode: 'TM', toMethodCode: 'TM', status: 'received', totals: { total: 50 * M }, internalPurpose: 'funding' });
    const capVon = await bonCot(T);
    expect(capVon).toMatchObject({ capital: 50 * M, expense: truoc.expense, obligation: { settled: 0, open: 50 * M } });

    await ok(T, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: 'U53-TRA', docNo: 'U53-TRA', branchCode: 'NA', toBranchCode: 'HO', docDate: '2026-11-15', fromMethodCode: 'TM', toMethodCode: 'TM', status: 'received', totals: { total: 40 * M }, internalPurpose: 'settlement' });
    const traNo = await bonCot(T);
    expect(traNo).toMatchObject({ capital: 50 * M, goods: 0, expense: truoc.expense, obligation: { settled: 40 * M, offset: 0, open: 10 * M } });
    expect(traNo.docs.filter((d: any) => d.column === 'obligation').map((d: any) => [d.docNo, d.branchCode, d.amount])).toEqual([['U53-TRA', 'NA', 40 * M]]);
    expect(traNo.docs.filter((d: any) => d.column === 'capital').map((d: any) => [d.docNo, d.branchCode, d.amount])).toEqual([['U53-CAP', 'HO', 50 * M]]);
  });

  let run: { id: string; code: string };
  it('UAT54 1.200.000 theo 60/40 ra 720.000 và 480.000; tỷ lệ cộng khác 100 bị từ chối; người lập không tự duyệt.', async () => {
    const sai = await call(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', tyLe: { CH1: 60, CH2: 30 } });
    expect(sai.status, JSON.stringify(sai.body)).toBe(400);
    expect(JSON.stringify(sai.body)).toMatch(/cộng đúng 100% \(đang 90%\)/);

    const a = await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', tyLe: { CH1: 60, CH2: 40 } });
    const so = (r: any, shop: string) => r.dong.find((d: any) => d.shop === shop)?.amount;
    expect([a.code, so(a, 'CH1'), so(a, 'CH2')]).toEqual(['PB-2026-11-01', 720_000, 480_000]);

    // sửa tỷ lệ là lập bản mới, bản cũ giữ lại
    const b = await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', tyLe: { CH1: 70, CH2: 30 } });
    expect([b.code, so(b, 'CH1'), so(b, 'CH2')]).toEqual(['PB-2026-11-02', 840_000, 360_000]);
    run = await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', tyLe: { ch1: 60, ch2: 40 } });
    expect(run.code).toBe('PB-2026-11-03');
    const ds = (await ok(ktqt, 'GET', `${PB}?ky=2026-11`)).items.map((x: { code: string; status: string }) => `${x.code} ${x.status}`);
    expect(ds).toEqual(['PB-2026-11-03 draft', 'PB-2026-11-02 reversed', 'PB-2026-11-01 reversed']);

    await ok(ktqt, 'POST', `${PB}/gui-duyet`, { id: run.id });
    const tuDuyet = await call(ktqt, 'POST', `${PB}/duyet`, { id: run.id });
    expect(tuDuyet.status, JSON.stringify(tuDuyet.body)).toBe(403);
    await ok(ktt, 'POST', `${PB}/duyet`, { id: run.id });
    await ok(ktt, 'POST', `${PB}/ghi-so`, { id: run.id });
  });

  it('UAT55 Các đơn vị ghi 2.400.000, loại 1.200.000, chi phí bên ngoài còn 1.200.000.', async () => {
    expect(run?.id, 'cần UAT54 ghi sổ phân bổ trước').toBeTruthy();
    const r = await bonCot(ktt);
    expect(r.expense).toEqual({ recorded: 2_400_000, eliminated: 1_200_000, external: 1_200_000 });
    expect(r.capital).toBe(0);
  });
});
