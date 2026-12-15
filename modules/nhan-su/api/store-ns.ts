/**
 * Truy cập CSDL của quỹ lương năng suất (PHASE-044 B11). Mọi câu SQL chạy trong ctx.data.module (vai trò mod_nhan_su_owner, RLS theo đơn vị).
 */
// [2026-12-14 04:50 PM khanhtd] PHASE-044 — B11 (S044-13): bảng productivity_funds / productivity_fund_lines, số chia đã duyệt cho bảng lương (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { FundStatus, ProdLine, ProdRole } from './domain/nang-suat.js';
import type { Tx } from './store.js';

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export type FundRow = {
  id: string; period: string; branch_code: string; revenue: string; target: string; rate_pct: string; threshold_pct: string; cap_pct: string;
  shrink_adj_pct: string; mystery_adj_pct: string; source: string; attainment_pct: string; fund: string; total_weight: string; status: FundStatus;
  note: string; cancelled_reason: string | null; row_version: number; approved_by: string | null; approved_at: Date | null;
  created_by: string; created_at: Date; updated_by: string; updated_at: Date; line_count: number;
};
const COLS = sql`f.id::text, f.period, f.branch_code, f.revenue::text, f.target::text, f.rate_pct::text, f.threshold_pct::text, f.cap_pct::text,
  f.shrink_adj_pct::text, f.mystery_adj_pct::text, f.source, f.attainment_pct::text, f.fund::text, f.total_weight::text, f.status, f.note,
  f.cancelled_reason, f.row_version, f.approved_by, f.approved_at, f.created_by, f.created_at, f.updated_by, f.updated_at,
  (SELECT count(*)::int FROM mod_nhan_su.productivity_fund_lines l WHERE l.fund_id = f.id) AS line_count`;

export const toFund = (r: FundRow) => ({
  id: r.id, period: r.period, branchCode: r.branch_code, revenue: Number(r.revenue), target: Number(r.target), ratePct: Number(r.rate_pct),
  thresholdPct: Number(r.threshold_pct), capPct: Number(r.cap_pct), shrinkAdjPct: Number(r.shrink_adj_pct), mysteryAdjPct: Number(r.mystery_adj_pct),
  source: r.source, attainmentPct: Number(r.attainment_pct), fund: Number(r.fund), totalWeight: Number(r.total_weight), status: r.status, note: r.note,
  cancelledReason: r.cancelled_reason, version: r.row_version, approvedBy: r.approved_by, approvedAt: iso(r.approved_at), createdBy: r.created_by,
  createdAt: iso(r.created_at), updatedBy: r.updated_by, updatedAt: iso(r.updated_at), lineCount: r.line_count,
});

export async function listFunds(tx: Tx, f: { period?: string; branches: readonly string[] | null; status?: FundStatus }): Promise<FundRow[]> {
  if (f.branches && !f.branches.length) return [];
  return (await sql<FundRow>`
    SELECT ${COLS} FROM mod_nhan_su.productivity_funds f
     WHERE ${f.branches ? sql`f.branch_code = ANY(${[...f.branches]})` : sql`true`}
       AND ${f.period ? sql`f.period = ${f.period}` : sql`true`}
       AND ${f.status ? sql`f.status = ${f.status}` : sql`true`}
     ORDER BY f.period DESC, f.branch_code, f.id DESC LIMIT 500`.execute(tx)).rows;
}

export async function getFund(tx: Tx, id: string, lock = false): Promise<FundRow | null> {
  if (lock) await sql`SELECT 1 FROM mod_nhan_su.productivity_funds WHERE id = ${id}::bigint FOR UPDATE`.execute(tx);
  return (await sql<FundRow>`SELECT ${COLS} FROM mod_nhan_su.productivity_funds f WHERE f.id = ${id}::bigint`.execute(tx)).rows[0] ?? null;
}

export async function branchOfFund(tx: Tx, id: string): Promise<string | undefined> {
  return (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_nhan_su.productivity_funds WHERE id = ${id}::bigint`.execute(tx)).rows[0]?.branch_code;
}

export async function openFund(tx: Tx, period: string, branchCode: string): Promise<{ id: string; status: FundStatus } | null> {
  return (await sql<{ id: string; status: FundStatus }>`
    SELECT id::text, status FROM mod_nhan_su.productivity_funds WHERE period = ${period} AND branch_code = ${branchCode} AND status <> 'cancelled'
     LIMIT 1`.execute(tx)).rows[0] ?? null;
}

export type FundValues = {
  revenue: number; target: number; ratePct: number; thresholdPct: number; capPct: number; shrinkAdjPct: number; mysteryAdjPct: number; source: string;
  attainmentPct: number; fund: number; totalWeight: number; note: string;
};

export async function insertFund(tx: Tx, tenantId: string, period: string, branchCode: string, v: FundValues, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.productivity_funds (tenant_id, period, branch_code, revenue, target, rate_pct, threshold_pct, cap_pct, shrink_adj_pct,
      mystery_adj_pct, source, attainment_pct, fund, total_weight, note, created_by, updated_by)
    VALUES (${tenantId}, ${period}, ${branchCode}, ${v.revenue}, ${v.target}, ${v.ratePct}, ${v.thresholdPct}, ${v.capPct}, ${v.shrinkAdjPct},
      ${v.mysteryAdjPct}, ${v.source}, ${v.attainmentPct}, ${v.fund}, ${v.totalWeight}, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

export async function updateFund(tx: Tx, id: string, version: number, v: FundValues, actor: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.productivity_funds SET revenue = ${v.revenue}, target = ${v.target}, rate_pct = ${v.ratePct}, threshold_pct = ${v.thresholdPct},
      cap_pct = ${v.capPct}, shrink_adj_pct = ${v.shrinkAdjPct}, mystery_adj_pct = ${v.mysteryAdjPct}, source = ${v.source},
      attainment_pct = ${v.attainmentPct}, fund = ${v.fund}, total_weight = ${v.totalWeight}, note = ${v.note},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = 'draft'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Đổi trạng thái: duyệt ghi người duyệt; về nháp / huỷ xoá người duyệt, ghi lý do. */
export async function setFundStatus(tx: Tx, id: string, version: number, from: FundStatus, to: FundStatus, actor: string, reason?: string): Promise<number> {
  const r = await sql`
    UPDATE mod_nhan_su.productivity_funds SET status = ${to},
      approved_by = ${to === 'approved' ? actor : null}, approved_at = ${to === 'approved' ? sql`now()` : null},
      cancelled_reason = ${reason ?? sql`cancelled_reason`},
      row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
     WHERE id = ${id}::bigint AND row_version = ${version} AND status = ${from}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export type FundLineRow = {
  employee_id: string; employee_code: string; employee_name: string; home_branch: string; role: ProdRole; coef: string; work_days: string;
  support_hours: string; weight: string; amount: string; note: string;
};
export async function fundLines(tx: Tx, fundId: string): Promise<FundLineRow[]> {
  return (await sql<FundLineRow>`
    SELECT l.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, e.branch_code AS home_branch, l.role, l.coef::text,
           l.work_days::text, l.support_hours::text, l.weight::text, l.amount::text, l.note
      FROM mod_nhan_su.productivity_fund_lines l JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE l.fund_id = ${fundId}::bigint ORDER BY (e.branch_code <> (SELECT branch_code FROM mod_nhan_su.productivity_funds WHERE id = ${fundId}::bigint)), e.code`.execute(tx)).rows;
}

export async function replaceFundLines(tx: Tx, tenantId: string, fundId: string, lines: ProdLine[]): Promise<void> {
  await sql`DELETE FROM mod_nhan_su.productivity_fund_lines WHERE fund_id = ${fundId}::bigint`.execute(tx);
  for (const l of lines) {
    await sql`
      INSERT INTO mod_nhan_su.productivity_fund_lines (tenant_id, fund_id, employee_id, role, coef, work_days, support_hours, weight, amount, note)
      VALUES (${tenantId}, ${fundId}::bigint, ${l.employeeId}::bigint, ${l.role}, ${l.coef}, ${l.workDays}, ${l.supportHours}, ${l.weight}, ${l.amount},
        ${(l.note ?? '').trim()})`.execute(tx);
  }
}

/** Nhân viên tồn tại, đang dùng — chi nhánh gốc để biết ai là người hỗ trợ. */
export async function employeesByIds(tx: Tx, ids: string[]): Promise<Map<string, { code: string; full_name: string; branch_code: string; is_active: boolean }>> {
  if (!ids.length) return new Map();
  const rows = (await sql<{ id: string; code: string; full_name: string; branch_code: string; is_active: boolean }>`
    SELECT id::text, code, full_name, branch_code, is_active FROM mod_nhan_su.employees WHERE id = ANY(${ids.map(Number)}::bigint[])`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.id, r]));
}

/** Chức danh của nhân viên ở quỹ gần nhất trước đó (gợi ý khi lập quỹ mới). */
export async function lastRoles(tx: Tx, ids: string[], period: string): Promise<Map<string, ProdRole>> {
  if (!ids.length) return new Map();
  const rows = (await sql<{ employee_id: string; role: ProdRole }>`
    SELECT DISTINCT ON (l.employee_id) l.employee_id::text, l.role
      FROM mod_nhan_su.productivity_fund_lines l JOIN mod_nhan_su.productivity_funds f ON f.id = l.fund_id
     WHERE l.employee_id = ANY(${ids.map(Number)}::bigint[]) AND f.status <> 'cancelled' AND f.period < ${period}
     ORDER BY l.employee_id, f.period DESC`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, r.role]));
}

/** Lương năng suất đã duyệt của kỳ theo nhân viên (cộng mọi cửa hàng nhân viên được chia) — đầu vào khoản NANG_SUAT_CH của bảng lương. */
export async function approvedProdPay(tx: Tx, period: string, employeeIds: string[]): Promise<Map<string, { amount: number; branches: string[] }>> {
  if (!employeeIds.length) return new Map();
  const rows = (await sql<{ employee_id: string; amount: string; branches: string[] }>`
    SELECT l.employee_id::text, sum(l.amount)::text AS amount, array_agg(DISTINCT f.branch_code ORDER BY f.branch_code) AS branches
      FROM mod_nhan_su.productivity_fund_lines l JOIN mod_nhan_su.productivity_funds f ON f.id = l.fund_id
     WHERE f.period = ${period} AND f.status = 'approved' AND l.employee_id = ANY(${employeeIds.map(Number)}::bigint[]) AND l.amount > 0
     GROUP BY l.employee_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.employee_id, { amount: Number(r.amount), branches: r.branches }]));
}

/** Bảng lương tháng chưa huỷ đã qua nháp có dòng của các nhân viên trong kỳ — duyệt / bỏ duyệt quỹ không được đổi số của bảng đó. */
export async function lockedSalaryRuns(tx: Tx, period: string, employeeIds: string[]): Promise<{ id: string; branch_code: string; status: string }[]> {
  if (!employeeIds.length) return [];
  return (await sql<{ id: string; branch_code: string; status: string }>`
    SELECT DISTINCT r.id::text, r.branch_code, r.status FROM mod_nhan_su.payroll_runs r JOIN mod_nhan_su.payroll_lines l ON l.run_id = r.id
     WHERE r.period = ${period} AND r.kind = 'salary' AND r.status NOT IN ('draft', 'cancelled') AND l.employee_id = ANY(${employeeIds.map(Number)}::bigint[])
     ORDER BY r.branch_code`.execute(tx)).rows;
}
