/**
 * Kiểm tặng thừa / dòng giá 0 (phiếu NT-BH-100): hỏi Core tính lại quà cho đúng giỏ, kênh, ngày, đúng bản các chương trình trên đơn / phiếu
 * (core.policy.evaluate — chỉ đọc, không ghi), rồi so bằng hàm thuần `domain/gift-check.ts`. Core không trả lời → `giftOver: null`
 * (không kết luận, không chặn bán). Dùng ở: nhận đơn máy bán có mạng (chặn), đơn mất mạng (cảnh báo), phiếu bán BH10 (cảnh báo trên form + lúc duyệt).
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: hỏi Core tính lại quà để kiểm tặng thừa (đóng góp)
import type { ActionContext } from '@bizcity/module-sdk';
import { evalLinesOf, giftChoiceOf, giftOverOf, sentGifts, zGiftKeysOf, zeroPriceOf, type CheckLine, type GiftEval, type GiftOver, type ZeroPrice } from './domain/gift-check.js';

export type GiftCheckInput = {
  docDate: string; branchCode: string; channel?: string | null | undefined; lines: readonly CheckLine[];
  /** Bản chương trình đơn / phiếu mang (policyRefs) — tính lại đúng bản đó. */
  versions?: ReadonlyMap<string, number> | undefined;
  at?: { time?: string; weekday?: number } | null | undefined; coupons?: readonly string[] | undefined; orderType?: 'retail' | 'wholesale' | 'so' | undefined;
};
/** [2026-12-12 Võ Hoàng] NT-BH-121: `zGifts` = khoá `<chương trình>|<mã quà>` Core đánh dấu Z; null = Core không trả lời (đóng góp). */
export type GiftCheck = { giftOver: GiftOver[] | null; zeroPrice: ZeroPrice[]; zGifts: Set<string> | null };

type ActionsCtx = Pick<ActionContext, 'actions'>;

export async function checkGifts(ctx: ActionsCtx, i: GiftCheckInput): Promise<GiftCheck> {
  const zeroPrice = zeroPriceOf(i.lines);
  const sent = sentGifts(i.lines);
  if (!sent.size) return { giftOver: [], zeroPrice, zGifts: new Set() };
  const lines = evalLinesOf(i.lines);
  // Không có hàng mua để Core tính (Core cần ≥ 1 dòng) → không kết luận (vd chương trình tặng không cần mua).
  if (!lines.length) return { giftOver: null, zeroPrice, zGifts: null };
  const keys = [...sent.keys()];
  try {
    const ev = await ctx.actions.call<GiftEval>('core.policy.evaluate', {
      docDate: i.docDate, branchCode: i.branchCode, ...(i.channel ? { channel: i.channel } : {}), lines, orderType: i.orderType ?? 'retail',
      ...(i.at ? { at: i.at } : {}), ...(i.coupons?.length ? { coupons: [...i.coupons] } : {}),
      policies: keys.slice(0, 50).map((key) => (i.versions?.get(key) ? { key, version: i.versions.get(key)! } : { key })),
      giftChoice: giftChoiceOf(i.lines),
    });
    return { giftOver: giftOverOf(i.lines, ev), zeroPrice, zGifts: zGiftKeysOf(ev) };
  } catch {
    return { giftOver: null, zeroPrice, zGifts: null }; // nuot-loi: Core không tính được — không kết luận tặng thừa, không chặn bán
  }
}
