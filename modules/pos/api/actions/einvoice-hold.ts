/**
 * BH27 Hoá đơn chờ phát hành (phiếu NT-BH-110) — công tắc BH17 "Hoá đơn POS chờ kế toán phát hành":
 *   GET  /einvoice-holds?from&to&branch&status&q   danh sách (mặc định hôm nay, còn chờ / lỗi); meta.late = đơn còn chờ của ngày trước (cảnh báo)
 *   GET  /einvoice-holds/:orderId                  chi tiết: dòng, nhật ký sửa, lý do không sửa được
 *   POST /einvoice-holds/:orderId/edit             sửa tự do (dòng / hàng / quà / bill Z / giá / SL, người mua) + lý do; chênh lệch: methodCode
 *   POST /einvoice-holds/issue                     phát hành một hoặc nhiều đơn (sự kiện pos.einvoice.requested sang website)
 *   POST /einvoice-holds/:orderId/result           website báo kết quả (quyền pos:einvoice-result — khoá cài đặt website, phạm vi documents:write)
 * Bốn action đầu chạy khi công tắc bật; báo kết quả nhận cả khi đã tắt (yêu cầu gửi lúc còn bật).
 */
// [2026-12-11 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: action hàng chờ phát hành hoá đơn (đóng góp)
import { defineAction, z, type ActionContext } from '@bizcity/module-sdk';
import { editHold, getHold, listHolds, recordResult, requestIssue } from '../einvoice-holds.js';
import { todayVn } from '../read.js';
import { allowedBranch } from '../sales-report.js';
import { requireInvoiceHold } from '../settings.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
const out = z.record(z.string(), z.unknown());
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const idIn = z.string().trim().min(1).max(64);

/** Người xem báo cáo mọi cửa hàng (pos:report) để trống = tất cả; người bị giới hạn cửa hàng → cửa hàng của mình. */
async function scope(ctx: ActionContext, tx: Tx, asked: string | undefined): Promise<string | null> {
  if (!asked && ctx.can('pos:report')) return null;
  return allowedBranch(ctx, tx, asked);
}

// [2026-12-11 03:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: thêm tên công ty / SĐT người mua (nháp từ máy bán gửi kèm đơn); sửa ở BH27 gộp vào người mua đang có (đóng góp)
const buyer = z.object({
  name: z.string().trim().max(255).optional(), companyName: z.string().trim().max(300).optional(), taxCode: z.string().trim().max(20).optional(),
  address: z.string().trim().max(500).optional(), email: z.string().trim().max(255).optional(), phone: z.string().trim().max(20).optional(),
  noInvoice: z.boolean().optional(),
});

const list = defineAction({
  id: 'pos.einvoice-hold.list', title: 'Hoá đơn POS chờ phát hành (BH27)', tags: ['Máy bán POS'],
  permission: 'pos:einvoice-issue', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({
    from: day.optional(), to: day.optional(), branch: z.string().trim().max(32).optional(), branches: z.string().trim().max(2000).optional(),
    status: z.enum(['open', 'waiting', 'issuing', 'issued', 'error', 'any']).default('open'), q: z.string().trim().max(100).optional(),
  }),
  output: z.array(out),
  expose: { http: { method: 'GET', path: '/einvoice-holds' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  handler: async (ctx, i) => {
    await requireInvoiceHold(ctx);
    return ctx.data.module(async (tx) => {
      // `branches` (bộ lọc chung các màn: mã cách dấu phẩy, trống = tất cả) hoặc `branch` (một cửa hàng).
      const asked = [...new Set([i.branch, ...(i.branches ?? '').split(',')].map((x) => (x ?? '').trim()).filter(Boolean))];
      let branches: string[] | null;
      if (asked.length) branches = await Promise.all(asked.map((b) => scope(ctx, tx, b).then((x) => x ?? b)));
      else { const one = await scope(ctx, tx, undefined); branches = one ? [one] : null; }
      const today = todayVn();
      const r = await listHolds(tx, { from: i.from ?? today, to: i.to ?? i.from ?? today, branches, status: i.status, q: i.q || undefined });
      ctx.meta('late', r.late);
      // NT-BH-123: từng ngày còn đơn chờ / lỗi (cũ nhất trước) + số đơn theo cửa hàng — màn hiện ngày, bấm để lọc.
      ctx.meta('lateDays', r.lateDays);
      return r.items;
    });
  },
});

const get = defineAction({
  id: 'pos.einvoice-hold.get', title: 'Chi tiết đơn chờ phát hành hoá đơn', tags: ['Máy bán POS'],
  permission: 'pos:einvoice-issue', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ orderId: idIn }), output: out,
  expose: { http: { method: 'GET', path: '/einvoice-holds/:orderId' }, mcp: false, ai: 'read' },
  handler: async (ctx, { orderId }) => {
    await requireInvoiceHold(ctx);
    return ctx.data.module(async (tx) => {
      const h = await getHold(tx, orderId);
      await scope(ctx, tx, h.branchCode);
      return h;
    });
  },
});

const edit = defineAction({
  id: 'pos.einvoice-hold.edit', title: 'Sửa đơn chờ phát hành hoá đơn (sổ sửa theo)', tags: ['Máy bán POS'],
  permission: 'pos:einvoice-issue', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({
    orderId: idIn,
    lines: z.array(z.object({
      lineKey: z.string().trim().max(64).optional(), sku: z.string().trim().min(1).max(64), unitName: z.string().trim().min(1).max(64),
      unitQty: z.number().positive().max(1_000_000), unitPrice: z.number().min(0).max(10_000_000_000), isGift: z.boolean().optional(),
    })).min(1).max(500).optional(),
    buyer: buyer.optional(),
    reason: z.string().trim().min(3, 'Nhập lý do sửa').max(500),
    methodCode: z.string().trim().max(32).optional(),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/einvoice-holds/:orderId/edit' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.order', objectId: (i) => i.orderId },
  handler: async (ctx, i) => {
    await requireInvoiceHold(ctx);
    await ctx.data.module(async (tx) => scope(ctx, tx, (await getHold(tx, i.orderId)).branchCode));
    return editHold(ctx, i);
  },
});

const issue = defineAction({
  id: 'pos.einvoice-hold.issue', title: 'Phát hành hoá đơn đơn chờ (gửi website)', tags: ['Máy bán POS'],
  permission: 'pos:einvoice-issue', effect: 'write', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ orderIds: z.array(idIn).min(1).max(200) }),
  output: z.array(out),
  expose: { http: { method: 'POST', path: '/einvoice-holds/issue' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { orderIds }) => {
    await requireInvoiceHold(ctx);
    await ctx.data.module(async (tx) => { for (const id of new Set(orderIds)) await scope(ctx, tx, (await getHold(tx, id)).branchCode); });
    return requestIssue(ctx, [...new Set(orderIds)]);
  },
});

const result = defineAction({
  id: 'pos.einvoice-hold.result', title: 'Website báo kết quả phát hành hoá đơn đơn chờ', tags: ['Máy bán POS'],
  permission: 'pos:einvoice-result', effect: 'write', sideEffects: ['documents'], idempotency: 'natural', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({
    orderId: idIn, version: z.number().int().positive(), ok: z.boolean(),
    invoiceNo: z.string().trim().max(64).optional(), lookupCode: z.string().trim().max(128).optional(), message: z.string().trim().max(1000).optional(),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/einvoice-holds/:orderId/result' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => recordResult(ctx, i),
});

export default [list, get, edit, issue, result];
