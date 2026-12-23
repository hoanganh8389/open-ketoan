/** Đọc / ghi trợ cấp BHXH trả thay lương (mod_nhan_su.insurance_benefits, PHASE-044 G12). Chạy trong ctx.data.module. */
// [2026-12-17 03:02 PM khanhtd] PHASE-044 — G12 / NT-NS-006: kho dữ liệu trợ cấp BHXH trả thay (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Tx } from './store.js';

export type BenefitKind = 'sickness' | 'maternity' | 'recovery';
export type BenefitRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; branch_code: string; kind: BenefitKind; decision_no: string;
  decision_date: string; days: string | null; amount: string; pay_period: string; note: string; status: 'active' | 'cancelled';
  cancelled_reason: string | null; run_id: string | null; ledger_version: number; updated_by: string; updated_at: Date; row_version: number;
};
const COLS = sql`b.id::text, b.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, b.branch_code, b.kind, b.decision_no,
  to_char(b.decision_date, 'YYYY-MM-DD') AS decision_date, b.days::text, b.amount::text, b.pay_period, b.note, b.status, b.cancelled_reason,
  b.run_id::text, b.ledger_version, b.updated_by, b.updated_at, b.row_version`;
const FROM = sql`mod_nhan_su.insurance_benefits b JOIN mod_nhan_su.employees e ON e.id = b.employee_id`;

export const toBenefit = (r: BenefitRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code, kind: r.kind,
  decisionNo: r.decision_no, decisionDate: r.decision_date, days: r.days === null ? null : Number(r.days), amount: Number(r.amount), payPeriod: r.pay_period,
  note: r.note, status: r.status, cancelledReason: r.cancelled_reason, runId: r.run_id, posted: r.run_id !== null, ledgerVersion: r.ledger_version,
  updatedBy: r.updated_by, updatedAt: new Date(r.updated_at).toISOString(), rowVersion: r.row_version,
});

export async function getBenefit(tx: Tx, id: string, lock = false): Promise<BenefitRow | null> {
  return (await sql<BenefitRow>`SELECT ${COLS} FROM ${FROM} WHERE b.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF b` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function listBenefits(tx: Tx, f: { period: string; branches: readonly string[] | null; all?: boolean }): Promise<BenefitRow[]> {
  return (await sql<BenefitRow>`SELECT ${COLS} FROM ${FROM}
     WHERE b.pay_period = ${f.period} ${f.branches ? sql`AND b.branch_code = ANY(${f.branches as string[]}::text[])` : sql``}
       ${f.all ? sql`` : sql`AND b.status = 'active'`}
     ORDER BY b.branch_code, e.code, b.id`.execute(tx)).rows;
}

/** Dòng còn hiệu lực của (kỳ trả, chi nhánh) — gửi sổ cùng bảng lương tháng. */
export async function activeBenefits(tx: Tx, period: string, branchCode: string): Promise<BenefitRow[]> {
  return listBenefits(tx, { period, branches: [branchCode] });
}

/** Dòng đã ghi sổ kèm bảng lương. */
export async function benefitsOfRun(tx: Tx, runId: string): Promise<BenefitRow[]> {
  return (await sql<BenefitRow>`SELECT ${COLS} FROM ${FROM} WHERE b.run_id = ${runId}::bigint ORDER BY b.id`.execute(tx)).rows;
}

/** Trợ cấp đã ghi sổ kèm bảng lương, cộng theo người (số còn phải chi). */
export async function benefitByEmployee(tx: Tx, runId: string): Promise<Map<string, number>> {
  const rows = (await sql<{ employee_id: string; amount: string }>`
    SELECT employee_id::text, sum(amount)::text AS amount FROM mod_nhan_su.insurance_benefits WHERE run_id = ${runId}::bigint GROUP BY employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, Number(r.amount)]));
}

/** Dòng còn hiệu lực cùng người, cùng loại, cùng số quyết định (chống nhập trùng). */
export async function sameDecision(tx: Tx, employeeId: string, kind: BenefitKind, decisionNo: string, exceptId: string | null): Promise<{ id: string; payPeriod: string } | null> {
  return (await sql<{ id: string; payPeriod: string }>`SELECT id::text, pay_period AS "payPeriod" FROM mod_nhan_su.insurance_benefits
     WHERE employee_id = ${employeeId}::bigint AND kind = ${kind} AND decision_no = ${decisionNo} AND status = 'active'
       ${exceptId ? sql`AND id <> ${exceptId}::bigint` : sql``} LIMIT 1`.execute(tx)).rows[0] ?? null;
}

export type BenefitValues = { kind: BenefitKind; decisionNo: string; decisionDate: string; days: number | null; amount: number; payPeriod: string; note: string };

export async function insertBenefit(tx: Tx, tenantId: string, employeeId: string, branchCode: string, v: BenefitValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`INSERT INTO mod_nhan_su.insurance_benefits
      (tenant_id, employee_id, branch_code, kind, decision_no, decision_date, days, amount, pay_period, note, created_by, updated_by)
    VALUES (${tenantId}, ${employeeId}::bigint, ${branchCode}, ${v.kind}, ${v.decisionNo}, ${v.decisionDate}::date, ${v.days}, ${v.amount}, ${v.payPeriod},
      ${v.note}, ${actor}, ${actor}) RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Trả số dòng đổi (0 = phiên bản cũ / đã ghi sổ / đã huỷ). */
export async function updateBenefit(tx: Tx, id: string, rowVersion: number, v: BenefitValues, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.insurance_benefits SET kind = ${v.kind}, decision_no = ${v.decisionNo}, decision_date = ${v.decisionDate}::date,
      days = ${v.days}, amount = ${v.amount}, pay_period = ${v.payPeriod}, note = ${v.note}, updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
    WHERE id = ${id}::bigint AND row_version = ${rowVersion} AND status = 'active' AND run_id IS NULL`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function cancelBenefit(tx: Tx, id: string, rowVersion: number, reason: string, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.insurance_benefits SET status = 'cancelled', cancelled_reason = ${reason}, cancelled_by = ${actor}, cancelled_at = now(),
      updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
    WHERE id = ${id}::bigint AND row_version = ${rowVersion} AND status = 'active' AND run_id IS NULL`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Đã gửi sổ cùng bảng lương: gắn bảng, tăng số lần gửi. Trả số dòng đổi (phải bằng số dòng đã gửi). */
export async function markBenefitsPosted(tx: Tx, ids: string[], runId: string): Promise<number> {
  if (!ids.length) return 0;
  const r = await sql`UPDATE mod_nhan_su.insurance_benefits SET run_id = ${runId}::bigint, ledger_version = ledger_version + 1, row_version = row_version + 1
    WHERE id = ANY(${ids}::bigint[]) AND status = 'active' AND run_id IS NULL`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Bỏ ghi sổ bảng lương: dòng trợ cấp về chưa ghi sổ. */
export async function releaseBenefits(tx: Tx, runId: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.insurance_benefits SET run_id = NULL, row_version = row_version + 1 WHERE run_id = ${runId}::bigint`.execute(tx);
}

// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: số đã trả theo kỳ trả, phiếu thu tiền BHXH chuyển về (đóng góp)
/** Trợ cấp còn hiệu lực theo kỳ trả, tách đã ghi sổ / chờ ghi sổ. */
export async function benefitTotals(tx: Tx, from: string, to: string): Promise<{ month: string; posted: number; pending: number }[]> {
  const rows = (await sql<{ month: string; posted: string; pending: string }>`
    SELECT pay_period AS month, coalesce(sum(amount) FILTER (WHERE run_id IS NOT NULL), 0)::text AS posted,
           coalesce(sum(amount) FILTER (WHERE run_id IS NULL), 0)::text AS pending
      FROM mod_nhan_su.insurance_benefits
     WHERE status = 'active' AND pay_period BETWEEN ${from} AND ${to} GROUP BY pay_period`.execute(tx)).rows;
  return rows.map((r) => ({ month: r.month, posted: Number(r.posted), pending: Number(r.pending) }));
}

export type ReceiptRow = { entryId: string; docNo: string; postingDate: string; partnerName: string; account: string; description: string; amount: number };

/**
 * Phiếu thu còn hiệu lực ghi Có tài khoản (kể cả tài khoản con) trong khoảng ngày ghi sổ, mọi chi nhánh. Lọc theo loại chứng từ nên không lẫn
 * phần trích BHXH của bảng lương cùng bên Có. Đọc khung nhìn sổ bizcity_read.* (BIZCITY-LEDGER-INTAKE §7.1: báo cáo cần SQL riêng).
 */
export async function receiptsOn(tx: Tx, account: string, from: string, to: string): Promise<ReceiptRow[]> {
  const rows = (await sql<Omit<ReceiptRow, 'amount'> & { amount: string }>`
    SELECT e.id::text AS "entryId", coalesce(e.doc_no, e.entry_no) AS "docNo", to_char(e.posting_date, 'YYYY-MM-DD') AS "postingDate",
           coalesce(max(l.partner_name), max(e.partner_name), '') AS "partnerName", l.account_code AS account,
           coalesce(e.description, '') AS description, sum(l.credit)::text AS amount
      FROM bizcity_read.ledger_entries e JOIN bizcity_read.ledger_lines l ON l.entry_id = e.id
     WHERE e.doc_type = 'receipt' AND e.status = 'posted' AND NOT e.is_reversal AND e.posting_date BETWEEN ${from}::date AND ${to}::date
       AND l.posting_date BETWEEN ${from}::date AND ${to}::date AND starts_with(l.account_code, ${account}) AND l.credit > 0
     GROUP BY e.id, e.doc_no, e.entry_no, e.posting_date, e.description, l.account_code
     ORDER BY e.posting_date, e.id, l.account_code`.execute(tx)).rows;
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

/** Bảng lương tháng của (kỳ, chi nhánh) đang ghi sổ / đã chi (không thêm / sửa / huỷ trợ cấp của kỳ đó). */
export async function postedSalaryRun(tx: Tx, period: string, branchCode: string): Promise<{ id: string; status: string } | null> {
  return (await sql<{ id: string; status: string }>`SELECT id::text, status FROM mod_nhan_su.payroll_runs
     WHERE kind = 'salary' AND period = ${period} AND branch_code = ${branchCode} AND status IN ('posted', 'paid') LIMIT 1`.execute(tx)).rows[0] ?? null;
}

/** Chi nhánh của dòng trợ cấp (gác quyền theo chi nhánh bản ghi). */
export async function branchOfBenefit(tx: Tx, id: string): Promise<string | undefined> {
  return (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_nhan_su.insurance_benefits WHERE id = ${id}::bigint`.execute(tx)).rows[0]?.branch_code;
}
