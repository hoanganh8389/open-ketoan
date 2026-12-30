/** PHASE-044 G03 / G07 — hàm thuần: chặn chi chuyển khoản sau khi đổi số tài khoản, trần tạm ứng theo công đã làm (phiếu NT-NS-001). */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07: test hàm thuần (đóng góp)
import { describe, expect, it } from 'vitest';
import { advanceCap, bankHoldBlocks, bankHoldUntil, enteredDaysUntil } from '../api/domain/tam-ung.js';

// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G03, B1: đổi số tài khoản trước ngày chi ít nhất N ngày làm việc; công nhập tay (kế toán trả lời 21/12) (đóng góp)
// 2026-11-10 là thứ Ba, 2026-11-14 thứ Bảy, 2026-11-15 Chủ nhật, 2026-11-16 thứ Hai.
describe('bankHoldBlocks — đổi số tài khoản trước ngày chi ít nhất N ngày làm việc', () => {
  it.each([
    ['2026-11-10', '2026-11-10', 1, true], ['2026-11-10', '2026-11-11', 1, false], ['2026-11-10', '2026-11-09', 1, true],
    ['2026-11-14', '2026-11-16', 1, false], ['2026-11-15', '2026-11-16', 1, true], ['2026-11-15', '2026-11-17', 1, false],
    ['2026-11-13', '2026-11-16', 2, false], ['2026-11-14', '2026-11-16', 2, true],
  ])('đổi %s, chi %s, %s ngày làm việc → chặn %s', (changed, pay, days, blocked) => {
    expect(bankHoldBlocks(changed, pay, { days, holidays: [] })).toBe(blocked);
  });
  it('số nhập lúc tạo hồ sơ (không có ngày đổi) hoặc cài đặt 0 ngày → không chặn', () => {
    expect(bankHoldBlocks(null, '2026-11-10', { days: 1, holidays: [] })).toBe(false);
    expect(bankHoldBlocks('2026-11-10', '2026-11-10', { days: 0, holidays: [] })).toBe(false);
  });
  it('ngày chi được đầu tiên: đổi thứ Ba → thứ Tư; đổi Chủ nhật → thứ Ba; qua cuối tháng', () => {
    const h1 = { days: 1, holidays: [] };
    expect([bankHoldUntil('2026-11-10', h1), bankHoldUntil('2026-11-15', h1), bankHoldUntil('2026-11-30', h1)]).toEqual(['2026-11-11', '2026-11-17', '2026-12-01']);
  });
});

// [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày lễ, Tết không là ngày làm việc (đóng góp)
describe('E3 — ngày lễ, Tết của đơn vị không là ngày làm việc', () => {
  it('đổi số thứ Tư 30/12 (khai là ngày nghỉ), chi thứ Năm 31/12 → chặn; không khai ngày nghỉ → chi được', () => {
    expect(bankHoldBlocks('2026-12-30', '2026-12-31', { days: 1, holidays: ['2026-12-30'] })).toBe(true);
    expect(bankHoldBlocks('2026-12-30', '2026-12-31', { days: 1, holidays: [] })).toBe(false);
    expect(bankHoldUntil('2027-01-01', { days: 1, holidays: ['2027-01-01'] })).toBe('2027-01-03'); // đổi ngày lễ thì tính như đổi ngày làm việc kế tiếp (02/01)
  });
  it('công nhập tay tới ngày chi bỏ ngày lễ: 1–12/11 có 10 ngày làm việc, khai 02/11 là lễ → 9', () => {
    expect(enteredDaysUntil('2026-11', 25, '2026-11-12', ['2026-11-02'])).toBe(9);
  });
});

describe('enteredDaysUntil — công nhập tay tính tới ngày chi', () => {
  it('nhập cả tháng 25 công, chi 12/11 → 10 ngày làm việc (trừ Chủ nhật 1/11, 8/11); nhập 6 công thì 6; chi cuối kỳ thì đủ 25', () => {
    expect([enteredDaysUntil('2026-11', 25, '2026-11-12'), enteredDaysUntil('2026-11', 6, '2026-11-12'), enteredDaysUntil('2026-11', 25, '2026-11-30'), enteredDaysUntil('2026-11', 25, '2026-12-05')])
      .toEqual([10, 6, 25, 25]);
  });
  it('chi trước khi vào kỳ → chưa có công', () => {
    expect(enteredDaysUntil('2026-11', 25, '2026-10-30')).toBe(0);
  });
});

describe('advanceCap — công đã làm × (lương HĐ + phụ cấp tính BH) / công chuẩn', () => {
  it('26.000.000, 26 công chuẩn, 10 công → 10.000.000', () => {
    expect(advanceCap({ baseSalary: 26_000_000, insAllowance: 0, standardDays: 26, workedDays: 10 })).toBe(10_000_000);
  });
  it('có phụ cấp, nửa công, làm tròn đồng', () => {
    expect(advanceCap({ baseSalary: 10_000_000, insAllowance: 1_000_000, standardDays: 26, workedDays: 7.5 })).toBe(3_173_077);
  });
  it('chưa có công hoặc công chuẩn 0 → 0', () => {
    expect(advanceCap({ baseSalary: 10_000_000, insAllowance: 0, standardDays: 26, workedDays: 0 })).toBe(0);
    expect(advanceCap({ baseSalary: 10_000_000, insAllowance: 0, standardDays: 0, workedDays: 5 })).toBe(0);
  });
});
