/**
 * Đọc / ghi phiếu chi lương, tạm ứng, nộp BH / KPCĐ / thuế (mod_nhan_su.payroll_payments, PHASE-044 B5). Chạy trong ctx.data.module.
 */
// [2026-12-11 10:25 AM khanhtd] PHASE-044 — B5 (S044-7): kho dữ liệu phiếu chi / nộp từ bảng lương (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Tx } from './store.js';

export type PaymentKind = 'advance' | 'salary' | 'bhxh' | 'bhyt' | 'bhtn' | 'kpcd' | 'pit';

export type PaymentRow = {
  id: string; kind: PaymentKind; period: string; branch_code: string; run_id: string | null; employee_id: string | null; employee_code: string | null;
  employee_name: string | null; partner_code: string | null; reason_code: string; pay_date: string; amount: string; note: string;
  doc_key: string; doc_no: string; ledger_status: string; status: 'active' | 'cancelled'; cancelled_reason: string | null; created_by: string; created_at: Date;
};
const COLS = sql`p.id::text, p.kind, p.period, p.branch_code, p.run_id::text, p.employee_id::text, e.code AS employee_code, e.full_name AS employee_name,
  p.partner_code, p.reason_code, p.pay_date::text, p.amount::text, p.note, p.doc_key, p.doc_no, p.ledger_status, p.status, p.cancelled_reason,
  p.created_by, p.created_at`;

export const toPayment = (r: PaymentRow) => ({
  id: r.id, kind: r.kind, period: r.period, branchCode: r.branch_code, runId: r.run_id, employeeId: r.employee_id, employeeCode: r.employee_code,
  employeeName: r.employee_name, partnerCode: r.partner_code, reasonCode: r.reason_code, payDate: r.pay_date,
  amount: Number(r.amount), note: r.note, docKey: r.doc_key, docNo: r.doc_no, ledgerStatus: r.ledger_status, status: r.status,
  cancelledReason: r.cancelled_reason, createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(),
});

export async function listPayments(tx: Tx, f: { runId?: string; period?: string; kind?: PaymentKind; branches: readonly string[] | null; employeeId?: string; all?: boolean }) {
  if (f.branches && !f.branches.length) return [];
  return (await sql<PaymentRow>`
    SELECT ${COLS} FROM mod_nhan_su.payroll_payments p LEFT JOIN mod_nhan_su.employees e ON e.id = p.employee_id
     WHERE ${f.branches ? sql`p.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.runId ? sql`p.run_id = ${f.runId}::bigint` : sql`true`}
       AND ${f.period ? sql`p.period = ${f.period}` : sql`true`}
       AND ${f.kind ? sql`p.kind = ${f.kind}` : sql`true`}
       AND ${f.employeeId ? sql`p.employee_id = ${f.employeeId}::bigint` : sql`true`}
       AND ${f.all ? sql`true` : sql`p.status = 'active'`}
     ORDER BY p.pay_date DESC, p.id DESC LIMIT 2000`.execute(tx)).rows;
}

export async function getPayment(tx: Tx, id: string, lock = false): Promise<PaymentRow | null> {
  return (await sql<PaymentRow>`
    SELECT ${COLS} FROM mod_nhan_su.payroll_payments p LEFT JOIN mod_nhan_su.employees e ON e.id = p.employee_id
     WHERE p.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF p` : sql``}`.execute(tx)).rows[0] ?? null;
}

export type PaymentValues = {
  kind: PaymentKind; period: string; branchCode: string; runId: string | null; employeeId: string | null; partnerCode: string | null;
  reasonCode: string; payDate: string; amount: number; note: string; docNo: string;
};

/** Thêm phiếu, trả id + docKey (nhan-su:pay:<loại>:<id>). Trạng thái sổ ghi sau khi Kernel nhận (setLedgerStatus). */
export async function insertPayment(tx: Tx, tenantId: string, v: PaymentValues, actor: string): Promise<{ id: string; docKey: string }> {
  const id = (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_payments (tenant_id, kind, period, branch_code, run_id, employee_id, partner_code, reason_code, pay_date,
      amount, note, doc_key, doc_no, ledger_status, created_by, updated_by)
    VALUES (${tenantId}, ${v.kind}, ${v.period}, ${v.branchCode}, ${v.runId}::bigint, ${v.employeeId}::bigint, ${v.partnerCode}, ${v.reasonCode},
      ${v.payDate}::date, ${v.amount}, ${v.note}, ${`nhan-su:pay:new:${tenantId}:${v.kind}:${Date.now()}:${Math.random().toString(36).slice(2)}`}, ${v.docNo}, 'new', ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  const docKey = `nhan-su:pay:${v.kind}:${id}`;
  await sql`UPDATE mod_nhan_su.payroll_payments SET doc_key = ${docKey}, doc_no = ${`${v.docNo}-${id}`.slice(0, 64)} WHERE id = ${id}::bigint`.execute(tx);
  return { id, docKey };
}

export async function setLedgerStatus(tx: Tx, id: string, ledgerStatus: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.payroll_payments SET ledger_status = ${ledgerStatus} WHERE id = ${id}::bigint`.execute(tx);
}

export async function cancelPayment(tx: Tx, id: string, reason: string, ledgerStatus: string, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.payroll_payments SET status = 'cancelled', cancelled_reason = ${reason}, ledger_status = ${ledgerStatus}, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND status = 'active'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Số phiếu chi / nộp còn hiệu lực của bảng lương (bỏ ghi sổ bảng bị chặn khi > 0). */
export async function activePaymentCount(tx: Tx, runId: string): Promise<number> {
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.payroll_payments WHERE run_id = ${runId}::bigint AND status = 'active' AND kind <> 'advance'`.execute(tx)).rows[0]!.n;
}

/** Tổng tạm ứng còn hiệu lực theo nhân viên trong kỳ × chi nhánh (trừ vào lương). */
export async function advancesOf(tx: Tx, period: string, branchCode: string): Promise<Map<string, number>> {
  const rows = (await sql<{ employee_id: string; total: string }>`
    SELECT employee_id::text, sum(amount)::text AS total FROM mod_nhan_su.payroll_payments
     WHERE kind = 'advance' AND status = 'active' AND period = ${period} AND branch_code = ${branchCode} GROUP BY employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, Number(r.total)]));
}

/** Đã chi / đã nộp theo loại (và nhân viên với chi lương) của một bảng lương. */
export async function paidOfRun(tx: Tx, runId: string): Promise<{ kind: PaymentKind; employee_id: string | null; total: number }[]> {
  return (await sql<{ kind: PaymentKind; employee_id: string | null; total: string }>`
    SELECT kind, employee_id::text, sum(amount)::text AS total FROM mod_nhan_su.payroll_payments
     WHERE run_id = ${runId}::bigint AND status = 'active' AND kind <> 'advance' GROUP BY kind, employee_id`.execute(tx)).rows
    .map((r) => ({ kind: r.kind, employee_id: r.employee_id, total: Number(r.total) }));
}

export async function partnerExists(tx: Tx, code: string): Promise<boolean> {
  return !!(await sql`SELECT 1 FROM bizcity_read.partners WHERE code = ${code} AND is_active`.execute(tx)).rows[0];
}

/** Chi nhánh của phiếu cho `branchOf`. */
export async function branchOfPayment(tx: Tx, id: string): Promise<string | undefined> {
  return (await getPayment(tx, id))?.branch_code;
}
