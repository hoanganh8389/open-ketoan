/**
 * Truy cập CSDL của hồ sơ nghỉ việc (PHASE-044 B10). Mọi câu SQL chạy trong ctx.data.module (vai trò mod_nhan_su_owner, RLS theo đơn vị).
 */
// [2026-12-14 10:30 AM khanhtd] PHASE-044 — B10 (S044-12): bảng terminations, hợp đồng / thời gian làm việc của người nghỉ (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { CheckItem, TermReason, TermStatus } from './domain/nghi-viec.js';
import type { ContractKind } from './domain/rules.js';
import type { RunRow, Tx } from './store.js';

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export type TermRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; contract_id: string; contract_no: string; contract_kind: ContractKind;
  branch_code: string; reason: TermReason; request_date: string; last_day: string; basis: string; notice_required: string; earliest_last_day: string | null;
  pay_deadline: string; checklist: CheckItem[]; status: TermStatus; note: string; cancelled_reason: string | null; row_version: number;
  approved_by: string | null; approved_at: Date | null; closed_by: string | null; closed_at: Date | null; created_by: string; created_at: Date; updated_at: Date;
  run_id: string | null; run_status: string | null;
};
const COLS = sql`t.id::text, t.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, t.contract_id::text, c.contract_no, c.kind AS contract_kind,
  t.branch_code, t.reason, t.request_date::text, t.last_day::text, t.basis, t.notice_required, t.earliest_last_day::text, t.pay_deadline::text, t.checklist,
  t.status, t.note, t.cancelled_reason, t.row_version, t.approved_by, t.approved_at, t.closed_by, t.closed_at, t.created_by, t.created_at, t.updated_at,
  r.id::text AS run_id, r.status AS run_status`;
const FROM = sql`mod_nhan_su.terminations t JOIN mod_nhan_su.employees e ON e.id = t.employee_id JOIN mod_nhan_su.contracts c ON c.id = t.contract_id
  LEFT JOIN mod_nhan_su.payroll_runs r ON r.termination_id = t.id AND r.status <> 'cancelled'`;

export const toTerm = (r: TermRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, contractId: r.contract_id, contractNo: r.contract_no,
  contractKind: r.contract_kind, branchCode: r.branch_code, reason: r.reason, requestDate: r.request_date, lastDay: r.last_day, basis: r.basis,
  noticeRequired: r.notice_required, earliestLastDay: r.earliest_last_day, payDeadline: r.pay_deadline, checklist: r.checklist, status: r.status, note: r.note,
  cancelledReason: r.cancelled_reason, version: r.row_version, approvedBy: r.approved_by, approvedAt: iso(r.approved_at), closedBy: r.closed_by,
  closedAt: iso(r.closed_at), createdBy: r.created_by, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), runId: r.run_id, runStatus: r.run_status,
});

export async function listTerminations(tx: Tx, f: { branches: readonly string[] | null; status?: TermStatus; from?: string; to?: string; q?: string }): Promise<TermRow[]> {
  if (f.branches && !f.branches.length) return [];
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  return (await sql<TermRow>`
    SELECT ${COLS} FROM ${FROM}
     WHERE ${f.branches ? sql`t.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.status ? sql`t.status = ${f.status}` : sql`true`}
       AND ${f.from ? sql`t.last_day >= ${f.from}::date` : sql`true`}
       AND ${f.to ? sql`t.last_day <= ${f.to}::date` : sql`true`}
       AND ${q ? sql`(e.code ILIKE ${q} OR e.full_name ILIKE ${q})` : sql`true`}
     ORDER BY t.last_day DESC, t.id DESC LIMIT 500`.execute(tx)).rows;
}

export async function getTermination(tx: Tx, id: string, lock = false): Promise<TermRow | null> {
  if (lock) await sql`SELECT 1 FROM mod_nhan_su.terminations WHERE id = ${id}::bigint FOR UPDATE`.execute(tx);
  return (await sql<TermRow>`SELECT ${COLS} FROM ${FROM} WHERE t.id = ${id}::bigint`.execute(tx)).rows[0] ?? null;
}

export async function branchOfTermination(tx: Tx, id: string): Promise<string | undefined> {
  return (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_nhan_su.terminations WHERE id = ${id}::bigint`.execute(tx)).rows[0]?.branch_code;
}

/** Hồ sơ chưa huỷ của nhân viên (mỗi hợp đồng một hồ sơ). */
export async function openTermination(tx: Tx, employeeId: string, exceptId: string | null): Promise<{ id: string; status: TermStatus } | null> {
  return (await sql<{ id: string; status: TermStatus }>`
    SELECT id::text, status FROM mod_nhan_su.terminations WHERE employee_id = ${employeeId}::bigint AND status <> 'cancelled'
       AND ${exceptId ? sql`id <> ${exceptId}::bigint` : sql`true`} ORDER BY terminations.id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;
}

export type TermValues = {
  employeeId: string; contractId: string; branchCode: string; reason: TermReason; requestDate: string; lastDay: string; basis: string;
  noticeRequired: string; earliestLastDay: string | null; payDeadline: string; note: string;
};

export async function insertTermination(tx: Tx, tenantId: string, v: TermValues, checklist: CheckItem[], actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.terminations (tenant_id, employee_id, contract_id, branch_code, reason, request_date, last_day, basis, notice_required,
      earliest_last_day, pay_deadline, checklist, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.contractId}::bigint, ${v.branchCode}, ${v.reason}, ${v.requestDate}::date, ${v.lastDay}::date, ${v.basis},
      ${v.noticeRequired}, ${v.earliestLastDay}::date, ${v.payDeadline}::date, ${JSON.stringify(checklist)}::jsonb, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function updateTermination(tx: Tx, id: string, version: number, v: TermValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.terminations SET contract_id = ${v.contractId}::bigint, reason = ${v.reason}, request_date = ${v.requestDate}::date, last_day = ${v.lastDay}::date,
      basis = ${v.basis}, notice_required = ${v.noticeRequired}, earliest_last_day = ${v.earliestLastDay}::date, pay_deadline = ${v.payDeadline}::date,
      note = ${v.note}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export type TermPatch = {
  status?: TermStatus; checklist?: CheckItem[]; approved_by?: string; closed_by?: string; cancelled_reason?: string;
};
export async function patchTermination(tx: Tx, id: string, version: number, from: TermStatus[], p: TermPatch, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.terminations SET
      status = ${p.status ?? sql`status`},
      checklist = ${p.checklist ? sql`${JSON.stringify(p.checklist)}::jsonb` : sql`checklist`},
      approved_by = ${p.approved_by ?? sql`approved_by`}, approved_at = ${p.approved_by ? sql`now()` : sql`approved_at`},
      closed_by = ${p.closed_by ?? sql`closed_by`}, closed_at = ${p.closed_by ? sql`now()` : sql`closed_at`},
      cancelled_reason = ${p.cancelled_reason ?? sql`cancelled_reason`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ANY(${from})`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Hợp đồng đang hiệu lực (đã duyệt) của nhân viên bắt đầu không sau `date` — hợp đồng sẽ bị chấm dứt. */
export async function runningContract(tx: Tx, employeeId: string, date: string) {
  return (await sql<{ id: string; contract_no: string; kind: ContractKind; start_date: string; end_date: string | null; base_salary: string; ins_allowance: string; insured: boolean; row_version: number }>`
    SELECT id::text, contract_no, kind, start_date::text, end_date::text, base_salary::text, ins_allowance::text, insured, row_version FROM mod_nhan_su.contracts
     WHERE employee_id = ${employeeId}::bigint AND status = 'running' AND start_date <= ${date}::date
     ORDER BY contracts.start_date DESC, contracts.id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;
}

/** Mọi hợp đồng đã duyệt của nhân viên (tính thời gian làm việc, thời gian đóng BHTN, lương 6 tháng liền kề). */
export async function contractHistory(tx: Tx, employeeId: string) {
  return (await sql<{ start_date: string; end_eff: string | null; kind: ContractKind; base_salary: string; ins_allowance: string; insured: boolean; salary_type: 'gross' | 'net'; ins_salary: string | null }>`
    SELECT start_date::text, COALESCE(ended_on, end_date)::text AS end_eff, kind, base_salary::text, ins_allowance::text, insured, salary_type, ins_salary::text FROM mod_nhan_su.contracts
     WHERE employee_id = ${employeeId}::bigint AND status IN ('running', 'terminated') ORDER BY start_date`.execute(tx)).rows;
}

/** Bảng quyết toán chưa huỷ của hồ sơ. */
export async function termRunOf(tx: Tx, terminationId: string): Promise<{ id: string; status: RunRow['status'] } | null> {
  return (await sql<{ id: string; status: RunRow['status'] }>`
    SELECT id::text, status FROM mod_nhan_su.payroll_runs WHERE termination_id = ${terminationId}::bigint AND status <> 'cancelled'`.execute(tx)).rows[0] ?? null;
}

/** Dòng của nhân viên ở bảng lương tháng (chưa huỷ) của kỳ — lương đến ngày nghỉ. */
export async function salaryLineOf(tx: Tx, employeeId: string, period: string) {
  return (await sql<{ run_id: string; status: string; standard_days: string; gross: string; pit: string; net: string; transfer: string; result: Record<string, unknown> }>`
    SELECT r.id::text AS run_id, r.status, r.standard_days::text, l.gross::text, l.pit::text, l.net::text, l.transfer::text, l.result
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id
     WHERE l.employee_id = ${employeeId}::bigint AND r.period = ${period} AND r.kind = 'salary' AND r.status <> 'cancelled' LIMIT 1`.execute(tx)).rows[0] ?? null;
}
