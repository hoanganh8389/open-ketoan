// @bizcity-layer P permissions
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-29 11:31 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — bộ kiểm chuẩn xanh, gia cố R-API-6, R-BOUND-2, R-SEC-11, R-REL-1.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
/**
 * Người dùng và khoá API.
 *   GET/POST   /api/v1/users            danh sách, thêm            (quyền users:write)
 *   PATCH      /api/v1/users/:id        sửa, khoá, đặt lại mật khẩu (đặt lại / khoá / đổi vai trò → mọi máy của người đó bị đăng xuất)
 *     [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): POST / PATCH phân luồng — thân có `password` (PATCH: `password` / `isActive`) ⇒ khuôn cũ của app + `Deprecation`;
 *     không có ⇒ `core.users.create` (mật khẩu tạm trả một lần, phải đổi lần đầu) / `core.users.update` của lõi.
 *   GET /api/v1/users/:id; POST …/:id/lock | unlock | clear-lockout | reset-password | sessions/revoke | invite/resend | invite/revoke — action lõi
 *   GET/POST   /api/v1/users/:id/roles  vai trò bổ sung: lịch sử, gán (PHASE-028 W1, không đăng xuất người được gán)
 *   POST       /api/v1/users/:id/roles/:assignmentId/revoke   thu hồi vai trò bổ sung (lý do bắt buộc)
 *   GET        /api/v1/users/:id/effective-permissions  "Xem như": quyền hiệu lực của một người (chỉ đọc)
 *   GET/POST/PATCH /api/v1/roles[...]  vai trò của đơn vị và luật Cho / Cấm (PHASE-028 W2 đợt 2 — tenant-role.routes.ts)
 *   POST       /api/v1/auth/change-password   tự đổi mật khẩu      (mọi người dùng; máy khác bị đăng xuất, máy này nhận vé mới)
 *   POST       /api/v1/auth/logout-others     đăng xuất mọi thiết bị khác (máy này nhận vé mới)
 *   GET/POST   /api/v1/api-keys         danh sách, tạo (khoá chỉ hiện một lần)   ┐ API_KEY_ACTIONS của lõi (core.api-key.list / create / delete),
 *   DELETE     /api/v1/api-keys/:id     thu hồi                                 ┘ cùng mã, cùng đường, cùng luật — S046-5a
 */
// [2026-12-09 08:28 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5a: khoá API dùng bản của lõi (@bizcity/platform/core/api-key-actions, có từ beta.12); gỡ route danh sách + hai action + hàm service / repository của app
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authOf, requirePermission, requireUser } from '../../core/auth.js';
import { ok, idParamSchema, idSchema } from '../../core/http.js';
import { changePasswordSchema, roleAssignSchema, roleRevokeSchema, userCreateSchema, userUpdateSchema } from './access.schemas.js';
import { accessService } from './access.service.js';
import { accessRepository } from './access.repository.js';
import { db } from '../../db/client.js';
import { roleAssignmentService } from './role-assignment.service.js';
import { xacNhanTam } from './tenant-role.service.js'; // [2026-12-23 01:30 AM Nguyễn Văn Thủy] HT12-CHUAN — TẠM: mật khẩu khi giao quyền nhạy cảm theo cài đặt (đóng góp)
import { coreRoleActions, tenantRoleActions, tenantRoleReadRoutes } from './tenant-role.routes.js';
// [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c)
import { registerRoleScopeCheck, rolesAssignAction, rolesRevokeAction, TENANT_ROLE_CODE_RE } from '@bizcity/platform/core/role-actions';
import { signSession, verifySession } from '../../core/security/tokens.js';
import { Errors } from '../../core/errors.js';
import type { FastifyRequest } from 'fastify';
import { defineAction, mountActions, registerActions, type AnyActionDef } from '@bizcity/platform/core/actions';
// [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b)
import { usersClearLockoutAction, usersCreateAction, usersGetAction, usersInviteResendAction, usersInviteRevokeAction, usersLockAction, usersResetPasswordAction, usersSessionsRevokeAction, usersUnlockAction, usersUpdateAction } from '@bizcity/platform/core/users-admin-actions';
import { API_KEY_ACTIONS } from '@bizcity/platform/core/api-key-actions';
// [2026-12-10 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a)
import { authChangePasswordAction } from '@bizcity/platform/core/auth-actions';
import { markDeprecated, refreshTransport, runCoreAction } from '../auth/core-auth.js';

/** Cấp lại vé cho máy đang thao tác với số phiên bản phiên mới (giữ nguyên vai trò, tên, quyền do trang quản trị cấp). */
const reissueFor = (req: FastifyRequest) => async (sv: number) => {
  const claims = await verifySession(String(req.headers.authorization ?? '').replace(/^Bearer /, ''));
  if (!claims) throw Errors.unauthorized();
  return signSession({ ...claims, sv });
};

const tags = ['Người dùng và khoá API'];
const idParam = idParamSchema;

export async function accessRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const admin = requirePermission('users:write');

  r.get('/api/v1/users', { preHandler: admin, schema: { tags, summary: 'Danh sách người dùng' }, handler: async (req) => ok(await accessService.listUsers(authOf(req))) });

  // [2026-11-09 02:00 PM kiennt] PHASE-028 — S028-14 (80 F9): khai bảo vệ tường minh cho route trước là nợ SC-API-3
  // @bizcity-route: tự phục vụ — mọi người dùng tự đổi mật khẩu, trả vé mới; không có quyền riêng để khai
  r.post('/api/v1/auth/change-password', {
    preHandler: requireUser(),
    schema: { tags, summary: 'Tự đổi mật khẩu: có refreshTransport ⇒ core.auth.change-password (khuôn lõi); không có ⇒ khuôn cũ { token } (ngừng dùng)', body: changePasswordSchema.extend({ refreshTransport }) },
    handler: async (req, reply) => {
      if (req.body.refreshTransport) return runCoreAction(authChangePasswordAction, req.body, req, reply); // [2026-12-10 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a)
      markDeprecated(reply);
      return ok(await accessService.changeOwnPassword(authOf(req), req.body.currentPassword, req.body.newPassword, reissueFor(req)));
    },
  });

  // @bizcity-route: tự phục vụ — đăng xuất các máy khác của chính mình, trả vé mới
  r.post('/api/v1/auth/logout-others', {
    preHandler: requireUser(),
    schema: { tags, summary: 'Đăng xuất mọi thiết bị khác đang đăng nhập tài khoản này (máy đang bấm nhận vé mới, vẫn đăng nhập)' },
    handler: async (req) => ok(await accessService.logoutOthers(authOf(req), reissueFor(req))),
  });

  r.get('/api/v1/users/:id/roles', {
    preHandler: admin, schema: { tags, summary: 'Vai trò chính và lịch sử gán vai trò bổ sung của một người dùng', params: idParam },
    handler: async (req) => ok(await roleAssignmentService.list(authOf(req), req.params.id)),
  });

  r.get('/api/v1/users/:id/effective-permissions', {
    preHandler: admin, schema: { tags, summary: 'Xem như: quyền hiệu lực của một người dùng và nguồn của nó', params: idParam },
    handler: async (req) => ok(await roleAssignmentService.effective(authOf(req), req.params.id)),
  });

  // [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): POST / PATCH người dùng trùng đường với action lõi ⇒ route phân luồng; hai bên vẫn đăng ký trong sổ action (không gắn HTTP)
  const thanTuDo = z.record(z.string(), z.unknown());
  const themId = (d: { user: { id: string } }) => ({ id: d.user.id, ...d });
  // @bizcity-route: phân luồng tạo người dùng — quyền users:write ở preHandler, action được chọn kiểm quyền + đầu vào lần nữa
  r.post('/api/v1/users', {
    preHandler: admin,
    schema: { tags, summary: 'Thêm người dùng: không có password ⇒ core.users.create (mật khẩu tạm, trả một lần); có password ⇒ khuôn cũ (ngừng dùng)', body: thanTuDo },
    handler: async (req, reply) => {
      if (req.body.password !== undefined) { markDeprecated(reply); return runCoreAction(userCreateLegacy, req.body, req, reply); }
      return runCoreAction(usersCreateAction, req.body, req, reply, themId);
    },
  });
  // @bizcity-route: phân luồng sửa người dùng — quyền users:write ở preHandler, action được chọn kiểm quyền + đầu vào lần nữa
  r.patch('/api/v1/users/:id', {
    preHandler: admin,
    schema: { tags, summary: 'Sửa người dùng: chỉ fullName / role ⇒ core.users.update; có password / isActive ⇒ khuôn cũ (ngừng dùng — dùng reset-password, lock / unlock)', params: idParam, body: thanTuDo },
    handler: async (req, reply) => {
      const input = { ...req.body, id: req.params.id };
      if (req.body.password !== undefined || req.body.isActive !== undefined) { markDeprecated(reply); return runCoreAction(userUpdateLegacy, input, req, reply); }
      // [2026-12-10 04:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b: giữ trường sessionsRevoked của khuôn cũ một bản — lõi thu hồi mọi phiên khi đổi vai chính
      const truoc = await accessRepository.findUser(db, authOf(req).tenantId, req.params.id);
      const doiVai = req.body.role !== undefined && truoc !== undefined && req.body.role !== truoc.role;
      return runCoreAction(usersUpdateAction, input, req, reply, (d: { user: { id: string } }) => ({ ...themId(d), sessionsRevoked: doiVai }));
    },
  });
  registerActions([userCreateLegacy, userUpdateLegacy, usersCreateAction, usersUpdateAction]);

  // [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): gán vai — thân có tenantRoleId / scopeType / scopeId ⇒ khuôn cũ của app (ngừng dùng); không có ⇒ core.roles.assign (role = khoá vai, scope { type, id })
  // @bizcity-route: phân luồng gán vai — quyền users:write ở preHandler, action được chọn kiểm quyền + đầu vào lần nữa
  r.post('/api/v1/users/:id/roles', {
    preHandler: admin,
    schema: { tags, summary: 'Gán vai bổ sung: có scope hoặc role là mã r-<slug> ⇒ core.roles.assign; còn lại (role hệ thống, tenantRoleId, scopeType / scopeId) ⇒ khuôn cũ (ngừng dùng)', params: idParam, body: thanTuDo },
    handler: async (req, reply) => {
      const input = { ...req.body, id: req.params.id };
      // [2026-12-10 06:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c: thân khuôn cũ chỉ có role (vai hệ thống) giống hệt thân lõi ⇒ chỉ đi lõi khi có dấu hiệu khuôn lõi (scope, hoặc role là mã vai riêng r-<slug>); còn lại giữ khuôn cũ một bản
      // [2026-12-27 07:12 AM Nguyễn Văn Thủy] HT12-CHUAN — thân có tenantRoleId luôn đi khuôn cũ (kiểm 'đúng một trong role / tenantRoleId'); trước đây có scope là sang lõi, lõi bỏ qua tenantRoleId và gán theo role (đóng góp)
      const khuonLoi = req.body.tenantRoleId === undefined && (req.body.scope !== undefined || (typeof req.body.role === 'string' && TENANT_ROLE_CODE_RE.test(req.body.role)));
      if (!khuonLoi) { markDeprecated(reply); return runCoreAction(roleAssignLegacy, input, req, reply); }
      await xacNhanTam(req, req.body);
      return runCoreAction(rolesAssignAction, input, req, reply);
    },
  });
  registerActions([roleAssignLegacy, roleRevokeLegacy, rolesAssignAction]);
  // [2026-12-10 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): bộ kiểm phạm vi cho core.roles.assign — không đăng ký thì lõi nhận MỌI id số dương (gán được theo chi nhánh / kho của đơn vị khác).
  //   Cùng luật với bản app (role-assignment.service): chi nhánh thuộc đơn vị; kho, nút sơ đồ tổ chức thuộc đơn vị và đang dùng.
  registerRoleScopeCheck(async (tx, tenantId, type, id) => {
    if (type === 'warehouse') {
      const w = await tx.selectFrom('warehouses').select('is_active').where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
      return !!w?.is_active;
    }
    const b = await tx.selectFrom('branches').select('is_active').where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
    return type === 'branch' ? !!b : !!b?.is_active;
  });

  await tenantRoleReadRoutes(app);
  mountActions(app, [
    ...API_KEY_ACTIONS, ...tenantRoleActions, ...coreRoleActions, rolesRevokeAction, // [2026-12-10 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): thu hồi chuyển sang core.roles.revoke (thu hồi lần hai: 200 + alreadyRevoked thay vì 409). Trước: [2026-12-10 06:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c: thu hồi giữ bản app (lõi trả 200 khi thu hồi lần hai, app 409; cùng đường cùng thân nên không phân luồng được) — đổi sang core.roles.revoke cùng 5d-2c-web. Trước: [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): thu hồi vai theo lõi (cùng đường, cùng thân)
    usersGetAction, usersLockAction, usersUnlockAction, usersClearLockoutAction, usersResetPasswordAction, usersSessionsRevokeAction, usersInviteResendAction, usersInviteRevokeAction, // [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b)
  ]);
}

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

// [2026-12-10 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): khuôn cũ tạo / sửa — gọi qua route phân luồng ở trên, gỡ ở bản phát hành sau
const userCreateLegacy: AnyActionDef = defineAction({
    id: 'core.user.create', title: 'Thêm người dùng', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: userCreateSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/users', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'user' },
    handler: (ctx, input) => accessService.createUserIn(ctx.data.tx, ctx.legacyAuth, input),
});
const userUpdateLegacy: AnyActionDef = defineAction({
    id: 'core.user.update', title: 'Sửa người dùng', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: (userUpdateSchema).merge(idParam), output: anyOut,
    expose: { http: { method: 'PATCH', path: '/api/v1/users/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'user', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...reqBody } = input;
      return accessService.updateUserIn(ctx.data.tx, ctx.legacyAuth, id, reqBody);
    },
});

export const accessWriteActions: AnyActionDef[] = [
  userCreateLegacy,
  userUpdateLegacy,
];

// [2026-11-05 06:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W1 (ADR-0027): gán / thu hồi vai trò bổ sung — không cho AI / MCP, chỉ người có users:write
// [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): khuôn cũ — gán qua route phân luồng; thu hồi thay bằng core.roles.revoke (cùng đường)
const roleAssignLegacy: AnyActionDef = defineAction({
    id: 'core.user.role-assign', title: 'Gán vai trò bổ sung cho người dùng', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: roleAssignSchema.merge(idParam), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/users/:id/roles', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'user', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...body } = input;
      return roleAssignmentService.assignIn(ctx.data.tx, ctx.legacyAuth, id, body);
    },
});
const roleRevokeLegacy: AnyActionDef = defineAction({
    id: 'core.user.role-revoke', title: 'Thu hồi vai trò bổ sung của người dùng', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: roleRevokeSchema.merge(idParam).extend({ assignmentId: idSchema }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/users/:id/roles/:assignmentId/revoke' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'user', objectId: (i) => String(i.id) },
    handler: (ctx, input) => roleAssignmentService.revokeIn(ctx.data.tx, ctx.legacyAuth, input.id, input.assignmentId, { reason: input.reason }),
});
accessWriteActions.push(roleAssignLegacy, roleRevokeLegacy);
