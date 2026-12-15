// [2026-12-11 03:00 PM khanhtd] PHASE-044 — B8 (S044-10): golden §10.3 lương tháng 13 — thuế tháng gộp, thưởng miễn thuế, kiểm đầu đợt (đóng góp)
import { describe, expect, it } from 'vitest';
import { computePay, type PayInput, type PayParams } from '../api/domain/luong.js';
import { NO_PRIOR, applyMonthTax, checkBonusHead, releaseDue, sameMonthBasis, suggest13th } from '../api/domain/thuong.js';

const P: PayParams = {
  hoursPerDay: 8, otRatePct: { weekday: 150, weekend: 200, holiday: 300 }, nightPct: 30, otNightPct: 20, otMonthCap: 40, otYearCap: 200,
  ins: { bhxhEmp: 8, bhytEmp: 1.5, bhtnEmp: 1, bhxhCo: 17.5, bhytCo: 3, bhtnCo: 1, kpcdCo: 2 },
  baseRef: 2_530_000, capBhxhFactor: 20, capBhtnFactor: 20, minWage: 5_310_000, noContribDays: 14, unionFee: { pct: 1, capPctOfBaseRef: 10 },
  pit: {
    brackets: [
      { upTo: 10_000_000, ratePct: 5 }, { upTo: 30_000_000, ratePct: 10 }, { upTo: 60_000_000, ratePct: 20 },
      { upTo: 100_000_000, ratePct: 30 }, { upTo: null, ratePct: 35 },
    ],
    selfDeduction: 15_500_000, dependentDeduction: 6_200_000, otExemptFull: false, mealExemptMax: 730_000,
    nonResidentPct: 20, casualPct: 10, casualThreshold: 5_000_000,
  },
  recoveryMaxPct: 30,
};
/** Đợt thưởng tính như service: lương 0, không BH, không đoàn phí. */
const bonusP: PayParams = { ...P, unionFee: { pct: 0, capPctOfBaseRef: 0 }, noContribDays: 1, pit: { ...P.pit, mealExemptMax: null }, recoveryMaxPct: 100 };
const bonus = (amount: number, exempt = false, dependents = 1) => computePay({
  baseSalary: 0, insAllowance: 0, insured: false, standardDays: 1, paidDays: 0, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0,
  items: [{ code: 'THUONG', label: 'Lương tháng 13', amount, tax: exempt ? 'exempt' : 'taxable' }],
  unionMember: false, dependents, advance: 0, recovery: 0, otherDeductions: 0,
}, bonusP);

/** Cửa hàng trưởng CH-A ở §8 (thu nhập tính thuế tháng 5.485.200). */
const chA: PayInput = {
  baseSalary: 18_200_000, insAllowance: 1_560_000, standardDays: 26, paidDays: 25, unpaidDays: 1, otHours: { weekend: 8 }, nightHours: 0, otNightHours: 0,
  items: [
    { code: 'NANG_SUAT', label: 'Lương năng suất', amount: 9_000_000, tax: 'taxable' },
    { code: 'AN_CA', label: 'Tiền ăn giữa ca', amount: 730_000, tax: 'meal' },
    { code: 'DIEN_THOAI', label: 'Hỗ trợ điện thoại', amount: 500_000, tax: 'taxable' },
  ],
  unionMember: true, dependents: 1, advance: 5_000_000, recovery: 0, otherDeductions: 0,
};

describe('PHASE-044 B8 — §10.3 lương tháng 13 chi cùng kỳ lương', () => {
  const salary = computePay(chA, P);
  const prior = { taxable: salary.taxableIncome, insurance: salary.deductions.insurance, pit: salary.pit, runs: ['101'] };
  const x = applyMonthTax(bonus(18_200_000), prior, P.pit);

  it('tháng bình thường: TNTT 5.485.200, thuế 274.260', () => {
    expect(salary.assessable).toBe(5_485_200);
    expect(salary.pit).toBe(274_260);
  });
  it('tháng chi lương 13: TNTT tháng 23.685.200, thuế tháng 1.868.520, đợt thưởng khấu trừ 1.594.260', () => {
    expect(x.monthTax).toMatchObject({ assessable: 23_685_200, pit: 1_868_520, withheldBefore: 274_260, runs: ['101'] });
    expect(x.pit).toBe(1_594_260);
    expect(x.net).toBe(18_200_000 - 1_594_260);
    expect(x.employeeIns.total).toBe(0);
    expect(x.employerIns.total).toBe(0);
    expect(x.unionFee).toBe(0);
  });
  it('không có bảng trước: giảm trừ bản thân trong đợt thưởng, kết quả giữ nguyên', () => {
    const alone = applyMonthTax(bonus(18_200_000), NO_PRIOR, P.pit);
    expect(alone.assessable).toBe(0); // 18.200.000 − 15.500.000 − 6.200.000 < 0
    expect(alone.pit).toBe(0);
    expect(alone.monthTax.runs).toEqual([]);
  });
  it('NS_TH_EXEMPT: thưởng danh hiệu Nhà nước không cộng vào thu nhập chịu thuế (kế toán trưởng 2026-12-11)', () => {
    const e = applyMonthTax(bonus(18_200_000, true), prior, P.pit);
    expect(e.taxableIncome).toBe(0);
    expect(e.pit).toBe(0);
    expect(e.net).toBe(18_200_000);
  });
  it('bảng lương tính sau đợt thưởng: tính trên tổng tháng, trừ thuế đợt thưởng đã khấu trừ', () => {
    const b = bonus(18_200_000);
    const s = applyMonthTax(computePay(chA, P), { taxable: b.taxableIncome, insurance: 0, pit: b.pit, runs: ['202'] }, P.pit);
    expect(s.monthTax.pit).toBe(1_868_520);
    expect(s.pit + b.pit).toBe(1_868_520);
  });
  it('NS_BL_TAX_STALE: căn cứ thuế tháng đổi thì phải tính lại', () => {
    expect(sameMonthBasis(x.monthTax, prior)).toBe(true);
    expect(sameMonthBasis(x.monthTax, NO_PRIOR)).toBe(false);
    expect(sameMonthBasis(undefined, NO_PRIOR)).toBe(true);
    expect(sameMonthBasis(undefined, prior)).toBe(false);
  });
});

describe('PHASE-044 B8 — gợi ý, trích trước, kiểm đầu đợt', () => {
  it('lương 13 = Σ lương cơ bản các tháng có hợp đồng / 12', () => {
    expect(suggest13th(Array(12).fill(18_200_000))).toBe(18_200_000);
    expect(suggest13th(Array(6).fill(12_000_000))).toBe(6_000_000);
    expect(suggest13th([])).toBe(0);
  });
  it('hoàn nhập = đã trích − đã hoàn nhập, không âm', () => {
    expect(releaseDue(18_200_004, 0)).toBe(18_200_004);
    expect(releaseDue(1000, 1000)).toBe(0);
    expect(releaseDue(1000, 1500)).toBe(0);
  });
  it('NS_TH_BASIS / NS_TH_ACCRUAL_YEAR: căn cứ bắt buộc; lương 13 cần năm hưởng; thưởng khác không có năm hưởng', () => {
    const ok = { period: '2027-01', branchCode: 'CH-A', bonusKind: '13th' as const, title: 'Lương tháng 13 năm 2026', basis: 'Quy chế lương 2026', accrualYear: 2026 };
    expect(checkBonusHead(ok)).toEqual([]);
    expect(checkBonusHead({ ...ok, basis: ' ' }).map((f) => f.code)).toEqual(['NS_TH_BASIS']);
    expect(checkBonusHead({ ...ok, accrualYear: null }).map((f) => f.code)).toEqual(['NS_TH_ACCRUAL_YEAR']);
    expect(checkBonusHead({ ...ok, accrualYear: 2028 }).map((f) => f.code)).toEqual(['NS_TH_ACCRUAL_YEAR']);
    expect(checkBonusHead({ ...ok, bonusKind: 'other', accrualYear: 2026 }).map((f) => f.code)).toEqual(['NS_TH_ACCRUAL_KIND']);
    expect(checkBonusHead({ ...ok, exemptCategory: 'xyz' as never }).map((f) => f.code)).toEqual(['NS_TH_EXEMPT']);
  });
});
