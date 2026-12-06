/**
 * GET /api/v1/m/pos/admin/returns?from&to&branches&orderBranches&crossOnly&q&page&pageSize — BH14 Phiếu trả hàng máy POS: phiếu trả nối đơn gốc,
 * nhiều chi nhánh; meta.sums: returns, refundTotal, crossShop (NT-BH-008). NT-BH-070: `orderBranches` lọc theo shop bán gốc, `crossOnly=1` chỉ phiếu
 * trả ở shop khác, meta.byOrigin gom theo shop bán gốc × shop nhận.
 */
// [2026-11-29 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4: lọc / gom theo shop bán gốc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { adminReturns, branchList } from '../admin.js';
import { todayVn } from '../read.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = { from: day.optional(), to: day.optional(), branches: z.string().max(4000).optional() };
const page = { page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(500).default(100) };

export default defineAction({
  id: 'pos.admin.returns', title: 'Phiếu trả hàng máy POS (quản trị, nhiều chi nhánh)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    ...range, ...page, q: z.string().max(100).optional(),
    orderBranches: z.string().max(4000).optional(), crossOnly: z.coerce.number().int().min(0).max(1).optional().transform((v) => v === 1),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/admin/returns' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const from = i.from ?? todayVn();
    const r = await adminReturns(tx, { ...i, from, to: i.to ?? from, branches: branchList(i.branches), orderBranches: branchList(i.orderBranches) });
    ctx.meta('page', r.meta.page);
    ctx.meta('pageSize', r.meta.pageSize);
    ctx.meta('total', r.meta.total);
    ctx.meta('sums', r.meta.sums);
    ctx.meta('byOrigin', r.meta.byOrigin);
    return r.items;
  }),
});
