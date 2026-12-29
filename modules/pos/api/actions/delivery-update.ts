/**
 * POST /api/v1/m/pos/deliveries/:orderId — đổi trạng thái đơn giao trên máy bán (phiếu NT-BH-073, G6): Chờ lấy hàng → Đang giao (hãng,
 * mã vận đơn) → Đã giao | Không thành (lý do); không gửi trạng thái = chỉ sửa hãng / mã vận đơn. Không chứng từ, không bút toán.
 * Đang giao chỉ khi đơn đã thu đủ tiền. Không thành → thu ngân lập phiếu trả + hoàn tiền (không tính hạn trả).
 */
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: action đổi trạng thái / hãng / mã vận đơn của đơn giao (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { deliveryChangeSchema } from '../domain/delivery.js';
import { changeDelivery, deliveryBranchOf, deliverySettings } from '../delivery.js';
import { allowedBranch } from '../sales-report.js';
import { recordBranchOf } from '../read.js';

export default defineAction({
  id: 'pos.delivery.update', title: 'Cập nhật trạng thái đơn giao (máy bán)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: deliveryChangeSchema.extend({ orderId: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/deliveries/:orderId' }, mcp: false, ai: 'deny' },
  // [2026-12-23 10:00 AM Võ Hoàng] SEC-08 — bản ghi của chi nhánh ngoài phạm vi phiên → 403 BRANCH_OUT_OF_SCOPE (lõi kiểm trước handler) (đóng góp)
  branchOf: async (ctx, i) => recordBranchOf(ctx, 'delivery', i.orderId),
  evidence: { objectType: 'pos.delivery', objectId: (input) => input.orderId },
  handler: async (ctx, { orderId, ...change }) => {
    const { staleDays } = await deliverySettings(ctx);
    return ctx.data.module(async (tx) => {
      // Phạm vi shop (NT-BH-055): nhân viên chỉ đổi đơn giao của shop mình.
      await allowedBranch(ctx, tx, await deliveryBranchOf(tx, orderId));
      const out = await changeDelivery(tx, ctx, orderId, change, staleDays);
      ctx.evidence.note('pos.delivery', { orderCode: out.orderCode, status: out.status, carrier: out.carrier, trackingNo: out.trackingNo });
      return out;
    });
  },
});
