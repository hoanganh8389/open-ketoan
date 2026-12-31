/**
 * Truy cập CSDL cho chức vụ và tài khoản của hồ sơ (NT-NS-017). Chỉ SQL, không luật nghiệp vụ. Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: bảng positions; ghi chức vụ, nơi làm việc, tài khoản của hồ sơ (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { ScopeMode } from './domain/chuc-vu.js';
import type { AccountState, Tx } from './store.js';

export type PositionRow = {
  id: string; role_key: string; name: string; scope_level: string; scope_mode: ScopeMode; role_active: boolean; is_active: boolean; note: string;
  synced_at: Date | null; row_version: number; employees: number;
  pos_role: string; // [2026-12-24 01:20 PM khanhtd] PHASE-044 — B12: vai trò WordPress (POS) theo chức vụ (đóng góp)
};
const COLS = sql`p.id::text, p.role_key, p.name, p.scope_level, p.scope_mode, p.role_active, p.is_active, p.note, p.synced_at, p.row_version, p.pos_role,
  (SELECT count(*)::int FROM mod_nhan_su.employees e WHERE e.position_id = p.id AND e.is_active) AS employees`;

export const toPosition = (r: PositionRow) => ({
  id: r.id, roleKey: r.role_key, name: r.name, scopeLevel: r.scope_level, scopeMode: r.scope_mode, roleActive: r.role_active, isActive: r.is_active,
  posRole: r.pos_role, note: r.note, syncedAt: r.synced_at ? new Date(r.synced_at).toISOString() : null, rowVersion: r.row_version, employees: r.employees,
});

export async function listPositions(tx: Tx): Promise<PositionRow[]> {
  return (await sql<PositionRow>`SELECT ${COLS} FROM mod_nhan_su.positions p ORDER BY p.is_active DESC, p.name`.execute(tx)).rows;
}

export async function positionById(tx: Tx, id: string, lock = false): Promise<PositionRow | null> {
  return (await sql<PositionRow>`SELECT ${COLS} FROM mod_nhan_su.positions p WHERE p.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF p` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Thêm chức vụ mới từ vai trò, hoặc cập nhật tên / trạng thái vai của chức vụ đã có. Cấp và cách chọn đã khai giữ nguyên. Trả 'create' | 'update' | 'same'. */
export async function upsertFromRole(tx: Tx, tenantId: string, r: { key: string; label: string; isActive: boolean }, actor: string): Promise<'create' | 'update' | 'same'> {
  const cur = (await sql<{ id: string; name: string; role_active: boolean }>`
    SELECT id::text, name, role_active FROM mod_nhan_su.positions WHERE role_key = ${r.key} FOR UPDATE`.execute(tx)).rows[0];
  if (!cur) {
    await sql`INSERT INTO mod_nhan_su.positions (tenant_id, role_key, name, role_active, synced_at, created_by, updated_by)
      VALUES (${tenantId}, ${r.key}, ${r.label}, ${r.isActive}, now(), ${actor}, ${actor})`.execute(tx);
    return 'create';
  }
  if (cur.name === r.label && cur.role_active === r.isActive) {
    await sql`UPDATE mod_nhan_su.positions SET synced_at = now() WHERE id = ${cur.id}::bigint`.execute(tx);
    return 'same';
  }
  await sql`UPDATE mod_nhan_su.positions SET name = ${r.label}, role_active = ${r.isActive}, synced_at = now(), row_version = row_version + 1,
    updated_by = ${actor}, updated_at = now() WHERE id = ${cur.id}::bigint`.execute(tx);
  return 'update';
}

/** Chức vụ có vai không còn trong danh sách vai trò của lõi → vai ngừng dùng. Trả số dòng đổi. */
export async function markMissingRoles(tx: Tx, keys: readonly string[], actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.positions SET role_active = false, synced_at = now(), row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
    WHERE role_active AND NOT (role_key = ANY(${[...keys]}::text[]))`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export type PositionValues = { scopeLevel: string; scopeMode: ScopeMode; isActive: boolean; note: string; posRole?: string };
/** Sửa cấp, cách chọn, trạng thái dùng, ghi chú. Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function updatePosition(tx: Tx, id: string, version: number, v: PositionValues, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.positions SET scope_level = ${v.scopeLevel}, scope_mode = ${v.scopeMode}, is_active = ${v.isActive}, note = ${v.note},
    pos_role = COALESCE(${v.posRole ?? null}, pos_role),
    row_version = row_version + 1, updated_by = ${actor}, updated_at = now() WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

export async function emailTaken(tx: Tx, email: string, exceptId: string): Promise<{ code: string; full_name: string } | null> {
  return (await sql<{ code: string; full_name: string }>`SELECT code, full_name FROM mod_nhan_su.employees
    WHERE lower(login_email) = lower(${email}) AND id <> ${exceptId}::bigint`.execute(tx)).rows[0] ?? null;
}

export async function userTaken(tx: Tx, userId: string, exceptId: string): Promise<{ code: string; full_name: string } | null> {
  return (await sql<{ code: string; full_name: string }>`SELECT code, full_name FROM mod_nhan_su.employees
    WHERE user_id = ${userId} AND id <> ${exceptId}::bigint`.execute(tx)).rows[0] ?? null;
}

/** Ghi chức vụ, nơi làm việc, email nháp và trạng thái tài khoản; tăng phiên bản. Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function setAccess(tx: Tx, id: string, version: number, v: { positionId: string | null; scopeCodes: string[]; loginEmail: string | null; state: AccountState }, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.employees SET position_id = ${v.positionId}::bigint, scope_codes = ${v.scopeCodes}::text[], login_email = ${v.loginEmail},
    account_state = ${v.state}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
    WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Ghi kết quả cấp của lõi: người dùng, vai + nơi làm việc đã gán, id các lần gán, trạng thái. Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function setGrant(tx: Tx, id: string, version: number, v: { userId: string; accountRole: string | null; accountScope: string[]; assignmentIds: string[]; state: AccountState }, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.employees SET user_id = ${v.userId}, account_role = ${v.accountRole}, account_scope = ${v.accountScope}::text[],
    assignment_ids = ${v.assignmentIds}::text[], account_state = ${v.state}, account_locked_at = NULL, account_locked_by = NULL, account_revoke_from = NULL, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
    WHERE id = ${id}::bigint AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Mọi đơn vị ở danh mục chi nhánh / Cơ cấu tổ chức (kể cả ngừng dùng) — khung nhìn của lõi chưa có cột tên cấp. */
export async function unitCodes(tx: Tx): Promise<{ code: string; isActive: boolean }[]> {
  return (await sql<{ code: string; is_active: boolean | null }>`SELECT code, is_active FROM bizcity_read.branches`.execute(tx)).rows
    .map((r) => ({ code: r.code, isActive: r.is_active !== false }));
}

// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng hồ sơ → chờ thu hồi vai và khoá người dùng (đóng góp)
/** Đặt trạng thái tài khoản khi hồ sơ thôi làm / dùng lại, cùng ngày phải khoá; tăng phiên bản để màn đang mở hồ sơ phải tải lại. */
export async function setExitState(tx: Tx, id: string, state: AccountState, revokeFrom: string | null, actor: string): Promise<void> {
  await sql`UPDATE mod_nhan_su.employees SET account_state = ${state}, account_revoke_from = ${revokeFrom}::date, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
    WHERE id = ${id}::bigint`.execute(tx);
}

/** Ghi đã thu hồi vai và khoá người dùng ở lõi: bỏ vai / nơi làm việc / id lần gán đã cấp; user_id giữ nguyên. Trả số dòng đổi — 0 khi phiên bản lệch. */
export async function setLocked(tx: Tx, id: string, version: number, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.employees SET account_state = 'locked', account_role = NULL, account_scope = '{}', assignment_ids = '{}',
    account_locked_at = now(), account_locked_by = ${actor}, row_version = row_version + 1, updated_by = ${actor}, updated_at = now()
    WHERE id = ${id}::bigint AND row_version = ${version} AND account_state = 'revoke'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

/** Hồ sơ có tài khoản đã tới ngày phải khoá mà chưa khoá (Việc cần làm), trong phạm vi chi nhánh (null = cả đơn vị). */
export async function lockOverdueList(tx: Tx, today: string, branches: readonly string[] | null): Promise<{ id: string; code: string; full_name: string; revoke_from: string | null }[]> {
  return (await sql<{ id: string; code: string; full_name: string; revoke_from: string | null }>`SELECT id::text, code, full_name, account_revoke_from::text AS revoke_from
    FROM mod_nhan_su.employees
    WHERE account_state = 'revoke' AND (account_revoke_from IS NULL OR account_revoke_from <= ${today}::date)
      AND (${branches === null} OR branch_code = ANY(${[...(branches ?? [])]}::text[]))
    ORDER BY account_revoke_from NULLS FIRST, code`.execute(tx)).rows;
}
