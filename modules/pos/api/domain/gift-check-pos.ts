/**
 * Nối luật tặng thừa / dòng giá 0 (phiếu NT-BH-100) vào đơn máy bán và cảnh báo của BH18 Tổng quan — hàm thuần, không đọc CSDL.
 * Dòng đơn → dòng kiểm (số lượng, đơn giá quy về đơn vị nhỏ nhất); kết quả kiểm → cảnh báo theo đơn `gift-over` / `zero-price` (khuôn NT-BH-092).
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: dòng đơn máy bán → dòng kiểm; kết quả kiểm → cảnh báo Tổng quan (đóng góp)
import type { OrderLineDraft } from './schema.js';
import { loyaltyGiftIndex, type CatalogItem } from './order.js';
import { isManualGift } from './manual-promo.js';
import { zeroPriceMessage, type CheckLine, type GiftOver, type ZeroPrice } from './gift-check.js';
import type { AlertCandidate, AlertSource } from './promo-alerts.js';

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Dòng đơn máy bán → dòng kiểm. Giá = giá máy gửi trên một đơn vị nhỏ nhất (đã khớp bảng giá ở bước kiểm giá). */
export function checkLinesOfDraft(lines: readonly OrderLineDraft[], catalog: ReadonlyMap<string, Pick<CatalogItem, 'variant'>>): CheckLine[] {
  return lines.map((l) => {
    const ratio = l.unitRatio ?? 1;
    return {
      lineKey: l.lineId, sku: l.sku, qty: r4(l.unitQty * ratio), price: r4(l.clientUnitPrice / ratio), isGift: Boolean(l.isGift),
      policyKey: l.policyRef?.key, manual: isManualGift(l), loyalty: Boolean(loyaltyGiftIndex(l)), internal: catalog.get(l.sku)?.variant === 'internal',
    };
  });
}

type Doc = { orderId: string; code: string; branch: string; date: string };

export const giftKeys = {
  over: (source: AlertSource, orderId: string, g: Pick<GiftOver, 'key' | 'sku'>) => `gift-over|${source}:${orderId}|${g.key}|${g.sku}`,
  zero: (source: AlertSource, orderId: string, z: Pick<ZeroPrice, 'lineKey'>) => `zero-price|${source}:${orderId}|${z.lineKey}`,
};

/** Cảnh báo theo đơn của kết quả kiểm (tặng thừa chỉ khi Core kết luận được). */
export function giftCheckAlerts(source: AlertSource, d: Doc, c: { giftOver: readonly GiftOver[] | null; zeroPrice: readonly ZeroPrice[] }): AlertCandidate[] {
  const base = { scope: 'order' as const, branchCode: d.branch, branches: [d.branch], source, refId: d.orderId, refCode: d.code, date: d.date };
  return [
    ...(c.giftOver ?? []).map((g): AlertCandidate => ({
      ...base, kind: 'gift-over', key: giftKeys.over(source, d.orderId, g), policyKey: g.key,
      detail: { orderId: d.orderId, code: d.code, branch: d.branch, date: d.date, key: g.key, sku: g.sku, sent: g.sent, entitled: g.entitled, message: g.why },
    })),
    ...c.zeroPrice.map((z): AlertCandidate => ({
      ...base, kind: 'zero-price', key: giftKeys.zero(source, d.orderId, z), policyKey: '',
      detail: { orderId: d.orderId, code: d.code, branch: d.branch, date: d.date, lineKey: z.lineKey, sku: z.sku, qty: z.qty, why: z.why, message: zeroPriceMessage(z) },
    })),
  ];
}
