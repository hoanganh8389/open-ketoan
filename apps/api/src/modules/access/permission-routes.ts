// @bizcity-layer P permissions
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-22 06:50 PM Nguyễn Văn Thủy] KHUNG-ERP — API danh mục quyền + vòng đời + phiếu dở của tôi, thay so-chuc-nang.ts (đóng góp)
// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — bỏ GET /api/v1/workspace tự viết: đường này của lõi (createServer({ workspace: true })); việc cần làm khai ở desks.ts (đóng góp)
/**
 * ============================================================================================================================
 * DANH MỤC QUYỀN + PHIẾU DỞ CỦA TÔI (API)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   GET /api/v1/permissions                  danh mục quyền khai ở modules/phan-quyen/permissions (HT12 dựng bảng phân quyền)
 *   GET /api/v1/permissions/workflows        vòng đời chứng từ: trạng thái, bước, mã quyền từng bước
 *   GET /api/v1/permissions/access           quyền của TÔI: mã quyền + chi nhánh làm việc (HT12, khai triển theo cây) + vai trò / quyền tại từng chi nhánh
 *   GET /api/v1/permissions/access/:userId   như trên cho một người dùng khác (cần users:write) — POS / phân hệ khác hỏi "nhân viên này được gì, ở shop nào"
 *   GET /api/v1/documents/my-drafts?branch=  phiếu nháp / chờ duyệt do chính tôi lập (khối `my-drafts` của bàn làm việc)
 *   GET /api/v1/documents/flow?from=&to=     luồng chứng từ thật (loại nào sinh loại nào, bao nhiêu) cho Sơ đồ ERP — document-flow.ts
 *   GET /api/v1/documents/people?docRef=     người tham gia chứng từ (lập / sửa / ký / duyệt / huỷ) + đang chờ ai — document-people.ts
 *   GET /api/v1/trinh-duyet                  trình duyệt chứng từ: bước gửi, các cấp duyệt, chính sách cấp theo số tiền — trinh-duyet.ts
 *   GET/PUT /api/v1/approval-flows[/:type]    quy trình duyệt: các cấp của từng loại chứng từ (tên, vai trò, ngưỡng) — approval-flow.ts
 * Bàn làm việc (việc cần làm theo ghế) là của lõi: GET /api/v1/workspace…; nguồn + bàn theo vai khai ở desks.ts.
 * ============================================================================================================================
 */
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { requireAuthenticated, requirePermission, type AuthContext } from '@bizcity/platform/core/auth';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { db } from '../../db/client.js';
import { gheCuaToi, quyenTaiTungChiNhanh, quyenTheoChiNhanh } from './quyen-chi-nhanh.js';
import { roleAssignmentService } from './role-assignment.service.js';
import { permissionFiles } from './permissions.js';
import { vaiTroNen } from './tenant-role.service.js';
import { allWorkflows } from './workflows.js';
import './desks.js';
import { documentPeople, nguoiLamDuoc, type AccessFn } from './document-people.js';
import { documentFlow } from './document-flow.js';
// [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — bàn làm việc theo vai: việc gom theo ghế, số của phạm vi, mẫu bàn, khối ẩn (đóng góp)
import { defineAction, mountActions, registerActions } from '@bizcity/platform/core/actions';
import { banLamViecActions, banLamViecRoutes } from './ban-lam-viec.js';
import { trinhDuyetActions } from './trinh-duyet.js'; // [2026-12-29 08:58 PM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
import { approvalFlowActions } from './approval-flow.js'; // [2026-12-30 02:06 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW (giao quyền: Nguyễn Văn Thủy đóng dấu thay)

/** Loại chứng từ → nơi mở phiếu dở. */
const OPEN_DOC: Record<string, string> = {
  'purchase.order': '/mua-hang/tong-hop?loai=order', 'inventory.receipt': '/mua-hang/tong-hop?loai=receipt', 'purchase.cost': '/mua-hang/tong-hop?loai=cost',
  'inventory.issue': '/mua-hang/tong-hop?loai=issue', 'inventory.exchange': '/mua-hang/tong-hop?loai=exchange', 'finance.payment': '/mua-hang/tong-hop?loai=payment',
  'purchase.rebate': '/mua-hang/thuong', 'inventory.transfer': '/kho/chuyen-kho', 'accounting.journal': '/nghiep-vu/phieu-ke-toan',
  'sales.invoice': '/app/phieu-ban/don-dat-hang', 'purchase.contract': '/mua-hang/hop-dong', 'pricing.policy': '/mua-hang/chinh-sach',
};

// ─── Quyền của một người: vai trò + chi nhánh làm việc như HT12 khai (Toàn đơn vị / chọn trên cây) ─────────────────────────
// Tích một nút cha trên cây đơn vị = làm việc ở mọi chi nhánh con của nút đó (vùng khai triển theo cây).
/** Một lần gán vai trò ở HT12, còn hiệu lực hôm nay. */
export interface Assignment {
  /** 'primary' = vai trò chính; còn lại = id lần gán. */
  id: string; role: string | null; tenantRoleId: string | null; label: string | null; kind: 'role' | 'restriction';
  /** Nơi gán: tenant (Toàn đơn vị) / org_unit (nút cha trên cây) / branch / warehouse; branchCodes = chi nhánh áp dụng, null = mọi chi nhánh. */
  scope: { type: string; code: string | null; name: string | null; branchCodes: string[] | null };
  validFrom: string | null; validTo: string | null;
}
/** Một chi nhánh làm việc: vai trò được gán ở đó, quyền CỘNG THÊM tại đó (ngoài `permissions`), quyền bị Cấm tại đó. */
export interface WorkingBranch { code: string; name: string; roles: string[]; extra: string[]; denied: string[] }
export interface UserAccess {
  userId: string; primaryRole: string; roles: string[];
  /** Mã quyền dùng được ở MỌI nơi người đó làm việc (vai trò chính + vai trò gán Toàn đơn vị). */
  permissions: string[];
  /** Tích Toàn đơn vị (hoặc chủ đơn vị): làm việc ở mọi chi nhánh. */
  wholeTenant: boolean;
  /** Chi nhánh làm việc (đã khai triển theo cây), kèm vai trò và quyền tại đó. */
  branches: WorkingBranch[];
  /** Các lần gán gốc, đúng như HT12 lưu. */
  assignments: Assignment[];
}
async function accessOf(auth: AuthContext, permissions: readonly string[], primaryRole: string, roles: readonly string[]): Promise<UserAccess> {
  const uid = auth.actor.slice(5);
  const [ghe, tai] = await Promise.all([gheCuaToi(auth.tenantId, uid), quyenTaiTungChiNhanh(auth, uid)]);
  const assignments: Assignment[] = ghe.ghe.filter((g) => g.trangThai === 'hieu-luc').map((g) => ({
    id: g.id === 'chinh' ? 'primary' : g.id, role: g.vaiTro, tenantRoleId: g.vaiTroDonVi, label: g.ten, kind: g.loai === 'han-che' ? 'restriction' : 'role',
    scope: { type: g.phamVi.kieu, code: g.phamVi.ma, name: g.phamVi.ten, branchCodes: g.phamVi.chiNhanh }, validFrom: g.tuNgay, validTo: g.denNgay }));
  const placed = assignments.filter((a) => a.id !== 'primary');
  const wholeTenant = ADMIN.has(primaryRole) || placed.some((a) => a.kind === 'role' && a.scope.type === 'tenant');
  const codes = [...new Set(placed.flatMap((a) => a.scope.branchCodes ?? []))].sort();
  const names = codes.length ? new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ANY(${codes}::text[])`.execute(db)).rows.map((r) => [r.code, r.name])) : new Map<string, string>();
  return {
    userId: uid, primaryRole, roles: [...roles], permissions: [...permissions].sort(), wholeTenant,
    branches: codes.map((code) => ({
      code, name: names.get(code) ?? '',
      roles: [...new Set(placed.filter((a) => a.kind === 'role' && a.scope.branchCodes?.includes(code)).map((a) => a.label ?? a.role ?? ''))],
      extra: [...(tai.theoChiNhanh[code] ?? [])].sort(), denied: [...(tai.camTheoChiNhanh[code] ?? [])].sort(),
    })),
    assignments,
  };
}
const ADMIN = new Set(['owner']);
// [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — export để vùng việc của khung chứng từ dùng lại "ai làm được" (không chép luật quyền)
/** Quyền hiệu lực của một người dùng khác (như GET /permissions/access/:userId); người đã khoá trả null. */
export const accessFor: AccessFn = async (auth, userId) => {
  const e = await roleAssignmentService.effective(auth, userId);
  if (!e.isActive) return null;
  const target = { ...auth, kind: 'user', actor: `user:${e.userId}`, role: e.primaryRole, roles: e.roles, permissions: new Set(e.permissions) } as AuthContext;
  return accessOf(target, e.permissions, e.primaryRole, e.roles);
};

// [2027-01-02 09:25 AM kiennt] NT-KHO-020 — module hỏi "ai đang có quyền này ở chi nhánh này" (ô Người đếm của kiểm kê) (đóng góp)
/**
 * Action đọc nội bộ: module gọi chéo (ctx.actions.call) để dựng ô chọn người theo quyền HT12. KHÔNG mở HTTP / MCP / AI.
 * Quyền chỉ cần đăng nhập vì người hỏi là module: module tự kiểm quyền và phạm vi chi nhánh của người gọi trước khi hỏi.
 * Luật quyền dùng chung `nguoiLamDuoc`, không chép lại. Chỉ trả tên và vai trò, không trả email.
 */
export const permissionPeople = defineAction({
  id: 'access.permission.people', title: 'Người đang có một quyền tại chi nhánh (module khác gọi)', tags: ['Phân quyền'],
  permission: 'core:signed-in', effect: 'read', idempotency: 'none',
  input: z.object({ permission: z.string().trim().min(3).max(120), branchCode: z.string().trim().min(1).max(32) }),
  output: z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() })) }),
  expose: { mcp: false, ai: 'deny' },
  handler: async (ctx, i) => {
    const people = (await nguoiLamDuoc(ctx.legacyAuth, [i.permission], i.branchCode, accessFor)).get(i.permission) ?? [];
    return { items: people.map((u) => ({ id: `user:${u.userId}`, name: u.name, role: u.vaiTro })) };
  },
});

export async function permissionRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, banLamViecActions);
  mountActions(app, trinhDuyetActions);
  mountActions(app, approvalFlowActions);
  registerActions([permissionPeople]);
  banLamViecRoutes(app);
  app.get('/api/v1/permissions/access', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Quyền của tôi: mã quyền hiệu lực, chi nhánh (shop) được làm, quyền thêm / bị cấm ở từng chi nhánh' },
    handler: async (req) => {
      const auth = req.auth;
      if (!auth || auth.kind !== 'user') throw Errors.unauthorized();
      return ok(await accessOf(auth, [...auth.permissions], auth.role ?? '', auth.roles ?? [auth.role ?? '']));
    },
  });

  app.get('/api/v1/permissions/access/:userId', {
    preHandler: requirePermission('users:write'),
    schema: { tags: ['Phân quyền'], summary: 'Quyền của một người dùng: mã quyền hiệu lực, chi nhánh (shop) được làm, quyền thêm / bị cấm ở từng chi nhánh' },
    handler: async (req) => {
      const auth = req.auth!;
      const { userId } = req.params as { userId: string };
      if (!/^\d{1,18}$/.test(userId)) throw Errors.validation('userId không hợp lệ');
      const e = await roleAssignmentService.effective(auth, userId);
      const target = { ...auth, kind: 'user', actor: `user:${e.userId}`, role: e.primaryRole, roles: e.roles, permissions: new Set(e.permissions) } as AuthContext;
      return ok(await accessOf(target, e.permissions, e.primaryRole, e.roles));
    },
  });

  /** Tên các vị trí nền giữ trực tiếp một quyền. */
  const giu = new Map<string, string[]>();
  for (const v of vaiTroNen()) for (const p of v.permissions) giu.set(p, [...(giu.get(p) ?? []), v.label]);
  /** Vị trí giữ quyền: trực tiếp, hoặc qua quyền lõi impliedBy (cùng luật P10 của cổng quyền). */
  const viTriGiu = (key: string, impliedBy?: string): string[] => [...new Set([...(giu.get(key) ?? []), ...(impliedBy ? giu.get(impliedBy) ?? [] : [])])];

  app.get('/api/v1/permissions', {
    preHandler: requirePermission('catalog:read'),
    // [2026-12-27 07:22 AM Nguyễn Văn Thủy] HT12-CHUAN — tệp quyền không còn vai trò mặc định: mỗi quyền kèm vị trí nền đang giữ (vai-tro-nen.json) cho Sơ đồ ERP (đóng góp)
    schema: { tags: ['Phân quyền'], summary: 'Danh mục quyền: module → nhóm → quyền (mã, nhãn, rủi ro, quyền lõi kéo theo, vị trí nền đang giữ) + vòng đời của nhóm' },
    handler: async () => ok(permissionFiles().map((f) => ({ ...f, groups: f.groups.map((g) => ({ ...g, permissions: g.permissions.map((p) => ({ ...p, viTri: viTriGiu(p.key, p.impliedBy) })) })) }))),
  });

  app.get('/api/v1/permissions/workflows', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Vòng đời chứng từ: trạng thái, bước chuyển, mã quyền gác từng bước' },
    handler: async () => ok(allWorkflows()),
  });

  // [2026-12-23 03:10 AM Nguyễn Văn Thủy] BL-25 — số liệu Sơ đồ ERP: luồng chứng từ trong phạm vi chi nhánh làm việc (đóng góp)
  app.get('/api/v1/documents/flow', {
    preHandler: requirePermission('documents:read'),
    schema: { tags: ['Phân quyền'], summary: 'Luồng chứng từ cho Sơ đồ ERP: số chứng từ theo loại × trạng thái, cạnh cha → con theo loại (gộp liên kết chứng từ), số đã lên sổ cái' },
    handler: async (req) => {
      const q = (req.query ?? {}) as { from?: unknown; to?: unknown; branch?: unknown };
      const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : undefined);
      return ok(await documentFlow(req.auth!, { from: str(q.from, /^\d{4}-\d{2}-\d{2}$/), to: str(q.to, /^\d{4}-\d{2}-\d{2}$/), branch: str(q.branch, /^[\w.-]{1,60}$/) }));
    },
  });

  // [2026-12-23 02:10 AM Nguyễn Văn Thủy] BL-25 — vết nhân sự trên chứng từ: truy trách nhiệm, đang chờ ai (đóng góp)
  app.get('/api/v1/documents/people', {
    preHandler: requirePermission('documents:read'),
    schema: { tags: ['Phân quyền'], summary: 'Người tham gia chứng từ: ai lập / sửa / ký / duyệt / huỷ, lúc nào; bước đang chờ và những người làm được bước đó tại chi nhánh của chứng từ' },
    handler: async (req) => {
      const auth = req.auth!;
      const { docRef } = (req.query ?? {}) as { docRef?: unknown };
      if (typeof docRef !== 'string' || !/^[\w.-]{1,80}:[^\s]{1,120}$/.test(docRef)) throw Errors.validation('docRef không hợp lệ');
      const out = await documentPeople(auth, docRef, accessFor);
      if (!out) throw Errors.notFound(`chứng từ ${docRef}`);
      return ok(out);
    },
  });

  // [2026-12-30 12:29 AM Johnny Chu - Chu Hoàng Anh] VFER-G3B — phiếu dở CỦA CHÍNH MÌNH (khối bắt buộc của bàn làm việc): chỉ cần đăng nhập; trước gác documents:read
  //   nên kế toán quỹ, giám đốc chi nhánh… (không có quyền chung đó) mở bàn làm việc bị 403. Lệnh tự lọc người lập = mình, trong phạm vi chi nhánh (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  app.get('/api/v1/documents/my-drafts', {
    preHandler: requireAuthenticated(),
    schema: { tags: ['Phân quyền'], summary: 'Phiếu nháp / chờ duyệt do chính tôi lập, trong phạm vi chi nhánh đang làm' },
    handler: async (req) => {
      const auth = req.auth;
      if (!auth || auth.kind !== 'user') throw Errors.unauthorized();
      const q0 = (req.query ?? {}) as { branch?: unknown };
      const branch = typeof q0.branch === 'string' && /^[\w.-]{1,60}$/.test(q0.branch) ? q0.branch : '';
      const q = await quyenTheoChiNhanh(auth);
      // null = cả đơn vị; đang làm ở một chi nhánh thì chỉ phiếu của chi nhánh đó.
      const scope = branch ? [branch] : q.branches;
      if (scope !== null && !scope.length) return ok([]);
      const uid = auth.actor.startsWith('user:') ? auth.actor.slice(5) : '';
      // Người lập ghi mã user:<id> hoặc tên hiển thị — dữ liệu cũ lẫn hai kiểu.
      const name = uid ? (await sql<{ full_name: string }>`SELECT full_name FROM users WHERE id = ${uid}::bigint`.execute(db)).rows[0]?.full_name ?? '' : '';
      const rows = (await sql<{ doc_ref: string; doc_type: string; doc_no: string; doc_date: string | null; title: string; status: string; total: string; branch_code: string }>`
        SELECT doc_ref, doc_type, doc_no, doc_date::text, title, status, total::text, branch_code FROM business_documents
         WHERE tenant_id = ${auth.tenantId} AND status IN ('draft', 'pending') AND created_by = ANY(${[`user:${uid}`, name].filter((x) => x && x !== 'user:')}::text[])
           ${scope === null ? sql`` : sql`AND branch_code = ANY(${scope}::text[])`}
         ORDER BY updated_at DESC LIMIT 15`.execute(db)).rows;
      return ok(rows.map((r) => ({ docRef: r.doc_ref, docType: r.doc_type, docNo: r.doc_no, date: r.doc_date, title: r.title, status: r.status, total: Number(r.total), branch: r.branch_code, openAt: OPEN_DOC[r.doc_type] ?? null })));
    },
  });
}
