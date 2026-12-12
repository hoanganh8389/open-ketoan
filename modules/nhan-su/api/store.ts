/**
 * Đọc / ghi CSDL của module nhan-su: bảng mod_nhan_su.employees, dependents, contracts; danh mục chuẩn qua bizcity_read.*.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị — không tự thêm WHERE tenant_id khi đọc). Không chạm bảng Core.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): kho dữ liệu hồ sơ nhân viên, người phụ thuộc, hợp đồng (đóng góp)
// [2026-12-09 10:50 AM khanhtd] PHASE-044 — B2 (S044-4): đoàn viên, cư trú, phụ cấp tính BHXH; đọc / ghi bảng lương payroll_runs, payroll_lines (đóng góp)
import { sql, type ActionContext } from '@bizcity/module-sdk';
import type { ContractKind, ContractStatus, DependentIn, OtherContract, ProbationLevel } from './domain/rules.js';

export type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export type EmployeeRow = {
  id: string; code: string; full_name: string; branch_code: string; hire_date: string; wage_region: number; id_number: string | null;
  personal_tax_code: string | null; social_insurance_no: string | null; bank_account: string | null; bank_name: string | null;
  status: 'probation' | 'official' | 'left'; is_active: boolean; note: string; row_version: number; updated_at: Date;
  union_member: boolean; tax_resident: boolean;
};
const EMP_COLS = sql`id::text, code, full_name, branch_code, hire_date::text, wage_region, id_number, personal_tax_code, social_insurance_no, bank_account,
  bank_name, status, is_active, note, row_version, updated_at, union_member, tax_resident`;

export type ContractRow = {
  id: string; employee_id: string; contract_no: string; kind: ContractKind; probation_level: ProbationLevel | null; start_date: string;
  end_date: string | null; base_salary: string; ins_allowance: string; insured: boolean; status: ContractStatus; note: string; checks: Record<string, unknown>;
  row_version: number; approved_by: string | null; approved_at: Date | null; ended_on: string | null; ended_reason: string | null;
  employee_code: string; employee_name: string; branch_code: string;
};
const CT_COLS = sql`c.id::text, c.employee_id::text, c.contract_no, c.kind, c.probation_level, c.start_date::text, c.end_date::text, c.base_salary::text, c.ins_allowance::text,
  c.insured, c.status, c.note, c.checks, c.row_version, c.approved_by, c.approved_at, c.ended_on::text, c.ended_reason,
  e.code AS employee_code, e.full_name AS employee_name, e.branch_code`;

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** Khuôn hồ sơ trả cho màn. Dữ liệu cá nhân chỉ trả khi người gọi có quyền xem hồ sơ (action đã gác quyền). */
export const toEmployee = (r: EmployeeRow) => ({
  id: r.id, code: r.code, fullName: r.full_name, branchCode: r.branch_code, hireDate: r.hire_date, wageRegion: r.wage_region,
  idNumber: r.id_number, personalTaxCode: r.personal_tax_code, socialInsuranceNo: r.social_insurance_no, bankAccount: r.bank_account,
  bankName: r.bank_name, status: r.status, isActive: r.is_active, note: r.note, version: r.row_version, updatedAt: iso(r.updated_at),
  unionMember: r.union_member, taxResident: r.tax_resident,
});
export const toContract = (r: ContractRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code,
  contractNo: r.contract_no, kind: r.kind, probationLevel: r.probation_level, startDate: r.start_date, endDate: r.end_date,
  baseSalary: Number(r.base_salary), insAllowance: Number(r.ins_allowance), insured: r.insured, status: r.status, note: r.note, checks: r.checks, version: r.row_version,
  approvedBy: r.approved_by, approvedAt: iso(r.approved_at), endedOn: r.ended_on, endedReason: r.ended_reason,
});

export async function branches(tx: Tx): Promise<{ code: string; name: string }[]> {
  return (await sql<{ code: string; name: string }>`
    SELECT code, name FROM bizcity_read.branches WHERE is_active IS DISTINCT FROM false ORDER BY code`.execute(tx)).rows;
}

/** Nhân viên ở Danh mục nhân viên DM04 (chiều employee). Không có → null (không trả mặc định — R-REV-13). */
export async function dm04(tx: Tx, code: string): Promise<{ code: string; name: string; isActive: boolean } | null> {
  const r = (await sql<{ code: string; name: string; is_active: boolean | null }>`
    SELECT code, name, is_active FROM bizcity_read.dimensions WHERE kind = 'employee' AND code = ${code}`.execute(tx)).rows[0];
  return r ? { code: r.code, name: r.name, isActive: r.is_active !== false } : null;
}

export async function listEmployees(tx: Tx, f: { q?: string; branches: readonly string[] | null; active?: boolean }): Promise<EmployeeRow[]> {
  if (f.branches && !f.branches.length) return [];
  const like = f.q ? `%${f.q}%` : null;
  return (await sql<EmployeeRow>`
    SELECT ${EMP_COLS} FROM mod_nhan_su.employees
     WHERE ${f.branches ? sql`branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.active === undefined ? sql`true` : sql`is_active = ${f.active}`}
       AND ${like ? sql`(code ILIKE ${like} OR full_name ILIKE ${like})` : sql`true`}
     ORDER BY code LIMIT 2000`.execute(tx)).rows;
}

export async function getEmployee(tx: Tx, id: string, lock = false): Promise<EmployeeRow | null> {
  return (await sql<EmployeeRow>`SELECT ${EMP_COLS} FROM mod_nhan_su.employees WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function employeeByCode(tx: Tx, code: string): Promise<EmployeeRow | null> {
  return (await sql<EmployeeRow>`SELECT ${EMP_COLS} FROM mod_nhan_su.employees WHERE code = ${code}`.execute(tx)).rows[0] ?? null;
}

/** Hồ sơ khác (không phải `exceptId`) đã dùng số CCCD / MST này. */
export async function sameIdentity(tx: Tx, exceptId: string | null, idNumber: string | null, taxCode: string | null) {
  if (!idNumber && !taxCode) return [];
  return (await sql<{ code: string; full_name: string; id_number: string | null; personal_tax_code: string | null }>`
    SELECT code, full_name, id_number, personal_tax_code FROM mod_nhan_su.employees
     WHERE ${exceptId ? sql`id <> ${exceptId}::bigint` : sql`true`}
       AND ((${idNumber}::text IS NOT NULL AND id_number = ${idNumber}) OR (${taxCode}::text IS NOT NULL AND personal_tax_code = ${taxCode}))`.execute(tx)).rows;
}

export type EmployeeValues = {
  code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number; idNumber: string | null; personalTaxCode: string | null;
  socialInsuranceNo: string | null; bankAccount: string | null; bankName: string | null; status: 'probation' | 'official' | 'left'; note: string;
  unionMember: boolean; taxResident: boolean;
};

export async function insertEmployee(tx: Tx, tenantId: string, v: EmployeeValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.employees (tenant_id, code, full_name, branch_code, hire_date, wage_region, id_number, personal_tax_code,
      social_insurance_no, bank_account, bank_name, status, note, union_member, tax_resident, created_by, updated_by)
    VALUES (${tenantId}, ${v.code}, ${v.fullName}, ${v.branchCode}, ${v.hireDate}::date, ${v.wageRegion}, ${v.idNumber}, ${v.personalTaxCode},
      ${v.socialInsuranceNo}, ${v.bankAccount}, ${v.bankName}, ${v.status}, ${v.note}, ${v.unionMember}, ${v.taxResident}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Sửa hồ sơ (mã không đổi). Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function updateEmployee(tx: Tx, id: string, version: number, v: EmployeeValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.employees SET full_name = ${v.fullName}, branch_code = ${v.branchCode}, hire_date = ${v.hireDate}::date,
      wage_region = ${v.wageRegion}, id_number = ${v.idNumber}, personal_tax_code = ${v.personalTaxCode}, social_insurance_no = ${v.socialInsuranceNo},
      bank_account = ${v.bankAccount}, bank_name = ${v.bankName}, status = ${v.status}, note = ${v.note},
      union_member = ${v.unionMember}, tax_resident = ${v.taxResident},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function setActive(tx: Tx, id: string, version: number, active: boolean, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.employees SET is_active = ${active}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function dependentsOf(tx: Tx, employeeId: string) {
  return (await sql<{ full_name: string; relation: string; id_number: string | null; tax_code: string | null; from_month: string; to_month: string | null }>`
    SELECT full_name, relation, id_number, tax_code, from_month, to_month FROM mod_nhan_su.dependents
     WHERE employee_id = ${employeeId}::bigint ORDER BY from_month, id`.execute(tx)).rows
    .map((d) => ({ fullName: d.full_name, relation: d.relation, idNumber: d.id_number, taxCode: d.tax_code, fromMonth: d.from_month, toMonth: d.to_month }));
}

/** Lưu người phụ thuộc theo bộ: thay cả danh sách của hồ sơ (người phụ thuộc không có chứng từ trỏ tới). */
export async function replaceDependents(tx: Tx, tenantId: string, employeeId: string, list: DependentIn[], actor: string): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.dependents WHERE employee_id = ${employeeId}::bigint`.execute(tx);
  for (const d of list) {
    await sql`
      INSERT INTO mod_nhan_su.dependents (tenant_id, employee_id, full_name, relation, id_number, tax_code, from_month, to_month, created_by)
      VALUES (${tenantId}, ${employeeId}::bigint, ${d.fullName.trim()}, ${d.relation.trim()}, ${d.idNumber?.trim() || null}, ${d.taxCode?.trim() || null},
        ${d.fromMonth}, ${d.toMonth || null}, ${actor})`.execute(tx);
  }
}

/** Người phụ thuộc của nhân viên KHÁC có cùng MST (để cảnh báo trùng giảm trừ). */
export async function dependentTaxClash(tx: Tx, exceptEmployeeId: string | null, taxCodes: string[]) {
  if (!taxCodes.length) return [];
  return (await sql<{ tax_code: string; from_month: string; to_month: string | null; employee_code: string }>`
    SELECT d.tax_code, d.from_month, d.to_month, e.code AS employee_code FROM mod_nhan_su.dependents d JOIN mod_nhan_su.employees e ON e.id = d.employee_id
     WHERE d.tax_code = ANY(${taxCodes}) AND ${exceptEmployeeId ? sql`d.employee_id <> ${exceptEmployeeId}::bigint` : sql`true`}`.execute(tx)).rows;
}

export async function listContracts(tx: Tx, f: { employeeId?: string; status?: ContractStatus; branches: readonly string[] | null; q?: string }): Promise<ContractRow[]> {
  if (f.branches && !f.branches.length) return [];
  const like = f.q ? `%${f.q}%` : null;
  return (await sql<ContractRow>`
    SELECT ${CT_COLS} FROM mod_nhan_su.contracts c JOIN mod_nhan_su.employees e ON e.id = c.employee_id
     WHERE ${f.employeeId ? sql`c.employee_id = ${f.employeeId}::bigint` : sql`true`}
       AND ${f.status ? sql`c.status = ${f.status}` : sql`true`}
       AND ${f.branches ? sql`e.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${like ? sql`(c.contract_no ILIKE ${like} OR e.code ILIKE ${like} OR e.full_name ILIKE ${like})` : sql`true`}
     ORDER BY c.start_date DESC, c.id DESC LIMIT 2000`.execute(tx)).rows;
}

export async function getContract(tx: Tx, id: string, lock = false): Promise<ContractRow | null> {
  return (await sql<ContractRow>`
    SELECT ${CT_COLS} FROM mod_nhan_su.contracts c JOIN mod_nhan_su.employees e ON e.id = c.employee_id
     WHERE c.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF c` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function contractNoTaken(tx: Tx, contractNo: string, exceptId: string | null): Promise<boolean> {
  return (await sql<{ n: number }>`
    SELECT 1 AS n FROM mod_nhan_su.contracts WHERE contract_no = ${contractNo} AND ${exceptId ? sql`id <> ${exceptId}::bigint` : sql`true`}`.execute(tx)).rows.length > 0;
}

/** Hợp đồng khác của nhân viên (trừ `exceptId`) — kiểm chồng thời gian, đếm hợp đồng xác định thời hạn. */
export async function otherContracts(tx: Tx, employeeId: string, exceptId: string | null): Promise<OtherContract[]> {
  return (await sql<{ id: string; contract_no: string; kind: ContractKind; status: ContractStatus; start_date: string; end_date: string | null; ended_on: string | null }>`
    SELECT id::text, contract_no, kind, status, start_date::text, end_date::text, ended_on::text FROM mod_nhan_su.contracts
     WHERE employee_id = ${employeeId}::bigint AND ${exceptId ? sql`id <> ${exceptId}::bigint` : sql`true`}`.execute(tx)).rows
    .map((r) => ({ id: r.id, contractNo: r.contract_no, kind: r.kind, status: r.status, startDate: r.start_date, endDate: r.ended_on ?? r.end_date }));
}

export type ContractValues = {
  employeeId: string; contractNo: string; kind: ContractKind; probationLevel: ProbationLevel | null; startDate: string; endDate: string | null;
  baseSalary: number; insAllowance: number; insured: boolean; note: string; checks: Record<string, unknown>;
};

export async function insertContract(tx: Tx, tenantId: string, v: ContractValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.contracts (tenant_id, employee_id, contract_no, kind, probation_level, start_date, end_date, base_salary, ins_allowance, insured,
      note, checks, created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.contractNo}, ${v.kind}, ${v.probationLevel}, ${v.startDate}::date, ${v.endDate}::date, ${v.baseSalary},
      ${v.insAllowance}, ${v.insured}, ${v.note}, ${JSON.stringify(v.checks)}::jsonb, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function updateContract(tx: Tx, id: string, version: number, v: ContractValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.contracts SET contract_no = ${v.contractNo}, kind = ${v.kind}, probation_level = ${v.probationLevel}, start_date = ${v.startDate}::date,
      end_date = ${v.endDate}::date, base_salary = ${v.baseSalary}, ins_allowance = ${v.insAllowance}, insured = ${v.insured}, note = ${v.note}, checks = ${JSON.stringify(v.checks)}::jsonb,
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function setContractStatus(tx: Tx, id: string, version: number, s: {
  status: ContractStatus; checks?: Record<string, unknown>; approvedBy?: string; endedOn?: string | null; endedReason?: string | null;
}, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.contracts SET status = ${s.status},
      checks = ${s.checks ? sql`${JSON.stringify(s.checks)}::jsonb` : sql`checks`},
      approved_by = ${s.approvedBy ? sql`${s.approvedBy}` : sql`approved_by`}, approved_at = ${s.approvedBy ? sql`now()` : sql`approved_at`},
      ended_on = ${s.endedOn ? sql`${s.endedOn}::date` : sql`ended_on`}, ended_reason = ${s.endedReason ? sql`${s.endedReason}` : sql`ended_reason`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

// ── Bảng lương (B2) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RunRow = {
  id: string; period: string; branch_code: string; standard_days: string; policy: Record<string, unknown>; params: Record<string, unknown>;
  totals: Record<string, unknown>; status: 'draft' | 'cancelled'; note: string; row_version: number; cancelled_reason: string | null;
  created_by: string; created_at: Date; updated_at: Date;
};
const RUN_COLS = sql`id::text, period, branch_code, standard_days::text, policy, params, totals, status, note, row_version, cancelled_reason,
  created_by, created_at, updated_at`;

export const toRun = (r: RunRow) => ({
  id: r.id, period: r.period, branchCode: r.branch_code, standardDays: Number(r.standard_days), policy: r.policy, params: r.params, totals: r.totals,
  status: r.status, note: r.note, version: r.row_version, cancelledReason: r.cancelled_reason, createdBy: r.created_by,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

export async function listRuns(tx: Tx, f: { period?: string; branches: readonly string[] | null; status?: 'draft' | 'cancelled' }): Promise<RunRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<RunRow>`
    SELECT ${RUN_COLS} FROM mod_nhan_su.payroll_runs
     WHERE ${f.branches ? sql`branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.period ? sql`period = ${f.period}` : sql`true`}
       AND ${f.status ? sql`status = ${f.status}` : sql`true`}
     ORDER BY period DESC, branch_code, id DESC LIMIT 500`.execute(tx)).rows;
}

export async function getRun(tx: Tx, id: string, lock = false): Promise<RunRow | null> {
  return (await sql<RunRow>`SELECT ${RUN_COLS} FROM mod_nhan_su.payroll_runs WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Bảng lương chưa huỷ của kỳ × chi nhánh (mỗi cặp chỉ một). */
export async function openRun(tx: Tx, period: string, branchCode: string): Promise<{ id: string } | null> {
  return (await sql<{ id: string }>`
    SELECT id::text FROM mod_nhan_su.payroll_runs WHERE period = ${period} AND branch_code = ${branchCode} AND status <> 'cancelled'`.execute(tx)).rows[0] ?? null;
}

/**
 * Nhân viên vào bảng lương của chi nhánh trong kỳ: hồ sơ đang dùng, có hợp đồng đang hiệu lực / đã chấm dứt giao với kỳ.
 * Nhiều hợp đồng trong kỳ (thử việc → chính thức) thì lấy hợp đồng bắt đầu muộn nhất — chia theo ngày là việc của B6 khi có công theo ngày.
 */
export async function payrollStaff(tx: Tx, branchCode: string, from: string, to: string) {
  return (await sql<{
    employee_id: string; code: string; full_name: string; wage_region: number; union_member: boolean; tax_resident: boolean;
    contract_id: string; contract_no: string; base_salary: string; ins_allowance: string; insured: boolean;
  }>`
    SELECT * FROM (
    SELECT DISTINCT ON (e.id) e.id::text AS employee_id, e.code, e.full_name, e.wage_region, e.union_member, e.tax_resident,
           c.id::text AS contract_id, c.contract_no, c.base_salary::text, c.ins_allowance::text, c.insured
      FROM mod_nhan_su.employees e JOIN mod_nhan_su.contracts c ON c.employee_id = e.id
     WHERE e.branch_code = ${branchCode} AND e.is_active
       AND c.status IN ('running', 'terminated')
       AND c.start_date <= ${to}::date AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= ${from}::date
     ORDER BY e.id, c.start_date DESC, c.id DESC) staff
     ORDER BY code`.execute(tx)).rows; // cùng thứ tự với runLines (mã nhân viên): lỗi `lines[k]` trỏ đúng dòng trên màn
}

/** Số người phụ thuộc còn hiệu lực trong kỳ YYYY-MM của từng nhân viên. */
export async function dependentCounts(tx: Tx, employeeIds: string[], period: string): Promise<Map<string, number>> {
  if (!employeeIds.length) return new Map();
  const rows = (await sql<{ employee_id: string; n: number }>`
    SELECT employee_id::text, count(*)::int AS n FROM mod_nhan_su.dependents
     WHERE employee_id = ANY(${employeeIds}::bigint[]) AND from_month <= ${period} AND COALESCE(to_month, '9999-12') >= ${period}
     GROUP BY employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, r.n]));
}

export type RunValues = { period: string; branchCode: string; standardDays: number; policy: unknown; params: unknown; totals: unknown; note: string };

export async function insertRun(tx: Tx, tenantId: string, v: RunValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_runs (tenant_id, period, branch_code, standard_days, policy, params, totals, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.period}, ${v.branchCode}, ${v.standardDays}, ${JSON.stringify(v.policy)}::jsonb, ${JSON.stringify(v.params)}::jsonb,
      ${JSON.stringify(v.totals)}::jsonb, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Ghi lại kết quả tính (chỉ bảng nháp). Trả số dòng đổi — 0 khi phiên bản lệch / không còn nháp. */
export async function updateRun(tx: Tx, id: string, version: number, v: { standardDays: number; policy: unknown; params: unknown; totals: unknown; note: string }, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.payroll_runs SET standard_days = ${v.standardDays}, policy = ${JSON.stringify(v.policy)}::jsonb, params = ${JSON.stringify(v.params)}::jsonb,
      totals = ${JSON.stringify(v.totals)}::jsonb, note = ${v.note}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function cancelRun(tx: Tx, id: string, version: number, reason: string, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.payroll_runs SET status = 'cancelled', cancelled_reason = ${reason}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export type LineRow = {
  id: string; employee_id: string; contract_id: string; inputs: Record<string, unknown>; result: Record<string, unknown>; warnings: unknown[];
  employee_code: string; employee_name: string; contract_no: string;
};

export async function runLines(tx: Tx, runId: string): Promise<LineRow[]> {
  return (await sql<LineRow>`
    SELECT l.id::text, l.employee_id::text, l.contract_id::text, l.inputs, l.result, l.warnings,
           e.code AS employee_code, e.full_name AS employee_name, c.contract_no
      FROM mod_nhan_su.payroll_lines l
      JOIN mod_nhan_su.employees e ON e.id = l.employee_id
      JOIN mod_nhan_su.contracts c ON c.id = l.contract_id
     WHERE l.run_id = ${runId}::bigint ORDER BY e.code`.execute(tx)).rows;
}

export type LineValues = {
  employeeId: string; contractId: string; inputs: unknown; result: unknown; warnings: unknown;
  gross: number; employeeIns: number; employerIns: number; unionFee: number; pit: number; net: number; transfer: number;
};

/** Ghi dòng bảng lương: thêm mới hoặc thay đầu vào + kết quả của nhân viên đã có trong bảng. */
export async function upsertLine(tx: Tx, tenantId: string, runId: string, v: LineValues): Promise<void> {
  await sql`
    INSERT INTO mod_nhan_su.payroll_lines (tenant_id, run_id, employee_id, contract_id, inputs, result, warnings, gross, employee_ins, employer_ins, union_fee,
      pit, net, transfer)
    VALUES (${tenantId}, ${runId}::bigint, ${v.employeeId}::bigint, ${v.contractId}::bigint, ${JSON.stringify(v.inputs)}::jsonb, ${JSON.stringify(v.result)}::jsonb,
      ${JSON.stringify(v.warnings)}::jsonb, ${v.gross}, ${v.employeeIns}, ${v.employerIns}, ${v.unionFee}, ${v.pit}, ${v.net}, ${v.transfer})
    ON CONFLICT (run_id, employee_id) DO UPDATE SET contract_id = EXCLUDED.contract_id, inputs = EXCLUDED.inputs, result = EXCLUDED.result,
      warnings = EXCLUDED.warnings, gross = EXCLUDED.gross, employee_ins = EXCLUDED.employee_ins, employer_ins = EXCLUDED.employer_ins,
      union_fee = EXCLUDED.union_fee, pit = EXCLUDED.pit, net = EXCLUDED.net, transfer = EXCLUDED.transfer`.execute(tx);
}

/** Bỏ dòng của nhân viên không còn thuộc bảng lương nháp (hồ sơ ngừng dùng / hết hợp đồng trong kỳ). Chỉ gọi cho bảng nháp, chưa ghi sổ. */
export async function deleteLinesExcept(tx: Tx, runId: string, keepEmployeeIds: string[]): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.payroll_lines WHERE run_id = ${runId}::bigint AND NOT (employee_id = ANY(${keepEmployeeIds}::bigint[]))`.execute(tx);
}
