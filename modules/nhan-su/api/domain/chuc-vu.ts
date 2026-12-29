/**
 * Chức vụ và tài khoản của hồ sơ nhân viên (NT-NS-017) — hàm thuần, không CSDL.
 * Chức vụ = vai trò loại vị trí công việc của lõi + cấp cơ cấu được chọn làm nơi làm việc + cách chọn (một / nhiều / cả cây con).
 * Một người một chức vụ. Quyền thật do lõi cấp qua lần gán vai × phạm vi; module chỉ kiểm lựa chọn cho khớp chức vụ và tính việc còn phải cấp.
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: luật chọn nơi làm việc theo chức vụ, trạng thái tài khoản, kế hoạch gán / thu hồi (đóng góp)

export type ScopeMode = 'one' | 'many' | 'subtree';
export type AccountState = 'none' | 'pending' | 'active' | 'revoke' | 'locked';
export type Finding = { field: string; code: string; title: string; level: 'block' | 'warn' };

export const SCOPE_MODE: Record<ScopeMode, string> = {
  one: 'Một đơn vị',
  many: 'Nhiều đơn vị cùng cấp',
  subtree: 'Một đơn vị gồm cả đơn vị con',
};

export type PositionIn = { id: string; roleKey: string; name: string; scopeLevel: string; scopeMode: ScopeMode; isActive: boolean; roleActive: boolean };
/** Đơn vị ở Cơ cấu tổ chức. `levelLabel` không có (máy chủ module chưa đọc được cột cấp) thì bỏ qua kiểm cấp. */
export type UnitIn = { code: string; levelLabel?: string; isActive?: boolean };

const norm = (s: string) => s.normalize('NFC').trim().toLowerCase();

/** So tên cấp không phân biệt hoa thường, khoảng trắng hai đầu (tên cấp người dùng gõ ở Cơ cấu tổ chức). */
export const sameLevel = (a: string, b: string) => norm(a) === norm(b);

/**
 * Kiểm nơi làm việc đã chọn với chức vụ. `prevCodes`: nơi làm việc đang ghi ở hồ sơ — đơn vị đã ngừng dùng mà vẫn giữ nguyên thì cho qua.
 * Trả danh sách phát hiện (chặn); rỗng = đạt.
 */
export function checkScope(p: PositionIn | null, codes: readonly string[], units: readonly UnitIn[], prevCodes: readonly string[] = []): Finding[] {
  const f: Finding[] = [];
  const uniq = [...new Set(codes.map((c) => c.trim()).filter(Boolean))];
  if (!p) {
    if (uniq.length) f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_NO_POSITION', title: 'Chọn chức vụ trước khi chọn nơi làm việc theo chức vụ', level: 'block' });
    return f;
  }
  if (!uniq.length) {
    f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_EMPTY', title: `Chức vụ ${p.name}: chọn nơi làm việc${p.scopeLevel ? ` (cấp ${p.scopeLevel})` : ''}`, level: 'block' });
    return f;
  }
  if (p.scopeMode !== 'many' && uniq.length > 1) {
    f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_ONE', title: `Chức vụ ${p.name} chỉ chọn một nơi làm việc (${SCOPE_MODE[p.scopeMode].toLowerCase()})`, level: 'block' });
  }
  const byCode = new Map(units.map((u) => [u.code, u]));
  const prev = new Set(prevCodes);
  for (const c of uniq) {
    const u = byCode.get(c);
    if (!u) { f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_UNKNOWN', title: `Không có đơn vị ${c} ở Cơ cấu tổ chức`, level: 'block' }); continue; }
    if (u.isActive === false && !prev.has(c)) f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_INACTIVE', title: `Đơn vị ${c} đang ngừng dùng`, level: 'block' });
    if (p.scopeLevel && u.levelLabel !== undefined && !sameLevel(u.levelLabel, p.scopeLevel)) {
      f.push({ field: 'scopeCodes', code: 'NS_CV_SCOPE_LEVEL', title: `Chức vụ ${p.name} chọn đơn vị cấp ${p.scopeLevel}; ${c} là cấp ${u.levelLabel || '(chưa đặt tên cấp)'}`, level: 'block' });
    }
  }
  return f;
}

/** Chức vụ chọn mới (khác chức vụ đang ghi) phải còn dùng ở nhân sự và vai trò còn dùng ở màn phân quyền. */
export function checkPosition(p: PositionIn | null, currentId: string | null): Finding[] {
  if (!p || p.id === currentId) return [];
  if (!p.isActive) return [{ field: 'positionId', code: 'NS_CV_INACTIVE', title: `Chức vụ ${p.name} đã ngừng dùng ở nhân sự`, level: 'block' }];
  if (!p.roleActive) return [{ field: 'positionId', code: 'NS_CV_ROLE_INACTIVE', title: `Vai trò ${p.roleKey} của chức vụ ${p.name} đã ngừng dùng ở màn phân quyền — đồng bộ lại chức vụ ở NSU09`, level: 'block' }];
  return [];
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join('\u0001') === [...b].sort().join('\u0001');

/**
 * Trạng thái tài khoản sau khi lưu chức vụ / nơi làm việc / email.
 * - Không email, chưa có người dùng → none.
 * - Có người dùng và vai + nơi làm việc đã cấp đúng như hồ sơ (không chức vụ = không vai nào) → active.
 * - Còn lại → pending: chờ người có quyền phân quyền tạo tài khoản / gán lại vai.
 */
export function accountState(a: { loginEmail: string | null; userId: string | null; roleKey: string | null; scopeCodes: readonly string[]; accountRole: string | null; accountScope: readonly string[] }): AccountState {
  if (!a.userId && !a.loginEmail) return 'none';
  if (!a.userId) return 'pending';
  return (a.accountRole ?? null) === (a.roleKey ?? null) && sameSet(a.roleKey ? a.scopeCodes : [], a.accountScope) ? 'active' : 'pending';
}

// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng hồ sơ thì thu hồi vai, khoá người dùng; mã và user_id giữ để truy vết (đóng góp)
/** Ngày sau một ngày ISO (YYYY-MM-DD), theo lịch, không theo múi giờ. */
export function nextDay(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

/**
 * Trạng thái tài khoản khi hồ sơ thôi làm (duyệt nghỉ việc, ngừng dùng hồ sơ).
 * - Chưa có người dùng → none: email nháp không còn được cấp.
 * - Đã khoá → giữ locked.
 * - Còn lại → revoke: chờ người có quyền phân quyền thu hồi vai và khoá người dùng. Người dùng (user_id) không bao giờ bị gỡ khỏi hồ sơ.
 * - Đơn vị tạo tài khoản ở WordPress (POS): hồ sơ có tài khoản POS (`wpSub`) mà chưa có người dùng open-ketoan vẫn là có tài khoản —
 *   chưa khoá POS → revoke (nhắc khoá), đã khoá POS → locked.
 */
// [2026-12-24 05:45 PM khanhtd] PHASE-044 — B12 §9.4b: nghỉ việc / ngừng dùng tính cả tài khoản POS (WordPress) của hồ sơ (đóng góp)
export function exitState(a: { userId: string | null; state: AccountState; wpSub?: string | null; wpState?: string | null }): AccountState {
  if (!a.userId) return a.wpSub ? (a.wpState === 'locked' ? 'locked' : 'revoke') : 'none';
  return a.state === 'locked' ? 'locked' : 'revoke';
}

/**
 * Trạng thái khi dùng lại hồ sơ đã ngừng: đã khoá → pending (cấp lại: mở khoá người dùng cũ, gán vai theo chức vụ hiện tại);
 * chưa kịp khoá → tính lại như sau khi lưu chức vụ; các trạng thái khác giữ nguyên.
 */
export function reopenState(a: { state: AccountState; loginEmail: string | null; userId: string | null; roleKey: string | null; scopeCodes: readonly string[]; accountRole: string | null; accountScope: readonly string[] }): AccountState {
  if (a.state === 'locked') return 'pending';
  if (a.state === 'revoke') return accountState(a);
  return a.state;
}

/** Tài khoản chưa khoá mà đã tới ngày phải khoá (Việc cần làm). */
export const lockOverdue = (a: { state: AccountState; revokeFrom: string | null }, today: string) => a.state === 'revoke' && (!a.revokeFrom || a.revokeFrom <= today);

export type Grant = { role: string; scope: { type: 'branch' | 'org_unit'; code: string } };

/** Các lần gán vai cần có cho chức vụ + nơi làm việc: một lần cho mỗi đơn vị; cả cây con → gán theo nút cơ cấu (org_unit), còn lại theo chi nhánh. */
export function grantsFor(roleKey: string | null, mode: ScopeMode | null, codes: readonly string[]): Grant[] {
  if (!roleKey || !mode) return [];
  const type = mode === 'subtree' ? 'org_unit' : 'branch';
  return [...new Set(codes)].map((code) => ({ role: roleKey, scope: { type, code } }));
}

/**
 * Kế hoạch cấp: thu hồi mọi lần gán đã tạo lần trước (`assignmentIds`) khi vai hoặc nơi làm việc đổi, rồi gán lại đủ.
 * Không đổi gì (đã active) → không làm gì. Lần gán do người khác tạo ở HT12 không nằm trong `assignmentIds` nên không bị đụng.
 */
export function grantPlan(a: { roleKey: string | null; mode: ScopeMode | null; scopeCodes: readonly string[]; accountRole: string | null; accountScope: readonly string[]; assignmentIds: readonly string[] }): { revoke: string[]; assign: Grant[] } {
  const same = (a.accountRole ?? null) === (a.roleKey ?? null) && sameSet(a.roleKey ? a.scopeCodes : [], a.accountScope);
  if (same) return { revoke: [], assign: [] };
  return { revoke: [...a.assignmentIds], assign: grantsFor(a.roleKey, a.mode, a.scopeCodes) };
}

/** Vai trò của lõi đồng bộ sang chức vụ: chỉ vai riêng loại vị trí công việc (job). */
export type RoleIn = { key: string; label: string; kind: string; isActive: boolean };
export function jobRoles(roles: readonly RoleIn[]): RoleIn[] {
  return roles.filter((r) => r.kind === 'job');
}
