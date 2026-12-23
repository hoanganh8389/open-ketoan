/**
 * Cấp tài khoản theo chức vụ cho hồ sơ nhân viên (NT-NS-017) — chạy ở màn bằng phiên người đang lập, gọi lệnh công khai của lõi:
 *   POST /api/v1/users (core.users.create: vai chính staff, lõi sinh mật khẩu tạm trả một lần), POST /api/v1/users/:id/roles (core.roles.assign: vai
 *   của chức vụ × chi nhánh / nút cơ cấu), POST /api/v1/users/:id/roles/:assignmentId/revoke (core.roles.revoke).
 *   [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc — GET /api/v1/users/:id, GET /api/v1/users/:id/roles, POST /api/v1/users/:id/lock
 *   (core.users.lock: khoá + thu hồi mọi phiên), POST /api/v1/users/:id/unlock khi cấp lại cho hồ sơ dùng lại (đóng góp).
 * Lõi chặn người không có users:write và người gán vai có quyền mình không có (AUTHZ_ROLE_EXCEEDS_GRANTOR) — module không tự cấp quyền.
 * Sau mỗi bước ghi kết quả về hồ sơ (nhan-su.nhan-vien.tai-khoan) để dừng giữa chừng thì lần sau làm tiếp đúng chỗ, không tạo người dùng hai lần.
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: tạo người dùng, gán / thu hồi vai theo chức vụ và nơi làm việc qua lệnh của lõi (đóng góp)
import type { UiKitApi } from '@ketoan/ui-kit';
import { grantPlan, sameLevel, type Grant } from '../api/domain/chuc-vu';
import { M, type Employee, type Position } from './lib';

/** Vai chính của tài khoản tạo từ hồ sơ: Nhân viên (theo chi nhánh) — chỉ đọc danh mục; quyền nghiệp vụ đến từ lần gán vai của chức vụ. */
export const MAIN_ROLE = 'staff';

/** Đơn vị ở Cơ cấu tổ chức (GET /api/v1/co-cau) kèm id của bảng chi nhánh (GET /api/v1/branches) để gán vai theo phạm vi. */
export type Unit = { code: string; name: string; parentCode: string | null; levelLabel: string; isActive: boolean; id: string | null };

export async function loadUnits(api: UiKitApi): Promise<Unit[]> {
  const [cc, br] = await Promise.all([
    api.get<{ units: { code: string; name: string; parentCode: string | null; levelLabel: string; isActive: boolean }[] }>('/api/v1/co-cau'),
    api.get<{ id: string | number; code: string }[]>('/api/v1/branches'),
  ]);
  const ids = new Map(br.map((b) => [b.code, String(b.id)]));
  return cc.units.map((u) => ({ ...u, id: ids.get(u.code) ?? null }));
}

/** Tên cấp đang có ở Cơ cấu tổ chức (không trùng, theo thứ tự gặp từ gốc xuống). */
export function levelsOf(units: readonly Unit[]): string[] {
  const out: string[] = [];
  for (const u of units) if (u.levelLabel.trim() && !out.some((l) => sameLevel(l, u.levelLabel))) out.push(u.levelLabel.trim());
  return out;
}

/** Đơn vị được chọn cho chức vụ: đúng cấp (trống = mọi cấp), đang dùng hoặc đang ghi ở hồ sơ. Đường dẫn cha để hiện vị trí trong cây. */
export function unitsFor(p: Position | null, units: readonly Unit[], keep: readonly string[] = []): (Unit & { path: string })[] {
  const by = new Map(units.map((u) => [u.code, u]));
  const path = (u: Unit) => {
    const names: string[] = [];
    for (let x = u.parentCode ? by.get(u.parentCode) : undefined, n = 0; x && n < 30; x = x.parentCode ? by.get(x.parentCode) : undefined, n++) names.unshift(x.name);
    return names.join(' / ');
  };
  return units
    .filter((u) => (u.isActive || keep.includes(u.code)) && (!p?.scopeLevel || sameLevel(u.levelLabel, p.scopeLevel)))
    .map((u) => ({ ...u, path: path(u) }))
    .sort((a, b) => `${a.path}/${a.name}`.localeCompare(`${b.path}/${b.name}`, 'vi'));
}

/** Danh sách vai của lõi (GET /api/v1/roles) về một khuôn: bản của app trả mảng {code, label, kind}, bản lõi trả {roles: [{key, …}]}. */
export async function loadRoles(api: UiKitApi): Promise<{ key: string; label: string; kind: string; isActive: boolean }[]> {
  const r = await api.get<unknown>('/api/v1/roles');
  const rows = (Array.isArray(r) ? r : ((r as { roles?: unknown[] })?.roles ?? [])) as Record<string, unknown>[];
  return rows
    .filter((x) => x.system !== true && x.type !== 'system')
    .map((x) => ({ key: String(x.key ?? x.code ?? ''), label: String(x.label ?? x.key ?? x.code ?? ''), kind: String(x.kind ?? ''), isActive: x.isActive !== false }))
    .filter((x) => x.key);
}

export type CapKetQua = { employee: Employee; temporaryPassword: string | null; created: boolean; assigned: number; revoked: number };

/**
 * Cấp cho hồ sơ: tạo người dùng nếu chưa có (email nháp của hồ sơ), thu hồi các lần gán cũ của hồ sơ khi đổi chức vụ / nơi làm việc, gán vai của
 * chức vụ tại từng nơi làm việc. `confirmPassword`: mật khẩu của người cấp — lõi đòi khi tạo người dùng / gán vai có quyền rủi ro cao mà phiên
 * chưa xác thực lại trong 10 phút. Lỗi giữa chừng: phần đã làm đã ghi về hồ sơ, ném lỗi để màn báo.
 */
export async function capTaiKhoan(api: UiKitApi, e: Employee, p: Position | null, units: readonly Unit[], confirmPassword: string, reason: string): Promise<CapKetQua> {
  const xn = confirmPassword ? { confirmPassword } : {};
  let emp = e;
  let temporaryPassword: string | null = null;
  let created = false;
  const ghi = async (v: { userId: string; accountRole: string | null; accountScope: string[]; assignmentIds: string[] }) => {
    emp = (await api.post<{ employee: Employee }>(`${M}/nhan-vien/${emp.id}/tai-khoan`, { id: emp.id, version: emp.version, ...v })).employee;
  };
  let userId = emp.userId ?? null;
  // Hồ sơ dùng lại sau khi đã khoá: mở khoá đúng người dùng cũ (không tạo người dùng mới — mã nhân viên ↔ user_id giữ để truy vết).
  if (userId && emp.accountLockedAt) {
    const u = await api.get<{ user?: { isActive?: boolean }; isActive?: boolean }>(`/api/v1/users/${userId}`);
    if ((u.user?.isActive ?? u.isActive) === false) await api.post(`/api/v1/users/${userId}/unlock`, { reason: `Dùng lại hồ sơ ${emp.code} (NSU02)` });
  }
  if (!userId) {
    if (!emp.loginEmail) throw new Error('Hồ sơ chưa có email đăng nhập');
    const r = await api.post<{ id?: string; user?: { id: string }; temporaryPassword?: string }>('/api/v1/users', { email: emp.loginEmail, fullName: emp.fullName, role: MAIN_ROLE, ...xn });
    userId = String(r.user?.id ?? r.id ?? '');
    if (!userId) throw new Error('Lõi không trả mã người dùng vừa tạo');
    temporaryPassword = r.temporaryPassword ?? null;
    created = true;
    await ghi({ userId, accountRole: null, accountScope: [], assignmentIds: [] });
  }
  const plan = grantPlan({
    roleKey: emp.positionRole ?? null, mode: p?.scopeMode ?? null, scopeCodes: emp.scopeCodes ?? [],
    accountRole: emp.accountRole ?? null, accountScope: emp.accountScope ?? [], assignmentIds: emp.assignmentIds ?? [],
  });
  if (!plan.revoke.length && !plan.assign.length) {
    if (created || emp.accountState !== 'active') await ghi({ userId, accountRole: emp.accountRole ?? null, accountScope: emp.accountScope ?? [], assignmentIds: emp.assignmentIds ?? [] });
    return { employee: emp, temporaryPassword, created, assigned: 0, revoked: 0 };
  }
  for (const id of plan.revoke) {
    await api.post(`/api/v1/users/${userId}/roles/${id}/revoke`, { reason: `Đổi chức vụ / nơi làm việc ở hồ sơ ${emp.code} (NSU02)` });
  }
  // Đã thu hồi hết dòng cũ: ghi lại trước khi gán, để gán lỗi giữa chừng thì lần sau không thu hồi lại dòng đã thu hồi.
  if (plan.revoke.length) await ghi({ userId, accountRole: null, accountScope: [], assignmentIds: [] });
  const ids: string[] = [];
  const done: string[] = [];
  const byCode = new Map(units.map((u) => [u.code, u]));
  try {
    for (const g of plan.assign) {
      const scopeId = byCode.get(g.scope.code)?.id;
      if (!scopeId) throw new Error(`Không tìm thấy id của đơn vị ${g.scope.code} ở danh mục chi nhánh`);
      const a = await api.post<{ id: string }>(`/api/v1/users/${userId}/roles`, { role: g.role, scope: { type: g.scope.type, id: scopeId }, reason, ...xn });
      ids.push(String(a.id)); done.push(g.scope.code);
    }
  } finally {
    if (ids.length || plan.assign.length === 0) await ghi({ userId, accountRole: plan.assign[0]?.role ?? null, accountScope: done, assignmentIds: ids });
  }
  return { employee: emp, temporaryPassword, created, assigned: ids.length, revoked: plan.revoke.length };
}

export type KhoaKetQua = { employee: Employee; revoked: number; locked: boolean };

/**
 * Hồ sơ nghỉ việc / ngừng dùng: thu hồi mọi lần gán vai đang hiệu lực của người dùng (kể cả lần gán tay ở HT01), khoá người dùng (lõi thu hồi
 * mọi phiên), rồi ghi về hồ sơ. Chạy lại được khi lỗi giữa chừng: lần gán đã thu hồi, người dùng đã khoá thì bỏ qua.
 */
export async function khoaTaiKhoan(api: UiKitApi, e: Employee, confirmPassword: string, reason: string): Promise<KhoaKetQua> {
  const userId = e.userId;
  if (!userId) throw new Error('Hồ sơ chưa gắn người dùng');
  const roles = await api.get<{ assignments?: { id: string | number; active?: boolean }[] }>(`/api/v1/users/${userId}/roles`);
  const live = (roles.assignments ?? []).filter((a) => a.active !== false);
  for (const a of live) await api.post(`/api/v1/users/${userId}/roles/${a.id}/revoke`, { reason });
  const u = await api.get<{ user?: { isActive?: boolean }; isActive?: boolean }>(`/api/v1/users/${userId}`);
  const active = (u.user?.isActive ?? u.isActive) !== false;
  if (active) await api.post(`/api/v1/users/${userId}/lock`, { reason, ...(confirmPassword ? { confirmPassword } : {}) });
  const r = await api.post<{ employee: Employee }>(`${M}/nhan-vien/${e.id}/khoa-tai-khoan`, { id: e.id, version: e.version, userId });
  return { employee: r.employee, revoked: live.length, locked: active };
}

export type { Grant };
