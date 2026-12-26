/**
 * [2026-12-15 05:30 PM kiennt] NT-DM-029 — khoản mục gắn một TK 641 / 642 + loại trực tiếp shop / chi phí chung; báo cáo chi phí chưa gắn đơn vị,
 * kế toán trưởng chấp nhận dòng có lý do; tổng theo đơn vị (docs/nghiem-thu/danh-muc/NT-DM-029-khoan-muc-truc-tiep-chi-phi-chung.md) (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';
import { closeDb } from '../src/db/client.js';

let ctx: TestCtx;
let kt: TestCtx;
let ktt: TestCtx;
const V = '/api/v1/ke-toan/chi-phi-chua-gan-don-vi';
const ok = async (c: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status = method === 'POST' && (url === '/api/v1/co-cau/units' || url === '/api/v1/vouchers') ? 201 : 200) => {
  const r = await call(c, method, url, body);
  expect(r.status, `${method} ${url}: ${JSON.stringify(r.body)}`).toBe(status);
  return r.body.data;
};
const phieu = (branchCode: string, debitAccount: string, amount: number, costItem?: string, docDate = '2026-11-20') =>
  ok(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode, docDate, description: `Chi phí ${branchCode}`, lines: [{ debitAccount, creditAccount: '1111', amount, ...(costItem ? { costItem } : {}) }] });

interface Dong { lineId: string; unit: string; account: string; costItem: string | null; amount: number; lyDo: string[]; chapNhan: { reason: string; by: string } | null }
const baoCao = async (c = ctx) => (await ok(c, 'GET', `${V}?ky=2026-11`)) as { dong: Dong[]; conLai: number; daChapNhan: number; lyDo: Record<string, string> };

beforeAll(async () => {
  ctx = await setupTenant();
  const unit = (code: string, parentCode: string, levelLabel: string) => ok(ctx, 'POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel });
  await unit('HO', '', 'Công ty');
  await unit('CN-BAC', 'HO', 'Chi nhánh');
  await unit('CN-NAM', 'HO', 'Chi nhánh');
  for (const c of ['BAC-01', 'BAC-02']) await unit(c, 'CN-BAC', 'Cửa hàng');
  await unit('NAM-01', 'CN-NAM', 'Cửa hàng');
  await unit('KHO-TONG', 'HO', 'Kho tổng');
  await unit('ONLINE', 'HO', 'Cửa hàng');
  await ok(ctx, 'POST', '/api/v1/hang-shop/gan', { codes: ['ONLINE'], noCostAllocation: true });
  kt = await nguoiViTri(ctx, 'vitri_ke_toan_tong_hop');
  ktt = await nguoiViTri(ctx, 'vitri_ke_toan_truong');
}, 120_000);
afterAll(async () => { await ctx.app.close(); await closeDb(); });

describe('NT-DM-029 khoản mục trực tiếp shop / chi phí chung', () => {
  it('ACC24: khai 6 khoản mục; chặn tài khoản ngoài 641 / 642, tài khoản tổng hợp, thiếu loại', async () => {
    const loi = async (extra: Record<string, unknown>, chu: RegExp) => {
      const r = await call(ctx, 'PUT', '/api/v1/dimensions/cost_item/KM-X', { name: 'Thử', extra });
      expect(r.status, JSON.stringify(r.body)).toBe(400);
      expect(r.body.error.message).toMatch(chu);
    };
    await loi({ account: '131', allocation: 'direct' }, /Khoản mục phân bổ chỉ gắn tài khoản 641 \/ 642/);
    await loi({ account: '64172' }, /Chọn Trực tiếp shop hoặc Chi phí chung/);
    await loi({ account: '6417', allocation: 'direct' }, /tài khoản tổng hợp/);
    await loi({ allocation: 'shared' }, /Chọn tài khoản chi phí 641 \/ 642/);
    await loi({ account: '64172', allocation: 'abc' }, /Trực tiếp shop hoặc Chi phí chung/);
    for (const [code, name, account, allocation] of [
      ['KM-THUE', 'Thuê cửa hàng', '64172', 'direct'], ['KM-LUONG-SHOP', 'Lương nhân viên shop', '64111', 'direct'], ['KM-DIEN', 'Điện nước shop', '64173', 'direct'],
      ['KM-MKT', 'Quảng cáo, sự kiện', '64183', 'shared'], ['KM-LUONG-QL', 'Lương bộ phận quản lý', '64211', 'shared'], ['KM-QL-KHAC', 'Chi phí quản lý khác', '64278', 'shared'],
    ]) await ok(ctx, 'PUT', `/api/v1/dimensions/cost_item/${code}`, { name, extra: { account, allocation } });
    // Khoản mục không gắn tài khoản vẫn khai được (dùng cho 627, 811…) — chốt #2
    await ok(ctx, 'PUT', '/api/v1/dimensions/cost_item/KM-SX', { name: 'Chi phí sản xuất', extra: {} });
    const ds = (await ok(ctx, 'GET', '/api/v1/dimensions/cost_item')) as { code: string; extra: { account?: string; allocation?: string } }[];
    expect(ds.filter((d) => d.extra.allocation === 'direct').map((d) => d.code).sort()).toEqual(['KM-DIEN', 'KM-LUONG-SHOP', 'KM-THUE']);
    expect(ds.find((d) => d.code === 'KM-MKT')?.extra).toMatchObject({ account: '64183', allocation: 'shared' });
  });

  it('chứng từ sai quy tắc hiện ở báo cáo "Chi phí chưa gắn đơn vị"; phiếu đúng không hiện; phiếu ngoài kỳ không hiện', async () => {
    await phieu('BAC-01', '64172', 30_000_000, 'KM-THUE');
    await phieu('CN-BAC', '64172', 25_000_000, 'KM-THUE'); // trực tiếp shop ở chi nhánh
    await phieu('CN-BAC', '64183', 12_000_000, 'KM-MKT');
    await phieu('HO', '64278', 8_000_000); // thiếu khoản mục
    await phieu('HO', '64278', 5_000_000, 'KM-THUE'); // khoản mục gắn 64172, dòng ghi 64278 (+ trực tiếp ở HO)
    await phieu('BAC-02', '64111', 18_000_000, 'KM-LUONG-SHOP');
    await phieu('NAM-01', '64173', 3_500_000, 'KM-DIEN');
    await phieu('HO', '64211', 120_000_000, 'KM-LUONG-QL');
    await phieu('CN-NAM', '64183', 9_000_000, 'KM-MKT');
    await phieu('ONLINE', '64172', 1_000_000, 'KM-THUE'); // cửa hàng không nhận phân bổ: vẫn là chi phí trực tiếp của nó (mục 7 #5)
    await phieu('KHO-TONG', '64173', 2_000_000, 'KM-DIEN'); // kho tổng không phải cửa hàng (mục 7 #4)
    await phieu('HO', '64278', 1_500_000, 'KM-SX'); // khoản mục chưa khai tài khoản / loại
    await phieu('HO', '64183', 4_000_000, undefined, '2026-10-28'); // ngoài kỳ
    const bc = await baoCao();
    const gon = bc.dong.map((d) => [d.unit, d.account, d.costItem, d.amount, d.lyDo]);
    expect(gon).toEqual([
      ['CN-BAC', '64172', 'KM-THUE', 25_000_000, ['truc-tiep-cap-tren']],
      ['HO', '64278', null, 8_000_000, ['thieu-khoan-muc']],
      ['HO', '64278', 'KM-THUE', 5_000_000, ['khong-khop-tk', 'truc-tiep-cap-tren']],
      ['KHO-TONG', '64173', 'KM-DIEN', 2_000_000, ['truc-tiep-cap-tren']],
      ['HO', '64278', 'KM-SX', 1_500_000, ['chua-phan-loai']],
    ]);
    expect(bc.conLai).toBe(5);
    expect(bc.lyDo['truc-tiep-cap-tren']).toBe('Khoản mục trực tiếp shop ở đơn vị không phải cửa hàng');
  });

  it('kế toán thường không chấp nhận được; kế toán trưởng chấp nhận có lý do, bỏ chấp nhận được', async () => {
    const dong = (await baoCao()).dong.find((d) => d.unit === 'CN-BAC')!;
    const r = await call(kt, 'POST', `${V}/chap-nhan`, { lineIds: [dong.lineId], reason: 'x' });
    expect(r.status).toBe(403);
    const thieu = await call(ktt, 'POST', `${V}/chap-nhan`, { lineIds: [dong.lineId], reason: ' ' });
    expect(thieu.status).toBe(400);
    await ok(ktt, 'POST', `${V}/chap-nhan`, { lineIds: [dong.lineId], reason: 'Thuê văn phòng chi nhánh tạm ghi KM-THUE' });
    const bc = await baoCao(kt);
    expect(bc.dong.find((d) => d.unit === 'CN-BAC')).toMatchObject({ lyDo: ['truc-tiep-cap-tren'], chapNhan: { reason: 'Thuê văn phòng chi nhánh tạm ghi KM-THUE' } });
    expect(bc).toMatchObject({ conLai: 4, daChapNhan: 1 });
    // dòng không phải Nợ 641 / 642 thì không nhận
    expect((await call(ktt, 'POST', `${V}/chap-nhan`, { lineIds: ['999999999'], reason: 'x' })).status).toBe(400);
    const others = (await baoCao()).dong.filter((d) => !d.chapNhan).map((d) => d.lineId);
    await ok(ktt, 'POST', `${V}/chap-nhan`, { lineIds: others, reason: 'Chứng từ cũ, sẽ sửa kỳ sau' });
    expect((await baoCao()).conLai).toBe(0);
    await ok(ktt, 'POST', `${V}/bo-chap-nhan`, { lineIds: others });
    expect((await baoCao()).conLai).toBe(4);
  });

  it('tổng theo đơn vị: trực tiếp shop / chi phí chung / chưa phân loại', async () => {
    const r = (await ok(kt, 'GET', '/api/v1/ke-toan/chi-phi-theo-don-vi?ky=2026-11')) as { tong: { unit: string; direct: number; shared: number; none: number }[] };
    const t = Object.fromEntries(r.tong.map((x) => [x.unit, [x.direct, x.shared, x.none]]));
    expect(t).toEqual({
      'BAC-01': [30_000_000, 0, 0], 'BAC-02': [18_000_000, 0, 0], 'NAM-01': [3_500_000, 0, 0], 'ONLINE': [1_000_000, 0, 0], 'KHO-TONG': [2_000_000, 0, 0],
      'CN-BAC': [25_000_000, 12_000_000, 0], 'CN-NAM': [0, 9_000_000, 0], 'HO': [5_000_000, 120_000_000, 9_500_000],
    });
  });
});
