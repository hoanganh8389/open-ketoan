/**
 * Đọc / ghi lệnh chi lương và bảng kê (mod_nhan_su.payroll_orders, payroll_order_lines — PHASE-044 G02). Chạy trong ctx.data.module.
 */
// [2026-12-16 01:50 PM khanhtd] PHASE-044 — G02 (S044-15): kho dữ liệu lệnh chi lương (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { PayMethod } from './store-chi.js';
import type { Tx } from './store.js';

export type OrderStatus = 'draft' | 'submitted' | 'approved' | 'transferred' | 'bounced' | 'cancelled';

export type OrderRow = {
  id: string; run_id: string; period: string; branch_code: string; doc_no: string; pay_date: string; reason_code: string;
  cash_reason_code: string | null; note: string; status: OrderStatus; created_by: string; created_at: Date;
  submitted_by: string | null; submitted_at: Date | null; approved1_by: string | null; approved1_at: Date | null;
  approved_by: string | null; approved_at: Date | null; returned_reason: string | null; transferred_by: string | null;
  transferred_at: Date | null; cancelled_reason: string | null; row_version: number; total: string; line_count: number;
  bounced_on: string | null; bounced_reason: string | null; bounced_by: string | null; bounced_at: Date | null;
  split_from: string | null; split_from_no: string | null; retry_of: string | null; retry_of_no: string | null;
};
const COLS = sql`o.id::text, o.run_id::text, o.period, o.branch_code, o.doc_no, o.pay_date::text, o.reason_code, o.cash_reason_code, o.note,
  o.status, o.created_by, o.created_at, o.submitted_by, o.submitted_at, o.approved1_by, o.approved1_at, o.approved_by, o.approved_at,
  o.returned_reason, o.transferred_by, o.transferred_at, o.cancelled_reason, o.row_version,
  o.bounced_on::text, o.bounced_reason, o.bounced_by, o.bounced_at, o.split_from::text, o.retry_of::text,
  (SELECT x.doc_no FROM mod_nhan_su.payroll_orders x WHERE x.id = o.split_from) AS split_from_no,
  (SELECT x.doc_no FROM mod_nhan_su.payroll_orders x WHERE x.id = o.retry_of) AS retry_of_no,
  (SELECT COALESCE(sum(l.amount), 0)::text FROM mod_nhan_su.payroll_order_lines l WHERE l.order_id = o.id) AS total,
  (SELECT count(*)::int FROM mod_nhan_su.payroll_order_lines l WHERE l.order_id = o.id) AS line_count`;

export type OrderLineRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; amount: string; method: PayMethod;
  cash_note: string | null; bank_account: string | null; bank_name: string | null; payment_id: string | null;
};

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export const toOrderLine = (r: OrderLineRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, amount: Number(r.amount),
  method: r.method, cashNote: r.cash_note, bankAccount: r.bank_account, bankName: r.bank_name, paymentId: r.payment_id,
});

/** Lệnh chi cho API; `state` = trạng thái của luồng (approved1 suy từ submitted + approved1_by), `stateLabel` lấy ở YAML (truyền vào). */
export const toOrder = (r: OrderRow, label: (s: string) => string) => {
  const state = stateOf(r);
  return {
    id: r.id, runId: r.run_id, period: r.period, branchCode: r.branch_code, docNo: r.doc_no, payDate: r.pay_date, reasonCode: r.reason_code,
    cashReasonCode: r.cash_reason_code, note: r.note, status: r.status, state, stateLabel: label(state), total: Number(r.total), lineCount: r.line_count,
    createdBy: r.created_by, createdAt: iso(r.created_at), submittedBy: r.submitted_by, submittedAt: iso(r.submitted_at),
    approved1By: r.approved1_by, approved1At: iso(r.approved1_at), approvedBy: r.approved_by, approvedAt: iso(r.approved_at),
    returnedReason: r.returned_reason, transferredBy: r.transferred_by, transferredAt: iso(r.transferred_at), cancelledReason: r.cancelled_reason,
    bouncedOn: r.bounced_on, bouncedReason: r.bounced_reason, bouncedBy: r.bounced_by, bouncedAt: iso(r.bounced_at),
    splitFrom: r.split_from, splitFromNo: r.split_from_no, retryOf: r.retry_of, retryOfNo: r.retry_of_no,
    version: r.row_version,
  };
};

/** Trạng thái của luồng: CSDL không có approved1 — lệnh chờ duyệt đã có người duyệt cấp 1 là "chờ duyệt cấp 2". */
export const stateOf = (r: Pick<OrderRow, 'status' | 'approved1_by'>) => (r.status === 'submitted' && r.approved1_by ? 'approved1' : r.status);

export async function getOrder(tx: Tx, id: string, lock = false): Promise<OrderRow | null> {
  return (await sql<OrderRow>`SELECT ${COLS} FROM mod_nhan_su.payroll_orders o WHERE o.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF o` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Lệnh chưa chuyển / chưa huỷ của bảng lương (mỗi bảng tối đa một). */
export async function openOrderOf(tx: Tx, runId: string): Promise<OrderRow | null> {
  return (await sql<OrderRow>`
    SELECT ${COLS} FROM mod_nhan_su.payroll_orders o
     WHERE o.run_id = ${runId}::bigint AND o.status IN ('draft', 'submitted', 'approved')`.execute(tx)).rows[0] ?? null;
}

export async function listOrders(tx: Tx, f: { branches: readonly string[] | null; period?: string; status?: OrderStatus; runId?: string }): Promise<OrderRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<OrderRow>`
    SELECT ${COLS} FROM mod_nhan_su.payroll_orders o
     WHERE ${f.branches ? sql`o.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.period ? sql`o.period = ${f.period}` : sql`true`}
       AND ${f.status ? sql`o.status = ${f.status}` : sql`true`}
       AND ${f.runId ? sql`o.run_id = ${f.runId}::bigint` : sql`true`}
     ORDER BY o.created_at DESC, o.id DESC LIMIT 500`.execute(tx)).rows;
}

export async function orderLines(tx: Tx, orderId: string): Promise<OrderLineRow[]> {
  return (await sql<OrderLineRow>`
    SELECT l.id::text, l.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, l.amount::text, l.method, l.cash_note,
           l.bank_account, l.bank_name, l.payment_id::text
      FROM mod_nhan_su.payroll_order_lines l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.order_id = ${orderId}::bigint ORDER BY e.code`.execute(tx)).rows;
}

export type OrderHead = { payDate: string; reasonCode: string; cashReasonCode: string | null; note: string };
export type OrderLineValues = { employeeId: string; amount: number; method: PayMethod; cashNote: string | null; bankAccount: string | null; bankName: string | null };

export async function insertOrder(tx: Tx, tenantId: string, run: { id: string; period: string; branch_code: string }, h: OrderHead, actor: string, retryOf: string | null = null): Promise<string> {
  const id = (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_orders (tenant_id, run_id, period, branch_code, doc_no, pay_date, reason_code, cash_reason_code, note, retry_of, created_by, updated_by)
    VALUES (${tenantId}, ${run.id}::bigint, ${run.period}, ${run.branch_code}, ${`LC-${run.period}-${run.branch_code}`}, ${h.payDate}::date, ${h.reasonCode},
      ${h.cashReasonCode}, ${h.note}, ${retryOf}::bigint, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  await sql`UPDATE mod_nhan_su.payroll_orders SET doc_no = left(doc_no || '-' || id::text, 64) WHERE id = ${id}::bigint`.execute(tx);
  return id;
}

export async function updateHead(tx: Tx, id: string, version: number, h: OrderHead, actor: string): Promise<boolean> {
  const r = await sql`
    UPDATE mod_nhan_su.payroll_orders SET pay_date = ${h.payDate}::date, reason_code = ${h.reasonCode}, cash_reason_code = ${h.cashReasonCode},
           note = ${h.note}, updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

/** Thay toàn bộ bảng kê của lệnh nháp (lệnh chưa sinh phiếu nên xoá dòng cũ được — dòng chưa chạm sổ). */
export async function replaceLines(tx: Tx, tenantId: string, orderId: string, lines: readonly OrderLineValues[]): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.payroll_order_lines WHERE order_id = ${orderId}::bigint AND payment_id IS NULL`.execute(tx);
  for (const l of lines) {
    await sql`
      INSERT INTO mod_nhan_su.payroll_order_lines (tenant_id, order_id, employee_id, amount, method, cash_note, bank_account, bank_name)
      VALUES (${tenantId}, ${orderId}::bigint, ${l.employeeId}::bigint, ${l.amount}, ${l.method}, ${l.cashNote}, ${l.bankAccount}, ${l.bankName})`.execute(tx);
  }
}

export type OrderPatch = Partial<{
  status: OrderStatus; submitted_by: string | null; submitted_at: 'now' | null; approved1_by: string | null; approved1_at: 'now' | null;
  approved_by: string | null; approved_at: 'now' | null; returned_reason: string | null; transferred_by: string | null; transferred_at: 'now' | null;
  cancelled_reason: string | null; bounced_on: string | null; bounced_reason: string | null; bounced_by: string | null; bounced_at: 'now' | null;
}>;

const TIME_COLS = new Set(['submitted_at', 'approved1_at', 'approved_at', 'transferred_at', 'bounced_at']);

/** Đổi trạng thái / cột duyệt có khoá phiên bản; false = lệnh vừa bị người khác đổi. */
export async function setOrder(tx: Tx, id: string, version: number, from: readonly OrderStatus[], patch: OrderPatch, actor: string): Promise<boolean> {
  const sets = Object.entries(patch).map(([k, v]) => (TIME_COLS.has(k) && v === 'now' ? sql`${sql.ref(k)} = now()` : sql`${sql.ref(k)} = ${v}`));
  const r = await sql`
    UPDATE mod_nhan_su.payroll_orders SET ${sql.join(sets)}, updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ANY(${[...from]})`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

export async function linkPayment(tx: Tx, lineId: string, paymentId: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.payroll_order_lines SET payment_id = ${paymentId}::bigint WHERE id = ${lineId}::bigint`.execute(tx);
}

/** Chi nhánh của lệnh cho `branchOf`. */
export async function branchOfOrder(tx: Tx, id: string): Promise<string | undefined> {
  return (await getOrder(tx, id))?.branch_code;
}

// [2026-12-17 01:57 PM khanhtd] PHASE-044 — G13 / NT-NS-004: lệnh của phiếu chi; lệnh bị trả về mà bảng chưa chi lại xong (lương treo) (đóng góp)

/** Lệnh chi (chưa huỷ) mà phiếu chi lương này sinh ra — phiếu của lệnh không huỷ lẻ. */
export async function orderOfPayment(tx: Tx, paymentId: string): Promise<{ id: string; doc_no: string } | null> {
  return (await sql<{ id: string; doc_no: string }>`
    SELECT o.id::text, o.doc_no FROM mod_nhan_su.payroll_order_lines l JOIN mod_nhan_su.payroll_orders o ON o.id = l.order_id
     WHERE l.payment_id = ${paymentId}::bigint AND o.status = 'transferred'`.execute(tx)).rows[0] ?? null;
}

/**
 * Tách lệnh đã chuyển khi ngân hàng chỉ trả về một số người: các dòng đó sang lệnh mới ở trạng thái "ngân hàng trả về" (chép đầu lệnh, người lập,
 * người duyệt, người chuyển); lệnh gốc giữ các dòng chuyển được. Trả id lệnh mới.
 */
// [2026-12-21 07:54 PM khanhtd] PHASE-044 — G13 / NT-NS-004: tách lệnh chuyển được / không chuyển được, chi lại trên lệnh không chuyển được (kế toán trả lời 21/12) (đóng góp)
export async function splitBounced(tx: Tx, orderId: string, employeeIds: readonly string[], b: { on: string; reason: string }, actor: string): Promise<string> {
  const id = (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.payroll_orders (tenant_id, run_id, period, branch_code, doc_no, pay_date, reason_code, cash_reason_code, note, status, created_by, created_at,
           submitted_by, submitted_at, approved1_by, approved1_at, approved_by, approved_at, transferred_by, transferred_at,
           bounced_on, bounced_reason, bounced_by, bounced_at, split_from, retry_of, updated_by)
    SELECT tenant_id, run_id, period, branch_code, 'LC-' || period || '-' || branch_code, pay_date, reason_code, cash_reason_code, note, 'bounced', created_by, created_at,
           submitted_by, submitted_at, approved1_by, approved1_at, approved_by, approved_at, transferred_by, transferred_at,
           ${b.on}::date, ${b.reason}, ${actor}, now(), id, retry_of, ${actor}
      FROM mod_nhan_su.payroll_orders WHERE id = ${orderId}::bigint
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  await sql`UPDATE mod_nhan_su.payroll_orders SET doc_no = left(doc_no || '-' || id::text, 64) WHERE id = ${id}::bigint`.execute(tx);
  await sql`UPDATE mod_nhan_su.payroll_order_lines SET order_id = ${id}::bigint WHERE order_id = ${orderId}::bigint AND employee_id = ANY(${employeeIds.map(Number)}::bigint[])`.execute(tx);
  await sql`UPDATE mod_nhan_su.payroll_orders SET row_version = row_version + 1, updated_by = ${actor}, updated_at = now() WHERE id = ${orderId}::bigint`.execute(tx);
  return id;
}

/** Lệnh ngân hàng trả về còn người chưa được chi lại từ lúc trả về (lương treo), theo phạm vi chi nhánh. */
export async function bouncedOpen(tx: Tx, branches: readonly string[] | null): Promise<OrderRow[]> {
  if (branches && !branches.length) return [];
  return (await sql<OrderRow>`
    SELECT ${COLS} FROM mod_nhan_su.payroll_orders o JOIN mod_nhan_su.payroll_runs r ON r.id = o.run_id
     WHERE o.status = 'bounced' AND r.status = 'posted'
       AND EXISTS (SELECT 1 FROM mod_nhan_su.payroll_order_lines l WHERE l.order_id = o.id
                    AND NOT EXISTS (SELECT 1 FROM mod_nhan_su.payroll_payments p WHERE p.run_id = o.run_id AND p.employee_id = l.employee_id
                                     AND p.kind = 'salary' AND p.status = 'active' AND p.created_at > o.bounced_at))
       AND ${branches ? sql`o.branch_code = ANY(${[...branches]})` : sql`true`}
     ORDER BY o.bounced_on, o.id`.execute(tx)).rows;
}
