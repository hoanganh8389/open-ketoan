/**
 * Đọc / ghi đơn vị BHXH, phiếu nộp BH gộp theo đơn vị × tháng, dữ liệu D02-LT (mod_nhan_su.insurance_*, PHASE-044 G04 / G05). Chạy trong ctx.data.module.
 */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): kho dữ liệu đơn vị BHXH, phiếu nộp BH gộp, dữ liệu D02-LT (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { ContractKind } from './domain/rules.js';
import type { Tx } from './store.js';
import type { PayMethod } from './store-chi.js';

export type UnitRow = {
  id: string; code: string; name: string; province: string; partner_code: string; is_active: boolean; note: string; row_version: number;
  branches: string[] | null; updated_at: Date; tax_authority: string;
};
const UNIT_COLS = sql`u.id::text, u.code, u.name, u.province, u.partner_code, u.is_active, u.note, u.row_version, u.updated_at, u.tax_authority,
  (SELECT array_agg(b.branch_code ORDER BY b.branch_code) FROM mod_nhan_su.insurance_unit_branches b WHERE b.unit_id = u.id) AS branches`;

export const toUnit = (r: UnitRow) => ({
  id: r.id, code: r.code, name: r.name, province: r.province, partnerCode: r.partner_code, isActive: r.is_active, note: r.note,
  rowVersion: r.row_version, branchCodes: r.branches ?? [], updatedAt: new Date(r.updated_at).toISOString(), taxAuthority: r.tax_authority,
});

export async function listUnits(tx: Tx, all = true): Promise<UnitRow[]> {
  return (await sql<UnitRow>`SELECT ${UNIT_COLS} FROM mod_nhan_su.insurance_units u WHERE ${all ? sql`true` : sql`u.is_active`} ORDER BY u.code`.execute(tx)).rows;
}

export async function getUnit(tx: Tx, id: string, lock = false): Promise<UnitRow | null> {
  return (await sql<UnitRow>`SELECT ${UNIT_COLS} FROM mod_nhan_su.insurance_units u WHERE u.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF u` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function unitByCode(tx: Tx, code: string): Promise<{ id: string } | null> {
  return (await sql<{ id: string }>`SELECT id::text FROM mod_nhan_su.insurance_units WHERE lower(code) = lower(${code})`.execute(tx)).rows[0] ?? null;
}

/** Đơn vị đang giữ chi nhánh (null = chưa thuộc đơn vị nào). */
export async function unitOfBranch(tx: Tx, branchCode: string): Promise<{ id: string; code: string; is_active: boolean } | null> {
  return (await sql<{ id: string; code: string; is_active: boolean }>`
    SELECT u.id::text, u.code, u.is_active FROM mod_nhan_su.insurance_unit_branches b JOIN mod_nhan_su.insurance_units u ON u.id = b.unit_id
     WHERE b.branch_code = ${branchCode}`.execute(tx)).rows[0] ?? null;
}

export type UnitValues = { code: string; name: string; province: string; partnerCode: string; isActive: boolean; note: string; taxAuthority: string };

export async function insertUnit(tx: Tx, tenantId: string, v: UnitValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.insurance_units (tenant_id, code, name, province, partner_code, is_active, note, tax_authority, created_by, updated_by)
    VALUES (${tenantId}, ${v.code}, ${v.name}, ${v.province}, ${v.partnerCode}, ${v.isActive}, ${v.note}, ${v.taxAuthority}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Sửa đơn vị theo khoá lạc quan; trả số dòng đổi (0 = bản đã bị người khác sửa). Mã đơn vị không đổi sau khi lập. */
export async function updateUnit(tx: Tx, id: string, rowVersion: number, v: Omit<UnitValues, 'code'>, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.insurance_units SET name = ${v.name}, province = ${v.province}, partner_code = ${v.partnerCode}, is_active = ${v.isActive},
      note = ${v.note}, tax_authority = ${v.taxAuthority}, updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
     WHERE id = ${id}::bigint AND row_version = ${rowVersion}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function replaceUnitBranches(tx: Tx, tenantId: string, unitId: string, branches: readonly string[]): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.insurance_unit_branches WHERE unit_id = ${unitId}::bigint`.execute(tx);
  for (const b of branches) {
    await sql`INSERT INTO mod_nhan_su.insurance_unit_branches (tenant_id, unit_id, branch_code) VALUES (${tenantId}, ${unitId}::bigint, ${b})`.execute(tx);
  }
}

/** Chi nhánh trong danh sách đã thuộc đơn vị khác. */
export async function branchesTaken(tx: Tx, unitId: string | null, branches: readonly string[]): Promise<{ branch_code: string; unit_code: string }[]> {
  if (!branches.length) return [];
  return (await sql<{ branch_code: string; unit_code: string }>`
    SELECT b.branch_code, u.code AS unit_code FROM mod_nhan_su.insurance_unit_branches b JOIN mod_nhan_su.insurance_units u ON u.id = b.unit_id
     WHERE b.branch_code = ANY(${[...branches]}) AND ${unitId ? sql`b.unit_id <> ${unitId}::bigint` : sql`true`}`.execute(tx)).rows;
}

// ── Phiếu nộp BH gộp ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RemitRow = {
  id: string; unit_id: string; unit_code: string; unit_name: string; partner_code: string; period: string; pay_date: string; doc_no: string;
  amount: string; note: string; status: 'active' | 'cancelled'; cancelled_reason: string | null; created_by: string; created_at: Date;
};
const REMIT_COLS = sql`r.id::text, r.unit_id::text, u.code AS unit_code, u.name AS unit_name, u.partner_code, r.period, r.pay_date::text, r.doc_no,
  r.amount::text, r.note, r.status, r.cancelled_reason, r.created_by, r.created_at`;

export const toRemit = (r: RemitRow) => ({
  id: r.id, unitId: r.unit_id, unitCode: r.unit_code, unitName: r.unit_name, partnerCode: r.partner_code, period: r.period, payDate: r.pay_date,
  docNo: r.doc_no, amount: Number(r.amount), note: r.note, status: r.status, cancelledReason: r.cancelled_reason, createdBy: r.created_by,
  createdAt: new Date(r.created_at).toISOString(),
});

export async function listRemits(tx: Tx, f: { unitId?: string; period?: string; all?: boolean }): Promise<RemitRow[]> {
  return (await sql<RemitRow>`
    SELECT ${REMIT_COLS} FROM mod_nhan_su.insurance_remits r JOIN mod_nhan_su.insurance_units u ON u.id = r.unit_id
     WHERE ${f.unitId ? sql`r.unit_id = ${f.unitId}::bigint` : sql`true`}
       AND ${f.period ? sql`r.period = ${f.period}` : sql`true`}
       AND ${f.all ? sql`true` : sql`r.status = 'active'`}
     ORDER BY r.pay_date DESC, r.id DESC LIMIT 1000`.execute(tx)).rows;
}

export async function getRemit(tx: Tx, id: string, lock = false): Promise<RemitRow | null> {
  return (await sql<RemitRow>`
    SELECT ${REMIT_COLS} FROM mod_nhan_su.insurance_remits r JOIN mod_nhan_su.insurance_units u ON u.id = r.unit_id
     WHERE r.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF r` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function insertRemit(tx: Tx, tenantId: string, v: { unitId: string; unitCode: string; period: string; payDate: string; amount: number; note: string }, actor: string): Promise<{ id: string; docNo: string }> {
  const id = (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.insurance_remits (tenant_id, unit_id, period, pay_date, doc_no, amount, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.unitId}::bigint, ${v.period}, ${v.payDate}::date, 'new', ${v.amount}, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  const docNo = `NBH-${v.period}-${v.unitCode}-${id}`.slice(0, 60);
  await sql`UPDATE mod_nhan_su.insurance_remits SET doc_no = ${docNo} WHERE id = ${id}::bigint`.execute(tx);
  return { id, docNo };
}

export async function cancelRemit(tx: Tx, id: string, reason: string, actor: string): Promise<void> {
  await sql`
    UPDATE mod_nhan_su.insurance_remits SET status = 'cancelled', cancelled_reason = ${reason}, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND status = 'active'`.execute(tx);
}

export type RemitPaymentValues = {
  remitId: string; kind: 'bhxh' | 'bhyt' | 'bhtn'; period: string; branchCode: string; runId: string; partnerCode: string; reasonCode: string;
  payDate: string; amount: number; note: string; docKey: string; docNo: string; method: PayMethod;
};

/** Một dòng tiền của phiếu nộp gộp (quỹ × bảng lương); các dòng cùng chi nhánh dùng chung docKey của chứng từ chi nhánh. */
export async function insertRemitPayment(tx: Tx, tenantId: string, v: RemitPaymentValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_payments (tenant_id, kind, period, branch_code, run_id, employee_id, partner_code, reason_code, pay_date,
      amount, note, doc_key, doc_no, ledger_status, created_by, updated_by, method, remit_id)
    VALUES (${tenantId}, ${v.kind}, ${v.period}, ${v.branchCode}, ${v.runId}::bigint, NULL, ${v.partnerCode}, ${v.reasonCode}, ${v.payDate}::date,
      ${v.amount}, ${v.note}, ${v.docKey}, ${v.docNo}, 'new', ${actor}, ${actor}, ${v.method}, ${v.remitId}::bigint)
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function remitPayments(tx: Tx, remitId: string): Promise<{ id: string; kind: string; branch_code: string; run_id: string; amount: string; doc_key: string; ledger_status: string; status: string }[]> {
  return (await sql<{ id: string; kind: string; branch_code: string; run_id: string; amount: string; doc_key: string; ledger_status: string; status: string }>`
    SELECT id::text, kind, branch_code, run_id::text, amount::text, doc_key, ledger_status, status FROM mod_nhan_su.payroll_payments
     WHERE remit_id = ${remitId}::bigint ORDER BY branch_code, kind`.execute(tx)).rows;
}

export async function setDocLedgerStatus(tx: Tx, docKey: string, ledgerStatus: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.payroll_payments SET ledger_status = ${ledgerStatus} WHERE doc_key = ${docKey}`.execute(tx);
}

export async function cancelRemitPayments(tx: Tx, remitId: string, docKey: string, reason: string, ledgerStatus: string, actor: string): Promise<void> {
  await sql`
    UPDATE mod_nhan_su.payroll_payments SET status = 'cancelled', cancelled_reason = ${reason}, ledger_status = ${ledgerStatus}, updated_by = ${actor}, updated_at = now()
     WHERE remit_id = ${remitId}::bigint AND doc_key = ${docKey} AND status = 'active'`.execute(tx);
}

/** Đơn vị không còn dòng nộp gộp hiệu lực ở các chi nhánh này (bỏ chi nhánh khỏi đơn vị được). */
export async function unitPaymentsFree(tx: Tx, unitId: string, branches: readonly string[]): Promise<boolean> {
  return !(await sql`
    SELECT 1 FROM mod_nhan_su.payroll_payments p JOIN mod_nhan_su.insurance_remits r ON r.id = p.remit_id
     WHERE r.unit_id = ${unitId}::bigint AND p.status = 'active' AND p.branch_code = ANY(${[...branches]}) LIMIT 1`.execute(tx)).rows[0];
}

/** Phiếu chi có thuộc phiếu nộp BH gộp không (huỷ lẻ bị chặn — NS_BH_GROUPED). */
export async function remitOfPayment(tx: Tx, paymentId: string): Promise<string | null> {
  return (await sql<{ remit_id: string | null }>`SELECT remit_id::text FROM mod_nhan_su.payroll_payments WHERE id = ${paymentId}::bigint`.execute(tx)).rows[0]?.remit_id ?? null;
}

// ── D02-LT ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type InsuredContract = {
  employee_id: string; employee_code: string; full_name: string; social_insurance_no: string | null; branch_code: string;
  contract_no: string; start_date: string; cover_end: string | null; base_salary: string; ins_allowance: string;
  // [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04: loại HĐ, ngày sinh, chức danh cho mẫu D02-LT (đóng góp)
  kind: ContractKind; birth_date: string | null; job_title: string | null;
};

/**
 * Hợp đồng có đóng BH (đang hiệu lực / đã chấm dứt) của nhân viên thuộc các chi nhánh, giao khoảng [from, to].
 * cover_end = ngày chấm dứt thực tế, không thì ngày hết hạn; null = không thời hạn.
 */
export async function insuredContracts(tx: Tx, branches: readonly string[], from: string, to: string): Promise<InsuredContract[]> {
  if (!branches.length) return [];
  return (await sql<InsuredContract>`
    SELECT c.employee_id::text, e.code AS employee_code, e.full_name, e.social_insurance_no, e.branch_code, c.contract_no, c.start_date::text, c.kind, e.birth_date::text, e.job_title,
           -- [2026-12-18 03:20 PM khanhtd] PHASE-044 — G20: hợp đồng lương net báo BH theo lương đóng BH (đóng góp)
           COALESCE(c.ended_on, c.end_date)::text AS cover_end,
           (CASE WHEN c.salary_type = 'net' THEN c.ins_salary ELSE c.base_salary END)::text AS base_salary,
           (CASE WHEN c.salary_type = 'net' THEN 0 ELSE c.ins_allowance END)::text AS ins_allowance
      FROM mod_nhan_su.contracts c JOIN mod_nhan_su.employees e ON e.id = c.employee_id
     WHERE e.branch_code = ANY(${[...branches]}) AND c.insured AND c.kind <> 'probation' AND c.status IN ('running', 'terminated') -- F1 (R35)
       AND c.start_date <= ${to}::date AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= ${from}::date
     ORDER BY e.code, c.start_date`.execute(tx)).rows;
}

/** Ngày làm việc cuối của hồ sơ nghỉ việc đã duyệt / đã đóng trong khoảng, theo nhân viên. */
export async function terminationsIn(tx: Tx, from: string, to: string): Promise<Map<string, string>> {
  const rows = (await sql<{ employee_id: string; last_day: string }>`
    SELECT employee_id::text, last_day::text FROM mod_nhan_su.terminations
     WHERE status IN ('approved', 'closed') AND last_day BETWEEN ${from}::date AND ${to}::date`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, r.last_day]));
}

/** Số ngày nghỉ không lương / ốm / thai sản (RO, Ô, TS; nửa ngày tính 0,5) trên bảng công chưa huỷ của kỳ, theo nhân viên. */
export async function unpaidLeaveDays(tx: Tx, period: string, branches: readonly string[]): Promise<Map<string, number>> {
  if (!branches.length) return new Map();
  const rows = (await sql<{ employee_id: string; days: string }>`
    SELECT d.employee_id::text,
           sum(CASE WHEN d.half_code IS NULL THEN (CASE WHEN d.code IN ('RO', 'Ô', 'TS') THEN 1 ELSE 0 END)
                    ELSE (CASE WHEN d.code IN ('RO', 'Ô', 'TS') THEN 0.5 ELSE 0 END) + (CASE WHEN d.half_code IN ('RO', 'Ô', 'TS') THEN 0.5 ELSE 0 END) END)::text AS days
      FROM mod_nhan_su.timesheet_days d JOIN mod_nhan_su.timesheets t ON t.id = d.timesheet_id
     WHERE t.period = ${period} AND t.branch_code = ANY(${[...branches]}) AND t.status <> 'cancelled'
     GROUP BY d.employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, Number(r.days)]));
}
