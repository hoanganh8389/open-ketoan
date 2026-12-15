/**
 * GET /api/v1/m/pos/admin/offline-reviews?status&from&to&branches&page&pageSize — BH13 thẻ "Đơn mất mạng chờ duyệt" (NT-BH-077): đơn bán lúc mất
 * mạng gửi bù bị lệch (bản khuyến mại cũ, tính lại khác, giá / tổng khác, hết lượt, sai kênh, quá tồn) — đã ghi sổ theo tiền đã thu, chờ quản lý
 * xem và duyệt. Chờ duyệt lên đầu; meta: page, pageSize, total, pending (số đơn chờ duyệt của bộ lọc ngày / cửa hàng). Ngày lọc theo ngày bán.
 */
// [2026-12-01 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: danh sách đơn mất mạng chờ duyệt (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchList } from '../admin.js';
import { listReviews } from '../offline-review.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.offline-review.list', title: 'Đơn bán lúc mất mạng chờ duyệt (quản trị)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    status: z.enum(['pending_approval', 'approved']).optional(), from: day.optional(), to: day.optional(), branches: z.string().max(4000).optional(),
    page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(500).default(100),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/admin/offline-reviews' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const r = await listReviews(tx, { ...i, branches: branchList(i.branches) });
    ctx.meta('page', i.page);
    ctx.meta('pageSize', i.pageSize);
    ctx.meta('total', r.total);
    ctx.meta('pending', r.pending);
    return r.items;
  }),
});
