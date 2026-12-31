// [2026-12-14 09:40 AM khanhtd] PHASE-044 — B10 (S044-12): golden §11.3 quyết toán nghỉ việc, thời hạn báo trước, trợ cấp thôi việc, hạn 14 ngày (đóng góp)
import { describe, expect, it } from 'vitest';
import { computePay, type PayParams } from '../api/domain/luong.js';
import { applyMonthTax } from '../api/domain/thuong.js';
import {
  addWorkdays, buildTermDocs, checkSettleInput, checkTermHead, checkTermPosting, compensationOf, earliestLastDay, fullMonths, leavePayout,
  noticeRule, payDeadline, settleItems, severanceOf, severanceYears, workdaysLeft,
} from '../api/domain/nghi-viec.js';

const P: PayParams = {
  hoursPerDay: 8, otRatePct: { weekday: 150, weekend: 200, holiday: 300 }, nightPct: 30, otNightPct: 20, otMonthCap: 40, otYearCap: 200,
  ins: { bhxhEmp: 8, bhytEmp: 1.5, bhtnEmp: 1, bhxhCo: 17.5, bhytCo: 3, bhtnCo: 1, kpcdCo: 2 },
  baseRef: 2_530_000, capBhxhFactor: 20, capBhtnFactor: 20, minWage: 5_310_000, noContribDays: 1, unionFee: { pct: 0, capPctOfBaseRef: 0 },
  pit: {
    brackets: [
      { upTo: 10_000_000, ratePct: 5 }, { upTo: 30_000_000, ratePct: 10 }, { upTo: 60_000_000, ratePct: 20 },
      { upTo: 100_000_000, ratePct: 30 }, { upTo: null, ratePct: 35 },
    ],
    selfDeduction: 15_500_000, dependentDeduction: 6_200_000, otExemptFull: false, mealExemptMax: null,
    nonResidentPct: 20, casualPct: 10, casualThreshold: 5_000_000,
  },
  recoveryMaxPct: 100,
};
/** Dòng quyết toán tính như service: lương 0, không BH, khoản từ settleItems, thuế gộp tháng với bảng lương cùng kỳ. */
const settle = (items: ReturnType<typeof settleItems>, recovery = 0, otherDeductions = 0) => computePay({
  baseSalary: 0, insAllowance: 0, insured: false, standardDays: 1, paidDays: 0, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0,
  items, unionMember: false, dependents: 0, advance: 0, recovery, otherDeductions,
}, P);

describe('Quyết toán nghỉ việc — ví dụ §11.3 (thu ngân CH-A, HĐ 24 tháng, lương 7.000.000, nghỉ 15/12/2026)', () => {
  const sev = severanceOf({
    reason: 'resign', serviceStart: '2025-01-01', lastDay: '2026-12-15', insuredMonths: 23, paidBeforeMonths: 0,
    monthlySalaries: [7_000_000, 7_000_000, 7_000_000, 7_000_000, 7_000_000, 7_000_000],
  });
  const leave = leavePayout(7_000_000, 26, 3);

  it('tiền phép chưa nghỉ 7.000.000 / 26 × 3 = 807.692', () => expect(leave).toBe(807_692));
  it('toàn bộ thời gian đã tham gia BHTN → trợ cấp thôi việc 0', () => {
    expect(sev.serviceMonths).toBe(23);
    expect(sev.eligible).toBe(false);
    expect(sev.legal).toBe(0);
  });
  it('thuế 0 (thu nhập tháng 5.384.615 dưới giảm trừ bản thân); thực lĩnh quyết toán = lương đến ngày nghỉ + phép = 5.384.615', () => {
    const salaryNet = Math.round((7_000_000 * 17) / 26); // 4.576.923 — bảng lương tháng (không BH: không làm ≥ 14 ngày làm việc)
    const items = settleItems({ leaveDays: 3, leaveRate: 7_000_000 / 26, severanceLegal: 0, severancePaid: 0, compensation: 0, shortage: 0, note: '' });
    const r = applyMonthTax(settle(items), { taxable: salaryNet, insurance: 0, pit: 0, runs: ['1'] }, P.pit);
    expect(r.gross).toBe(807_692);
    expect(r.pit).toBe(0);
    expect(salaryNet + r.net).toBe(5_384_615);
  });
  it('báo trước đủ 30 ngày (HĐ 24 tháng) — không cảnh báo', () => {
    const f = checkTermHead({ reason: 'resign', requestDate: '2026-11-15', lastDay: '2026-12-15', basis: 'Đơn xin nghỉ', contract: { kind: 'fixed_term', startDate: '2025-01-01', endDate: '2026-12-31' } });
    expect(f).toEqual([]);
  });
});

describe('Thời hạn báo trước (Điều 35)', () => {
  it('theo loại hợp đồng', () => {
    expect(noticeRule('indefinite', '2020-01-01', null).days).toBe(45);
    expect(noticeRule('fixed_term', '2025-01-01', '2026-12-31')).toMatchObject({ days: 30, unit: 'calendar' });
    expect(noticeRule('fixed_term', '2026-01-01', '2026-06-30')).toMatchObject({ days: 3, unit: 'working' });
    expect(noticeRule('probation', '2026-11-01', '2026-12-30').days).toBe(0);
  });
  it('3 ngày làm việc bỏ qua Chủ nhật', () => expect(earliestLastDay('2026-12-11', { days: 3, unit: 'working' })).toBe('2026-12-15'));
  it('thiếu báo trước → cảnh báo NS_NV_NOTICE_SHORT kèm ngày sớm nhất', () => {
    const f = checkTermHead({ reason: 'resign', requestDate: '2026-12-01', lastDay: '2026-12-10', basis: 'Đơn', contract: { kind: 'indefinite', startDate: '2020-01-01', endDate: null } });
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ code: 'NS_NV_NOTICE_SHORT', level: 'warn' });
    expect(f[0]!.title).toContain('2027-01-15');
  });
  it('kết thúc thử việc khi hợp đồng không phải thử việc → chặn; thiếu căn cứ → chặn', () => {
    const f = checkTermHead({ reason: 'probation_end', requestDate: '2026-12-01', lastDay: '2026-12-10', basis: ' ', contract: { kind: 'indefinite', startDate: '2020-01-01', endDate: null } });
    expect(f.map((x) => x.code).sort()).toEqual(['NS_NV_BASIS', 'NS_NV_REASON_KIND']);
  });
});

describe('Trợ cấp thôi việc (Điều 46, NĐ 145 Điều 8)', () => {
  it('làm tròn tháng lẻ: 1–5 tháng = 1/2 năm, từ 6 tháng = 1 năm', () => {
    expect([12, 13, 17, 18, 24, 0].map(severanceYears)).toEqual([1, 1.5, 1.5, 2, 2, 0]);
  });
  it('làm trước khi có BHTN: 30 tháng làm, 12 tháng đã đóng BHTN → 18 tháng = 2 năm × 1/2 × lương bình quân', () => {
    const s = severanceOf({ reason: 'mutual', serviceStart: '2024-01-01', lastDay: '2026-06-30', insuredMonths: 12, paidBeforeMonths: 0, monthlySalaries: [8e6, 8e6, 8e6, 9e6, 9e6, 9e6, 9e6] });
    expect(s).toMatchObject({ eligible: true, serviceMonths: 30, countedMonths: 18, years: 2, avgSalary: 8_666_667, legal: 8_666_667 });
  });
  it('nghỉ trái luật / sa thải / chưa đủ 12 tháng → không có trợ cấp', () => {
    const base = { serviceStart: '2020-01-01', lastDay: '2026-06-30', insuredMonths: 0, paidBeforeMonths: 0, monthlySalaries: [8e6] };
    expect(severanceOf({ ...base, reason: 'resign_unlawful' }).legal).toBe(0);
    expect(severanceOf({ ...base, reason: 'dismissal' }).legal).toBe(0);
    expect(severanceOf({ ...base, reason: 'resign', serviceStart: '2026-01-01' }).reasons[0]).toContain('chưa đủ 12 tháng');
  });
  it('phần chi cao hơn luật chịu thuế, phần luật không', () => {
    const items = settleItems({ leaveDays: 0, leaveRate: 0, severanceLegal: 8_000_000, severancePaid: 10_000_000, compensation: 0, shortage: 0, note: '' });
    expect(items).toEqual([
      { code: 'TCTV', label: 'Trợ cấp thôi việc theo luật', amount: 8_000_000, tax: 'exempt' },
      { code: 'TCTV_VUOT', label: 'Trợ cấp thôi việc chi cao hơn mức luật', amount: 2_000_000, tax: 'taxable' },
    ]);
    expect(settle(items).taxableIncome).toBe(2_000_000);
  });
});

describe('Bồi thường, khấu trừ, hạn thanh toán', () => {
  it('nghỉ trái luật: nửa tháng lương + lương ngày làm việc không báo trước', () => {
    expect(compensationOf(7_800_000, 26, '2026-12-10', '2026-12-15')).toEqual({ shortDays: 4, amount: 3_900_000 + 1_200_000 });
  });
  it('khấu trừ thiếu hụt cần biên bản', () => {
    expect(checkSettleInput({ leaveDays: 0, leaveRate: 0, severanceLegal: 0, severancePaid: 0, compensation: 0, shortage: 500_000, note: '' })[0]!.code).toBe('NS_NV_SHORTAGE_BASIS');
  });
  it('hạn 14 ngày làm việc kể từ ngày chấm dứt (trừ Chủ nhật), số ngày còn lại', () => {
    expect(payDeadline('2026-12-15')).toBe('2026-12-31');
    expect(addWorkdays('2026-12-12', 1)).toBe('2026-12-14');
    expect(payDeadline('2026-12-15', ['2026-12-25'])).toBe('2027-01-01'); // E3: ngày nghỉ 25/12 không đếm
    expect(workdaysLeft('2026-12-28', '2026-12-31', ['2026-12-30'])).toBe(2);
    expect(workdaysLeft('2026-12-28', '2026-12-31')).toBe(3);
    expect(workdaysLeft('2027-01-02', '2026-12-31')).toBe(-2);
    expect(fullMonths('2025-01-01', '2026-12-31')).toBe(24);
  });
  it('phiếu kế toán: phép, trợ cấp, thuế (đối tượng cơ quan thuế), thiếu hụt, bồi thường; thiếu lý do → chặn', () => {
    const src = { runId: '9', period: '2026-12', branchCode: 'CH-A', docDate: '2026-12-31', version: 1,
      lines: [{ employeeId: '5', employeeCode: 'NV5', employeeName: 'Nhân viên giả', leave: 807_692, severance: 0, pit: 0, recovery: 100_000, compensation: 0 }] };
    expect(checkTermPosting(src, { reasonTermLeave: null, reasonSeverance: null, reasonTermComp: null, reasonBonusPit: null, reasonRecovery: 'R', remitTax: null }).map((f) => f.field))
      .toEqual(['settings.reasonTermLeave']);
    const [doc] = buildTermDocs(src, { reasonTermLeave: 'PHEP', reasonSeverance: null, reasonTermComp: null, reasonBonusPit: null, reasonRecovery: 'THUHOI', remitTax: null });
    expect(doc).toMatchObject({ docType: 'manual_journal', docKey: 'nhan-su:nghi-viec:9:5', docNo: 'NV-2026-12-CH-A-9-1', employee: { code: 'NV5' }, totals: { total: 907_692 } });
    expect(doc!.lines.map((l) => l.lineKey)).toEqual(['leave', 'recovery']);
  });
});
