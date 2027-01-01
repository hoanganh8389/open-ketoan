// @bizcity-layer P permissions
// [2026-11-06 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 2 (ADR-0027 Phụ lục A, chữ chốt bước 3): route đọc + action ghi vai trò của đơn vị
// [2026-12-26 11:18 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò nền khoá sửa + đồng bộ theo chuẩn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * Vai trò của đơn vị:
 *   GET  /api/v1/roles                                    danh sách (số luật, số người giữ)
 *   GET  /api/v1/roles/matrix                             ma trận quyền × vai trò (Role Editor)
 *   GET  /api/v1/roles/:id                                chi tiết + luật (cả luật đã gỡ)
 *   POST /api/v1/roles                                    core.role.create
 *   PATCH /api/v1/roles/:id                               core.role.update (tên, bật / tắt; version hiện tại)
 *   POST /api/v1/roles/:id/rules                          core.role.rule-add (Cho đích danh / Cấm)
 *   POST /api/v1/roles/:id/rules/:ruleId/remove           core.role.rule-remove (lý do bắt buộc)
 * Quyền users:write, không cho AI / MCP. Gán vai trò cho người: core.user.role-assign (access.routes.ts).
 * [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): trỏ vai bằng MÃ ⇒ action lõi core.roles.* (mã vai riêng cũ của app vẫn trỏ được); trỏ bằng SỐ / thân khuôn cũ ⇒ bản của app
 *   + Deprecation (một bản phát hành). Tạo vai mã r-<slug> ⇒ core.roles.create. Danh sách, ma trận: bản của app (lõi chưa có ma trận — open-silk #577).
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authOf, requireAuthenticated, requirePermission } from '../../core/auth.js';
import { ok, idParamSchema, idSchema } from '../../core/http.js';
import { defineAction, registerActions, type AnyActionDef } from '@bizcity/platform/core/actions';
// [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c)
import { rolesArchiveAction, rolesCreateAction, rolesGetAction, rolesHistoryAction, rolesPermissionsAction, rolesUpdateAction, TENANT_ROLE_CODE_RE } from '@bizcity/platform/core/role-actions';
import { markDeprecated, runCoreAction } from '../auth/core-auth.js';
import { tenantRoleCreateSchema, tenantRoleUpdateSchema, tenantRuleAddSchema, tenantRuleRemoveSchema } from './access.schemas.js';
import { tenantRoleService } from './tenant-role.service.js';
import { xacNhanMatKhau, xacNhanSuaVai } from './tenant-role.service.js'; // [2026-12-23 02:40 AM Nguyễn Văn Thủy] HT12-CHUAN — TẠM: thêm quyền nhạy cảm vào vai hỏi mật khẩu khi đơn vị bật (đóng góp)
import { chanSuaVaiNen, vaiTroNen } from './tenant-role.service.js'; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — vai trò nền khoá sửa, đồng bộ theo chuẩn (đóng góp)
import { workspaceWhere } from '@bizcity/module-sdk'; // [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
import { Errors } from '../../core/errors.js'; // [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN — lọc nơi cho lệnh khai ghế (đóng góp)

const tags = ['Vai trò của đơn vị'];
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export async function tenantRoleReadRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const admin = requirePermission('users:write');
  r.get('/api/v1/roles', { preHandler: admin, schema: { tags, summary: 'Danh sách vai trò của đơn vị' }, handler: async (req) => ok(await tenantRoleService.list(authOf(req))) });
  r.get('/api/v1/roles/matrix', {
    preHandler: admin, schema: { tags, summary: 'Ma trận quyền × vai trò (Có / Cấm / —) cho Role Editor' },
    handler: async (req) => ok(await tenantRoleService.matrix(authOf(req))),
  });
  // [2026-12-22 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — danh mục quyền (chỉ tên quyền, không vai trò) cho hộp "Quyền của tôi" của mọi người đăng nhập (đóng góp)
  r.get('/api/v1/roles/catalog', {
    preHandler: requireAuthenticated(), schema: { tags, summary: 'Danh mục quyền (khoá, tên, phân hệ) — không kèm vai trò' },
    handler: async () => ok({ permissions: tenantRoleService.catalog() }),
  });
  // [2026-12-23 05:30 PM Nguyễn Văn Thủy] HT12-CHUAN — TẠM: xác nhận mật khẩu ngay lúc tích quyền nhạy cảm (đóng góp)
  // @bizcity-route: chỉ kiểm mật khẩu của chính người đăng nhập và đánh dấu phiên vừa xác nhận — không ghi dữ liệu nghiệp vụ
  r.post('/api/v1/roles/xac-nhan-mat-khau', {
    preHandler: requireAuthenticated(), schema: { tags, summary: 'Xác nhận mật khẩu của chính mình trước khi cấp quyền nhạy cảm (phiên được coi là vừa xác nhận 10 phút)', body: z.object({ matKhau: z.string().min(1).max(200) }) },
    handler: async (req) => { await xacNhanMatKhau(req, req.body.matKhau); return ok({ ok: true }); },
  });
  // [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): :id là số ⇒ chi tiết của app (ngừng dùng); là mã ⇒ core.roles.get
  const laSo = (x: string) => /^\d+$/.test(x);
  const thamSo = z.object({ id: z.string().min(1).max(60) });
  r.get('/api/v1/roles/:id', {
    preHandler: admin, schema: { tags, summary: 'Một vai trò: :id là mã ⇒ core.roles.get; là số ⇒ khuôn cũ của app kèm luật (ngừng dùng)', params: thamSo },
    handler: async (req, reply) => {
      if (!laSo(req.params.id)) return runCoreAction(rolesGetAction, { key: req.params.id }, req, reply);
      markDeprecated(reply);
      return ok(await tenantRoleService.get(authOf(req), req.params.id));
    },
  });
  const thanTuDo = z.record(z.string(), z.unknown());
  // @bizcity-route: phân luồng tạo vai — quyền users:write ở preHandler, action được chọn kiểm quyền + đầu vào lần nữa
  r.post('/api/v1/roles', {
    preHandler: admin, schema: { tags, summary: 'Tạo vai của đơn vị: mã r-<slug> ⇒ core.roles.create; mã khác ⇒ khuôn cũ (ngừng dùng)', body: thanTuDo },
    handler: async (req, reply) => {
      if (typeof req.body.code === 'string' && TENANT_ROLE_CODE_RE.test(req.body.code)) return runCoreAction(rolesCreateAction, await xacNhanSuaVai(req, req.body), req, reply);
      markDeprecated(reply);
      return runCoreAction(roleCreateLegacy, req.body, req, reply);
    },
  });
  // @bizcity-route: phân luồng sửa vai — quyền users:write ở preHandler, action được chọn kiểm quyền + đầu vào lần nữa
  r.patch('/api/v1/roles/:id', {
    preHandler: admin, schema: { tags, summary: 'Sửa vai: :id là mã ⇒ core.roles.update (label, addRules, removeRules); là số hoặc có isActive ⇒ khuôn cũ (ngừng dùng)', params: thamSo, body: thanTuDo },
    handler: async (req, reply) => {
      if (!laSo(req.params.id) && req.body.isActive === undefined) chanSuaVaiNen(req.params.id);
      if (!laSo(req.params.id) && req.body.isActive === undefined) return runCoreAction(rolesUpdateAction, { ...(await xacNhanSuaVai(req, req.body)), key: req.params.id }, req, reply);
      markDeprecated(reply);
      return runCoreAction(roleUpdateLegacy, { ...req.body, id: req.params.id }, req, reply);
    },
  });
  // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — danh sách vai trò nền chuẩn (vị trí, phạm vi, ai cấp) cho HT12 và Cài đặt mua hàng (đóng góp)
  r.get('/api/v1/roles/vai-tro-nen', {
    preHandler: requireAuthenticated(), schema: { tags, summary: 'Vai trò nền do hệ thống khai sẵn: mã, tên, nhóm, phạm vi, ai cấp, thời hạn sửa (không kèm quyền)' },
  // [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — tệp nền đổi derived → permissions, bỏ baseRole (đóng góp)
    handler: async () => ok(vaiTroNen().map(({ permissions: _p, ...v }) => v)),
  });
  // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — bản cập nhật chờ áp dụng, HT12 hiện trước khi người có quyền bấm
  r.get('/api/v1/roles/vai-tro-nen/xem-truoc', {
    preHandler: admin, schema: { tags, summary: 'Xem trước bản cập nhật vai trò nền: mỗi vai thêm / bớt quyền gì, mấy người giữ (không ghi)' },
    handler: async (req) => ok(await tenantRoleService.xemTruocNen(authOf(req))),
  });
  registerActions([roleCreateLegacy, roleUpdateLegacy, rolesCreateAction, rolesUpdateAction, rolesGetAction]);
}

/** [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): action lõi ở đường mới (không trùng đường của app). */
export const coreRoleActions: AnyActionDef[] = [rolesPermissionsAction, rolesHistoryAction, rolesArchiveAction];

// [2026-12-10 05:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c (Q046-15, DOT-2 §5d-2c): khuôn cũ tạo / sửa — gọi qua route phân luồng ở trên, gỡ ở bản phát hành sau
const roleCreateLegacy: AnyActionDef = defineAction({
    id: 'core.role.create', title: 'Tạo vai trò của đơn vị', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: tenantRoleCreateSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/roles', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant_role' },
    handler: (ctx, input) => tenantRoleService.createIn(ctx.data.tx, ctx.legacyAuth, input),
});
const roleUpdateLegacy: AnyActionDef = defineAction({
    id: 'core.role.update', title: 'Sửa tên / bật tắt vai trò của đơn vị', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: tenantRoleUpdateSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'PATCH', path: '/api/v1/roles/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant_role', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...body } = input;
      return tenantRoleService.updateIn(ctx.data.tx, ctx.legacyAuth, id, body);
    },
});

const dongBoNen: AnyActionDef = defineAction({
    id: 'core.role.base-sync', title: 'Cập nhật vai trò nền theo chuẩn', tags,
    permission: 'users:write', effect: 'write', seat: 'optional', sideEffects: ['settings'], idempotency: 'natural',
    // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — bắt buộc lý do và dấu của bản đã xem trước
    input: z.object({ dau: z.string().length(32), reason: tenantRuleRemoveSchema.shape.reason, confirmPassword: z.string().min(1).max(200).optional() }).strict(), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/roles/vai-tro-nen/dong-bo' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant_role' },
    // [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN — khai ghế (SC-ACT-3) thì phải lọc nơi: việc cả đơn vị nên cần quyền toàn đơn vị (đóng góp)
    handler: async (ctx, input) => {
      await workspaceWhere(ctx, 'users:write', { branch: 'branch_id' });
      if (!ctx.legacyAuth.permissions.has('users:write')) throw Errors.forbidden('Cập nhật vai trò nền là việc của cả đơn vị — cần quyền quản trị người dùng toàn đơn vị');
      return tenantRoleService.dongBoNenIn(ctx.data.tx, ctx.legacyAuth, input);
    },
});

/** Mount qua mountActions: thêm / gỡ luật khuôn cũ (web chuyển sang PATCH addRules / removeRules ở 5d-2c-web). */
export const tenantRoleActions: AnyActionDef[] = [
  dongBoNen,
  defineAction({
    id: 'core.role.rule-add', title: 'Thêm luật Cho / Cấm cho vai trò của đơn vị', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: tenantRuleAddSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/roles/:id/rules', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant_role', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...body } = input;
      return tenantRoleService.ruleAddIn(ctx.data.tx, ctx.legacyAuth, id, body);
    },
  }),
  defineAction({
    id: 'core.role.rule-remove', title: 'Gỡ luật của vai trò của đơn vị', tags,
    permission: 'users:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: tenantRuleRemoveSchema.merge(idParamSchema).extend({ ruleId: idSchema }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/roles/:id/rules/:ruleId/remove' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant_role', objectId: (i) => String(i.id) },
    handler: (ctx, input) => tenantRoleService.ruleRemoveIn(ctx.data.tx, ctx.legacyAuth, input.id, input.ruleId, input.reason),
  }),
];
