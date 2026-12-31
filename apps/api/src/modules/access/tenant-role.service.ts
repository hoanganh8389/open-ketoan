// @bizcity-layer P permissions
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-11-06 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 2 (ADR-0027 Phụ lục A, chữ chốt bước 3): quản trị vai trò của đơn vị — tạo / sửa / vô hiệu, thêm / gỡ luật Cho + Cấm; chống leo thang, confirmPassword cho quyền rủi ro cao
// [2026-12-26 11:18 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò nền khoá sửa + đồng bộ theo chuẩn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * Vai trò của đơn vị (tenant_roles, tenant_role_rules — 0075). Luật máy chủ:
 *  - Cho: quyền đích danh, có trong sổ quyền của code; người thêm phải tự có quyền đó (chống leo thang). Cấm: mẫu phải khớp ≥ 1 quyền đã biết.
 *  - Loại `restriction` chỉ nhận Cấm. Mã / loại / vai trò nền bất biến (trigger 0075) — chỉ sửa tên, bật / tắt (version + 1).
 *  - Thêm Cho quyền `risk: high` đòi `confirmPassword` của chính người thao tác. Mọi thay đổi ghi nhật ký có lý do.
 *  - Ghi vai trò / luật làm xoá đệm quyền của cả đơn vị trong tiến trình này (không biết ai đang giữ vai trò).
 * Bảng không có trong db/types.ts — truy vấn bằng `sql` có tham số (như role-assignment.service.ts).
 */
import { sql } from 'kysely';
import { createHash } from 'node:crypto';
import { db, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { effectivePermissionsWithTenantRoles, isHighRiskPermission, isKnownPermission, listModulePermissions, rolePermissions, type AuthContext, type Permission } from '@bizcity/platform/core/auth';
import { KETOAN_PERMISSIONS as PERMISSIONS } from '@ketoan/legacy/index'; // đổi nguồn lõi 0.7 (G-11): danh sách quyền 0.1
import { batchAuthorize, matchPattern } from '@bizcity/platform/core/authz/engine';
import { buildCatalog, codePermissions } from '@bizcity/platform/core/authz/catalog';
import { systemRoles, SYSTEM_ROLE_PREFIX } from '@bizcity/platform/core/authz/legacy';
import { AUTHZ_REASONS, type AuthzRole } from '@bizcity/platform/core/authz/types';
import { tenantRoleToAuthz, TENANT_ROLE_PREFIX } from '@bizcity/platform/core/authz/store';
import { CORE_PERMISSION_META } from '@bizcity/platform/core/authz/catalog';
import { forgetAllRoles } from '@bizcity/platform/core/security/role-assignments';
import { verifyPassword } from '../../core/security/password.js';
import { readFileSync } from 'node:fs';
import type { ActionTx } from '@bizcity/platform/core/actions';
import type { Role } from '@ketoan/contracts';
import type { TenantRoleCreate, TenantRoleUpdate, TenantRuleAdd } from './access.schemas.js';
import { accessRepository } from './access.repository.js';
import { batMatKhau, dsNhayCam, khongGianYeuCau } from './quyen-chi-nhanh.js';
import type { FastifyRequest } from 'fastify';
import { authOf } from '../../core/auth.js';

// [2026-11-17 02:25 PM khanhtd] NT-HT-003 — vai trò staff (Nhân viên, migration 0149)
// [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — giữ các mã đời đầu làm mã cấm đặt (tránh vai trò mới trùng tên vai đã bỏ) (đóng góp)
// [2026-12-27 07:10 AM Nguyễn Văn Thủy] HT12-CHUAN — vai trò hệ thống chỉ còn Chủ đơn vị + staff; 5 mã đời đầu đã bỏ ở 0276 (dòng gán cũ giữ nguyên làm lịch sử) (đóng góp)
const ROLES_SYSTEM = ['owner', 'staff'] as const;

export interface TenantRoleRow { id: string; code: string; label: string; kind: 'job' | 'privilege' | 'restriction'; base_role: Role | null; is_active: boolean; version: number }

/** Mọi khoá quyền đang biết: Core + module đã đăng ký. */
const knownPermissions = (): string[] => [...(PERMISSIONS as readonly string[]), ...listModulePermissions().map((p) => p.key)];

const selfId = (auth: AuthContext) => (auth.kind === 'user' ? auth.actor.slice('user:'.length) : null);

/** Nhập lại mật khẩu của chính người thao tác (luật cứng 2). Thiếu / sai → VALIDATION, chưa ghi gì. */
export async function assertConfirmPassword(trx: ActionTx, auth: AuthContext, confirmPassword: string | undefined, what: string): Promise<void> {
  if (!(await batMatKhau(auth.tenantId))) return; // [2026-12-23 12:50 AM Nguyễn Văn Thủy] HT12-CHUAN — TẠM: công tắc tắt ⇒ không hỏi (đóng góp)
  const id = selfId(auth);
  if (!id) throw Errors.forbidden('Chỉ người dùng đăng nhập mới cấp quyền rủi ro cao');
  if (!confirmPassword) throw Errors.validation(`${what} — nhập lại mật khẩu của bạn (confirmPassword)`);
  const me = await accessRepository.findUser(trx, auth.tenantId, id);
  if (!me || !(await verifyPassword(confirmPassword, me.password_hash))) throw Errors.validation('Mật khẩu xác nhận không đúng');
}

async function loadRole(trx: ActionTx | Db, tenantId: string, id: string, lock = false): Promise<TenantRoleRow> {
  const { rows } = lock
    ? await sql<TenantRoleRow>`SELECT id::text, code, label, kind, base_role, is_active, version FROM tenant_roles WHERE tenant_id = ${tenantId} AND id = ${id} FOR UPDATE`.execute(trx)
    : await sql<TenantRoleRow>`SELECT id::text, code, label, kind, base_role, is_active, version FROM tenant_roles WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
  if (!rows[0]) throw Errors.notFound('vai trò');
  return rows[0];
}

// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — VAI TRÒ NỀN: các vị trí do hệ thống khai sẵn (modules/phan-quyen/vai-tro-nen.json, mã vitri_…),
//   quyền tích sẵn theo vị trí, không sửa / không tạo tay; vai trò người dùng tạo là biến thể. Đồng bộ về chuẩn bằng một nút ở HT12 (đóng góp)
// [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — tệp nền đổi derived → permissions, bỏ baseRole (đóng góp)
export interface ViTriNen { code: string; label: string; group: string; scope: string; grantedBy: string; editWindow: string; modules: string[]; permissions: string[] }
// Cùng độ sâu từ src/ và dist/ như sổ quyền (ảnh chạy có chép modules/).
const NEN_FILE = new URL('../../../../../modules/phan-quyen/vai-tro-nen.json', import.meta.url);
let nen: ViTriNen[] | null = null;
/** Danh sách vai trò nền theo chuẩn (đọc một lần mỗi tiến trình). */
export function vaiTroNen(): ViTriNen[] {
  return (nen ??= (JSON.parse(readFileSync(NEN_FILE, 'utf8')) as { items: ViTriNen[] }).items);
}
/** Mã dành cho vai trò nền — người dùng không tạo / sửa vai trò mang mã này. */
export const laVaiTroNen = (code: string): boolean => code.startsWith('vitri_');
/** Chặn sửa tên / quyền của vai trò nền (bật / tắt và gán người vẫn được). */
export function chanSuaVaiNen(code: string): void {
  if (laVaiTroNen(code)) throw Errors.conflict('Vai trò nền do hệ thống khai sẵn — không sửa được. Bấm Nhân bản để tạo vai trò biến thể rồi sửa bản đó');
}
const LY_DO_NEN = 'Cập nhật vai trò nền theo chuẩn của hệ thống';

/** Quyền mà một vai trò của đơn vị cấp: nền + Cho đích danh còn áp dụng (chống leo thang, quyền cao). */
export async function tenantRoleGrants(trx: ActionTx, tenantId: string, roleId: string): Promise<{ role: TenantRoleRow; grants: Set<string>; allow: string[] }> {
  const role = await loadRole(trx, tenantId, roleId);
  const { rows } = await sql<{ permission: string }>`
    SELECT permission FROM tenant_role_rules WHERE tenant_id = ${tenantId} AND tenant_role_id = ${roleId} AND effect = 'allow' AND removed_at IS NULL`.execute(trx);
  const grants = new Set<string>(role.base_role ? rolePermissions(role.base_role) : []);
  for (const r of rows) grants.add(r.permission);
  return { role, grants, allow: rows.map((r) => r.permission) };
}

/** Quyền rủi ro cao: Core theo sổ quyền của bộ tính (CORE_PERMISSION_META), module theo manifest (risk: high). */
const isHigh = (p: string): boolean => (CORE_PERMISSION_META as Record<string, { risk?: string }>)[p]?.risk === 'high' || isHighRiskPermission(p);

export const tenantRoleService = {
  /** Danh sách vai trò của đơn vị: số luật đang áp dụng, số người đang giữ (lần gán chưa thu hồi). */
  async list(auth: AuthContext) {
    const { rows } = await sql<TenantRoleRow & { rules: number; holders: number; created_at: Date }>`
      SELECT r.id::text, r.code, r.label, r.kind, r.base_role, r.is_active, r.version, r.created_at,
             (SELECT count(*)::int FROM tenant_role_rules x WHERE x.tenant_role_id = r.id AND x.removed_at IS NULL) AS rules,
             (SELECT count(DISTINCT a.user_id)::int FROM user_role_assignments a WHERE a.tenant_role_id = r.id AND a.revoked_at IS NULL) AS holders
        FROM tenant_roles r WHERE r.tenant_id = ${auth.tenantId} ORDER BY r.created_at, r.id`.execute(db);
    return rows.map((r) => ({ id: r.id, code: r.code, label: r.label, kind: r.kind, baseRole: r.base_role, isActive: r.is_active, version: r.version, rules: r.rules, holders: r.holders, createdAt: r.created_at, base: laVaiTroNen(r.code) }));
  },

  /** Một vai trò kèm luật đang áp dụng và lịch sử luật (cả luật đã gỡ). */
  async get(auth: AuthContext, id: string) {
    const role = await loadRole(db, auth.tenantId, id);
    const { rows } = await sql<{ id: string; permission: string; effect: string; note: string | null; created_by: string; created_at: Date; removed_by: string | null; removed_at: Date | null; remove_reason: string | null }>`
      SELECT id::text, permission, effect, note, created_by, created_at, removed_by, removed_at, remove_reason
        FROM tenant_role_rules WHERE tenant_id = ${auth.tenantId} AND tenant_role_id = ${id} ORDER BY created_at DESC, id DESC`.execute(db);
    return {
      id: role.id, code: role.code, label: role.label, kind: role.kind, baseRole: role.base_role, isActive: role.is_active, version: role.version,
      rules: rows.map((r) => ({ id: r.id, permission: r.permission, effect: r.effect, note: r.note, createdBy: r.created_by, createdAt: r.created_at, removedBy: r.removed_by, removedAt: r.removed_at, removeReason: r.remove_reason, active: !r.removed_at })),
    };
  },

  // [2026-11-06 07:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 2 (PHASE-030 22 đề xuất #7): ma trận "ai được làm gì" — hàng = quyền trong sổ, cột = vai trò hệ thống + vai trò của đơn vị, ô = Có / Cấm / —; tính bằng batchAuthorize trên VAI TRÒ (một lần gán giả toàn đơn vị)
  /** Ma trận quyền × vai trò cho Role Editor. Ô: allow (Có) · deny (Cấm) · không có trong cả hai danh sách (—). */
  /** Danh mục quyền theo mã nguồn (dùng chung cho ma trận và hộp "Quyền của tôi"). */
  catalog() {
    return codePermissions().map((d) => ({ key: d.key, label: d.label, module: d.module, risk: d.risk ?? 'low', resource: d.resource ?? null, operation: d.operation ?? null }));
  },
  async matrix(auth: AuthContext) {
    const defs = codePermissions();
    const catalog = buildCatalog(defs);
    const roles = new Map<string, AuthzRole>(systemRoles());
    const { rows: trs } = await sql<TenantRoleRow>`SELECT id::text, code, label, kind, base_role, is_active, version FROM tenant_roles WHERE tenant_id = ${auth.tenantId} ORDER BY created_at, id`.execute(db);
    const { rows: rules } = await sql<{ id: string; tenant_role_id: string; permission: string; effect: 'allow' | 'deny' }>`
      SELECT id::text, tenant_role_id::text, permission, effect FROM tenant_role_rules WHERE tenant_id = ${auth.tenantId} AND removed_at IS NULL`.execute(db);
    for (const t of trs) roles.set(`${TENANT_ROLE_PREFIX}${t.id}`, tenantRoleToAuthz(t, rules));
    const keys = defs.map((d) => d.key);
    const now = new Date();
    const cells: Record<string, { allow: string[]; deny: string[] }> = {};
    for (const roleId of roles.keys()) {
      const decisions = batchAuthorize({
        principal: { kind: 'user', id: 'matrix' }, purpose: 'operate', now, authzVersion: 0, catalog, roles,
        assignments: [{ id: 'matrix', principalKind: 'user', principalId: 'matrix', roleId, scopes: [{ kind: 'all' }], purposes: ['operate'] }],
      }, keys);
      const allow: string[] = []; const deny: string[] = [];
      for (const [k, d] of decisions) { if (d.allowed) allow.push(k); else if (d.reasonCode === AUTHZ_REASONS.DENIED_BY_RULE) deny.push(k); }
      cells[roleId] = { allow: allow.sort(), deny: deny.sort() };
    }
    return {
      permissions: tenantRoleService.catalog(),
      roles: [
        ...[...systemRoles().values()].map((r) => ({ id: r.id, code: r.code, label: r.label, kind: 'system', isActive: true, baseRole: null as Role | null, system: true })),
        ...trs.map((t) => ({ id: `${TENANT_ROLE_PREFIX}${t.id}`, code: t.code, label: t.label, kind: t.kind, isActive: t.is_active, baseRole: t.base_role, system: false })),
      ],
      cells,
      systemRolePrefix: SYSTEM_ROLE_PREFIX,
    };
  },

  async createIn(trx: ActionTx, auth: AuthContext, input: TenantRoleCreate) {
    if ((ROLES_SYSTEM as readonly string[]).includes(input.code)) throw Errors.validation(`Mã ${input.code} trùng vai trò hệ thống`);
    if (laVaiTroNen(input.code)) throw Errors.validation('Mã bắt đầu bằng vitri_ dành cho vai trò nền của hệ thống — đặt mã khác cho vai trò biến thể');
    if (input.kind === 'restriction' && input.baseRole) throw Errors.validation('Vai trò loại restriction chỉ để Cấm — không có vai trò nền');
    const { rows: dup } = await sql<{ id: string }>`SELECT id FROM tenant_roles WHERE tenant_id = ${auth.tenantId} AND code = ${input.code}`.execute(trx);
    if (dup.length) throw Errors.conflict(`Mã vai trò ${input.code} đã có`);
    // Vai trò nền: người tạo phải có mọi quyền của nền (không dựng đường vòng để cấp cái mình không có).
    if (input.baseRole) assertHolds(auth, [...rolePermissions(input.baseRole)], `vai trò nền ${input.baseRole}`);
    const { rows } = await sql<{ id: string }>`
      INSERT INTO tenant_roles (tenant_id, code, label, kind, base_role, created_by)
      VALUES (${auth.tenantId}, ${input.code}, ${input.label}, ${input.kind}, ${input.baseRole ?? null}, ${auth.actor}) RETURNING id::text`.execute(trx);
    const id = rows[0]!.id;
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'role.create', objectType: 'tenant_role', objectId: id, after: { code: input.code, label: input.label, kind: input.kind, baseRole: input.baseRole ?? null, reason: input.reason } });
    forgetAllRoles();
    return { id, code: input.code, version: 1 };
  },

  async updateIn(trx: ActionTx, auth: AuthContext, id: string, input: TenantRoleUpdate) {
    const role = await loadRole(trx, auth.tenantId, id, true);
    if (role.version !== input.version) throw Errors.conflict(`Vai trò đã đổi (version ${role.version}, bạn gửi ${input.version}) — tải lại rồi sửa`);
    if (input.label === undefined && input.isActive === undefined) throw Errors.validation('Không có gì để sửa (label hoặc isActive)');
    if (input.label !== undefined && input.label !== role.label) chanSuaVaiNen(role.code);
    const label = input.label ?? role.label;
    const isActive = input.isActive ?? role.is_active;
    // Bật lại vai trò: người bật phải giữ mọi quyền vai trò sẽ cấp (như khi gán).
    if (isActive && !role.is_active) assertHolds(auth, [...(await tenantRoleGrants(trx, auth.tenantId, id)).grants], `vai trò ${role.code}`);
    await sql`UPDATE tenant_roles SET label = ${label}, is_active = ${isActive}, version = version + 1, updated_by = ${auth.actor}, updated_at = now()
               WHERE tenant_id = ${auth.tenantId} AND id = ${id}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'role.update', objectType: 'tenant_role', objectId: id,
      before: { label: role.label, isActive: role.is_active, version: role.version }, after: { label, isActive, version: role.version + 1, reason: input.reason } });
    forgetAllRoles();
    return { id, version: role.version + 1, isActive };
  },

  async ruleAddIn(trx: ActionTx, auth: AuthContext, roleId: string, input: TenantRuleAdd) {
    const role = await loadRole(trx, auth.tenantId, roleId, true);
    chanSuaVaiNen(role.code);
    if (!role.is_active) throw Errors.conflict(`Vai trò ${role.code} đã vô hiệu — bật lại trước khi thêm luật`);
    if (role.kind === 'restriction' && input.effect !== 'deny') throw Errors.validation('Vai trò loại restriction chỉ nhận luật Cấm');
    if (input.effect === 'allow') {
      if (input.permission.includes('*')) throw Errors.validation('Luật Cho phải ghi đích danh một quyền (không dùng *)');
      if (!isKnownPermission(input.permission)) throw Errors.validation(`Quyền ${input.permission} không có trong sổ quyền`);
      assertHolds(auth, [input.permission], `quyền ${input.permission}`);
      if (isHigh(input.permission)) await assertConfirmPassword(trx, auth, input.confirmPassword, `Cho quyền rủi ro cao ${input.permission}`);
    } else if (!knownPermissions().some((p) => matchPattern(input.permission, p))) {
      throw Errors.validation(`Mẫu ${input.permission} không khớp quyền nào trong sổ quyền`);
    }
    const { rows: open } = await sql<{ id: string }>`
      SELECT id FROM tenant_role_rules WHERE tenant_role_id = ${roleId} AND permission = ${input.permission} AND effect = ${input.effect} AND removed_at IS NULL`.execute(trx);
    if (open.length) throw Errors.conflict(`Luật ${input.effect} ${input.permission} đã có (dòng ${open[0]!.id})`);
    const { rows } = await sql<{ id: string }>`
      INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, note, created_by)
      VALUES (${auth.tenantId}, ${roleId}, ${input.permission}, ${input.effect}, ${input.note ?? null}, ${auth.actor}) RETURNING id::text`.execute(trx);
    const id = rows[0]!.id;
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'role.rule_add', objectType: 'tenant_role', objectId: roleId,
      after: { ruleId: id, permission: input.permission, effect: input.effect, reason: input.reason } });
    forgetAllRoles();
    return { id, roleId, permission: input.permission, effect: input.effect };
  },

  async ruleRemoveIn(trx: ActionTx, auth: AuthContext, roleId: string, ruleId: string, reason: string) {
    chanSuaVaiNen((await loadRole(trx, auth.tenantId, roleId, true)).code);
    const { rows } = await sql<{ id: string; permission: string; effect: string; removed_at: Date | null }>`
      SELECT id::text, permission, effect, removed_at FROM tenant_role_rules WHERE tenant_id = ${auth.tenantId} AND tenant_role_id = ${roleId} AND id = ${ruleId} FOR UPDATE`.execute(trx);
    const rule = rows[0];
    if (!rule) throw Errors.notFound('luật của vai trò');
    if (rule.removed_at) throw Errors.conflict(`Luật ${ruleId} đã gỡ`);
    // Gỡ Cho = thu bớt quyền (không cần quyền đó); gỡ Cấm = mở lại quyền → người gỡ phải tự có quyền khớp mẫu (không dùng gỡ Cấm để cấp cái mình không có).
    if (rule.effect === 'deny') assertHolds(auth, knownPermissions().filter((p) => matchPattern(rule.permission, p)), `quyền mà luật Cấm ${rule.permission} đang chặn`);
    await sql`UPDATE tenant_role_rules SET removed_by = ${auth.actor}, removed_at = now(), remove_reason = ${reason} WHERE tenant_id = ${auth.tenantId} AND id = ${ruleId}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'role.rule_remove', objectType: 'tenant_role', objectId: roleId,
      before: { ruleId, permission: rule.permission, effect: rule.effect }, after: { reason } });
    forgetAllRoles();
    return { id: ruleId, removed: true };
  },

  // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — xem trước rồi mới áp dụng: đơn vị đang dùng không tự đổi quyền
  /** Xem trước bản cập nhật vai trò nền: mỗi vai thêm / bớt quyền gì, ai bị ảnh hưởng. Không ghi gì. */
  async xemTruocNen(auth: AuthContext) {
    const kb = await khacBietVaiTroNen(db, auth.tenantId);
    const nhan = new Map(tenantRoleService.catalog().map((p) => [p.key, p.label]));
    const q = (p: string) => ({ key: p, label: nhan.get(p) ?? p, high: isHigh(p) });
    return {
      dau: dauXemTruoc(kb),
      vaiTro: kb.map((k) => ({ code: k.code, label: k.label, tenCu: k.tenCu, moi: k.id === null, nguoiGiu: k.nguoiGiu, them: k.them.map(q), go: k.go.map(q) })),
    };
  },

  /**
   * Áp dụng bản cập nhật vai trò nền đã xem trước. `dau` khác lúc xem ⇒ từ chối, xem lại. Người bấm phải tự có mọi quyền sẽ thêm
   * (chống leo thang); có quyền rủi ro cao ⇒ nhập lại mật khẩu theo cài đặt đơn vị. Luật Cấm và vai trò biến thể giữ nguyên.
   */
  async dongBoNenIn(trx: ActionTx, auth: AuthContext, input: { dau: string; reason: string; confirmPassword?: string }) {
    const banCu = await khoaBanDaAp(trx, auth.tenantId);
    const kb = await khacBietVaiTroNen(trx, auth.tenantId);
    if (dauXemTruoc(kb) !== input.dau) throw Errors.conflict('Vai trò nền đã đổi sau lúc bạn xem — mở lại bản xem trước rồi áp dụng');
    const them = [...new Set(kb.flatMap((k) => k.them))];
    assertHolds(auth, them, 'Bản cập nhật vai trò nền');
    if (them.some(isHigh)) await assertConfirmPassword(trx, auth, input.confirmPassword, 'Bản cập nhật có thêm quyền rủi ro cao');
    const kq = await ghiVaiTroNen(trx, auth.tenantId, auth.actor, kb, { reason: input.reason, banCu, chiTiet: true });
    await ghiBanDaAp(trx, auth.tenantId);
    return kq;
  },
};

// [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — tách phần TÍNH khác biệt khỏi phần GHI: màn xem trước và lệnh áp dụng cùng dùng một kết quả
/** Khác biệt của một vai trò nền giữa đơn vị và bản chuẩn đang chạy. */
export interface KhacBietVaiNen { code: string; label: string; tenCu: string | null; id: string | null; them: string[]; go: string[]; luatGo: string[]; nguoiGiu: number }

/** So vai trò nền của đơn vị với bản chuẩn; chỉ trả vai có khác. Không ghi gì. */
export async function khacBietVaiTroNen(tx: ActionTx | Db, tenantId: string): Promise<KhacBietVaiNen[]> {
  const chuan = vaiTroNen();
  const { rows } = await sql<{ id: string; code: string; label: string; luat: { id: string; p: string }[]; nguoi_giu: number }>`
    SELECT r.id::text, r.code, r.label,
           coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id::text, 'p', x.permission) ORDER BY x.id) FROM tenant_role_rules x
                      WHERE x.tenant_id = r.tenant_id AND x.tenant_role_id = r.id AND x.effect = 'allow' AND x.removed_at IS NULL), '[]'::jsonb) AS luat,
           (SELECT count(DISTINCT a.user_id)::int FROM user_role_assignments a WHERE a.tenant_id = r.tenant_id AND a.tenant_role_id = r.id AND a.revoked_at IS NULL) AS nguoi_giu
      FROM tenant_roles r WHERE r.tenant_id = ${tenantId} AND r.code = ANY(${chuan.map((v) => v.code)}::text[])`.execute(tx as Db);
  const co = new Map(rows.map((r) => [r.code, r]));
  return chuan.flatMap((v) => {
    const r = co.get(v.code);
    const muon = new Set(v.permissions.filter((p) => isKnownPermission(p as never)));
    const dang = new Set((r?.luat ?? []).map((x) => x.p));
    const them = [...muon].filter((p) => !dang.has(p)).sort();
    const thua = (r?.luat ?? []).filter((x) => !muon.has(x.p));
    if (r && r.label === v.label && !them.length && !thua.length) return [];
    return [{ code: v.code, label: v.label, tenCu: r && r.label !== v.label ? r.label : null, id: r?.id ?? null, them, go: [...new Set(thua.map((x) => x.p))].sort(), luatGo: thua.map((x) => x.id), nguoiGiu: r?.nguoi_giu ?? 0 }];
  });
}

/** Dấu của bản xem trước: đổi khi bản chuẩn đổi HOẶC vai trò của đơn vị đổi — áp dụng chỉ nhận đúng dấu người bấm đã xem. */
const dauXemTruoc = (kb: readonly KhacBietVaiNen[]): string =>
  createHash('sha256').update(JSON.stringify([bamNen(), kb.map((k) => [k.code, k.label, k.tenCu, k.id, k.them, k.luatGo])])).digest('hex').slice(0, 32);

/** Khoá dòng đơn vị (hai tiến trình / hai người không cùng ghi) và đọc dấu bản chuẩn đã áp. */
async function khoaBanDaAp(trx: ActionTx, tenantId: string): Promise<string | null> {
  const { rows } = await sql<{ bam: string | null }>`SELECT settings->>'vaiTroNen' AS bam FROM tenants WHERE id = ${tenantId} FOR UPDATE`.execute(trx);
  return rows[0]?.bam ?? null;
}
const ghiBanDaAp = (trx: ActionTx, tenantId: string) =>
  sql`UPDATE tenants SET settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('vaiTroNen', ${bamNen()}::text) WHERE id = ${tenantId}`.execute(trx);

/** Ghi các khác biệt vào đơn vị: tạo vai còn thiếu, tên theo chuẩn, thêm / gỡ luật Cho. Luật Cấm giữ nguyên. Chỉ ghi nhật ký khi có thay đổi. */
async function ghiVaiTroNen(trx: ActionTx, tenantId: string, actor: string, kb: readonly KhacBietVaiNen[], nk: { reason: string; banCu: string | null; chiTiet: boolean }) {
  const kq = { tao: 0, doiTen: 0, them: 0, go: 0, vaiTro: vaiTroNen().length };
  for (const k of kb) {
    let id = k.id;
    if (!id) {
      id = (await sql<{ id: string }>`INSERT INTO tenant_roles (tenant_id, code, label, kind, base_role, created_by)
        VALUES (${tenantId}, ${k.code}, ${k.label}, 'job', 'staff', ${actor}) RETURNING id::text`.execute(trx)).rows[0]!.id;
      kq.tao++;
    } else if (k.tenCu !== null) {
      await sql`UPDATE tenant_roles SET label = ${k.label}, version = version + 1, updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
      kq.doiTen++;
    }
    // [2026-12-26 04:33 PM Nguyễn Văn Thủy] HT12-CHUAN — thêm / gỡ luật bằng MỘT lệnh mỗi vai (trước: một lệnh mỗi quyền, ~2.400 lệnh mỗi đơn vị mới) (đóng góp)
    if (k.them.length) {
      await sql`INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, note, created_by)
        SELECT ${tenantId}, ${id}, p, 'allow', 'Vai trò nền', ${actor} FROM unnest(${k.them}::text[]) AS p`.execute(trx);
      kq.them += k.them.length;
    }
    if (k.luatGo.length) {
      await sql`UPDATE tenant_role_rules SET removed_by = ${actor}, removed_at = now(), remove_reason = ${LY_DO_NEN} WHERE tenant_id = ${tenantId} AND id = ANY(${k.luatGo}::bigint[])`.execute(trx);
      kq.go += k.luatGo.length;
    }
  }
  if (kb.length) {
    await writeAudit(trx, { tenantId, actor, action: 'role.base_sync', objectType: 'tenant_role', objectId: 'vai-tro-nen', after: {
      ...kq, reason: nk.reason, banCu: nk.banCu, banMoi: bamNen(),
      ...(nk.chiTiet ? { chiTiet: kb.map((k) => ({ code: k.code, tenCu: k.tenCu, them: k.them, go: k.go })) } : {}),
    } });
    forgetAllRoles();
  }
  return kq;
}

// [2026-12-26 06:05 PM Nguyễn Văn Thủy] HT12-CHUAN — đơn vị tạo khi API đang chạy (seed) cũng có vai trò nền ngay: đảm bảo ở lần gọi API đầu của đơn vị, nhớ trong tiến trình; khởi động chỉ còn chạy nền (đóng góp)
// [2026-12-29 10:06 PM Nguyễn Văn Thủy] HT12-CHUAN — băm theo bộ quyền THỰC áp (sau lọc mã đã khai): tệp vị trí không đổi mà danh mục quyền thêm mã (vd quy:*) thì
//   dấu băm vẫn đổi → khởi động tự đồng bộ lại (trước: Kế toán quỹ kẹt 13/72 quyền vì lần đồng bộ đầu mã quy:* chưa khai) (đóng góp)
/** Dấu băm bộ vai trò nền sẽ áp (mã, tên, quyền đã khai) — lưu ở tenants.settings.vaiTroNen của đơn vị đã đồng bộ. */
const bamNen = (() => { let b: string | null = null; return () => (b ??= createHash('sha256').update(JSON.stringify(vaiTroNen().map((v) => [v.code, v.label, v.permissions.filter((p) => isKnownPermission(p as never))]))).digest('hex').slice(0, 16)); })();
const daDungNen = new Set<string>();
const dangDongBo = new Map<string, Promise<void>>();
type NhatKy = { warn: (o: object, m: string) => void; info: (o: object, m: string) => void };

/** Cho test: quên các đơn vị đã đồng bộ, như tiến trình mới khởi động. */
export const resetVaiTroNen = (): void => { daDungNen.clear(); };

/** Đơn vị chưa có vai trò nền: tạo đủ rồi ghi dấu băm. Đơn vị đang dùng: khớp thì ghi dấu băm, khác thì để nguyên chờ áp dụng. Lỗi chỉ ghi nhật ký. */
async function dongBoMotDonVi(id: string, log?: NhatKy): Promise<void> {
  try {
    const kq = await db.transaction().execute(async (trx) => {
      // [2026-12-28 10:29 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — chạy cả lúc khởi động (không có yêu cầu nào): gắn đúng đơn vị đang đồng bộ, vì RLS lõi đóng khi thiếu đơn vị (0039)
      await sql`SELECT set_config('bizcity.tenant_id', ${id}, true)`.execute(trx);
      const tx = trx as unknown as ActionTx;
      const banCu = await khoaBanDaAp(tx, id);
      const kb = await khacBietVaiTroNen(tx, id);
      // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — chỉ đơn vị CHƯA có vai trò nền nào mới được tự tạo; đơn vị đang dùng không tự đổi quyền, chờ người có quyền xem trước rồi áp dụng ở HT12
      const donViMoi = kb.length === vaiTroNen().length && kb.every((k) => k.id === null);
      if (kb.length && !donViMoi) return { tao: 0, doiTen: 0, them: 0, go: 0, choDuyet: kb.length };
      const r = await ghiVaiTroNen(tx, id, 'system:vai-tro-nen', kb, { reason: LY_DO_NEN, banCu, chiTiet: false });
      await ghiBanDaAp(tx, id);
      return { ...r, choDuyet: 0 };
    });
    daDungNen.add(id);
    if (kq.tao || kq.them || kq.go || kq.doiTen) log?.info({ tenantId: id, ...kq }, 'Đồng bộ vai trò nền');
    if (kq.choDuyet) log?.info({ tenantId: id, vaiTro: kq.choDuyet }, 'Có bản cập nhật vai trò nền chờ áp dụng ở HT12');
  } catch (e) {
    log?.warn({ tenantId: id, err: e }, 'Không đồng bộ được vai trò nền');
  }
}

/** Đơn vị đã có vai trò nền chưa; chưa thì tạo, đang dùng thì không tự đổi quyền (một lần mỗi đơn vị mỗi tiến trình, các yêu cầu cùng lúc chờ chung). */
export async function damBaoVaiTroNen(tenantId: string, log?: NhatKy): Promise<void> {
  if (daDungNen.has(tenantId)) return;
  let p = dangDongBo.get(tenantId);
  if (!p) {
    p = (async () => {
      const { rows } = await sql<{ bam: string | null }>`SELECT settings->>'vaiTroNen' AS bam FROM tenants WHERE id = ${tenantId}`.execute(db);
      if (rows[0]?.bam === bamNen()) daDungNen.add(tenantId);
      else await dongBoMotDonVi(tenantId, log);
    })().finally(() => dangDongBo.delete(tenantId));
    dangDongBo.set(tenantId, p);
  }
  await p;
}

/** Lúc API khởi động: xét các đơn vị chưa đúng tệp hiện tại — đơn vị mới thì tạo, đơn vị đang dùng chỉ ghi nhận có bản chờ (không chặn khởi động); đơn vị nào gọi API trước thì được đảm bảo ngay ở lần gọi đó. `dung()` khi tắt app. */
export async function dongBoNenMoiDonVi(log: NhatKy): Promise<{ nen: Promise<void>; dung: () => void }> {
  const { rows } = await sql<{ id: string }>`SELECT id::text FROM tenants WHERE coalesce(settings->>'vaiTroNen', '') <> ${bamNen()} ORDER BY id DESC`.execute(db);
  let dungLai = false;
  const nen = (async () => { for (const t of rows) { if (dungLai) return; await damBaoVaiTroNen(t.id, log); } })();
  return { nen, dung: () => { dungLai = true; } };
}

/** Người thao tác phải tự có mọi quyền trong danh sách (chống leo thang). */
export function assertHolds(auth: AuthContext, permissions: readonly string[], what: string): void {
  const missing = permissions.filter((p) => !auth.permissions.has(p as never));
  if (missing.length) throw Errors.forbidden(`${what} có quyền bạn không có (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}) — không cấp được`);
}

export { isHigh as isHighPermission };

// [2026-12-23 01:30 AM Nguyễn Văn Thủy] HT12-CHUAN — TẠM (người dùng quyết, chờ lõi có công tắc): mật khẩu khi cấp / giao quyền nhạy cảm theo cài đặt của đơn vị (đóng góp)
/**
 * Quyền nhạy cảm = danh sách `bizcity.phan_quyen.quyen_nhay_cam` của đơn vị; trống ⇒ các quyền rủi ro cao của hệ thống.
 *  - `bizcity.phan_quyen.bat_mat_khau` tắt (mặc định) ⇒ không hỏi: phiên được đánh dấu vừa xác nhận để core.roles.assign bỏ qua bước của lõi.
 *  - bật ⇒ thêm quyền nhạy cảm vào vai (tạo / sửa vai) hoặc giao vai có quyền nhạy cảm phải nhập lại mật khẩu (10 phút một lần mỗi phiên).
 */
/** Phiên được coi là vừa xác nhận trong 10 phút (như lõi). */
const HAN_GIAY = 600;

async function quyenCuaVai(tenantId: string, ma: string): Promise<string[]> {
  const { rows } = await sql<{ id: string }>`SELECT id::text FROM tenant_roles WHERE tenant_id = ${tenantId} AND code = ${ma}`.execute(db);
  if (rows[0]) return [...(await tenantRoleGrants(db as never, tenantId, rows[0].id)).grants];
  return [...rolePermissions(ma as never)];
}

/** Hỏi mật khẩu khi `quyen` có quyền nhạy cảm và đơn vị bật; tắt ⇒ đánh dấu phiên để lõi không hỏi. */
async function kiem(req: FastifyRequest, quyen: () => Promise<string[]>, confirmPassword: unknown): Promise<void> {
  const a = authOf(req);
  if (a.kind !== 'user' || !a.sessionId) return;
  const uid = a.actor.slice('user:'.length);
  const danhDau = () => db.updateTable('user_sessions').set({ step_up_at: sql`now()` }).where('id', '=', a.sessionId!).where('user_id', '=', uid).execute();
  if (!(await batMatKhau(a.tenantId))) { await danhDau(); return; }
  const ds = new Set(await dsNhayCam(a.tenantId));
  const nhay = (p: string) => (ds.size ? ds.has(p) : isHigh(p));
  if (!(await quyen()).some(nhay)) { await danhDau(); return; }
  const { rows } = await sql<{ ok: boolean }>`SELECT step_up_at > now() - make_interval(secs => ${HAN_GIAY}) AS ok FROM user_sessions WHERE id = ${a.sessionId} AND user_id = ${uid}`.execute(db);
  if (rows[0]?.ok) return;
  if (typeof confirmPassword !== 'string' || !confirmPassword) throw Errors.validation('Có quyền nhạy cảm — nhập lại mật khẩu của bạn');
  const { rows: u } = await sql<{ password_hash: string }>`SELECT password_hash FROM users WHERE id = ${uid}`.execute(db);
  if (!u[0] || !(await verifyPassword(confirmPassword, u[0].password_hash))) throw Errors.validation('Mật khẩu xác nhận không đúng — nhập lại mật khẩu của bạn');
  await danhDau();
}

// [2026-12-23 05:30 PM Nguyễn Văn Thủy] HT12-CHUAN — tích quyền nhạy cảm (đơn vị bật) hỏi mật khẩu ngay lúc tích; đúng ⇒ phiên được coi là vừa xác nhận 10 phút (đóng góp)
/** Kiểm mật khẩu của chính người đang đăng nhập; đúng thì đánh dấu phiên vừa xác nhận (lưu sau đó không hỏi lại). */
export async function xacNhanMatKhau(req: FastifyRequest, matKhau: string): Promise<void> {
  const a = authOf(req);
  if (a.kind !== 'user' || !a.sessionId) throw Errors.validation('Chỉ người dùng đăng nhập mới xác nhận mật khẩu');
  const uid = a.actor.slice('user:'.length);
  const { rows: u } = await sql<{ password_hash: string }>`SELECT password_hash FROM users WHERE id = ${uid}`.execute(db);
  if (!u[0] || !(await verifyPassword(matKhau, u[0].password_hash))) throw Errors.validation('Mật khẩu không đúng');
  await db.updateTable('user_sessions').set({ step_up_at: sql`now()` }).where('id', '=', a.sessionId).where('user_id', '=', uid).execute();
}

/** Trước core.roles.assign: quyền của vai được giao. */
export const xacNhanTam = (req: FastifyRequest, body: { role?: unknown; confirmPassword?: unknown }) =>
  kiem(req, async () => (typeof body.role === 'string' ? quyenCuaVai(authOf(req).tenantId, body.role) : []), body.confirmPassword);

/** Trước core.roles.create / update: các luật Cho mới thêm. Trả thân đã bỏ `confirmPassword` (lõi không nhận trường lạ). */
export async function xacNhanSuaVai(req: FastifyRequest, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { confirmPassword, ...than } = body;
  const luat = (Array.isArray(than.addRules) ? than.addRules : Array.isArray(than.rules) ? than.rules : []) as { permission?: unknown; effect?: unknown }[];
  await kiem(req, async () => luat.filter((l) => l.effect !== 'deny' && typeof l.permission === 'string').map((l) => l.permission as string), confirmPassword);
  return than;
}

// [2026-12-26 03:14 PM Nguyễn Văn Thủy] HT12-CHUAN — quyền của MỘT vai trò (ghế của bàn làm việc): Chủ đơn vị = mọi quyền; vai trò của đơn vị = nền + luật Cho − Cấm, có kéo theo (đóng góp)
/** Quyền hiệu lực của một vai trò theo mã. `'all'` = Chủ đơn vị. Dùng để lọc việc theo người phải xử lý. */
export async function quyenCuaVaiTro(tx: Db, tenantId: string, code: string): Promise<Set<string> | 'all'> {
  // [2026-12-26 03:49 PM Nguyễn Văn Thủy] HT12-CHUAN — đang chọn không gian làm việc: chỉ việc mà quyền của không gian làm được (Chủ đơn vị thử vai Thủ kho không nhận việc công nợ NCC) (đóng góp)
  const kg = khongGianYeuCau();
  const q = await quyenGocCuaVaiTro(tx, tenantId, code);
  if (!kg) return q;
  return new Set([...kg].filter((p) => q === 'all' || q.has(p)));
}
async function quyenGocCuaVaiTro(tx: Db, tenantId: string, code: string): Promise<Set<string> | 'all'> {
  if (code === 'owner') return 'all';
  const { rows } = await sql<{ base_role: string | null; allow: string[]; deny: string[] }>`
    SELECT r.base_role,
           coalesce(array_agg(x.permission) FILTER (WHERE x.effect = 'allow'), '{}') AS allow,
           coalesce(array_agg(x.permission) FILTER (WHERE x.effect = 'deny'), '{}') AS deny
      FROM tenant_roles r LEFT JOIN tenant_role_rules x ON x.tenant_id = r.tenant_id AND x.tenant_role_id = r.id AND x.removed_at IS NULL
     WHERE r.tenant_id = ${tenantId} AND r.code = ${code} AND r.is_active
     GROUP BY r.base_role`.execute(tx);
  const r = rows[0];
  if (!r) return new Set(effectivePermissionsWithTenantRoles([code as Role], { baseRoles: [], allow: [], deny: [] }));
  return new Set(effectivePermissionsWithTenantRoles([], { baseRoles: r.base_role ? [r.base_role as Role] : [], allow: r.allow as Permission[], deny: r.deny as Permission[] }));
}
