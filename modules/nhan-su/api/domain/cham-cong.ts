/**
 * Chấm công (PHASE-044 B6, S044-8) — hàm thuần: lịch kỳ, mã công mặc định, kiểm một ngày công, tổng hợp công cho bảng lương, ghi đơn vào ngày.
 * Không chạm CSDL. Loại làm thêm (ngày thường / nghỉ tuần / lễ) suy từ LỊCH của bảng công (ngày nghỉ hằng tuần, ngày lễ), không suy từ mã người chấm gõ.
 *
 * Mã công theo bảng 2.3 của bản mô tả nghiệp vụ (chuỗi bán lẻ):
 *   X làm việc đủ ca · P phép năm · L lễ, tết · R việc riêng có lương · HT hỗ trợ cửa hàng khác → công hưởng lương 1 (paidDays)
 *   X/2 làm nửa ca                                                                             → công hưởng lương 0,5
 *   RO không lương · Ô ốm có chứng từ · TS thai sản (BHXH trả) · V vắng không phép             → không làm, không hưởng lương (unpaidDays — ngưỡng không đóng BH)
 *   N nghỉ hằng tuần (không có ở bảng 2.3 — ngày không xếp ca)                                 → không tính
 * Ngày chia đôi: nửa theo `code`, nửa theo `halfCode` (0,5 + 0,5).
 */
// [2026-12-12 09:30 AM khanhtd] PHASE-044 — B6 (S044-8): lịch kỳ, mã công, tổng hợp công cho bảng lương, ghi đơn từ vào ngày công (đóng góp)
// [2026-12-12 04:00 PM khanhtd] PHASE-044 — B6: mã công theo bảng 2.3 bản mô tả (RO, Ô, TS, X/2, HT); trần công = công chuẩn + ngày lễ (§3.2 bước 3) (đóng góp)
// [2026-12-11 10:40 AM khanhtd] PHASE-044 — giờ làm thêm trong giới hạn ngày của BLLĐ (căn cứ miễn thuế, kế toán trưởng 2026-12-11) (đóng góp)
import type { OtKind } from './luong.js';

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — NB nghỉ bù (hưởng lương, trừ quỹ nghỉ bù) (đóng góp)
// [2026-12-30 09:19 AM khanhtd] PHASE-044 — G làm theo giờ: công = giờ làm ÷ giờ làm việc / ngày (vd 3 giờ = 0,375 công), phần còn lại của ngày không tính là vắng (đóng góp)
export const DAY_CODES = ['X', 'X/2', 'P', 'L', 'R', 'HT', 'RO', 'Ô', 'TS', 'V', 'N', 'NB', 'G'] as const;
export type DayCode = (typeof DAY_CODES)[number];
export const HALF_CODES = ['X', 'P', 'R', 'HT', 'RO', 'Ô', 'V', 'NB'] as const;
export type HalfCode = (typeof HALF_CODES)[number];

/** Phần công hưởng lương của một đơn vị ngày mang mã này. */
const PAID_UNITS: Partial<Record<DayCode, number>> = { X: 1, 'X/2': 0.5, P: 1, L: 1, R: 1, HT: 1, NB: 1 };
const UNPAID = new Set<DayCode>(['RO', 'Ô', 'TS', 'V']);
/** Mã có đi làm (làm thêm hợp lệ trong ngày thường). */
const WORKING = new Set<DayCode>(['X', 'X/2', 'HT', 'G']);

export type LeaveKind = 'annual' | 'paid' | 'unpaid' | 'sick' | 'maternity' | 'support' | 'ot' | 'forgot_punch' | 'comp';
/** Mã công của đơn nghỉ / hỗ trợ / quên chấm (đơn làm thêm không đổi mã). */
export const LEAVE_CODE: Record<Exclude<LeaveKind, 'ot'>, HalfCode | 'TS'> = {
  annual: 'P', paid: 'R', unpaid: 'RO', sick: 'Ô', maternity: 'TS', support: 'HT', forgot_punch: 'X', comp: 'NB',
};

export type Calendar = { period: string; weeklyOff: number[]; holidays: string[] };
export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

const pad = (n: number) => String(n).padStart(2, '0');

/** Các ngày của kỳ YYYY-MM (YYYY-MM-DD). */
export function datesOf(period: string): string[] {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, k) => `${period}-${pad(k + 1)}`);
}

/** Thứ trong tuần của ngày YYYY-MM-DD (0 = Chủ nhật). */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Công chuẩn mặc định = số ngày trong tháng trừ ngày nghỉ hằng tuần (ngày lễ vẫn tính — lễ hưởng lương). */
export function standardDaysOf(period: string, weeklyOff: number[]): number {
  return datesOf(period).filter((d) => !weeklyOff.includes(weekday(d))).length;
}

/** Loại ngày theo lịch: lễ > nghỉ tuần > ngày thường. */
export function dayKind(date: string, cal: Calendar): OtKind {
  if (cal.holidays.includes(date)) return 'holiday';
  if (cal.weeklyOff.includes(weekday(date))) return 'weekend';
  return 'weekday';
}

/** Mã công mặc định của một ngày khi lập bảng công. */
export function defaultDayCode(date: string, cal: Calendar): DayCode {
  const k = dayKind(date, cal);
  return k === 'holiday' ? 'L' : k === 'weekend' ? 'N' : 'X';
}

export type DayIn = {
  date: string; code: DayCode; halfCode?: HalfCode | null; shiftCode?: string | null;
  otHours: number; nightHours: number; otNightHours: number; note?: string;
  /** Giờ làm của ngày G (làm theo giờ); mã khác = 0. */
  workHours?: number;
};

/** Kiểm một ngày công. `field` là tiền tố ô trên màn (vd `days[3]`). */
export function checkDay(d: DayIn, cal: Calendar, field: string): Finding[] {
  const f: Finding[] = [];
  const kind = dayKind(d.date, cal);
  if (!d.date.startsWith(`${cal.period}-`)) f.push({ field: `${field}.date`, code: 'NS_CC_DATE_OUT', title: `Ngày ${d.date} không thuộc kỳ ${cal.period}`, level: 'block' });
  if (d.halfCode) {
    if (d.code === 'N' || d.code === 'L' || d.code === 'TS' || d.code === 'X/2') f.push({ field: `${field}.halfCode`, code: 'NS_CC_HALF', title: 'Ngày nghỉ tuần, lễ, thai sản, nửa ca không chia đôi', level: 'block' });
    if (d.halfCode === d.code) f.push({ field: `${field}.halfCode`, code: 'NS_CC_HALF', title: 'Nửa ngày sau trùng mã nửa ngày đầu — bỏ chia đôi', level: 'block' });
  }
  if (d.code === 'L' && kind !== 'holiday') f.push({ field: `${field}.code`, code: 'NS_CC_NOT_HOLIDAY', title: `Ngày ${d.date} không có trong danh sách ngày lễ của bảng công — thêm ngày lễ ở đầu bảng`, level: 'block' });
  if (d.otNightHours > d.otHours) f.push({ field: `${field}.otNightHours`, code: 'NS_CC_OT_NIGHT', title: 'Giờ làm thêm ban đêm không quá giờ làm thêm', level: 'block' });
  if (d.otNightHours > d.nightHours) f.push({ field: `${field}.nightHours`, code: 'NS_CC_OT_NIGHT', title: 'Giờ làm đêm phải gồm cả giờ làm thêm ban đêm', level: 'block' });
  if (d.otHours > 0 && kind === 'weekday' && !WORKING.has(d.code) && !(d.halfCode && WORKING.has(d.halfCode))) {
    f.push({ field: `${field}.otHours`, code: 'NS_CC_OT_NO_WORK', title: `Ngày ${d.date} không đi làm (${d.code}) mà có giờ làm thêm`, level: 'block' });
  }
  const wh = d.workHours ?? 0;
  if (d.code === 'G') {
    if (!(wh > 0 && wh <= 24)) f.push({ field: `${field}.workHours`, code: 'NS_CC_G_HOURS', title: `Ngày ${d.date} làm theo giờ (G): nhập số giờ làm, lớn hơn 0`, level: 'block' });
    if (d.halfCode) f.push({ field: `${field}.halfCode`, code: 'NS_CC_HALF', title: 'Ngày làm theo giờ (G) không chia đôi', level: 'block' });
  } else if (wh > 0) f.push({ field: `${field}.workHours`, code: 'NS_CC_G_HOURS', title: `Ngày ${d.date}: chỉ mã G (làm theo giờ) mới có giờ làm`, level: 'block' });
  if ((d.code === 'X' || d.code === 'G') && kind !== 'weekday') {
    f.push({ field: `${field}.code`, code: 'NS_CC_WORK_ON_OFF', title: `Ngày ${d.date} là ngày ${kind === 'holiday' ? 'lễ' : 'nghỉ tuần'}: đi làm ngày này ghi mã ${kind === 'holiday' ? 'L' : 'N'} kèm giờ làm thêm`, level: 'warn' });
  }
  return f;
}

export type DayRow = Pick<DayIn, 'date' | 'code' | 'halfCode' | 'otHours' | 'nightHours' | 'otNightHours' | 'workHours'>;

export type Attendance = {
  paidDays: number; unpaidDays: number; annualDays: number; sickDays: number; maternityDays: number; holidayDays: number;
  otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
  /** Giờ làm thêm trong giới hạn ngày (NĐ 145/2020 Điều 60): ngày thường ≤ 50% giờ làm bình thường và tổng ≤ 12 giờ; nghỉ tuần, lễ ≤ 12 giờ. */
  otEligWeekday: number; otEligWeekend: number; otEligHoliday: number;
  /** Giờ làm của các ngày G (làm theo giờ). */
  hourlyHours: number;
};

const add = (a: Attendance, code: DayCode, units: number) => {
  a.paidDays += (PAID_UNITS[code] ?? 0) * units;
  if (UNPAID.has(code)) a.unpaidDays += units;
  if (code === 'P') a.annualDays += units;
  // i18n: miễn — 'Ô' là ký hiệu công ốm trong dữ liệu chấm công (DayCode lưu ở bảng công), so mã dữ liệu, không phải chữ đang hiện
  if (code === 'Ô') a.sickDays += units;
  if (code === 'TS') a.maternityDays += units;
  if (code === 'L') a.holidayDays += units;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Tổng hợp công của một nhân viên trong bảng công (đầu vào cho bộ tính lương). */
export function summarize(days: DayRow[], cal: Calendar, hoursPerDay = 8): Attendance {
  const a: Attendance = {
    paidDays: 0, unpaidDays: 0, annualDays: 0, sickDays: 0, maternityDays: 0, holidayDays: 0, otWeekday: 0, otWeekend: 0, otHoliday: 0, nightHours: 0, otNightHours: 0,
    otEligWeekday: 0, otEligWeekend: 0, otEligHoliday: 0, hourlyHours: 0,
  };
  const dayCap = Math.max(0, Math.min(hoursPerDay / 2, 12 - hoursPerDay));
  for (const d of days) {
    if (d.code === 'G') { const h = d.workHours ?? 0; a.paidDays += Math.min(1, h / hoursPerDay); a.hourlyHours += h; }
    else if (d.halfCode) { add(a, d.code, 0.5); add(a, d.halfCode, 0.5); } else add(a, d.code, 1);
    const k = dayKind(d.date, cal);
    if (k === 'holiday') a.otHoliday += d.otHours; else if (k === 'weekend') a.otWeekend += d.otHours; else a.otWeekday += d.otHours;
    if (k === 'holiday') a.otEligHoliday += Math.min(d.otHours, 12); else if (k === 'weekend') a.otEligWeekend += Math.min(d.otHours, 12); else a.otEligWeekday += Math.min(d.otHours, dayCap);
    a.nightHours += d.nightHours;
    a.otNightHours += d.otNightHours;
  }
  // G: công lẻ theo giờ (3 / 8 = 0,375) giữ 4 số lẻ để lương không lệch do làm tròn
  for (const key of Object.keys(a) as (keyof Attendance)[]) a[key] = key === 'paidDays' ? Math.round(a[key] * 10000) / 10000 : round2(a[key]);
  return a;
}

export type LeaveReq = { kind: LeaveKind; fromDate: string; toDate: string; halfDay: boolean; hours: number; nightHours: number; /** Đơn làm thêm đã duyệt: pay tính tiền, comp tính nghỉ bù. */ otMode?: OtMode | null };
export type OtMode = 'pay' | 'comp';

/** Một thay đổi ngày công do đơn: đặt mã (nghỉ / quên chấm) hoặc cộng giờ làm thêm. */
export type DayEffect = { date: string; set?: { code: DayCode; halfCode: HalfCode | null }; addOt?: { hours: number; nightHours: number } };

/**
 * Ngày công đơn tác động trong kỳ. Đơn nghỉ / quên chấm bỏ qua ngày nghỉ tuần / lễ (không trừ phép vào ngày không phải đi làm;
 * đi làm ngày nghỉ là làm thêm — lập đơn làm thêm).
 * Đơn nghỉ nửa ngày: nửa đầu X, nửa sau theo loại đơn.
 */
export function requestEffects(r: LeaveReq, cal: Calendar): DayEffect[] {
  const dates = datesOf(cal.period).filter((d) => d >= r.fromDate && d <= r.toDate);
  // Làm thêm tính nghỉ bù: không cộng vào giờ làm thêm của bảng công (không trả tiền), giờ vào quỹ nghỉ bù
  if (r.kind === 'ot') return r.otMode === 'comp' ? [] : dates.map((date) => ({ date, addOt: { hours: r.hours, nightHours: r.nightHours } }));
  const code = LEAVE_CODE[r.kind];
  return dates
    .filter((d) => dayKind(d, cal) === 'weekday')
    .map((date) => ({ date, set: r.halfDay && code !== 'TS' ? { code: 'X' as DayCode, halfCode: code === 'X' ? null : code } : { code: code as DayCode, halfCode: null } }));
}

/** Kiểm đầu vào đơn từ (không cần CSDL). */
export function checkRequest(r: LeaveReq): Finding[] {
  const f: Finding[] = [];
  if (r.toDate < r.fromDate) f.push({ field: 'toDate', code: 'NS_DT_DATES', title: 'Đến ngày phải từ "Từ ngày" trở đi', level: 'block' });
  const oneDay = r.fromDate === r.toDate;
  if ((r.kind === 'ot' || r.kind === 'forgot_punch' || r.halfDay) && !oneDay) {
    f.push({ field: 'toDate', code: 'NS_DT_ONE_DAY', title: 'Đơn làm thêm, quên chấm công, nghỉ nửa ngày chỉ cho một ngày', level: 'block' });
  }
  if (r.kind === 'ot' && !(r.hours > 0)) f.push({ field: 'hours', code: 'NS_DT_HOURS', title: 'Nhập số giờ làm thêm', level: 'block' });
  if (r.kind !== 'ot' && (r.hours > 0 || r.nightHours > 0)) f.push({ field: 'hours', code: 'NS_DT_HOURS', title: 'Chỉ đơn làm thêm mới có số giờ', level: 'block' });
  if (r.nightHours > r.hours) f.push({ field: 'nightHours', code: 'NS_DT_HOURS', title: 'Giờ làm thêm ban đêm không quá giờ làm thêm', level: 'block' });
  if (r.halfDay && (r.kind === 'ot' || r.kind === 'forgot_punch' || r.kind === 'maternity')) f.push({ field: 'halfDay', code: 'NS_DT_HALF', title: 'Nửa ngày chỉ áp cho đơn nghỉ (không áp cho thai sản)', level: 'block' });
  return f;
}

/** Kiểm lịch của bảng công. */
export function checkCalendar(c: { period: string; standardDays: number; weeklyOff: number[]; holidays: string[] }): Finding[] {
  const f: Finding[] = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.period)) f.push({ field: 'period', code: 'NS_CC_PERIOD', title: 'Kỳ công dạng YYYY-MM', level: 'block' });
  const n = /^\d{4}-\d{2}$/.test(c.period) ? datesOf(c.period).length : 31;
  if (!(c.standardDays > 0 && c.standardDays <= n)) f.push({ field: 'standardDays', code: 'NS_CC_STANDARD', title: `Công chuẩn phải lớn hơn 0 và không quá ${n} ngày`, level: 'block' });
  if (c.weeklyOff.some((w) => !Number.isInteger(w) || w < 0 || w > 6) || new Set(c.weeklyOff).size !== c.weeklyOff.length) {
    f.push({ field: 'weeklyOff', code: 'NS_CC_WEEKLY_OFF', title: 'Ngày nghỉ hằng tuần là các số 0 (Chủ nhật) … 6 (Thứ bảy), không trùng', level: 'block' });
  }
  const bad = c.holidays.find((h) => !h.startsWith(`${c.period}-`) || Number.isNaN(Date.parse(h)));
  if (bad) f.push({ field: 'holidays', code: 'NS_CC_HOLIDAY', title: `Ngày lễ ${bad} không thuộc kỳ ${c.period}`, level: 'block' });
  return f;
}

// [2026-12-29 02:10 PM khanhtd] PHASE-044 — cảnh báo đỏ khi giờ làm thêm trong tháng vượt mốc của đơn vị (NSU09, mặc định 35 giờ, trước giới hạn 40 giờ / tháng của BLLĐ) (đóng góp)
/** Mốc cảnh báo giờ làm thêm / tháng khi chưa khai: 35 giờ (chủ đơn vị chốt 29/12/2026). */
export const DEFAULT_OT_WARN_HOURS = 35;
/** Tổng giờ làm thêm của tháng (ngày thường + nghỉ tuần + lễ). */
export const otMonthHours = (a: Pick<Attendance, 'otWeekday' | 'otWeekend' | 'otHoliday'>): number => Math.round((a.otWeekday + a.otWeekend + a.otHoliday) * 100) / 100;
/** Vượt mốc cảnh báo: mốc 0 = không cảnh báo; đúng bằng mốc chưa tính là vượt. Chỉ cảnh báo, không chặn chốt công. */
export const overOtWarn = (hours: number, warn: number): boolean => warn > 0 && hours > warn;

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — nghỉ bù: tỷ lệ đổi giờ làm thêm, giờ trừ quỹ của đơn Nghỉ bù (chủ đơn vị chốt 29/12/2026) (đóng góp)
/** Tỷ lệ đổi khi chưa khai: 1 giờ làm thêm = 1 giờ nghỉ bù. */
export const DEFAULT_COMP_RATIO = 1;
/** Giờ nghỉ bù được cộng của đơn làm thêm chọn nghỉ bù = giờ làm thêm × tỷ lệ đổi (làm tròn 2 số lẻ). */
export const compEarned = (otHours: number, ratio: number): number => Math.round(otHours * ratio * 100) / 100;
/** Giờ đơn Nghỉ bù trừ khỏi quỹ: số ngày đi làm của đơn (bỏ nghỉ tuần / lễ) × giờ làm việc / ngày; nửa ngày = một nửa. Không lịch bảng công thì dùng nghỉ Chủ nhật. */
export function compUsed(r: Pick<LeaveReq, 'fromDate' | 'toDate' | 'halfDay'>, hoursPerDay: number, holidays: readonly string[] = [], weeklyOff: readonly number[] = [0]): number {
  let days = 0;
  for (let t = Date.parse(`${r.fromDate}T00:00:00Z`); t <= Date.parse(`${r.toDate}T00:00:00Z`); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (!holidays.includes(d) && !weeklyOff.includes(weekday(d))) days += 1;
  }
  return Math.round((r.halfDay ? Math.min(days, 0.5) : days) * hoursPerDay * 100) / 100;
}
