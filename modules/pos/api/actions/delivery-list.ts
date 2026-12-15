/**
 * GET /api/v1/m/pos/deliveries?branch&status&q&from&to&page&pageSize — màn Đơn giao của shop trên máy bán (phiếu NT-BH-073, G6).
 * Mặc định đơn chưa xong (Chờ lấy hàng + Đang giao) mọi ngày; status = any | open | stale | waiting | shipping | delivered | failed.
 * Phạm vi shop như báo cáo máy bán (NT-BH-055): nhân viên xem shop của mình, quản trị (pos:report) xem shop hỏi.
 */
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: action đọc danh sách đơn giao của shop (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { DELIVERY_FILTERS, deliverySettings, listDeliveries } from '../delivery.js';
import { allowedBranch } from '../sales-report.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.delivery.list', title: 'Đơn giao của cửa hàng (máy bán)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    branch: z.string().trim().max(32).optional(), status: z.enum(DELIVERY_FILTERS).optional(), q: z.string().max(100).optional(),
    from: day.optional(), to: day.optional(),
    page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/deliveries' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  handler: async (ctx, i) => {
    const { staleDays } = await deliverySettings(ctx);
    return ctx.data.module(async (tx) => {
      const branch = await allowedBranch(ctx, tx, i.branch || undefined);
      const r = await listDeliveries(tx, { branch, ...(i.status ? { filter: i.status } : {}), ...(i.q ? { q: i.q } : {}), ...(i.from ? { from: i.from } : {}), ...(i.to ? { to: i.to } : {}), page: i.page, pageSize: i.pageSize, staleDays });
      ctx.meta('branch', branch);
      ctx.meta('page', r.meta.page);
      ctx.meta('pageSize', r.meta.pageSize);
      ctx.meta('total', r.meta.total);
      ctx.meta('staleDays', r.meta.staleDays);
      ctx.meta('sums', r.meta.sums);
      return r.items;
    });
  },
});
