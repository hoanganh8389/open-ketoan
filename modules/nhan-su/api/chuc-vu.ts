/**
 * Chức vụ và tài khoản đăng nhập của hồ sơ nhân viên (NT-NS-017).
 * - Chức vụ đồng bộ từ vai trò loại vị trí công việc ở màn phân quyền (người có users:write đọc danh sách vai của lõi rồi gửi về); nhân sự khai thêm
 *   cấp cơ cấu được chọn làm nơi làm việc và cách chọn.
 * - Hồ sơ ghi chức vụ, nơi làm việc, email nháp. Tạo người dùng và gán vai là lệnh của lõi, màn gọi bằng phiên người lập: lõi chặn người không có
 *   users:write và người cấp quyền mình không có. Module chỉ ghi kết quả lõi trả về (người dùng, id lần gán) để lần sau thu hồi đúng dòng.
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ đồng bộ từ vai trò, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { accountState, checkPosition, checkScope, jobRoles, type RoleIn, type ScopeMode } from './domain/chuc-vu.js';
import { P, assertBranch, oneBlock, throwIfBlocked } from './service.js';
import { getEmployee, toEmployee, type EmployeeRow } from './store.js';
import {
  emailTaken, listPositions, markMissingRoles, positionById, setAccess, setGrant, setLocked, toPosition, unitCodes, updatePosition, upsertFromRole, userTaken,
} from './store-cv.js';

/** Quyền phân quyền của lõi: tạo người dùng, gán / thu hồi vai. */
export const USERS_WRITE = 'users:write';

export async function dsChucVu(ctx: ActionContext) {
  return ctx.data.module(async (tx) => {
    const items = (await listPositions(tx)).map(toPosition);
    return { items, count: items.length };
  });
}

/** Đồng bộ từ danh sách vai của lõi: vai loại job thành chức vụ (thêm mới / đổi tên / trạng thái vai); chức vụ có vai không còn → vai ngừng dùng. */
export async function dongBoChucVu(ctx: ActionContext, i: { roles: RoleIn[] }) {
  if (!ctx.can(USERS_WRITE)) throw Errors.forbidden('Đồng bộ chức vụ cần quyền phân quyền (users:write) — danh sách vai trò chỉ người có quyền đó đọc được');
  if (ctx.branchScope) throw Errors.forbidden('Chức vụ dùng cho cả đơn vị — cần quyền với mọi chi nhánh');
  const jobs = jobRoles(i.roles);
  return ctx.data.module(async (tx) => {
    const count = { create: 0, update: 0, same: 0 };
    for (const r of jobs) count[await upsertFromRole(tx, ctx.tenant.id, r, ctx.actor.id)]++;
    const missing = await markMissingRoles(tx, jobs.map((r) => r.key), ctx.actor.id);
    const items = (await listPositions(tx)).map(toPosition);
    return { created: count.create, updated: count.update, unchanged: count.same, roleGone: missing, items };
  });
}

export async function luuChucVu(ctx: ActionContext, i: { id: string; rowVersion: number; scopeLevel: string; scopeMode: ScopeMode; isActive: boolean; note?: string; posRole?: string }) {
  if (ctx.branchScope) throw Errors.forbidden('Chức vụ dùng cho cả đơn vị — cần quyền với mọi chi nhánh');
  return ctx.data.module(async (tx) => {
    const old = await positionById(tx, i.id, true);
    if (!old) throw Errors.notFound(`chức vụ ${i.id}`);
    const v = { scopeLevel: i.scopeLevel.trim(), scopeMode: i.scopeMode, isActive: i.isActive, note: (i.note ?? '').trim(), posRole: i.posRole };
    if (!(await updatePosition(tx, old.id, i.rowVersion, v, ctx.actor.id))) throw Errors.conflict(`Chức vụ ${old.name} vừa được người khác sửa — tải lại`, { cause: 'version' });
    return toPosition((await positionById(tx, old.id))!);
  });
}

export type AccessInput = { id: string; version: number; positionId: string | null; scopeCodes: string[]; loginEmail: string | null };

/** Ghi chức vụ, nơi làm việc, email nháp của hồ sơ; tính lại trạng thái tài khoản (đổi so với lần cấp → chờ cấp). */
export async function luuQuyenNhanVien(ctx: ActionContext, i: AccessInput) {
  if (!ctx.can(P.nvSua) && !ctx.can(P.nvLap)) throw Errors.forbidden('Cần quyền thêm / sửa hồ sơ nhân viên');
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (i.version !== cur.row_version) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    leavingBlock(cur); // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: hồ sơ đã nghỉ việc / ngừng dùng không đổi chức vụ, tài khoản (đóng góp)
    const pos = i.positionId ? await positionById(tx, i.positionId) : null;
    if (i.positionId && !pos) throw oneBlock('positionId', 'NS_CV_UNKNOWN', `Không có chức vụ ${i.positionId}`);
    const p = pos && { id: pos.id, roleKey: pos.role_key, name: pos.name, scopeLevel: pos.scope_level, scopeMode: pos.scope_mode, isActive: pos.is_active, roleActive: pos.role_active };
    const codes = [...new Set(i.scopeCodes.map((c) => c.trim()).filter(Boolean))];
    throwIfBlocked('Chức vụ, nơi làm việc chưa đúng — xem các ô được đánh dấu', [
      ...checkPosition(p, cur.position_id), ...checkScope(p, codes, await unitCodes(tx), cur.scope_codes),
    ]);
    const email = i.loginEmail?.trim().toLowerCase() || null;
    // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#36 — câu báo trỏ đúng màn Quản lý người dùng (HT12) (đóng góp)
    if (cur.user_id && email !== (cur.login_email ?? null)) throw oneBlock('loginEmail', 'NS_TK_EMAIL_FIXED', 'Hồ sơ đã có tài khoản — email đăng nhập đổi ở Quản lý người dùng (HT12), không đổi ở hồ sơ');
    if (email && !/^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/.test(email)) throw oneBlock('loginEmail', 'NS_TK_EMAIL_BAD', 'Email đăng nhập không đúng dạng');
    if (email) {
      const dup = await emailTaken(tx, email, cur.id);
      if (dup) throw oneBlock('loginEmail', 'NS_TK_EMAIL_TAKEN', `Email đã dùng cho hồ sơ ${dup.code} (${dup.full_name})`);
    }
    const state = accountState({ loginEmail: email, userId: cur.user_id, roleKey: p?.roleKey ?? null, scopeCodes: codes, accountRole: cur.account_role, accountScope: cur.account_scope });
    if (!(await setAccess(tx, cur.id, cur.row_version, { positionId: p?.id ?? null, scopeCodes: p ? codes : [], loginEmail: email, state }, ctx.actor.id))) {
      throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    }
    return { employee: toEmployee((await getEmployee(tx, cur.id))!) };
  });
}

export type GrantInput = { id: string; version: number; userId: string; accountRole: string | null; accountScope: string[]; assignmentIds: string[] };

/**
 * Ghi kết quả cấp mà màn vừa nhận từ lõi (tạo người dùng, gán / thu hồi vai). Chỉ người có users:write — đúng người vừa gọi được lệnh của lõi.
 * Trạng thái tự tính: vai + nơi làm việc đã gán khớp hồ sơ → active; chưa khớp (gán dở) → pending.
 */
export async function ghiCapTaiKhoan(ctx: ActionContext, i: GrantInput) {
  if (!ctx.can(USERS_WRITE)) throw Errors.forbidden('Ghi tài khoản của hồ sơ cần quyền phân quyền (users:write)');
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (i.version !== cur.row_version) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    leavingBlock(cur); // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: không cấp vai cho hồ sơ đã nghỉ việc / ngừng dùng (đóng góp)
    if (cur.user_id && cur.user_id !== i.userId) throw oneBlock('userId', 'NS_TK_USER_FIXED', `Hồ sơ ${cur.code} đã gắn người dùng ${cur.user_id}`);
    const dup = await userTaken(tx, i.userId, cur.id);
    if (dup) throw oneBlock('userId', 'NS_TK_USER_TAKEN', `Người dùng ${i.userId} đã gắn hồ sơ ${dup.code} (${dup.full_name})`);
    const scope = [...new Set(i.accountScope)];
    const state = accountState({ loginEmail: cur.login_email, userId: i.userId, roleKey: cur.position_role, scopeCodes: cur.scope_codes, accountRole: i.accountRole, accountScope: scope });
    if (!(await setGrant(tx, cur.id, cur.row_version, { userId: i.userId, accountRole: i.accountRole, accountScope: i.accountRole ? scope : [], assignmentIds: [...new Set(i.assignmentIds)], state }, ctx.actor.id))) {
      throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    }
    return { employee: toEmployee((await getEmployee(tx, cur.id))!) };
  });
}

// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng hồ sơ thì thu hồi vai và khoá người dùng; mã nhân viên, user_id giữ để truy vết (đóng góp)
/** Hồ sơ đang chờ khoá / đã khoá tài khoản: không đổi chức vụ, nơi làm việc, email, không cấp vai. Dùng lại hồ sơ (NSU02 · Dùng lại) rồi mới cấp lại. */
function leavingBlock(cur: EmployeeRow) {
  if (cur.account_state === 'revoke' || cur.account_state === 'locked') {
    throw oneBlock('positionId', 'NS_TK_LEAVING', `Hồ sơ ${cur.code} đã nghỉ việc / ngừng dùng — tài khoản ${cur.account_state === 'revoke' ? 'đang chờ thu hồi quyền và khoá' : 'đã khoá'}; dùng lại hồ sơ rồi mới đổi chức vụ, cấp lại tài khoản`);
  }
}

/**
 * Ghi kết quả thu hồi + khoá mà màn vừa làm ở lõi (thu hồi mọi lần gán vai đang hiệu lực, khoá người dùng). Chỉ người có users:write.
 * Hồ sơ phải đang chờ khoá; người dùng phải đúng người đã gắn hồ sơ. Không gỡ user_id, không đổi mã nhân viên.
 */
export async function ghiKhoaTaiKhoan(ctx: ActionContext, i: { id: string; version: number; userId: string }) {
  if (!ctx.can(USERS_WRITE)) throw Errors.forbidden('Thu hồi quyền, khoá tài khoản cần quyền phân quyền (users:write)');
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (i.version !== cur.row_version) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi làm tiếp`, { cause: 'version' });
    if (cur.account_state !== 'revoke') throw Errors.conflict(`Hồ sơ ${cur.code} không ở trạng thái chờ khoá tài khoản`, { cause: 'state' });
    if (cur.user_id !== i.userId) throw oneBlock('userId', 'NS_TK_USER_FIXED', `Hồ sơ ${cur.code} gắn người dùng ${cur.user_id}, không phải ${i.userId}`);
    if (!(await setLocked(tx, cur.id, cur.row_version, ctx.actor.id))) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi làm tiếp`, { cause: 'version' });
    return { employee: toEmployee((await getEmployee(tx, cur.id))!) };
  });
}
