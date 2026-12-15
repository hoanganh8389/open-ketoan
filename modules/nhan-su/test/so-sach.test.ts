// [2026-12-11 03:50 PM khanhtd] PHASE-044 — B4–B5: test thuần dựng chứng từ bảng lương / phiếu chi, số phải chi / phải nộp (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  buildPaymentDoc, buildPayrollDoc, checkPayrollDoc, checkPostingSettings, payrollDocKey, payrollDocNo, remitDue, salaryDue,
  type LineResult, type PayrollSource, type PostingSettings,
} from '../api/domain/so-sach.js';

const R1: LineResult = {
  gross: 10_000_000, employeeIns: { bhxh: 800_000, bhyt: 150_000, bhtn: 100_000 }, employerIns: { bhxh: 1_750_000, bhyt: 300_000, bhtn: 100_000, kpcd: 200_000 },
  unionFee: 100_000, pit: 0, recovery: 0, otherDeductions: 0, net: 8_850_000,
};
const R2: LineResult = {
  gross: 6_000_000.5, employeeIns: { bhxh: 480_000, bhyt: 90_000, bhtn: 60_000 }, employerIns: { bhxh: 1_050_000, bhyt: 180_000, bhtn: 60_000, kpcd: 120_000 },
  unionFee: 0, pit: 0, recovery: 200_000, otherDeductions: 0, net: 5_170_000.5,
};
const SRC: PayrollSource = {
  runId: '7', period: '2026-11', branchCode: 'CN01', docDate: '2026-11-30', version: 1,
  lines: [
    { employeeCode: 'NV1', costGroup: 'selling', orgUnitCode: 'PB-BH', partnerCode: null, result: R1 },
    { employeeCode: 'NV2', costGroup: 'admin', orgUnitCode: null, partnerCode: 'DT-NV2', result: R2 },
  ],
};
const ALL: PostingSettings = {
  remitInsurance: 'BHXH', remitUnion: 'CD', remitTax: 'CQT', reasonUnionFee: 'R-DP', reasonRecovery: 'R-TH', reasonOtherDeduction: null,
};

describe('so-sach — chứng từ bảng lương', () => {
  it('khoá và số chứng từ cố định theo bảng / kỳ / chi nhánh', () => {
    expect(payrollDocKey('7')).toBe('nhan-su:payroll:7');
    expect(payrollDocNo('2026-11', 'CN01')).toBe('BL-2026-11-CN01');
  });

  it('NS_SO_REASON_MISSING: có khoản trừ mà chưa khai lý do → chặn; không có khoản đó thì không đòi', () => {
    expect(checkPostingSettings(SRC, ALL)).toEqual([]);
    const miss = checkPostingSettings(SRC, { ...ALL, reasonUnionFee: null, reasonRecovery: null });
    expect(miss.map((f) => [f.code, f.field])).toEqual([['NS_SO_REASON_MISSING', 'settings.reasonUnionFee'], ['NS_SO_REASON_MISSING', 'settings.reasonRecovery']]);
  });

  it('dòng: advance = 0, đoàn phí → công đoàn, thu hồi → đối tượng của nhân viên; tổng cộng tới xu; cơ quan nhận ở remitTo', () => {
    const doc = buildPayrollDoc(SRC, ALL);
    expect(doc).toMatchObject({ docType: 'payroll', docKey: 'nhan-su:payroll:7', version: 1, remitTo: { insurance: 'BHXH', union: 'CD', tax: 'CQT' } });
    expect(doc.lines[0]).toMatchObject({ employeeCode: 'NV1', costGroup: 'selling', orgUnitCode: 'PB-BH', advance: 0, otherDeductions: [{ reasonCode: 'R-DP', amount: 100_000, partnerCode: 'CD' }] });
    expect(doc.lines[1]!.otherDeductions).toEqual([{ reasonCode: 'R-TH', amount: 200_000, partnerCode: 'DT-NV2' }]);
    expect(doc.lines[1]).not.toHaveProperty('orgUnitCode');
    expect(doc.totals).toEqual({ gross: 16_000_000.5, employerContrib: 3_760_000, net: 14_020_000.5, total: 19_760_000.5 });
    expect(checkPayrollDoc(doc)).toEqual([]);
  });

  it('NS_SO_NET_MISMATCH / NS_SO_EMPTY: thực lĩnh lệch phép trừ, bảng rỗng → chặn', () => {
    const bad = buildPayrollDoc({ ...SRC, lines: [{ ...SRC.lines[0]!, result: { ...R1, net: 8_850_001 } }] }, ALL);
    expect(checkPayrollDoc(bad).map((f) => [f.code, f.field])).toEqual([['NS_SO_NET_MISMATCH', 'lines[0].net']]);
    expect(checkPayrollDoc(buildPayrollDoc({ ...SRC, lines: [] }, ALL)).map((f) => f.code)).toEqual(['NS_SO_EMPTY']);
  });
});

describe('so-sach — chi lương, nộp cơ quan', () => {
  it('phải nộp: BH = người lao động + doanh nghiệp; KPCĐ = doanh nghiệp + đoàn phí; thuế = thuế khấu trừ', () => {
    expect(remitDue([R1, R2])).toEqual({ bhxh: 4_080_000, bhyt: 720_000, bhtn: 320_000, kpcd: 420_000, pit: 0 });
  });

  it('còn phải chi = thực lĩnh − tạm ứng nhập tay − tạm ứng đã chi − đã chi (tới xu, âm = chi vượt)', () => {
    expect(salaryDue(8_850_000, 0, 2_000_000, 0)).toBe(6_850_000);
    expect(salaryDue(5_170_000.5, 100_000.25, 0, 5_000_000)).toBe(70_000.25);
    expect(salaryDue(1_000, 0, 0, 1_500)).toBe(-500);
  });

  it('phiếu chi: manual_journal một dòng theo lý do; chi lương mang employee ở đầu; nộp cơ quan mang mã cơ quan ở dòng', () => {
    const pay = buildPaymentDoc({ docKey: 'nhan-su:pay:salary:1', docNo: 'CL-2026-11-1', branchCode: 'CN01', payDate: '2026-12-05', reasonCode: 'R-CL', amount: 6_850_000, description: 'Chi lương', employee: { code: 'NV1', name: 'A' } });
    expect(pay).toMatchObject({ docType: 'manual_journal', employee: { code: 'NV1' }, totals: { total: 6_850_000 }, lines: [{ lineKey: '1', reasonCode: 'R-CL', amount: 6_850_000 }] });
    expect(pay.lines[0]).not.toHaveProperty('partnerCode');
    const remit = buildPaymentDoc({ docKey: 'k', docNo: 'n', branchCode: 'CN01', payDate: '2026-12-10', reasonCode: 'R-BH', amount: 1, description: 'Nộp BHXH', partnerCode: 'BHXH' });
    expect(remit).not.toHaveProperty('employee');
    expect(remit.lines[0]).toMatchObject({ partnerCode: 'BHXH' });
  });
});
