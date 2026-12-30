/** Đọc / ghi phần chia chi phí lương nhân viên luân chuyển (mod_nhan_su.payroll_cost_splits, PHASE-044 G19). Chạy trong ctx.data.module. */
// [2026-12-18 03:46 PM khanhtd] PHASE-044 — G19 / NT-NS-013: ngày công theo cửa hàng, đối tượng nội bộ của chi nhánh, dòng chia đã ghi sổ (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { SplitDay, SplitRow } from './domain/chia-chi-phi.js';
import type { Tx } from './store.js';

/** Ngày công của bảng công (đã chốt) theo nhân viên, kèm giờ của ca xếp ngày đó (trống = không xếp ca). */
export async function splitDaysOf(tx: Tx, timesheetId: string): Promise<Map<string, SplitDay[]>> {
  const rows = (await sql<{ employee_id: string; code: SplitDay['code']; half_code: SplitDay['halfCode']; shift_hours: string | null; ot_hours: string; support_branch: string | null; work_hours: string | null }>`
    SELECT d.employee_id::text, d.code, d.half_code, s.work_hours::text AS shift_hours, d.ot_hours::text, d.support_branch, d.work_hours::text
      FROM mod_nhan_su.timesheet_days d LEFT JOIN mod_nhan_su.shifts s ON s.code = d.shift_code
     WHERE d.timesheet_id = ${timesheetId}::bigint
     ORDER BY d.employee_id, d.work_date`.execute(tx)).rows;
  const out = new Map<string, SplitDay[]>();
  for (const r of rows) {
    const day: SplitDay = { code: r.code, halfCode: r.half_code, shiftHours: r.shift_hours === null ? null : Number(r.shift_hours), otHours: Number(r.ot_hours), supportBranch: r.support_branch, workHours: Number(r.work_hours ?? 0) };
    out.set(r.employee_id, [...(out.get(r.employee_id) ?? []), day]);
  }
  return out;
}

/** Mã đối tượng đang dùng trong danh mục đối tượng của sổ (chỉ đọc; module không tự tạo đối tượng nội bộ). */
export async function activePartners(tx: Tx, codes: string[]): Promise<Set<string>> {
  if (!codes.length) return new Set();
  return new Set((await sql<{ code: string }>`
    SELECT code FROM bizcity_read.partners WHERE code = ANY(${codes}) AND is_active IS DISTINCT FROM false`.execute(tx)).rows.map((r) => r.code));
}

/** Phiên bản kế tiếp của cặp phiếu chuyển chi phí theo cửa hàng nhận (mỗi lần ghi sổ trước đó là một phiên bản). */
export async function splitVersions(tx: Tx, runId: string): Promise<Map<string, number>> {
  return new Map((await sql<{ to_branch: string; n: number }>`
    SELECT to_branch, count(DISTINCT ledger_version)::int AS n FROM mod_nhan_su.payroll_cost_splits WHERE run_id = ${runId}::bigint GROUP BY to_branch`.execute(tx))
    .rows.map((r) => [r.to_branch, r.n + 1]));
}

export async function insertSplits(tx: Tx, tenantId: string, runId: string, home: string, rows: SplitRow[], versions: Map<string, number>, actor: string): Promise<void> {
  for (const r of rows) {
    await sql`
      INSERT INTO mod_nhan_su.payroll_cost_splits (tenant_id, run_id, ledger_version, employee_id, from_branch, to_branch, hours, total_hours, cost, amount, ins_amount, created_by)
      VALUES (${tenantId}, ${runId}::bigint, ${versions.get(r.toBranch) ?? 1}, ${r.employeeId}::bigint, ${home}, ${r.toBranch}, ${r.hours}, ${r.totalHours}, ${r.cost},
        ${r.amount}, ${r.insAmount}, ${actor})`.execute(tx);
  }
}

/** Cửa hàng nhận của các dòng chia còn hiệu lực — để huỷ cặp phiếu khi bỏ ghi sổ. */
export async function postedSplitBranches(tx: Tx, runId: string): Promise<string[]> {
  return (await sql<{ to_branch: string }>`
    SELECT DISTINCT to_branch FROM mod_nhan_su.payroll_cost_splits WHERE run_id = ${runId}::bigint AND status = 'posted' ORDER BY to_branch`.execute(tx)).rows.map((r) => r.to_branch);
}

export async function cancelSplits(tx: Tx, runId: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.payroll_cost_splits SET status = 'cancelled', cancelled_at = now() WHERE run_id = ${runId}::bigint AND status = 'posted'`.execute(tx);
}

export type SplitListRow = { employee_id: string; employee_code: string; employee_name: string; to_branch: string; hours: string; total_hours: string; cost: string; amount: string; ins_amount: string };

/** Dòng chia còn hiệu lực của một bảng lương (hiện ở chi tiết bảng lương). */
export async function runSplits(tx: Tx, runId: string): Promise<SplitListRow[]> {
  return (await sql<SplitListRow>`
    SELECT c.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, c.to_branch, c.hours::text, c.total_hours::text, c.cost::text, c.amount::text, c.ins_amount::text
      FROM mod_nhan_su.payroll_cost_splits c JOIN mod_nhan_su.employees e ON e.id = c.employee_id
     WHERE c.run_id = ${runId}::bigint AND c.status = 'posted' ORDER BY c.to_branch, e.code`.execute(tx)).rows;
}
