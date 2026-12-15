/**
 * Phép năm (PHASE-044 B7) — hàm thuần theo §9 bản mô tả nghiệp vụ kế toán. Không chạm CSDL.
 *
 * - Phép được hưởng cả năm E = phép cơ bản (12 / 14 / 16, Điều 113 BLLĐ) + 1 ngày mỗi 5 năm làm việc (Điều 114), tính tới cuối kỳ.
 * - Cộng dồn theo tháng sau chốt công: tháng đủ điều kiện khi (công hưởng lương + ốm + thai sản) ≥ 50% công chuẩn (NĐ 145/2020).
 *   Luỹ kế sau n tháng đủ điều kiện = làm tròn 0,01 của E × n / 12; mỗi tháng ghi phần chênh với luỹ kế đã ghi (cả năm đủ 12 tháng = E).
 * - Đã nghỉ = số công mã P của bảng công đã chốt. Phép tồn năm trước dùng trước, chỉ cho tháng kết thúc không muộn hơn ngày hết hạn;
 *   quá hạn thì phần tồn chưa dùng mất.
 * - Không nhập tay số dư: mọi điều chỉnh (kể cả số dư đầu khi bắt đầu dùng phần mềm) là phiếu điều chỉnh có lý do và người duyệt.
 */
// [2026-12-12 05:00 PM khanhtd] PHASE-044 — B7: quỹ phép năm, cộng dồn theo tháng, phép tồn có hạn, số dư (bản mô tả §9) (đóng góp)
import type { Attendance, Calendar } from './cham-cong.js';
import { datesOf, dayKind } from './cham-cong.js';

export const BASE_DAYS = [12, 14, 16] as const;
export type BaseDays = (typeof BASE_DAYS)[number];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Số năm làm việc tròn từ ngày vào làm tới ngày `asOf` (YYYY-MM-DD). */
export function fullYears(hireDate: string, asOf: string): number {
  if (asOf < hireDate) return 0;
  const [hy, hm, hd] = hireDate.split('-').map(Number) as [number, number, number];
  const [y, m, d] = asOf.split('-').map(Number) as [number, number, number];
  return y - hy - (m < hm || (m === hm && d < hd) ? 1 : 0);
}

/** Phép được hưởng cả năm tại ngày `asOf`: cơ bản + thâm niên (đủ 5 năm thêm 1 ngày). */
export function entitlement(base: number, hireDate: string, asOf: string): { base: number; seniority: number; total: number } {
  const seniority = Math.floor(fullYears(hireDate, asOf) / 5);
  return { base, seniority, total: base + seniority };
}

/** Tháng được tính phép: ngày làm việc + nghỉ hưởng lương + ốm + thai sản ≥ 50% công chuẩn. */
export function qualifies(a: Pick<Attendance, 'paidDays' | 'sickDays' | 'maternityDays'>, standardDays: number): boolean {
  return standardDays > 0 && a.paidDays + a.sickDays + a.maternityDays >= standardDays / 2;
}

/** Phép cộng của tháng: luỹ kế sau `n` tháng đủ điều kiện (gồm tháng này) trừ luỹ kế đã ghi. */
export function accrualOf(total: number, n: number, accruedBefore: number): number {
  return round2(Math.min(total, round2((total * n) / 12)) - accruedBefore);
}

export type EntryKind = 'accrual' | 'used' | 'carry_in' | 'adjust';
/** Một dòng sổ phép đã duyệt. `days` luôn dương với accrual / used / carry_in; adjust có dấu. `period` = kỳ công YYYY-MM (accrual, used). */
export type Entry = { kind: EntryKind; period: string | null; days: number; expiresOn: string | null };

export type Balance = {
  accrued: number; carryIn: number; carryExpiresOn: string | null; carryUsed: number; carryExpired: number; carryLeft: number;
  used: number; adjust: number; remaining: number;
};

const periodLast = (p: string) => datesOf(p).at(-1)!;

/**
 * Số dư phép của một năm tại ngày `asOf`. Nghỉ trong tháng kết thúc không muộn hơn hạn phép tồn thì trừ phép tồn trước.
 * Phép tồn chưa dùng hết hạn khi `asOf` qua ngày hết hạn.
 */
export function balanceOf(entries: Entry[], asOf: string): Balance {
  const sum = (k: EntryKind) => round2(entries.filter((e) => e.kind === k).reduce((s, e) => s + e.days, 0));
  const carry = entries.find((e) => e.kind === 'carry_in');
  const carryIn = sum('carry_in');
  const exp = carry?.expiresOn ?? null;
  let carryUsed = 0;
  for (const e of entries.filter((x) => x.kind === 'used' && x.period).sort((a, b) => a.period!.localeCompare(b.period!))) {
    if (exp && periodLast(e.period!) <= exp) carryUsed = round2(Math.min(carryIn, carryUsed + e.days));
  }
  const carryExpired = exp && asOf > exp ? round2(carryIn - carryUsed) : 0;
  const accrued = sum('accrual'); const used = sum('used'); const adjust = sum('adjust');
  return {
    accrued, carryIn, carryExpiresOn: exp, carryUsed, carryExpired, carryLeft: round2(carryIn - carryUsed - carryExpired),
    used, adjust, remaining: round2(accrued + carryIn + adjust - used - carryExpired),
  };
}

/** Ngày hết hạn phép tồn chuyển sang năm `year` (cài đặt dạng MM-DD; sai dạng thì 03-31 — hết quý I). */
export function carryExpiry(year: number, mmdd: string | null): string {
  const ok = mmdd && /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(mmdd) && new Date(`${year}-${mmdd}T00:00:00Z`).toISOString().slice(5, 10) === mmdd;
  return `${year}-${ok ? mmdd : '03-31'}`;
}

/** Số ngày phép một đơn nghỉ phép năm chiếm, theo lịch từng kỳ (bỏ ngày nghỉ tuần, lễ); nửa ngày = 0,5. */
export function requestDays(r: { fromDate: string; toDate: string; halfDay: boolean }, calOf: (period: string) => Calendar, skip?: (period: string) => boolean): number {
  let n = 0;
  for (let p = r.fromDate.slice(0, 7); p <= r.toDate.slice(0, 7); p = nextPeriod(p)) {
    if (skip?.(p)) continue;
    const cal = calOf(p);
    n += datesOf(p).filter((d) => d >= r.fromDate && d <= r.toDate && dayKind(d, cal) === 'weekday').length;
  }
  return r.halfDay ? Math.min(n, 0.5) : n;
}

export const nextPeriod = (p: string) => { const [y, m] = p.split('-').map(Number) as [number, number]; return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

/** Kiểm phiếu điều chỉnh phép. */
export function checkAdjust(a: { year: number; days: number; reason: string }): Finding[] {
  const f: Finding[] = [];
  if (!Number.isInteger(a.year) || a.year < 2000 || a.year > 2100) f.push({ field: 'year', code: 'NS_PN_ADJUST', title: 'Năm phép không hợp lệ', level: 'block' });
  if (!a.days || Math.abs(a.days) > 60 || !Number.isInteger(a.days * 2)) f.push({ field: 'days', code: 'NS_PN_ADJUST', title: 'Số ngày điều chỉnh khác 0, không quá 60, bước 0,5 ngày', level: 'block' });
  if (a.reason.trim().length < 5) f.push({ field: 'reason', code: 'NS_PN_ADJUST', title: 'Ghi rõ lý do điều chỉnh (ví dụ: số dư đầu khi bắt đầu dùng phần mềm)', level: 'block' });
  return f;
}
