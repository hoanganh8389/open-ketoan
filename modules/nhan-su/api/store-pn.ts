/**
 * Đọc / ghi CSDL phần phép năm (PHASE-044 B7): mod_nhan_su.leave_entries; đọc thêm employees, leave_requests, timesheets.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị). Không chạm bảng Core.
 */
// [2026-12-12 05:20 PM khanhtd] PHASE-044 — B7: kho dữ liệu sổ phép năm (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Entry, EntryKind } from './domain/phep-nam.js';
import type { Tx } from './store.js';

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export type EntryStatus = 'submitted' | 'approved' | 'cancelled';
export type EntryRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; branch_code: string; year: number; kind: EntryKind; period: string | null;
  days: string; expires_on: string | null; timesheet_id: string | null; qualifying: boolean | null; status: EntryStatus; reason: string;
  approved_by: string | null; approved_at: Date | null; cancelled_note: string | null; row_version: number; created_by: string; created_at: Date;
};
const COLS = sql`l.id::text, l.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, l.branch_code, l.year, l.kind, l.period, l.days::text,
  l.expires_on::text, l.timesheet_id::text, l.qualifying, l.status, l.reason, l.approved_by, l.approved_at, l.cancelled_note, l.row_version, l.created_by, l.created_at`;

export const toEntry = (r: EntryRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code, year: r.year, kind: r.kind,
  period: r.period, days: Number(r.days), expiresOn: r.expires_on, timesheetId: r.timesheet_id, qualifying: r.qualifying, status: r.status, reason: r.reason,
  approvedBy: r.approved_by, approvedAt: iso(r.approved_at), cancelledNote: r.cancelled_note, version: r.row_version, createdBy: r.created_by, createdAt: iso(r.created_at),
});
export const asEntry = (r: EntryRow): Entry => ({ kind: r.kind, period: r.period, days: Number(r.days), expiresOn: r.expires_on });

/** Dòng sổ phép của các nhân viên trong năm (mặc định chỉ dòng đã duyệt). */
export async function entriesOf(tx: Tx, employeeIds: string[], year: number, all = false): Promise<EntryRow[]> {
  if (!employeeIds.length) return [];
  return (await sql<EntryRow>`
    SELECT ${COLS} FROM mod_nhan_su.leave_entries l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.employee_id = ANY(${employeeIds}::bigint[]) AND l.year = ${year} AND ${all ? sql`true` : sql`l.status = 'approved'`}
     ORDER BY l.employee_id, l.period NULLS FIRST, l.id`.execute(tx)).rows;
}

export async function getEntry(tx: Tx, id: string, lock = false): Promise<EntryRow | null> {
  return (await sql<EntryRow>`
    SELECT ${COLS} FROM mod_nhan_su.leave_entries l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF l` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Phiếu điều chỉnh của chi nhánh (lọc trạng thái / năm). */
export async function listAdjusts(tx: Tx, f: { branches: readonly string[] | null; year?: number; status?: EntryStatus }): Promise<EntryRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<EntryRow>`
    SELECT ${COLS} FROM mod_nhan_su.leave_entries l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.kind = 'adjust' AND ${f.branches ? sql`l.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.year ? sql`l.year = ${f.year}` : sql`true`} AND ${f.status ? sql`l.status = ${f.status}` : sql`true`}
     ORDER BY l.id DESC LIMIT 1000`.execute(tx)).rows;
}

export type EntryValues = {
  employeeId: string; branchCode: string; year: number; kind: EntryKind; period: string | null; days: number; expiresOn: string | null;
  timesheetId: string | null; qualifying: boolean | null; status: EntryStatus; reason: string; approvedBy: string | null;
};

export async function insertEntry(tx: Tx, tenantId: string, v: EntryValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.leave_entries (tenant_id, employee_id, branch_code, year, kind, period, days, expires_on, timesheet_id, qualifying, status, reason,
      approved_by, approved_at, created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.branchCode}, ${v.year}, ${v.kind}, ${v.period}, ${v.days}, ${v.expiresOn}::date, ${v.timesheetId}::bigint,
      ${v.qualifying}, ${v.status}, ${v.reason}, ${v.approvedBy}, ${v.approvedBy ? sql`now()` : sql`NULL`}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Đổi trạng thái phiếu điều chỉnh. 0 = lệch phiên bản / trạng thái. */
export async function setEntryState(tx: Tx, id: string, version: number, from: EntryStatus[], to: EntryStatus, note: string | null, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.leave_entries SET status = ${to},
      approved_by = ${to === 'approved' ? sql`${actor}` : sql`approved_by`}, approved_at = ${to === 'approved' ? sql`now()` : sql`approved_at`},
      cancelled_note = ${to === 'cancelled' ? sql`${note}` : sql`cancelled_note`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ANY(${from})`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Huỷ các dòng cộng dồn / đã nghỉ sinh từ một lần chốt công (mở lại công). Trả các nhân viên bị chạm. */
export async function cancelTimesheetEntries(tx: Tx, timesheetId: string, note: string, actor: string): Promise<string[]> {
  return (await sql<{ employee_id: string }>`
    UPDATE mod_nhan_su.leave_entries SET status = 'cancelled', cancelled_note = ${note}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE timesheet_id = ${timesheetId}::bigint AND status = 'approved'
    RETURNING employee_id::text`.execute(tx)).rows.map((r) => r.employee_id);
}

/** Huỷ phép tồn chuyển sang năm `year` của các nhân viên (mở lại chốt năm). */
export async function cancelCarry(tx: Tx, employeeIds: string[], year: number, note: string, actor: string): Promise<number> {
  if (!employeeIds.length) return 0;
  const r = await sql`
    UPDATE mod_nhan_su.leave_entries SET status = 'cancelled', cancelled_note = ${note}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE kind = 'carry_in' AND year = ${year} AND status = 'approved' AND employee_id = ANY(${employeeIds}::bigint[])`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Nhân viên có phép tồn đã chuyển sang năm `year` (đã chốt năm trước). */
export async function carriedEmployees(tx: Tx, employeeIds: string[], year: number): Promise<string[]> {
  if (!employeeIds.length) return [];
  return (await sql<{ employee_id: string }>`
    SELECT DISTINCT employee_id::text FROM mod_nhan_su.leave_entries
     WHERE kind = 'carry_in' AND year = ${year} AND status = 'approved' AND employee_id = ANY(${employeeIds}::bigint[])`.execute(tx)).rows.map((r) => r.employee_id);
}

export type BookEmployee = { id: string; code: string; full_name: string; branch_code: string; hire_date: string; annual_leave_base: number; is_active: boolean };

/** Nhân viên của sổ phép: thuộc chi nhánh trong phạm vi, đang dùng hoặc có dòng sổ phép trong năm. */
export async function bookEmployees(tx: Tx, branches: readonly string[] | null, year: number, employeeId?: string): Promise<BookEmployee[]> {
  if (branches && !branches.length) return [];
  return (await sql<BookEmployee>`
    SELECT e.id::text, e.code, e.full_name, e.branch_code, e.hire_date::text, e.annual_leave_base, e.is_active FROM mod_nhan_su.employees e
     WHERE ${branches ? sql`e.branch_code = ANY(${[...branches]})` : sql`true`}
       AND ${employeeId ? sql`e.id = ${employeeId}::bigint` : sql`true`}
       AND e.hire_date <= make_date(${year}, 12, 31)
       AND (e.is_active OR EXISTS (SELECT 1 FROM mod_nhan_su.leave_entries l WHERE l.employee_id = e.id AND l.year = ${year} AND l.status = 'approved'))
     ORDER BY e.code`.execute(tx)).rows;
}

/** Đơn phép năm chờ duyệt / đã duyệt của nhân viên giao với năm (trừ đơn `exceptId`). */
export async function annualRequests(tx: Tx, employeeId: string, year: number, exceptId?: string) {
  return (await sql<{ id: string; from_date: string; to_date: string; half_day: boolean; branch_code: string; status: string }>`
    SELECT id::text, from_date::text, to_date::text, half_day, branch_code, status FROM mod_nhan_su.leave_requests
     WHERE employee_id = ${employeeId}::bigint AND kind = 'annual' AND status IN ('submitted', 'approved')
       AND from_date <= make_date(${year}, 12, 31) AND to_date >= make_date(${year}, 1, 1)
       AND ${exceptId ? sql`id <> ${exceptId}::bigint` : sql`true`}`.execute(tx)).rows;
}

/** Lịch và trạng thái bảng công đang sống của chi nhánh theo kỳ. */
export async function branchCalendars(tx: Tx, branchCode: string, periods: string[]) {
  if (!periods.length) return [];
  return (await sql<{ period: string; status: string; weekly_off: number[]; holidays: string[] }>`
    SELECT period, status, weekly_off::int[] AS weekly_off, holidays::text[] AS holidays FROM mod_nhan_su.timesheets
     WHERE branch_code = ${branchCode} AND status <> 'cancelled' AND period = ANY(${periods})`.execute(tx)).rows;
}

/** Bảng công đã chốt của chi nhánh ở kỳ sau `period` trong cùng năm. */
export async function laterClosedTimesheet(tx: Tx, branchCode: string, period: string): Promise<string | null> {
  return (await sql<{ period: string }>`
    SELECT period FROM mod_nhan_su.timesheets
     WHERE branch_code = ${branchCode} AND status = 'closed' AND period > ${period} AND substr(period, 1, 4) = ${period.slice(0, 4)}
     ORDER BY period LIMIT 1`.execute(tx)).rows[0]?.period ?? null;
}

/** Số phiếu điều chỉnh chờ duyệt của chi nhánh trong năm. */
export async function pendingAdjustCount(tx: Tx, branchCode: string, year: number): Promise<number> {
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.leave_entries WHERE kind = 'adjust' AND status = 'submitted' AND branch_code = ${branchCode} AND year = ${year}`.execute(tx)).rows[0]!.n;
}

/** Số dòng đã nghỉ của năm `year` của các nhân viên (để biết phép tồn đã được dùng chưa). */
export async function usedCount(tx: Tx, employeeIds: string[], year: number): Promise<number> {
  if (!employeeIds.length) return 0;
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.leave_entries
     WHERE kind = 'used' AND year = ${year} AND status = 'approved' AND days > 0 AND employee_id = ANY(${employeeIds}::bigint[])`.execute(tx)).rows[0]!.n;
}

/** Nhân viên có dòng sổ phép (đã duyệt) sinh từ một bảng công. */
export async function timesheetEntryEmployees(tx: Tx, timesheetId: string): Promise<string[]> {
  return (await sql<{ employee_id: string }>`
    SELECT DISTINCT employee_id::text FROM mod_nhan_su.leave_entries WHERE timesheet_id = ${timesheetId}::bigint AND status = 'approved'`.execute(tx)).rows.map((r) => r.employee_id);
}
