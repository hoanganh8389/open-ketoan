/**
 * Đơn giao trên máy bán (phiếu NT-BH-073, chốt G1–G7 ngày 29/11/2026) — phần thuần, không đọc CSDL.
 *
 * Đơn giao = đơn bán lẻ máy bán kèm thông tin giao. Khách TRẢ TRƯỚC đủ tiền (luật máy bán: không nợ, không dư); đơn ghi bán ngay như
 * đơn thường. Phí ship thu khách là một dòng dịch vụ trên đơn (mã khai ở BH17). Trạng thái giao chỉ là thông tin theo dõi:
 *   Chờ lấy hàng (waiting) → Đang giao (shipping) → Đã giao (delivered) | Không thành (failed); Chờ lấy → Không thành cũng được.
 * Không thành → thu ngân lập phiếu trả + hoàn tiền như trả hàng thường, không tính hạn trả.
 */
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: khuôn thông tin giao, dòng phí ship, bước trạng thái, ngày treo (đóng góp)
import { roundMoney, z } from '@bizcity/module-sdk';
import type { OrderProblem } from './order.js';

export const DELIVERY_STATUSES = ['waiting', 'shipping', 'delivered', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export const DELIVERY_LABEL: Record<DeliveryStatus, string> = { waiting: 'Chờ lấy hàng', shipping: 'Đang giao', delivered: 'Đã giao', failed: 'Không thành' };

/** Bước được đi từ mỗi trạng thái (Đã giao / Không thành là bước cuối). */
export const DELIVERY_NEXT: Record<DeliveryStatus, readonly DeliveryStatus[]> = {
  waiting: ['shipping', 'failed'], shipping: ['delivered', 'failed'], delivered: [], failed: [],
};
export const isOpenDelivery = (s: DeliveryStatus) => s === 'waiting' || s === 'shipping';

const text = (max: number) => z.string().trim().max(max);
/** Thông tin giao máy bán gửi kèm đơn (`OrderDraft.delivery`). Phí ship là tiền gồm thuế, đồng. */
export const deliveryDraftSchema = z.object({
  receiver: text(200).min(1, 'Thiếu tên người nhận'),
  phone: text(20).regex(/^0\d{9,10}$/, 'SĐT người nhận 10–11 số, bắt đầu bằng 0'),
  address: text(500).min(1, 'Thiếu địa chỉ giao'),
  note: text(500).optional(),
  fee: z.number().int('Phí ship là số nguyên đồng').min(0, 'Phí ship không được âm').max(100_000_000),
  carrier: text(64).optional(),
});
export type DeliveryDraft = z.infer<typeof deliveryDraftSchema>;

/** Đổi trạng thái / thông tin trên màn Đơn giao. `status` trống = chỉ sửa hãng / mã vận đơn / ghi chú. */
export const deliveryChangeSchema = z.object({
  status: z.enum(DELIVERY_STATUSES).optional(),
  carrier: text(64).optional(),
  trackingNo: text(64).optional(),
  note: text(500).optional(),
});
export type DeliveryChange = z.infer<typeof deliveryChangeSchema>;

type Line = { lineId: string; sku: string; unitQty: number; clientUnitPrice: number; isGift?: boolean };
type Draft = { delivery?: DeliveryDraft; lines: readonly Line[] };

/** Dòng phí ship của đơn giao: mã = mã dịch vụ phí ship (BH17), không phải dòng quà. Đơn không giao → không có. */
export function shipFeeLines<L extends Line>(draft: { delivery?: DeliveryDraft; lines: readonly L[] }, feeSku: string): L[] {
  if (!draft.delivery || !feeSku) return [];
  return draft.lines.filter((l) => l.sku === feeSku && !l.isGift);
}

/** Dòng còn phải đúng bảng giá: bỏ dòng phí ship của đơn giao (giá = phí ship nhập trên máy bán, không theo bảng giá). */
export function priceCheckedLines<L extends Line>(draft: { delivery?: DeliveryDraft; lines: readonly L[] }, feeSku: string): L[] {
  const ship = new Set(shipFeeLines(draft, feeSku).map((l) => l.lineId));
  return draft.lines.filter((l) => !ship.has(l.lineId));
}

// [2026-11-30 11:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (Hoàng chốt 30/11 câu 3): phí ship KHÔNG tính vào ngưỡng voucher / khuyến mại / điểm (đóng góp)
/**
 * Đơn tính thử bỏ dòng phí ship — đem hỏi module loyalty / voucher (đơn tối thiểu, điểm đơn này, voucher lần mua sau), khớp máy bán
 * (máy bán tính khuyến mại / voucher trên giỏ hàng, phí ship cộng sau). Không phải đơn giao / phí 0 → trả nguyên.
 */
export function withoutShip<B extends { total: number; lines: { draft: { lineId: string }; money: { gross: number } }[] }>(
  base: B | { problem: OrderProblem }, draft: { delivery?: DeliveryDraft; lines: readonly Line[] }, feeSku: string): B | { problem: OrderProblem } {
  if ('problem' in base) return base;
  const ship = new Set(shipFeeLines(draft, feeSku).map((l) => l.lineId));
  if (!ship.size) return base;
  const shipGross = base.lines.filter((l) => ship.has(l.draft.lineId)).reduce((t, l) => roundMoney(t + l.money.gross), 0);
  return { ...base, lines: base.lines.filter((l) => !ship.has(l.draft.lineId)), total: roundMoney(base.total - shipGross) };
}

/**
 * Voucher TGS / hãng của đơn giao chỉ trừ trên hàng, không trừ vào dòng phí ship: mã áp cả đơn (applicableSkus null) → các mã hàng của
 * đơn trừ mã phí ship; mã có danh sách → bỏ mã phí ship khỏi danh sách.
 */
/** Id các dòng phí ship của đơn giao (rỗng khi không giao / phí 0) — dòng không nhận tiền giảm voucher đổi điểm. */
export const shipLineIds = (draft: { delivery?: DeliveryDraft; lines: readonly Line[] }, feeSku: string): ReadonlySet<string> =>
  new Set(shipFeeLines(draft, feeSku).map((l) => l.lineId));

export function vouchersWithoutShip<V extends { applicableSkus: string[] | null }>(vouchers: readonly V[], draft: { delivery?: DeliveryDraft; lines: readonly Line[] }, feeSku: string): V[] {
  if (!shipFeeLines(draft, feeSku).length) return [...vouchers];
  const goods = [...new Set(draft.lines.filter((l) => l.sku !== feeSku).map((l) => l.sku))];
  return vouchers.map((v) => ({ ...v, applicableSkus: v.applicableSkus === null ? goods : v.applicableSkus.filter((s) => s !== feeSku) }));
}

const vnd = (n: number) => n.toLocaleString('vi-VN');

/**
 * Kiểm đơn giao trước khi tính tiền. Phí > 0: phải khai mã phí ship (BH17) và có dòng phí ship cộng đúng bằng phí. Đổi hàng không kèm giao.
 * [2026-12-10 Võ Hoàng] NT-BH-108 (chốt 10/12): bật bán ghi nợ (Ớt Chuông) thì đổi hàng được kèm giao (khách online đổi + giao + nợ phần chênh) — `exchangeDelivery`.
 */
export function deliveryProblem(draft: Draft, feeSku: string, opts: { exchange?: boolean; exchangeDelivery?: boolean } = {}): OrderProblem | null {
  const d = draft.delivery;
  if (!d) return null;
  if (opts.exchange && !opts.exchangeDelivery) {
    return { kind: 'validation', reason: 'POS_NOT_SUPPORTED_YET', message: 'Đổi hàng không kèm giao hàng — lập đơn giao riêng', details: { field: 'delivery' } };
  }
  if (d.fee > 0 && !feeSku) {
    return {
      kind: 'validation', reason: 'PHIEU_BAN_NO_SHIP_FEE_ITEM',
      message: `Đơn giao có phí ship ${vnd(d.fee)} mà chưa khai mã dịch vụ phí ship ở Cài đặt bán hàng (BH17, khối Giao hàng) — báo kế toán khai, hoặc để phí ship 0`,
      details: { fee: d.fee },
    };
  }
  const ship = shipFeeLines(draft, feeSku);
  const sum = ship.reduce((t, l) => roundMoney(t + l.clientUnitPrice * l.unitQty), 0);
  if (sum !== d.fee) {
    return {
      kind: 'conflict', reason: 'POS_PRICE_CHANGED',
      message: `Dòng phí ship ${vnd(sum)} khác phí ship của thông tin giao ${vnd(d.fee)} — mở lại Giao hàng rồi thanh toán lại`,
      details: { fee: d.fee, shipLines: sum, sku: feeSku },
    };
  }
  return null;
}

/** Bước đổi trạng thái có hợp lệ không; trả câu báo khi sai bước (null = được). */
export function stepProblem(from: DeliveryStatus, to: DeliveryStatus): string | null {
  if (DELIVERY_NEXT[from].includes(to)) return null;
  if (!isOpenDelivery(from)) return `Đơn giao đã ở bước cuối "${DELIVERY_LABEL[from]}" — không đổi được nữa`;
  return `Không chuyển được từ "${DELIVERY_LABEL[from]}" sang "${DELIVERY_LABEL[to]}" (thứ tự: Chờ lấy hàng → Đang giao → Đã giao | Không thành)`;
}

/** Ngày lịch (giờ Việt Nam) của một thời điểm. */
export const vnDay = (at: Date | string) => new Date(new Date(at).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** Số ngày đơn nằm ở trạng thái hiện tại (theo ngày lịch Việt Nam). */
export function daysInStatus(statusAt: Date | string, today: string): number {
  const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.max(0, Math.round((at(today) - at(vnDay(statusAt))) / 86_400_000));
}

/** Treo = còn Chờ lấy / Đang giao mà đã quá N ngày ở trạng thái đó. */
export const isStale = (status: DeliveryStatus, days: number, staleDays: number) => isOpenDelivery(status) && days > staleDays;

export const DELIVERY_STALE_DEFAULT = 5;
/** Khoá N ngày treo (BH17): số nguyên 1–60; lạ / trống → 5. */
export const parseStaleDays = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 60 ? (v as number) : DELIVERY_STALE_DEFAULT);
/** Khoá mã phí ship: chuỗi không khoảng trắng; lạ → ''. */
export const parseFeeSku = (v: unknown) => (typeof v === 'string' && /^\S{1,64}$/.test(v.trim()) ? v.trim() : '');

export type DeliveryLog = { at: string; by: string; byName: string; from: DeliveryStatus | null; to: DeliveryStatus; note?: string; carrier?: string; trackingNo?: string };

// [2026-11-30 02:22 PM Võ Hoàng] NGHIEM-THU — NT-BH-074: phiếu trả ghi kèm tiền dòng phí ship — module loyalty không hoàn điểm phần đó (đóng góp)
/**
 * Tiền trả (gồm thuế) của các dòng phí ship trong một phiếu trả của đơn giao — `{ shipFeeRefund }` để gộp vào bản chụp phiếu trả
 * (sự kiện pos.return.recorded). Mã phí ship lấy ở bản chụp đơn gốc (`delivery.feeSku`, NT-BH-073). Không phải đơn giao / phiếu không có
 * dòng phí ship → `{}`. Tổng tiền trả của phiếu không đổi: trường này chỉ cho sổ điểm biết phần không mang điểm.
 */
export function shipFeeRefundOf(orderSnapshot: unknown, lines: readonly { sku: string; isGift?: boolean; refundNet: number; refundTax: number }[]): { shipFeeRefund?: number } {
  const feeSku = (orderSnapshot as { delivery?: { feeSku?: string } } | null)?.delivery?.feeSku;
  if (!feeSku) return {};
  const amount = lines.filter((l) => l.sku === feeSku && !l.isGift).reduce((t, l) => roundMoney(t + l.refundNet + l.refundTax), 0);
  return amount > 0 ? { shipFeeRefund: amount } : {};
}
