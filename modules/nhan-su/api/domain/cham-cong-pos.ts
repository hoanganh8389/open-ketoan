/**
 * Đổi lượt chấm công POS ra ngày công (PHASE-044 B12, NT-NS-018 §6). Hàm thuần, không đọc CSDL.
 *
 * Theo phương án đề xuất, **chờ kế toán chốt** Q-CC-1…Q-CC-4:
 * - Q-CC-1: POS "nghỉ có phép" → P; "nghỉ không phép" → V.
 * - Q-CC-2: một ngày nhiều ca → cộng số công các ca đã có giờ vào và giờ ra; ≥ 1 → X, ≥ 0,5 → X/2; giờ làm thêm = tổng phút làm thêm POS.
 *   Ngày nghỉ tuần / lễ có chấm: giữ N / L, toàn bộ giờ làm thành giờ làm thêm (loại làm thêm suy từ mã công của ngày).
 * - Q-CC-3: có vào, không có ra (POS "chấm công thiếu") → không điền, đưa vào danh sách cần xem; "chưa chấm công" của ngày đã xếp lịch → V.
 * - Q-CC-4: chấm ở POS cửa hàng khác → HT, cửa hàng được hỗ trợ = cửa hàng của lượt chấm.
 * Trường hợp không đoán được (ca chưa xong, ít hơn nửa công, vừa nghỉ vừa làm, chấm ở hai cửa hàng, hỗ trợ nửa ngày) → cần xem, không điền.
 */
// [2026-12-24 11:25 AM khanhtd] PHASE-044 — B12 (S044-38): đổi lượt chấm POS ra ngày công theo phương án đề xuất Q-CC-1…4 (đóng góp)
import type { DayCode } from './cham-cong.js';

export type PosPunch = {
  branchCode: string; checkIn: string | null; checkOut: string | null; leaveType: '' | 'co_phep' | 'khong_phep';
  status: string; workValue: number; overtimeMinutes: number; workedMinutes: number; isDeleted: boolean;
};

/** Lý do một ngày có lượt chấm nhưng không điền được (mã ổn định; màn dịch qua `ccpos.lay.ly.<mã>`). */
export const POS_REVIEW = ['missing_out', 'not_finished', 'too_little', 'leave_and_work', 'two_branches', 'support_half'] as const;
export type PosReview = (typeof POS_REVIEW)[number];

export type PosDay =
  | { kind: 'none' }
  | { kind: 'review'; reason: PosReview }
  | { kind: 'day'; code: DayCode; otHours: number; supportBranch: string | null; punches: number; /** Ngày G: giờ làm (không gồm làm thêm). */ workHours?: number };

const UNFINISHED = new Set(['dang_lam', 'chua_vao', 'lich']);
const hours = (min: number) => Math.min(24, Math.round((min / 60) * 100) / 100);

/**
 * Ngày công của một nhân viên một ngày từ các lượt chấm POS của ngày đó.
 * `defaultCode` = mã mặc định của lịch bảng công (X / N / L); `homeBranch` = chi nhánh của bảng công.
 */
export function posDay(punches: readonly PosPunch[], defaultCode: DayCode, homeBranch: string): PosDay {
  const live = punches.filter((p) => !p.isDeleted);
  if (!live.length) return { kind: 'none' };
  const leave = live.filter((p) => p.leaveType !== '');
  const work = live.filter((p) => p.leaveType === '' && p.status !== 'chua_cham');
  const absent = live.filter((p) => p.leaveType === '' && p.status === 'chua_cham');
  if (leave.length && work.length) return { kind: 'review', reason: 'leave_and_work' };
  if (leave.length) {
    const code: DayCode = leave.some((p) => p.leaveType === 'co_phep') ? 'P' : 'V';
    return { kind: 'day', code, otHours: 0, supportBranch: null, punches: live.length };
  }
  if (!work.length) return absent.length ? { kind: 'day', code: 'V', otHours: 0, supportBranch: null, punches: live.length } : { kind: 'none' };
  if (work.some((p) => UNFINISHED.has(p.status))) return { kind: 'review', reason: 'not_finished' };
  if (work.some((p) => p.status === 'thieu' || !p.checkIn || !p.checkOut)) return { kind: 'review', reason: 'missing_out' };

  const branchesAway = [...new Set(work.map((p) => p.branchCode).filter((b) => b !== homeBranch))];
  if (branchesAway.length > 1 || (branchesAway.length === 1 && work.some((p) => p.branchCode === homeBranch))) return { kind: 'review', reason: 'two_branches' };
  const support = branchesAway[0] ?? null;

  const worked = work.reduce((s, p) => s + p.workedMinutes, 0);
  if (defaultCode === 'N' || defaultCode === 'L') {
    return { kind: 'day', code: defaultCode, otHours: hours(worked), supportBranch: null, punches: live.length };
  }
  const units = work.reduce((s, p) => s + p.workValue, 0);
  const ot = hours(work.reduce((s, p) => s + p.overtimeMinutes, 0));
  if (units >= 1) return { kind: 'day', code: support ? 'HT' : 'X', otHours: ot, supportBranch: support, punches: live.length };
  if (units >= 0.5) {
    if (support) return { kind: 'review', reason: 'support_half' };
    return { kind: 'day', code: 'X/2', otHours: ot, supportBranch: null, punches: live.length };
  }
  // [2026-12-30 09:19 AM khanhtd] PHASE-044 — chưa đủ nửa công: ghi G kèm giờ làm thật (không gồm làm thêm) (đóng góp)
  const regular = hours(Math.max(0, worked - work.reduce((s, p) => s + p.overtimeMinutes, 0)));
  if (!support && regular > 0) return { kind: 'day', code: 'G', otHours: ot, supportBranch: null, punches: live.length, workHours: regular };
  return { kind: 'review', reason: 'too_little' };
}
