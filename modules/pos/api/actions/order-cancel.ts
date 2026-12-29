/**
 * POST /api/v1/m/pos/orders/:id/cancel — huỷ đơn chờ thanh toán (QR chưa về). Đơn đã hoàn tất không huỷ: khách trả thì lập
 * phiếu trả hàng (NT-BH-005, lệch chuẩn 11). Huỷ = ctx.port(LEDGER).cancel (đảo bút toán, hoặc "chờ huỷ" khi loại chứng từ đặt chờ
 * duyệt — kế toán huỷ thật ở ACC14). Gọi lại với đơn đã huỷ thì trả đơn đó.
 */
import { Errors, defineAction, sql, z } from '@bizcity/module-sdk';
import { findOrder } from '../return-service.js';
import { lockKey } from '../order-service.js';
import { releaseUses } from '../promo.js';
import { cancelPointVoucherJournal, type PointVoucherJournalState } from '../point-voucher.js';
import { cancelShipCollect, type ShipCollectState } from '../ship-collect.js';
import { orderBranchOf } from '../read.js';
import { soPos } from '../ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)

export default defineAction({
  id: 'pos.order.cancel', title: 'Huỷ đơn máy POS đang chờ thanh toán', tags: ['Máy bán POS'],
  permission: 'pos:cancel', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED', 'POSTING_FAILED'],
  input: z.object({ id: z.string().trim().min(1).max(64), reason: z.string().trim().max(500).optional() }).passthrough(),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/orders/:id/cancel' }, mcp: false, ai: 'deny' },
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — đơn của chi nhánh ngoài phạm vi phiên → 403 BRANCH_OUT_OF_SCOPE (lõi kiểm trước handler) (đóng góp)
  branchOf: async (ctx, i) => orderBranchOf(ctx, i.id),
  evidence: { objectType: 'pos.order', objectId: (input) => input.id },
  handler: async (ctx, { id, reason }) => {
    const order = await ctx.data.module(async (tx) => {
      const o = await findOrder(tx, id);
      await lockKey(tx, `pos:order:${o.order_id}`);
      return o;
    });
    if (order.status === 'cancelled') return order.snapshot;
    if (order.status === 'completed') {
      throw Errors.conflict('Đơn đã thu tiền xong không huỷ được — khách trả hàng thì lập phiếu trả hàng', { reason: 'POS_CANCEL_COMPLETED', code: order.code });
    }
    const why = reason?.trim() || 'Huỷ đơn chờ thanh toán từ máy bán';
    await soPos(ctx).cancel(order.doc_key, why);
    // [2026-11-28 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-060: huỷ đơn → huỷ luôn phiếu chiết khấu voucher đổi điểm (đóng góp)
    await cancelPointVoucherJournal(ctx, (order.snapshot as { pointVoucherJournal?: PointVoucherJournalState }).pointVoucherJournal, why);
    await cancelShipCollect(ctx, (order.snapshot as { shipCollect?: ShipCollectState }).shipCollect, why); // NT-BH-111
    const snapshot = { ...order.snapshot, status: 'cancelled' };
    const version = await ctx.data.module(async (tx) => {
      // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: huỷ đơn chờ thanh toán → trả lượt khuyến mại (đóng góp)
      await releaseUses(tx, 'pos', order.order_id, 'cancel');
      // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: huỷ đơn chờ thanh toán → trả mã voucher đã dùng (module voucher trả theo sự kiện pos.order.cancelled) (đóng góp)
      await sql`UPDATE mod_pos.voucher_uses SET released_at = now(), release_reason = 'cancel' WHERE order_id = ${order.order_id} AND released_at IS NULL`.execute(tx);
      return (await sql<{ version: number }>`UPDATE mod_pos.orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = ${why}, snapshot = ${JSON.stringify(snapshot)}::jsonb,
                 version = version + 1 WHERE order_id = ${order.order_id} RETURNING version`.execute(tx)).rows[0]!.version;
    });
    ctx.evidence.note('pos.order.cancel', { code: order.code, docKey: order.doc_key, reason: why });
    await ctx.events.emit('pos.order.cancelled', { orderId: order.order_id, code: order.code, branchCode: order.branch_code, docKey: order.doc_key, reason: why, version, order: snapshot }, {
      subject: `pos.order:${order.order_id}`, dedupeKey: `pos.order.cancelled:${order.order_id}`,
    });
    return snapshot;
  },
});
