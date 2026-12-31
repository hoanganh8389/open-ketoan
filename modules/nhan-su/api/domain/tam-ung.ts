/**
 * Kiểm chi tạm ứng / chi lương — hàm thuần (PHASE-044 G03, G07; tài liệu nghiệp vụ lương §5.1 bước 1–2; phiếu NT-NS-001).
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07 (S044-16, S044-20): trần tạm ứng theo công đã làm, chặn chi chuyển khoản sau khi đổi số tài khoản (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

// [2026-12-21 07:52 PM khanhtd] PHASE-044 — G03, G07 / NT-NS-001: số tài khoản đổi trước ngày chi ít nhất N ngày làm việc; trần tạm ứng theo số tiền; công nhập tay (kế toán trả lời 21/12) (đóng góp)
import { lastDayOf } from './bao-hiem.js';
import { addDays } from './nghi-viec.js';
import { isWorkday } from './rules.js';

/** Trần tạm ứng mỗi người mỗi kỳ khi chưa cài (kế toán chốt 21/12/2026). */
export const DEFAULT_ADVANCE_MAX = 5_000_000; // library-ok: mức tạm ứng tối đa của đơn vị (kế toán chốt 21/12/2026), không phải ngưỡng thanh toán không tiền mặt
/** Số ngày làm việc tối thiểu từ lúc đổi số tài khoản tới ngày chi khi chưa cài (kế toán chốt 21/12/2026). */
export const DEFAULT_HOLD_WORKDAYS = 1;

// [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày làm việc bỏ cả Chủ nhật và ngày lễ, Tết khai ở NSU09 (đóng góp)
/** Số ngày làm việc phải đổi số tài khoản trước ngày chi + ngày lễ, Tết của đơn vị (NSU09). */
export type BankHold = { days: number; holidays: readonly string[] };

/**
 * Chi chuyển khoản vào số tài khoản vừa đổi: số phải đổi trước ngày chi ít nhất `holdDays` ngày làm việc.
 * Ví dụ holdDays = 1: đổi thứ Sáu thì thứ Bảy chi được; đổi Chủ nhật thì thứ Hai chưa chi được, thứ Ba chi được; đổi cùng ngày chi thì chặn.
 * `changedOn` trống (số nhập lúc tạo hồ sơ) hoặc holdDays = 0 → không chặn.
 */
export function bankHoldBlocks(changedOn: string | null, payDate: string, hold: BankHold): boolean {
  const holdDays = hold.days;
  if (!changedOn || !(holdDays > 0)) return false;
  let latest = payDate; // ngày muộn nhất được đổi: ngày làm việc thứ holdDays trước ngày chi
  for (let k = 0; k < holdDays;) {
    latest = addDays(latest, -1);
    if (isWorkday(latest, hold.holidays)) k += 1;
  }
  return changedOn > latest;
}

/** Ngày đầu tiên chi chuyển khoản được sau khi đổi số tài khoản. */
export function bankHoldUntil(changedOn: string, hold: BankHold): string {
  let day = changedOn;
  while (bankHoldBlocks(changedOn, day, hold)) day = addDays(day, 1);
  return day;
}

/** Công nhập tay của kỳ tính tới ngày chi: không quá số ngày làm việc từ đầu kỳ tới ngày chi (số nhập có thể là công cả tháng). */
export function enteredDaysUntil(period: string, entered: number, payDate: string, holidays: readonly string[] = []): number {
  const last = payDate < lastDayOf(period) ? payDate : lastDayOf(period);
  if (payDate >= lastDayOf(period)) return entered;
  let days = 0;
  for (let d = `${period}-01`; d <= last; d = addDays(d, 1)) if (isWorkday(d, holidays)) days += 1;
  return Math.min(entered, days);
}

/**
 * Trần tạm ứng của một người trong kỳ = công hưởng lương tới ngày chi × đơn giá ngày; đơn giá ngày = (lương HĐ + phụ cấp tính BHXH) / công chuẩn.
 * Làm tròn đồng. Công chuẩn ≤ 0 → 0 (không tạm ứng được).
 */
export function advanceCap(i: { baseSalary: number; insAllowance: number; standardDays: number; workedDays: number }): number {
  if (!(i.standardDays > 0) || !(i.workedDays > 0)) return 0;
  return roundMoney(((i.baseSalary + i.insAllowance) * i.workedDays) / i.standardDays);
}
