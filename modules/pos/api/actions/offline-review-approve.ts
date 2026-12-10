/**
 * POST /api/v1/m/pos/admin/offline-reviews/:orderId/approve — duyệt đơn bán lúc mất mạng bị lệch (NT-BH-077): quản lý xác nhận đã xem lý do và
 * chấp nhận số đã thu (đơn đã ghi sổ; điều chỉnh nếu cần lập bằng chứng từ khác). Quyền pos:offline-approve. Duyệt lại → kết quả cũ.
 */
// [2026-12-01 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: duyệt đơn mất mạng chờ duyệt (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { approveReview } from '../offline-review.js';

export default defineAction({
  id: 'pos.offline-review.approve', title: 'Duyệt đơn bán lúc mất mạng bị lệch', tags: ['Quản trị bán lẻ'],
  permission: 'pos:offline-approve', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ orderId: z.string().trim().min(1).max(64), note: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/admin/offline-reviews/:orderId/approve' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.offline-review', objectId: (input) => input.orderId },
  handler: async (ctx, { orderId, note }) => ctx.data.module((tx) => approveReview(tx, ctx, orderId, note)),
});
