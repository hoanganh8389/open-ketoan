/**
 * Đọc / ghi CSDL phần chấm công (PHASE-044 B6): mod_nhan_su.shifts, timesheets, timesheet_days, leave_requests.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị). Không chạm bảng Core.
 */
// [2026-12-12 09:45 AM khanhtd] PHASE-044 — B6 (S044-8): kho dữ liệu ca, bảng công, ngày công, đơn từ (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { DayCode, HalfCode, LeaveKind } from './domain/cham-cong.js';
import type { Tx } from './store.js';

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

// ── Ca làm việc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ShiftRow = {
  id: string; code: string; name: string; start_time: string; end_time: string; break_minutes: number; work_hours: string; night_hours: string;
  is_active: boolean; row_version: number;
};
const SHIFT_COLS = sql`id::text, code, name, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, break_minutes,
  work_hours::text, night_hours::text, is_active, row_version`;
export const toShift = (r: ShiftRow) => ({
  id: r.id, code: r.code, name: r.name, startTime: r.start_time, endTime: r.end_time, breakMinutes: r.break_minutes,
  workHours: Number(r.work_hours), nightHours: Number(r.night_hours), isActive: r.is_active, version: r.row_version,
});

export async function listShifts(tx: Tx): Promise<ShiftRow[]> {
  return (await sql<ShiftRow>`SELECT ${SHIFT_COLS} FROM mod_nhan_su.shifts ORDER BY code`.execute(tx)).rows;
}
export async function shiftByCode(tx: Tx, code: string): Promise<ShiftRow | null> {
  return (await sql<ShiftRow>`SELECT ${SHIFT_COLS} FROM mod_nhan_su.shifts WHERE code = ${code}`.execute(tx)).rows[0] ?? null;
}
export async function getShift(tx: Tx, id: string): Promise<ShiftRow | null> {
  return (await sql<ShiftRow>`SELECT ${SHIFT_COLS} FROM mod_nhan_su.shifts WHERE id = ${id}::bigint`.execute(tx)).rows[0] ?? null;
}

export type ShiftValues = { code: string; name: string; startTime: string; endTime: string; breakMinutes: number; workHours: number; nightHours: number; isActive: boolean };

export async function insertShift(tx: Tx, tenantId: string, v: ShiftValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.shifts (tenant_id, code, name, start_time, end_time, break_minutes, work_hours, night_hours, is_active, created_by, updated_by)
    VALUES (${tenantId}, ${v.code}, ${v.name}, ${v.startTime}::time, ${v.endTime}::time, ${v.breakMinutes}, ${v.workHours}, ${v.nightHours}, ${v.isActive}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Sửa ca (mã không đổi). 0 = lệch phiên bản. */
export async function updateShift(tx: Tx, id: string, version: number, v: ShiftValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.shifts SET name = ${v.name}, start_time = ${v.startTime}::time, end_time = ${v.endTime}::time, break_minutes = ${v.breakMinutes},
      work_hours = ${v.workHours}, night_hours = ${v.nightHours}, is_active = ${v.isActive}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

// ── Bảng công ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type TimesheetStatus = 'open' | 'closed' | 'cancelled';
export type TimesheetRow = {
  id: string; period: string; branch_code: string; standard_days: string; weekly_off: number[]; holidays: string[]; status: TimesheetStatus; note: string;
  closed_by: string | null; closed_at: Date | null; reopened_reason: string | null; cancelled_reason: string | null; row_version: number;
  created_by: string; created_at: Date; updated_by: string; updated_at: Date;
};
const TS_COLS = sql`id::text, period, branch_code, standard_days::text, weekly_off::int[] AS weekly_off, holidays::text[] AS holidays, status, note,
  closed_by, closed_at, reopened_reason, cancelled_reason, row_version, created_by, created_at, updated_by, updated_at`;

export const toTimesheet = (r: TimesheetRow) => ({
  id: r.id, period: r.period, branchCode: r.branch_code, standardDays: Number(r.standard_days), weeklyOff: r.weekly_off, holidays: [...r.holidays].sort(),
  status: r.status, note: r.note, closedBy: r.closed_by, closedAt: iso(r.closed_at), reopenedReason: r.reopened_reason, cancelledReason: r.cancelled_reason,
  version: r.row_version, createdBy: r.created_by, createdAt: iso(r.created_at), updatedBy: r.updated_by, updatedAt: iso(r.updated_at),
});

export async function listTimesheets(tx: Tx, f: { period?: string; branches: readonly string[] | null; status?: TimesheetStatus }): Promise<TimesheetRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<TimesheetRow>`
    SELECT ${TS_COLS} FROM mod_nhan_su.timesheets
     WHERE ${f.branches ? sql`branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.period ? sql`period = ${f.period}` : sql`true`}
       AND ${f.status ? sql`status = ${f.status}` : sql`true`}
     ORDER BY period DESC, branch_code, timesheets.id DESC LIMIT 500`.execute(tx)).rows;
}

export async function getTimesheet(tx: Tx, id: string, lock = false): Promise<TimesheetRow | null> {
  return (await sql<TimesheetRow>`SELECT ${TS_COLS} FROM mod_nhan_su.timesheets WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Bảng công chưa huỷ của kỳ × chi nhánh (mỗi cặp chỉ một). */
export async function liveTimesheet(tx: Tx, period: string, branchCode: string, lock = false): Promise<TimesheetRow | null> {
  return (await sql<TimesheetRow>`
    SELECT ${TS_COLS} FROM mod_nhan_su.timesheets WHERE period = ${period} AND branch_code = ${branchCode} AND status <> 'cancelled'
    ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

export type TimesheetValues = { period: string; branchCode: string; standardDays: number; weeklyOff: number[]; holidays: string[]; note: string };

export async function insertTimesheet(tx: Tx, tenantId: string, v: TimesheetValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.timesheets (tenant_id, period, branch_code, standard_days, weekly_off, holidays, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.period}, ${v.branchCode}, ${v.standardDays}, ${v.weeklyOff}::smallint[], ${v.holidays}::date[], ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Đổi lịch / ghi chú của bảng công đang mở. 0 = lệch phiên bản / không còn mở. */
export async function updateTimesheetHeader(tx: Tx, id: string, version: number, v: Omit<TimesheetValues, 'period' | 'branchCode'>, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.timesheets SET standard_days = ${v.standardDays}, weekly_off = ${v.weeklyOff}::smallint[], holidays = ${v.holidays}::date[], note = ${v.note},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'open'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Tăng phiên bản bảng công (sau khi sửa ngày công) — người khác đang mở bảng phải tải lại. */
export async function touchTimesheet(tx: Tx, id: string, version: number, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.timesheets SET row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'open'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function setTimesheetState(tx: Tx, id: string, version: number, from: TimesheetStatus, to: TimesheetStatus,
  extra: { reopenedReason?: string; cancelledReason?: string }, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.timesheets SET status = ${to},
      closed_by = ${to === 'closed' ? sql`${actor}` : sql`closed_by`}, closed_at = ${to === 'closed' ? sql`now()` : sql`closed_at`},
      reopened_reason = ${extra.reopenedReason !== undefined ? sql`${extra.reopenedReason}` : sql`reopened_reason`},
      cancelled_reason = ${extra.cancelledReason !== undefined ? sql`${extra.cancelledReason}` : sql`cancelled_reason`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ${from}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/**
 * Nhân viên vào bảng công của chi nhánh trong kỳ và khoảng ngày được chấm: hồ sơ đang dùng, có hợp đồng đã duyệt giao với kỳ.
 * Khoảng = từ ngày vào làm / ngày bắt đầu hợp đồng sớm nhất tới ngày kết thúc muộn nhất, cắt theo kỳ (cùng tập nhân viên với payrollStaff).
 */
export async function timesheetStaff(tx: Tx, branchCode: string, from: string, to: string) {
  return (await sql<{ employee_id: string; code: string; full_name: string; from_date: string; to_date: string }>`
    SELECT e.id::text AS employee_id, e.code, e.full_name,
           greatest(${from}::date, e.hire_date, min(c.start_date))::text AS from_date,
           least(${to}::date, max(COALESCE(c.ended_on, c.end_date, '9999-12-31'::date)))::text AS to_date
      FROM mod_nhan_su.employees e JOIN mod_nhan_su.contracts c ON c.employee_id = e.id
     WHERE e.branch_code = ${branchCode} AND e.is_active
       AND c.status IN ('running', 'terminated')
       AND c.start_date <= ${to}::date AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= ${from}::date
     GROUP BY e.id, e.code, e.full_name, e.hire_date
     ORDER BY e.code`.execute(tx)).rows;
}

export type DayDbRow = {
  id: string; employee_id: string; work_date: string; code: DayCode; half_code: HalfCode | null; shift_code: string | null;
  ot_hours: string; night_hours: string; ot_night_hours: string; source: 'auto' | 'manual' | 'request' | 'pos'; request_id: string | null; note: string;
  support_branch: string | null;
  /** Giờ làm của ngày G. */
  work_hours: string;
};
const DAY_COLS = sql`id::text, employee_id::text, work_date::text, code, half_code, shift_code, ot_hours::text, night_hours::text, ot_night_hours::text,
  source, request_id::text, note, support_branch, work_hours::text`;

export async function timesheetDays(tx: Tx, timesheetId: string, employeeId?: string): Promise<DayDbRow[]> {
  return (await sql<DayDbRow>`
    SELECT ${DAY_COLS} FROM mod_nhan_su.timesheet_days
     WHERE timesheet_id = ${timesheetId}::bigint AND ${employeeId ? sql`employee_id = ${employeeId}::bigint` : sql`true`}
     ORDER BY employee_id, work_date`.execute(tx)).rows;
}

export type DayValues = {
  employeeId: string; date: string; code: DayCode; halfCode: HalfCode | null; shiftCode: string | null;
  otHours: number; nightHours: number; otNightHours: number; source: 'auto' | 'manual' | 'request' | 'pos'; requestId: string | null; note: string;
  /** Cửa hàng được hỗ trợ của ngày HT (G19); không truyền = bỏ trống. */
  supportBranch?: string | null;
  /** Giờ làm của ngày G; không truyền = giữ giờ đang có nếu mã vẫn là G (mã khác luôn về 0). */
  workHours?: number;
};

export async function upsertDay(tx: Tx, tenantId: string, timesheetId: string, v: DayValues, actor: string): Promise<void> {
  await sql`
    INSERT INTO mod_nhan_su.timesheet_days (tenant_id, timesheet_id, employee_id, work_date, code, half_code, shift_code, ot_hours, night_hours, ot_night_hours,
      source, request_id, note, support_branch, work_hours, updated_by)
    VALUES (${tenantId}, ${timesheetId}::bigint, ${v.employeeId}::bigint, ${v.date}::date, ${v.code}, ${v.halfCode}, ${v.shiftCode}, ${v.otHours}, ${v.nightHours},
      ${v.otNightHours}, ${v.source}, ${v.requestId}::bigint, ${v.note}, ${v.supportBranch ?? null},
      ${v.code !== 'G' ? sql`0` : v.workHours !== undefined ? sql`${v.workHours}` : sql`COALESCE((SELECT work_hours FROM mod_nhan_su.timesheet_days WHERE timesheet_id = ${timesheetId}::bigint AND employee_id = ${v.employeeId}::bigint AND work_date = ${v.date}::date), 0)`}, ${actor})
    ON CONFLICT (timesheet_id, employee_id, work_date) DO UPDATE SET code = EXCLUDED.code, half_code = EXCLUDED.half_code, shift_code = EXCLUDED.shift_code,
      ot_hours = EXCLUDED.ot_hours, night_hours = EXCLUDED.night_hours, ot_night_hours = EXCLUDED.ot_night_hours, source = EXCLUDED.source,
      request_id = EXCLUDED.request_id, note = EXCLUDED.note, support_branch = EXCLUDED.support_branch, updated_by = EXCLUDED.updated_by, updated_at = now(), work_hours = EXCLUDED.work_hours`.execute(tx);
}

/**
 * Bỏ ngày công ngoài khoảng được chấm (nhân viên ra khỏi bảng, hợp đồng đổi ngày). Chỉ gọi cho bảng công đang mở:
 * ngày công là bản nháp của bảng công, bảng lương chỉ đọc bảng đã chốt.
 */
export async function pruneDays(tx: Tx, timesheetId: string, keep: { employeeId: string; from: string; to: string }[]): Promise<void> {
  await sql`
    DELETE FROM mod_nhan_su.timesheet_days d
     WHERE d.timesheet_id = ${timesheetId}::bigint
       AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(${JSON.stringify(keep)}::jsonb) AS k("employeeId" text, "from" date, "to" date)
                        WHERE k."employeeId"::bigint = d.employee_id AND d.work_date BETWEEN k."from" AND k."to")`.execute(tx);
}

// ── Đơn từ ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RequestStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled';
export type RequestRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; branch_code: string; kind: LeaveKind; from_date: string; to_date: string;
  half_day: boolean; hours: string; night_hours: string; reason: string; status: RequestStatus; decided_by: string | null; decided_at: Date | null;
  decided_note: string | null; row_version: number; created_by: string; created_at: Date; support_branch: string | null;
  /** Nghỉ bù: cách tính của đơn làm thêm (người duyệt chọn) và giờ nghỉ bù cộng / trừ. */
  ot_mode: 'pay' | 'comp' | null; comp_hours: string;
};
const REQ_COLS = sql`r.id::text, r.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, r.branch_code, r.kind, r.from_date::text, r.to_date::text,
  r.half_day, r.hours::text, r.night_hours::text, r.reason, r.status, r.decided_by, r.decided_at, r.decided_note, r.row_version, r.created_by, r.created_at,
  r.support_branch, r.ot_mode, r.comp_hours::text`;

export const toRequest = (r: RequestRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code, kind: r.kind,
  fromDate: r.from_date, toDate: r.to_date, halfDay: r.half_day, hours: Number(r.hours), nightHours: Number(r.night_hours), reason: r.reason,
  status: r.status, decidedBy: r.decided_by, decidedAt: iso(r.decided_at), decidedNote: r.decided_note, version: r.row_version,
  createdBy: r.created_by, createdAt: iso(r.created_at), supportBranch: r.support_branch, otMode: r.ot_mode, compHours: Number(r.comp_hours),
});

export async function listRequests(tx: Tx, f: { branches: readonly string[] | null; status?: RequestStatus; from?: string; to?: string; employeeId?: string }): Promise<RequestRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<RequestRow>`
    SELECT ${REQ_COLS} FROM mod_nhan_su.leave_requests r JOIN mod_nhan_su.employees e ON e.id = r.employee_id
     WHERE ${f.branches ? sql`r.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.status ? sql`r.status = ${f.status}` : sql`true`}
       AND ${f.employeeId ? sql`r.employee_id = ${f.employeeId}::bigint` : sql`true`}
       AND ${f.to ? sql`r.from_date <= ${f.to}::date` : sql`true`}
       AND ${f.from ? sql`r.to_date >= ${f.from}::date` : sql`true`}
     ORDER BY r.from_date DESC, r.id DESC LIMIT 2000`.execute(tx)).rows;
}

export async function getRequest(tx: Tx, id: string, lock = false): Promise<RequestRow | null> {
  return (await sql<RequestRow>`
    SELECT ${REQ_COLS} FROM mod_nhan_su.leave_requests r JOIN mod_nhan_su.employees e ON e.id = r.employee_id
     WHERE r.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF r` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Đơn nghỉ khác (chờ duyệt / đã duyệt) của nhân viên chồng khoảng ngày — đơn làm thêm không tính. */
export async function overlappingLeave(tx: Tx, employeeId: string, from: string, to: string): Promise<RequestRow[]> {
  return (await sql<RequestRow>`
    SELECT ${REQ_COLS} FROM mod_nhan_su.leave_requests r JOIN mod_nhan_su.employees e ON e.id = r.employee_id
     WHERE r.employee_id = ${employeeId}::bigint AND r.kind <> 'ot' AND r.status IN ('submitted', 'approved')
       AND r.from_date <= ${to}::date AND r.to_date >= ${from}::date`.execute(tx)).rows;
}

export type RequestValues = {
  employeeId: string; branchCode: string; kind: LeaveKind; fromDate: string; toDate: string; halfDay: boolean; hours: number; nightHours: number; reason: string;
  supportBranch?: string | null;
  /** Đơn Nghỉ bù: giờ trừ khỏi quỹ. */
  compHours?: number;
};

export async function insertRequest(tx: Tx, tenantId: string, v: RequestValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.leave_requests (tenant_id, employee_id, branch_code, kind, from_date, to_date, half_day, hours, night_hours, reason, support_branch, comp_hours, created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.branchCode}, ${v.kind}, ${v.fromDate}::date, ${v.toDate}::date, ${v.halfDay}, ${v.hours}, ${v.nightHours},
      ${v.reason}, ${v.supportBranch ?? null}, ${v.compHours ?? 0}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function setRequestState(tx: Tx, id: string, version: number, from: RequestStatus[], to: RequestStatus, note: string | null, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.leave_requests SET status = ${to}, decided_by = ${actor}, decided_at = now(), decided_note = ${note},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ANY(${from})`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Đơn đã duyệt của chi nhánh giao với khoảng ngày (để ghi vào bảng công mới lập / vừa cập nhật). */
export async function approvedRequests(tx: Tx, branchCode: string, from: string, to: string): Promise<RequestRow[]> {
  return listRequests(tx, { branches: [branchCode], status: 'approved', from, to });
}

/** Số đơn chờ duyệt của chi nhánh trong khoảng ngày. */
export async function pendingRequestCount(tx: Tx, branchCode: string, from: string, to: string): Promise<number> {
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.leave_requests
     WHERE branch_code = ${branchCode} AND status = 'submitted' AND from_date <= ${to}::date AND to_date >= ${from}::date`.execute(tx)).rows[0]!.n;
}

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — quỹ nghỉ bù tính từ đơn: cộng đơn làm thêm đã duyệt chọn nghỉ bù, trừ đơn Nghỉ bù chờ duyệt / đã duyệt (đóng góp)
/** Ghi cách tính của đơn làm thêm lúc duyệt (cùng giao dịch với chuyển trạng thái). */
export async function setOtMode(tx: Tx, id: string, mode: 'pay' | 'comp', compHours: number): Promise<void> {
  await sql`UPDATE mod_nhan_su.leave_requests SET ot_mode = ${mode}, comp_hours = ${compHours} WHERE id = ${id}::bigint AND kind = 'ot'`.execute(tx);
}

export type CompBalance = { earned: number; used: number; pending: number; available: number };
/** Quỹ nghỉ bù của nhân viên; `exceptId` = bỏ một đơn khi tính (đơn đang duyệt / đang huỷ). */
export async function compBalance(tx: Tx, employeeId: string, exceptId?: string): Promise<CompBalance> {
  const r = (await sql<{ earned: string; used: string; pending: string }>`
    SELECT COALESCE(SUM(comp_hours) FILTER (WHERE kind = 'ot' AND ot_mode = 'comp' AND status = 'approved'), 0)::text AS earned,
           COALESCE(SUM(comp_hours) FILTER (WHERE kind = 'comp' AND status = 'approved'), 0)::text AS used,
           COALESCE(SUM(comp_hours) FILTER (WHERE kind = 'comp' AND status = 'submitted'), 0)::text AS pending
      FROM mod_nhan_su.leave_requests
     WHERE employee_id = ${employeeId}::bigint AND (kind = 'comp' OR ot_mode = 'comp') ${exceptId ? sql`AND id <> ${exceptId}::bigint` : sql``}`.execute(tx)).rows[0]!;
  const earned = Number(r.earned); const used = Number(r.used); const pending = Number(r.pending);
  return { earned, used, pending, available: Math.round((earned - used - pending) * 100) / 100 };
}

/** Giờ làm thêm tính nghỉ bù đã duyệt trong khoảng ngày, theo nhân viên (cộng vào cảnh báo giờ làm thêm tháng). */
export async function compOtHoursByEmployee(tx: Tx, branchCode: string, from: string, to: string): Promise<Map<string, number>> {
  const rows = (await sql<{ employee_id: string; h: string }>`
    SELECT employee_id::text, SUM(hours)::text AS h FROM mod_nhan_su.leave_requests
     WHERE branch_code = ${branchCode} AND kind = 'ot' AND ot_mode = 'comp' AND status = 'approved' AND from_date BETWEEN ${from}::date AND ${to}::date
     GROUP BY employee_id`.execute(tx)).rows;
  return new Map(rows.map((x) => [x.employee_id, Number(x.h)]));
}
