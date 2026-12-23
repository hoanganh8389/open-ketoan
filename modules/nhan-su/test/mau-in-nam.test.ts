/** PHASE-044 G04 / G18 — cột mẫu D02-LT, phụ lục 05-1 / 05-2 / 05-3 của 05/QTT-TNCN, bảng 05-1/PBT đủ cột. Số tính tay ở chú thích. */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04 / G09 / G18: test hàm thuần các mẫu in (đóng góp)
import { describe, expect, it } from 'vitest';
import { d02Form, type D02Person } from '../api/domain/mau-d02.js';
import { annexChecks, annexes, type AnnexDependent, type AnnexPerson } from '../api/domain/phu-luc-qtt.js';
import { gopNguoiPhuThuoc } from '../api/domain/nhap-excel.js';
import { checkEmployee, type DependentIn } from '../api/domain/rules.js';
import { declare05QTT } from '../api/domain/to-khai-qtt.js';
import { declare05KK, pbtForm, type BranchTaxInfo, type DeclRow } from '../api/domain/to-khai.js';

const row = (employeeId: string, period: string, taxable: number, pit: number, o: Partial<DeclRow> = {}): DeclRow => ({
  employeeId, period, taxMethod: 'progressive', taxableIncome: taxable, exemptOt: 0, pit, deductions: { self: 11_000_000, dependents: 0, insurance: 0 }, ...o,
});
const FLAT = { deductions: { self: 0, dependents: 0, insurance: 0 } };

describe('D02-LT theo cột mẫu QĐ 366', () => {
  const people = new Map<string, D02Person>([['1', { birthDate: '1995-08-15', jobTitle: 'Bán hàng', contracts: [
    { contractNo: 'TV1', kind: 'probation', startDate: '2026-10-01', base: 5_000_000, allowance: 0 },
    { contractNo: 'HD1', kind: 'fixed_term', startDate: '2026-12-01', base: 6_000_000, allowance: 500_000 }] }]]);
  const item = { employeeId: '1', employeeCode: 'NV1', employeeName: 'A', socialInsuranceNo: null, reason: 'Lý do', contractNo: 'HD1', oldWage: null, newWage: 6_500_000 };

  it('tăng: (4) lương HĐ 6.000.000, (9) phụ cấp 500.000, x ở (11), (13) ngày HĐ, (14) 12/2026, (15) trống', () => {
    const [r] = d02Form([{ ...item, kind: 'tang', from: '2026-12-01' }], people);
    expect(r).toMatchObject({ stt: 1, birthDate: '1995-08-15', jobTitle: 'Bán hàng', wage: 6_000_000, allowance: 500_000, indefinite: false, fixedTerm: true,
      otherContract: false, effectiveOn: '2026-12-01', fromMonth: '12/2026', toMonth: '', note: 'Lý do', insNo: '' });
  });
  it('giảm: không ghi (13); thử việc đánh dấu ở (12)', () => {
    const [r] = d02Form([{ ...item, kind: 'giam', from: '2026-12-01', contractNo: 'TV1', oldWage: 5_000_000, newWage: null }], people);
    expect(r).toMatchObject({ wage: 5_000_000, otherContract: true, fixedTerm: false, effectiveOn: null });
  });
  it('truy đóng: chỉ biết tổng mức → cả vào (4), (9) trống, (14) = (15) = tháng gốc; người lạ → ô trống, không lỗi', () => {
    const [a, b] = d02Form([{ ...item, kind: 'dieu-chinh', from: '2026-09-01', oldWage: 6_000_000, back: true }, { ...item, employeeId: '9', kind: 'tang', from: '2026-12-05' }], people);
    expect(a).toMatchObject({ wage: 6_500_000, allowance: null, fromMonth: '09/2026', toMonth: '09/2026' });
    expect(b).toMatchObject({ stt: 2, birthDate: null, jobTitle: '', wage: 6_500_000, allowance: null, effectiveOn: null, fixedTerm: false });
  });
});

describe('phụ lục 05/QTT', () => {
  const person = (employeeId: string, o: Partial<AnnexPerson> = {}): AnnexPerson => ({ employeeId, code: `NV${employeeId}`, name: `Người ${employeeId}`, taxCode: `800000000${employeeId}`, idNumber: '001200000001', confidential: false, ...o });
  const dep = (o: Partial<AnnexDependent>): AnnexDependent => ({ employeeId: '1', fullName: 'Con', relation: 'Con', birthDate: '2018-05-20', taxCode: null, idNumber: null, fromMonth: '2026-06', toMonth: null, ...o });
  // 1: hai tháng × 20tr, BH 2,1tr/tháng, GT bản thân 11tr; tháng 1 có thêm thưởng 5tr (GT cùng tháng tính một lần). 2: vãng lai 10tr, thuế 1tr.
  // 3: uỷ quyền, đã quyết toán: năm phải nộp 240.000, đã khấu trừ 200.000 → còn 40.000 (≤ 50.000). 4: không cư trú 10tr, thuế 2tr, thiếu giấy tờ.
  const ins = { self: 11_000_000, dependents: 0, insurance: 2_100_000 };
  const rows = [
    row('1', '2027-01', 20_000_000, 345_000, { deductions: ins, exemptOt: 500_000 }), row('1', '2027-01', 5_000_000, 500_000), row('1', '2027-02', 20_000_000, 345_000, { deductions: ins }),
    row('2', '2027-03', 10_000_000, 1_000_000, { taxMethod: 'casual', contractor: true, ...FLAT }),
    row('3', '2027-01', 15_000_000, 200_000),
    row('4', '2027-01', 10_000_000, 2_000_000, { taxMethod: 'non_resident', ...FLAT }),
  ];
  const settled = [{ employeeId: '3', withheld: 200_000, annualTax: 240_000, diff: 40_000, selfDeduction: 9_000_000, dependentDeduction: 1_000_000, insurance: 200_000, assessable: 4_800_000 }];
  const people = [person('4', { taxCode: null, idNumber: null }), person('1'), person('2', { taxCode: null }), person('3')];
  const deps = [dep({}), dep({ fullName: 'Hết hạn', toMonth: '2026-12' }), dep({ fullName: 'Mẹ', relation: 'Mẹ', fromMonth: '2027-03', toMonth: '2028-01', idNumber: '001260000002' }), dep({ employeeId: '2', fullName: 'Của vãng lai' })];
  const a = annexes(2027, rows, people, settled, deps);

  it('05-1: người lũy tiến; [16] = 2 tháng × 11tr, [20] = 45 − 22 − 4,2 = 18,8tr; người uỷ quyền lấy theo bảng quyết toán, [24] = 40.000 đánh dấu', () => {
    expect(a.a1.map((r) => r.code)).toEqual(['NV1', 'NV3']);
    expect(a.a1[0]).toMatchObject({ stt: 1, c08: '8000000001', c09: '', c10: false, c12: 45_000_000, c15: 2, c16: 22_000_000, c18: 4_200_000, c20: 18_800_000, c21: 1_190_000, c22: null, c24: null, small: false });
    expect(a.a1[1]).toMatchObject({ c10: true, c16: 10_000_000, c18: 200_000, c20: 4_800_000, c21: 200_000, c22: 240_000, c23: 0, c24: 40_000, small: true });
    expect(a.exempt.map((r) => [r.code, r.amount])).toEqual([['NV1', 500_000]]);
  });
  it('05-2: vãng lai và không cư trú; không MST thì ghi số định danh', () => {
    expect(a.a2.map((r) => [r.stt, r.code, r.c08, r.c09, r.c10, r.c11, r.c20])).toEqual([[1, 'NV2', '', '001200000001', false, 10_000_000, 1_000_000], [2, 'NV4', '', '', true, 10_000_000, 2_000_000]]);
  });
  it('05-3: chỉ người phụ thuộc của người ở 05-1, có tháng trong năm; tháng cắt về 01–12', () => {
    expect(a.a3.map((r) => [r.stt, r.c09, r.c12, r.c13, r.c15, r.c16])).toEqual([[1, 'Con', '', '', '01/2027', '12/2027'], [2, 'Mẹ', 'Số ĐDCN', '001260000002', '03/2027', '12/2027']]);
  });
  it('thiếu giấy tờ → cảnh báo; bốn phép đối chiếu với tờ khai chính đều khớp', () => {
    expect(a.findings.map((f) => [f.code, f.level])).toEqual([['NS_QTT_PL_ID', 'warn'], ['NS_QTT_PL_NPT_ID', 'warn']]);
    expect(annexChecks(a, declare05QTT(rows, settled)).map((c) => [c.key, c.left, c.ok])).toEqual([['tnct', 80_000_000, true], ['pit', 4_390_000, true], ['people', 1, true], ['due', 240_000, true]]);
  });
  // [2026-12-21 08:29 PM khanhtd] PHASE-044 — G18: 05-3 theo tháng làm ở công ty; người uỷ quyền chỉ ở 05-1 (kế toán trả lời 21/12) (đóng góp)
  it('05-3 chỉ kê tháng làm ở công ty: làm 03–05 và 09 trở đi → con đăng ký cả năm có hai dòng, [15] vẫn là 1 người', () => {
    const w = [person('1', { worked: [{ from: '2027-03', to: '2027-04' }, { from: '2027-05', to: '2027-05' }, { from: '2027-09', to: null }] })];
    const b = annexes(2027, rows.filter((r) => r.employeeId === '1'), w, [], [dep({}), dep({ fullName: 'Hết trước khi vào', fromMonth: '2027-01', toMonth: '2027-02' })]);
    expect(b.a3.map((r) => [r.stt, r.c09, r.c15, r.c16])).toEqual([[1, 'Con', '03/2027', '05/2027'], [2, 'Con', '09/2027', '12/2027']]);
    expect(b.a1[0]!.c15).toBe(1);
  });
  it('có cả lũy tiến và vãng lai: đã uỷ quyền → cả năm ở 05-1; chưa uỷ quyền → có ở cả hai bảng; đối chiếu vẫn khớp', () => {
    const both = [...rows, row('3', '2027-05', 6_000_000, 600_000, { taxMethod: 'casual', ...FLAT }), row('1', '2027-05', 7_000_000, 700_000, { taxMethod: 'casual', ...FLAT })];
    const s3 = [{ ...settled[0]!, withheld: 800_000, diff: -560_000 }];
    const b = annexes(2027, both, people, s3, deps);
    expect(b.a1.map((r) => [r.code, r.c12, r.c21])).toEqual([['NV1', 45_000_000, 1_190_000], ['NV3', 21_000_000, 800_000]]);
    expect(b.a2.map((r) => [r.code, r.c11])).toEqual([['NV1', 7_000_000], ['NV2', 10_000_000], ['NV4', 10_000_000]]);
    expect(annexChecks(b, declare05QTT(both, s3)).every((c) => c.ok)).toBe(true);
  });
  it('dòng quyết toán không có thu nhập lũy tiến trong năm → đối chiếu báo lệch, không giấu', () => {
    const b = annexes(2027, rows.filter((r) => r.employeeId !== '3'), people, settled, deps);
    expect(annexChecks(b, declare05QTT(rows, settled)).filter((c) => !c.ok).map((c) => c.key)).toEqual(['tnct', 'pit', 'people', 'due']);
  });
});

describe('05-1/PBT đủ cột', () => {
  const info = new Map<string, BranchTaxInfo>([
    ['CN01', { code: 'CN01', name: 'Một', taxCode: '01-001', province: 'Hà Nội', taxAuthority: 'Thuế Hà Nội' }],
    ['CN02', { code: 'CN02', name: 'Hai', taxCode: '01-002', province: 'Bắc Ninh', taxAuthority: 'Thuế Bắc Ninh' }],
    ['CN03', { code: 'CN03', name: 'Ba', taxCode: '01-003', province: 'Huế', taxAuthority: '' }]]);
  const at = (r: DeclRow, runBranch: string) => ({ ...r, runBranch });
  // A: CN01 20tr thuế 0,3tr và CN02 10tr thuế 0. B: CN02 30tr thuế 1tr. C: CN03 5tr không thuế. D: CN01 6tr không thuế.
  const rows = [at(row('A', '2027-01', 20_000_000, 300_000), 'CN01'), at(row('A', '2027-02', 10_000_000, 0), 'CN02'), at(row('B', '2027-01', 30_000_000, 1_000_000), 'CN02'),
    at(row('C', '2027-01', 5_000_000, 0), 'CN03'), at(row('D', '2027-01', 6_000_000, 0), 'CN01')];
  it('dòng 1 trụ sở; chi nhánh khác tỉnh chưa có thuế vẫn có dòng; tổng khớp [20], [29], [42]', () => {
    const f = pbtForm(rows, info, { province: 'TP. Hà Nội', taxCode: '0100000001' });
    expect(f.map((r) => [r.stt, r.hq, r.branchCode, r.taxCode, r.taxAuthority, r.c10, r.c11, r.c12, r.c13, r.c14])).toEqual([
      [1, true, '', '0100000001', 'Thuế Hà Nội', 26_000_000, 20_000_000, 2, 1, 300_000],
      [2, false, 'CN02', '01-002', 'Thuế Bắc Ninh', 40_000_000, 40_000_000, 2, 2, 1_000_000],
      [3, false, 'CN03', '01-003', '', 5_000_000, 0, 1, 0, 0],
    ]);
    const k = declare05KK(rows);
    const sum = (v: (r: (typeof f)[number]) => number) => f.reduce((s, r) => s + v(r), 0);
    expect([sum((r) => r.c10), sum((r) => r.c11), sum((r) => r.c14)]).toEqual([k.c20, k.c29, k.c42]);
  });
});

describe('ngày sinh ở hồ sơ', () => {
  const base = { code: 'NV1', fullName: 'A', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, idNumber: '001200000001', personalTaxCode: '8000000001', status: 'official' as const };
  const d: DependentIn = { fullName: 'Con', relation: 'Con', fromMonth: '2026-01' };
  it('trống được; sai dạng hoặc sau hôm nay → NS_NV_BIRTH_DATE đúng ô', () => {
    expect(checkEmployee({ ...base, dependents: [d] }, '2026-12-21')).toEqual([]);
    const f = checkEmployee({ ...base, birthDate: '1995-02-30', dependents: [{ ...d, birthDate: '2027-01-01' }] }, '2026-12-21');
    expect(f.map((x) => [x.field, x.code, x.level])).toEqual([['birthDate', 'NS_NV_BIRTH_DATE', 'block'], ['dependents[0].birthDate', 'NS_NV_BIRTH_DATE', 'block']]);
  });
  it('nhập Excel không có ngày sinh → giữ ngày sinh người phụ thuộc đang có', () => {
    expect(gopNguoiPhuThuoc([{ ...d, birthDate: '2018-05-20' }], { ...d, toMonth: '2026-12' }).list[0]).toMatchObject({ birthDate: '2018-05-20', toMonth: '2026-12' });
    expect(gopNguoiPhuThuoc([{ ...d, birthDate: '2018-05-20' }], { ...d, birthDate: '2018-05-21' }).list[0]!.birthDate).toBe('2018-05-21');
  });
});
