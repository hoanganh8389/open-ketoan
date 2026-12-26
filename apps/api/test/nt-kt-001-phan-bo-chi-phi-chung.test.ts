/**
 * [2026-12-15 04:30 PM kiennt] NT-KT-001 — hàm thuần chia chi phí chung theo trọng số hạng: số mục 6.1, 6.2, 6.5, 6.6 và mục 7 #1, #2, #5, #13
 * (docs/nghiem-thu/ke-toan/NT-KT-001-phan-bo-chi-phi-chung-xuong-shop.md) (đóng góp)
 */
import { describe, expect, it } from 'vitest';
import { bienDongVuotNguong, chiaTheoTrongSo, tinhPhanBo, tongTheoShop, type DonViChup, type NguonChiPhi } from '../src/phan-he/ke-toan/phan-bo-tinh.js';

const W: Record<string, number> = { THUONG: 1, PLUS: 1.5, PREMIUM: 2 };
const dv = (code: string, parentCode: string | null, laShop = false, tierCode: string | null = null, extra: Partial<DonViChup> = {}): DonViChup =>
  ({ code, name: code, parentCode, laShop, nhanPhanBo: laShop, tierCode, tierName: tierCode, weight: tierCode ? W[tierCode]! : 1, ...extra });

/** Cơ cấu NT-DM-023 mục 5 (bỏ BAC-08). */
function coCau(over: Record<string, Partial<DonViChup>> = {}): DonViChup[] {
  const hang: Record<string, string> = {
    'BAC-01': 'THUONG', 'BAC-02': 'THUONG', 'BAC-03': 'THUONG', 'BAC-04': 'THUONG', 'BAC-05': 'PLUS', 'BAC-06': 'PLUS', 'BAC-07': 'PREMIUM',
    'NAM-01': 'THUONG', 'NAM-02': 'THUONG', 'NAM-03': 'THUONG', 'NAM-04': 'PLUS', 'NAM-05': 'PREMIUM', 'NAM-06': 'PREMIUM',
  };
  return [
    dv('HO', null), dv('CN-BAC', 'HO'), dv('CN-NAM', 'HO'), dv('KHO-TONG', 'HO'),
    dv('ONLINE', 'HO', true, null, { nhanPhanBo: false }),
    ...Object.entries(hang).map(([c, h]) => dv(c, c.startsWith('BAC') ? 'CN-BAC' : 'CN-NAM', true, h, over[c])),
  ];
}
const NGUON: NguonChiPhi[] = [
  { unit: 'CN-BAC', account: '64183', costItem: 'KM-MKT', amount: 90_000_000 },
  { unit: 'CN-NAM', account: '64183', costItem: 'KM-MKT', amount: 68_000_000 },
  { unit: 'HO', account: '64211', costItem: 'KM-LUONG-QL', amount: 300_000_000 },
  { unit: 'HO', account: '64278', costItem: 'KM-QL-KHAC', amount: 50_000_000 },
  { unit: 'BAC-01', account: '64172', costItem: 'KM-THUE', amount: 30_000_000 },
];
const so = (r: ReturnType<typeof tinhPhanBo>, source: string, account: string, shop: string) =>
  r.dong.find((d) => d.source === source && d.account === account && d.shop === shop)?.amount;

describe('NT-KT-001 hàm chia chi phí chung', () => {
  it('tình huống A: chi phí chuẩn, số từng shop, làm tròn dồn BAC-07, tổng 508.000.000', () => {
    const r = tinhPhanBo({ units: coCau(), nguon: NGUON, soNgayKy: 30 });
    expect(r.canhBao).toEqual([]);
    // 6.1
    const chuan = (s: string, a: string) => r.dong.find((d) => d.source === s && d.account === a)!;
    expect(chuan('CN-BAC', '64183')).toMatchObject({ totalWeight: 9, standard: 10_000_000 });
    expect(chuan('CN-NAM', '64183')).toMatchObject({ totalWeight: 8.5, standard: 8_000_000 });
    expect(chuan('HO', '64211')).toMatchObject({ totalWeight: 17.5, standard: 17_142_857.14 });
    expect(chuan('HO', '64278')).toMatchObject({ totalWeight: 17.5, standard: 2_857_142.86 });
    // 6.2
    expect(so(r, 'CN-BAC', '64183', 'BAC-01')).toBe(10_000_000);
    expect(so(r, 'CN-BAC', '64183', 'BAC-05')).toBe(15_000_000);
    expect(so(r, 'CN-BAC', '64183', 'BAC-07')).toBe(20_000_000);
    expect(so(r, 'CN-NAM', '64183', 'NAM-04')).toBe(12_000_000);
    expect(so(r, 'CN-NAM', '64183', 'NAM-05')).toBe(16_000_000);
    expect(so(r, 'HO', '64211', 'BAC-01')).toBe(17_142_857);
    expect(so(r, 'HO', '64211', 'NAM-04')).toBe(25_714_286);
    expect(so(r, 'HO', '64211', 'NAM-05')).toBe(34_285_714);
    expect(so(r, 'HO', '64211', 'BAC-07')).toBe(34_285_715);
    expect(r.dong.find((d) => d.source === 'HO' && d.account === '64211' && d.shop === 'BAC-07')!.rounding).toBe(1);
    expect(so(r, 'HO', '64278', 'BAC-01')).toBe(2_857_143);
    expect(so(r, 'HO', '64278', 'BAC-05')).toBe(4_285_714);
    expect(so(r, 'HO', '64278', 'NAM-06')).toBe(5_714_286);
    expect(so(r, 'HO', '64278', 'BAC-07')).toBe(5_714_285);
    // chi phí trực tiếp của BAC-01 không chia; KHO-TONG, ONLINE không nhận
    expect(r.boQua).toEqual([expect.objectContaining({ unit: 'BAC-01', lyDo: 'Chi phí của chính shop, không chia' })]);
    expect(r.dong.some((d) => d.shop === 'ONLINE' || d.shop === 'KHO-TONG')).toBe(false);
    // tổng
    const tong = tongTheoShop(r.dong);
    expect([...tong.values()].reduce((s, x) => s + x, 0)).toBe(508_000_000);
    expect(tong.get('BAC-01')).toBe(30_000_000);
    expect(tong.get('BAC-07')).toBe(60_000_000);
    expect(tong.get('NAM-05')).toBe(56_000_000);
    for (const [a, t] of [['64211', 300_000_000], ['64278', 50_000_000]] as const) {
      expect(r.dong.filter((d) => d.account === a).reduce((s, d) => s + d.amount, 0)).toBe(t);
    }
  });

  it('tình huống C: BAC-06 mở 21/11 (10 / 30 ngày) → trọng số 0,5; HO 350.000.000 dồn +2 vào BAC-07', () => {
    const units = coCau({ 'BAC-06': { soNgay: 10 } });
    const r = tinhPhanBo({ units, nguon: [NGUON[0]!, { unit: 'HO', account: '64211', costItem: 'KM-LUONG-QL', amount: 350_000_000 }], soNgayKy: 30 });
    expect(r.dong.find((d) => d.source === 'CN-BAC')).toMatchObject({ totalWeight: 8, standard: 11_250_000 });
    expect(so(r, 'CN-BAC', '64183', 'BAC-01')).toBe(11_250_000);
    expect(so(r, 'CN-BAC', '64183', 'BAC-05')).toBe(16_875_000);
    expect(so(r, 'CN-BAC', '64183', 'BAC-06')).toBe(5_625_000);
    expect(so(r, 'CN-BAC', '64183', 'BAC-07')).toBe(22_500_000);
    expect(r.dong.find((d) => d.shop === 'BAC-06')!.weightEff).toBe(0.5);
    expect(r.dong.find((d) => d.source === 'HO')!.totalWeight).toBe(16.5);
    expect(so(r, 'HO', '64211', 'BAC-01')).toBe(21_212_121);
    expect(so(r, 'HO', '64211', 'BAC-05')).toBe(31_818_182);
    expect(so(r, 'HO', '64211', 'BAC-06')).toBe(10_606_061);
    expect(so(r, 'HO', '64211', 'NAM-05')).toBe(42_424_242);
    expect(so(r, 'HO', '64211', 'BAC-07')).toBe(42_424_244);
    expect(r.dong.filter((d) => d.source === 'HO').reduce((s, d) => s + d.amount, 0)).toBe(350_000_000);
  });

  it('tình huống B: CN-NAM 70.000.000 → NAM-05 nhận +1', () => {
    const r = tinhPhanBo({ units: coCau(), nguon: [{ unit: 'CN-NAM', account: '64183', costItem: 'KM-MKT', amount: 70_000_000 }], soNgayKy: 30 });
    expect(so(r, 'CN-NAM', '64183', 'NAM-01')).toBe(8_235_294);
    expect(so(r, 'CN-NAM', '64183', 'NAM-04')).toBe(12_352_941);
    expect(so(r, 'CN-NAM', '64183', 'NAM-05')).toBe(16_470_589);
    expect(so(r, 'CN-NAM', '64183', 'NAM-06')).toBe(16_470_588);
  });

  it('mục 7 #1: chi nhánh không còn shop → chia ở HO, dòng Có giữ ở chi nhánh, có cảnh báo', () => {
    const units = [...coCau(), dv('CN-TRUNG', 'HO'), dv('TRUNG-01', 'CN-TRUNG', true, 'THUONG', { soNgay: 0 })];
    const r = tinhPhanBo({ units, nguon: [{ unit: 'CN-TRUNG', account: '64183', costItem: 'KM-MKT', amount: 5_000_000 }], soNgayKy: 30 });
    expect(r.canhBao).toEqual(['CN-TRUNG không còn shop nhận phân bổ trong kỳ — chi phí chung chia ở HO']);
    expect(r.dong.every((d) => d.source === 'CN-TRUNG' && d.chiaTai === 'HO')).toBe(true);
    expect(r.dong).toHaveLength(13);
    expect(r.dong.reduce((s, d) => s + d.amount, 0)).toBe(5_000_000);
  });

  it('mục 7 #2: chi nhánh nhiều cấp — mỗi cấp chia cho toàn bộ shop thuộc cấp đó', () => {
    const units = [dv('HO', null), dv('MB', 'HO'), dv('HN', 'MB'), dv('HP', 'MB'), dv('HN-1', 'HN', true, 'THUONG'), dv('HN-2', 'HN', true, 'PREMIUM'), dv('HP-1', 'HP', true, 'THUONG')];
    const r = tinhPhanBo({ units, nguon: [{ unit: 'MB', account: '64183', costItem: null, amount: 4_000_000 }, { unit: 'HN', account: '64183', costItem: null, amount: 3_000_000 }], soNgayKy: 30 });
    expect(so(r, 'MB', '64183', 'HN-1')).toBe(1_000_000);
    expect(so(r, 'MB', '64183', 'HN-2')).toBe(2_000_000);
    expect(so(r, 'MB', '64183', 'HP-1')).toBe(1_000_000);
    expect(so(r, 'HN', '64183', 'HN-1')).toBe(1_000_000);
    expect(so(r, 'HN', '64183', 'HN-2')).toBe(2_000_000);
    expect(so(r, 'HN', '64183', 'HP-1')).toBeUndefined();
  });

  it('mục 7 #13: không có shop nào nhận → cảnh báo, bỏ qua nguồn', () => {
    const r = tinhPhanBo({ units: [dv('HO', null), dv('CN', 'HO')], nguon: [{ unit: 'CN', account: '64183', costItem: null, amount: 1_000 }], soNgayKy: 30 });
    expect(r.dong).toEqual([]);
    expect(r.canhBao).toContain('Toàn chuỗi không có shop nào nhận phân bổ');
    expect(r.boQua[0]).toMatchObject({ unit: 'CN', lyDo: 'Không có shop nào nhận phân bổ' });
  });

  it('chia có số lẻ xu: tổng vẫn đúng đến xu, chênh dồn vào dòng trọng số lớn nhất', () => {
    const r = chiaTheoTrongSo(100.5, [{ key: 'A', weight: 1 }, { key: 'B', weight: 1 }, { key: 'C', weight: 1 }]);
    expect(r.amounts.reduce((s, x) => s + x, 0)).toBeCloseTo(100.5, 2);
    expect(r.target).toBe(0);
  });

  it('biến động vượt ngưỡng: so tổng nhận với kỳ trước, kỳ trước 0 không xét, ngưỡng 0 = tắt', () => {
    const truoc = new Map([['A', 100], ['B', 100], ['C', 0]]);
    const nay = new Map([['A', 121], ['B', 119], ['C', 50]]);
    expect(bienDongVuotNguong(nay, truoc, 20)).toEqual([{ shop: 'A', truoc: 100, nay: 121, pct: 21 }]);
    expect(bienDongVuotNguong(nay, truoc, 0)).toEqual([]);
  });
});

/* ------------------------------------------------------------------ chạy thật trên sổ (tình huống A, B, D, mục 7) */

import { afterAll, beforeAll } from 'vitest';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';
import { closeDb } from '../src/db/client.js';

let ctx: TestCtx;
let ktqt: TestCtx; // kế toán quản trị: chạy
let ktt: TestCtx; // kế toán trưởng: duyệt, ghi sổ
const P = '/api/v1/ke-toan/phan-bo-chi-phi';
const ok = async (c: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status = method === 'POST' && url === '/api/v1/co-cau/units' ? 201 : 200) => {
  const r = await call(c, method, url, body);
  expect(r.status, `${method} ${url}: ${JSON.stringify(r.body)}`).toBe(status);
  return r.body.data;
};
const loi = async (c: TestCtx, url: string, body: unknown, status: number, chu: RegExp) => {
  const r = await call(c, 'POST', url, body);
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  expect(JSON.stringify(r.body)).toMatch(chu);
};
const phieu = (branchCode: string, debitAccount: string, amount: number, costItem?: string, docDate = '2026-11-20', creditAccount = '1111') =>
  ok(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode, docDate, description: `Chi phí ${branchCode} ${debitAccount}`, lines: [{ debitAccount, creditAccount, amount, ...(costItem ? { costItem } : {}) }] }, 201);
/** Số dư Nợ − Có của tài khoản đầu `tk` ở đơn vị chịu chi phí (dims.costUnit, không có thì đơn vị của bút toán), kỳ 11/2026. */
async function soDu(unit: string, tk: string) {
  const { db } = await import('../src/db/client.js');
  const { sql } = await import('kysely');
  // Bút toán đảo của lõi không chép chiều phân tích: cặp phân bổ đã đảo (gốc + đảo) bỏ khỏi phép đo theo đơn vị chịu chi phí.
  const r = await sql<{ s: string }>`SELECT COALESCE(SUM(l.debit - l.credit), 0) AS s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id JOIN tenants t ON t.id = l.tenant_id
    WHERE NOT (e.doc_type = 'cost_allocation' AND (e.status = 'reversed' OR e.is_reversal)) AND t.code = ${ctx.tenantCode} AND COALESCE(l.dims->>'costUnit', b.code) = ${unit} AND l.account_code LIKE ${`${tk}%`} AND l.posting_date BETWEEN '2026-11-01' AND '2026-11-30'`.execute(db);
  return Number(r.rows[0]!.s);
}

beforeAll(async () => {
  ctx = await setupTenant();
  const unit = (code: string, parentCode: string, levelLabel: string) => ok(ctx, 'POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel });
  await unit('HO', '', 'Công ty');
  await unit('CN-BAC', 'HO', 'Chi nhánh');
  await unit('CN-NAM', 'HO', 'Chi nhánh');
  for (let i = 1; i <= 7; i++) await unit(`BAC-0${i}`, 'CN-BAC', 'Cửa hàng');
  for (let i = 1; i <= 6; i++) await unit(`NAM-0${i}`, 'CN-NAM', 'Cửa hàng');
  await unit('KHO-TONG', 'HO', 'Kho tổng');
  await unit('ONLINE', 'HO', 'Cửa hàng');
  await ok(ctx, 'POST', '/api/v1/hang-shop/gan', { codes: ['ONLINE'], noCostAllocation: true });
  await ok(ctx, 'PUT', '/api/v1/hang-shop/THUONG', { name: 'Thường', weight: 1, sortOrder: 1 });
  await ok(ctx, 'PUT', '/api/v1/hang-shop/PLUS', { name: 'Plus', weight: 1.5, sortOrder: 2 });
  await ok(ctx, 'PUT', '/api/v1/hang-shop/PREMIUM', { name: 'Premium', weight: 2, sortOrder: 3 });
  await ok(ctx, 'POST', '/api/v1/hang-shop/gan', { codes: ['BAC-01', 'BAC-02', 'BAC-03', 'BAC-04', 'NAM-01', 'NAM-02', 'NAM-03'], tierCode: 'THUONG' });
  await ok(ctx, 'POST', '/api/v1/hang-shop/gan', { codes: ['BAC-05', 'BAC-06', 'NAM-04'], tierCode: 'PLUS' });
  await ok(ctx, 'POST', '/api/v1/hang-shop/gan', { codes: ['BAC-07', 'NAM-05', 'NAM-06'], tierCode: 'PREMIUM' });
  for (const [code, name, account, allocation] of [
    ['KM-THUE', 'Thuê cửa hàng', '64172', 'direct'], ['KM-LUONG-SHOP', 'Lương nhân viên shop', '64111', 'direct'], ['KM-DIEN', 'Điện nước shop', '64173', 'direct'],
    ['KM-MKT', 'Quảng cáo, sự kiện', '64183', 'shared'], ['KM-LUONG-QL', 'Lương bộ phận quản lý', '64211', 'shared'], ['KM-QL-KHAC', 'Chi phí quản lý khác', '64278', 'shared'],
  ]) await ok(ctx, 'PUT', `/api/v1/dimensions/cost_item/${code}`, { name, extra: { account, allocation } });
  // Số liệu mục 5
  await phieu('CN-BAC', '64183', 90_000_000, 'KM-MKT');
  await phieu('CN-NAM', '64183', 68_000_000, 'KM-MKT');
  await phieu('HO', '64211', 300_000_000, 'KM-LUONG-QL');
  await phieu('HO', '64278', 50_000_000, 'KM-QL-KHAC');
  await phieu('BAC-01', '64172', 30_000_000, 'KM-THUE');
  await ok(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'BAC-01', docDate: '2026-11-25', description: 'Doanh thu, giá vốn BAC-01', lines: [
    { debitAccount: '1111', creditAccount: '51111', amount: 500_000_000 }, { debitAccount: '6321', creditAccount: '1561', amount: 380_000_000 }] }, 201);
  ktqt = await nguoiViTri(ctx, 'vitri_ke_toan_tong_hop');
  ktt = await nguoiViTri(ctx, 'vitri_ke_toan_truong');
}, 120_000);
afterAll(async () => { await ctx.app.close(); await closeDb(); });

interface ChiTiet { id: string; code: string; status: string; total: number; canhBao: string[]; hachToan: { entryId: string; docNo: string; isReversal: boolean; status: string; account: string; unit: string | null; debit: number; credit: number }[]; chungTuNguon: { entryId: string; docNo: string; postingDate: string; unit: string; account: string; costItem: string | null; amount: number; chiaTai: string | null; khongChia: string | null }[]; bienDong: { shop: string; pct: number; giaiTrinh: string }[]; dong: { source: string; shop: string; account: string; amount: number; tuHo: boolean; chiNhanh: string }[] }

describe('NT-KT-001 chạy phân bổ trên sổ', () => {
  let a: ChiTiet;
  it('A1. chạy thử: số mục 6.2, không có bút toán nào trong sổ', async () => {
    a = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    expect(a).toMatchObject({ code: 'PB-2026-11-01', status: 'draft', total: 508_000_000, canhBao: [], bienDong: [] });
    const so = (source: string, account: string, shop: string) => a.dong.find((d) => d.source === source && d.account === account && d.shop === shop)?.amount;
    expect(so('HO', '64211', 'BAC-07')).toBe(34_285_715);
    expect(so('HO', '64278', 'BAC-07')).toBe(5_714_285);
    expect(so('CN-NAM', '64183', 'NAM-05')).toBe(16_000_000);
    expect(a.dong.some((d) => d.shop === 'ONLINE')).toBe(false);
    expect(await soDu('HO', '642')).toBe(350_000_000);
    // [2026-12-16 11:00 AM kiennt] NT-KT-001 — thẻ Nguồn chi phí: từng chứng từ tạo nên số nguồn, chia ở đâu / vì sao không chia (đóng góp)
    expect(a.chungTuNguon.map((c) => [c.unit, c.account, c.costItem, c.amount, c.chiaTai, c.khongChia])).toEqual([
      ['CN-BAC', '64183', 'KM-MKT', 90_000_000, 'CN-BAC', null], ['CN-NAM', '64183', 'KM-MKT', 68_000_000, 'CN-NAM', null],
      ['HO', '64211', 'KM-LUONG-QL', 300_000_000, 'HO', null], ['HO', '64278', 'KM-QL-KHAC', 50_000_000, 'HO', null],
    ]);
    expect(a.chungTuNguon.every((c) => /^\d+$/.test(c.entryId) && c.docNo && c.postingDate === '2026-11-20')).toBe(true);
  });

  it('A2. gửi duyệt; người chạy không duyệt được; KTT duyệt, ghi sổ: chi phí CN / HO về 0, shop nhận đủ', async () => {
    await ok(ktqt, 'POST', `${P}/gui-duyet`, { id: a.id });
    await loi(ktqt, `${P}/duyet`, { id: a.id }, 403, /./);
    await ok(ktt, 'POST', `${P}/duyet`, { id: a.id });
    const g = await ok(ktt, 'POST', `${P}/ghi-so`, { id: a.id });
    expect(g.docKeys).toHaveLength(3);
    // chứng từ thuộc đơn vị nguồn: số dư 641 / 642 của nguồn về 0
    expect(await soDu('CN-BAC', '641')).toBe(0);
    expect(await soDu('CN-NAM', '641')).toBe(0);
    expect(await soDu('HO', '642')).toBe(0);
    expect(await soDu('BAC-07', '642')).toBe(40_000_000);
    expect(await soDu('BAC-01', '641')).toBe(40_000_000);
    const ct: ChiTiet = await ok(ktt, 'GET', `${P}/${a.id}`);
    expect(ct).toMatchObject({ status: 'posted', canhBao: [] });
    // [2026-12-16 02:30 PM kiennt] thẻ Hạch toán: đủ dòng bút toán của 3 chứng từ, Nợ = Có, dòng Có ở đơn vị nguồn (đóng góp)
    expect(new Set(ct.hachToan.map((h) => h.docNo))).toEqual(new Set(['PB-2026-11-01/CN-BAC', 'PB-2026-11-01/CN-NAM', 'PB-2026-11-01/HO']));
    expect(ct.hachToan.every((h) => h.status === 'posted' && !h.isReversal)).toBe(true);
    expect(ct.hachToan.reduce((s, h) => s + h.debit, 0)).toBeCloseTo(ct.hachToan.reduce((s, h) => s + h.credit, 0), 2);
    expect(ct.hachToan.find((h) => h.docNo === 'PB-2026-11-01/HO' && h.account === '64211' && h.credit > 0)).toMatchObject({ unit: 'HO', credit: 300_000_000 });
    // dòng Nợ mang đơn vị chịu chi phí ở chiều phân tích
    const { db } = await import('../src/db/client.js');
    const { sql } = await import('kysely');
    const dims = (await sql<{ dims: Record<string, string>; debit: string; credit: string }>`SELECT l.dims, l.debit, l.credit FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN tenants t ON t.id = l.tenant_id
      WHERE t.code = ${ctx.tenantCode} AND e.doc_type = 'cost_allocation' AND l.account_code = '64211' AND NOT e.is_reversal`.execute(db)).rows;
    expect(dims).toHaveLength(14);
    expect(dims.find((d) => d.dims.costUnit === 'BAC-07' && Number(d.debit) > 0)).toMatchObject({ dims: { costItem: 'KM-LUONG-QL', allocationRun: 'PB-2026-11-01' }, debit: '34285715.00' });
    expect(dims.find((d) => d.dims.costUnit === 'HO')).toMatchObject({ credit: '300000000.00' });
  });

  it('A3. báo cáo: P&L BAC-01 lãi thuần 60.000.000; chi nhánh Bắc nhận 90 + 180 triệu; theo hạng', async () => {
    const bc = await ok(ktt, 'GET', `${P}/bao-cao?ky=2026-11`);
    expect(bc.run.code).toBe('PB-2026-11-01');
    expect(bc.plShop.find((p: { code: string }) => p.code === 'BAC-01')).toMatchObject({ doanhThu: 500_000_000, giaVon: 380_000_000, laiGop: 120_000_000, chiPhiTrucTiep: 30_000_000, laiDongGop: 90_000_000, nhanTuChiNhanh: 10_000_000, nhanTuHo: 20_000_000, laiThuan: 60_000_000 });
    expect(bc.plChiNhanh.find((p: { code: string }) => p.code === 'CN-BAC')).toMatchObject({ soShop: 7, nhanTuChiNhanh: 90_000_000, nhanTuHo: 180_000_000 });
    // xếp theo trọng số hạng (Thường → Plus → Premium), không theo mã
    expect(bc.theoHang).toEqual([
      { tierCode: 'THUONG', tierName: 'Thường', weight: 1, soShop: 7, tong: 204_000_000, binhQuan: 29_142_857 },
      { tierCode: 'PLUS', tierName: 'Plus', weight: 1.5, soShop: 3, tong: 132_000_000, binhQuan: 44_000_000 },
      { tierCode: 'PREMIUM', tierName: 'Premium', weight: 2, soShop: 3, tong: 172_000_000, binhQuan: 57_333_333 },
    ]);
  });

  it('mục 7 #8: kỳ đã có lần chạy đang ghi sổ thì không chạy thử', async () => {
    await loi(ktqt, `${P}/chay-thu`, { ky: '2026-11' }, 409, /Kỳ 11\/2026 đã có PB-2026-11-01 đang ghi sổ — huỷ lần đó trước/);
  });

  it('B. bổ sung hoá đơn → cảnh báo số nguồn đổi; huỷ (đảo) rồi chạy lần 02: CN-NAM 70.000.000', async () => {
    await phieu('CN-NAM', '64183', 2_000_000, 'KM-MKT');
    const ct: ChiTiet = await ok(ktqt, 'GET', `${P}/${a.id}`);
    expect(ct.canhBao).toContain('Số nguồn đã đổi sau khi ghi sổ — cần huỷ và chạy lại');
    await loi(ktqt, `${P}/huy`, { id: a.id, reason: ' ' }, 400, /VALIDATION/);
    const h = await ok(ktqt, 'POST', `${P}/huy`, { id: a.id, reason: 'Bổ sung hoá đơn quảng cáo CN-NAM' });
    expect(h).toMatchObject({ status: 'reversed', reversed: 3 });
    // lần đã huỷ: thẻ Hạch toán có cả bút toán gốc (đã đảo) và bút toán đảo
    const daHuy: ChiTiet = await ok(ktqt, 'GET', `${P}/${a.id}`);
    expect(daHuy.hachToan.filter((x) => x.isReversal).length).toBe(daHuy.hachToan.filter((x) => !x.isReversal).length);
    expect(daHuy.hachToan.filter((x) => !x.isReversal).every((x) => x.status === 'reversed')).toBe(true);
    expect(await soDu('HO', '642')).toBe(350_000_000);
    const b: ChiTiet = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    expect(b.code).toBe('PB-2026-11-02');
    expect(b.dong.find((d) => d.source === 'CN-NAM' && d.shop === 'NAM-05')?.amount).toBe(16_470_589);
    expect(b.dong.find((d) => d.source === 'CN-NAM' && d.shop === 'NAM-06')?.amount).toBe(16_470_588);
    // lần 01 vẫn xem được
    expect((await ok(ktqt, 'GET', `${P}?ky=2026-11`)).items.map((x: { code: string; status: string }) => [x.code, x.status])).toEqual([['PB-2026-11-02', 'draft'], ['PB-2026-11-01', 'reversed']]);
  });

  it('mục 7 #6: KTT tự chạy thì không tự duyệt; trả lại có lý do', async () => {
    const r: ChiTiet = await ok(ktt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    await ok(ktt, 'POST', `${P}/gui-duyet`, { id: r.id });
    // màn khoá nút Duyệt trước khi bấm: chi tiết báo người đang xem là người chạy
    expect((await ok(ktt, 'GET', `${P}/${r.id}`)).laNguoiChay).toBe(true);
    expect((await ok(ktqt, 'GET', `${P}/${r.id}`)).laNguoiChay).toBe(false);
    await loi(ktt, `${P}/duyet`, { id: r.id }, 403, /Người chạy không tự duyệt/);
    await loi(ktt, `${P}/chay-thu`, { ky: '2026-11' }, 409, /đang chờ duyệt/);
    await ok(ktt, 'POST', `${P}/tra-lai`, { id: r.id, reason: 'Người khác chạy' });
    await ok(ktt, 'POST', `${P}/huy`, { id: r.id, reason: 'Bỏ lần thử' });
  });

  // [2026-12-16 11:00 AM kiennt] NT-KT-001 — chủ sở hữu tự chạy thì tự duyệt được (đóng góp)
  it('chủ sở hữu tự chạy thì được tự duyệt', async () => {
    const r: ChiTiet = await ok(ctx, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    await ok(ctx, 'POST', `${P}/gui-duyet`, { id: r.id });
    expect(await ok(ctx, 'GET', `${P}/${r.id}`)).toMatchObject({ laNguoiChay: true, chuSoHuu: true });
    expect((await ok(ktt, 'GET', `${P}/${r.id}`)).chuSoHuu).toBe(false);
    expect(await ok(ctx, 'POST', `${P}/duyet`, { id: r.id })).toMatchObject({ status: 'approved' });
    await ok(ctx, 'POST', `${P}/tra-lai`, { id: r.id, reason: 'Thử' });
    await ok(ctx, 'POST', `${P}/huy`, { id: r.id, reason: 'Bỏ lần thử' });
  });

  // [2026-12-15 05:30 PM kiennt] NT-KT-001 — lỗi tìm thấy khi thao tác thực tế trên màn (đóng góp)
  it('số ngày: mã shop hoa / thường đều nhận, giới hạn theo số ngày của kỳ', async () => {
    const r = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11', soNgay: { 'bac-06': 10 } });
    expect(r.soNgay).toEqual({ 'BAC-06': 10 });
    await loi(ktqt, `${P}/chay-thu`, { ky: '2026-11', soNgay: { 'BAC-06': 31 } }, 400, /BAC-06 phải là số nguyên từ 0 tới 30 \(kỳ 11\/2026 có 30 ngày\)/);
    await loi(ktqt, `${P}/chay-thu`, { ky: '2026-11', soNgay: { 'XYZ': 5 } }, 400, /Không phải shop nhận phân bổ: XYZ/);
  });

  it('số nguồn đổi khi chưa ghi sổ: cảnh báo ngay, chặn gửi duyệt / duyệt; chạy lại xoá lý do trả lại', async () => {
    const r: ChiTiet = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    await ok(ktqt, 'POST', `${P}/gui-duyet`, { id: r.id });
    await ok(ktt, 'POST', `${P}/tra-lai`, { id: r.id, reason: 'Có phiếu bổ sung' });
    await phieu('HO', '64211', 1_000_000, 'KM-LUONG-QL');
    expect(await ok(ktqt, 'GET', `${P}/${r.id}`)).toMatchObject({ nguonDoi: true, canhBao: expect.arrayContaining(['Số nguồn đã đổi sau khi chạy thử — bấm Chạy thử lại để cập nhật']) });
    await loi(ktqt, `${P}/gui-duyet`, { id: r.id }, 409, /đã đổi sau khi chạy .* chạy thử lại trước khi gửi duyệt/);
    const r2 = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    expect(r2).toMatchObject({ id: r.id, returnedReason: '', canhBao: [], nguonDoi: false });
    await ok(ktqt, 'POST', `${P}/gui-duyet`, { id: r.id });
    await phieu('HO', '64211', 1_000_000, 'KM-LUONG-QL');
    expect((await ok(ktt, 'GET', `${P}/${r.id}`)).canhBao).toContain('Số nguồn đã đổi sau khi chạy thử — trả lại để chạy thử lại, không duyệt / ghi sổ được');
    await loi(ktt, `${P}/duyet`, { id: r.id }, 409, /trả lại để chạy thử lại/);
    await ok(ktt, 'POST', `${P}/tra-lai`, { id: r.id, reason: 'Chạy lại' });
    await ok(ktqt, 'POST', `${P}/huy`, { id: r.id, reason: 'Bỏ lần thử' });
  });

  it('chốt #4, mục 7 #7: biến động vượt ngưỡng phải giải trình trước khi gửi duyệt', async () => {
    // kỳ 12: chỉ HO 64211 100.000.000 → mọi shop giảm mạnh so với kỳ 11 (đã ghi sổ lần 02 ở dưới)
    const b: ChiTiet = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-11' });
    await ok(ktqt, 'POST', `${P}/gui-duyet`, { id: b.id });
    await ok(ktt, 'POST', `${P}/duyet`, { id: b.id });
    await ok(ktt, 'POST', `${P}/ghi-so`, { id: b.id });
    await phieu('HO', '64211', 100_000_000, 'KM-LUONG-QL', '2026-12-10');
    const c: ChiTiet = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-12' });
    expect(c.bienDong.length).toBe(13);
    await loi(ktqt, `${P}/gui-duyet`, { id: c.id }, 400, /Chưa giải trình biến động vượt ngưỡng 20%: BAC-01 \(-/);
    for (const v of c.bienDong) await ok(ktqt, 'POST', `${P}/giai-trinh`, { id: c.id, shop: v.shop, text: 'Tháng 12 không chạy quảng cáo' });
    await ok(ktqt, 'POST', `${P}/gui-duyet`, { id: c.id });
    await ok(ktt, 'POST', `${P}/tra-lai`, { id: c.id, reason: 'Thử' });
    // ngưỡng 0 = tắt
    await ok(ktt, 'POST', `${P}/cai-dat`, { nguong: 0 });
    expect((await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-12' })).bienDong).toEqual([]);
    await loi(ktqt, `${P}/cai-dat`, { nguong: 10 }, 403, /./);
  });

  it('D. còn chi phí chưa gắn đơn vị thì từ chối chạy', async () => {
    await phieu('HO', '64278', 5_000_000, undefined, '2026-12-15');
    await loi(ktqt, `${P}/chay-thu`, { ky: '2026-12' }, 400, /Kỳ 12\/2026 còn 1 dòng chi phí chưa gắn đơn vị/);
  });

  // [2026-12-16 10:30 AM kiennt] NT-KT-001 — chứng từ đã huỷ / sửa và ACC31 bỏ ghi / ghi lại (bút toán đảo không mang khoản mục) không làm phồng chi phí chung (đóng góp)
  it('chứng từ đã huỷ hoặc sửa, khấu hao bỏ ghi / ghi lại: chỉ tính bản đang ghi sổ, không có "chưa phân loại" âm', async () => {
    const the = await call(ctx, 'POST', '/api/v1/assets', { code: 'PB-TS01', name: 'Máy chủ văn phòng', kind: 'fixed_asset', branchCode: 'HO', startDate: '2026-10-01',
      originalCost: 12_000_000, usefulLifeMonths: 12, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '64278', costItemCode: 'KM-QL-KHAC' });
    expect(the.status, JSON.stringify(the.body)).toBe(201);
    for (const duongDan of ['depreciation', 'depreciation', 'depreciation', 'depreciation/unpost', 'depreciation']) {
      const k = await call(ctx, 'POST', `/api/v1/assets/${duongDan}`, { period: '2026-10' });
      expect(k.status, `${duongDan}: ${JSON.stringify(k.body)}`).toBe(200);
    }
    const sua = await phieu('HO', '64278', 10_000_000, 'KM-QL-KHAC', '2026-10-10');
    // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu kế toán đã ghi sổ không sửa tại chỗ: Lập điều chỉnh (phiếu mới 12tr), phiếu 10tr đảo về 0 (đóng góp)
    expect((await call(ctx, 'PUT', `/api/v1/vouchers/${sua.id}`, { docType: 'manual', branchCode: 'HO', docDate: '2026-10-10', description: 'Chi phí HO sửa số',
      lines: [{ debitAccount: '64278', creditAccount: '1111', amount: 12_000_000, costItem: 'KM-QL-KHAC' }] })).status).toBe(409);
    const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'HO', docDate: '2026-10-10', description: 'Chi phí HO sửa số',
      lines: [{ debitAccount: '64278', creditAccount: '1111', amount: 12_000_000, costItem: 'KM-QL-KHAC' }], adjustOf: { id: String(sua.id), reason: 'Sửa số tiền' } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.docNo).not.toBe(sua.docNo);
    {
      const { db } = await import('../src/db/client.js');
      expect((await db.selectFrom('accounting_events').select('status').where('id', '=', String(sua.id)).executeTakeFirstOrThrow()).status).toBe('cancelled');
    }
    const huy = await phieu('HO', '64278', 7_000_000, 'KM-QL-KHAC', '2026-10-12');
    expect((await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: huy.docKey, reason: 'Nhập nhầm' })).status).toBe(200);
    // Bút toán đảo lập trước PHASE-044 B5 (11/12/2026) không mang chiều phân tích — giả lập dữ liệu cũ đó (sổ chặn sửa nên tắt trigger trong giao dịch).
    const { db } = await import('../src/db/client.js');
    const { sql } = await import('kysely');
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL session_replication_role = replica`.execute(trx);
      await sql`UPDATE ledger_lines l SET dims = l.dims - 'costItem' FROM ledger_entries e, tenants t
        WHERE e.id = l.entry_id AND t.id = l.tenant_id AND t.code = ${ctx.tenantCode} AND e.is_reversal AND l.posting_date BETWEEN '2026-10-01' AND '2026-10-31'`.execute(trx);
    });
    const v = await ok(ktqt, 'GET', '/api/v1/ke-toan/chi-phi-theo-don-vi?ky=2026-10');
    expect(v.tong).toEqual([{ unit: 'HO', unitName: 'Đơn vị HO', laShop: false, direct: 0, shared: 13_000_000, none: 0 }]);
    const c: ChiTiet = await ok(ktqt, 'POST', `${P}/chay-thu`, { ky: '2026-10' });
    expect(c.total).toBe(13_000_000);
  });
});
