// [2026-12-09 10:40 AM khanhtd] PHASE-044 — B2 (S044-4): golden bộ tính lương theo ví dụ §8, §10.3, §11.3 của bản mô tả nghiệp vụ (00 §8.2); tham số là giá trị thư viện 2026 truyền vào (đóng góp)
import { describe, expect, it } from 'vitest';
import { buildPayParams, checkRunInput, computePay, periodEnd, pitAnnual, pitProgressive, type PayInput, type PayParamCode, type PayParams } from '../api/domain/luong.js';

// Giá trị thư viện vn.tham-so-phap-ly tại 2026-11 (lương cơ sở 2.530.000 từ 2026-07-01); đoàn phí, ăn ca: cấu hình đơn vị.
const P: PayParams = {
  hoursPerDay: 8,
  otRatePct: { weekday: 150, weekend: 200, holiday: 300 },
  nightPct: 30, otNightPct: 20, otMonthCap: 40, otYearCap: 200,
  ins: { bhxhEmp: 8, bhytEmp: 1.5, bhtnEmp: 1, bhxhCo: 17.5, bhytCo: 3, bhtnCo: 1, kpcdCo: 2 },
  baseRef: 2_530_000, capBhxhFactor: 20, capBhtnFactor: 20, minWage: 5_310_000, noContribDays: 14,
  unionFee: { pct: 1, capPctOfBaseRef: 10 },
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

/** §8: cửa hàng trưởng CH-A, vùng I, tháng 11/2026, 1 người phụ thuộc, đoàn viên. */
const chA: PayInput = {
  baseSalary: 18_200_000, insAllowance: 1_560_000, standardDays: 26, paidDays: 25, unpaidDays: 1,
  otHours: { weekend: 8 }, nightHours: 0, otNightHours: 0,
  items: [
    { code: 'NANG_SUAT', label: 'Lương năng suất', amount: (27_000_000 * 48) / 144, tax: 'taxable' },
    { code: 'AN_CA', label: 'Tiền ăn giữa ca', amount: 730_000, tax: 'meal' },
    { code: 'DIEN_THOAI', label: 'Hỗ trợ điện thoại', amount: 500_000, tax: 'taxable' },
  ],
  unionMember: true, dependents: 1, advance: 5_000_000, recovery: 0, otherDeductions: 0,
};

describe('PHASE-044 B2 — bộ tính lương, ví dụ §8 của bản mô tả', () => {
  const x = computePay(chA, P);
  it('8.1 tổng thu nhập 30.750.000', () => {
    expect(x.hourRate).toBe(95_000);
    expect(Object.fromEntries(x.earnings.map((l) => [l.code, l.amount]))).toEqual({
      LUONG_CB: 17_500_000, PHU_CAP_BH: 1_500_000, OT_WEEKEND: 1_520_000, NANG_SUAT: 9_000_000, AN_CA: 730_000, DIEN_THOAI: 500_000,
    });
    expect(x.gross).toBe(30_750_000);
  });
  it('8.2 bảo hiểm, KPCĐ, đoàn phí theo mức HĐLĐ (nghỉ 1 ngày không làm giảm mức đóng)', () => {
    expect(x.insSalary).toEqual({ bhxh: 19_760_000, bhtn: 19_760_000, contributes: true });
    expect(x.employeeIns).toEqual({ bhxh: 1_580_800, bhyt: 296_400, bhtn: 197_600, total: 2_074_800 });
    expect(x.employerIns).toEqual({ bhxh: 3_458_000, bhyt: 592_800, bhtn: 197_600, kpcd: 395_200, total: 4_643_600 });
    expect(x.unionFee).toBe(197_600);
  });
  it('8.3 TNCN khi chỉ miễn phần làm thêm cao hơn giờ thường: 274.260', () => {
    expect(x.exempt).toEqual({ meal: 730_000, ot: 760_000, otHours: 8 });
    expect(x.taxableIncome).toBe(29_260_000);
    expect(x.assessable).toBe(5_485_200);
    expect(x.pit).toBe(274_260);
  });
  it('8.4 thực lĩnh 28.203.340, chuyển khoản 23.203.340; chi phí doanh nghiệp 35.393.600', () => {
    expect(x.net).toBe(28_203_340);
    expect(x.transfer).toBe(23_203_340);
    expect(x.employerCost).toBe(35_393_600);
    expect(x.findings).toEqual([]);
  });
  it('8.5 số dư 334 sau các bút toán bằng 0', () => {
    const credit334 = x.gross;
    const debit334 = x.employeeIns.total + x.unionFee + x.pit + x.advance + x.transfer;
    expect(credit334 - debit334).toBe(0);
  });
  it('Q044-6: thư viện 2026 miễn toàn bộ tiền làm thêm giờ → thuế 236.260', () => {
    const y = computePay(chA, { ...P, pit: { ...P.pit, otExemptFull: true } });
    expect(y.exempt.ot).toBe(1_520_000);
    expect(y.assessable).toBe(4_725_200);
    expect(y.pit).toBe(236_260);
    expect(y.net).toBe(28_241_340);
  });
});

describe('PHASE-044 B2 — thuế lũy tiến từ bảng bậc', () => {
  it('khớp công thức rút gọn ở mọi bậc (0,5 / 3,5 / 9,5 / 14,5 triệu)', () => {
    const quick = (t: number) => t <= 10e6 ? 0.05 * t : t <= 30e6 ? 0.1 * t - 0.5e6 : t <= 60e6 ? 0.2 * t - 3.5e6 : t <= 100e6 ? 0.3 * t - 9.5e6 : 0.35 * t - 14.5e6;
    for (const t of [0, 5_485_200, 10_000_000, 23_685_200, 30_000_000, 45_000_000, 60_000_000, 99_999_999, 150_000_000]) {
      expect(pitProgressive(t, P.pit.brackets)).toBe(Math.round(quick(t)));
    }
  });
  it('§10.3 tháng chi lương tháng 13: thuế 1.868.520; quyết toán năm 4.201.120, hoàn 684.260', () => {
    expect(pitProgressive(5_485_200 + 18_200_000, P.pit.brackets)).toBe(1_868_520);
    const year = pitAnnual(5_485_200 * 12 + 18_200_000, P.pit.brackets);
    expect(year).toBe(4_201_120);
    expect(11 * 274_260 + 1_868_520 - year).toBe(684_260);
  });
});

describe('PHASE-044 B2 — trường hợp biên', () => {
  it('§11.3 quyết toán nghỉ việc: không đóng BH tháng nghỉ 14 ngày, không thuế → 5.384.615', () => {
    const x = computePay({
      baseSalary: 7_000_000, insAllowance: 0, standardDays: 26, paidDays: 17, unpaidDays: 14,
      otHours: {}, nightHours: 0, otNightHours: 0,
      items: [{ code: 'PHEP_TT', label: 'Tiền phép chưa nghỉ', amount: (7_000_000 / 26) * 3, tax: 'taxable' }],
      unionMember: false, dependents: 0, advance: 0, recovery: 0, otherDeductions: 0,
    }, P);
    expect(x.earnings.map((l) => l.amount)).toEqual([4_576_923, 807_692]);
    expect(x.insSalary.contributes).toBe(false);
    expect(x.employeeIns.total + x.employerIns.total).toBe(0);
    expect(x.pit).toBe(0);
    expect(x.net).toBe(5_384_615);
  });
  it('13 ngày không lương thì vẫn đóng đủ (quy tắc 14 ngày)', () => {
    const x = computePay({ ...chA, unpaidDays: 13 }, P);
    expect(x.insSalary.contributes).toBe(true);
  });
  it('trần đóng: BHXH, BHYT ≤ 20 × lương cơ sở; BHTN ≤ 20 × lương tối thiểu vùng; đoàn phí ≤ 10% lương cơ sở', () => {
    const x = computePay({ ...chA, baseSalary: 150_000_000, insAllowance: 0 }, P);
    expect(x.insSalary.bhxh).toBe(50_600_000);
    expect(x.insSalary.bhtn).toBe(106_200_000);
    expect(x.unionFee).toBe(253_000);
  });
  it('chặn: thu hồi bồi thường quá 30%, tạm ứng lớn hơn thực lĩnh, thực lĩnh âm', () => {
    const codes = (inp: Partial<PayInput>) => computePay({ ...chA, ...inp }, P).findings.filter((f) => f.level === 'block').map((f) => f.code);
    expect(codes({ recovery: 9_000_000 })).toEqual(['NS_LUONG_RECOVERY_CAP']);
    expect(codes({ advance: 29_000_000 })).toEqual(['NS_LUONG_ADVANCE_OVER']);
    expect(codes({ otherDeductions: 40_000_000, advance: 0 })).toEqual(['NS_LUONG_NET_NEGATIVE']);
    expect(codes({ paidDays: 27 })).toContain('NS_LUONG_PAID_DAYS');
    // Bản mô tả nghiệp vụ: tổng công hưởng lương ≤ công chuẩn + ngày lễ
    expect(codes({ paidDays: 27, holidayDays: 1 })).not.toContain('NS_LUONG_PAID_DAYS');
    expect(codes({ paidDays: 28, holidayDays: 1 })).toContain('NS_LUONG_PAID_DAYS');
  });
});

// [2026-12-09 11:45 AM khanhtd] PHASE-044 — B2 (S044-4): ghép tham số từ mã thư viện + chính sách đơn vị; kiểm đầu vào bảng lương (đóng góp)
describe('PHASE-044 B2 — ghép tham số kỳ lương từ thư viện', () => {
  const lib: Record<PayParamCode, number> = {
    GIO_LAM_VIEC_NGAY: 8, LAM_THEM_NGAY_THUONG: 150, LAM_THEM_NGHI_TUAN: 200, LAM_THEM_LE_TET: 300, LAM_DEM_THEM: 30, LAM_THEM_DEM_THEM: 20,
    GIOI_HAN_LAM_THEM_THANG: 40, BHXH_NLD: 8, BHYT_NLD: 1.5, BHTN_NLD: 1, BHXH_DN_HUU_TRI_TU_TUAT: 14, BHXH_DN_OM_DAU_THAI_SAN: 3, BHXH_DN_TNLD_BNN: 0.5,
    BHYT_DN: 3, BHTN_DN: 1, TY_LE_KPCD: 2, LUONG_CO_SO: P.baseRef, HE_SO_TRAN_BHXH: 20, HE_SO_TRAN_BHTN: 20,
    LUONG_TOI_THIEU_VUNG_I: P.minWage, LUONG_TOI_THIEU_VUNG_II: 1, LUONG_TOI_THIEU_VUNG_III: 2, LUONG_TOI_THIEU_VUNG_IV: 3,
    TNCN_BAC_1_DEN: 10_000_000, TNCN_BAC_2_DEN: 30_000_000, TNCN_BAC_3_DEN: 60_000_000, TNCN_BAC_4_DEN: 100_000_000,
    TNCN_THUE_SUAT_1: 5, TNCN_THUE_SUAT_2: 10, TNCN_THUE_SUAT_3: 20, TNCN_THUE_SUAT_4: 30, TNCN_THUE_SUAT_5: 35,
    TNCN_GIAM_TRU_BAN_THAN: P.pit.selfDeduction, TNCN_GIAM_TRU_NPT: P.pit.dependentDeduction, TNCN_MIEN_LAM_THEM_BAN_DEM: 0,
    TNCN_THUE_SUAT_KHONG_CU_TRU: 20, TNCN_TY_LE_VANG_LAI: 10, TNCN_NGUONG_KHAU_TRU_VANG_LAI: 5_000_000,
  };
  const policy = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };
  it('mã thư viện + chính sách → đúng bộ tham số của golden (BHXH doanh nghiệp = tổng ba quỹ)', () => {
    expect(buildPayParams(lib, 1, policy)).toEqual(P);
  });
  it('vùng lương chọn đúng lương tối thiểu; TNCN_MIEN_LAM_THEM_BAN_DEM = 1 → miễn toàn bộ', () => {
    expect(buildPayParams(lib, 3, policy).minWage).toBe(2);
    expect(buildPayParams({ ...lib, TNCN_MIEN_LAM_THEM_BAN_DEM: 1 }, 1, policy).pit.otExemptFull).toBe(true);
  });
  it('ngày cuối kỳ: tháng 2 năm nhuận / không nhuận, tháng 12', () => {
    expect([periodEnd('2028-02'), periodEnd('2026-02'), periodEnd('2026-12')]).toEqual(['2028-02-29', '2026-02-28', '2026-12-31']);
  });
  it('checkRunInput: kỳ sai dạng, công chuẩn ngoài 1–31, chính sách ngoài khoảng', () => {
    expect(checkRunInput({ period: '2026-11', standardDays: 26, policy })).toEqual([]);
    expect(checkRunInput({ period: '2026-13', standardDays: 32, policy: { ...policy, noContribDays: 0, mealExemptMax: -1, recoveryMaxPct: 101 } }).map((f) => f.field))
      .toEqual(['period', 'standardDays', 'policy.noContribDays', 'policy.mealExemptMax', 'policy.recoveryMaxPct']);
  });
});

// [2026-12-11 11:10 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: miễn thuế làm thêm theo giới hạn BLLĐ; BH tháng vào giữa chừng (đóng góp)
describe('kế toán trưởng 2026-12-11', () => {
  it('làm thêm vượt giới hạn tháng: vẫn trả, chỉ nhắc; phần vượt không miễn thuế', () => {
    const x = computePay({ ...chA, otHours: { weekend: 48 } }, P);
    expect(x.findings.map((f) => [f.code, f.level])).toEqual([['NS_LUONG_OT_CAP', 'warn']]);
    expect(x.exempt.otHours).toBe(40);
    expect(x.exempt.ot).toBe(Math.round(95_000 * 40)); // phần chênh 100% của 40 giờ
    expect(x.earnings.find((l) => l.code === 'OT_WEEKEND')!.amount).toBe(95_000 * 48 * 2);
  });
  it('giới hạn ngày (bảng công) và năm (bảng lương các kỳ trước)', () => {
    const d = computePay({ ...chA, otHours: { weekday: 10 }, otEligibleHours: { weekday: 6 } }, P);
    expect([d.exempt.otHours, d.findings.map((f) => f.code)]).toEqual([6, ['NS_LUONG_OT_DAY_CAP']]);
    const y = computePay({ ...chA, otYearUsed: 196 }, P);
    expect([y.exempt.otHours, y.findings.map((f) => f.code)]).toEqual([4, ['NS_LUONG_OT_YEAR_CAP']]);
    expect(computePay({ ...chA, otYearUsed: 196 }, { ...P, otYearCap: 300 }).exempt.otHours).toBe(8);
  });
  it('vào / nghỉ giữa tháng: đóng BH khi công hưởng lương từ 14 ngày', () => {
    expect(computePay({ ...chA, partialMonth: true, paidDays: 14, unpaidDays: 0 }, P).insSalary.contributes).toBe(true);
    expect(computePay({ ...chA, partialMonth: true, paidDays: 13, unpaidDays: 0 }, P).insSalary.contributes).toBe(false);
    expect(computePay({ ...chA, partialMonth: true, paidDays: 13, unpaidDays: 0 }, P).employeeIns.total).toBe(0);
  });
});

