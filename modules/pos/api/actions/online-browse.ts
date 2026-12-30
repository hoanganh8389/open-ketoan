/**
 * BH30 Đơn online ở kế toán (phiếu NT-BH-134) — ba action chỉ đọc, quyền pos:report, sau công tắc BH17 "Đơn online":
 * - GET  /online-orders/browse?from&to&branchCodes&status&source&q&page&size — đơn mọi cửa hàng. `branchCodes` là tên tham số lõi nhận (THAM_SO_CHI_NHANH):
 *   người bị giới hạn chi nhánh — lõi tự ép về phạm vi (bỏ trống = cả phạm vi), xin ngoài phạm vi → 403 BRANCH_OUT_OF_SCOPE;
 * - POST /online-orders/reconcile { refs } — đối chiếu tối đa 500 mã OL / mã bên bot với đơn trong kế toán (POST chỉ vì danh sách dài);
 * - GET  /online-orders/browse/:id?branchCodes — chi tiết một đơn (dòng hàng, nhật ký, hội thoại, khiếu nại, yêu cầu); đơn ngoài phạm vi → 403.
 */
// [2026-12-25 09:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: hàng đợi Chờ chia + chia / chuyển cửa hàng — quyền pos:online-order-assign (người điều phối); bộ lọc `waiting` (đóng góp)
// [2026-12-21 04:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: action đọc màn BH30 Đơn online ở kế toán (đóng góp)
import { Errors, defineAction, workspaceWhere, z, type ActionContext } from '@bizcity/module-sdk';
import { BROWSE_MAX_SIZE, RECONCILE_MAX, browseOnline, checkBrowseRange, reconcileOnline, scopeOf, splitCodes, viewOnline } from '../online-browse.js';
import { ONLINE_STATUSES, assignOnline, autoAssignState, getOnline, onlineDetail, queueOnline, setAutoAssign } from '../online-orders.js';
import { todayVn } from '../read.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const read = { permission: 'pos:report' as const, effect: 'read' as const, idempotency: 'none' as const };

export const onlineBrowse = defineAction({
  id: 'pos.online.browse', title: 'Đơn online mọi cửa hàng (kế toán, BH30)', tags: ['Bán hàng'], ...read,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().trim().max(4000).optional(),
    status: z.enum(['any', 'open', 'waiting', ...ONLINE_STATUSES]).default('any'), source: z.string().trim().max(40).optional(), q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1), size: z.coerce.number().int().min(1).max(BROWSE_MAX_SIZE).default(500),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/online-orders/browse' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const to = i.to ?? i.from ?? todayVn();
    const from = i.from ?? to;
    checkBrowseRange(from, to);
    const asked = splitCodes(i.branchCodes);
    const branches = asked.length ? asked : scopeOf(ctx);
    const r = await ctx.data.module((tx) => browseOnline(tx, branches, { from, to, status: i.status, source: i.source || undefined, q: i.q, page: i.page, size: i.size }));
    ctx.meta('from', from);
    ctx.meta('to', to);
    for (const [k, v] of Object.entries(r.meta)) ctx.meta(k, v);
    return r.items;
  },
});

export const onlineReconcile = defineAction({
  id: 'pos.online.reconcile', title: 'Đối chiếu mã đơn bên bot với đơn online trong kế toán', tags: ['Bán hàng'], ...read,
  errors: ['VALIDATION_ERROR'],
  input: z.object({ refs: z.array(z.string().trim().max(100)).min(1, 'Dán ít nhất một mã').max(RECONCILE_MAX, `Tối đa ${RECONCILE_MAX} mã một lần`) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/online-orders/reconcile' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module((tx) => reconcileOnline(tx, scopeOf(ctx), i.refs)),
});

export const onlineView = defineAction({
  id: 'pos.online.view', title: 'Chi tiết đơn online (kế toán, BH30)', tags: ['Bán hàng'], ...read,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: z.string().trim().min(1).max(100), branchCodes: z.string().trim().max(4000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/online-orders/browse/:id' }, mcp: false, ai: 'read' },
  handler: async (ctx, { id }) => ctx.data.module((tx) => viewOnline(ctx, tx, id)),
});

const DISPATCH = 'pos:online-order-assign' as const;

/**
 * Ghế (SC-ACT-3, STD-ACT-11): action ghi mới khai `seat: 'optional'` và gọi `workspaceWhere`. Lõi lọc nơi theo id chi nhánh, module chỉ giữ mã
 * (bizcity_read.branches không có id) nên chưa đặt `where` vào truy vấn được; chặn người không có ghế nào làm được việc này, còn nơi ghi theo mã
 * vẫn do hook quyen-chi-nhanh (branchOf) / allowedBranch giữ như mọi action đơn online khác.
 */
export async function seatReaches(ctx: ActionContext, permission: `${string}:${string}`): Promise<void> {
  const w = await workspaceWhere(ctx, permission, { branch: 'branch_id' });
  if (w.empty) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${permission})`);
}

/** Báo ra ngoài như các việc shop (bot nhận `assigned` qua webhook / "có gì mới"). */
async function emitAssigned(ctx: ActionContext, d: { id: string; code: string; externalRef: string | null; status: string; statusLabel: string; branchCode: string; events: { id: number; kind: string }[] }) {
  const last = d.events[d.events.length - 1];
  await ctx.events.emit('pos.online.updated', { onlineId: d.id, code: d.code, externalRef: d.externalRef, branchCode: d.branchCode, status: d.status, statusLabel: d.statusLabel, kind: last?.kind ?? '', eventId: last?.id ?? 0 },
    { subject: `pos.online:${d.id}`, dedupeKey: `pos.online.updated:${d.id}:${last?.id ?? 0}` });
}

export const onlineQueue = defineAction({
  id: 'pos.online.queue', title: 'Đơn online Chờ chia (người điều phối)', tags: ['Bán hàng'],
  permission: DISPATCH, effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  // `branchCodes`: tham số lọc chi nhánh của app (quyen-chi-nhanh) — người điều phối bị giới hạn chi nhánh được cộng quyền tại chi nhánh làm việc;
  // đơn Chờ chia chưa thuộc cửa hàng nào nên hàng đợi không lọc theo tham số này. [2026-12-25 01:48 PM Võ Hoàng] NGHIEM-THU — NT-BH-148 T5
  input: z.object({ q: z.string().trim().max(100).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/online-orders/queue' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const items = await ctx.data.module((tx) => queueOnline(tx, i.q));
    ctx.meta('waiting', items.length);
    return items;
  },
});

export const onlineAssign = defineAction({
  id: 'pos.online.assign', title: 'Chia đơn online cho cửa hàng / chuyển cửa hàng (người điều phối)', tags: ['Bán hàng'],
  permission: DISPATCH, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  // `branchCode`: tên lõi nhận trong thân lệnh (quyen-chi-nhanh.ts maTrongThan) — người bị giới hạn chi nhánh chỉ chia được cho cửa hàng trong phạm vi.
  input: z.object({ id: z.string().trim().min(1).max(100), branchCode: z.string().trim().min(1, 'Chọn cửa hàng').max(32), note: z.string().trim().max(500).default('') }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/online-orders/:id/assign' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branchCode,
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, branchCode: branch, note }) => {
    await seatReaches(ctx, DISPATCH);
    const r = await ctx.data.module(async (tx) => {
      // [2026-12-25 11:44 AM Võ Hoàng] NGHIEM-THU — NT-BH-147 T8: chuyển cửa hàng — nơi lấy từ đơn đã lưu: người bị giới hạn chi nhánh không kéo đơn của cửa hàng ngoài phạm vi (đóng góp)
      const cur = (await getOnline(tx, id)).branchCode;
      if (cur && ctx.branchScope && !ctx.branchScope.includes(cur)) throw Errors.forbidden(`Đơn đang ở cửa hàng ${cur}, ngoài chi nhánh làm việc của bạn`);
      const w = await assignOnline(tx, ctx, id, branch, note);
      return { applied: w.applied, message: w.message, order: await onlineDetail(tx, w.order.id) };
    });
    if (r.applied) await emitAssigned(ctx, r.order);
    return r;
  },
});

// [2026-12-25 01:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-148: công tắc "Tự động chia theo bot" của người điều phối (đóng góp)
const autoOut = z.object({ on: z.boolean(), byName: z.string().nullable(), at: z.string().nullable() });

export const onlineAutoAssignGet = defineAction({
  id: 'pos.online.auto-assign.get', title: 'Đơn online: trạng thái Tự động chia theo bot', tags: ['Bán hàng'],
  permission: DISPATCH, effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCodes: z.string().max(2000).optional() }), output: autoOut, // như hàng Chờ chia: để người bị giới hạn chi nhánh đọc được
  expose: { http: { method: 'GET', path: '/online-orders/auto-assign' }, mcp: false, ai: 'read' },
  handler: async (ctx) => ctx.data.module((tx) => autoAssignState(tx)),
});

export const onlineAutoAssignSet = defineAction({
  id: 'pos.online.auto-assign.set', title: 'Đơn online: bật / tắt Tự động chia theo bot (người điều phối toàn đơn vị)', tags: ['Bán hàng'],
  permission: DISPATCH, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ on: z.boolean() }), output: autoOut.extend({ applied: z.boolean(), message: z.string() }),
  expose: { http: { method: 'POST', path: '/online-orders/auto-assign' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-auto-assign', objectId: () => 'tenant' },
  handler: async (ctx, { on }) => {
    await seatReaches(ctx, DISPATCH);
    // Chốt 25/12 câu 2: một công tắc cho cả đơn vị — người bị giới hạn chi nhánh xem được, không đổi được.
    if (ctx.branchScope) throw Errors.forbidden('Chỉ người điều phối toàn đơn vị mới bật / tắt tự động chia');
    return ctx.data.module((tx) => setAutoAssign(tx, ctx, on));
  },
});

export default [onlineBrowse, onlineReconcile, onlineView, onlineQueue, onlineAssign, onlineAutoAssignGet, onlineAutoAssignSet];
