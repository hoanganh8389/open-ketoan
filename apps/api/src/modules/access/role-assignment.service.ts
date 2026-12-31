// @bizcity-layer P permissions
// [2026-11-05 06:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W1 (ADR-0027, chữ chốt 00 §4a): gán / thu hồi vai trò bổ sung — không tự gán cho mình, không leo thang quyền, chỉ thêm
// [2026-11-06 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0074 → 0075 (W-13: 0073 / 0074 PHASE-026 đợt 2 / 3 giữ)
// [2026-11-06 01:35 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0075 → 0073 (chủ dự án chọn: ai merge trước lấy số trước, so-tiep-theo kiem; PHASE-026 đợt 2 / 3 đổi số khi merge)
/**
 * Vai trò bổ sung của người dùng (user_role_assignments, 0073). Luật:
 *  - Không tự gán / thu hồi vai trò của chính mình.
 *  - Không gán / thu hồi vai trò có quyền vượt quyền của người thao tác (chống leo thang).
 *  - Không gán trùng vai trò chính, không gán trùng một dòng đang mở.
 *  - W1 chỉ phạm vi cả đơn vị + mục đích "operate" (dòng phạm vi khác chưa thi hành — schema không nhận).
 *  - Chỉ thêm: thu hồi đặt revoked_* một lần; CSDL chặn xoá / sửa (trigger 0073).
 * Bảng không có trong db/types.ts (PHASE-026 đợt 3 đang giữ tệp đó) — truy vấn bằng `sql` có tham số.
 */
import { sql } from 'kysely';
import type { Role } from '@ketoan/contracts';
import { db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { effectivePermissionsWithTenantRoles, rolePermissions, type AuthContext } from '@bizcity/platform/core/auth';
import { assertConfirmPassword, assertHolds, isHighPermission, tenantRoleGrants } from './tenant-role.service.js';
import { extraAuthz, forgetRoles } from '@bizcity/platform/core/security/role-assignments';
import type { ActionTx } from '@bizcity/platform/core/actions';
import { accessRepository } from './access.repository.js';
import type { RoleAssign, RoleRevoke } from './access.schemas.js';

interface AssignmentRow {
  id: string; role: Role | null; tenant_role_id: string | null; scope_type: string; scope_id: string | null; purpose: string; valid_from: string; valid_to: string | null;
  reason: string; granted_by: string; granted_at: Date; revoked_by: string | null; revoked_at: Date | null; revoke_reason: string | null; active: boolean;
  // [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: giờ phút hiệu lực và hạn mức duyệt của lần gán (lõi ADR-0021 D1/D3)
  valid_from_at: Date | null; valid_until: Date | null; amount_max: string | null;
}

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
const todayVn = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const selfId = (auth: AuthContext) => (auth.kind === 'user' ? auth.actor.slice('user:'.length) : null);

/** Người thao tác phải có mọi quyền của vai trò được gán / thu hồi (chống leo thang). */
function assertNotEscalating(auth: AuthContext, role: Role): void {
  const missing = [...rolePermissions(role)].filter((p) => !auth.permissions.has(p));
  if (missing.length) throw Errors.forbidden(`Vai trò ${role} có quyền bạn không có (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}) — không gán / thu hồi được`);
}

async function targetUser(trx: ActionTx, auth: AuthContext, userId: string) {
  if (selfId(auth) === userId) throw Errors.forbidden('Không tự gán / thu hồi vai trò của chính mình');
  const user = await accessRepository.findUser(trx, auth.tenantId, userId);
  if (!user) throw Errors.notFound('người dùng');
  return user;
}

export const roleAssignmentService = {
  // [2026-11-06 01:29 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 1: lịch sử gán trả cả lần gán vai trò của đơn vị (tenantRoleId, role NULL)
  /** Lịch sử gán vai trò của một người (cả dòng đã thu hồi), mới nhất trước. */
  async list(auth: AuthContext, userId: string) {
    const user = await accessRepository.findUser(db, auth.tenantId, userId);
    if (!user) throw Errors.notFound('người dùng');
    const { rows } = await sql<AssignmentRow>`
      SELECT id, role, tenant_role_id, scope_type, scope_id, purpose, valid_from::text, valid_to::text, reason, granted_by, granted_at, revoked_by, revoked_at, revoke_reason,
             valid_from_at, valid_until, amount_max::text,
             (revoked_at IS NULL AND valid_from <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
              AND (valid_to IS NULL OR valid_to >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
              AND (valid_from_at IS NULL OR valid_from_at <= now()) AND (valid_until IS NULL OR valid_until > now())) AS active
        FROM user_role_assignments WHERE tenant_id = ${auth.tenantId} AND user_id = ${userId}
       ORDER BY granted_at DESC, id DESC`.execute(db);
    return {
      primaryRole: user.role,
      assignments: rows.map((r) => ({
        id: String(r.id), role: r.role, tenantRoleId: r.tenant_role_id, scopeType: r.scope_type, scopeId: r.scope_id, purpose: r.purpose, validFrom: r.valid_from, validTo: r.valid_to,
        reason: r.reason, grantedBy: r.granted_by, grantedAt: r.granted_at, revokedBy: r.revoked_by, revokedAt: r.revoked_at, revokeReason: r.revoke_reason, active: r.active,
        validFromAt: r.valid_from_at ? new Date(r.valid_from_at).toISOString() : null, validUntil: r.valid_until ? new Date(r.valid_until).toISOString() : null, amountMax: r.amount_max == null ? null : Number(r.amount_max), // [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 lát 2
      })),
    };
  },

  // [2026-11-06 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 2 (ADR-0027 Phụ lục A, chữ chốt bước 3): gán nhận đúng một trong role / tenantRoleId; vai trò đơn vị có Cho quyền cao đòi confirmPassword; chống leo thang theo nền + Cho
  // [2026-11-06 07:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 2: "Xem như người X" — quyền hiệu lực của một người, cùng công thức với đường yêu cầu (auth.ts), chỉ đọc
  /** Quyền hiệu lực của một người (vai trò chính ∪ bổ sung ∪ nền + Cho − Cấm) và các phần tạo nên nó. Không đọc đệm. */
  async effective(auth: AuthContext, userId: string) {
    const user = await accessRepository.findUser(db, auth.tenantId, userId);
    if (!user) throw Errors.notFound('người dùng');
    forgetRoles(userId);
    const extra = await extraAuthz(userId);
    const roles = [...new Set<Role>([user.role as Role, ...(extra.roles as Role[])])];
    const permissions = [...effectivePermissionsWithTenantRoles(roles, extra)].sort();
    return { userId, isActive: user.is_active, primaryRole: user.role, roles, baseRoles: extra.baseRoles, allow: [...extra.allow].sort(), deny: [...extra.deny].sort(), permissions };
  },

  async assignIn(trx: ActionTx, auth: AuthContext, userId: string, input: RoleAssign) {
    if ((input.role === undefined) === (input.tenantRoleId === undefined)) throw Errors.validation('Gửi đúng một trong role (vai trò hệ thống) hoặc tenantRoleId (vai trò của đơn vị)');
    const from = input.validFrom ?? todayVn();
    if (input.validTo && input.validTo < from) throw Errors.validation('validTo phải từ validFrom (mặc định hôm nay) trở đi');
    const user = await targetUser(trx, auth, userId);
    // [2026-11-07 09:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W5 đợt 1: phạm vi chi nhánh — kiểm chi nhánh thuộc đơn vị; không thành quyền toàn đơn vị (extraAuthz chỉ đọc dòng tenant)
    const scopeType = input.scopeType ?? 'tenant';
    if (scopeType === 'tenant' && input.scopeId) throw Errors.validation('scopeId chỉ dùng khi scopeType = branch / warehouse / org_unit');
    if (scopeType === 'branch') {
      if (!input.scopeId) throw Errors.validation('scopeType = branch cần scopeId (id chi nhánh)');
      const b = await trx.selectFrom('branches').select('id').where('tenant_id', '=', auth.tenantId).where('id', '=', input.scopeId).executeTakeFirst();
      if (!b) throw Errors.notFound('chi nhánh');
    }
    // [2026-11-09 03:15 PM kiennt] PHASE-028 — S028-19 (giai đoạn 3.3): phạm vi KHO: kho phải thuộc đơn vị và đang dùng
    if (scopeType === 'warehouse') {
      if (!input.scopeId) throw Errors.validation('scopeType = warehouse cần scopeId (id kho)');
      const w = await trx.selectFrom('warehouses').select(['id', 'is_active']).where('tenant_id', '=', auth.tenantId).where('id', '=', input.scopeId).executeTakeFirst();
      if (!w) throw Errors.notFound('kho');
      if (!w.is_active) throw Errors.conflict('Kho đang ngừng dùng — không gán vai trò theo kho này được');
    }
    // [2026-11-17 04:40 PM khanhtd] NT-HT-003 — GĐ5: phạm vi VÙNG = nút sơ đồ tổ chức (cây con): nút phải thuộc đơn vị và đang dùng
    if (scopeType === 'org_unit') {
      if (!input.scopeId) throw Errors.validation('scopeType = org_unit cần scopeId (id nút sơ đồ tổ chức)');
      const n = (await sql<{ id: string; is_active: boolean }>`SELECT id::text, is_active FROM branches WHERE tenant_id = ${auth.tenantId} AND id = ${input.scopeId}`.execute(trx)).rows[0]; // đơn vị (0174)
      if (!n) throw Errors.notFound('nút sơ đồ tổ chức');
      if (!n.is_active) throw Errors.conflict('Nút sơ đồ tổ chức đang ngừng dùng — không gán vai trò theo vùng này được');
    }
    const scopeId = scopeType === 'tenant' ? null : input.scopeId!;
    let label: string;
    if (input.role) {
      assertNotEscalating(auth, input.role);
      if (user.role === input.role && scopeType === 'tenant') throw Errors.conflict(`${input.role} đã là vai trò chính của người này`);
      label = input.role;
    } else {
      const { role, grants, allow } = await tenantRoleGrants(trx, auth.tenantId, input.tenantRoleId!);
      if (!role.is_active) throw Errors.conflict(`Vai trò ${role.code} đã vô hiệu — không gán mới được`);
      assertHolds(auth, [...grants], `Vai trò ${role.code}`);
      if (allow.some(isHighPermission)) await assertConfirmPassword(trx, auth, input.confirmPassword, `Vai trò ${role.code} có quyền rủi ro cao`);
      label = role.code;
    }
    // [2027-01-01 01:35 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 L-347 — lõi 0043 đổi scope_id thành text: so chữ với chữ (đúng cả trên lõi 0.9.18 lẫn 0.9.19)
    const { rows: open } = await sql<{ id: string }>`
      SELECT id FROM user_role_assignments
       WHERE tenant_id = ${auth.tenantId} AND user_id = ${userId} AND role IS NOT DISTINCT FROM ${input.role ?? null} AND tenant_role_id IS NOT DISTINCT FROM ${input.tenantRoleId ?? null}
         AND scope_type = ${scopeType} AND scope_id::text IS NOT DISTINCT FROM ${scopeId}::text AND purpose = 'operate' AND revoked_at IS NULL`.execute(trx);
    if (open.length) throw Errors.conflict(`Người này đang có vai trò bổ sung ${label} (dòng ${open[0]!.id}) — thu hồi dòng cũ trước khi gán lại`);
    const { rows } = await sql<{ id: string }>`
      INSERT INTO user_role_assignments (tenant_id, user_id, role, tenant_role_id, scope_type, scope_id, valid_from, valid_to, reason, granted_by)
      VALUES (${auth.tenantId}, ${userId}, ${input.role ?? null}, ${input.tenantRoleId ?? null}, ${scopeType}, ${scopeId}::bigint,
              ${from}::date, ${input.validTo ?? null}::date, ${input.reason}, ${auth.actor})
      RETURNING id`.execute(trx);
    const id = String(rows[0]!.id);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'user.role_assign', objectType: 'user', objectId: userId, after: { assignmentId: id, role: input.role, tenantRoleId: input.tenantRoleId, scopeType, scopeId, validFrom: from, validTo: input.validTo, reason: input.reason } });
    forgetRoles(userId);
    return { id, userId, role: input.role ?? null, tenantRoleId: input.tenantRoleId ?? null, scopeType, scopeId };
  },

  async revokeIn(trx: ActionTx, auth: AuthContext, userId: string, assignmentId: string, input: RoleRevoke) {
    await targetUser(trx, auth, userId);
    const { rows } = await sql<{ id: string; role: Role | null; tenant_role_id: string | null; revoked_at: Date | null }>`
      SELECT id, role, tenant_role_id::text, revoked_at FROM user_role_assignments
       WHERE tenant_id = ${auth.tenantId} AND user_id = ${userId} AND id = ${assignmentId} FOR UPDATE`.execute(trx);
    const row = rows[0];
    if (!row) throw Errors.notFound('dòng gán vai trò');
    if (row.revoked_at) throw Errors.conflict(`Dòng gán vai trò ${assignmentId} đã thu hồi`);
    if (row.role) assertNotEscalating(auth, row.role);
    else assertHolds(auth, [...(await tenantRoleGrants(trx, auth.tenantId, row.tenant_role_id!)).grants], 'Vai trò của đơn vị');
    await sql`UPDATE user_role_assignments SET revoked_by = ${auth.actor}, revoked_at = now(), revoke_reason = ${input.reason}
               WHERE tenant_id = ${auth.tenantId} AND id = ${assignmentId}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'user.role_revoke', objectType: 'user', objectId: userId, before: { assignmentId, role: row.role, tenantRoleId: row.tenant_role_id }, after: { reason: input.reason } });
    forgetRoles(userId);
    return { id: assignmentId, revoked: true };
  },
};
