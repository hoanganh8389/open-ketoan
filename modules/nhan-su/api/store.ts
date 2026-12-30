/**
 * Đọc / ghi CSDL của module nhan-su: bảng mod_nhan_su.employees, dependents, contracts; danh mục chuẩn qua bizcity_read.*.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị — không tự thêm WHERE tenant_id khi đọc). Không chạm bảng Core.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): kho dữ liệu hồ sơ nhân viên, người phụ thuộc, hợp đồng (đóng góp)
// [2026-12-09 10:50 AM khanhtd] PHASE-044 — B2 (S044-4): đoàn viên, cư trú, phụ cấp tính BHXH; đọc / ghi bảng lương payroll_runs, payroll_lines (đóng góp)
import { sql, type ActionContext } from '@bizcity/module-sdk';
import type { CostGroup } from './domain/so-sach.js';
import type { BonusKind, ExemptCategory, PriorTax } from './domain/thuong.js';
import type { ContractKind, ContractStatus, DependentIn, DependentRegStatus, OtherContract, ProbationLevel } from './domain/rules.js';

export type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export type EmployeeRow = {
  id: string; code: string; full_name: string; branch_code: string; hire_date: string; wage_region: number; id_number: string | null;
  personal_tax_code: string | null; social_insurance_no: string | null; bank_account: string | null; bank_name: string | null;
  status: 'probation' | 'official' | 'left'; is_active: boolean; note: string; row_version: number; updated_at: Date;
  union_member: boolean; tax_resident: boolean; kind: EmployeeKind; cost_group: CostGroup; org_unit_code: string | null; confidential: boolean; partner_code: string | null;
  annual_leave_base: number; bank_changed_on: string | null; wage_zone_id: string | null; wage_zone_code: string | null;
  birth_date: string | null; job_title: string | null; // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: ngày sinh, chức danh cho D02-LT (đóng góp)
  // [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, tài khoản đăng nhập của hồ sơ (đóng góp)
  position_id: string | null; position_name: string | null; position_role: string | null; scope_codes: string[]; login_email: string | null; user_id: string | null;
  account_state: AccountState; account_role: string | null; account_scope: string[]; assignment_ids: string[];
  wp_sub: string | null; // [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: danh tính WordPress đã ghép (đóng góp)
  wp_account_state: WpAccountState; wp_account_error: string | null; // [2026-12-24 01:25 PM khanhtd] PHASE-044 — B12: tài khoản POS (WordPress) của hồ sơ (đóng góp)
  account_revoke_from: string | null; account_locked_at: Date | null; // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: ngày phải khoá, lúc đã khoá tài khoản (đóng góp)
};
export type AccountState = 'none' | 'pending' | 'active' | 'revoke' | 'locked';
export type WpAccountState = 'none' | 'queued' | 'ready' | 'failed' | 'locked';
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: ngày áp số tài khoản mới (đóng góp)
const EMP_COLS = sql`id::text, code, full_name, branch_code, hire_date::text, wage_region, id_number, personal_tax_code, social_insurance_no, bank_account,
  bank_name, status, is_active, note, row_version, updated_at, union_member, tax_resident, kind, cost_group, org_unit_code, confidential, partner_code,
  annual_leave_base, bank_changed_on::text, wage_zone_id::text, birth_date::text, job_title,
  (SELECT z.code FROM mod_nhan_su.wage_zones z WHERE z.id = wage_zone_id) AS wage_zone_code,
  position_id::text, (SELECT p.name FROM mod_nhan_su.positions p WHERE p.id = position_id) AS position_name,
  (SELECT p.role_key FROM mod_nhan_su.positions p WHERE p.id = position_id) AS position_role,
  scope_codes, login_email, user_id, account_state, account_role, account_scope, assignment_ids, account_revoke_from::text, account_locked_at, wp_sub, wp_account_state, wp_account_error`; // [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, tài khoản đăng nhập của hồ sơ (đóng góp) // [2026-12-17 11:50 AM khanhtd] PHASE-044 — G14 / NT-NS-002: mục vùng lương của hồ sơ (đóng góp)

export type ContractRow = {
  id: string; employee_id: string; contract_no: string; kind: ContractKind; probation_level: ProbationLevel | null; start_date: string;
  end_date: string | null; base_salary: string; ins_allowance: string; insured: boolean; salary_type: 'gross' | 'net'; ins_salary: string | null; status: ContractStatus; note: string; checks: Record<string, unknown>;
  row_version: number; approved_by: string | null; approved_at: Date | null; ended_on: string | null; ended_reason: string | null;
  employee_code: string; employee_name: string; branch_code: string;
};
const CT_COLS = sql`c.id::text, c.employee_id::text, c.contract_no, c.kind, c.probation_level, c.start_date::text, c.end_date::text, c.base_salary::text, c.ins_allowance::text,
  c.insured, c.salary_type, c.ins_salary::text, c.status, c.note, c.checks, c.row_version, c.approved_by, c.approved_at, c.ended_on::text, c.ended_reason,
  e.code AS employee_code, e.full_name AS employee_name, e.branch_code`;

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** Khuôn hồ sơ trả cho màn. Dữ liệu cá nhân chỉ trả khi người gọi có quyền xem hồ sơ (action đã gác quyền). */
export const toEmployee = (r: EmployeeRow) => ({
  id: r.id, code: r.code, fullName: r.full_name, branchCode: r.branch_code, hireDate: r.hire_date, wageRegion: r.wage_region,
  idNumber: r.id_number, personalTaxCode: r.personal_tax_code, socialInsuranceNo: r.social_insurance_no, bankAccount: r.bank_account,
  bankName: r.bank_name, status: r.status, isActive: r.is_active, note: r.note, version: r.row_version, updatedAt: iso(r.updated_at),
  unionMember: r.union_member, taxResident: r.tax_resident, kind: r.kind, costGroup: r.cost_group, orgUnitCode: r.org_unit_code, confidential: r.confidential, partnerCode: r.partner_code,
  annualLeaveBase: r.annual_leave_base, bankChangedOn: r.bank_changed_on, wageZoneCode: r.wage_zone_code,
  birthDate: r.birth_date, jobTitle: r.job_title,
  positionId: r.position_id, positionName: r.position_name, positionRole: r.position_role, scopeCodes: r.scope_codes ?? [], loginEmail: r.login_email, userId: r.user_id, wpSub: r.wp_sub, wpAccountState: r.wp_account_state, wpAccountError: r.wp_account_error,
  accountState: r.account_state, accountRole: r.account_role, accountScope: r.account_scope ?? [], assignmentIds: r.assignment_ids ?? [],
  accountRevokeFrom: r.account_revoke_from, accountLockedAt: iso(r.account_locked_at),
});
export const toContract = (r: ContractRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code,
  contractNo: r.contract_no, kind: r.kind, probationLevel: r.probation_level, startDate: r.start_date, endDate: r.end_date,
  baseSalary: Number(r.base_salary), insAllowance: Number(r.ins_allowance), insured: r.insured, status: r.status, note: r.note, checks: r.checks, version: r.row_version,
  salaryType: r.salary_type, insSalary: r.ins_salary === null ? null : Number(r.ins_salary), // [2026-12-18 03:20 PM khanhtd] PHASE-044 — G20: kiểu lương gross / net, lương đóng BH của HĐ net (NT-NS-014) (đóng góp)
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
  unionMember: boolean; taxResident: boolean; kind: EmployeeKind; costGroup: CostGroup; orgUnitCode: string | null; confidential: boolean; partnerCode: string | null;
  annualLeaveBase: number; birthDate: string | null; jobTitle: string | null;
};

export async function insertEmployee(tx: Tx, tenantId: string, v: EmployeeValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.employees (tenant_id, code, full_name, branch_code, hire_date, wage_region, id_number, personal_tax_code,
      social_insurance_no, bank_account, bank_name, status, note, union_member, tax_resident, kind, cost_group, org_unit_code, confidential, partner_code, annual_leave_base, birth_date, job_title, created_by, updated_by)
    VALUES (${tenantId}, ${v.code}, ${v.fullName}, ${v.branchCode}, ${v.hireDate}::date, ${v.wageRegion}, ${v.idNumber}, ${v.personalTaxCode},
      ${v.socialInsuranceNo}, ${v.bankAccount}, ${v.bankName}, ${v.status}, ${v.note}, ${v.unionMember}, ${v.taxResident}, ${v.kind}, ${v.costGroup}, ${v.orgUnitCode}, ${v.confidential}, ${v.partnerCode}, ${v.annualLeaveBase}, ${v.birthDate}::date, ${v.jobTitle}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Sửa hồ sơ (mã không đổi). Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function updateEmployee(tx: Tx, id: string, version: number, v: EmployeeValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.employees SET full_name = ${v.fullName}, branch_code = ${v.branchCode}, hire_date = ${v.hireDate}::date,
      wage_region = ${v.wageRegion}, id_number = ${v.idNumber}, personal_tax_code = ${v.personalTaxCode}, social_insurance_no = ${v.socialInsuranceNo},
      bank_account = ${v.bankAccount}, bank_name = ${v.bankName}, status = ${v.status}, note = ${v.note},
      union_member = ${v.unionMember}, tax_resident = ${v.taxResident}, kind = ${v.kind}, cost_group = ${v.costGroup}, org_unit_code = ${v.orgUnitCode},
      confidential = ${v.confidential}, partner_code = ${v.partnerCode}, annual_leave_base = ${v.annualLeaveBase},
      birth_date = ${v.birthDate}::date, job_title = ${v.jobTitle},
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
  return (await sql<{ full_name: string; relation: string; id_number: string | null; tax_code: string | null; from_month: string; to_month: string | null; reg_status: DependentRegStatus; reg_submitted_on: string | null; birth_date: string | null }>`
    SELECT full_name, relation, id_number, tax_code, from_month, to_month, reg_status, reg_submitted_on::text, birth_date::text FROM mod_nhan_su.dependents
     WHERE employee_id = ${employeeId}::bigint ORDER BY from_month, id`.execute(tx)).rows
    .map((d) => ({ fullName: d.full_name, relation: d.relation, idNumber: d.id_number, taxCode: d.tax_code, fromMonth: d.from_month, toMonth: d.to_month,
      regStatus: d.reg_status, regSubmittedOn: d.reg_submitted_on, birthDate: d.birth_date }));
}

/** Lưu người phụ thuộc theo bộ: thay cả danh sách của hồ sơ (người phụ thuộc không có chứng từ trỏ tới). */
export async function replaceDependents(tx: Tx, tenantId: string, employeeId: string, list: DependentIn[], actor: string): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.dependents WHERE employee_id = ${employeeId}::bigint`.execute(tx);
  for (const d of list) {
    await sql`
      INSERT INTO mod_nhan_su.dependents (tenant_id, employee_id, full_name, relation, id_number, tax_code, from_month, to_month, reg_status, reg_submitted_on, birth_date, created_by)
      VALUES (${tenantId}, ${employeeId}::bigint, ${d.fullName.trim()}, ${d.relation.trim()}, ${d.idNumber?.trim() || null}, ${d.taxCode?.trim() || null},
        ${d.fromMonth}, ${d.toMonth || null}, ${d.regStatus ?? 'none'}, ${d.regSubmittedOn?.trim() || null}::date, ${d.birthDate?.trim() || null}::date, ${actor})`.execute(tx);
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
  salaryType: 'gross' | 'net'; insSalary: number | null; // G20
};

export async function insertContract(tx: Tx, tenantId: string, v: ContractValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.contracts (tenant_id, employee_id, contract_no, kind, probation_level, start_date, end_date, base_salary, ins_allowance, insured,
      salary_type, ins_salary, note, checks, created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.contractNo}, ${v.kind}, ${v.probationLevel}, ${v.startDate}::date, ${v.endDate}::date, ${v.baseSalary},
      ${v.insAllowance}, ${v.insured}, ${v.salaryType}, ${v.insSalary}, ${v.note}, ${JSON.stringify(v.checks)}::jsonb, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function updateContract(tx: Tx, id: string, version: number, v: ContractValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.contracts SET contract_no = ${v.contractNo}, kind = ${v.kind}, probation_level = ${v.probationLevel}, start_date = ${v.startDate}::date,
      end_date = ${v.endDate}::date, base_salary = ${v.baseSalary}, ins_allowance = ${v.insAllowance}, insured = ${v.insured}, salary_type = ${v.salaryType}, ins_salary = ${v.insSalary}, note = ${v.note}, checks = ${JSON.stringify(v.checks)}::jsonb,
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
  totals: Record<string, unknown>; status: RunStatus; note: string; row_version: number; cancelled_reason: string | null;
  created_by: string; created_at: Date; updated_at: Date;
  computed_by: string | null; submitted_by: string | null; submitted_at: Date | null; approval_levels: number; approved1_by: string | null;
  approved1_at: Date | null; approved_by: string | null; approved_at: Date | null; returned_reason: string | null; doc_key: string | null; doc_no: string | null;
  ledger_version: number; ledger_status: string | null; posted_by: string | null; posted_at: Date | null;
  timesheet_id: string | null; timesheet_closed_at: Date | null;
  kind: RunKind; bonus_kind: BonusKind | null; title: string | null; basis: string | null; exempt_category: ExemptCategory | null; accrual_year: number | null;
  release_amount: string; release_doc_key: string | null; release_version: number;
  termination_id: string | null; reason_code: string | null;
};
// [2026-12-11 01:30 PM khanhtd] PHASE-044 — B8 (S044-10): đợt thưởng chung bảng payroll_runs (kind = bonus) (đóng góp)
// [2026-12-14 10:20 AM khanhtd] PHASE-044 — B10 (S044-12): bảng quyết toán nghỉ việc chung bảng payroll_runs (kind = termination) (đóng góp)
// [2026-12-18 12:04 PM khanhtd] PHASE-044 — G21 / NT-NS-011: loại hồ sơ, loại bảng chi cộng tác viên (đóng góp)
export type EmployeeKind = 'staff' | 'contractor';
export type RunKind = 'salary' | 'bonus' | 'termination' | 'contractor';
// [2026-12-11 09:25 AM khanhtd] PHASE-044 — B4 (S044-6): trạng thái duyệt / ghi sổ của bảng lương (đóng góp)
export type RunStatus = 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'cancelled';
const RUN_COLS = sql`id::text, period, branch_code, standard_days::text, policy, params, totals, status, note, row_version, cancelled_reason,
  created_by, created_at, updated_at, computed_by, submitted_by, submitted_at, approval_levels, approved1_by, approved1_at, approved_by, approved_at,
  returned_reason, doc_key, doc_no, ledger_version, ledger_status, posted_by, posted_at, timesheet_id::text, timesheet_closed_at,
  kind, bonus_kind, title, basis, exempt_category, accrual_year, release_amount::text, release_doc_key, release_version, termination_id::text, reason_code`;

export const toRun = (r: RunRow) => ({
  id: r.id, period: r.period, branchCode: r.branch_code, standardDays: Number(r.standard_days), policy: r.policy, params: r.params, totals: r.totals,
  status: r.status, note: r.note, version: r.row_version, cancelledReason: r.cancelled_reason, createdBy: r.created_by,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  computedBy: r.computed_by, submittedBy: r.submitted_by, submittedAt: iso(r.submitted_at), approvalLevels: r.approval_levels,
  approved1By: r.approved1_by, approved1At: iso(r.approved1_at), approvedBy: r.approved_by, approvedAt: iso(r.approved_at), returnedReason: r.returned_reason,
  docKey: r.doc_key, docNo: r.doc_no, ledgerVersion: r.ledger_version, ledgerStatus: r.ledger_status, postedBy: r.posted_by, postedAt: iso(r.posted_at),
  timesheetId: r.timesheet_id, timesheetClosedAt: iso(r.timesheet_closed_at),
  kind: r.kind, bonusKind: r.bonus_kind, title: r.title, basis: r.basis, exemptCategory: r.exempt_category, accrualYear: r.accrual_year,
  releaseAmount: Number(r.release_amount), releaseDocKey: r.release_doc_key, terminationId: r.termination_id, reasonCode: r.reason_code,
});

/** Danh sách bảng; `kind` trống = bảng lương tháng, 'all' = cả lương và thưởng (màn chi lương). */
export async function listRuns(tx: Tx, f: { period?: string; branches: readonly string[] | null; status?: RunStatus; kind?: RunKind | 'all' }): Promise<RunRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<RunRow>`
    SELECT ${RUN_COLS} FROM mod_nhan_su.payroll_runs
     WHERE ${f.branches ? sql`branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.period ? sql`period = ${f.period}` : sql`true`}
       AND ${f.status ? sql`status = ${f.status}` : sql`true`}
       AND ${f.kind === 'all' ? sql`true` : sql`kind = ${f.kind ?? 'salary'}`}
     ORDER BY period DESC, branch_code, payroll_runs.id DESC LIMIT 500`.execute(tx)).rows;
}

export async function getRun(tx: Tx, id: string, lock = false): Promise<RunRow | null> {
  return (await sql<RunRow>`SELECT ${RUN_COLS} FROM mod_nhan_su.payroll_runs WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Bảng lương chưa huỷ của kỳ × chi nhánh (mỗi cặp chỉ một). */
export async function openRun(tx: Tx, period: string, branchCode: string): Promise<{ id: string } | null> {
  return (await sql<{ id: string }>`
    SELECT id::text FROM mod_nhan_su.payroll_runs WHERE period = ${period} AND branch_code = ${branchCode} AND status <> 'cancelled' AND kind = 'salary'`.execute(tx)).rows[0] ?? null;
}

/**
 * Nhân viên vào bảng lương của chi nhánh trong kỳ: hồ sơ đang dùng, có hợp đồng đang hiệu lực / đã chấm dứt giao với kỳ.
 * Nhiều hợp đồng trong kỳ (thử việc → chính thức) thì lấy hợp đồng bắt đầu muộn nhất — chia theo ngày là việc của B6 khi có công theo ngày.
 */
export async function payrollStaff(tx: Tx, branchCode: string, from: string, to: string) {
  return (await sql<{
    employee_id: string; code: string; full_name: string; wage_region: number; union_member: boolean; tax_resident: boolean;
    contract_id: string; contract_no: string; base_salary: string; ins_allowance: string; insured: boolean; cover_from: string; cover_to: string;
    salary_type: 'gross' | 'net'; ins_salary: string | null; // G20
    contract_start: string; contract_end: string | null; contract_kind: ContractKind;
  }>`
    SELECT * FROM (
    SELECT DISTINCT ON (e.id) e.id::text AS employee_id, e.code, e.full_name, e.wage_region, e.union_member, e.tax_resident,
           c.id::text AS contract_id, c.contract_no, c.base_salary::text, c.ins_allowance::text, c.insured, c.salary_type, c.ins_salary::text,
           c.start_date::text AS contract_start, c.end_date::text AS contract_end, -- B9: hợp đồng dưới 3 tháng → khấu trừ vãng lai
           c.kind AS contract_kind, -- F1 (R35): hợp đồng thử việc riêng → không BH, khấu trừ 10%
           -- B: khoảng hợp đồng phủ trong kỳ (vào / nghỉ giữa tháng → quy tắc đóng BH theo công hưởng lương)
           (SELECT greatest(e.hire_date, min(x.start_date))::text FROM mod_nhan_su.contracts x WHERE x.employee_id = e.id AND x.status IN ('running', 'terminated')
               AND x.start_date <= ${to}::date AND COALESCE(x.ended_on, x.end_date, '9999-12-31'::date) >= ${from}::date) AS cover_from,
           (SELECT max(COALESCE(x.ended_on, x.end_date, '9999-12-31'::date))::text FROM mod_nhan_su.contracts x WHERE x.employee_id = e.id AND x.status IN ('running', 'terminated')
               AND x.start_date <= ${to}::date AND COALESCE(x.ended_on, x.end_date, '9999-12-31'::date) >= ${from}::date) AS cover_to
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

export type BonusValues = { bonusKind: BonusKind; title: string; basis: string; exemptCategory: ExemptCategory | null; accrualYear: number | null };
/** Bảng quyết toán nghỉ việc (B10): hồ sơ nghỉ việc, tên bảng, căn cứ. */
export type TermValues = { terminationId: string; title: string; basis: string };
/** Bảng chi cộng tác viên (G21): tên bảng, căn cứ, lý do chi phí người lập chọn (trống = theo cài đặt). */
export type CtvValues = { title: string; basis: string; reasonCode: string | null };
export type RunValues = { period: string; branchCode: string; standardDays: number; policy: unknown; params: unknown; totals: unknown; note: string; bonus?: BonusValues; termination?: TermValues; contractor?: CtvValues };

export async function insertRun(tx: Tx, tenantId: string, v: RunValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_runs (tenant_id, period, branch_code, standard_days, policy, params, totals, note, created_by, updated_by, computed_by,
      kind, bonus_kind, title, basis, exempt_category, accrual_year, termination_id, reason_code)
    VALUES (${tenantId}, ${v.period}, ${v.branchCode}, ${v.standardDays}, ${JSON.stringify(v.policy)}::jsonb, ${JSON.stringify(v.params)}::jsonb,
      ${JSON.stringify(v.totals)}::jsonb, ${v.note}, ${actor}, ${actor}, ${actor}, ${v.bonus ? 'bonus' : v.termination ? 'termination' : v.contractor ? 'contractor' : 'salary'}, ${v.bonus?.bonusKind ?? null},
      ${v.bonus?.title ?? v.termination?.title ?? v.contractor?.title ?? null}, ${v.bonus?.basis ?? v.termination?.basis ?? v.contractor?.basis ?? null}, ${v.bonus?.exemptCategory ?? null}, ${v.bonus?.accrualYear ?? null},
      ${v.termination ? sql`${v.termination.terminationId}::bigint` : null}, ${v.contractor?.reasonCode ?? null})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Ghi lại kết quả tính (chỉ bảng nháp). Trả số dòng đổi — 0 khi phiên bản lệch / không còn nháp. */
export async function updateRun(tx: Tx, id: string, version: number, v: { standardDays: number; policy: unknown; params: unknown; totals: unknown; note: string; bonus?: BonusValues; contractor?: CtvValues }, actor: string): Promise<number> {
  const b = v.bonus ? sql`, title = ${v.bonus.title}, basis = ${v.bonus.basis}, exempt_category = ${v.bonus.exemptCategory}, accrual_year = ${v.bonus.accrualYear}`
    : v.contractor ? sql`, title = ${v.contractor.title}, basis = ${v.contractor.basis}, reason_code = ${v.contractor.reasonCode}` : sql``;
  const r = await sql`
    UPDATE mod_nhan_su.payroll_runs SET standard_days = ${v.standardDays}, policy = ${JSON.stringify(v.policy)}::jsonb, params = ${JSON.stringify(v.params)}::jsonb ${b},
      totals = ${JSON.stringify(v.totals)}::jsonb, note = ${v.note}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now(),
      computed_by = ${actor}
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Ghi bảng công đã chốt mà lần tính vừa rồi lấy công (null = công nhập tay). Không tăng phiên bản: gọi ngay sau insertRun / updateRun. */
// [2026-12-12 10:30 AM khanhtd] PHASE-044 — B6 (S044-8): bảng lương nhớ bảng công đã chốt và lúc chốt (đóng góp)
export async function setRunTimesheet(tx: Tx, id: string, timesheetId: string | null): Promise<void> {
  await sql`
    UPDATE mod_nhan_su.payroll_runs SET timesheet_id = ${timesheetId}::bigint,
      timesheet_closed_at = (SELECT closed_at FROM mod_nhan_su.timesheets WHERE id = ${timesheetId}::bigint)
     WHERE id = ${id}::bigint`.execute(tx);
}

export async function cancelRun(tx: Tx, id: string, version: number, reason: string, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.payroll_runs SET status = 'cancelled', cancelled_reason = ${reason}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export type LineRow = {
  id: string; employee_id: string; contract_id: string | null; inputs: Record<string, unknown>; result: Record<string, unknown>; warnings: unknown[];
  employee_code: string; employee_name: string; contract_no: string | null;
};

export async function runLines(tx: Tx, runId: string): Promise<LineRow[]> {
  return (await sql<LineRow>`
    SELECT l.id::text, l.employee_id::text, l.contract_id::text, l.inputs, l.result, l.warnings,
           e.code AS employee_code, e.full_name AS employee_name, c.contract_no
      FROM mod_nhan_su.payroll_lines l
      JOIN mod_nhan_su.employees e ON e.id = l.employee_id
      LEFT JOIN mod_nhan_su.contracts c ON c.id = l.contract_id -- [2026-12-18 12:06 PM khanhtd] PHASE-044 — G21 / NT-NS-011: dòng bảng chi cộng tác viên không có hợp đồng (đóng góp)
     WHERE l.run_id = ${runId}::bigint ORDER BY e.code`.execute(tx)).rows;
}

export type LineValues = {
  employeeId: string; contractId: string | null; inputs: unknown; result: unknown; warnings: unknown;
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

// ── Duyệt, ghi sổ (B4) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-11 09:25 AM khanhtd] PHASE-044 — B4 (S044-6): chuyển trạng thái bảng lương có khoá phiên bản; dòng gửi sổ (đóng góp)

/** Cột được đổi khi chuyển trạng thái (chỉ các cột của luồng duyệt / ghi sổ). */
export type RunPatch = Partial<{
  status: RunStatus; submitted_by: string | null; submitted_at: 'now' | null; approval_levels: number; approved1_by: string | null; approved1_at: 'now' | null;
  approved_by: string | null; approved_at: 'now' | null; returned_reason: string | null; doc_key: string; doc_no: string; ledger_version: number;
  ledger_status: string | null; posted_by: string | null; posted_at: 'now' | null;
  release_amount: number; release_doc_key: string | null; release_version: number;
}>;

/** Chuyển trạng thái khi bảng đang ở `from` và đúng phiên bản. Trả số dòng đổi (0 = lệch phiên bản / trạng thái). */
export async function setRunState(tx: Tx, id: string, version: number, from: RunStatus[], patch: RunPatch, actor: string): Promise<number> {
  const sets = Object.entries(patch).map(([k, v]) => (v === 'now' ? sql`${sql.ref(k)} = now()` : sql`${sql.ref(k)} = ${v}`));
  const r = await sql`
    UPDATE mod_nhan_su.payroll_runs SET ${sql.join(sets)}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ANY(${from})`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Dòng bảng lương kèm thông tin ghi sổ (mã DM04, nhóm chi phí, bộ phận) theo thứ tự mã nhân viên. */
export async function postingLines(tx: Tx, runId: string) {
  return (await sql<{ employee_id: string; employee_code: string; employee_name: string; cost_group: CostGroup; org_unit_code: string | null; partner_code: string | null; result: Record<string, unknown>; net: string; transfer: string }>`
    SELECT l.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, e.cost_group, e.org_unit_code, e.partner_code, l.result, l.net::text, l.transfer::text
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.run_id = ${runId}::bigint ORDER BY e.code`.execute(tx)).rows;
}

/** Hồ sơ nhóm lương bảo mật trong bảng (để che số khi người xem không có quyền). */
export async function confidentialIds(tx: Tx, runId: string): Promise<Set<string>> {
  const rows = (await sql<{ employee_id: string }>`
    SELECT l.employee_id::text FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.run_id = ${runId}::bigint AND e.confidential`.execute(tx)).rows;
  return new Set(rows.map((r) => r.employee_id));
}

// [2026-12-11 10:50 AM khanhtd] PHASE-044 — giờ làm thêm đã làm trong năm (giới hạn 200 / 300 giờ, căn cứ miễn thuế) (đóng góp)
/** Tổng giờ làm thêm của từng nhân viên ở các bảng lương chưa huỷ trong cùng năm, trước kỳ `period`. */
export async function otHoursYtd(tx: Tx, employeeIds: string[], period: string): Promise<Map<string, number>> {
  if (!employeeIds.length) return new Map();
  const rows = (await sql<{ employee_id: string; h: string }>`
    SELECT l.employee_id::text, sum(COALESCE((l.inputs->>'otWeekday')::numeric, 0) + COALESCE((l.inputs->>'otWeekend')::numeric, 0)
                                  + COALESCE((l.inputs->>'otHoliday')::numeric, 0))::text AS h
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id
     WHERE l.employee_id = ANY(${employeeIds}::bigint[]) AND r.status <> 'cancelled'
       AND r.period < ${period} AND substr(r.period, 1, 4) = ${period.slice(0, 4)}
     GROUP BY l.employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, Number(r.h)]));
}

// ── Thuế tháng gộp nhiều bảng (B8) ────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-11 01:30 PM khanhtd] PHASE-044 — B8 (S044-10): thu nhập, BH, thuế của các bảng khác cùng tháng; bảng đã tính thuế dựa trên bảng này (đóng góp)

/** Trạng thái được coi là "đã cộng vào tháng" khi tính thuế bảng khác. */
export const COMMITTED: RunStatus[] = ['submitted', 'approved', 'posted', 'paid'];

/** Thu nhập chịu thuế, BH người lao động, thuế đã khấu trừ của từng nhân viên ở các bảng khác cùng kỳ (đã gửi duyệt trở đi). */
export async function priorTaxOf(tx: Tx, employeeIds: string[], period: string, exceptRunId: string | null): Promise<Map<string, PriorTax>> {
  if (!employeeIds.length) return new Map();
  const rows = (await sql<{ employee_id: string; run_id: string; taxable: string; ins: string; pit: string }>`
    SELECT l.employee_id::text, r.id::text AS run_id, COALESCE((l.result->>'taxableIncome')::numeric, 0)::text AS taxable,
           COALESCE((l.result->'deductions'->>'insurance')::numeric, 0)::text AS ins, l.pit::text
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id
     WHERE l.employee_id = ANY(${employeeIds}::bigint[]) AND r.period = ${period} AND r.status = ANY(${COMMITTED})
       AND ${exceptRunId ? sql`r.id <> ${exceptRunId}::bigint` : sql`true`}`.execute(tx)).rows;
  const out = new Map<string, PriorTax>();
  for (const x of rows) {
    const p = out.get(x.employee_id) ?? { taxable: 0, insurance: 0, pit: 0, runs: [] };
    p.taxable += Number(x.taxable); p.insurance += Number(x.ins); p.pit += Number(x.pit); p.runs.push(x.run_id);
    out.set(x.employee_id, p);
  }
  return out;
}

/** Bảng khác (đã gửi duyệt trở đi) đã tính thuế tháng có cộng bảng `runId` — trả lại / bỏ ghi sổ bảng này thì thuế của chúng sai. */
export async function dependentRuns(tx: Tx, runId: string): Promise<{ id: string; kind: RunKind; title: string | null }[]> {
  return (await sql<{ id: string; kind: RunKind; title: string | null }>`
    SELECT DISTINCT r.id::text, r.kind, r.title FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id
     WHERE r.id <> ${runId}::bigint AND r.status = ANY(${COMMITTED})
       AND l.result->'monthTax'->'runs' ? ${runId}`.execute(tx)).rows;
}
