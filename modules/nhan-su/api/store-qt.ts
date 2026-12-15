/**
 * Đọc / ghi CSDL cho thuế TNCN (PHASE-044 B9): dữ liệu thuế theo năm của nhân viên, dòng thuế của các bảng đã ghi sổ, quyết toán năm.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-12-13 05:00 PM khanhtd] PHASE-044 — B9 (S044-11): SQL dữ liệu thuế năm, bảng kê, quyết toán (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { TaxMethod } from './domain/luong.js';
import type { ListRow, SettleLine } from './domain/thue-tncn.js';
import type { Tx } from './store.js';

// ── Dữ liệu thuế theo năm ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type TaxYearRow = {
  employee_id: string; code: string; full_name: string; branch_code: string; is_active: boolean; tax_resident: boolean;
  id: string | null; commitment: boolean; authorized: boolean; note: string; row_version: number | null;
};

/** Nhân viên có hợp đồng đã duyệt giao với năm (kể cả đã nghỉ) của các chi nhánh, kèm dòng thuế năm nếu có. */
export async function listTaxYears(tx: Tx, year: number, branches: readonly string[] | null): Promise<TaxYearRow[]> {
  return (await sql<TaxYearRow>`
    SELECT e.id::text AS employee_id, e.code, e.full_name, e.branch_code, e.is_active, e.tax_resident,
           t.id::text AS id, COALESCE(t.commitment, false) AS commitment, COALESCE(t.authorized, false) AS authorized, COALESCE(t.note, '') AS note, t.row_version
      FROM mod_nhan_su.employees e
      LEFT JOIN mod_nhan_su.employee_tax_years t ON t.employee_id = e.id AND t.year = ${year}
     WHERE ${branches ? sql`e.branch_code = ANY(${branches as string[]})` : sql`true`}
       AND EXISTS (SELECT 1 FROM mod_nhan_su.contracts c WHERE c.employee_id = e.id AND c.status IN ('running', 'terminated')
                    AND c.start_date <= make_date(${year}, 12, 31) AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= make_date(${year}, 1, 1))
     ORDER BY e.code`.execute(tx)).rows;
}

export async function getTaxYear(tx: Tx, employeeId: string, year: number) {
  return (await sql<{ id: string; row_version: number }>`
    SELECT id::text, row_version FROM mod_nhan_su.employee_tax_years WHERE employee_id = ${employeeId}::bigint AND year = ${year} FOR UPDATE`.execute(tx)).rows[0] ?? null;
}

export async function insertTaxYear(tx: Tx, tenantId: string, v: { employeeId: string; year: number; commitment: boolean; authorized: boolean; note: string }, actor: string) {
  await sql`
    INSERT INTO mod_nhan_su.employee_tax_years (tenant_id, employee_id, year, commitment, authorized, note, created_by, updated_by)
    VALUES (${tenantId}::bigint, ${v.employeeId}::bigint, ${v.year}, ${v.commitment}, ${v.authorized}, ${v.note}, ${actor}, ${actor})`.execute(tx);
}

export async function updateTaxYear(tx: Tx, id: string, version: number, v: { commitment: boolean; authorized: boolean; note: string }, actor: string): Promise<boolean> {
  const r = await sql`
    UPDATE mod_nhan_su.employee_tax_years SET commitment = ${v.commitment}, authorized = ${v.authorized}, note = ${v.note},
           row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

/** Nhân viên có cam kết thu nhập dưới ngưỡng trong năm. */
export async function commitmentsOf(tx: Tx, employeeIds: string[], year: number): Promise<Set<string>> {
  if (!employeeIds.length) return new Set();
  const rows = (await sql<{ employee_id: string }>`
    SELECT employee_id::text FROM mod_nhan_su.employee_tax_years
     WHERE employee_id = ANY(${employeeIds}::bigint[]) AND year = ${year} AND commitment`.execute(tx)).rows;
  return new Set(rows.map((r) => r.employee_id));
}

// ── Dòng thuế các bảng đã ghi sổ ─────────────────────────────────────────────────────────────────────────────────────────────────

type RawTax = {
  employee_id: string; code: string; full_name: string; tax_code: string | null; branch_code: string; is_active: boolean;
  run_id: string; period: string; kind: 'salary' | 'bonus'; tax_method: TaxMethod | null;
  taxable: string; self: string; deps: string; ins: string; pit: string;
};

/**
 * Dòng thuế của bảng lương / đợt thưởng đã ghi sổ (posted, paid) có kỳ chi trong [from, to]. Thuế lấy cột pit (đã khấu trừ thật);
 * bảng tính trước B9 không có taxMethod → lũy tiến.
 */
export async function taxRows(tx: Tx, from: string, to: string, branches: readonly string[] | null) {
  const rows = (await sql<RawTax>`
    SELECT l.employee_id::text, e.code, e.full_name, e.personal_tax_code AS tax_code, e.branch_code, e.is_active,
           r.id::text AS run_id, r.period, r.kind, l.result->>'taxMethod' AS tax_method,
           COALESCE((l.result->>'taxableIncome')::numeric, 0)::text AS taxable,
           COALESCE((l.result->'deductions'->>'self')::numeric, 0)::text AS self,
           COALESCE((l.result->'deductions'->>'dependents')::numeric, 0)::text AS deps,
           COALESCE((l.result->'deductions'->>'insurance')::numeric, 0)::text AS ins, l.pit::text
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE r.status IN ('posted', 'paid') AND r.period BETWEEN ${from} AND ${to}
       AND ${branches ? sql`r.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY e.code, r.period, r.id`.execute(tx)).rows;
  return rows.map((x) => ({
    employeeId: x.employee_id, employeeCode: x.code, employeeName: x.full_name, taxCode: x.tax_code, branchCode: x.branch_code, isActive: x.is_active,
    runId: x.run_id, period: x.period, kind: x.kind, taxMethod: x.tax_method ?? 'progressive',
    taxableIncome: Number(x.taxable), deductions: { self: Number(x.self), dependents: Number(x.deps), insurance: Number(x.ins) }, pit: Number(x.pit),
  }) satisfies ListRow & { branchCode: string; isActive: boolean });
}

/** Nhân viên đã uỷ quyền quyết toán năm. */
export async function authorizedOf(tx: Tx, year: number): Promise<Set<string>> {
  const rows = (await sql<{ employee_id: string }>`
    SELECT employee_id::text FROM mod_nhan_su.employee_tax_years WHERE year = ${year} AND authorized`.execute(tx)).rows;
  return new Set(rows.map((r) => r.employee_id));
}

// ── Quyết toán năm ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SettlementRow = {
  id: string; year: number; apply_period: string; settle_date: string; status: 'draft' | 'posted' | 'cancelled'; params: Record<string, unknown>;
  doc_version: number; note: string; cancelled_reason: string | null; row_version: number; computed_by: string | null; computed_at: Date | null;
  posted_by: string | null; posted_at: Date | null; created_by: string; created_at: Date; updated_at: Date;
};
const SET_COLS = sql`id::text, year, apply_period, settle_date::text, status, params, doc_version, note, cancelled_reason, row_version,
  computed_by, computed_at, posted_by, posted_at, created_by, created_at, updated_at`;

export const toSettlement = (r: SettlementRow) => ({
  id: r.id, year: r.year, applyPeriod: r.apply_period, settleDate: r.settle_date, status: r.status, params: r.params, docVersion: r.doc_version,
  note: r.note, cancelledReason: r.cancelled_reason, version: r.row_version, computedBy: r.computed_by, computedAt: r.computed_at,
  postedBy: r.posted_by, postedAt: r.posted_at, createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at,
});

export async function listSettlements(tx: Tx, all: boolean): Promise<SettlementRow[]> {
  return (await sql<SettlementRow>`
    SELECT ${SET_COLS} FROM mod_nhan_su.pit_settlements WHERE ${all ? sql`true` : sql`status <> 'cancelled'`} ORDER BY year DESC, id DESC`.execute(tx)).rows;
}

export async function getSettlement(tx: Tx, id: string, lock = false): Promise<SettlementRow | null> {
  return (await sql<SettlementRow>`
    SELECT ${SET_COLS} FROM mod_nhan_su.pit_settlements WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function openSettlement(tx: Tx, year: number): Promise<{ id: string } | null> {
  return (await sql<{ id: string }>`
    SELECT id::text FROM mod_nhan_su.pit_settlements WHERE year = ${year} AND status <> 'cancelled'`.execute(tx)).rows[0] ?? null;
}

export async function insertSettlement(tx: Tx, tenantId: string, v: { year: number; applyPeriod: string; settleDate: string; note: string }, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.pit_settlements (tenant_id, year, apply_period, settle_date, note, created_by, updated_by)
    VALUES (${tenantId}::bigint, ${v.year}, ${v.applyPeriod}, ${v.settleDate}::date, ${v.note}, ${actor}, ${actor}) RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export type SettlementPatch = {
  status?: 'draft' | 'posted' | 'cancelled'; apply_period?: string; settle_date?: string; note?: string; params?: Record<string, unknown>;
  doc_version?: number; cancelled_reason?: string | null; computed?: boolean; posted?: boolean | null;
};

/** Đổi bản quyết toán có khoá lạc quan; false = phiên bản đã đổi. */
export async function patchSettlement(tx: Tx, id: string, version: number, p: SettlementPatch, actor: string): Promise<boolean> {
  const r = await sql`
    UPDATE mod_nhan_su.pit_settlements SET
      status = COALESCE(${p.status ?? null}, status),
      apply_period = COALESCE(${p.apply_period ?? null}, apply_period),
      settle_date = COALESCE(${p.settle_date ?? null}::date, settle_date),
      note = COALESCE(${p.note ?? null}, note),
      params = ${p.params ? sql`${JSON.stringify(p.params)}::jsonb` : sql`params`},
      doc_version = COALESCE(${p.doc_version ?? null}, doc_version),
      cancelled_reason = ${p.cancelled_reason === undefined ? sql`cancelled_reason` : sql`${p.cancelled_reason}`},
      computed_by = ${p.computed ? sql`${actor}` : sql`computed_by`}, computed_at = ${p.computed ? sql`now()` : sql`computed_at`},
      posted_by = ${p.posted === true ? sql`${actor}` : p.posted === null ? sql`NULL` : sql`posted_by`},
      posted_at = ${p.posted === true ? sql`now()` : p.posted === null ? sql`NULL` : sql`posted_at`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

export type SettlementLineRow = {
  id: string; employee_id: string; code: string; full_name: string; tax_code: string | null; branch_code: string; eligible: boolean; reasons: string[];
  taxable: string; self_deduction: string; dependent_deduction: string; insurance: string; assessable: string; annual_tax: string; withheld: string; diff: string;
  months: number; runs: number; doc_key: string | null; ledger_status: string | null;
};

export async function settlementLines(tx: Tx, id: string): Promise<SettlementLineRow[]> {
  return (await sql<SettlementLineRow>`
    SELECT l.id::text, l.employee_id::text, e.code, e.full_name, e.personal_tax_code AS tax_code, l.branch_code, l.eligible, l.reasons,
           l.taxable::text, l.self_deduction::text, l.dependent_deduction::text, l.insurance::text, l.assessable::text, l.annual_tax::text,
           l.withheld::text, l.diff::text, l.months, l.runs, l.doc_key, l.ledger_status
      FROM mod_nhan_su.pit_settlement_lines l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.settlement_id = ${id}::bigint ORDER BY e.code`.execute(tx)).rows;
}

export async function replaceSettlementLines(tx: Tx, tenantId: string, id: string, lines: (SettleLine & { employeeId: string; branchCode: string })[]) {
  await sql`DELETE FROM mod_nhan_su.pit_settlement_lines WHERE settlement_id = ${id}::bigint`.execute(tx);
  for (const l of lines) {
    await sql`
      INSERT INTO mod_nhan_su.pit_settlement_lines (tenant_id, settlement_id, employee_id, branch_code, eligible, reasons, taxable, self_deduction,
        dependent_deduction, insurance, assessable, annual_tax, withheld, diff, months, runs)
      VALUES (${tenantId}::bigint, ${id}::bigint, ${l.employeeId}::bigint, ${l.branchCode}, ${l.eligible}, ${JSON.stringify(l.reasons)}::jsonb, ${l.taxable},
        ${l.selfDeduction}, ${l.dependentDeduction}, ${l.insurance}, ${l.assessable}, ${l.annualTax}, ${l.withheld}, ${l.diff}, ${l.months}, ${l.runs})`.execute(tx);
  }
}

export async function setSettlementLineDoc(tx: Tx, lineId: string, docKey: string | null, status: string | null) {
  await sql`UPDATE mod_nhan_su.pit_settlement_lines SET doc_key = ${docKey}, ledger_status = ${status} WHERE id = ${lineId}::bigint`.execute(tx);
}

/**
 * Số bù trừ quyết toán đã ghi sổ vào kỳ lương × chi nhánh: theo nhân viên, dương = thuế thiếu (trừ vào số còn phải chi), âm = thừa (cộng).
 */
export async function settlementOf(tx: Tx, period: string, branchCode: string): Promise<Map<string, number>> {
  const rows = (await sql<{ employee_id: string; diff: string }>`
    SELECT l.employee_id::text, sum(l.diff)::text AS diff
      FROM mod_nhan_su.pit_settlement_lines l JOIN mod_nhan_su.pit_settlements s ON s.id = l.settlement_id
     WHERE s.status = 'posted' AND s.apply_period = ${period} AND l.branch_code = ${branchCode} AND l.eligible AND l.diff <> 0
     GROUP BY l.employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, Number(r.diff)]));
}

/** Phiếu chi lương / nộp thuế còn hiệu lực trên bảng lương tháng kỳ bù trừ (bỏ ghi sổ quyết toán thì số còn phải chi / phải nộp đổi). */
export async function paymentsOnApplyPeriod(tx: Tx, period: string, branchCodes: string[]): Promise<number> {
  if (!branchCodes.length) return 0;
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.payroll_payments p JOIN mod_nhan_su.payroll_runs r ON r.id = p.run_id
     WHERE r.kind = 'salary' AND r.period = ${period} AND r.branch_code = ANY(${branchCodes}) AND p.status = 'active' AND p.kind IN ('salary', 'pit')`.execute(tx)).rows[0]!.n;
}
