/**
 * Đọc / ghi CSDL cho đợt thưởng và trích trước (PHASE-044 B8): bảng mod_nhan_su.bonus_accruals, lương cơ bản từng tháng cho gợi ý lương 13,
 * số đã trích / đã hoàn nhập theo chi nhánh × loại × năm. Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-12-11 01:40 PM khanhtd] PHASE-044 — B8 (S044-10): kho trích trước 335, lương cơ bản theo tháng, nhân viên của đợt thưởng (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { BonusKind } from './domain/thuong.js';
import type { ContractKind } from './domain/rules.js';
import type { Tx } from './store.js';

export type AccrualRow = {
  id: string; period: string; branch_code: string; bonus_kind: Exclude<BonusKind, 'other'>; accrual_year: number; amount: string; basis: string;
  reason_code: string; doc_key: string; doc_no: string; ledger_status: string; status: 'active' | 'cancelled'; cancelled_reason: string | null;
  created_by: string; created_at: Date;
};
const COLS = sql`id::text, period, branch_code, bonus_kind, accrual_year, amount::text, basis, reason_code, doc_key, doc_no, ledger_status, status,
  cancelled_reason, created_by, created_at`;

export const toAccrual = (r: AccrualRow) => ({
  id: r.id, period: r.period, branchCode: r.branch_code, bonusKind: r.bonus_kind, accrualYear: r.accrual_year, amount: Number(r.amount), basis: r.basis,
  reasonCode: r.reason_code, docKey: r.doc_key, docNo: r.doc_no, ledgerStatus: r.ledger_status, status: r.status, cancelledReason: r.cancelled_reason,
  createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(),
});

export async function listAccruals(tx: Tx, f: { year?: number; branches: readonly string[] | null; all?: boolean }): Promise<AccrualRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<AccrualRow>`
    SELECT ${COLS} FROM mod_nhan_su.bonus_accruals
     WHERE ${f.branches ? sql`branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.year ? sql`accrual_year = ${f.year}` : sql`true`}
       AND ${f.all ? sql`true` : sql`status = 'active'`}
     ORDER BY period DESC, branch_code, bonus_kind LIMIT 1000`.execute(tx)).rows;
}

export async function getAccrual(tx: Tx, id: string, lock = false): Promise<AccrualRow | null> {
  return (await sql<AccrualRow>`SELECT ${COLS} FROM mod_nhan_su.bonus_accruals WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function activeAccrual(tx: Tx, period: string, branchCode: string, kind: string): Promise<AccrualRow | null> {
  return (await sql<AccrualRow>`
    SELECT ${COLS} FROM mod_nhan_su.bonus_accruals
     WHERE period = ${period} AND branch_code = ${branchCode} AND bonus_kind = ${kind} AND status = 'active'`.execute(tx)).rows[0] ?? null;
}

export type AccrualValues = {
  period: string; branchCode: string; bonusKind: string; accrualYear: number; amount: number; basis: string; reasonCode: string;
  docKey: string; docNo: string; ledgerStatus: string;
};

/** Thêm phiếu trích trước. Gọi trước khi gửi sổ (doc_key đặt theo id) — xem `setAccrualDoc`. */
export async function insertAccrual(tx: Tx, tenantId: string, v: Omit<AccrualValues, 'docKey' | 'docNo' | 'ledgerStatus'>, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.bonus_accruals (tenant_id, period, branch_code, bonus_kind, accrual_year, amount, basis, reason_code, doc_key, doc_no,
      ledger_status, created_by, updated_by)
    VALUES (${tenantId}, ${v.period}, ${v.branchCode}, ${v.bonusKind}, ${v.accrualYear}, ${v.amount}, ${v.basis}, ${v.reasonCode},
      'pending:' || gen_random_uuid()::text, '', 'pending', ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function setAccrualDoc(tx: Tx, id: string, docKey: string, docNo: string, ledgerStatus: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.bonus_accruals SET doc_key = ${docKey}, doc_no = ${docNo}, ledger_status = ${ledgerStatus} WHERE id = ${id}::bigint`.execute(tx);
}

export async function cancelAccrual(tx: Tx, id: string, reason: string, ledgerStatus: string, actor: string): Promise<void> {
  await sql`
    UPDATE mod_nhan_su.bonus_accruals SET status = 'cancelled', cancelled_reason = ${reason}, ledger_status = ${ledgerStatus}, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND status = 'active'`.execute(tx);
}

/** Đã trích (phiếu còn hiệu lực) và đã hoàn nhập (đợt thưởng đã ghi sổ / đã chi, trừ đợt `exceptRunId`) của chi nhánh × loại × năm. */
export async function accrualBalance(tx: Tx, branchCode: string, kind: string, year: number, exceptRunId: string | null) {
  const r = (await sql<{ accrued: string; released: string }>`
    SELECT (SELECT COALESCE(sum(amount), 0) FROM mod_nhan_su.bonus_accruals
             WHERE branch_code = ${branchCode} AND bonus_kind = ${kind} AND accrual_year = ${year} AND status = 'active')::text AS accrued,
           (SELECT COALESCE(sum(release_amount), 0) FROM mod_nhan_su.payroll_runs
             WHERE kind = 'bonus' AND branch_code = ${branchCode} AND bonus_kind = ${kind} AND accrual_year = ${year} AND status IN ('posted', 'paid')
               AND ${exceptRunId ? sql`id <> ${exceptRunId}::bigint` : sql`true`})::text AS released`.execute(tx)).rows[0]!;
  return { accrued: Number(r.accrued), released: Number(r.released) };
}

/** Có đợt thưởng đã ghi sổ hoàn nhập năm đó chưa (huỷ phiếu trích trước khi đã hoàn nhập thì 335 âm). */
export async function releasedRuns(tx: Tx, branchCode: string, kind: string, year: number): Promise<number> {
  return (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_nhan_su.payroll_runs
     WHERE kind = 'bonus' AND branch_code = ${branchCode} AND bonus_kind = ${kind} AND accrual_year = ${year} AND status IN ('posted', 'paid')
       AND release_amount > 0`.execute(tx)).rows[0]!.n;
}

/**
 * Nhân viên có thể vào đợt thưởng: hồ sơ của chi nhánh (kể cả đã nghỉ việc — lương 13 trả sau khi nghỉ), có hợp đồng đã duyệt giao với
 * khoảng [from, to]. Lấy hợp đồng bắt đầu muộn nhất trong khoảng (dòng bảng cần một hợp đồng).
 */
export async function bonusStaff(tx: Tx, branchCode: string, from: string, to: string) {
  return (await sql<{
    employee_id: string; code: string; full_name: string; wage_region: number; tax_resident: boolean; contract_id: string; contract_no: string;
    contract_start: string; contract_end: string | null; salary_type: 'gross' | 'net'; contract_kind: ContractKind;
  }>`
    SELECT * FROM (
      SELECT DISTINCT ON (e.id) e.id::text AS employee_id, e.code, e.full_name, e.wage_region, e.tax_resident, c.id::text AS contract_id, c.contract_no,
             c.start_date::text AS contract_start, c.end_date::text AS contract_end, c.salary_type, c.kind AS contract_kind -- F1 (R35)
        FROM mod_nhan_su.employees e JOIN mod_nhan_su.contracts c ON c.employee_id = e.id
       WHERE e.branch_code = ${branchCode} AND c.status IN ('running', 'terminated')
         AND c.start_date <= ${to}::date AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= ${from}::date
       ORDER BY e.id, c.start_date DESC, c.id DESC) s
     ORDER BY code`.execute(tx)).rows;
}

/** Lương cơ bản theo hợp đồng còn hiệu lực ở NGÀY CUỐI mỗi tháng của năm (tháng không có hợp đồng thì không có dòng). */
export async function monthlyBase(tx: Tx, employeeIds: string[], year: number): Promise<Map<string, { month: number; base: number }[]>> {
  if (!employeeIds.length) return new Map();
  const rows = (await sql<{ employee_id: string; month: number; base: string }>`
    SELECT DISTINCT ON (c.employee_id, m.d) c.employee_id::text, extract(month FROM m.d)::int AS month, c.base_salary::text AS base
      FROM generate_series(make_date(${year}, 1, 1), make_date(${year}, 12, 1), interval '1 month') AS g(m0)
      CROSS JOIN LATERAL (SELECT (date_trunc('month', g.m0) + interval '1 month - 1 day')::date AS d) m
      JOIN mod_nhan_su.contracts c ON c.employee_id = ANY(${employeeIds}::bigint[]) AND c.status IN ('running', 'terminated')
       AND c.start_date <= m.d AND COALESCE(c.ended_on, c.end_date, '9999-12-31'::date) >= m.d
     ORDER BY c.employee_id, m.d, c.start_date DESC, c.id DESC`.execute(tx)).rows;
  const out = new Map<string, { month: number; base: number }[]>();
  for (const r of rows) out.set(r.employee_id, [...(out.get(r.employee_id) ?? []), { month: r.month, base: Number(r.base) }]);
  return out;
}
