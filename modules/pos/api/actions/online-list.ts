/**
 * GET /api/v1/m/pos/online-orders?branch&status&q — màn / tab Đơn online của cửa hàng (phiếu NT-BH-109). Mặc định đơn còn mở (Mới / Đã xác nhận /
 * Đang giao); `attention` = có yêu cầu / khiếu nại chưa xong. `meta.newCount` = đơn mới + yêu cầu + khiếu nại chưa xong (số trong ngoặc ở tab), `meta.counts` theo loại. Mỗi đơn kèm `bomCount` = số lần khách (theo SĐT) đã bom hàng.
 * Phạm vi shop như báo cáo máy bán (NT-BH-055).
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: danh sách đơn online chờ của shop (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { listOnline } from '../online-orders.js';
import { allowedBranch } from '../sales-report.js';
// [2026-12-25 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-145: bộ lọc `feedback` (đơn có phản hồi của khách chưa xem, mọi trạng thái), meta.counts.feedback (đóng góp)
// [2026-12-21 10:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-135: nhận thêm `branchCode` — tên tham số lõi nhận (THAM_SO_CHI_NHANH) để cộng quyền theo chi nhánh cho tài khoản bị giới hạn;
//   `branch` giữ cho máy bán đang chạy (ưu tiên khi gửi cả hai); chi nhánh ngoài phạm vi → lõi trả 403 qua branchOf (đóng góp)

export default defineAction({
  id: 'pos.online.list', title: 'Đơn online của cửa hàng (máy bán)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ branch: z.string().trim().max(32).optional(), branchCode: z.string().trim().max(32).optional(), status: z.enum(['open', 'attention', 'feedback', 'new', 'confirmed', 'shipping', 'done', 'cancelled', 'any']).default('open'), q: z.string().max(100).optional() }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/online-orders' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || i.branchCode || null,
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const branch = await allowedBranch(ctx, tx, i.branch || i.branchCode || undefined);
    const r = await listOnline(tx, branch, i.status, i.q);
    ctx.meta('branch', branch);
    ctx.meta('newCount', r.newCount);
    ctx.meta('counts', r.counts);
    return r.items;
  }),
});
