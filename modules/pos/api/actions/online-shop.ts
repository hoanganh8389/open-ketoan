/**
 * Màn Đơn online của máy bán (phiếu NT-BH-109, chốt 10/12): chi tiết đơn (hội thoại, nhật ký, khiếu nại, yêu cầu), đổi trạng thái
 * (Đã xác nhận / Đang giao), huỷ theo loại (khách huỷ / khách bom / shop huỷ), sửa, báo khách (vd hết hàng), xem ảnh, xử lý khiếu nại / yêu cầu.
 * Hoàn tất = lập đơn máy bán mang onlineOrderId (pos.order.create). Phạm vi shop như báo cáo máy bán (NT-BH-055).
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): thao tác của shop trên đơn online (đóng góp)
import { defineAction, sql, z, type ActionContext } from '@bizcity/module-sdk';
import {
  CANCEL_KINDS, COMPLAINT_KINDS, COMPLAINT_STATUSES, addComplaint, addNote, cancelOnline, getFile, getOnline, onlineDetail, onlinePatchSchema,
  markSeen, rescheduleOnline, resolveRequest, setOnlineStatus, updateComplaint, updateOnline,
} from '../online-orders.js';
import { allowedBranch } from '../sales-report.js';
import { seatReaches } from './online-browse.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
const out = z.record(z.string(), z.unknown());
const idIn = z.string().trim().min(1).max(100);
const write = { permission: 'pos:sell' as const, effect: 'write' as const, sideEffects: ['documents' as const], idempotency: 'required' as const };

/** Đơn phải thuộc shop người dùng được xem. */
async function own(ctx: ActionContext, tx: Tx, ref: string) {
  const o = await getOnline(tx, ref);
  await allowedBranch(ctx, tx, o.branchCode);
  return o;
}
/**
 * Báo ra ngoài (sự kiện `pos.online.updated`, chốt 10/12 Q4): bot nhận qua webhook có ký khi cài app webhook của bot; không có thì bot hỏi
 * "có gì mới từ mốc X" (GET /online/bot/updates). Phát sau khi giao dịch module xong.
 */
async function emitUpdated(ctx: ActionContext, d: { id: string; code: string; externalRef: string | null; status: string; statusLabel: string; branchCode: string; events: { id: number; kind: string }[] }) {
  const last = d.events[d.events.length - 1];
  await ctx.events.emit('pos.online.updated', { onlineId: d.id, code: d.code, externalRef: d.externalRef, branchCode: d.branchCode, status: d.status, statusLabel: d.statusLabel, kind: last?.kind ?? '', eventId: last?.id ?? 0 },
    { subject: `pos.online:${d.id}`, dedupeKey: `pos.online.updated:${d.id}:${last?.id ?? 0}` });
  return d;
}
async function ownByTable(ctx: ActionContext, tx: Tx, table: 'complaints' | 'requests', id: string) {
  const r = table === 'complaints'
    ? (await sql<{ online_id: string }>`SELECT online_id FROM mod_pos.online_complaints WHERE complaint_id = ${id}`.execute(tx)).rows[0]
    : (await sql<{ online_id: string }>`SELECT online_id FROM mod_pos.online_requests WHERE request_id = ${id}`.execute(tx)).rows[0];
  if (r) await own(ctx, tx, r.online_id);
}

export const onlineGet = defineAction({
  id: 'pos.online.get', title: 'Chi tiết đơn online (máy bán)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ id: idIn }), output: out,
  expose: { http: { method: 'GET', path: '/online-orders/:id' }, mcp: false, ai: 'read' },
  handler: async (ctx, { id }) => ctx.data.module(async (tx) => { await own(ctx, tx, id); return onlineDetail(tx, id); }),
});

export const onlineStatus = defineAction({
  id: 'pos.online.status', title: 'Đơn online: Đã xác nhận / Đang giao', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn, to: z.enum(['confirmed', 'shipping']), note: z.string().trim().max(500).optional() }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/status' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, to, note }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await own(ctx, tx, id); await setOnlineStatus(tx, ctx, id, to, note); return onlineDetail(tx, id); })),
});

export const onlineCancel = defineAction({
  id: 'pos.online.cancel', title: 'Huỷ đơn online (khách huỷ / khách bom / shop huỷ)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn, kind: z.enum(CANCEL_KINDS), reason: z.string().trim().min(3, 'Nhập lý do huỷ').max(500) }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/cancel' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, kind, reason }) => emitUpdated(ctx, await ctx.data.module(async (tx) => {
    await own(ctx, tx, id);
    const r = await cancelOnline(tx, ctx, id, kind, reason, 'shop');
    ctx.evidence.note('pos.online.cancel', { code: r.order.code, phone: r.order.phone, kind, reason });
    return onlineDetail(tx, id);
  })),
});

export const onlineUpdate = defineAction({
  id: 'pos.online.update', title: 'Sửa đơn online (shop)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn, patch: onlinePatchSchema }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/update' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, patch }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await own(ctx, tx, id); await updateOnline(tx, ctx, id, patch, 'shop'); return onlineDetail(tx, id); })),
});

export const onlineNotice = defineAction({
  id: 'pos.online.notice', title: 'Shop báo khách qua bot (hết hàng, hẹn giờ…)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ id: idIn, text: z.string().trim().min(1).max(1000), topic: z.enum(['info', 'out_of_stock', 'delay']).default('info') }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/notice' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, text, topic }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await own(ctx, tx, id); await addNote(tx, ctx, id, text, 'shop', topic); return onlineDetail(tx, id); })),
});

export const onlineComplaintCreate = defineAction({
  id: 'pos.online.complaint.create', title: 'Ghi khiếu nại đơn online (shop nhận qua điện thoại…)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ id: idIn, kind: z.enum(COMPLAINT_KINDS), content: z.string().trim().min(3).max(3000) }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/complaints' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, kind, content }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await own(ctx, tx, id); await addComplaint(tx, ctx, id, { kind, content }, [], 'shop'); return onlineDetail(tx, id); })),
});

export const onlineComplaintUpdate = defineAction({
  id: 'pos.online.complaint.update', title: 'Xử lý khiếu nại đơn online', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ id: idIn, status: z.enum(COMPLAINT_STATUSES), result: z.string().trim().max(3000).optional() }), output: out,
  expose: { http: { method: 'POST', path: '/online-complaints/:id' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-complaint', objectId: (i) => i.id },
  handler: async (ctx, { id, status, result }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await ownByTable(ctx, tx, 'complaints', id); return updateComplaint(tx, ctx, id, status, result); })),
});

export const onlineRequestResolve = defineAction({
  id: 'pos.online.request.resolve', title: 'Nhận / từ chối yêu cầu của khách (đơn đang giao)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn, accept: z.boolean(), note: z.string().trim().max(500).optional() }), output: out,
  expose: { http: { method: 'POST', path: '/online-requests/:id' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-request', objectId: (i) => i.id },
  handler: async (ctx, { id, accept, note }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await ownByTable(ctx, tx, 'requests', id); return resolveRequest(tx, ctx, id, accept, note); })),
});

// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-114: nút Hẹn lại của shop (đóng góp)
export const onlineReschedule = defineAction({
  id: 'pos.online.reschedule', title: 'Hẹn lại đơn online (giờ hẹn + ghi chú, giữ trạng thái)', tags: ['Máy bán POS'], ...write,
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn, at: z.string().datetime({ offset: true }), note: z.string().trim().max(500).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/reschedule' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.id },
  handler: async (ctx, { id, at, note }) => emitUpdated(ctx, await ctx.data.module(async (tx) => { await own(ctx, tx, id); await rescheduleOnline(tx, ctx, id, at, note); return onlineDetail(tx, id); })),
});

// [2026-12-25 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-145: máy bán mở chi tiết đơn → đánh dấu đã xem phản hồi của khách (đóng góp)
export const onlineSeen = defineAction({
  id: 'pos.online.seen', title: 'Đơn online: đã xem phản hồi của khách (máy bán mở chi tiết)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ id: idIn }), output: out,
  expose: { http: { method: 'POST', path: '/online-orders/:id/seen' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { id }) => { await seatReaches(ctx, 'pos:sell'); return ctx.data.module(async (tx) => { await own(ctx, tx, id); return markSeen(tx, id); }); },
});

export const onlineFile = defineAction({
  id: 'pos.online.file', title: 'Ảnh kèm đơn online (base64)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ id: idIn, fileId: idIn }), output: out,
  expose: { http: { method: 'GET', path: '/online-orders/:id/files/:fileId' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { id, fileId }) => ctx.data.module(async (tx) => { const o = await own(ctx, tx, id); return getFile(tx, o.id, fileId); }),
});

export default [onlineGet, onlineStatus, onlineCancel, onlineUpdate, onlineNotice, onlineComplaintCreate, onlineComplaintUpdate, onlineRequestResolve, onlineReschedule, onlineFile, onlineSeen];
