// @bizcity-layer P module-sdk
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-26 12:39 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: không gian làm việc (thu hẹp quyền), việc theo khâu duyệt vào hàng việc, phạm vi bàn làm việc gọn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-21 10:30 AM kiennt] BL-17 — mine thêm việc theo ghế (năm nhóm, số đếm = số dòng; chuyển kho, nộp tiền đúng phía) và tham số branchCodes; action core.queue.unassigned (đóng góp)
// [2026-11-08 09:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2c (S031-22, chữ chốt PHASE-031 · 00 §10): nguồn policy_review, cờ policy, action core.queue.policy-review.ack
// [2026-11-06 08:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-31: hàng việc — tổng hợp, danh sách, việc của tôi trên khung nhìn bizcity_read.document_queue (chữ chốt: docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/23-HANG-VIEC.md)
/**
 * HÀNG VIỆC — chứng từ đang mở cần ai đó làm gì (nháp, chờ duyệt, đã duyệt chưa ghi nhận, ở bể chờ, bị chặn). Chỉ đọc.
 *   GET /api/v1/queue/summary   core.queue.summary   đếm theo nhóm trạng thái, cờ, nguồn, tuổi
 *   GET /api/v1/queue/items     core.queue.items     danh sách, cũ nhất trước, phân trang theo con trỏ
 *   GET /api/v1/queue/mine      core.queue.mine      việc của người đang đăng nhập + mảng `viec` cho thanh "Việc cần làm"
 *                                                    + `tasks` / `counts` theo ghế, đúng phía (BL-17, phần "việc theo ghế" bên dưới)
 *   GET /api/v1/queue/unassigned core.queue.unassigned việc đang mở không ai (trừ chủ đơn vị) làm được — HT12 thẻ Người dùng
 * Nguồn: view `bizcity_read.document_queue` (migration 0076) gộp payment_requests, purchase_documents, accounting_events (pending /
 * error), intake_inbox (open). Không có nội dung chứng từ. Mọi truy vấn lọc `tenant_id` (R-TEN).
 *
 * Chưa làm: lọc theo phạm vi chi nhánh / kho của người dùng (cần `scopeOf` của PHASE-028 được nối vào đường yêu cầu) — hôm nay người
 * xem thấy hàng việc của cả đơn vị theo quyền. Tách nhiệm: `mine` chỉ ẩn việc của chính người lập khỏi "Chờ bạn duyệt" (lựa chọn hiển
 * thị); hai luồng chưa bật `sod` nên hệ thống chưa chặn tự duyệt.
 */
import { sql, type RawBuilder } from 'kysely';
import { z } from 'zod';
import { defineAction, type AnyActionDef } from '../../core/actions.js';
import { Errors } from '../../core/errors.js';
import { ADMIN_ROLES, effectivePermissionsWithTenantRoles, impliersOf, type AuthContext, type Permission } from '@bizcity/platform/core/auth';
import { extraAuthz, forgetRoles } from '@bizcity/platform/core/security/role-assignments';
import type { Role } from '@ketoan/contracts';
import { db } from '../../db/client.js';
import { biCam, quyenTheoChiNhanh, thamSoChiNhanh } from '../access/quyen-chi-nhanh.js';
import { perm } from '../access/permissions.js';

const tags = ['Hàng việc'];

export const QUEUE_SOURCES = ['payment_request', 'purchase_document', 'accounting_event', 'intake', 'policy_review'] as const;
export const QUEUE_GROUPS = ['draft', 'pending', 'approved'] as const;
export const QUEUE_FLAGS = ['held', 'blocked', 'returned', 'policy'] as const;
export const QUEUE_AGES = ['d1', 'd3', 'd7', 'over7'] as const;
type Source = (typeof QUEUE_SOURCES)[number];
/** Quyền dạng `<module>:<việc>` (khớp kiểu của `ctx.can`). */
export type Perm = `${string}:${string}`;

/** Tuổi (ngày dương lịch giờ Việt Nam) tính từ lúc bắt đầu chờ ở trạng thái hiện tại. */
const AGE_SQL = sql`((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (waiting_since AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`;
const WS_TEXT = sql`to_char(waiting_since AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export function ageBucket(days: number): (typeof QUEUE_AGES)[number] {
  return days <= 1 ? 'd1' : days <= 3 ? 'd3' : days <= 7 ? 'd7' : 'over7';
}

/** Màn hình để bấm vào: MỘT bảng ánh xạ duy nhất (PHASE-030 · 23 §2.2). */
export function queuePath(source: Source, statusRaw: string): string {
  switch (source) {
    case 'payment_request': return '/cong-no/yeu-cau-thanh-toan';
    case 'purchase_document': return `/mua-hang/chung-tu?trang-thai=${encodeURIComponent(statusRaw)}`;
    default: return '/chung-tu';
  }
}

/** Nhóm của thanh mép phải (apps/web/src/layout/rail/useViec.ts). */
const RAIL_GROUPS: Record<Source, string[]> = {
  payment_request: ['cong-no'], purchase_document: ['mua-hang'], accounting_event: ['tong-hop'], intake: ['tong-hop'], policy_review: ['tong-hop'],
};

/** Quyền làm bước tiếp theo, đúng như thi hành hôm nay (chuyển sang `authorize` của PHASE-028 khi cầu nối có — R-WF-15). */
const NEXT_PERMISSION: Record<string, Perm> = {
  'payment_request:submitted': 'payments:approve',
  'payment_request:approved1': 'payments:approve-final',
  'payment_request:approved': 'documents:write',
  'purchase_document:pending_approval': 'documents:write',
  'accounting_event:pending': 'documents:write',
  'accounting_event:error': 'documents:write',
  'intake:open': 'documents:write',
  'policy_review:posted': 'documents:write',
};

const SOURCE_LABEL: Record<Source, string> = {
  payment_request: 'Đề nghị thanh toán', purchase_document: 'Phiếu mua', accounting_event: 'Chứng từ', intake: 'Chứng từ ở bể chờ', policy_review: 'Chứng từ chờ kế toán xem chính sách',
};

const where = (parts: RawBuilder<unknown>[]) => sql.join(parts, sql` AND `);
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// ── việc của tôi (hàm thuần, kiểm thử không cần CSDL) ─────────────────────────────────────────────────────────────────────

export type ViecLevel = 'error' | 'warn' | 'info';
export interface Viec { key: string; level: ViecLevel; text: string; count: number; amount?: number; path: string; groups: string[] }
export interface MineRow { source: Source; statusRaw: string; statusGroup: string; flag: string | null; mine: boolean; count: number; amount: number; oldestDays: number; branchCode?: string | null }
export type MinePart = 'returned' | 'drafts' | 'waiting' | 'toApprove' | 'blocked' | 'held' | 'policy';
export interface MineEntry { part: MinePart; source: Source; statusRaw: string; count: number; amount: number; oldestDays: number }

const PART_LEVEL: Record<MinePart, (oldest: number) => ViecLevel> = {
  returned: () => 'warn',
  drafts: (o) => (o > 3 ? 'warn' : 'info'),
  waiting: () => 'info',
  toApprove: (o) => (o > 7 ? 'error' : 'warn'),
  blocked: () => 'error',
  held: () => 'warn',
  policy: () => 'info',
};

function partText(part: MinePart, source: Source, statusRaw: string): string {
  const s = SOURCE_LABEL[source];
  switch (part) {
    case 'returned': return `${s} bị trả lại, cần sửa`;
    case 'drafts': return `${s} nháp chưa trình`;
    case 'waiting': return `${s} đang chờ người duyệt`;
    case 'blocked': return source === 'accounting_event' ? 'Chứng từ lỗi cần ghi sổ lại' : `${s} bị chặn`;
    case 'policy': return `${s}, cần xem`;
    case 'held': return source === 'intake' ? 'Ở bể chờ, cần sửa rồi nộp lại' : 'Chứng từ chờ định khoản (ACC14)';
    case 'toApprove':
      if (source === 'payment_request' && statusRaw === 'approved') return 'Đề nghị thanh toán đã duyệt, chờ chi tiền';
      if (source === 'payment_request' && statusRaw === 'approved1') return 'Đề nghị thanh toán chờ bạn duyệt cấp 2';
      return `${s} chờ bạn duyệt`;
  }
}

// [2026-12-22 11:00 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-9: quyền xét TẠI chi nhánh của dòng (cùng ghế với tasks / counts) — một tập dòng cho mọi số đếm (đóng góp)
/** Gộp các dòng tổng hợp thành phần việc của người dùng theo bảng §2.3 của PHASE-030 · 23. `can(p, chiNhánh)`: quyền tại chi nhánh của dòng. */
export function buildMine(rows: MineRow[], can: (permission: Perm, branchCode?: string | null) => boolean): { entries: MineEntry[]; viec: Viec[] } {
  const acc = new Map<string, MineEntry>();
  const add = (part: MinePart, r: MineRow) => {
    const k = `${part}:${r.source}:${r.statusRaw}`;
    const e = acc.get(k) ?? { part, source: r.source, statusRaw: r.statusRaw, count: 0, amount: 0, oldestDays: 0 };
    e.count += r.count; e.amount += r.amount; e.oldestDays = Math.max(e.oldestDays, r.oldestDays);
    acc.set(k, e);
  };
  for (const r of rows) {
    if (r.flag === 'blocked' || r.flag === 'held' || r.flag === 'policy') { if (can('documents:write', r.branchCode)) add(r.flag, r); continue; }
    if (r.mine) {
      if (r.flag === 'returned') add('returned', r);
      else if (r.statusGroup === 'draft') add('drafts', r);
      else if (r.statusGroup === 'pending') add('waiting', r);
      continue;
    }
    // việc của người khác: chỉ hiện nếu tôi có quyền làm bước tiếp theo
    const need = NEXT_PERMISSION[`${r.source}:${r.statusRaw}`];
    if ((r.statusGroup === 'pending' || r.statusGroup === 'approved') && !r.flag && need && can(need, r.branchCode)
      && (r.source === 'payment_request' || r.source === 'purchase_document')) add('toApprove', r);
  }
  const order: MinePart[] = ['blocked', 'toApprove', 'returned', 'held', 'policy', 'waiting', 'drafts'];
  const entries = [...acc.values()].sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.source.localeCompare(b.source));
  const viec: Viec[] = entries.map((e) => ({
    key: `hv:${e.part}:${e.source}:${e.statusRaw}`,
    level: PART_LEVEL[e.part](e.oldestDays),
    text: partText(e.part, e.source, e.statusRaw),
    count: e.count,
    ...(e.amount ? { amount: e.amount } : {}),
    path: queuePath(e.source, e.statusRaw),
    groups: RAIL_GROUPS[e.source],
  }));
  return { entries, viec };
}

// ── việc theo ghế (BL-17) ───────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-21 10:30 AM kiennt] BL-17 — việc đúng ghế, đúng phía (đóng góp)
/**
 * VIỆC THEO GHẾ (BL-17, thiết kế B-lite của PHASE-028 · 82): ghế = vai trò @ phạm vi. Chưa có bảng việc (entity_tasks Δ4), nên việc được
 * TÍNH từ trạng thái chứng từ + quyền của người + phạm vi chi nhánh, không ghi gì xuống CSDL.
 *
 * Mỗi việc mở có: chi nhánh phải làm (đúng PHÍA của chứng từ), quyền cần có, loại (làm / duyệt), người lập.
 *   - Phiếu chuyển kho: nháp → "Duyệt xuất" ở chi nhánh xuất; đã xuất / đang nhận → "Nhận hàng" ở chi nhánh nhận; đề nghị điều chỉnh hai
 *     đầu chưa xác nhận → "Xác nhận điều chỉnh" ở chi nhánh nhận; còn lại → "Duyệt điều chỉnh" ở chi nhánh xuất.
 *   - Phiếu nộp / chuyển tiền giữa chi nhánh đã gửi, chưa nhận, chưa xác nhận (hoặc xác nhận không còn khớp) → "Xác nhận đã nhận tiền" ở
 *     chi nhánh NHẬN (K08).
 *   - Chứng từ của hàng việc cũ (bizcity_read.document_queue) giữ nguyên luật của buildMine, nhưng quyền tính tại chi nhánh của chứng từ.
 * Một người làm được việc ở chi nhánh B khi: không bị giới hạn chi nhánh hoặc B trong phạm vi, và quyền (nền + quyền gán tại B − Cấm tại B)
 * có quyền cần. Chủ đơn vị làm được mọi việc nhưng KHÔNG tính là ghế khi tìm việc không ai làm được (không thì danh sách đó luôn rỗng).
 * Việc "duyệt" do chính mình lập không vào "Chờ duyệt" của mình mà vào "Chờ người khác" (tách nhiệm hiển thị như buildMine).
 * Hạn xử lý (dueAt) làm sau L1-07: hôm nay luôn null, nhóm "Quá hạn" rỗng.
 */
export type TaskSource = 'stock_transfer' | 'cash_transfer' | Source;
export const TASK_GROUPS = ['todo', 'approve', 'waiting', 'returned', 'overdue'] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];


/** Một việc đang mở (chưa xếp vào ghế nào). */
export interface OpenTask {
  key: string; source: TaskSource; docNo: string; action: string; branchCode: string; path: string; dueAt: string | null; createdBy: string | null;
  permission: Permission;
  /** 'do' = việc làm, 'approve' = việc duyệt (người lập không tự duyệt). */
  kind: 'do' | 'approve';
  /** Chỉ người lập làm (nháp chưa trình, bị trả lại). */
  creatorOnly?: 'todo' | 'returned' | 'waiting';
}
export type Task = Pick<OpenTask, 'key' | 'source' | 'docNo' | 'action' | 'branchCode' | 'path' | 'dueAt' | 'createdBy'>;

/** Ghế của một người: tại chi nhánh B có quyền p không. */
export interface Seat { userId: string; actor: string; owner: boolean; active: boolean; can(branch: string, p: Permission): boolean }

const hasPerm = (set: ReadonlySet<string>, p: string) => set.has(p) || impliersOf(p).some((b) => set.has(b));

/** Ghế của người dùng `userId` (quyền gốc + quyền theo chi nhánh, cùng công thức với móc yêu cầu `apChiNhanh`). */
export async function seatOf(tenantId: string, userId: string): Promise<Seat | null> {
  const u = (await sql<{ role: string; is_active: boolean }>`SELECT role, is_active FROM users WHERE tenant_id = ${tenantId} AND id = ${userId}`.execute(db)).rows[0];
  if (!u) return null;
  forgetRoles(userId);
  const extra = await extraAuthz(userId);
  const roles = [...new Set<Role>([u.role as Role, ...(extra.roles as Role[])])];
  const base = effectivePermissionsWithTenantRoles(roles, extra) as Set<Permission>;
  const owner = roles.some((r) => ADMIN_ROLES.has(r));
  const actor = `user:${userId}`;
  const auth = { kind: 'user', actor, tenantId, role: u.role, roles, permissions: base } as unknown as AuthContext;
  const q = await quyenTheoChiNhanh(auth);
  const memo = new Map<string, Set<string>>();
  const at = (b: string): Set<string> => {
    let s = memo.get(b);
    if (s) return s;
    if (owner) s = base;
    else if (q.branches && !q.branches.includes(b)) s = new Set();
    else {
      const cam = q.camTheoChiNhanh[b] ?? [];
      s = new Set([...base, ...(q.theoChiNhanh[b] ?? [])].filter((p) => !biCam(cam, p)));
    }
    memo.set(b, s);
    return s;
  };
  return { userId, actor, owner, active: u.is_active, can: (b, p) => hasPerm(at(b), p) };
}

/** Ghế của khoá API / phiên không phải người dùng: quyền của phiên, mọi chi nhánh. */
export const seatOfAuth = (auth: AuthContext): Seat => ({
  userId: '', actor: auth.actor, owner: false, active: true, can: (_b, p) => hasPerm(auth.permissions as ReadonlySet<string>, p),
});

// ── việc đang mở ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type TransferRow = { id: string; doc_no: string; from_branch_code: string; to_branch_code: string; status: string; adjust: { both?: boolean; confirmedBy?: string } | null; created_actor: string | null };
type CashRow = { id: string; doc_no: string; to_branch: string; created_by: string | null };
type QueueRow = { source: Source; source_id: string; doc_no: string; branch_code: string | null; status_raw: string; status_group: string; flag: string | null; created_by: string | null };

// [2026-12-26 11:48 AM Nguyễn Văn Thủy] HT12-CHUAN — nguồn việc thêm của phân hệ (vd khâu duyệt nhiều cấp của Mua hàng): phân hệ tự tính việc + quyền của khâu,
//   và nêu dòng nào của hàng việc chung nó thay (khoá `source:source_id`) để một phiếu không hiện hai việc (đóng góp)
export interface NguonViec { thay: ReadonlySet<string>; viec: OpenTask[] }
const nguonViec: ((tenantId: string) => Promise<NguonViec>)[] = [];
/** Phân hệ đăng ký nguồn việc thêm cho hàng việc (Việc của tôi, việc chưa ai làm). */
export function dangKyNguonViec(fn: (tenantId: string) => Promise<NguonViec>): void { nguonViec.push(fn); }

/** Mọi việc đang mở của đơn vị (lọc theo chi nhánh nếu có `branches`). */
export async function openTasks(tenantId: string, branches?: readonly string[]): Promise<OpenTask[]> {
  const out: OpenTask[] = [];
  const tr = (await sql<TransferRow>`
    SELECT id::text, doc_no, from_branch_code, to_branch_code, status, adjust, created_actor
      FROM stock_transfer_docs
     WHERE tenant_id = ${tenantId} AND (status IN ('draft', 'shipped', 'receiving') OR adjust IS NOT NULL)
     ORDER BY doc_date, id`.execute(db)).rows;
  for (const r of tr) {
    const base = { source: 'stock_transfer' as const, docNo: r.doc_no, path: '/kho/chuyen-kho', dueAt: null };
    if (r.adjust) {
      if (r.adjust.both && !r.adjust.confirmedBy) out.push({ ...base, key: `stock_transfer:${r.id}:adjust-confirm`, action: 'Xác nhận điều chỉnh', branchCode: r.to_branch_code, permission: perm('kho:transfer-receive'), kind: 'do', createdBy: null });
      else out.push({ ...base, key: `stock_transfer:${r.id}:adjust-approve`, action: 'Duyệt điều chỉnh', branchCode: r.from_branch_code, permission: perm('kho:transfer-adjust-approve'), kind: 'approve', createdBy: null });
    } else if (r.status === 'draft') {
      out.push({ ...base, key: `stock_transfer:${r.id}:ship`, action: 'Duyệt xuất', branchCode: r.from_branch_code, permission: perm('kho:transfer-approve-issue'), kind: 'approve', createdBy: r.created_actor });
    } else {
      out.push({ ...base, key: `stock_transfer:${r.id}:receive`, action: 'Nhận hàng', branchCode: r.to_branch_code, permission: perm('kho:transfer-receive'), kind: 'do', createdBy: r.created_actor });
    }
  }
  // Phiếu chuyển tiền đã gửi, chưa nhận: xác nhận còn hiệu lực khi số tiền, chi nhánh nhận, ngân hàng nhận không đổi (receipt-confirmation.ts).
  const cash = (await sql<CashRow>`
    SELECT e.id::text, e.doc_no, e.payload->>'toBranchCode' AS to_branch, e.created_by
      FROM accounting_events e JOIN branches b ON b.id = e.branch_id
     WHERE e.tenant_id = ${tenantId} AND e.doc_type = 'cash_transfer' AND e.status = 'posted' AND e.cancel_requested_at IS NULL
       AND coalesce(e.payload->>'toBranchCode', '') NOT IN ('', b.code)
       AND coalesce(e.payload->>'status', 'sent') <> 'received'
       AND (e.receipt_confirmation IS NULL OR e.receipt_confirmation->>'confirmedBy' IS NULL
            OR abs(coalesce((e.receipt_confirmation->>'amount')::numeric, 0) - coalesce(e.total, 0)) >= 0.005
            OR e.receipt_confirmation->>'toBranchCode' IS DISTINCT FROM e.payload->>'toBranchCode'
            OR coalesce(e.receipt_confirmation->>'toBankCode', '') <> coalesce(e.payload->>'toBankCode', ''))
     ORDER BY e.doc_date, e.id`.execute(db)).rows;
  for (const r of cash) {
    out.push({ key: `cash_transfer:${r.id}:confirm-receipt`, source: 'cash_transfer', docNo: r.doc_no, action: 'Xác nhận đã nhận tiền', branchCode: r.to_branch,
      path: '/quy/phieu-chuyen-tien', dueAt: null, createdBy: r.created_by, permission: 'documents:write' as Permission, kind: 'do' });
  }
  const q = (await sql<QueueRow>`
    SELECT source, source_id, doc_no, branch_code, status_raw, status_group, flag, created_by
      FROM bizcity_read.document_queue WHERE tenant_id = ${tenantId} ORDER BY waiting_since, source, source_id`.execute(db)).rows;
  const them = await Promise.all(nguonViec.map((fn) => fn(tenantId)));
  const thay = new Set(them.flatMap((x) => [...x.thay]));
  for (const x of them) out.push(...x.viec);
  for (const r of q) {
    if (thay.has(`${r.source}:${r.source_id}`) && !r.flag) continue;
    const base = { key: `${r.source}:${r.source_id}:${r.status_raw}`, source: r.source, docNo: r.doc_no, branchCode: r.branch_code ?? '', path: queuePath(r.source, r.status_raw), dueAt: null, createdBy: r.created_by };
    const s = SOURCE_LABEL[r.source];
    const W = 'documents:write' as Permission;
    if (r.flag === 'blocked') out.push({ ...base, action: r.source === 'accounting_event' ? 'Ghi sổ lại chứng từ lỗi' : `Gỡ chặn ${s.toLowerCase()}`, permission: W, kind: 'do' });
    else if (r.flag === 'held') out.push({ ...base, action: r.source === 'intake' ? 'Sửa rồi nộp lại' : 'Định khoản', permission: W, kind: 'do' });
    else if (r.flag === 'policy') out.push({ ...base, action: 'Xem phát hiện chính sách', permission: W, kind: 'do' });
    else if (r.flag === 'returned') out.push({ ...base, action: `Sửa ${s.toLowerCase()} bị trả lại`, permission: W, kind: 'do', creatorOnly: 'returned' });
    else if (r.status_group === 'draft') out.push({ ...base, action: `Trình ${s.toLowerCase()} nháp`, permission: W, kind: 'do', creatorOnly: 'todo' });
    else {
      const need = r.source === 'payment_request' || r.source === 'purchase_document' ? NEXT_PERMISSION[`${r.source}:${r.status_raw}`] as Permission | undefined : undefined;
      if (need) out.push({ ...base, action: r.status_raw === 'approved' ? 'Chi tiền' : `Duyệt ${s.toLowerCase()}`, permission: need, kind: 'approve' });
      else if (r.status_group === 'pending') out.push({ ...base, action: `${s} đang chờ duyệt`, permission: W, kind: 'approve', creatorOnly: 'waiting' });
    }
  }
  return branches?.length ? out.filter((t) => branches.includes(t.branchCode)) : out;
}

// ── xếp việc vào ghế ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Nhóm của việc `t` với ghế `s`, hoặc null khi việc không phải của người này. */
export function groupOf(t: OpenTask, s: Seat): Exclude<TaskGroup, 'overdue'> | null {
  const mine = !!t.createdBy && t.createdBy === s.actor;
  if (t.creatorOnly) return mine ? t.creatorOnly : null;
  if (s.can(t.branchCode, t.permission) && !(mine && t.kind === 'approve')) return t.kind === 'approve' ? 'approve' : 'todo';
  return mine ? 'waiting' : null;
}

const strip = ({ key, source, docNo, action, branchCode, path, dueAt, createdBy }: OpenTask): Task => ({ key, source, docNo, action, branchCode, path, dueAt, createdBy });

/** Việc của một ghế theo năm nhóm; số đếm = số dòng; "Quá hạn" lọc từ bốn nhóm kia theo hạn, không cộng vào tổng. */
export function tasksOf(tasks: OpenTask[], s: Seat, now = Date.now()) {
  const g: Record<TaskGroup, Task[]> = { todo: [], approve: [], waiting: [], returned: [], overdue: [] };
  for (const t of tasks) {
    const k = groupOf(t, s);
    if (!k) continue;
    g[k].push(strip(t));
    if (t.dueAt && Date.parse(t.dueAt) < now) g.overdue.push(strip(t));
  }
  const counts = { todo: g.todo.length, approve: g.approve.length, waiting: g.waiting.length, returned: g.returned.length, overdue: g.overdue.length, total: 0 };
  counts.total = counts.todo + counts.approve + counts.waiting + counts.returned;
  return { tasks: g, counts };
}

/** Việc đang mở mà không người dùng còn hiệu lực nào (trừ chủ đơn vị) làm được — để người quản trị gán thêm ghế. */
export async function unassignedTasks(tenantId: string): Promise<(Task & { permission: string; reason: string })[]> {
  const tasks = (await openTasks(tenantId)).filter((t) => !t.creatorOnly);
  if (!tasks.length) return [];
  const ids = (await sql<{ id: string }>`SELECT id::text FROM users WHERE tenant_id = ${tenantId} AND is_active ORDER BY id`.execute(db)).rows.map((r) => r.id);
  const seats = (await Promise.all(ids.map((id) => seatOf(tenantId, id)))).filter((s): s is Seat => !!s && s.active && !s.owner);
  return tasks
    .filter((t) => !seats.some((s) => s.can(t.branchCode, t.permission) && !(t.kind === 'approve' && t.createdBy === s.actor)))
    .map((t) => ({ ...strip(t), permission: t.permission,
      reason: `Chưa có người dùng còn hiệu lực có quyền "${t.action}" (${t.permission}) tại chi nhánh ${t.branchCode || '(không ghi)'} — không tính chủ đơn vị` }));
}

// ── con trỏ phân trang ────────────────────────────────────────────────────────────────────────────────────────────────────

const cursorSchema = z.object({ w: z.string().min(10).max(40), s: z.enum(QUEUE_SOURCES), i: z.string().min(1).max(40) });
const encodeCursor = (c: z.infer<typeof cursorSchema>) => Buffer.from(JSON.stringify(c)).toString('base64url');
function decodeCursor(raw: string): z.infer<typeof cursorSchema> {
  try { return cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))); } catch { throw Errors.validation('cursor không hợp lệ'); }
}

// ── action ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const sourceEnum = z.enum(QUEUE_SOURCES);
const counts = z.object({ draft: z.number(), pending: z.number(), approved: z.number(), held: z.number(), blocked: z.number(), returned: z.number(), policy: z.number() });
const aging = z.object({ d1: z.number(), d3: z.number(), d7: z.number(), over7: z.number() });
const itemSchema = z.object({
  source: sourceEnum, sourceId: z.string(), docRef: z.string(), docType: z.string(), docNo: z.string(), docDate: z.string().nullable(), branchCode: z.string().nullable(),
  amount: z.number().nullable(), statusRaw: z.string(), statusGroup: z.enum(QUEUE_GROUPS), flag: z.enum(QUEUE_FLAGS).nullable(), createdBy: z.string().nullable(),
  createdAt: z.string(), waitingSince: z.string(), ageDays: z.number(), path: z.string(),
});

const taskSchema = z.object({
  key: z.string(), source: z.string(), docNo: z.string(), action: z.string(), branchCode: z.string(), path: z.string(), dueAt: z.string().nullable(), createdBy: z.string().nullable(),
});

const summary = defineAction({
  id: 'core.queue.summary', title: 'Hàng việc: tổng hợp theo trạng thái, cờ, nguồn, tuổi', tags,
  description: 'Số chứng từ đang mở (nháp, chờ duyệt, đã duyệt chưa ghi nhận) và số ở bể chờ / bị chặn / bị trả lại, theo nguồn, kèm phân bố tuổi (≤ 1, 1–3, 3–7, > 7 ngày) và việc cũ nhất. '
    + 'Chứng từ đã xong (đã ghi sổ, đã chi, đã huỷ) không có mặt. Chưa lọc theo phạm vi chi nhánh / kho của người dùng.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ branch: z.string().trim().max(32).optional(), source: sourceEnum.optional() }),
  output: z.object({
    asOf: z.string(), total: z.number(),
    byGroup: z.object({ draft: z.number(), pending: z.number(), approved: z.number() }),
    byFlag: z.object({ held: z.number(), blocked: z.number(), returned: z.number() }),
    bySource: z.array(counts.extend({ source: sourceEnum, total: z.number(), aging, oldestDays: z.number() })),
  }),
  expose: { http: { method: 'GET', path: '/api/v1/queue/summary' }, mcp: true, ai: 'read' },
  handler: async (ctx, input) => {
    const conds: RawBuilder<unknown>[] = [sql`tenant_id = ${ctx.tenant.id}`];
    if (input.branch) conds.push(sql`branch_code = ${input.branch}`);
    if (input.source) conds.push(sql`source = ${input.source}`);
    const { rows } = await sql<{ source: Source; status_group: string; flag: string | null; n: number; d1: number; d3: number; d7: number; over7: number; oldest: number }>`
      SELECT source, status_group, flag, count(*)::int AS n,
             count(*) FILTER (WHERE age <= 1)::int AS d1,
             count(*) FILTER (WHERE age > 1 AND age <= 3)::int AS d3,
             count(*) FILTER (WHERE age > 3 AND age <= 7)::int AS d7,
             count(*) FILTER (WHERE age > 7)::int AS over7,
             coalesce(max(age), 0)::int AS oldest
        FROM (SELECT source, status_group, flag, ${AGE_SQL} AS age FROM bizcity_read.document_queue WHERE ${where(conds)}) q
       GROUP BY source, status_group, flag`.execute(ctx.data.tx);
    const empty = () => ({ draft: 0, pending: 0, approved: 0, held: 0, blocked: 0, returned: 0, policy: 0, total: 0, aging: { d1: 0, d3: 0, d7: 0, over7: 0 }, oldestDays: 0 });
    const by = new Map<Source, ReturnType<typeof empty>>(QUEUE_SOURCES.map((s) => [s, empty()]));
    const byGroup = { draft: 0, pending: 0, approved: 0 };
    const byFlag = { held: 0, blocked: 0, returned: 0 };
    let total = 0;
    for (const r of rows) {
      const s = by.get(r.source)!;
      s.total += r.n; total += r.n;
      s[r.status_group as 'draft' | 'pending' | 'approved'] += r.n; byGroup[r.status_group as 'draft' | 'pending' | 'approved'] += r.n;
      if (r.flag) { s[r.flag as 'held' | 'blocked' | 'returned' | 'policy'] += r.n; if (r.flag !== 'policy') byFlag[r.flag as 'held' | 'blocked' | 'returned'] += r.n; } // 'policy' đếm theo nguồn (bySource.policy_review.policy); byFlag giữ ba khoá của hợp đồng đã phát hành
      s.aging.d1 += r.d1; s.aging.d3 += r.d3; s.aging.d7 += r.d7; s.aging.over7 += r.over7; s.oldestDays = Math.max(s.oldestDays, r.oldest);
    }
    return { asOf: new Date().toISOString(), total, byGroup, byFlag, bySource: QUEUE_SOURCES.map((s) => ({ source: s, ...by.get(s)! })) };
  },
});

const items = defineAction({
  id: 'core.queue.items', title: 'Hàng việc: danh sách chứng từ đang mở', tags,
  description: 'Danh sách chứng từ đang mở, **cũ nhất trước**, lọc theo nhóm trạng thái, cờ, nguồn, chi nhánh, tuổi, hoặc chữ trong số chứng từ. Phân trang theo con trỏ `cursor` (trả ở `next`). Mỗi dòng kèm `path` để mở màn nguồn.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({
    group: z.enum(QUEUE_GROUPS).optional(), flag: z.enum(QUEUE_FLAGS).optional(), source: sourceEnum.optional(), branch: z.string().trim().max(32).optional(),
    age: z.enum(QUEUE_AGES).optional(), q: z.string().trim().max(64).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().max(200).optional(),
  }),
  output: z.object({ items: z.array(itemSchema), next: z.string().nullable() }),
  expose: { http: { method: 'GET', path: '/api/v1/queue/items' }, mcp: true, ai: 'read' },
  handler: async (ctx, input) => {
    const inner: RawBuilder<unknown>[] = [sql`tenant_id = ${ctx.tenant.id}`];
    if (input.group) inner.push(sql`status_group = ${input.group}`);
    if (input.flag) inner.push(sql`flag = ${input.flag}`);
    if (input.source) inner.push(sql`source = ${input.source}`);
    if (input.branch) inner.push(sql`branch_code = ${input.branch}`);
    if (input.q) inner.push(sql`doc_no ILIKE ${'%' + escapeLike(input.q) + '%'}`);
    const outer: RawBuilder<unknown>[] = [];
    if (input.age === 'd1') outer.push(sql`age_days <= 1`);
    else if (input.age === 'd3') outer.push(sql`age_days > 1 AND age_days <= 3`);
    else if (input.age === 'd7') outer.push(sql`age_days > 3 AND age_days <= 7`);
    else if (input.age === 'over7') outer.push(sql`age_days > 7`);
    if (input.cursor) {
      const c = decodeCursor(input.cursor);
      outer.push(sql`(ws::timestamptz, source, source_id) > (${c.w}::timestamptz, ${c.s}, ${c.i})`);
    }
    const outerWhere = outer.length ? sql`WHERE ${where(outer)}` : sql``;
    const { rows } = await sql<{
      source: Source; source_id: string; doc_ref: string; doc_type: string; doc_no: string; doc_date: string | null; branch_code: string | null; amount: string | null;
      status_raw: string; status_group: (typeof QUEUE_GROUPS)[number]; flag: (typeof QUEUE_FLAGS)[number] | null; created_by: string | null; created_at: string; ws: string; age_days: number;
    }>`
      SELECT * FROM (
        SELECT source, source_id, doc_ref, doc_type, doc_no, doc_date::text AS doc_date, branch_code, amount::text AS amount, status_raw, status_group, flag, created_by,
               to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at, ${WS_TEXT} AS ws, ${AGE_SQL} AS age_days
          FROM bizcity_read.document_queue WHERE ${where(inner)}
      ) q ${outerWhere}
      ORDER BY ws::timestamptz ASC, source ASC, source_id ASC
      LIMIT ${input.limit + 1}`.execute(ctx.data.tx);
    const page = rows.slice(0, input.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        source: r.source, sourceId: r.source_id, docRef: r.doc_ref, docType: r.doc_type, docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code,
        amount: r.amount == null ? null : Number(r.amount), statusRaw: r.status_raw, statusGroup: r.status_group, flag: r.flag, createdBy: r.created_by,
        createdAt: r.created_at, waitingSince: r.ws, ageDays: r.age_days, path: queuePath(r.source, r.status_raw),
      })),
      next: rows.length > input.limit && last ? encodeCursor({ w: last.ws, s: last.source, i: last.source_id }) : null,
    };
  },
});

const mine = defineAction({
  id: 'core.queue.mine', title: 'Hàng việc của tôi', tags,
  description: 'Việc của người đang đăng nhập: chứng từ tôi lập bị trả lại, còn nháp, đang chờ duyệt; chứng từ của người khác chờ tôi duyệt hoặc chi (theo quyền tôi có, không kể việc do chính tôi lập); '
    + 'chứng từ lỗi / ở bể chờ cho người có quyền ghi chứng từ. `viec` đúng hình của thanh "Việc cần làm". '
    + '`tasks` / `counts` (BL-17): việc theo ghế của người — quyền tính tại chi nhánh phải làm của từng việc (phiếu chuyển kho: duyệt xuất ở bên xuất, '
    + 'nhận hàng ở bên nhận; phiếu chuyển tiền: xác nhận đã nhận ở bên nhận), năm nhóm Cần làm / Chờ duyệt / Chờ người khác / Bị trả lại / Quá hạn; '
    + 'số đếm = số dòng, Quá hạn là bộ lọc không cộng vào tổng. `branchCodes` (cách nhau dấu phẩy) lọc theo chi nhánh; người bị giới hạn chi nhánh được ép về phạm vi.',
  // [2026-12-26 05:16 PM Nguyễn Văn Thủy] PHAN-QUYEN — việc của tôi mở cho mọi thành viên: việc đã lọc theo quyền của ghế (tasksOf), không đòi documents:read toàn đơn vị (Kế toán hàng hoá, Thủ kho trước bị 403) (đóng góp)
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  // [2026-12-29 08:52 PM Nguyễn Văn Thủy] DOC-CHUNG — tham số chi nhánh theo khuôn chung (chuỗi 'A,B' hoặc mảng, không giới hạn độ dài): kế toán trưởng vùng 60+ chi nhánh bị 400 (đóng góp)
  input: z.object({ branchCodes: thamSoChiNhanh.describe('Mã chi nhánh, cách nhau dấu phẩy') }),
  output: z.object({
    entries: z.array(z.object({ part: z.enum(['returned', 'drafts', 'waiting', 'toApprove', 'blocked', 'held', 'policy']), source: sourceEnum, statusRaw: z.string(), count: z.number(), amount: z.number(), oldestDays: z.number() })),
    viec: z.array(z.object({ key: z.string(), level: z.enum(['error', 'warn', 'info']), text: z.string(), count: z.number(), amount: z.number().optional(), path: z.string(), groups: z.array(z.string()) })),
    tasks: z.object(Object.fromEntries(TASK_GROUPS.map((g) => [g, z.array(taskSchema)])) as Record<(typeof TASK_GROUPS)[number], z.ZodArray<typeof taskSchema>>),
    counts: z.object({ todo: z.number(), approve: z.number(), waiting: z.number(), returned: z.number(), overdue: z.number(), total: z.number() }),
  }),
  expose: { http: { method: 'GET', path: '/api/v1/queue/mine' }, mcp: true, ai: 'read' },
  handler: async (ctx, input) => {
    // Ghế tính từ quyền GỐC của người (không lấy quyền phiên đã bị móc chi nhánh cộng / trừ theo chi nhánh của yêu cầu).
    const auth = ctx.legacyAuth;
    const uid = auth.kind === 'user' && auth.actor.startsWith('user:') ? auth.actor.slice(5) : null;
    const seat = (uid ? await seatOf(ctx.tenant.id, uid) : null) ?? seatOfAuth(auth);
    const branches = input.branchCodes;
    // P0-9: entries / viec đếm trên CÙNG tập dòng với tasks / counts — cùng lọc chi nhánh, quyền xét tại chi nhánh của dòng qua ghế.
    const { rows } = await sql<{ source: Source; status_raw: string; status_group: string; flag: string | null; mine: boolean; branch_code: string | null; n: number; amount: string; oldest: number }>`
      SELECT source, status_raw, status_group, flag, mine, branch_code,
             count(*)::int AS n, coalesce(sum(amount), 0)::text AS amount, coalesce(max(age), 0)::int AS oldest
        FROM (SELECT source, status_raw, status_group, flag, amount, branch_code, coalesce(created_by = ${ctx.actor.id}, false) AS mine, ${AGE_SQL} AS age
                FROM bizcity_read.document_queue WHERE tenant_id = ${ctx.tenant.id}
                ${branches?.length ? sql`AND branch_code = ANY(${branches})` : sql``}) q
       GROUP BY source, status_raw, status_group, flag, mine, branch_code`.execute(ctx.data.tx);
    const old = buildMine(
      rows.map((r) => ({ source: r.source, statusRaw: r.status_raw, statusGroup: r.status_group, flag: r.flag, mine: r.mine, count: r.n, amount: Number(r.amount), oldestDays: r.oldest, branchCode: r.branch_code })),
      (p, b) => seat.can(b ?? '', p),
    );
    const mineTasks = tasksOf(await openTasks(ctx.tenant.id, branches), seat);
    // Nguồn mới (chuyển kho, chuyển tiền) lên thanh "Việc cần làm": gộp theo nguồn + việc, chỉ phần Cần làm / Chờ duyệt.
    const extra = new Map<string, Viec>();
    for (const [part, ts] of [['todo', mineTasks.tasks.todo], ['approve', mineTasks.tasks.approve]] as const) {
      for (const t of ts) {
        if (t.source !== 'stock_transfer' && t.source !== 'cash_transfer') continue;
        const k = `bl17:${part}:${t.source}:${t.action}`;
        const v = extra.get(k) ?? { key: k, level: part === 'approve' ? 'warn' : 'info', text: t.source === 'stock_transfer' ? `Phiếu chuyển kho: ${t.action.toLowerCase()}` : `Phiếu chuyển tiền: ${t.action.toLowerCase()}`, count: 0, path: t.path, groups: t.source === 'stock_transfer' ? ['kho'] : ['tien-gui', 'tien-mat'] };
        v.count += 1;
        extra.set(k, v);
      }
    }
    return { ...old, viec: [...old.viec, ...extra.values()], ...mineTasks };
  },
});

const unassigned = defineAction({
  id: 'core.queue.unassigned', title: 'Hàng việc: việc đang mở không ai làm được', tags,
  description: 'Việc đang mở (theo đúng phía của chứng từ) mà không người dùng còn hiệu lực nào — không tính chủ đơn vị — có quyền làm tại chi nhánh phải làm. '
    + 'Việc chỉ người lập làm (nháp, bị trả lại) không tính. Người lập không tính là người duyệt việc của chính mình. Dùng ở HT12 để gán thêm ghế.',
  permission: 'users:write', effect: 'read', idempotency: 'none',
  input: z.object({}),
  output: z.object({ items: z.array(taskSchema.extend({ permission: z.string(), reason: z.string() })) }),
  // [2026-12-27 07:15 AM Nguyễn Văn Thủy] HT12-CHUAN — G0-NEN-DO §4.1: quyền users:write không mở cho trợ lý (CONF-MCP-5) (đóng góp)
  expose: { http: { method: 'GET', path: '/api/v1/queue/unassigned' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => ({ items: await unassignedTasks(ctx.tenant.id) }),
});

/** Đóng một việc "chờ kế toán xem": một dòng bằng chứng bất biến cho đúng bản kiểm hiện hành của sự việc; không sửa sự việc (00 §10). */
const policyReviewAck = defineAction({
  id: 'core.queue.policy-review.ack', title: 'Hàng việc: đánh dấu đã xem phát hiện chính sách của một chứng từ', tags,
  description: 'Ghi một dòng bằng chứng rằng người dùng đã xem các phát hiện chính sách (IN-POL-*) của bản kiểm hiện hành của sự việc; việc rời hàng việc. '
    + 'Gọi lặp trên cùng bản kiểm trả kết quả cũ. Sự việc được kiểm lại (bản kiểm mới) thì việc mở lại. Không sửa sự việc, không ghi sổ.',
  permission: 'documents:write', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  input: z.object({ eventId: z.coerce.number().int().positive(), note: z.string().trim().max(500).optional() }),
  output: z.object({ eventId: z.number(), checkedAt: z.string(), ackedBy: z.string(), ackedAt: z.string(), alreadyAcked: z.boolean() }),
  expose: { http: { method: 'POST', path: '/api/v1/queue/policy-review/:eventId/ack' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'accounting_event', objectId: (input) => String(input.eventId) },
  handler: async (ctx, input) => {
    const ev = await sql<{ checked_at: string | null; n: number }>`
      SELECT policy_check->>'checkedAt' AS checked_at, jsonb_array_length(COALESCE(policy_check->'findings', '[]'::jsonb))::int AS n
        FROM accounting_events WHERE tenant_id = ${ctx.tenant.id} AND id = ${input.eventId}`.execute(ctx.data.tx);
    const row = ev.rows[0];
    if (!row) throw Errors.notFound(`sự việc ${input.eventId}`);
    if (!row.checked_at || row.n === 0) throw Errors.conflict('Sự việc không có phát hiện chính sách nào cần xem', { reason: 'POLICY_REVIEW_NOT_OPEN' });
    const ins = await sql<{ acked_by: string; acked_at: string }>`
      INSERT INTO policy_review_acks (tenant_id, event_id, checked_at, acked_by, note)
      VALUES (${ctx.tenant.id}, ${input.eventId}, ${row.checked_at}, ${ctx.actor.id}, ${input.note ?? null})
      ON CONFLICT (tenant_id, event_id, checked_at) DO NOTHING
      RETURNING acked_by, to_char(acked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS acked_at`.execute(ctx.data.tx);
    if (ins.rows[0]) return { eventId: input.eventId, checkedAt: row.checked_at, ackedBy: ins.rows[0].acked_by, ackedAt: ins.rows[0].acked_at, alreadyAcked: false };
    const prev = await sql<{ acked_by: string; acked_at: string }>`
      SELECT acked_by, to_char(acked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS acked_at
        FROM policy_review_acks WHERE tenant_id = ${ctx.tenant.id} AND event_id = ${input.eventId} AND checked_at = ${row.checked_at}`.execute(ctx.data.tx);
    return { eventId: input.eventId, checkedAt: row.checked_at, ackedBy: prev.rows[0]!.acked_by, ackedAt: prev.rows[0]!.acked_at, alreadyAcked: true };
  },
});

export const queueActions: AnyActionDef[] = [summary, items, mine, unassigned, policyReviewAck];
