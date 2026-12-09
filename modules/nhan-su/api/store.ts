/**
 * Đọc / ghi CSDL của module nhan-su: bảng mod_nhan_su.employees, dependents, contracts; danh mục chuẩn qua bizcity_read.*.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị — không tự thêm WHERE tenant_id khi đọc). Không chạm bảng Core.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): kho dữ liệu hồ sơ nhân viên, người phụ thuộc, hợp đồng (đóng góp)
import { sql, type ActionContext } from '@bizcity/module-sdk';
import type { ContractKind, ContractStatus, DependentIn, OtherContract, ProbationLevel } from './domain/rules.js';

export type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export type EmployeeRow = {
  id: string; code: string; full_name: string; branch_code: string; hire_date: string; wage_region: number; id_number: string | null;
  personal_tax_code: string | null; social_insurance_no: string | null; bank_account: string | null; bank_name: string | null;
  status: 'probation' | 'official' | 'left'; is_active: boolean; note: string; row_version: number; updated_at: Date;
};
const EMP_COLS = sql`id::text, code, full_name, branch_code, hire_date::text, wage_region, id_number, personal_tax_code, social_insurance_no, bank_account,
  bank_name, status, is_active, note, row_version, updated_at`;

export type ContractRow = {
  id: string; employee_id: string; contract_no: string; kind: ContractKind; probation_level: ProbationLevel | null; start_date: string;
  end_date: string | null; base_salary: string; insured: boolean; status: ContractStatus; note: string; checks: Record<string, unknown>;
  row_version: number; approved_by: string | null; approved_at: Date | null; ended_on: string | null; ended_reason: string | null;
  employee_code: string; employee_name: string; branch_code: string;
};
const CT_COLS = sql`c.id::text, c.employee_id::text, c.contract_no, c.kind, c.probation_level, c.start_date::text, c.end_date::text, c.base_salary::text,
  c.insured, c.status, c.note, c.checks, c.row_version, c.approved_by, c.approved_at, c.ended_on::text, c.ended_reason,
  e.code AS employee_code, e.full_name AS employee_name, e.branch_code`;

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** Khuôn hồ sơ trả cho màn. Dữ liệu cá nhân chỉ trả khi người gọi có quyền xem hồ sơ (action đã gác quyền). */
export const toEmployee = (r: EmployeeRow) => ({
  id: r.id, code: r.code, fullName: r.full_name, branchCode: r.branch_code, hireDate: r.hire_date, wageRegion: r.wage_region,
  idNumber: r.id_number, personalTaxCode: r.personal_tax_code, socialInsuranceNo: r.social_insurance_no, bankAccount: r.bank_account,
  bankName: r.bank_name, status: r.status, isActive: r.is_active, note: r.note, version: r.row_version, updatedAt: iso(r.updated_at),
});
export const toContract = (r: ContractRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code,
  contractNo: r.contract_no, kind: r.kind, probationLevel: r.probation_level, startDate: r.start_date, endDate: r.end_date,
  baseSalary: Number(r.base_salary), insured: r.insured, status: r.status, note: r.note, checks: r.checks, version: r.row_version,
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
};

export async function insertEmployee(tx: Tx, tenantId: string, v: EmployeeValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.employees (tenant_id, code, full_name, branch_code, hire_date, wage_region, id_number, personal_tax_code,
      social_insurance_no, bank_account, bank_name, status, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.code}, ${v.fullName}, ${v.branchCode}, ${v.hireDate}::date, ${v.wageRegion}, ${v.idNumber}, ${v.personalTaxCode},
      ${v.socialInsuranceNo}, ${v.bankAccount}, ${v.bankName}, ${v.status}, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Sửa hồ sơ (mã không đổi). Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function updateEmployee(tx: Tx, id: string, version: number, v: EmployeeValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.employees SET full_name = ${v.fullName}, branch_code = ${v.branchCode}, hire_date = ${v.hireDate}::date,
      wage_region = ${v.wageRegion}, id_number = ${v.idNumber}, personal_tax_code = ${v.personalTaxCode}, social_insurance_no = ${v.socialInsuranceNo},
      bank_account = ${v.bankAccount}, bank_name = ${v.bankName}, status = ${v.status}, note = ${v.note},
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
  baseSalary: number; insured: boolean; note: string; checks: Record<string, unknown>;
};

export async function insertContract(tx: Tx, tenantId: string, v: ContractValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.contracts (tenant_id, employee_id, contract_no, kind, probation_level, start_date, end_date, base_salary, insured, note, checks,
      created_by, updated_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.contractNo}, ${v.kind}, ${v.probationLevel}, ${v.startDate}::date, ${v.endDate}::date, ${v.baseSalary},
      ${v.insured}, ${v.note}, ${JSON.stringify(v.checks)}::jsonb, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function updateContract(tx: Tx, id: string, version: number, v: ContractValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.contracts SET contract_no = ${v.contractNo}, kind = ${v.kind}, probation_level = ${v.probationLevel}, start_date = ${v.startDate}::date,
      end_date = ${v.endDate}::date, base_salary = ${v.baseSalary}, insured = ${v.insured}, note = ${v.note}, checks = ${JSON.stringify(v.checks)}::jsonb,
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
