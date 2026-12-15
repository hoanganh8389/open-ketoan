// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: lượt khuyến mại của phiếu bán BH10 tính chung hạn mức với máy bán (đóng góp)
/**
 * Nghe `phieu-ban.doc.recorded` / `phieu-ban.doc.cancelled` của module phieu-ban: phiếu BÁN đã duyệt có dòng mang chương trình khuyến mại
 * → ghi lượt dùng (mod_pos.promo_uses, source phieu-ban) để hạn mức lượt theo cửa hàng đếm chung máy bán + phiếu bán; bỏ duyệt → trả lượt.
 * Ghi sau commit (outbox): phiếu bán đã kiểm lượt còn lúc duyệt (pos.promo.quota) — cửa sổ nhỏ giữa duyệt và lúc nhận sự kiện chấp nhận.
 * Phiếu trả hàng BH11 (NT-BH-030 Q4): trả hết hàng bán của phiếu gốc (module phieu-ban báo originalFullyReturned) → trả lượt của phiếu gốc
 * như máy bán trả cả đơn; trả một phần không trả lượt. Bỏ duyệt phiếu trả đó → lấy lại lượt (lượt đã trả vì phiếu trả).
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q4: BH11 trả cả phiếu bán gốc → trả lượt khuyến mại có hạn mức (đóng góp)
import { defineSubscriber } from '@bizcity/module-sdk';
import { usesOf } from '../domain/promo.js';
import { recordUses, releaseUses, restoreReturnedUses, type Tx } from '../promo.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D10): phiếu BH10 đếm chung hạn mức số lượng — quy SL dòng về ĐVT nhỏ nhất theo ĐVT của dòng (đóng góp)
import { unitRatios } from '../promo-cost.js';
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092 (E6): duyệt phiếu bán BH10 → cảnh báo khuyến mại theo phiếu (lệch phạm vi cửa hàng / mã / ngày, chồng áp riêng) theo bản chương trình
// module phieu-ban gửi kèm sự kiện (promoPolicies, đọc lúc duyệt); không có (Core không trả lời) → không hậu kiểm phiếu đó. Bỏ duyệt không đóng cảnh báo (đóng góp)
import { orderAlertsOf } from '../domain/promo-alerts.js';
import { toCtlPolicy } from '../domain/promo-control.js';
import { recordAlerts } from '../promo-alerts.js';
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: duyệt phiếu bán BH10 → cảnh báo tặng thừa / dòng giá 0 (module phieu-ban gửi kết quả kiểm kèm sự kiện) (đóng góp)
import { giftCheckAlerts } from '../domain/gift-check-pos.js';
import type { GiftOver, ZeroPrice } from '../domain/gift-check.js';

type Line = { isGift?: boolean; qty: number; discount?: number; policyRef?: { key: string }; sku?: string; unit?: string };
type Data = {
  docId: string; kind: string; branchCode: string; doc?: { docNo?: string; docDate?: string; lines?: Line[]; partner?: { code?: string } | null };
  /** Phiếu trả: phiếu bán gốc của module phieu-ban; originalFullyReturned = sau phiếu trả này hàng bán của phiếu gốc đã trả hết. */
  originalDocId?: string; originalFullyReturned?: boolean;
  /** NT-BH-092: bản chương trình hiệu lực ngày phiếu của các chương trình trên phiếu (core.policy.list lúc duyệt). */
  promoPolicies?: Parameters<typeof toCtlPolicy>[0][];
  cashier?: { name?: string };
  /** NT-BH-100: kết quả kiểm tặng thừa / dòng giá 0 lúc duyệt (pos.promo.gift-check — máy chủ tính lại theo Core). */
  promoCheck?: { giftOver?: GiftOver[] | null; zeroPrice?: ZeroPrice[] };
};

export default defineSubscriber({
  id: 'pos.promo-use-phieu-ban', module: 'pos', on: ['phieu-ban.doc.recorded', 'phieu-ban.doc.cancelled'],
  handle: async (ctx, evt) => {
    const d = evt.data as Data;
    if (d.kind === 'sale_return') {
      if (!d.originalDocId) return;
      const orig = d.originalDocId;
      await ctx.module(async (raw) => {
        const tx = raw as unknown as Tx;
        if (evt.type === 'phieu-ban.doc.recorded') {
          if (d.originalFullyReturned) await releaseUses(tx, 'phieu-ban', orig, 'return');
          return;
        }
        await restoreReturnedUses(tx, 'phieu-ban', orig);
      });
      return;
    }
    if (d.kind !== 'sale') return;
    await ctx.module(async (raw) => {
      const tx = raw as unknown as Tx;
      if (evt.type === 'phieu-ban.doc.cancelled') return releaseUses(tx, 'phieu-ban', d.docId, 'unapprove');
      const lines = d.doc?.lines ?? [];
      if (d.promoCheck && d.doc?.docDate) {
        await recordAlerts(tx, ctx.tenantId, giftCheckAlerts('phieu-ban', { orderId: d.docId, code: d.doc.docNo ?? '', branch: d.branchCode, date: d.doc.docDate },
          { giftOver: d.promoCheck.giftOver ?? null, zeroPrice: d.promoCheck.zeroPrice ?? [] }));
      }
      const promoLines = lines.filter((l) => l.policyRef?.key && l.sku);
      const ratioOf = promoLines.length ? await unitRatios(tx, [...new Set(promoLines.map((l) => l.sku!))]) : () => 1;
      if (promoLines.length && Array.isArray(d.promoPolicies) && d.doc?.docDate) {
        const pols = new Map(d.promoPolicies.map((p) => [p.policyKey, toCtlPolicy(p)]));
        const alerts = orderAlertsOf({
          orderId: d.docId, code: d.doc.docNo ?? '', branch: d.branchCode, date: d.doc.docDate, cashier: d.cashier?.name ?? '',
          lines: promoLines.map((l) => ({ sku: l.sku!, unitQty: Number(l.qty) || 0, isGift: Boolean(l.isGift), policyRef: l.policyRef, promoDiscount: Number(l.discount ?? 0) || 0 })),
        }, (_date, key) => pols.get(key), { source: 'phieu-ban' });
        await recordAlerts(tx, ctx.tenantId, alerts);
      }
      const uses = usesOf(lines.map((l) => ({ ...l, ratio: l.sku ? ratioOf(l.sku, l.unit ?? '') : 1 })));
      if (!uses.length || !d.doc?.docDate) return;
      // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K6): ghi mã khách để tính lượt theo khách (đóng góp)
      await recordUses(tx, ctx.tenantId, { source: 'phieu-ban', refId: d.docId, refCode: d.doc.docNo ?? '', branch: d.branchCode, date: d.doc.docDate, uses, customer: d.doc.partner?.code || null });
    });
  },
});
