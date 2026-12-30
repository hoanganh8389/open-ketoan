/**
 * Bán buôn đợt 1 (phiếu NT-BH-079) — hàm thuần: Loại bán của phiếu / đơn (Bán lẻ / Bán buôn), loại đơn gửi Core khi tính khuyến mại,
 * kiểm điều kiện "Loại đơn" của chương trình trên chứng từ, khi nào cần quyền Lập phiếu bán buôn. Không viết số tài khoản: phiếu bán Bán buôn
 * nộp sổ mang LÝ DO xuất (mã khai ở cài đặt bizcity.phieu_ban.wholesale_reason). Lõi hiện chọn tài khoản doanh thu theo Quy tắc hạch toán
 * (ACC41), không theo lý do — doanh thu riêng 51112 chờ chủ repo mở (phiếu §7).
 */
// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: Loại bán, loại đơn cho khuyến mại, quyền bán buôn (đóng góp)
import { z } from '@bizcity/module-sdk';

export const SALE_TYPES = ['retail', 'wholesale'] as const;
export type SaleType = (typeof SALE_TYPES)[number];
/** Ô Loại bán ở đầu vào: trống / vắng = Bán lẻ. */
export const saleTypeInput = z.enum(SALE_TYPES).optional().or(z.literal('').transform(() => undefined));

/** Quyền Lập / sửa phiếu bán và đơn đặt hàng Bán buôn (HT12). */
export const BAN_BUON_PERMISSION = 'phieu-ban:wholesale';
// [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — quyền Ghi sổ và Điều chỉnh / huỷ chứng từ Bán buôn (màn BH32) (đóng góp)
/** Ghi sổ phiếu bán Bán buôn (BH32). */
export const BAN_BUON_GHI_SO = 'phieu-ban:wholesale-approve';
/** Lập điều chỉnh, huỷ phiếu bán Bán buôn đã ghi sổ (BH32). */
export const BAN_BUON_DIEU_CHINH = 'phieu-ban:wholesale-adjust';
/** Cài đặt: mã lý do xuất (DM18) của phiếu bán Bán buôn — trống = lý do mặc định của phiếu bán. */
export const WHOLESALE_REASON = 'bizcity.phieu_ban.wholesale_reason';

/** Loại bán chuẩn hoá: chỉ `wholesale` mới là Bán buôn; còn lại (vắng, '', retail) = Bán lẻ. */
export const saleTypeOf = (v: unknown): SaleType => (v === 'wholesale' ? 'wholesale' : 'retail');
/** Phần thân chứng từ lưu Loại bán: chỉ ghi khi Bán buôn (phiếu cũ / bán lẻ không có ô — như cũ). */
export const saleTypeField = (v: unknown): { saleType?: 'wholesale' } => (saleTypeOf(v) === 'wholesale' ? { saleType: 'wholesale' } : {});

export type OrderType = 'retail' | 'wholesale' | 'so';
/**
 * Loại đơn gửi Core (`orderType` của core.policy.evaluate — ô "Loại đơn" của BH18):
 *   phiếu bán BH10: Bán lẻ → retail, Bán buôn → wholesale; đơn đặt hàng BH20: Bán lẻ → so, Bán buôn → wholesale.
 */
export function orderTypeOf(source: 'doc' | 'order', saleType: unknown): OrderType {
  if (saleTypeOf(saleType) === 'wholesale') return 'wholesale';
  return source === 'order' ? 'so' : 'retail';
}

const ORDER_TYPE_LABEL: Record<OrderType, string> = { retail: 'bán lẻ', wholesale: 'bán sỉ', so: 'đặt hàng' };
/** Lý do chương trình (điều kiện `orderTypes`) không áp cho loại đơn này; null = áp được / không có điều kiện. Cùng câu với Core. */
export function orderTypeMismatch(c: { orderTypes?: string[] } | null | undefined, orderType: OrderType): string | null {
  if (!c?.orderTypes?.length) return null;
  if (c.orderTypes.includes(orderType)) return null;
  return `chỉ áp đơn ${c.orderTypes.map((x) => ORDER_TYPE_LABEL[x as OrderType] ?? x).join(', ')}`;
}

export type OrderTypeIssue = { key: string; orderType: OrderType; why: string };
/** Các chương trình trên chứng từ có điều kiện Loại đơn không khớp. Chương trình không có trong danh sách (đã ngừng / khác ngày) → bỏ qua. */
export function orderTypeIssues(keys: readonly string[], conds: ReadonlyMap<string, { orderTypes?: string[] } | null>, orderType: OrderType): OrderTypeIssue[] {
  return [...new Set(keys)].sort().flatMap((key) => {
    const why = orderTypeMismatch(conds.get(key), orderType);
    return why ? [{ key, orderType, why }] : [];
  });
}
export const orderTypeMessage = (xs: readonly OrderTypeIssue[], saleType: SaleType) =>
  `Khuyến mại không áp được cho chứng từ ${saleType === 'wholesale' ? 'Bán buôn' : 'Bán lẻ'}: ${xs.map((x) => `${x.key} — ${x.why}`).join('; ')} — đổi Loại bán hoặc bấm Áp khuyến mại lại`;

/** Lưu chứng từ cần quyền Lập phiếu bán buôn: chứng từ sau khi lưu là Bán buôn, hoặc đang Bán buôn mà đổi về Bán lẻ. */
export const needsWholesalePermission = (before: unknown, after: unknown) =>
  saleTypeOf(after) === 'wholesale' || saleTypeOf(before) === 'wholesale';
