/**
 * Khuôn đơn máy bán gửi lên (OrderDraft của hợp đồng tgs_pos_react/openapi/pos.yaml), phần module pos đọc ở W1.
 * Trường máy gửi mà W1 chưa dùng vẫn nhận (passthrough) để lưu nguyên văn vào mod_pos.orders.draft.
 */
import { z } from '@bizcity/module-sdk';
import { deliveryDraftSchema } from './delivery.js';

const vnd = z.number().int('Tiền là số nguyên đồng');

export const manualDiscountSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('amount'), value: vnd.min(0, 'Tiền giảm không được âm') }),
  z.object({ kind: z.literal('percent'), value: z.number().gt(0).max(100, 'Giảm % tối đa 100') }),
]);

const lotPart = z.object({ lotNo: z.string().max(64), expDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), qty: z.number().gt(0) });

/** NT-BH-144: một bộ combo giá cố định mà dòng góp hàng vào (khuôn LineCombo của hợp đồng pos.yaml). */
export const lineComboSchema = z.object({
  key: z.string().trim().min(1).max(64),
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(120),
  times: z.number().int().min(1),
  qty: z.number().min(0).optional(),
  // [2026-12-26 10:14 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 26/12: tiền giảm Core chia vào dòng cho bộ (detail.bundles[].lines[].amount, cả các lần bộ) —
  //   bill gom bộ thành một dòng giá bộ, in lại từ bản chụp đơn. Chỉ hiển thị: không vào tiền / chứng từ; đơn cũ không có (đóng góp)
  amount: z.number().int().min(0).optional(),
});

export const orderLineDraftSchema = z.object({
  lineId: z.string().min(1).max(64),
  productId: z.string().max(64).optional(),
  sku: z.string().trim().min(1).max(64),
  unitName: z.string().trim().min(1).max(40),
  unitQty: z.number().gt(0, 'Số lượng phải lớn hơn 0'),
  /** Tỉ lệ ĐVT bán / đơn vị nhỏ nhất (máy biết từ bảng giá WP); thiếu = 1. */
  unitRatio: z.number().gt(0).optional(),
  clientUnitPrice: vnd.min(0, 'Giá không được âm'),
  manualDiscount: manualDiscountSchema.optional(),
  note: z.string().max(500).optional(),
  isGift: z.boolean().optional(),
  giftKey: z.string().optional(),
  giftSourceLineId: z.string().optional(),
  promotionId: z.number().int().optional(),
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — dòng quà tách sang bill Z (không hoá đơn): nhân viên bấm "Tặng quà Z", hoặc chương trình khuyến mại bật
  //   "Tách bill Z" cho quà của nó (máy bán gắn cờ). Chỉ dòng quà 0đ; bill chính phải có hàng mua (docs/nghiep-vu/54) (đóng góp)
  zBill: z.boolean().optional(),
  // [2026-12-16 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-127: false = dòng hàng bỏ tích Xuất VAT theo chương trình BH18 (không lên hoá đơn). MÁY CHỦ gắn
  //   (gift-check.ts ganKhongVatHang); máy gửi bị bỏ (đóng góp)
  xuatVat: z.literal(false).optional(),
  // [2026-11-12 10:35 PM Võ Hoàng] POS-KM — NT-BH-003 (đóng góp): dòng sinh ra / được giảm theo chương trình bán (Core tính, POST /api/v1/policies/evaluate).
  /** Chương trình của dòng: dòng quà (`line: gift`) hoặc dòng được giảm (`line: discount`). Key phải có trong `policyRefs` của đơn. */
  policyRef: z.object({ key: z.string().trim().min(1).max(64), version: z.number().int().min(1), line: z.enum(['gift', 'discount']).optional() }).optional(),
  /** Tiền giảm theo chương trình (gồm thuế) của cả dòng — đúng `discounts[].amount` Core trả. */
  promoDiscount: vnd.min(0, 'Tiền giảm không được âm').optional(),
  // [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D6): máy bán hết hạn mức chỉ giảm một phần dòng — số lượng (ĐVT nhỏ nhất) được giảm; không gửi = cả dòng (đóng góp)
  /** Số lượng ĐVT nhỏ nhất của dòng được giảm theo chương trình (≤ SL dòng × tỉ lệ ĐVT); chỉ gửi khi máy bán giảm ít hơn SL dòng. */
  promoQty: z.number().min(0, 'Số lượng được giảm không được âm').optional(),
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: kho của dòng máy đọc từ bootstrap (quà → kho quà) — chỉ để máy hiển thị; máy chủ quyết theo cài đặt (đóng góp)
  warehouseCode: z.string().trim().max(64).optional(),
  // [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: dòng giảm theo lô / hạn dùng — chép nguyên `discounts[].lots` / `discounts[].plan` Core trả;
  // thu ngân không chọn lô (C3). Phiếu bán ghi lô từng phần để kho xuất đúng lô đã giảm (đóng góp)
  /** Lô được giảm (đơn vị nhỏ nhất) — `discounts[].lots` của Core. */
  promoLots: z.array(lotPart).max(50).optional(),
  /** Lô dự kiến xuất của cả dòng — `discounts[].plan` của Core. */
  lotPlan: z.array(lotPart).max(50).optional(),
  // [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C5: lý do gõ tự do của dòng giảm tay / quà tay (giftKey `tay:<lineId>`) — máy chủ bắt có
  // ở đơn có mạng (thiếu → lỗi kiểm dữ liệu), đơn mất mạng gửi bù vẫn nhận (đóng góp)
  /** Lý do giảm tay / quà ngoài chương trình (1–200 ký tự). */
  manualReason: z.string().trim().max(200, 'Lý do tối đa 200 ký tự').optional(),
  // [2026-12-25 08:36 AM Võ Hoàng] NGHIEM-THU — NT-BH-144: dòng thuộc bộ nào của chương trình Combo giá cố định (sale.promo.combo@2) — máy bán chép
  //   `detail.bundles` Core trả; bản chụp đơn giữ nguyên để bill in "Combo <tên> × n" và truy vết (R-COMBO-4). Chỉ để hiển thị: không vào tiền,
  //   không vào chứng từ sale (bizcity_ledger_intake@1 không đổi). Đơn cũ không có (đóng góp)
  /** Bộ combo của dòng: mã chương trình + mã bộ (định danh R-COMBO-2), tên in bill, số bộ của đơn, SL đơn vị nhỏ nhất của dòng thuộc bộ. */
  combo: z.array(lineComboSchema).max(20).optional(),
}).passthrough();

export const paymentDraftSchema = z.discriminatedUnion('mode', [
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: bán ghi nợ (công tắc BH17) — `debt` = phần khách nợ lại; tiền khách đưa + nợ = phải trả (đóng góp)
  z.object({ mode: z.literal('cash'), cashGiven: vnd.min(0), debt: vnd.min(0).optional() }),
  z.object({ mode: z.literal('qr') }),
  z.object({
    mode: z.literal('split'),
    parts: z.array(z.object({ method: z.string().min(1).max(32), amount: vnd.gt(0, 'Mỗi phần phải lớn hơn 0'), voucherCount: z.number().int().optional() })).min(1),
    debt: vnd.min(0).optional(),
  }),
  z.object({ mode: z.literal('credit') }),
]);

// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: hồ sơ khách lúc bán mang MST / email / địa chỉ / tên công ty (tuỳ chọn — máy cũ không gửi vẫn nhận) (đóng góp)
/** Thông tin hoá đơn của khách máy bán sửa tại chỗ (NT-BH-034) — chỉ lưu trên đơn để điền sẵn màn hoá đơn; không đổi danh mục khách. */
const customerInvoiceInfo = {
  email: z.string().trim().max(200).optional(),
  address: z.string().trim().max(500).optional(),
  companyName: z.string().trim().max(300).optional(),
  taxCode: z.string().trim().max(20).optional(),
};
export const customerDraftSchema = z.union([
  z.object({ partnerId: z.string().trim().min(1).max(64), ...customerInvoiceInfo }),
  z.object({ retail: z.literal(true) }),
  z.object({ phone: z.string().trim().min(1).max(20), name: z.string().trim().max(200), ...customerInvoiceInfo }),
]);
export type CustomerInvoiceInfo = { email?: string; address?: string; companyName?: string; taxCode?: string };
/** Phần thông tin hoá đơn khách máy gửi (bỏ ô trống). */
export function customerInvoiceInfoOf(c: unknown): CustomerInvoiceInfo {
  const o = (c ?? {}) as Record<string, unknown>;
  const out: CustomerInvoiceInfo = {};
  for (const k of ['email', 'address', 'companyName', 'taxCode'] as const) {
    const v = typeof o[k] === 'string' ? (o[k] as string).trim() : '';
    if (v) out[k] = v;
  }
  return out;
}

export const orderDraftSchema = z.object({
  id: z.string().trim().min(8).max(64),
  /** Chi nhánh bán. Hợp đồng gửi ở header X-Branch; ctx của module chưa đọc được header (P-MP-3) nên máy gửi thêm ở thân. */
  branchCode: z.string().trim().min(1).max(32).optional(),
  reservedCode: z.string().max(12).optional(),
  // [2026-12-24 01:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-140: nguồn số phiếu — 'wp' = số WordPress đã cấp (shop nguồn local), kế toán nhận nguyên số (đóng góp)
  /** Ai cấp số ở `reservedCode`. Vắng = như cũ (số kế toán cấp trước cho máy; không hợp lệ thì kế toán cấp số mới). `'wp'` = số WordPress
   *  đã cấp và in cho khách (shop nguồn `local`, đơn đến qua hộp thư đi của cầu nối): kế toán dùng đúng số đó, trùng đơn khác → CONFLICT. */
  codeSource: z.literal('wp').optional(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày bán dạng YYYY-MM-DD'),
  shiftId: z.string().max(64),
  exportReasonCode: z.string().max(32),
  saleSource: z.string().max(32).optional(),
  customer: customerDraftSchema,
  lines: z.array(orderLineDraftSchema).min(1, 'Giỏ hàng trống').max(500),
  promotionSelections: z.array(z.unknown()),
  payment: paymentDraftSchema,
  note: z.string().max(1000).optional(),
  clientTotal: vnd.min(0),
  coreVersion: z.string().max(40),
  promotionsVersion: z.string().max(80),
  offlineCreatedAt: z.string().optional(),
  loyalty: z.object({ redeem: z.array(z.string()) }).optional(),
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: mã voucher TGS / hãng khách dùng (module voucher kiểm; máy chủ tính tiền trừ) (đóng góp)
  /** Mã voucher (module voucher) khách dùng cho đơn — nhiều mã / đơn; trừ sau khuyến mại; tổng trừ ≤ số phải trả. */
  vouchers: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  policyRefs: z.array(z.object({ key: z.string(), version: z.number().int().min(0), hash: z.string().optional() })).optional(),
  // [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: đơn giao trả trước — người nhận, SĐT, địa chỉ, ghi chú, phí ship, hãng (đóng góp)
  /** Thông tin giao (đơn giao, trả trước đủ tiền). Phí ship > 0 → đơn có dòng dịch vụ phí ship (mã ở BH17) đúng bằng phí. */
  delivery: deliveryDraftSchema.optional(),
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: đơn máy bán ra từ đơn online chờ — nhận đơn thì đóng đơn chờ cùng giao dịch (đóng góp)
  /** Id đơn online chờ (màn Đơn online → Ra đơn). Đơn chờ phải còn chờ, đúng cửa hàng; ghi đơn xong đơn chờ thành "đã ra đơn". */
  onlineOrderId: z.string().trim().min(1).max(64).optional(),
  // [2026-12-11 03:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: thông tin hoá đơn NHÁP thu ngân ghi khi công tắc hoá đơn chờ phát hành bật — không kiểm bắt buộc, kế toán chốt ở BH27 (đóng góp)
  einvoiceDraft: z.object({
    name: z.string().trim().max(255).optional(), companyName: z.string().trim().max(300).optional(), taxCode: z.string().trim().max(20).optional(),
    address: z.string().trim().max(500).optional(), email: z.string().trim().max(255).optional(), phone: z.string().trim().max(20).optional(),
  }).optional(),
  // [2026-12-11 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: tiền ship khách trả cùng đơn (công tắc BH17) — tiền giữ hộ, không vào tổng đơn / hoá đơn (đóng góp)
  /** Tiền ship thu hộ (khách trả ship). Shop trả ship thì không gửi. Phần thu của đơn cộng cả khoản này; không ghi nợ / QR / voucher. */
  shipCollect: z.object({ amount: vnd.min(1, 'Tiền ship phải lớn hơn 0') }).optional(),
  // [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085 K7: quà chương trình cho và số thực tặng (thu ngân hạ quà) — chỉ để BH18 thẻ Kiểm soát
  // báo tặng thiếu; không đổi tiền, không đổi khuyến mại, không kiểm với dòng quà (đóng góp)
  /** Quà theo chương trình máy bán tính (`entitled`) và số thực tặng (`given`, hạ về 0 vẫn gửi) — mỗi chương trình × mã quà một dòng. */
  giftEntitlements: z.array(z.object({
    policyKey: z.string().trim().min(1).max(64), sku: z.string().trim().min(1).max(64), entitled: z.number().min(0), given: z.number().min(0),
    // [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C6: lý do hạ quà dưới mức chương trình (given < entitled) — bắt ở đơn có mạng (đóng góp)
    reason: z.string().trim().max(200, 'Lý do tối đa 200 ký tự').optional(),
  })).max(200).optional(),
}).passthrough();

export type OrderDraft = z.infer<typeof orderDraftSchema>;
export type OrderLineDraft = z.infer<typeof orderLineDraftSchema>;
export type ManualDiscount = z.infer<typeof manualDiscountSchema>;
export type PaymentDraft = z.infer<typeof paymentDraftSchema>;
