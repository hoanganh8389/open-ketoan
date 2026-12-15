/** GET /api/v1/m/pos/admin/orders?from&to&branches&q&status&cashier&stockShort&page&pageSize — BH13 Đơn bán máy POS: đơn của nhiều chi nhánh (rỗng = mọi chi nhánh), mới nhất trước; meta.sums: orders, total, returned, net của cả kết quả lọc (NT-BH-008). stockShort=1: chỉ đơn bán quá tồn khi mất mạng (NT-BH-021). saleSource=<mã kênh>: chỉ đơn của kênh (NT-BH-031). */
import { defineAction, z } from '@bizcity/module-sdk';
import { adminOrders, branchList } from '../admin.js';
import { todayVn } from '../read.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: lọc theo kênh bán (saleSource = mã kênh) (đóng góp)
import { channelNames } from '../channels.js';
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: lọc giao hàng (delivery = any | open | stale | waiting | shipping | delivered | failed), cảnh báo đơn giao treo quá N ngày (đóng góp)
import { DELIVERY_FILTERS, deliverySettings, staleCount } from '../delivery.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = { from: day.optional(), to: day.optional(), branches: z.string().max(4000).optional() };
const page = { page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(500).default(100) };

export default defineAction({
  id: 'pos.admin.orders', title: 'Đơn bán máy POS (quản trị, nhiều chi nhánh)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ ...range, ...page, q: z.string().max(100).optional(), status: z.enum(['completed', 'awaiting_payment', 'cancelled']).optional(), cashier: z.string().max(100).optional(), stockShort: z.coerce.number().int().min(0).max(1).optional().transform((v) => v === 1), saleSource: z.string().trim().max(100).optional(), delivery: z.enum(DELIVERY_FILTERS).optional() }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/admin/orders' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const { staleDays } = await deliverySettings(ctx);
    return ctx.data.module(async (tx) => {
    const today = todayVn();
    // NT-BH-073: lọc "Treo quá N ngày" xét mọi ngày bán (đơn treo thường là đơn cũ) — bỏ khoảng ngày.
    const stale = i.delivery === 'stale';
    const from = stale ? '2000-01-01' : i.from ?? today;
    const to = stale ? today : i.to ?? from;
    const branches = branchList(i.branches);
    const r = await adminOrders(tx, { ...i, from, to, branches, channelNames: await channelNames(tx, ctx.tenant.id), staleDays, today });
    ctx.meta('deliveryStale', { days: staleDays, count: await staleCount(tx, branches, today, staleDays) });
    ctx.meta('page', r.meta.page);
    ctx.meta('pageSize', r.meta.pageSize);
    ctx.meta('total', r.meta.total);
    ctx.meta('sums', r.meta.sums);
    return r.items;
    });
  },
});
