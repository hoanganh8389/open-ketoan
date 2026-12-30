/**
 * Truy cập CSDL cho yêu cầu tài khoản WordPress (POS) của hồ sơ (PHASE-044 B12 §9.4b). Chỉ SQL, không luật nghiệp vụ. Chạy trong ctx.data.module.
 * Bản băm mật khẩu tạm chỉ đọc ở `pendingRequests` (cầu nối kéo về) và bị xoá ở mọi lần yêu cầu rời trạng thái chờ.
 */
// [2026-12-24 01:30 PM khanhtd] PHASE-044 — B12 (S044-38): yêu cầu tài khoản POS — ghi, kéo, báo kết quả (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Tx, WpAccountState } from './store.js';

export type WpKind = 'sync' | 'reset' | 'lock';
export type WpRequestRow = {
  id: string; employee_id: string; kind: WpKind; email: string; full_name: string; wp_sub: string | null; pos_role: string | null;
  branch_codes: string[]; tenant_branches: string[]; pass_hash: string | null; status: 'pending' | 'done' | 'failed' | 'superseded';
  result_sub: string | null; existed: boolean; error_code: string | null; created_by: string; created_at: Date; done_at: Date | null;
};
const COLS = sql`id::text, employee_id::text, kind, email, full_name, wp_sub, pos_role, branch_codes, tenant_branches, pass_hash, status,
  result_sub, existed, error_code, created_by, created_at, done_at`;

/** Mã chi nhánh của đơn vị và cây đơn vị (mã → mã cha ở Cơ cấu tổ chức). */
export async function branchTree(tx: Tx): Promise<{ code: string; parent: string | null }[]> {
  return (await sql<{ code: string; parent: string | null }>`SELECT code, unit_parent_code AS parent FROM bizcity_read.branches WHERE is_active`.execute(tx)).rows;
}

/** Thay yêu cầu đang chờ của hồ sơ (nếu có) rồi ghi yêu cầu mới. Trả id yêu cầu mới. */
export async function queueRequest(tx: Tx, tenantId: string, v: {
  employeeId: string; kind: WpKind; email: string; fullName: string; wpSub: string | null; posRole: string | null;
  branchCodes: string[]; tenantBranches: string[]; passHash: string | null;
}, actor: string): Promise<string> {
  await sql`UPDATE mod_nhan_su.wp_account_requests SET status = 'superseded', pass_hash = NULL, done_at = now(), done_by = ${actor}
    WHERE employee_id = ${v.employeeId}::bigint AND status = 'pending'`.execute(tx);
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.wp_account_requests (tenant_id, employee_id, kind, email, full_name, wp_sub, pos_role, branch_codes, tenant_branches, pass_hash, created_by)
    VALUES (${tenantId}, ${v.employeeId}::bigint, ${v.kind}, ${v.email}, ${v.fullName}, ${v.wpSub}, ${v.posRole}, ${v.branchCodes}::text[], ${v.tenantBranches}::text[],
      ${v.passHash}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Đặt trạng thái tài khoản POS của hồ sơ (không đổi row_version: không phải người dùng sửa hồ sơ). */
export async function setWpState(tx: Tx, employeeId: string, state: WpAccountState, error: string | null): Promise<void> {
  await sql`UPDATE mod_nhan_su.employees SET wp_account_state = ${state}, wp_account_error = ${error} WHERE id = ${employeeId}::bigint`.execute(tx);
}

/** Yêu cầu đang chờ cho cầu nối (cũ trước), kèm bản băm mật khẩu tạm. */
export async function pendingRequests(tx: Tx, limit: number): Promise<WpRequestRow[]> {
  return (await sql<WpRequestRow>`SELECT ${COLS} FROM mod_nhan_su.wp_account_requests WHERE status = 'pending' ORDER BY wp_account_requests.id LIMIT ${limit}`.execute(tx)).rows;
}

export async function requestById(tx: Tx, id: string, lock = false): Promise<WpRequestRow | null> {
  return (await sql<WpRequestRow>`SELECT ${COLS} FROM mod_nhan_su.wp_account_requests WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Yêu cầu gần nhất của hồ sơ (không kèm bản băm) để màn hiện trạng thái. */
export async function lastRequestOf(tx: Tx, employeeId: string): Promise<Omit<WpRequestRow, 'pass_hash'> | null> {
  return (await sql<Omit<WpRequestRow, 'pass_hash'>>`SELECT id::text, employee_id::text, kind, email, full_name, wp_sub, pos_role, branch_codes, tenant_branches,
      status, result_sub, existed, error_code, created_by, created_at, done_at
    FROM mod_nhan_su.wp_account_requests WHERE employee_id = ${employeeId}::bigint ORDER BY wp_account_requests.id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;
}

/** Đóng yêu cầu đang chờ: xong / lỗi; xoá bản băm. Trả số dòng đổi (0 = đã đóng từ trước). */
export async function closeRequest(tx: Tx, id: string, v: { ok: boolean; resultSub: string | null; existed: boolean; errorCode: string | null }, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.wp_account_requests SET status = ${v.ok ? 'done' : 'failed'}, pass_hash = NULL, result_sub = ${v.resultSub},
      existed = ${v.existed}, error_code = ${v.errorCode}, done_at = now(), done_by = ${actor}
    WHERE id = ${id}::bigint AND status = 'pending'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}
