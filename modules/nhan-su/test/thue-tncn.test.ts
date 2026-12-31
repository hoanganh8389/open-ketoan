// [2026-12-13 04:40 PM khanhtd] PHASE-044 — B9 (S044-11): test cách khấu trừ, bảng kê, quyết toán năm (ví dụ §10.3) (đóng góp)
import { describe, expect, it } from 'vitest';
import { computePay, type PayInput, type PayParams } from '../api/domain/luong.js';
import { applyMonthTax, NO_PRIOR } from '../api/domain/thuong.js';
import { buildTaxList, checkSettleHead, checkSettlePosting, periodRange, settleEmployee, taxMethodOf, type ListRow, type TaxRow } from '../api/domain/thue-tncn.js';

const P: PayParams = {
  hoursPerDay: 8, otRatePct: { weekday: 150, weekend: 200, holiday: 300 }, nightPct: 30, otNightPct: 20, otMonthCap: 40, otYearCap: 200,
  ins: { bhxhEmp: 8, bhytEmp: 1.5, bhtnEmp: 1, bhxhCo: 17.5, bhytCo: 3, bhtnCo: 1, kpcdCo: 2 },
  baseRef: 2_530_000, capBhxhFactor: 20, capBhtnFactor: 20, minWage: 5_310_000, noContribDays: 14, unionFee: { pct: 1, capPctOfBaseRef: 10 },
  pit: {
    brackets: [
      { upTo: 10_000_000, ratePct: 5 }, { upTo: 30_000_000, ratePct: 10 }, { upTo: 60_000_000, ratePct: 20 },
      { upTo: 100_000_000, ratePct: 30 }, { upTo: null, ratePct: 35 },
    ],
    selfDeduction: 15_500_000, dependentDeduction: 6_200_000, otExemptFull: false, mealExemptMax: null,
    nonResidentPct: 20, casualPct: 10, casualThreshold: 5_000_000,
  },
  recoveryMaxPct: 30,
};

const input = (base: number, extra: Partial<PayInput> = {}): PayInput => ({
  baseSalary: base, insAllowance: 0, standardDays: 26, paidDays: 26, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0, items: [],
  unionMember: false, dependents: 1, advance: 0, recovery: 0, otherDeductions: 0, ...extra,
});

describe('PHASE-044 B9 — cách khấu trừ theo người', () => {
  it('không cư trú: 20% trên thu nhập chịu thuế, không giảm trừ gia cảnh, không trừ BH', () => {
    const r = computePay(input(30_000_000, { taxMethod: 'non_resident' }), P);
    expect(r.taxMethod).toBe('non_resident');
    expect(r.deductions).toEqual({ self: 0, dependents: 0, insurance: 0 });
    expect(r.assessable).toBe(30_000_000);
    expect(r.pit).toBe(6_000_000);
    expect(r.net).toBe(30_000_000 - r.employeeIns.total - 6_000_000);
  });

  it('vãng lai: 10% khi mỗi lần chi từ ngưỡng; dưới ngưỡng hoặc có cam kết thì không khấu trừ', () => {
    const casual = (base: number, commit = false) => computePay(input(base, { taxMethod: 'casual', casualCommitment: commit, insured: false }), P);
    expect(casual(6_000_000).pit).toBe(600_000);
    expect(casual(4_999_999).pit).toBe(0);
    expect(casual(6_000_000, true).pit).toBe(0);
    expect(casual(6_000_000).deductions).toEqual({ self: 0, dependents: 0, insurance: 0 });
  });

  it('thuế tháng: không cư trú gộp tháng theo 20%; vãng lai tính riêng từng lần chi', () => {
    const nr = computePay(input(10_000_000, { taxMethod: 'non_resident' }), P);
    const m = applyMonthTax(nr, { taxable: 20_000_000, insurance: 0, pit: 4_000_000, runs: ['7'] }, P.pit);
    expect(m.monthTax.pit).toBe(6_000_000);
    expect(m.pit).toBe(2_000_000);
    const cs = computePay(input(6_000_000, { taxMethod: 'casual', insured: false }), P);
    const c = applyMonthTax(cs, { taxable: 6_000_000, insurance: 0, pit: 600_000, runs: ['8'] }, P.pit);
    expect(c.pit).toBe(600_000);
    expect(c.monthTax.runs).toEqual([]);
    expect(applyMonthTax(computePay(input(20_000_000), P), NO_PRIOR, P.pit).pit).toBe(computePay(input(20_000_000), P).pit);
  });

  it('cách khấu trừ từ hồ sơ và hợp đồng: không cư trú; hợp đồng dưới 3 tháng; không thời hạn', () => {
    expect(taxMethodOf(false, '2026-01-01', null)).toBe('non_resident');
    expect(taxMethodOf(true, '2026-01-15', '2026-04-14')).toBe('casual');
    expect(taxMethodOf(true, '2026-01-15', '2026-04-15')).toBe('progressive');
    expect(taxMethodOf(true, '2026-01-15', null)).toBe('progressive');
  });
  it('F1 (R35): hợp đồng thử việc riêng luôn khấu trừ 10% dù dài 3 tháng trở lên; HĐLĐ cùng thời hạn lũy tiến; không cư trú vẫn 20%', () => {
    expect(taxMethodOf(true, '2026-01-15', '2026-07-14', 'probation')).toBe('casual');
    expect(taxMethodOf(true, '2026-01-15', '2026-07-14', 'fixed_term')).toBe('progressive');
    expect(taxMethodOf(false, '2026-01-15', '2026-02-14', 'probation')).toBe('non_resident');
  });
});

/** Mỗi tháng TNTT 5.485.200 (ví dụ phần 8): thu nhập chịu thuế = TNTT + giảm trừ bản thân + 1 NPT + BH. */
const INS = 1_911_000;
const monthRow = (m: number, pit = 274_260): TaxRow => ({
  runId: `s${m}`, period: `2026-${String(m).padStart(2, '0')}`, kind: 'salary', taxMethod: 'progressive',
  taxableIncome: 5_485_200 + 15_500_000 + 6_200_000 + INS, deductions: { self: 15_500_000, dependents: 6_200_000, insurance: INS }, pit,
});

describe('PHASE-044 B9 — quyết toán năm (ví dụ §10.3)', () => {
  it('12 tháng + lương 13 cùng tháng chi: thuế năm 4.201.120, đã khấu trừ 4.885.380 → hoàn 684.260', () => {
    const rows = Array.from({ length: 12 }, (_, k) => monthRow(k + 1, k === 11 ? 274_260 : 274_260));
    // Lương 13 chi cùng tháng 12: đợt thưởng mang lại giảm trừ của tháng (chỉ tính một lần), khấu trừ thêm 1.594.260
    rows.push({ runId: 'b1', period: '2026-12', kind: 'bonus', taxMethod: 'progressive', taxableIncome: 18_200_000,
      deductions: { self: 15_500_000, dependents: 6_200_000, insurance: 0 }, pit: 1_594_260 });
    const s = settleEmployee(rows, { authorized: true, active: true, selfDeductionMonth: 15_500_000, brackets: P.pit.brackets });
    expect(s.assessable).toBe(84_022_400);
    expect(s.annualTax).toBe(4_201_120);
    expect(s.withheld).toBe(4_885_380);
    expect(s.diff).toBe(-684_260);
    expect(s.eligible).toBe(true);
    expect(s.months).toBe(12);
  });

  it('không uỷ quyền, đã nghỉ, có lần chi vãng lai → không quyết toán thay (vẫn có số)', () => {
    const rows = [monthRow(1), { ...monthRow(2), taxMethod: 'casual' as const }];
    const s = settleEmployee(rows, { authorized: false, active: false, selfDeductionMonth: 15_500_000, brackets: P.pit.brackets });
    expect(s.eligible).toBe(false);
    expect(s.reasons).toHaveLength(3);
    expect(s.withheld).toBe(548_520);
  });

  it('kiểm đầu quyết toán và cài đặt ghi sổ', () => {
    expect(checkSettleHead({ year: 2026, applyPeriod: '2027-03', settleDate: '2027-03-20' })).toEqual([]);
    expect(checkSettleHead({ year: 2026, applyPeriod: '2026-12', settleDate: '2026-12-31' }).map((f) => f.code)).toEqual(['NS_QT_APPLY_PERIOD', 'NS_QT_DATE']);
    expect(checkSettlePosting([100, -50], { reasonDue: null, reasonRefund: null, remitTax: null }).map((f) => f.code))
      .toEqual(['NS_QT_REASON_MISSING', 'NS_QT_REASON_MISSING', 'NS_CHI_REMIT_MISSING']);
    expect(checkSettlePosting([0], { reasonDue: null, reasonRefund: null, remitTax: null })).toEqual([]);
  });
});

describe('PHASE-044 B9 — bảng kê đã khấu trừ', () => {
  const row = (emp: string, period: string, kind: 'salary' | 'bonus', pit: number, method: TaxRow['taxMethod'] = 'progressive'): ListRow => ({
    ...monthRow(1, pit), runId: `${emp}${period}${kind}`, period, kind, taxMethod: method, employeeId: emp, employeeCode: `NV${emp}`, employeeName: `Nhân viên ${emp}`, taxCode: null,
    ...(kind === 'bonus' ? { taxableIncome: 18_200_000, deductions: { self: 15_500_000, dependents: 6_200_000, insurance: 0 } } : {}),
  });
  it('quý: giảm trừ mỗi tháng một lần, tổng thuế = Σ thuế các bảng', () => {
    const { lines, summary } = buildTaxList([row('1', '2026-01', 'salary', 274_260), row('1', '2026-01', 'bonus', 1_594_260), row('1', '2026-02', 'salary', 274_260),
      row('2', '2026-03', 'salary', 600_000, 'casual')]);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.deductions).toBe(2 * (15_500_000 + 6_200_000) + 2 * INS);
    expect(lines[0]!.pit).toBe(2_142_780);
    expect(summary.pit).toBe(2_742_780);
    expect(summary.byMethod.casual).toEqual({ people: 1, taxableIncome: lines[1]!.taxableIncome, pit: 600_000 });
    expect(summary.people).toBe(2);
  });
  it('khoảng kỳ: tháng, quý', () => {
    expect(periodRange('2026-02')).toEqual({ from: '2026-02', to: '2026-02' });
    expect(periodRange('2026-Q3')).toEqual({ from: '2026-07', to: '2026-09' });
    expect(periodRange('2026-13')).toBeNull();
  });
});
