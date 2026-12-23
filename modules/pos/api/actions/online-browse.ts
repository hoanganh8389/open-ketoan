/**
 * BH30 Đơn online ở kế toán (phiếu NT-BH-134) — ba action chỉ đọc, quyền pos:report, sau công tắc BH17 "Đơn online":
 * - GET  /online-orders/browse?from&to&branchCodes&status&source&q&page&size — đơn mọi cửa hàng. `branchCodes` là tên tham số lõi nhận (THAM_SO_CHI_NHANH):
 *   người bị giới hạn chi nhánh — lõi tự ép về phạm vi (bỏ trống = cả phạm vi), xin ngoài phạm vi → 403 BRANCH_OUT_OF_SCOPE;
 * - POST /online-orders/reconcile { refs } — đối chiếu tối đa 500 mã OL / mã bên bot với đơn trong kế toán (POST chỉ vì danh sách dài);
 * - GET  /online-orders/browse/:id?branchCodes — chi tiết một đơn (dòng hàng, nhật ký, hội thoại, khiếu nại, yêu cầu); đơn ngoài phạm vi → 403.
 */
// [2026-12-21 04:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: action đọc màn BH30 Đơn online ở kế toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { BROWSE_MAX_SIZE, RECONCILE_MAX, browseOnline, checkBrowseRange, reconcileOnline, scopeOf, splitCodes, viewOnline } from '../online-browse.js';
import { ONLINE_STATUSES } from '../online-orders.js';
import { todayVn } from '../read.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const read = { permission: 'pos:report' as const, effect: 'read' as const, idempotency: 'none' as const };

export const onlineBrowse = defineAction({
  id: 'pos.online.browse', title: 'Đơn online mọi cửa hàng (kế toán, BH30)', tags: ['Bán hàng'], ...read,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().trim().max(4000).optional(),
    status: z.enum(['any', 'open', ...ONLINE_STATUSES]).default('any'), source: z.string().trim().max(40).optional(), q: z.string().trim().max(100).optional(),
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

export default [onlineBrowse, onlineReconcile, onlineView];
