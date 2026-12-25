/**
 * Đơn bán lúc mất mạng gửi bù (phiếu NT-BH-077, khuôn sổ nhận của Core open-silk ADR-0003): máy chủ KHÔNG từ chối vì lệch giá / khuyến mại —
 * khớp thì ghi sổ như thường (biên nhận `posted`); lệch thì vẫn ghi sổ theo đúng số đã thu và đánh dấu chờ duyệt (`pending_approval`) kèm
 * lý do chuẩn (UPPER_SNAKE). Phần nghiệp vụ thuần: lý do, so bản chính sách, so kết quả tính lại, chia phần chênh tiền thu. Không I/O.
 */
// [2026-12-01 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: lý do chờ duyệt của đơn mất mạng, so bản chính sách / kết quả tính lại, ghi theo tiền đã thu (đóng góp)
import { allocate, roundMoney } from '@bizcity/module-sdk';
import type { OrderDraft, OrderLineDraft } from './schema.js';
import type { PriceIssue } from './price.js';
import type { QuotaShort, PromoChannelIssue } from './promo.js';
import { KIND_LABEL, type LimitShort } from './promo-limits.js';
import type { StockShort } from './stock.js';
import { loyaltyGiftIndex } from './order.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C10: quà tay không cần căn cứ chương trình; lý do chờ duyệt mới MANUAL_PROMO_NO_RIGHT (đóng góp)
import { isManualGift } from './manual-promo.js';
// [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033 R6: lý do chờ duyệt QTY_DECIMAL — đơn mất mạng gửi bù sai luật số lẻ (đóng góp)
import { qtyDecimalMessage, type QtyDecimalIssue } from './qty-decimals.js';

/**
 * Lý do chờ duyệt (không phải mã lỗi: đơn đã nhận). MANUAL_PROMO_NO_RIGHT: người gửi đơn mất mạng không còn trong danh sách quà tay / giảm tay (NT-BH-087).
 * QTY_DECIMAL: số lượng lẻ không còn hợp lệ lúc gửi bù — ĐVT đã bỏ tích Cho bán số lẻ (DM15) / công tắc BH17 ⑦ vừa bật (NT-DM-033 R6).
 */
export const OFFLINE_REASONS = ['PRICE_MISMATCH', 'TOTAL_MISMATCH', 'PROMO_REF_MISSING', 'PROMO_VERSION_STALE', 'PROMO_MISMATCH', 'PROMO_QUOTA', 'PROMO_CHANNEL', 'STOCK_SHORT', 'MANUAL_PROMO_NO_RIGHT', 'QTY_DECIMAL'] as const;
export type OfflineReasonCode = (typeof OFFLINE_REASONS)[number];
export type OfflineReason = { reason: OfflineReasonCode; message: string; items?: unknown };

/** Biên nhận nghiệp vụ của đơn mất mạng (gắn vào bản chụp đơn, máy bán đọc lúc gửi bù). */
export type OfflineReceipt = { outcome: 'posted' | 'pending_approval'; reasons: OfflineReason[]; offlineCreatedAt: string };

/** Một lý do chờ duyệt (mã UPPER_SNAKE trong DỮ LIỆU đơn, không phải mã lỗi trả về — không khai ERROR_REASONS). */
const why = (reason: OfflineReasonCode, message: string, items?: unknown): OfflineReason => (items === undefined ? { reason, message } : { reason, message, items });

export const receiptOf = (reasons: readonly OfflineReason[], offlineCreatedAt: string): OfflineReceipt =>
  ({ outcome: reasons.length ? 'pending_approval' : 'posted', reasons: [...reasons], offlineCreatedAt });

const vnd = (n: number) => n.toLocaleString('vi-VN');

/** Chương trình đang hiệu lực tại ngày bán (core.policy.list). */
export type LivePolicy = { policyKey: string; version: number; contentHash: string };
export type DraftRef = { key: string; version: number; hash?: string | undefined };

/** Dòng mang chương trình (dòng quà / dòng giảm), trừ quà đổi điểm (căn cứ là module loyalty) và quà tay (NT-BH-087 — căn cứ là danh sách nhân viên). */
const promoLines = (lines: readonly OrderLineDraft[]) => lines.filter((l) => !loyaltyGiftIndex(l) && !isManualGift(l) && (l.isGift || (l.promoDiscount ?? 0) > 0));

/** Dòng quà / giảm thiếu căn cứ (không có policyRefs kèm băm cùng bản) — computeOrder chặn đơn có mạng, đơn mất mạng ghi lý do. */
export function missingRefs(draft: Pick<OrderDraft, 'lines' | 'policyRefs'>): OfflineReason | null {
  const refs = new Map((draft.policyRefs ?? []).filter((r) => r.hash).map((r) => [r.key, r]));
  const bad = promoLines(draft.lines).filter((l) => !l.policyRef || !refs.has(l.policyRef.key) || refs.get(l.policyRef.key)!.version !== l.policyRef.version);
  if (!bad.length) return null;
  return why('PROMO_REF_MISSING', `Dòng quà / giảm không kèm căn cứ chương trình (mã + bản + băm): ${bad.map((l) => l.sku).join(', ')}`, bad.map((l) => ({ lineId: l.lineId, sku: l.sku })));
}

/** Chương trình trên đơn không còn là bản hiệu lực tại ngày bán: bản khác, khác băm, đã ngừng. */
export function staleRefs(refs: readonly DraftRef[], live: readonly LivePolicy[]): OfflineReason | null {
  const out: { key: string; version: number; live: number | null; why: string }[] = [];
  for (const r of refs) {
    const now = live.find((p) => p.policyKey === r.key);
    if (!now) out.push({ key: r.key, version: r.version, live: null, why: 'không còn hiệu lực' });
    else if (now.version !== r.version) out.push({ key: r.key, version: r.version, live: now.version, why: `bản hiệu lực là ${now.version}` });
    else if (r.hash && now.contentHash && r.hash !== now.contentHash) out.push({ key: r.key, version: r.version, live: now.version, why: 'nội dung khác bản đã phát hành' });
  }
  if (!out.length) return null;
  return why('PROMO_VERSION_STALE', `Máy bán dùng chương trình bản cũ: ${out.map((x) => `${x.key} bản ${x.version} (${x.why})`).join('; ')}`, out);
}

/** Kết quả Core tính lại (core.policy.evaluate) — phần dùng để so. */
export type Recomputed = { discounts: { amount: number; policyRef: { key: string } }[]; gifts: { sku: string; qty: number; policyRef: { key: string } }[] };

/** Tiền giảm theo chương trình + quà (đơn vị nhỏ nhất) của đơn máy ghi. */
export function promoOfDraft(lines: readonly OrderLineDraft[]): { discount: number; gifts: Map<string, number> } {
  const gifts = new Map<string, number>();
  let discount = 0;
  for (const l of lines) {
    if (loyaltyGiftIndex(l)) continue;
    if (l.isGift) { if (l.policyRef) gifts.set(l.sku, (gifts.get(l.sku) ?? 0) + l.unitQty * (l.unitRatio ?? 1)); continue; }
    if (!l.manualDiscount) discount += l.promoDiscount ?? 0;
  }
  return { discount, gifts };
}

/** So khuyến mại máy ghi với Core tính lại (cùng giỏ, kênh, giờ bán): tổng tiền giảm và quà theo mã hàng. */
export function comparePromo(lines: readonly OrderLineDraft[], core: Recomputed): OfflineReason | null {
  const mine = promoOfDraft(lines);
  const coreDiscount = core.discounts.reduce((t, d) => t + d.amount, 0);
  const coreGifts = new Map<string, number>();
  for (const g of core.gifts) coreGifts.set(g.sku, (coreGifts.get(g.sku) ?? 0) + g.qty);
  const diffs: string[] = [];
  if (coreDiscount !== mine.discount) diffs.push(`tiền giảm máy ghi ${vnd(mine.discount)}, tính lại ${vnd(coreDiscount)}`);
  for (const sku of [...new Set([...mine.gifts.keys(), ...coreGifts.keys()])].sort()) {
    const a = mine.gifts.get(sku) ?? 0;
    const b = coreGifts.get(sku) ?? 0;
    if (a !== b) diffs.push(`quà ${sku} máy ghi ${a}, tính lại ${b}`);
  }
  if (!diffs.length) return null;
  return why('PROMO_MISMATCH', `Khuyến mại khác kết quả tính lại theo giờ bán: ${diffs.join('; ')}`,
    { discount: mine.discount, recomputedDiscount: coreDiscount, gifts: Object.fromEntries(mine.gifts), recomputedGifts: Object.fromEntries(coreGifts) });
}

/** Giờ bán theo giờ Việt Nam (HH:MM, thứ Hai = 1 … Chủ nhật = 7) từ `offlineCreatedAt` — ngữ cảnh khung giờ của chương trình. */
export function vnClock(iso: string): { time: string; weekday: number } | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + 7 * 3600_000);
  const w = d.getUTCDay();
  return { time: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`, weekday: w === 0 ? 7 : w };
}

/** Thân gọi Core tính lại: dòng hàng bán (không quà, không giảm tay) quy về đơn vị nhỏ nhất, như máy bán gửi. */
export function evaluateLines(lines: readonly OrderLineDraft[]) {
  return lines.filter((l) => !l.isGift && !l.manualDiscount && l.unitQty > 0).map((l) => {
    const ratio = l.unitRatio ?? 1;
    return { lineKey: l.lineId, sku: l.sku, qty: l.unitQty * ratio, price: roundMoney(l.clientUnitPrice / ratio) };
  });
}

/** Lý do từ các nhánh "nhận đơn mất mạng, đánh dấu" đã có (giá, lượt, kênh, tồn). */
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D8): vượt hạn mức số lượng lúc mất mạng — cùng lý do PROMO_QUOTA (đóng góp)
export function flaggedReasons(f: { price: readonly PriceIssue[]; quota: readonly QuotaShort[]; channel: readonly PromoChannelIssue[]; stock: readonly StockShort[]; limits?: readonly LimitShort[] }): OfflineReason[] {
  const out: OfflineReason[] = [];
  if (f.price.length) {
    out.push(why('PRICE_MISMATCH', `Giá trên đơn khác bảng giá hiện hành / chưa có giá: ${f.price.map((p) => `${p.sku} (${p.unit}) ${vnd(p.clientPrice)}${p.price === null ? ', chưa có giá' : ` → ${vnd(p.price)}`}`).join('; ')}`, f.price));
  }
  if (f.quota.length) out.push(why('PROMO_QUOTA', `Vượt hạn mức lượt khuyến mại: ${f.quota.map((q) => `${q.key} (đã dùng ${q.used}/${q.quota})`).join('; ')}`, f.quota));
  if (f.limits?.length) {
    out.push(why('PROMO_QUOTA', `Vượt hạn mức số lượng khuyến mại: ${f.limits.map((q) => `${q.policyKey} — ${KIND_LABEL[q.kind]} còn ${q.remaining}, đơn ${q.need}`).join('; ')}`, f.limits));
  }
  if (f.channel.length) out.push(why('PROMO_CHANNEL', `Khuyến mại không áp cho kênh của đơn: ${f.channel.map((c) => `${c.key} (${c.why})`).join('; ')}`, f.channel));
  if (f.stock.length) out.push(why('STOCK_SHORT', `Bán quá tồn: ${f.stock.map((s) => `${s.sku} cần ${s.need}, tồn ${Math.max(s.have, 0)}`).join('; ')}`, f.stock));
  return out;
}

/**
 * Ghi sổ theo đúng tiền đã thu (`clientTotal`) khi tổng máy chủ tính từ dòng (`total`) khác: chỉ sửa dòng của bản tính, đơn gốc giữ nguyên.
 * - Thu ít hơn: phần chênh là tiền giảm trên dòng (giảm tay theo số tiền — đơn mất mạng không qua bước chặn giảm tay), chia theo thành tiền dòng hàng.
 * - Thu nhiều hơn: bớt tiền giảm khuyến mại của dòng (không quá tiền giảm đang có), chia theo tiền giảm.
 * `left` = phần chưa chia được (≠ 0 khi thu nhiều hơn mà đơn không có / không đủ tiền giảm để bớt).
 */
export function alignToCollected(draft: OrderDraft, total: number, gross: ReadonlyMap<string, number>): { draft: OrderDraft; left: number; reason: OfflineReason } {
  const delta = roundMoney(draft.clientTotal - total);
  const reason = why('TOTAL_MISMATCH', `Tiền máy bán đã thu ${vnd(draft.clientTotal)} khác tổng máy chủ tính ${vnd(total)} — ghi sổ theo tiền đã thu`, { clientTotal: draft.clientTotal, total });
  const paid = draft.lines.filter((l) => !l.isGift && (gross.get(l.lineId) ?? 0) > 0);
  if (delta < 0) {
    const shares = allocate(-delta, paid.map((l) => gross.get(l.lineId)!));
    const by = new Map(paid.map((l, i) => [l.lineId, shares[i]!]));
    const lines = draft.lines.map((l) => {
      const s = by.get(l.lineId) ?? 0;
      if (!s) return l;
      const cur = l.manualDiscount?.kind === 'amount' ? l.manualDiscount.value : 0;
      return { ...l, manualDiscount: { kind: 'amount' as const, value: cur + s } };
    });
    return { draft: { ...draft, lines }, left: 0, reason };
  }
  const promo = paid.filter((l) => (l.promoDiscount ?? 0) > 0);
  const room = promo.reduce((t, l) => t + (l.promoDiscount ?? 0), 0);
  const take = Math.min(delta, room);
  if (take <= 0) return { draft, left: delta, reason };
  const shares = allocate(take, promo.map((l) => l.promoDiscount ?? 0));
  const by = new Map(promo.map((l, i) => [l.lineId, Math.min(shares[i]!, l.promoDiscount ?? 0)]));
  const lines = draft.lines.map((l) => (by.has(l.lineId) ? { ...l, promoDiscount: (l.promoDiscount ?? 0) - by.get(l.lineId)! } : l));
  return { draft: { ...draft, lines }, left: delta - take, reason };
}

/** Đơn mất mạng sai luật số lẻ (NT-DM-033 R6): "Số lượng lẻ không còn hợp lệ: Hộp không bán số lẻ (mã …: 0,5)" — dòng, ĐVT, số lượng ở items. */
export const qtyDecimalOffline = (issues: readonly QtyDecimalIssue[]): OfflineReason =>
  why('QTY_DECIMAL', `Số lượng lẻ không còn hợp lệ: ${qtyDecimalMessage(issues)}`, issues.map((i) => ({ ...i })));

/** Câu ngắn cho màn duyệt / máy bán: "PROMO_VERSION_STALE: …; …". */
export const reasonsText = (rs: readonly OfflineReason[]) => rs.map((r) => r.message).join('; ');
