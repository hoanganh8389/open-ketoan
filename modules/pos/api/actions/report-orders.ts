/** GET /api/v1/m/pos/reports/orders?from&to&q&status&saleSource&page&pageSize&branch — danh sách đơn của chi nhánh (màn Đơn hàng), mới nhất trước. */
import { defineAction, z } from '@bizcity/module-sdk';
import { todayVn } from '../read.js';
// [2026-12-14 10:30 AM Võ Hoàng] SUA-LOI — phạm vi chi nhánh như BH Báo cáo bán hàng (NT-BH-055): nhân viên chỉ xem shop của mình; trước chỉ kiểm chi nhánh có tồn tại (đóng góp)
import { allowedBranch } from '../sales-report.js';
import { listOrders } from '../shifts.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.report.orders', title: 'Danh sách đơn máy POS của chi nhánh', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    from: day.optional(), to: day.optional(), q: z.string().max(100).optional(),
    status: z.enum(['completed', 'awaiting_payment', 'cancelled']).optional(), saleSource: z.string().max(32).optional(),
    page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50),
    branch: z.string().trim().max(32).optional(),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/orders' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  handler: async (ctx, input) => ctx.data.module(async (tx) => {
    const today = todayVn();
    const from = input.from ?? today;
    const r = await listOrders(tx, await allowedBranch(ctx, tx, input.branch || undefined), { ...input, from, to: input.to ?? from });
    ctx.meta('page', r.meta.page);
    ctx.meta('pageSize', r.meta.pageSize);
    ctx.meta('total', r.meta.total);
    ctx.meta('sums', r.meta.sums);
    return r.items;
  }),
});
