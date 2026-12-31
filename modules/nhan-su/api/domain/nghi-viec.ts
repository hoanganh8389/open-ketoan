/**
 * Nghỉ việc và quyết toán nghỉ việc (PHASE-044 B10, §11 bản mô tả nghiệp vụ) — hàm thuần, không chạm CSDL, không viết số tài khoản.
 *
 * - Hồ sơ nghỉ việc chạy hai luồng: bàn giao / thu hồi (danh sách kiểm) và quyết toán tiền. Đóng hồ sơ khi cả hai xong (§11 nguyên tắc).
 * - Thời hạn báo trước khi nhân viên đơn phương nghỉ (Điều 35 BLLĐ): HĐ không xác định thời hạn 45 ngày; HĐ từ 12 tháng 30 ngày;
 *   HĐ dưới 12 tháng 3 ngày làm việc; thử việc không phải báo trước. Thiếu thì cảnh báo (không chặn — người lập chọn lại lý do).
 * - Hạn thanh toán (Điều 48 BLLĐ): 14 ngày làm việc kể từ ngày chấm dứt HĐLĐ; nhắc trước 3 ngày làm việc.
 * - Lương đến ngày nghỉ, BH tháng nghỉ (quy tắc 14 ngày) tính ở bảng lương tháng như mọi người nghỉ giữa tháng (B2, B6). Bảng quyết toán
 *   nghỉ việc là một bảng riêng (payroll_runs kind = termination): tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường do nghỉ trái luật,
 *   khấu trừ thiếu hụt. Thuế tính gộp tháng với bảng lương cùng kỳ (Q044-7).
 * - Trợ cấp thôi việc (Điều 46 BLLĐ, NĐ 145/2020 Điều 8): làm thường xuyên từ đủ 12 tháng; thời gian tính = thời gian làm việc thực tế
 *   − thời gian tham gia BHTN − thời gian đã được chi trợ cấp; tháng lẻ 1–5 tháng = 1/2 năm, từ đủ 6 tháng = 1 năm; mỗi năm nửa tháng lương
 *   bình quân 6 tháng liền kề theo HĐLĐ. Phần theo luật không tính thuế; phần chi cao hơn chịu thuế (§11.1).
 * - Nghỉ trái luật (Điều 40): không trợ cấp thôi việc; bồi thường nửa tháng lương theo HĐ + lương những ngày không báo trước.
 * Các điểm chính sách chưa có trả lời của kế toán trưởng ghi ở docs/huong-dan/nhan-su.md mục "Còn chờ".
 */
// [2026-12-14 09:10 AM khanhtd] PHASE-044 — B10 (S044-12): thời hạn báo trước, hạn 14 ngày làm việc, tiền phép, trợ cấp thôi việc, bồi thường, chứng từ quyết toán (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { daysInclusive, isDay, isWorkday, workdaysInclusive, type ContractKind } from './rules.js';
import type { FixedItem } from './luong.js';

type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

/** Lý do chấm dứt HĐLĐ. */
export type TermReason = 'resign' | 'resign_unlawful' | 'mutual' | 'contract_end' | 'probation_end' | 'dismissal';
export const TERM_REASON: Record<TermReason, string> = {
  resign: 'Nhân viên đơn phương nghỉ, có báo trước',
  resign_unlawful: 'Nghỉ không báo trước / bỏ việc (trái luật)',
  mutual: 'Hai bên thoả thuận chấm dứt',
  contract_end: 'Hết hạn hợp đồng',
  probation_end: 'Kết thúc thử việc, không ký tiếp',
  dismissal: 'Sa thải (xử lý kỷ luật)',
};

export type TermStatus = 'draft' | 'approved' | 'closed' | 'cancelled';
export const TERM_STATUS: Record<TermStatus, string> = { draft: 'Nháp', approved: 'Đã duyệt', closed: 'Đã đóng hồ sơ', cancelled: 'Đã huỷ' };

/** Danh sách kiểm bàn giao / thu hồi mặc định (§11.2 bước 3–5, 10). */
export const CHECKLIST: { key: string; label: string }[] = [
  { key: 'uniform', label: 'Thu đồng phục, thẻ tên' },
  { key: 'keys', label: 'Thu chìa khoá / đổi mã két' },
  { key: 'devices', label: 'Thu thiết bị (máy, điện thoại, thẻ chấm công)' },
  { key: 'cash', label: 'Kiểm quỹ ca cuối với thu ngân, biên bản thiếu hụt (nếu có)' },
  { key: 'advance', label: 'Tạm ứng, công nợ mua hàng nội bộ đã thanh toán / đưa vào khấu trừ' },
  { key: 'access', label: 'Thu hồi quyền: tài khoản POS, mã giảm giá nhân viên, email, app, chấm công' },
  { key: 'insurance', label: 'Báo giảm lao động, xác nhận thời gian đóng BHXH, BHTN' },
  { key: 'papers', label: 'Trả bản chính giấy tờ đã giữ (nếu có)' },
];
export type CheckItem = { key: string; label: string; done: boolean; note: string; by: string | null; at: string | null };
export const newChecklist = (): CheckItem[] => CHECKLIST.map((c) => ({ ...c, done: false, note: '', by: null, at: null }));

const utc = (s: string) => Date.parse(`${s}T00:00:00Z`);
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => day(utc(s) + n * 86_400_000);
// [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày làm việc bỏ cả Chủ nhật và ngày lễ, Tết khai ở NSU09 (đóng góp)
/** Ngày làm việc thứ n sau `s` (không tính `s`; ngày làm việc = trừ Chủ nhật và ngày lễ, Tết trong `holidays`). */
export function addWorkdays(s: string, n: number, holidays: readonly string[] = []): string {
  let t = utc(s);
  for (let k = 0; k < n;) {
    t += 86_400_000;
    if (isWorkday(day(t), holidays)) k += 1;
  }
  return day(t);
}
/** Số tháng tròn từ a tới hết ngày b (vd 2025-01-01 → 2026-12-31 = 24). */
export function fullMonths(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number) as [number, number, number];
  const e = addDays(b, 1);
  const [y2, m2, d2] = e.split('-').map(Number) as [number, number, number];
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

/** Thời hạn báo trước khi nhân viên đơn phương nghỉ (Điều 35). `contractEnd` = ngày hết hạn ghi trên HĐ (HĐ không thời hạn: null). */
export function noticeRule(kind: ContractKind, contractStart: string, contractEnd: string | null): { days: number; unit: 'calendar' | 'working'; label: string } {
  if (kind === 'probation') return { days: 0, unit: 'calendar', label: 'thử việc — không phải báo trước' };
  if (kind === 'indefinite' || !contractEnd) return { days: 45, unit: 'calendar', label: 'HĐ không xác định thời hạn — 45 ngày' };
  return fullMonths(contractStart, contractEnd) >= 12
    ? { days: 30, unit: 'calendar', label: 'HĐ từ 12 tháng — 30 ngày' }
    : { days: 3, unit: 'working', label: 'HĐ dưới 12 tháng — 3 ngày làm việc' };
}

/** Ngày làm việc cuối sớm nhất nếu báo trước đủ hạn: ngày báo + thời hạn (hết ngày cuối của thời hạn mới nghỉ). */
export function earliestLastDay(requestDate: string, rule: { days: number; unit: 'calendar' | 'working' }, holidays: readonly string[] = []): string {
  if (!rule.days) return requestDate;
  return rule.unit === 'working' ? addWorkdays(requestDate, rule.days, holidays) : addDays(requestDate, rule.days);
}

/** Hạn thanh toán quyết toán: 14 ngày làm việc kể từ ngày chấm dứt (ngày làm việc cuối). */
export const PAY_DEADLINE_WORKDAYS = 14;
export const PAY_WARN_WORKDAYS = 3;
export const payDeadline = (lastDay: string, holidays: readonly string[] = []) => addWorkdays(lastDay, PAY_DEADLINE_WORKDAYS, holidays);
/** Số ngày làm việc còn lại tới hạn (âm = quá hạn). */
export function workdaysLeft(today: string, deadline: string, holidays: readonly string[] = []): number {
  if (today === deadline) return 0;
  return today < deadline ? workdaysInclusive(addDays(today, 1), deadline, holidays) : -workdaysInclusive(addDays(deadline, 1), today, holidays);
}

export type TermHead = {
  reason: TermReason; requestDate: string; lastDay: string; basis: string;
  contract: { kind: ContractKind; startDate: string; endDate: string | null } | null;
  /** Ngày lễ, Tết của đơn vị (NSU09) — bỏ khi đếm ngày làm việc. */
  holidays?: readonly string[];
};

/** Kiểm hồ sơ nghỉ việc. Thiếu thời hạn báo trước: cảnh báo kèm ngày nghỉ sớm nhất (bước 1). */
export function checkTermHead(h: TermHead): Finding[] {
  const f: Finding[] = [];
  if (!(h.reason in TERM_REASON)) f.push({ field: 'reason', code: 'NS_NV_REASON', title: 'Chọn lý do chấm dứt hợp đồng', level: 'block' });
  if (!isDay(h.requestDate)) f.push({ field: 'requestDate', code: 'NS_NV_DATE', title: 'Ngày nộp đơn / ghi nhận không đúng dạng YYYY-MM-DD', level: 'block' });
  if (!isDay(h.lastDay)) f.push({ field: 'lastDay', code: 'NS_NV_DATE', title: 'Ngày làm việc cuối không đúng dạng YYYY-MM-DD', level: 'block' });
  if (f.length) return f;
  if (!h.basis.trim()) f.push({ field: 'basis', code: 'NS_NV_BASIS', title: 'Nhập căn cứ: đơn xin nghỉ, biên bản vắng mặt, quyết định chấm dứt HĐLĐ số …', level: 'block' });
  if (h.lastDay < h.requestDate && h.reason !== 'resign_unlawful') {
    f.push({ field: 'lastDay', code: 'NS_NV_DATE_ORDER', title: 'Ngày làm việc cuối trước ngày nộp đơn', level: 'block' });
  }
  if (!h.contract) {
    f.push({ field: 'employeeId', code: 'NS_NV_NO_CONTRACT', title: 'Nhân viên không có hợp đồng đang hiệu lực vào ngày làm việc cuối', level: 'block' });
    return f;
  }
  if (h.lastDay < h.contract.startDate) f.push({ field: 'lastDay', code: 'NS_NV_DATE_ORDER', title: `Ngày làm việc cuối trước ngày bắt đầu hợp đồng (${h.contract.startDate})`, level: 'block' });
  if (h.reason === 'probation_end' && h.contract.kind !== 'probation') {
    f.push({ field: 'reason', code: 'NS_NV_REASON_KIND', title: 'Hợp đồng đang hiệu lực không phải hợp đồng thử việc — chọn lý do khác', level: 'block' });
  }
  if (h.reason === 'contract_end' && h.contract.endDate && h.lastDay !== h.contract.endDate) {
    f.push({ field: 'lastDay', code: 'NS_NV_CONTRACT_END', title: `Hết hạn hợp đồng: ngày làm việc cuối thường là ngày hết hạn ${h.contract.endDate}`, level: 'warn' });
  }
  if (h.reason === 'resign') {
    const rule = noticeRule(h.contract.kind, h.contract.startDate, h.contract.endDate);
    const earliest = earliestLastDay(h.requestDate, rule, h.holidays);
    if (h.lastDay < earliest) {
      f.push({ field: 'lastDay', code: 'NS_NV_NOTICE_SHORT', level: 'warn',
        title: `Chưa đủ thời hạn báo trước (${rule.label}): ngày nghỉ sớm nhất ${earliest}. Nghỉ trước ngày này mà không thoả thuận là nghỉ trái luật — chọn "Hai bên thoả thuận" hoặc "Nghỉ không báo trước"` });
    }
  }
  return f;
}

/** Số tháng tính trợ cấp → số năm: tháng lẻ 1–5 = 1/2 năm, từ đủ 6 tháng = 1 năm (NĐ 145/2020 Điều 8 khoản 3). */
export function severanceYears(months: number): number {
  const m = Math.max(0, Math.floor(months));
  const rest = m % 12;
  return Math.floor(m / 12) + (rest === 0 ? 0 : rest < 6 ? 0.5 : 1);
}

export type SeveranceIn = {
  reason: TermReason;
  serviceStart: string;            // ngày bắt đầu làm việc thực tế (hợp đồng đầu tiên)
  lastDay: string;
  insuredMonths: number;           // số tháng đã tham gia BHTN trong thời gian làm việc
  paidBeforeMonths: number;        // số tháng đã được chi trợ cấp thôi việc / mất việc trước đây
  monthlySalaries: number[];       // lương theo HĐLĐ của tối đa 6 tháng liền kề trước khi nghỉ (mới nhất cuối)
};
export type Severance = {
  eligible: boolean; reasons: string[]; serviceMonths: number; countedMonths: number; years: number; avgSalary: number; legal: number;
};

/** Trợ cấp thôi việc theo luật (phần không tính thuế). */
export function severanceOf(i: SeveranceIn): Severance {
  const reasons: string[] = [];
  const serviceMonths = fullMonths(i.serviceStart, i.lastDay);
  if (i.reason === 'resign_unlawful') reasons.push('nghỉ trái luật — không được trợ cấp thôi việc (Điều 40)');
  if (i.reason === 'dismissal') reasons.push('sa thải — không được trợ cấp thôi việc (Điều 46)');
  if (i.reason === 'probation_end') reasons.push('chỉ thử việc — không làm việc thường xuyên theo HĐLĐ');
  if (serviceMonths < 12) reasons.push(`làm việc ${serviceMonths} tháng — chưa đủ 12 tháng`);
  const countedMonths = Math.max(0, serviceMonths - i.insuredMonths - i.paidBeforeMonths);
  if (!reasons.length && countedMonths === 0) reasons.push('toàn bộ thời gian làm việc đã tham gia BHTN / đã được chi trợ cấp');
  const last6 = i.monthlySalaries.slice(-6);
  const avgSalary = last6.length ? roundMoney(last6.reduce((a, b) => a + b, 0) / last6.length) : 0;
  const eligible = reasons.length === 0;
  const years = eligible ? severanceYears(countedMonths) : 0;
  return { eligible, reasons, serviceMonths, countedMonths, years, avgSalary, legal: eligible ? roundMoney(avgSalary * years / 2) : 0 };
}

/** Tiền phép chưa nghỉ = lương theo HĐ / công chuẩn × số ngày phép còn lại (§11.3: 7.000.000 / 26 × 3 = 807.692). */
export function leavePayout(baseSalary: number, standardDays: number, days: number): number {
  if (!(standardDays > 0) || !(days > 0)) return 0;
  return roundMoney((baseSalary * days) / standardDays);
}

/**
 * Bồi thường khi nghỉ trái luật (Điều 40): nửa tháng lương theo HĐ + lương những ngày không báo trước. Ngày không báo trước đếm theo ngày
 * làm việc từ ngày sau ngày làm việc cuối tới ngày nghỉ sớm nhất (lương ngày = lương HĐ / công chuẩn) — cách đếm chờ kế toán trưởng xác nhận.
 */
export function compensationOf(baseSalary: number, standardDays: number, lastDay: string, earliest: string, holidays: readonly string[] = []): { shortDays: number; amount: number } {
  const shortDays = earliest > lastDay ? workdaysInclusive(addDays(lastDay, 1), earliest, holidays) : 0;
  return { shortDays, amount: roundMoney(baseSalary / 2 + (standardDays > 0 ? (baseSalary * shortDays) / standardDays : 0)) };
}

/** Số liệu của dòng quyết toán (người lập sửa được, lưu ở payroll_lines.inputs). */
export type SettleInput = {
  leaveDays: number; leaveRate: number;       // ngày phép còn lại, đơn giá ngày
  severanceLegal: number;                     // trợ cấp thôi việc theo luật (không tính thuế)
  severancePaid: number;                      // trợ cấp thực chi (≥ phần luật thì phần vượt chịu thuế)
  compensation: number;                       // bồi thường nhân viên phải trả do nghỉ trái luật (trừ vào quyết toán)
  shortage: number;                           // thiếu hụt quỹ / tài sản không hoàn trả có biên bản, nhân viên xác nhận
  note: string;
};

export function checkSettleInput(s: SettleInput): Finding[] {
  const f: Finding[] = [];
  const num = (k: keyof SettleInput, v: number, t: string) => {
    if (!(Number.isFinite(v) && v >= 0)) f.push({ field: k, code: 'NS_NV_AMOUNT', title: `${t} phải là số không âm`, level: 'block' });
  };
  num('leaveDays', s.leaveDays, 'Số ngày phép'); num('leaveRate', s.leaveRate, 'Đơn giá ngày phép'); num('severanceLegal', s.severanceLegal, 'Trợ cấp theo luật');
  num('severancePaid', s.severancePaid, 'Trợ cấp thực chi'); num('compensation', s.compensation, 'Bồi thường'); num('shortage', s.shortage, 'Thiếu hụt');
  if (f.length) return f;
  if (s.severancePaid > 0 && s.severancePaid < s.severanceLegal) {
    f.push({ field: 'severancePaid', code: 'NS_NV_SEVERANCE_LOW', title: `Trợ cấp thực chi thấp hơn mức luật định ${s.severanceLegal}`, level: 'warn' });
  }
  if (s.shortage > 0 && !s.note.trim()) {
    f.push({ field: 'note', code: 'NS_NV_SHORTAGE_BASIS', title: 'Khấu trừ thiếu hụt cần ghi số biên bản kiểm quỹ / xác nhận của nhân viên (§11.2 bước 4)', level: 'block' });
  }
  return f;
}

/** Khoản thu nhập của dòng quyết toán cho bộ tính lương: phép (chịu thuế), trợ cấp phần luật (không thuế), phần vượt (chịu thuế). */
export function settleItems(s: SettleInput): FixedItem[] {
  const items: FixedItem[] = [];
  const leave = roundMoney(s.leaveRate * s.leaveDays);
  if (leave > 0) items.push({ code: 'PHEP_NV', label: `Tiền phép chưa nghỉ (${s.leaveDays} ngày)`, amount: leave, tax: 'taxable' });
  const exempt = Math.min(s.severancePaid, s.severanceLegal);
  if (exempt > 0) items.push({ code: 'TCTV', label: 'Trợ cấp thôi việc theo luật', amount: exempt, tax: 'exempt' });
  const over = roundMoney(s.severancePaid - exempt);
  if (over > 0) items.push({ code: 'TCTV_VUOT', label: 'Trợ cấp thôi việc chi cao hơn mức luật', amount: over, tax: 'taxable' });
  return items;
}

// ── Chứng từ quyết toán ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Mỗi nhân viên một phiếu kế toán (manual_journal, chiều nhân viên ở đầu phiếu) — Kernel chỉ nhận một chứng từ payroll / chi nhánh × kỳ (Q044-2).

export type TermPostingSettings = {
  reasonTermLeave: string | null; reasonSeverance: string | null; reasonTermComp: string | null;
  reasonBonusPit: string | null; reasonRecovery: string | null; remitTax: string | null;
};
export type TermDocLine = { employeeId: string; employeeCode: string; employeeName: string; leave: number; severance: number; pit: number; recovery: number; compensation: number };
export type TermSource = { runId: string; period: string; branchCode: string; docDate: string; version: number; lines: TermDocLine[] };

export const termLineDocKey = (runId: string, employeeId: string) => `nhan-su:nghi-viec:${runId}:${employeeId}`;
export const termDocNo = (period: string, branchCode: string, runId: string) => `NV-${period}-${branchCode}-${runId}`.slice(0, 64);

/** Thiếu lý do / cơ quan thuế → chặn trước khi gửi (không đoán tài khoản). */
export function checkTermPosting(src: TermSource, s: TermPostingSettings): Finding[] {
  const f: Finding[] = [];
  const need = (has: boolean, field: keyof TermPostingSettings, key: string, what: string) => {
    if (has && !s[field]) f.push({ field: `settings.${field}`, code: 'NS_NV_REASON_MISSING', title: `Chưa khai ${what} (cài đặt bizcity.nhan_su.${key})`, level: 'block' });
  };
  if (!src.lines.length) f.push({ code: 'NS_SO_EMPTY', title: 'Bảng quyết toán không có dòng nào', level: 'block' });
  need(src.lines.some((l) => l.leave > 0), 'reasonTermLeave', 'reason_term_leave', 'lý do tiền phép chưa nghỉ khi nghỉ việc (Nợ chi phí lương / Có 33411)');
  need(src.lines.some((l) => l.severance > 0), 'reasonSeverance', 'reason_severance', 'lý do trợ cấp thôi việc (Nợ chi phí / Có 33411)');
  need(src.lines.some((l) => l.compensation > 0), 'reasonTermComp', 'reason_term_comp', 'lý do bồi thường do nghỉ trái luật (Nợ 33411 / Có thu nhập khác)');
  need(src.lines.some((l) => l.recovery > 0), 'reasonRecovery', 'reason_recovery', 'lý do khấu trừ thiếu hụt (Nợ 33411 / Có 1388)');
  need(src.lines.some((l) => l.pit > 0), 'reasonBonusPit', 'reason_bonus_pit', 'lý do thuế TNCN khấu trừ ngoài bảng lương (Nợ 33411 / Có 3335)');
  need(src.lines.some((l) => l.pit > 0), 'remitTax', 'remit_tax', 'mã cơ quan thuế — dòng Có 3335 cần đối tượng');
  return f;
}

export function buildTermDocs(src: TermSource, s: TermPostingSettings) {
  return src.lines.map((l, k) => {
    const lines: { lineKey: string; reasonCode: string; amount: number; description: string; partnerCode?: string }[] = [];
    if (l.leave > 0) lines.push({ lineKey: 'leave', reasonCode: s.reasonTermLeave!, amount: l.leave, description: 'Tiền phép chưa nghỉ khi nghỉ việc' });
    if (l.severance > 0) lines.push({ lineKey: 'severance', reasonCode: s.reasonSeverance!, amount: l.severance, description: 'Trợ cấp thôi việc' });
    if (l.pit > 0) lines.push({ lineKey: 'pit', reasonCode: s.reasonBonusPit!, amount: l.pit, description: 'Thuế TNCN khấu trừ khi quyết toán nghỉ việc', partnerCode: s.remitTax! });
    if (l.recovery > 0) lines.push({ lineKey: 'recovery', reasonCode: s.reasonRecovery!, amount: l.recovery, description: 'Khấu trừ thiếu hụt quỹ / tài sản theo biên bản' });
    if (l.compensation > 0) lines.push({ lineKey: 'comp', reasonCode: s.reasonTermComp!, amount: l.compensation, description: 'Bồi thường do nghỉ việc trái luật' });
    return {
      docType: 'manual_journal' as const, docKey: termLineDocKey(src.runId, l.employeeId), version: src.version, branchCode: src.branchCode,
      docNo: `${termDocNo(src.period, src.branchCode, src.runId)}-${k + 1}`.slice(0, 64), docDate: src.docDate, sourceSystem: 'nhan-su',
      description: `Quyết toán nghỉ việc — ${l.employeeCode} ${l.employeeName}, kỳ ${src.period}`, employee: { code: l.employeeCode, name: l.employeeName },
      lines, totals: { total: roundMoney(lines.reduce((a, x) => a + x.amount, 0)) },
    };
  });
}

/** Số ngày lịch nhân viên còn làm sau ngày nộp đơn (hiển thị). */
export const noticeGiven = (requestDate: string, lastDay: string) => Math.max(0, daysInclusive(requestDate, lastDay) - 1);
