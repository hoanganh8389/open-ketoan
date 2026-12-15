// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kiểm thử kế hoạch giá trị hợp đồng (tháng / quý, sửa tay), tiến độ, nhập hàng loạt hợp đồng từ Excel (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Kế hoạch: chia đều theo tháng (kỳ lẻ ngày nhận ít hơn, tổng đúng giá trị), theo quý, sửa tay một kỳ → phần còn lại chia đều kỳ khác,
 *   sửa tay vượt giá trị, hiệu lực sai; kế hoạch đến ngày (kỳ đang chạy tính theo ngày); đánh giá Chậm / Đúng / Vượt / Chưa đến kỳ.
 *   Nhập Excel: kiểm thử không ghi; thiếu NCC / ngày sai / số âm / trùng số trong tệp / NCC theo MST; ghi thật chỉ giữ dòng đúng, dòng mới là Nháp;
 *   cập nhật: ô trống giữ nguyên; cách nhập "Thêm mới" không ghi đè.
 *   Tiến độ (API): kế hoạch năm, kế hoạch đến ngày, chia theo đơn vị theo tỷ lệ phân bổ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { danhGiaTienDo, keHoachDenNgay, keHoachHopDong, kyTrongHieuLuc } from '@bizcity/mua-hang-domain';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const tong = (xs: { keHoach: number }[]) => xs.reduce((s, k) => s + k.keHoach, 0);

describe('Kế hoạch giá trị hợp đồng (thuần)', () => {
  it('TH1: cả năm theo tháng — 12 kỳ, tháng 31 ngày nhiều hơn tháng 2, tổng đúng 1,2 tỷ', () => {
    const kh = keHoachHopDong(1_200_000_000, '2026-01-01', '2026-12-31', 'month');
    expect(kh).toHaveLength(12);
    expect(kh[0]!.nhan).toBe('T1/2026');
    expect(kh[0]!.keHoach).toBeGreaterThan(kh[1]!.keHoach);
    expect(tong(kh)).toBe(1_200_000_000);
  });

  it('TH2: hiệu lực lẻ ngày 15/03 – 14/09 theo quý — Q1 chỉ 17 ngày, Q3 cắt đến 14/09', () => {
    const ky = kyTrongHieuLuc('2026-03-15', '2026-09-14', 'quarter');
    expect(ky.map((k) => k.ky)).toEqual(['2026-Q1', '2026-Q2', '2026-Q3']);
    expect(ky[0]).toMatchObject({ tu: '2026-03-15', den: '2026-03-31' });
    expect(ky[2]).toMatchObject({ tu: '2026-07-01', den: '2026-09-14' });
    const kh = keHoachHopDong(184_000_000, '2026-03-15', '2026-09-14', 'quarter');
    expect(tong(kh)).toBe(184_000_000);
    expect(kh[0]!.keHoach).toBe(17_000_000); // 184 ngày → 1 triệu / ngày
  });

  it('TH3: sửa tay tháng 12 = 300 triệu → 11 tháng còn lại chia đều 900 triệu, đánh dấu kỳ sửa tay', () => {
    const kh = keHoachHopDong(1_200_000_000, '2026-01-01', '2026-12-31', 'month', { '2026-12': 300_000_000 });
    expect(kh.at(-1)).toMatchObject({ keHoach: 300_000_000, suaTay: true });
    expect(tong(kh.slice(0, 11))).toBe(900_000_000);
    expect(kh.filter((k) => k.suaTay)).toHaveLength(1);
  });

  it('TH4: sửa tay vượt giá trị → các kỳ khác về 0 (không âm), tổng lệch để giao diện báo', () => {
    const kh = keHoachHopDong(100_000_000, '2026-01-01', '2026-03-31', 'month', { '2026-01': 150_000_000 });
    expect(kh.map((k) => k.keHoach)).toEqual([150_000_000, 0, 0]);
  });

  it('TH5: hiệu lực sai (đến < từ) hoặc thiếu ngày → không có kỳ', () => {
    expect(keHoachHopDong(1_000_000, '2026-05-01', '2026-04-01', 'month')).toEqual([]);
    expect(keHoachHopDong(1_000_000, '', '2026-04-01', 'month')).toEqual([]);
  });

  it('TH6: kế hoạch đến 15/02 = cả tháng 1 + 15/28 tháng 2', () => {
    const kh = keHoachHopDong(59_000_000, '2026-01-01', '2026-02-28', 'month'); // 59 ngày → 1 triệu / ngày
    expect(keHoachDenNgay(kh, '2026-02-15')).toBe(46_000_000);
    expect(keHoachDenNgay(kh, '2025-12-31')).toBe(0);
    expect(keHoachDenNgay(kh, '2026-12-31')).toBe(59_000_000);
  });

  it('TH7: đánh giá — 85% Chậm, 100% Đúng tiến độ, 115% Vượt, chưa đến kỳ khi kế hoạch = 0', () => {
    expect(danhGiaTienDo(100, 85)).toEqual({ pct: 85, muc: 'cham' });
    expect(danhGiaTienDo(100, 100).muc).toBe('dung');
    expect(danhGiaTienDo(100, 90).muc).toBe('dung');
    expect(danhGiaTienDo(100, 115).muc).toBe('vuot');
    expect(danhGiaTienDo(0, 50)).toEqual({ pct: null, muc: 'chua-den' });
  });
});

type Kq = { created: number; updated: number; failed: number; rows: { row: number; code: string; action: string; errors: string[] }[] };
type Td = { code: string; keHoachNam: number; keHoachDen: number; thucHien: number; muc: string; ky: { ky: string; keHoach: number }[]; donVi: { branchCode: string; tyLe: number | null; keHoachDen: number | null }[] };

describe('Nhập hàng loạt hợp đồng + tiến độ (API)', () => {
  let t: TestCtx;
  let ncc = '', mst = '';
  beforeAll(async () => {
    t = await setupTenant();
    const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#', mode: 'contract' });
    expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(200);
    const p = await db.selectFrom('partners').select(['code', 'tax_code']).where('tenant_id', '=', (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id).where('kind', '=', 'supplier').where('tax_code', 'is not', null).where('tax_code', '<>', '').executeTakeFirstOrThrow();
    ncc = p.code; mst = String(p.tax_code);
  }, 120_000);
  afterAll(async () => { await t.app.close(); });
  const nhap = (rows: Record<string, string>[], dryRun: boolean, mode = 'both') => call<{ data: Kq }>(t, 'POST', '/api/v1/purchase/contracts/import', { dryRun, mode, rows: rows.map((r, i) => ({ row: i + 2, ...r })) });

  it('TN1: kiểm thử báo đúng dòng lỗi, KHÔNG ghi gì', async () => {
    const r = await nhap([
      { code: 'KH-01', partnerCode: ncc, signedDate: '01/01/2026', startDate: '01/01/2026', endDate: '31/12/2026', value: '1.200.000.000', planMode: 'Tháng' },
      { code: 'KH-02', signedDate: '01/01/2026', startDate: '01/01/2026' },
      { code: 'KH-03', partnerCode: ncc, startDate: '31/02/2026' },
      { code: 'KH-04', partnerCode: ncc, signedDate: '01/01/2026', startDate: '01/01/2026', value: '-5' },
      { code: 'KH-01', partnerCode: ncc, signedDate: '01/01/2026', startDate: '01/01/2026' },
      { code: 'KH-05', partnerCode: 'KHONG-CO-NCC', signedDate: '01/01/2026', startDate: '01/01/2026' },
      { code: 'KH-06', partnerCode: ncc, signedDate: '01/01/2026', startDate: '01/01/2026', planMode: 'Năm' },
      { code: 'KH-07', partnerCode: ncc, startDate: '01/01/2026' },
    ], true);
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    const k = r.body.data;
    expect(k).toMatchObject({ created: 1, failed: 7 });
    const loi = (row: number) => k.rows.find((x) => x.row === row)!.errors.join(' ');
    expect(loi(3)).toMatch(/nhà cung cấp/i);
    expect(loi(4)).toMatch(/ngày "31\/02\/2026"/);
    expect(loi(5)).toMatch(/không âm/);
    expect(loi(6)).toMatch(/trùng dòng 2/);
    expect(loi(7)).toMatch(/không có trong danh mục/);
    expect(loi(8)).toMatch(/Tháng hoặc Quý/);
    expect(loi(9)).toBe('Thiếu ngày ký'); // form bắt buộc ngày ký — nhập Excel cùng quy tắc
    const ds = (await call<{ data: { code: string }[] }>(t, 'GET', '/api/v1/purchase/contracts')).body.data;
    expect(ds.some((c) => c.code === 'KH-01')).toBe(false);
  });

  it('TN2: ghi thật — dòng đúng thành hợp đồng Nháp, NCC ghi bằng MST vẫn nhận, dòng lỗi bỏ qua', async () => {
    const r = await nhap([
      { code: 'KH-01', partnerCode: ncc, signedDate: '2026-01-01', startDate: '2026-01-01', endDate: '2026-12-31', value: '1200000000', planMode: 'Tháng', autoRenew: 'Có', renewNoticeDays: '45' },
      { code: 'KH-02', partnerCode: mst, signedDate: '01/01/2026', startDate: '01/01/2026', endDate: '31/12/2026', value: '400000000', planMode: 'Quý', status: 'Đang hiệu lực' },
      { code: 'KH 03', partnerCode: ncc, signedDate: '01/01/2026', startDate: '01/01/2026' },
    ], false);
    expect(r.body.data, JSON.stringify(r.body).slice(0, 400)).toMatchObject({ created: 2, failed: 1 });
    expect(r.body.data.rows[2]!.errors.join(' ')).toMatch(/dấu cách/);
    const ds = (await call<{ data: { code: string; status: string; partnerCode: string; planMode: string; autoRenew: boolean; renewNoticeDays: number }[] }>(t, 'GET', '/api/v1/purchase/contracts')).body.data;
    expect(ds.find((c) => c.code === 'KH-01')).toMatchObject({ status: 'draft', partnerCode: ncc, planMode: 'month', autoRenew: true, renewNoticeDays: 45 });
    expect(ds.find((c) => c.code === 'KH-02')).toMatchObject({ status: 'active', planMode: 'quarter', partnerCode: ncc });
  });

  it('TN3: cập nhật — ô trống giữ nguyên; cách "Thêm mới" không ghi đè hợp đồng đã có', async () => {
    const u = await nhap([{ code: 'KH-01', value: '1500000000' }], false);
    expect(u.body.data).toMatchObject({ updated: 1, failed: 0 });
    const c = (await call<{ data: { code: string; value: number; partnerCode: string; endDate: string; autoRenew: boolean }[] }>(t, 'GET', '/api/v1/purchase/contracts')).body.data.find((x) => x.code === 'KH-01')!;
    expect(c).toMatchObject({ value: 1_500_000_000, partnerCode: ncc, endDate: '2026-12-31', autoRenew: true });
    const m = await nhap([{ code: 'KH-01', value: '1' }], false, 'create');
    expect(m.body.data.rows[0]!.errors.join(' ')).toMatch(/đã có/);
  });

  it('TN4: tiến độ đến 30/06 — kế hoạch năm 400 triệu theo quý, kế hoạch đến nay = Q1 + Q2 (gần nửa năm), chưa nhập → Chậm', async () => {
    const r = await call<{ data: Td[] }>(t, 'GET', '/api/v1/purchase/contract-progress?from=2026-01-01&to=2026-06-30');
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const x = r.body.data.find((c) => c.code === 'KH-02')!;
    expect(x.keHoachNam).toBe(400_000_000);
    expect(x.ky.map((k) => k.ky)).toEqual(['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4']);
    expect(x.keHoachDen).toBe(x.ky[0]!.keHoach + x.ky[1]!.keHoach);
    expect(x.keHoachDen).toBeGreaterThan(195_000_000); expect(x.keHoachDen).toBeLessThan(200_000_000); // 181/365 năm
    expect(x).toMatchObject({ thucHien: 0, muc: 'cham' });
    // Hợp đồng nháp (KH-01) không vào tiến độ.
    expect(r.body.data.some((c) => c.code === 'KH-01')).toBe(false);
  });

  it('TN5: ghi kỳ sửa tay trên form (Q4 = 250 triệu) → lưu, tiến độ dùng số mới; mã kỳ sai bị từ chối', async () => {
    const c = (await call<{ data: Record<string, unknown>[] }>(t, 'GET', '/api/v1/purchase/contracts')).body.data.find((x) => x.code === 'KH-02')!;
    const { code: _c, ...body } = c;
    const gui = (planValues: Record<string, number>) => call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'KH-02', isNew: false, contract: { ...body, planMode: 'quarter', planValues } });
    const sai = await gui({ '2026-Q5': 1 });
    expect(sai.status).toBe(400);
    expect(JSON.stringify(sai.body)).toMatch(/planValues/);
    const r = await gui({ '2026-Q4': 250_000_000 });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const x = (await call<{ data: Td[] }>(t, 'GET', '/api/v1/purchase/contract-progress?from=2026-01-01&to=2026-06-30&contractCode=KH-02')).body.data[0]!;
    expect(x.ky[3]!.keHoach).toBe(250_000_000);
    expect(x.keHoachNam).toBe(400_000_000);
    expect(x.ky[0]!.keHoach + x.ky[1]!.keHoach + x.ky[2]!.keHoach).toBe(150_000_000);
  });
});
