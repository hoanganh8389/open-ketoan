/** PHASE-044 G08 — chỉ tiêu 05/KK-TNCN quý, kiểm trước khi nộp, hạn nộp, chỉ tiêu đổi (cần khai bổ sung). Số tính tay ở chú thích. */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08: test hàm thuần tờ khai 05/KK-TNCN (đóng góp)
import { describe, expect, it } from 'vitest';
import { allocate05KK, changedAllocation, changedFigures, check05KK, declare05KK, normProvince, quarterDeadline, quarterOf, type BranchTaxInfo, type DeclRow, type Figures } from '../api/domain/to-khai.js';

const row = (employeeId: string, period: string, taxable: number, pit: number, o: Partial<DeclRow> = {}): DeclRow => ({
  employeeId, period, taxMethod: 'progressive', taxableIncome: taxable, exemptOt: 0, pit,
  deductions: { self: 11_000_000, dependents: 0, insurance: 0 }, ...o,
});
const ded = (insurance: number) => ({ self: 11_000_000, dependents: 0, insurance });

// A cư trú: 3 tháng × TNCT 20.000.000 (BH 2.100.000, thuế 345.000), thêm đợt thưởng tháng 2 TNCT 5.000.000 thuế 500.000, miễn làm thêm 500.000.
// B cư trú: 3 tháng × 9.000.000 (BH 945.000), không đến mức chịu thuế. C không cư trú: tháng 3, 10.000.000, thuế 20% = 2.000.000.
const rows: DeclRow[] = [
  row('A', '2027-01', 20_000_000, 345_000, { exemptOt: 500_000, deductions: ded(2_100_000) }),
  row('A', '2027-02', 20_000_000, 345_000, { deductions: ded(2_100_000) }),
  row('A', '2027-02', 5_000_000, 500_000),
  row('A', '2027-03', 20_000_000, 345_000, { deductions: ded(2_100_000) }),
  ...['2027-01', '2027-02', '2027-03'].map((p) => row('B', p, 9_000_000, 0, { deductions: ded(945_000) })),
  row('C', '2027-03', 10_000_000, 2_000_000, { taxMethod: 'non_resident', deductions: { self: 0, dependents: 0, insurance: 0 } }),
];

describe('chỉ tiêu 05/KK-TNCN', () => {
  const f = declare05KK(rows);
  it('số người: [15] = 3, [16] cư trú = 2 (A, B), đã khấu trừ [17] = [18] 1 + [19] 1', () => {
    expect([f.c15, f.c16, f.c17, f.c18, f.c19]).toEqual([3, 2, 2, 1, 1]);
  });
  // [2026-12-18 03:13 PM khanhtd] PHASE-044 — Q-QTT-1: [16] chỉ đếm người cư trú có HĐLĐ (chốt 18/12) (đóng góp)
  it('[16] không đếm cộng tác viên cư trú (không HĐLĐ); [15], [18] vẫn đếm', () => {
    const g = declare05KK([...rows, row('D', '2027-02', 5_000_000, 500_000, { taxMethod: 'casual', contractor: true, deductions: { self: 0, dependents: 0, insurance: 0 } })]);
    expect([g.c15, g.c16, g.c18]).toEqual([4, 2, 2]);
  });
  it('thu nhập: [21] = 65tr + 27tr, [22] = 10tr; [24] miễn làm thêm 500.000; [29] chỉ người bị khấu trừ = 65tr + 10tr', () => {
    expect([f.c20, f.c21, f.c22, f.c24]).toEqual([102_000_000, 92_000_000, 10_000_000, 500_000]);
    expect([f.c29, f.c30, f.c31]).toEqual([75_000_000, 65_000_000, 10_000_000]);
  });
  it('[33] = 65tr − BH 6,3tr − giảm trừ 3 tháng 33tr (tháng 2 tính một lần) = 25,7tr; B âm ⇒ 0; [34] = 10tr', () => {
    expect([f.c32, f.c33, f.c34]).toEqual([35_700_000, 25_700_000, 10_000_000]);
  });
  it('thuế: [43] = 3 × 345.000 + 500.000, [44] = 2.000.000, [35] = [42]; [23], [36], [45] = 0', () => {
    expect([f.c35, f.c42, f.c43, f.c44]).toEqual([3_535_000, 3_535_000, 1_535_000, 2_000_000]);
    expect([f.c23, f.c36, f.c45]).toEqual([0, 0, 0]);
  });
  it('quý không phát sinh: mọi chỉ tiêu 0, kiểm không chặn', () => {
    const z = declare05KK([]);
    expect(Object.values(z).every((v) => v === 0)).toBe(true);
    expect(check05KK(z, 0)).toEqual([]);
  });
});

describe('kiểm trước khi nộp', () => {
  const f = declare05KK(rows);
  it('đúng: không chặn; nộp 3335 thiếu chỉ cảnh báo', () => {
    expect(check05KK(f, 3_535_000)).toEqual([]);
    const w = check05KK(f, 3_000_000);
    expect(w.map((x) => [x.code, x.level])).toEqual([['NS_TK_UNPAID', 'warn']]);
  });
  it('[16] > [15], [23] > [20], [42] ≥ [29] / [32] thì chặn', () => {
    const bad: Figures = { ...f, c16: 4, c23: f.c20 + 1, c42: f.c32 };
    expect(check05KK(bad, bad.c42).filter((x) => x.level === 'block').map((x) => x.code)).toEqual(['NS_TK_C16', 'NS_TK_C23', 'NS_TK_C32']);
    expect(check05KK({ ...f, c42: f.c29, c32: f.c29 + 1 }, f.c29).map((x) => x.code)).toEqual(['NS_TK_C29']);
  });
});

describe('hạn nộp, quý, khai bổ sung', () => {
  it('hạn = cuối tháng đầu quý sau', () => {
    expect([quarterDeadline('2027-Q1'), quarterDeadline('2027-Q2'), quarterDeadline('2027-Q4')]).toEqual(['2027-04-30', '2027-07-31', '2028-01-31']);
  });
  it('quý của tháng', () => {
    expect(['2027-01', '2027-03', '2027-04', '2027-12'].map(quarterOf)).toEqual(['2027-Q1', '2027-Q1', '2027-Q2', '2027-Q4']);
  });
  it('chỉ tiêu đổi so với lần nộp gần nhất', () => {
    const f = declare05KK(rows);
    expect(changedFigures(f, null)).toEqual([]);
    expect(changedFigures(f, f)).toEqual([]);
    expect(changedFigures(f, { ...f, c42: 1, c43: 1 })).toEqual(['c42', 'c43']);
  });
});

// [2026-12-18 08:39 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế chi nhánh khác tỉnh, tình huống 1–6 (đóng góp)
describe('allocate05KK — phụ lục 05-1/PBT (NT-NS-015)', () => {
  const info = new Map<string, BranchTaxInfo>([
    ['CN01', { code: 'CN01', name: 'Cửa hàng 1', taxCode: '0100000001-001', province: 'Hà Nội', taxAuthority: 'Thuế TP Hà Nội' }],
    ['CN02', { code: 'CN02', name: 'Cửa hàng 2', taxCode: '0100000001-002', province: 'Tỉnh Bắc Ninh', taxAuthority: 'Thuế tỉnh Bắc Ninh' }],
    ['CN03', { code: 'CN03', name: 'Cửa hàng 3', taxCode: '', province: null, taxAuthority: '' }],
  ]);
  const blocks = (a: ReturnType<typeof allocate05KK>) => a.findings.filter((f) => f.level === 'block').map((f) => f.code);

  it('TH1: CN01 Hà Nội 300.000 + CN02 Bắc Ninh 200.000 → một dòng CN02, trụ sở 300.000, [14] có; Σ = 500.000', () => {
    const a = allocate05KK([{ runBranch: 'CN01', pit: 100_000 }, { runBranch: 'CN01', pit: 200_000 }, { runBranch: 'CN02', pit: 200_000 }], info, 'Hà Nội');
    expect(a.rows.map((r) => [r.branchCode, r.pit, r.taxAuthority])).toEqual([['CN02', 200_000, 'Thuế tỉnh Bắc Ninh']]);
    expect(a.hqPit).toBe(300_000);
    expect(a.hqPit + a.rows.reduce((s, r) => s + r.pit, 0)).toBe(500_000);
    expect(a.c14).toBe(true);
    expect(a.findings).toEqual([]);
  });
  // [2026-12-21 08:29 PM khanhtd] PHASE-044 — G09: phụ lục đổi, [42] giữ nguyên vẫn khai bổ sung (kế toán trả lời 21/12) (đóng góp)
  it('chuyển 50.000 thuế từ CN01 sang CN02: tổng 500.000 giữ nguyên nhưng phụ lục đổi ở CN02; tên tỉnh viết khác cách không phải là đổi', () => {
    const at = (a: number, b: number) => allocate05KK([{ runBranch: 'CN01', pit: a }, { runBranch: 'CN02', pit: b }], info, 'Hà Nội').rows;
    expect(changedAllocation(at(250_000, 250_000), at(300_000, 200_000))).toEqual(['CN02']);
    expect(changedAllocation(at(300_000, 200_000), at(300_000, 200_000).map((r) => ({ ...r, province: 'Bắc Ninh' })))).toEqual([]);
    expect([changedAllocation([], at(300_000, 200_000)), changedAllocation(at(300_000, 200_000), null)]).toEqual([['CN02'], ['CN02']]);
  });
  it('TH2: chỉ CN01 cùng tỉnh trụ sở → không phụ lục, [14] không', () => {
    const a = allocate05KK([{ runBranch: 'CN01', pit: 300_000 }], info, 'Hà Nội');
    expect(a).toMatchObject({ rows: [], hqPit: 300_000, c14: false, findings: [] });
  });
  it('TH3: chưa khai tỉnh trụ sở, thuế ở hai tỉnh → chặn NS_TK_PBT_HQ; một tỉnh thì không chặn', () => {
    expect(blocks(allocate05KK([{ runBranch: 'CN01', pit: 300_000 }, { runBranch: 'CN02', pit: 200_000 }], info, ''))).toEqual(['NS_TK_PBT_HQ']);
    expect(blocks(allocate05KK([{ runBranch: 'CN02', pit: 200_000 }], info, '  '))).toEqual([]);
  });
  it('TH4: "TP. Hà Nội" ≡ "Hà Nội", "Bắc Ninh" ≡ "Tỉnh Bắc Ninh"', () => {
    expect(normProvince('TP. Hà Nội')).toBe(normProvince('Hà Nội'));
    expect(normProvince('Thành phố Hà Nội')).toBe('ha noi');
    expect(normProvince('Tỉnh Bắc Ninh')).toBe(normProvince('bac ninh'));
    expect(allocate05KK([{ runBranch: 'CN01', pit: 300_000 }], info, 'TP. Hà Nội').c14).toBe(false);
    expect(allocate05KK([{ runBranch: 'CN02', pit: 1 }], info, 'Bắc Ninh').c14).toBe(false);
  });
  it('TH6: chi nhánh khác tỉnh thiếu MST / cơ quan thuế → chỉ cảnh báo, vẫn có dòng', () => {
    const m = new Map(info); m.set('CN02', { ...info.get('CN02')!, taxCode: '', taxAuthority: '' });
    const a = allocate05KK([{ runBranch: 'CN02', pit: 200_000 }], m, 'Hà Nội');
    expect(a.rows).toHaveLength(1);
    expect(a.findings.map((f) => [f.code, f.level])).toEqual([['NS_TK_PBT_TAXCODE', 'warn'], ['NS_TK_PBT_AUTHORITY', 'warn']]);
  });
  it('quy tắc 5: đã khai trụ sở, chi nhánh có thuế chưa gắn đơn vị BHXH → chặn NS_TK_PBT_PROVINCE; thuế 0 thì bỏ qua', () => {
    expect(blocks(allocate05KK([{ runBranch: 'CN03', pit: 50_000 }], info, 'Hà Nội'))).toEqual(['NS_TK_PBT_PROVINCE']);
    expect(blocks(allocate05KK([{ runBranch: 'CN03', pit: 0 }, { runBranch: 'XX', pit: 0 }], info, 'Hà Nội'))).toEqual([]);
  });
});
