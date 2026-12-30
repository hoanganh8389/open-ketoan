/**
 * Truy cập CSDL cho lượt chấm công nhận từ POS (NT-NS-018). Chỉ SQL, không luật nghiệp vụ. Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: lưu lượt chấm POS, ghép hồ sơ theo danh tính WordPress (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Tx } from './store.js';

/** Một lượt chấm đã chuẩn hoá, đúng cột của attendance_punches. */
export type PunchIn = {
  site: string; recordId: number; wpSub: string; email: string; name: string; branchCode: string; workDate: string;
  shiftCode: string; shiftName: string; checkInAt: string | null; checkOutAt: string | null; leaveType: '' | 'co_phep' | 'khong_phep';
  status: string; lateMinutes: number; earlyMinutes: number; overtimeMinutes: number; workedMinutes: number; workValue: number;
  inSource: string; outSource: string; deleted: boolean; updatedAt: string;
};

export type PunchRow = {
  id: string; source_site: string; record_id: string; wp_sub: string; person_email: string; person_name: string; branch_code: string; work_date: string;
  shift_code: string; shift_name: string; check_in_at: Date | null; check_out_at: Date | null; leave_type: string; status: string;
  late_minutes: number; early_minutes: number; overtime_minutes: number; worked_minutes: number; work_value: string; is_deleted: boolean;
  source_updated_at: Date; employee_id: string | null; employee_code: string | null; employee_name: string | null; updated_at: Date;
  /** Tổng phút làm thêm cả tháng của danh tính (mọi cửa hàng, bỏ lượt đã xoá) — chỉ có ở listPunches. */
  month_ot_minutes?: number;
};

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
export const toPunch = (r: PunchRow) => ({
  id: r.id, site: r.source_site, recordId: r.record_id, wpSub: r.wp_sub, email: r.person_email, name: r.person_name, branchCode: r.branch_code,
  workDate: r.work_date, shiftCode: r.shift_code, shiftName: r.shift_name, checkInAt: iso(r.check_in_at), checkOutAt: iso(r.check_out_at),
  leaveType: r.leave_type, status: r.status, lateMinutes: r.late_minutes, earlyMinutes: r.early_minutes, overtimeMinutes: r.overtime_minutes,
  workedMinutes: r.worked_minutes, workValue: Number(r.work_value), deleted: r.is_deleted, sourceUpdatedAt: iso(r.source_updated_at),
  employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, receivedAt: iso(r.updated_at),
  monthOtHours: Math.round(Number(r.month_ot_minutes ?? 0) / 0.6) / 100,
});

/** Mã chi nhánh có ở danh mục chi nhánh của đơn vị. */
export async function knownBranches(tx: Tx, codes: string[]): Promise<Set<string>> {
  if (!codes.length) return new Set();
  const rows = (await sql<{ code: string }>`SELECT code FROM bizcity_read.branches WHERE code = ANY(${codes}::text[])`.execute(tx)).rows;
  return new Set(rows.map((r) => r.code));
}

/** Hồ sơ đã ghép danh tính WordPress: wp_sub → id hồ sơ. */
export async function employeesBySub(tx: Tx, subs: string[]): Promise<Map<string, string>> {
  if (!subs.length) return new Map();
  const rows = (await sql<{ id: string; wp_sub: string }>`
    SELECT id::text, wp_sub FROM mod_nhan_su.employees WHERE wp_sub = ANY(${subs}::text[])`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.wp_sub, r.id]));
}

/** Hồ sơ chưa ghép WordPress có email đăng nhập trùng (không phân biệt hoa thường): email → id. Email trùng nhiều hồ sơ không có (chỉ mục duy nhất). */
export async function unmatchedByEmail(tx: Tx, emails: string[]): Promise<Map<string, string>> {
  if (!emails.length) return new Map();
  const rows = (await sql<{ id: string; email: string }>`
    SELECT id::text, lower(login_email) AS email FROM mod_nhan_su.employees
     WHERE wp_sub IS NULL AND login_email IS NOT NULL AND lower(login_email) = ANY(${emails}::text[])`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.email, r.id]));
}

/** Gắn danh tính WordPress vào hồ sơ. false = hồ sơ đã có danh tính khác, hoặc danh tính đã gắn hồ sơ khác. */
export async function setWpSub(tx: Tx, employeeId: string, wpSub: string, actor: string): Promise<boolean> {
  const taken = (await sql<{ id: string }>`SELECT id::text FROM mod_nhan_su.employees WHERE wp_sub = ${wpSub} AND id <> ${employeeId}::bigint`.execute(tx)).rows[0];
  if (taken) return false;
  const r = await sql`UPDATE mod_nhan_su.employees SET wp_sub = ${wpSub}, updated_at = now(), updated_by = ${actor}
    WHERE id = ${employeeId}::bigint AND (wp_sub IS NULL OR wp_sub = ${wpSub})`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

/** Ghép mọi lượt chưa ghép của một danh tính vào hồ sơ. Trả số lượt đã ghép. */
export async function linkPunches(tx: Tx, wpSub: string, employeeId: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.attendance_punches SET employee_id = ${employeeId}::bigint, updated_at = now()
    WHERE wp_sub = ${wpSub} AND employee_id IS NULL`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/**
 * Thêm hoặc cập nhật một lượt theo (site, record_id). Bản có source_updated_at cũ hơn hoặc bằng bản đang lưu thì bỏ qua (gửi lặp / lệch thứ tự).
 * Trả 'create' | 'update' | 'stale'.
 */
export async function upsertPunch(tx: Tx, tenantId: string, p: PunchIn, employeeId: string | null, actor: string): Promise<'create' | 'update' | 'stale'> {
  const r = await sql<{ created: boolean }>`
    INSERT INTO mod_nhan_su.attendance_punches (tenant_id, source_site, record_id, wp_sub, person_email, person_name, branch_code, work_date,
      shift_code, shift_name, check_in_at, check_out_at, leave_type, status, late_minutes, early_minutes, overtime_minutes, worked_minutes,
      work_value, in_source, out_source, is_deleted, source_updated_at, employee_id, received_by)
    VALUES (${tenantId}, ${p.site}, ${p.recordId}, ${p.wpSub}, ${p.email}, ${p.name}, ${p.branchCode}, ${p.workDate}::date,
      ${p.shiftCode}, ${p.shiftName}, ${p.checkInAt}::timestamptz, ${p.checkOutAt}::timestamptz, ${p.leaveType}, ${p.status},
      ${p.lateMinutes}, ${p.earlyMinutes}, ${p.overtimeMinutes}, ${p.workedMinutes}, ${p.workValue}, ${p.inSource}, ${p.outSource},
      ${p.deleted}, ${p.updatedAt}::timestamptz, ${employeeId}::bigint, ${actor})
    ON CONFLICT (tenant_id, source_site, record_id) DO UPDATE SET
      wp_sub = EXCLUDED.wp_sub, person_email = EXCLUDED.person_email, person_name = EXCLUDED.person_name, branch_code = EXCLUDED.branch_code,
      work_date = EXCLUDED.work_date, shift_code = EXCLUDED.shift_code, shift_name = EXCLUDED.shift_name, check_in_at = EXCLUDED.check_in_at,
      check_out_at = EXCLUDED.check_out_at, leave_type = EXCLUDED.leave_type, status = EXCLUDED.status, late_minutes = EXCLUDED.late_minutes,
      early_minutes = EXCLUDED.early_minutes, overtime_minutes = EXCLUDED.overtime_minutes, worked_minutes = EXCLUDED.worked_minutes,
      work_value = EXCLUDED.work_value, in_source = EXCLUDED.in_source, out_source = EXCLUDED.out_source, is_deleted = EXCLUDED.is_deleted,
      source_updated_at = EXCLUDED.source_updated_at,
      employee_id = CASE WHEN attendance_punches.wp_sub = EXCLUDED.wp_sub THEN coalesce(attendance_punches.employee_id, EXCLUDED.employee_id) ELSE EXCLUDED.employee_id END,
      received_by = EXCLUDED.received_by, updated_at = now()
    WHERE attendance_punches.source_updated_at < EXCLUDED.source_updated_at
    RETURNING (xmax = 0) AS created`.execute(tx);
  const row = r.rows[0];
  return !row ? 'stale' : row.created ? 'create' : 'update';
}

export type PunchFilter = { from: string; to: string; branches: readonly string[] | null; unmatched: boolean; employeeId: string | null; limit: number };

export async function listPunches(tx: Tx, f: PunchFilter): Promise<PunchRow[]> {
  return (await sql<PunchRow>`
    SELECT p.id::text, p.source_site, p.record_id::text, p.wp_sub, p.person_email, p.person_name, p.branch_code, p.work_date::text,
           p.shift_code, p.shift_name, p.check_in_at, p.check_out_at, p.leave_type, p.status, p.late_minutes, p.early_minutes,
           p.overtime_minutes, p.worked_minutes, p.work_value::text, p.is_deleted, p.source_updated_at, p.employee_id::text,
           e.code AS employee_code, e.full_name AS employee_name, p.updated_at,
           -- [2026-12-29 02:10 PM khanhtd] PHASE-044 — giờ làm thêm cả tháng của người chấm (cảnh báo đỏ ở thẻ POS) (đóng góp)
           (SELECT COALESCE(SUM(q.overtime_minutes), 0)::int FROM mod_nhan_su.attendance_punches q
             WHERE q.wp_sub = p.wp_sub AND NOT q.is_deleted AND date_trunc('month', q.work_date) = date_trunc('month', p.work_date)) AS month_ot_minutes
      FROM mod_nhan_su.attendance_punches p
      LEFT JOIN mod_nhan_su.employees e ON e.id = p.employee_id
     WHERE p.work_date BETWEEN ${f.from}::date AND ${f.to}::date
       ${f.branches ? sql`AND p.branch_code = ANY(${[...f.branches]}::text[])` : sql``}
       ${f.unmatched ? sql`AND p.employee_id IS NULL` : sql``}
       ${f.employeeId ? sql`AND p.employee_id = ${f.employeeId}::bigint` : sql``}
     ORDER BY p.work_date DESC, p.branch_code, p.check_in_at DESC NULLS LAST, p.id DESC
     LIMIT ${f.limit}`.execute(tx)).rows;
}

/** Một lượt bất kỳ của danh tính (để lấy email / tên khi ghép tay). */
export async function punchOfSub(tx: Tx, wpSub: string): Promise<{ branch_code: string } | null> {
  return (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_nhan_su.attendance_punches WHERE wp_sub = ${wpSub} ORDER BY id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;
}

export type PunchForDay = {
  employee_id: string; work_date: string; branch_code: string; check_in_at: Date | null; check_out_at: Date | null;
  leave_type: '' | 'co_phep' | 'khong_phep'; status: string; work_value: string; overtime_minutes: number; worked_minutes: number; is_deleted: boolean;
};

/** Lượt chấm đã ghép của các nhân viên trong khoảng ngày, mọi cửa hàng (để thấy ngày đi hỗ trợ). Dùng cho "Lấy công từ POS". */
// [2026-12-24 11:30 AM khanhtd] PHASE-044 — B12 (S044-38): lượt chấm theo nhân viên × ngày cho bảng công (đóng góp)
export async function punchesForEmployees(tx: Tx, employeeIds: string[], from: string, to: string): Promise<PunchForDay[]> {
  if (!employeeIds.length) return [];
  return (await sql<PunchForDay>`
    SELECT employee_id::text, work_date::text, branch_code, check_in_at, check_out_at, leave_type, status, work_value::text,
           overtime_minutes, worked_minutes, is_deleted
      FROM mod_nhan_su.attendance_punches
     WHERE employee_id = ANY(${employeeIds}::bigint[]) AND work_date BETWEEN ${from}::date AND ${to}::date
     ORDER BY employee_id, work_date, id`.execute(tx)).rows;
}

/** Số lượt chưa ghép hồ sơ của một chi nhánh trong khoảng ngày (nhắc ghép trước khi lấy công). */
export async function unmatchedCount(tx: Tx, branchCode: string, from: string, to: string): Promise<number> {
  return Number((await sql<{ n: string }>`
    SELECT count(*)::text AS n FROM mod_nhan_su.attendance_punches
     WHERE branch_code = ${branchCode} AND employee_id IS NULL AND NOT is_deleted AND work_date BETWEEN ${from}::date AND ${to}::date`.execute(tx)).rows[0]?.n ?? 0);
}
