// [2026-11-15 03:50 PM Võ Hoàng] LOYALTY — NT-BH-020 bước 1: hoàn điểm khi trả hàng (đóng góp)
/**
 * Nghe `pos.return.recorded`: phiếu trả của đơn đã tích điểm → một dòng hoàn = điểm đã tích × tiền trả / tổng đơn (cộng dồn các
 * phiếu trả, làm tròn xuống), trừ lô của chính đơn trước. Không để số dư âm (thiếu thì trừ hết phần còn, ghi chú). Một phiếu trả
 * chỉ một dòng hoàn; dòng 0 điểm vẫn ghi để cộng dồn tiền trả cho phiếu sau.
 */
import { randomUUID } from 'node:crypto';
import { defineSubscriber } from '@bizcity/module-sdk';
import { planReverse, refundForPoints } from '../domain/settle.js';
import { entriesOf, entryByRef, insertEntry, lockCustomer, refundedBefore, type Tx } from '../store.js';

// [2026-11-30 02:23 PM Võ Hoàng] NGHIEM-THU — NT-BH-074: phiếu trả của đơn giao mang `shipFeeRefund` — phần phí ship không hoàn điểm (đóng góp)
type Data = { returnId: string; code: string; orderId: string; orderCode: string; branchCode: string; return: { createdAt: string; refundTotal: number; shipFeeRefund?: number } };

export default defineSubscriber({
  id: 'loyalty.return-reverse', module: 'loyalty', on: ['pos.return.recorded'],
  handle: async (ctx, evt) => {
    const d = evt.data as Data;
    await ctx.module(async (raw) => {
      const tx = raw as unknown as Tx;
      const earned = await entryByRef(tx, 'order', d.orderId, 'earn');
      if (!earned) return;
      await lockCustomer(tx, earned.partnerCode);
      if (await entryByRef(tx, 'return', d.returnId, 'reverse')) return;
      const at = d.return.createdAt;
      // NT-BH-074: cộng dồn theo tiền hàng đã trả (meta.refundTotal của dòng hoàn = tiền đã bỏ phí ship), khớp earnBase.
      const shipFeeRefund = Number(d.return.shipFeeRefund ?? 0);
      const refund = refundForPoints(earned.entry as { meta?: { earnBase?: number } }, Number(d.return.refundTotal), shipFeeRefund);
      const plan = planReverse(await entriesOf(tx, earned.partnerCode), earned.entry, refund, await refundedBefore(tx, d.orderId), at);
      if (!plan) return;
      await insertEntry(tx, ctx.tenantId, {
        id: randomUUID(), partnerCode: earned.partnerCode, kind: 'reverse', points: -plan.points, at,
        ...(plan.allocations.length ? { allocations: plan.allocations } : {}),
        ref: { type: 'return', id: d.returnId, code: d.code }, branchCode: d.branchCode,
        meta: { ...plan.meta, orderId: d.orderId, orderCode: d.orderCode, ...(refund !== Number(d.return.refundTotal) ? { shipFeeRefund } : {}) }, ...(plan.note ? { note: plan.note } : {}),
      });
    });
  },
});
