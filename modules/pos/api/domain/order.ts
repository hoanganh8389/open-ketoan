/**
 * Nghiệp vụ thuần của đơn bán tại quầy (kế hoạch module POS đợt W1, phiếu NT-BH-004): tính tiền dòng, tách thuế, kiểm thanh toán, dựng bản
 * chụp đơn trả cho máy và chứng từ `sale` (bizcity_ledger_intake@1) nộp qua ctx.port(LEDGER).submit. Không I/O: action đọc danh mục
 * rồi truyền vào đây, test thuần chạy được không cần CSDL.
 *
 * Tiền tính như máy bán và POS đang chạy (tgs_pos_react packages/pos-core: cart.ts lineNetExact / lineNet, tax.ts lineAmounts):
 *   thành tiền = làm tròn(giá gồm thuế × SL − giảm tay), giảm % không làm tròn tiền giảm;
 *   chưa thuế  = làm tròn(thành tiền CHƯA làm tròn ÷ (1 + thuế suất));   thuế = thành tiền − chưa thuế.
 */
import { allocate, roundMoney } from '@bizcity/module-sdk';
import type { ManualDiscount, OrderDraft, OrderLineDraft } from './schema.js';
import { customerInvoiceInfoOf } from './schema.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS (chiết khấu) / hãng (dòng thanh toán) trên đơn (đóng góp)
import { planDiscounts, planPayments, type QuotedVoucher, type VoucherUse } from './voucher.js';
import { splitLineByLots } from './lot-split.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: quà tay (giftKey `tay:`) không cần căn cứ chương trình; lý do lên ghi chú dòng chứng từ (đóng góp)
import { isManualGift, lineNote } from './manual-promo.js';

/**
 * Mặt hàng đọc từ bizcity_read.products. `variant` (ô Biến thể) chỉ dùng cho giá 0đ của hàng Nội bộ; `sendTax` (ô Gửi lên thuế)
 * là căn cứ DUY NHẤT để tách khỏi thuế. Không đọc chữ cuối mã (mã hàng chỉ còn là số; tgs_shop_management
 * docs/ma-hang-so-va-bien-the.md).
 */
export type CatalogItem = {
  sku: string;
  name: string;
  unit: string;
  taxCode: string | null;
  taxRate: number | null;
  itemId: string | null;
  variant: string;
  sendTax: boolean;
  /* [2026-12-14 11:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: mặt hàng Không khai thuế → dòng bán đi bill Z (không lên hoá đơn điện tử / tờ khai), vẫn doanh thu, giá vốn, tồn (đóng góp) */
  /** Ô Khai thuế (bizcity_read.products.declare_tax, 0246). false = dòng bán không lên hoá đơn (bill Z). Thiếu = khai thuế. */
  declareTax?: boolean;
};
/** Dòng của mặt hàng có lên hoá đơn thuế không: gửi lên thuế (không phải mã Z / Nội bộ) VÀ khai thuế. Quà 0đ / không cần giá vẫn xét `sendTax`. */
export const lenHoaDon = (item: { sendTax: boolean; declareTax?: boolean }) => item.sendTax && item.declareTax !== false;
export type PaymentMethodRow = { code: string; name: string };
export type PaymentKind = 'cash' | 'qr' | 'transfer' | 'card' | 'voucher' | 'credit' | 'offset';
export type BranchRow = { code: string; name: string; taxCode: string; address: string };

/** Lỗi nghiệp vụ: action đổi thành Errors.validation / Errors.conflict; `reason` = mã của hợp đồng POS (D-MP-11). */
export type OrderProblem = { kind: 'validation' | 'conflict'; reason: string; message: string; details?: unknown };

// ── Tiền ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type LineMoney = { gross: number; net: number; tax: number; discountGross: number; discountNet: number };

/** Tiền của một dòng theo giá gồm thuế. `taxRate` %, 0 = KCT / 0%. `promo`: tiền giảm theo chương trình (gồm thuế, NT-BH-003). */
export function lineMoney(unitPrice: number, qty: number, taxRate: number, manual?: ManualDiscount, promo = 0): LineMoney {
  const base = unitPrice * qty;
  const disc = (!manual ? 0 : manual.kind === 'amount' ? manual.value : (base * manual.value) / 100) + Math.max(0, promo);
  const exact = base - Math.min(Math.max(disc, 0), base);
  const gross = roundMoney(exact);
  const net = roundMoney(exact / (1 + taxRate / 100));
  const netBeforeDiscount = roundMoney(base / (1 + taxRate / 100));
  return { gross, net, tax: gross - net, discountGross: roundMoney(base) - gross, discountNet: Math.max(0, netBeforeDiscount - net) };
}

// ── Mã phiếu, hình thức thanh toán ───────────────────────────────────────────────────────────────────────────────────

const CODE_PREFIX = { sale: 'HD', return: 'TH' } as const;

/** Kỳ số phiếu của ngày bán: '2026-11-09' → '2611'. */
export function codePeriod(businessDate: string): string {
  return businessDate.slice(2, 4) + businessDate.slice(5, 7);
}

/** Mã phiếu 12 ký tự: HD + yyMM + 6 số (hợp đồng Order.code maxLength 12). */
export function formatCode(kind: 'sale' | 'return', period: string, no: number): string {
  if (!Number.isInteger(no) || no < 1 || no > 999_999) throw new RangeError(`Số phiếu ngoài khoảng: ${no}`);
  return `${CODE_PREFIX[kind]}${period}${String(no).padStart(6, '0')}`;
}

/** Mã phiếu máy gửi có đúng khuôn của chi nhánh × tháng này không; trả số thứ tự hoặc null. */
export function parseCode(kind: 'sale' | 'return', period: string, code: string): number | null {
  const m = new RegExp(`^${CODE_PREFIX[kind]}${period}(\\d{6})$`).exec(code);
  return m ? Number(m[1]) : null;
}

/** Loại hình thức theo mã danh mục kế toán (D-MP-4). Mã lạ coi như chuyển khoản. */
const KIND_BY_CODE: Record<string, PaymentKind> = {
  TM: 'cash', CK: 'transfer', QR: 'qr', POS: 'card', VOUCHER: 'voucher', CONGNO: 'credit', DOI_TRU: 'offset',
};
export function paymentKind(code: string): PaymentKind {
  return KIND_BY_CODE[code.toUpperCase()] ?? 'transfer';
}

/** Phần đối trừ của đổi hàng: mã danh mục loại offset (DOI_TRU) hoặc mã máy bán `doi_tru`. Không phải tiền thật. */
export const isOffsetMethod = (code: string) => paymentKind(code) === 'offset' || code.toLowerCase() === 'doi_tru';

/** SĐT chuẩn hoá: chỉ chữ số, +84 / 84 đầu → 0. */
export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.startsWith('84') && d.length === 11 ? `0${d.slice(2)}` : d;
}

// ── Tính đơn ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type PricedLine = {
  draft: OrderLineDraft;
  item: CatalogItem & { taxCode: string; taxRate: number };
  unitRatio: number;
  money: LineMoney;
  /** Tiền giảm của voucher đổi điểm (NT-BH-020 bước 2) + voucher TGS (NT-BH-026) chia vào dòng (gồm thuế). */
  voucherDiscount?: number;
  /** Phần CHƯA THUẾ của voucher đổi điểm trên dòng (NT-BH-060) — phiếu kế toán phân loại lại sang chiết khấu thương mại. */
  pointVoucherNet?: number;
};

/** Dòng bill Z (NT-BH-019): mã không gửi thuế, 0đ. Trên chứng từ bán là dòng quà; máy bán in sang bill Z theo sendTax. */
export const isBillZLine = (l: PricedLine) => (!l.item.sendTax || Boolean(l.draft.zBill)) && l.money.gross === 0;
/** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — dòng đi bill Z: mã không gửi thuế 0đ (cũ) hoặc dòng quà gắn cờ zBill (tặng quà Z / chương trình tách bill Z) (đóng góp) */
export const laDongZ = (l: PricedLine) => isBillZLine(l);
// [2026-12-16 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-127: dòng lên hoá đơn thuế = mặt hàng lên hoá đơn (sendTax + Khai thuế) VÀ dòng không gắn bill Z
//   VÀ dòng không bỏ tích Xuất VAT theo chương trình (máy chủ gắn) — một chỗ cho bản chụp đơn, sổ kho, dòng đơn (đóng góp)
export const dongLenHoaDon = (l: { item: { sendTax: boolean; declareTax?: boolean }; draft: { zBill?: boolean | undefined; xuatVat?: false | undefined } }) =>
  lenHoaDon(l.item) && !l.draft.zBill && l.draft.xuatVat !== false;

export type OrderCustomer = { code: string; name: string; phone: string } | null;

export type ComputedOrder = {
  lines: PricedLine[];
  subtotal: number;
  taxTotal: number;
  total: number;
  /** Phần thu ghi sổ (mã hình thức kế toán + số tiền). Tiền thối không ghi. */
  payments: { methodCode: string; amount: number }[];
  /** Đổi hàng (W2): tiền hàng trả đối trừ vào đơn này — không phải tiền thu (offsets của chứng từ sale). */
  offsets: { docKey: string; amount: number }[];
  /** Phần trả bằng QR chuyển khoản (NT-BH-009): > 0 thì đơn chờ trả tiền tới khi tiền về / thu ngân xác nhận. */
  qrAmount: number;
  // [2026-11-28 03:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-057: phần QR KHÔNG nằm trong `payments` (chưa nhận tiền) — công nợ 131 của phiếu bán còn mở; khi tiền về /
  // thu ngân xác nhận, module gửi phiếu thu tiền khách (customer_payment) theo từng phần dưới đây (đóng góp)
  /** Các phần QR chờ tiền (mã hình thức kế toán + số tiền) — ghi phiếu thu lúc xác nhận. */
  qrParts: { methodCode: string; amount: number }[];
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: phần khách nợ lại (công nợ 131 của phiếu bán còn mở, thu sau ở quầy / kế toán) (đóng góp)
  debt: number;
  // [2026-12-11 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: tiền ship thu hộ tách khỏi phần thu của phiếu bán — module nộp phiếu thu riêng lý do POS-SHIP-THU-HO (đóng góp)
  /** Phần thu là tiền ship thu hộ (mã hình thức + số tiền) — KHÔNG nằm trong `payments` của phiếu bán. Rỗng khi đơn không có ship. */
  shipPayments: { methodCode: string; amount: number }[];
  // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: phần tiền ship khách nợ (nằm trong `debt`) — chỉ khi công tắc Bán ghi nợ bật; phiếu -SHK vẫn ghi đủ tiền ship (đóng góp)
  /** Phần tiền ship chưa thu (nằm trong `debt`): ship − phần ship đã thu ngay. 0 khi không có ship / thu đủ. */
  shipDebt: number;
  change: number;
  customer: OrderCustomer;
  /** Voucher TGS / hãng đã trừ (NT-BH-026): số tiền thực trừ từng mã (≤ mệnh giá, phần dư mất). */
  voucherUses: VoucherUse[];
};

export type ComputeInput = {
  draft: OrderDraft;
  catalog: ReadonlyMap<string, CatalogItem>;
  paymentMethods: readonly PaymentMethodRow[];
  /** Khách theo mã (partnerId) tra ở danh mục; không có → null. */
  partner?: { code: string; name: string; phone: string } | null;
  /** Đơn mới của lần đổi hàng (NT-BH-005): phần `doi_tru` phải đúng bằng tiền hàng trả, đơn mới không rẻ hơn hàng trả. */
  exchange?: { credit: number; returnDocKey: string };
  /**
   * Đổi điểm / voucher (NT-BH-020 bước 2) — module loyalty đã báo giá (loyalty.redeem.quote). `gifts`: quà đổi điểm theo mã phần
   * thưởng (dòng quà giftKey `lp:<mã>` phải khớp mã hàng, số lượng). `voucher`: tiền giảm cả đơn, chia vào dòng theo thành tiền.
   * `lenient`: lần tính trước khi hỏi loyalty (chưa có báo giá) — nhận dòng quà `lp:`, chưa giảm voucher.
   */
  loyalty?: { gifts?: ReadonlyMap<string, { sku: string; quantity: number }>; voucher?: { code: string; amount: number }; lenient?: boolean; skipLines?: ReadonlySet<string> }; // [2026-11-30 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: skipLines = dòng phí ship đơn giao, không nhận tiền giảm voucher đổi điểm (đóng góp)
  /** Voucher TGS / hãng module voucher đã kiểm (voucher.order.quote) — NT-BH-026. Chưa áp ở lần tính thử (`loyalty.lenient`). */
  vouchers?: readonly QuotedVoucher[];
  // [2026-12-01 12:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: đơn mất mạng gửi bù — không chặn vì thiếu căn cứ khuyến mại / tổng lệch; order-service ghi lý do chờ duyệt (đóng góp)
  /** Đơn bán lúc mất mạng gửi bù (NT-BH-077): bỏ chặn POS_GIFT_WITHOUT_POLICY và tổng lệch (POS_PRICE_CHANGED) — người gọi ghi lý do chờ duyệt, ghi sổ theo tiền đã thu. */
  offline?: boolean;
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: công tắc "Bán ghi nợ tại máy bán" (BH17) — tắt thì đơn có `payment.debt` > 0 bị từ chối (đóng góp)
  allowDebt?: boolean;
  /** NT-BH-111: công tắc "Tiền ship thu hộ" (BH17) — tắt thì đơn có `shipCollect` bị từ chối. */
  allowShipCollect?: boolean;
  /** TACHZ: chế độ bill Z (BH17) — 'any' cho dòng Z thu tiền (không lên hoá đơn); mặc định chỉ quà 0đ. */
  billZMode?: 'gift_only' | 'any';
};

/** Mã phần thưởng của dòng quà đổi điểm (giftKey `lp:<mã>`), không phải thì null. */
export const loyaltyGiftIndex = (l: { isGift?: boolean; giftKey?: string }) => (l.isGift && l.giftKey?.startsWith('lp:') ? l.giftKey.slice(3) : null);

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

const fail = (kind: OrderProblem['kind'], reason: string, message: string, details?: unknown): { problem: OrderProblem } => ({ problem: { kind, reason, message, details } });

/** Mã voucher khách nhập (promotionSelections kind coupon), viết hoa, bỏ trùng. */
export function couponCodes(draft: Pick<OrderDraft, 'promotionSelections'>): string[] {
  const out = draft.promotionSelections
    .map((x) => (x && typeof x === 'object' && (x as { kind?: unknown }).kind === 'coupon' ? String((x as { code?: unknown }).code ?? '').trim().toUpperCase() : ''))
    .filter(Boolean);
  return [...new Set(out)];
}

/** Những gì W1 chưa nhận (D-MP-7): chặn cả đơn, nói rõ, không ghi sai một phần. */
export function unsupported(draft: OrderDraft): OrderProblem | null {
  const no = (what: string, details?: unknown): OrderProblem => ({ kind: 'validation', reason: 'POS_NOT_SUPPORTED_YET', message: `Máy chủ POS chưa nhận ${what} ở đợt này — dùng đường bán cũ cho đơn này`, details });
  // Khuyến mại theo luật riêng của máy (chọn quà / mã giảm giá kiểu plugin website) chưa nhận; khuyến mại do Core tính đi theo
  // dòng (policyRef + promoDiscount / dòng quà) — NT-BH-003.
  // NT-BH-020 bước 2: mã giảm giá chỉ nhận voucher đổi điểm (module loyalty kiểm), một mã mỗi đơn; đổi điểm nhận khi có khách.
  const other = draft.promotionSelections.filter((x) => !(x && typeof x === 'object' && (x as { kind?: unknown }).kind === 'coupon'));
  if (other.length) return no('đơn có khuyến mại kiểu plugin website', { field: 'promotionSelections' });
  if (couponCodes(draft).length > 1) return { kind: 'validation', reason: 'POS_NOT_SUPPORTED_YET', message: 'Mỗi đơn dùng một voucher', details: { field: 'promotionSelections' } };
  if (draft.payment.mode === 'credit') return no('bán ghi nợ', { field: 'payment.mode' });
  return null;
}

/** Khách (D-MP-7): lẻ / theo mã / theo SĐT + tên (tự thêm vào danh mục khi nộp chứng từ). */
function resolveCustomer(input: ComputeInput): { customer: OrderCustomer } | { problem: OrderProblem } {
  const c = input.draft.customer;
  if ('partnerId' in c) {
    if (!input.partner) return fail('validation', 'POS_UNKNOWN_CUSTOMER', `Không có khách ${c.partnerId}`, { partnerId: c.partnerId });
    return { customer: input.partner };
  }
  if ('phone' in c) {
    const phone = normalizePhone(c.phone);
    if (!/^0\d{9}$/.test(phone)) return fail('validation', 'POS_BAD_PHONE', 'SĐT khách phải có 10 số, bắt đầu bằng 0', { field: 'customer.phone' });
    if (!c.name.trim()) return fail('validation', 'POS_MISSING_NAME', 'Thiếu tên khách', { field: 'customer.name' });
    return { customer: { code: phone, name: c.name.trim(), phone } };
  }
  return { customer: null };
}

export function computeOrder(input: ComputeInput): ComputedOrder | { problem: OrderProblem } {
  const { draft, catalog, paymentMethods } = input;
  const notYet = unsupported(draft);
  if (notYet) return { problem: notYet };

  // [2026-11-12 10:35 PM Võ Hoàng] POS-KM — NT-BH-003 (đóng góp): quà 0đ / tiền giảm theo chương trình phải có căn cứ — chương trình nêu ở dòng và ở policyRefs (kèm băm).
  const refs = new Map((draft.policyRefs ?? []).filter((r) => r.hash).map((r) => [r.key, r]));
  // Quà đổi điểm (giftKey lp:…, NT-BH-020) có căn cứ là phần thưởng module loyalty báo giá — kiểm riêng ở dưới, không cần chương trình Core.
  // NT-BH-087: quà tay (giftKey tay:…) căn cứ là danh sách nhân viên + lý do — order-service kiểm, không cần chương trình Core.
  const noPolicy = draft.lines.filter((l) => !loyaltyGiftIndex(l) && !isManualGift(l) && (l.isGift || (l.promoDiscount ?? 0) > 0) && (!l.policyRef || !refs.has(l.policyRef.key) || refs.get(l.policyRef.key)!.version !== l.policyRef.version));
  if (noPolicy.length && !input.offline) {
    return fail('validation', 'POS_GIFT_WITHOUT_POLICY', `Dòng quà / giảm theo chương trình thiếu căn cứ (chương trình + bản ở dòng và ở policyRefs kèm băm): ${noPolicy.map((l) => l.sku).join(', ')}`, noPolicy.map((l) => ({ lineId: l.lineId, sku: l.sku })));
  }

  const lines: PricedLine[] = [];
  const missing: string[] = [];
  const untaxed: string[] = [];
  for (const l of draft.lines) {
    const item = catalog.get(l.sku);
    if (!item) { missing.push(l.sku); continue; }
    if (item.taxCode === null || item.taxRate === null) { untaxed.push(l.sku); continue; }
    // Hàng Nội bộ luôn bán 0đ (như POS đang chạy): máy gửi giá khác 0 là giỏ cũ / sai giá.
    if (item.variant === 'internal' && l.clientUnitPrice !== 0) {
      return fail('conflict', 'POS_PRICE_CHANGED', `Mã ${l.sku} là hàng Nội bộ, bán 0đ — tải lại giỏ`, [{ sku: l.sku, price: 0 }]);
    }
    if (l.manualDiscount?.kind === 'amount' && l.manualDiscount.value > l.clientUnitPrice * l.unitQty) {
      return fail('validation', 'POS_DISCOUNT_TOO_LARGE', `Dòng ${l.sku}: tiền giảm lớn hơn thành tiền`, { lineId: l.lineId });
    }
    if ((l.promoDiscount ?? 0) > l.clientUnitPrice * l.unitQty) {
      return fail('validation', 'POS_DISCOUNT_TOO_LARGE', `Dòng ${l.sku}: tiền giảm theo chương trình lớn hơn thành tiền`, { lineId: l.lineId });
    }
    // Dòng quà: 0đ (giá máy gửi chỉ để hiện "trị giá"), không giảm.
    const money = l.isGift ? lineMoney(0, l.unitQty, item.taxRate) : lineMoney(l.clientUnitPrice, l.unitQty, item.taxRate, l.manualDiscount, l.promoDiscount ?? 0);
    lines.push({ draft: l, item: { ...item, taxCode: item.taxCode, taxRate: item.taxRate }, unitRatio: l.unitRatio ?? 1, money });
  }
  if (missing.length) return fail('validation', 'POS_UNKNOWN_SKU', `Không có mã hàng trong danh mục kế toán: ${missing.join(', ')}`, missing.map((sku) => ({ sku })));
  if (untaxed.length) return fail('validation', 'POS_TAX_NOT_DECLARED', `Mã hàng chưa khai mã thuế đầu ra: ${untaxed.join(', ')}`, untaxed.map((sku) => ({ sku })));

  // [2026-11-15 07:40 PM Võ Hoàng] POS-LOYALTY — NT-BH-020 bước 2: quà đổi điểm khớp báo giá; voucher chia vào dòng (đóng góp)
  const loy = input.loyalty;
  if (!loy?.lenient) {
    const gifts = loy?.gifts ?? new Map<string, { sku: string; quantity: number }>();
    const wrong = lines.filter((l) => {
      const idx = loyaltyGiftIndex(l.draft);
      if (!idx) return false;
      const r = gifts.get(idx);
      // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: so số lượng theo r4 (0,3 × 1000 không lệch dấu phẩy động) (đóng góp)
      return !r || r.sku !== l.item.sku || r4(r.quantity) !== r4(l.draft.unitQty * l.unitRatio);
    });
    const missing = [...gifts.entries()].filter(([idx]) => !lines.some((l) => loyaltyGiftIndex(l.draft) === idx));
    if (wrong.length || missing.length) {
      return fail('validation', 'POS_GIFT_WITHOUT_POLICY', `Quà đổi điểm không khớp phần thưởng đã chọn (mã hàng / số lượng): ${[...wrong.map((l) => l.item.sku), ...missing.map(([i]) => i)].join(', ')}`,
        { field: 'lines', items: [...wrong.map((l) => ({ lineId: l.draft.lineId, sku: l.item.sku })), ...missing.map(([index]) => ({ index }))] });
    }
    const v = loy?.voucher;
    if (v && v.amount > 0) {
      const paid = lines.filter((l) => !l.draft.isGift && l.money.gross > 0 && !loy?.skipLines?.has(l.draft.lineId)); // NT-BH-073: không chia vào dòng phí ship
      const room = paid.reduce((t, l) => t + l.money.gross, 0);
      if (!paid.length || v.amount > room) {
        return fail('validation', 'POS_DISCOUNT_TOO_LARGE', `Voucher ${v.code} giảm ${v.amount} lớn hơn tiền hàng còn lại (${room})`, { field: 'promotionSelections' });
      }
      // Chia tiền giảm theo thành tiền dòng (sau các giảm khác), tổng đúng bằng tiền voucher (allocate — chia không lệch đồng).
      const shares = allocate(v.amount, paid.map((l) => l.money.gross));
      paid.forEach((l, i) => {
        const before = l.money.net;
        l.voucherDiscount = shares[i]!;
        l.money = lineMoney(l.draft.clientUnitPrice, l.draft.unitQty, l.item.taxRate, l.draft.manualDiscount, (l.draft.promoDiscount ?? 0) + shares[i]!);
        // [2026-11-28 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-060: phần chưa thuế voucher đổi điểm giảm trên dòng (đóng góp)
        l.pointVoucherNet = Math.max(0, before - l.money.net);
      });
    }
  }

  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS = chiết khấu chia vào dòng sau khuyến mại / voucher đổi điểm (đóng góp)
  const vouchers = input.loyalty?.lenient ? [] : input.vouchers ?? [];
  const asLines = () => lines.map((l) => ({ sku: l.item.sku, gross: l.money.gross, paid: !l.draft.isGift && l.money.gross > 0 }));
  let voucherUses: VoucherUse[] = [];
  if (vouchers.length) {
    const d = planDiscounts(asLines(), vouchers);
    if ('problem' in d) return fail('validation', 'VOUCHER_NO_ROOM', d.problem.message, { field: 'vouchers', code: d.problem.code });
    lines.forEach((l, i) => {
      const s = d.shares[i] ?? 0;
      if (s <= 0) return;
      l.voucherDiscount = (l.voucherDiscount ?? 0) + s;
      l.money = lineMoney(l.draft.clientUnitPrice, l.draft.unitQty, l.item.taxRate, l.draft.manualDiscount, (l.draft.promoDiscount ?? 0) + l.voucherDiscount);
    });
    voucherUses = d.uses;
  }

  // [2026-11-15 10:55 AM Võ Hoàng] POS-BILLZ — NT-BH-019 bước 1 (đóng góp): nhận bill Z thay vì chặn.
  // Bill Z (D-MP-12): dòng 0đ của mã không gửi thuế — POS đang chạy in thành phiếu riêng (xuất tặng, không lên hoá đơn). Ở đây
  // đơn vẫn là một chứng từ bán: dòng đó là dòng quà 0đ (isBillZ → isGift trên chứng từ, không doanh thu, không thuế; giá vốn
  // tháng ghi theo luật hàng khuyến mãi), đơn trả máy mang sendTax = false → máy bán tách bill Z khi in, hoá đơn điện tử bỏ dòng.
  // Không nộp phiếu điều chỉnh giảm kho riêng: loại stock_adjustment ghi đối ứng "hàng thiếu chờ xử lý" (NT-BH-019 Q2).
  // Dòng không gửi thuế mà THU TIỀN: nhận như dòng bán (phiếu thu khớp phiếu bán), sendTax = false, không lên hoá đơn.

  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — luật bill Z (docs/nghiep-vu/54): bill Z chỉ có QUÀ 0đ (tặng quà Z / chương trình tách bill Z);
  //   bill Z luôn đi kèm bill chính có hàng mua (cùng mã + "Z", cùng thời điểm, cùng khách). Đơn mất mạng gửi bù vẫn nhận (đã bán) (đóng góp)
  for (const l of lines) {
    if (!l.draft.zBill || input.billZMode === 'any') continue;
    const laQua = Boolean(l.draft.isGift || l.draft.policyRef?.line === 'gift' || l.draft.giftKey);
    if (!input.offline && (!laQua || l.money.gross !== 0)) return fail('validation', 'POS_BILLZ_ONLY_GIFT', `Bill Z chỉ được tặng quà 0đ — dòng ${l.item.sku} ${laQua ? 'còn thu tiền' : 'không phải quà'}`, { lineId: l.draft.lineId });
  }
  if (!input.offline && lines.some((l) => laDongZ(l)) && !lines.some((l) => !laDongZ(l) && l.money.net > 0)) {
    return fail('validation', 'POS_BILLZ_NEED_MAIN', 'Tặng quà Z phải đi kèm hàng mua ở bill chính — thêm hàng khách mua trước khi tặng quà Z', {});
  }
  const subtotal = lines.reduce((s, l) => s + l.money.net, 0);
  const taxTotal = lines.reduce((s, l) => s + l.money.tax, 0);
  const total = subtotal + taxTotal;
  // Lần tính thử trước khi hỏi module loyalty (NT-BH-020): chỉ cần dòng, tổng, khách — chưa có voucher nên chưa so tổng / thanh toán.
  if (input.loyalty?.lenient) {
    const who = resolveCustomer(input);
    if ('problem' in who) return who;
    return { lines, subtotal, taxTotal, total, payments: [], offsets: [], change: 0, customer: who.customer, qrAmount: 0, qrParts: [], voucherUses: [], debt: 0, shipPayments: [], shipDebt: 0 };
  }
  if (total !== draft.clientTotal && !input.offline) {
    return fail('conflict', 'POS_PRICE_CHANGED', `Tổng máy tính ${draft.clientTotal} khác tổng máy chủ tính ${total} — tải lại giỏ`, { clientTotal: draft.clientTotal, total });
  }

  // Đổi hàng (G1, họp 04/11): đơn mới phải bằng hoặc cao hơn giá trị hàng trả.
  const ex = input.exchange;
  if (ex && total < ex.credit) {
    return fail('validation', 'POS_EXCHANGE_LOWER', `Đổi hàng phải bằng hoặc cao hơn giá trị hàng trả (${ex.credit}); đơn mới ${total}`, { credit: ex.credit, total });
  }

  // Thanh toán (D-MP-7): tiền mặt, hoặc chia tiền không có QR / ghi nợ; đối trừ chỉ trong đổi hàng.
  const active = new Map(paymentMethods.map((m) => [m.code, m]));
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher hãng = dòng thanh toán theo hình thức kế toán khai; khách trả phần còn lại (đóng góp)
  const pp = planPayments(asLines(), total, vouchers);
  if ('problem' in pp) return fail('validation', 'VOUCHER_NO_ROOM', pp.problem.message, { field: 'vouchers', code: pp.problem.code });
  const badMethod = pp.uses.find((u) => !active.has(u.methodCode!));
  if (badMethod) {
    return fail('validation', 'VOUCHER_PAYMENT_METHOD', `Hình thức thanh toán ${badMethod.methodCode} của voucher hãng ${badMethod.code} không có / ngừng dùng — kế toán khai lại ở đợt phát`,
      { method: badMethod.methodCode, code: badMethod.code });
  }
  voucherUses = [...voucherUses, ...pp.uses];
  const voucherPays = pp.uses.map((u) => ({ methodCode: u.methodCode!, amount: u.amount }));
  // NT-BH-111: tiền ship khách trả cộng vào số phải thu (không vào tổng đơn); không cho trong đổi hàng.
  const ship = draft.shipCollect?.amount ?? 0;
  if (ship > 0 && !input.allowShipCollect) return fail('validation', 'POS_SHIP_COLLECT_OFF', 'Cửa hàng chưa bật tiền ship thu hộ (BH17) — bỏ tiền ship khỏi đơn', { field: 'shipCollect' });
  if (ship > 0 && ex) return fail('validation', 'POS_NOT_SUPPORTED_YET', 'Đổi hàng không thu tiền ship thu hộ', { field: 'shipCollect' });
  const due = total - voucherPays.reduce((t, x) => t + x.amount, 0) + ship;
  let payments: ComputedOrder['payments'];
  let offsetPaid = 0;
  let change = 0;
  let qrAmount = 0;
  let qrParts: ComputedOrder['qrParts'] = [];
  const p = draft.payment;
  const debt = p.mode === 'cash' || p.mode === 'split' ? (p.debt ?? 0) : 0;
  if (debt > due) return fail('validation', 'POS_DEBT_MISMATCH', `Ghi nợ ${debt} lớn hơn số phải trả ${due}`, { due, debt });
  if (p.mode === 'cash') {
    const cash = paymentMethods.find((m) => paymentKind(m.code) === 'cash');
    if (!cash) return fail('validation', 'POS_NO_CASH_METHOD', 'Danh mục hình thức thanh toán chưa có tiền mặt (TM)');
    const pay = due - debt;
    if (p.cashGiven < pay) return fail('validation', 'POS_CASH_INSUFFICIENT', `Khách đưa ${p.cashGiven}, còn thiếu ${pay - p.cashGiven}`, { total, due, cashGiven: p.cashGiven, debt });
    if (debt > 0 && p.cashGiven !== pay) return fail('validation', 'POS_DEBT_MISMATCH', `Ghi nợ thì tiền khách đưa (${p.cashGiven}) + nợ (${debt}) phải bằng số phải trả ${due}`, { due, debt, cashGiven: p.cashGiven });
    payments = [...voucherPays, ...(pay > 0 ? [{ methodCode: cash.code, amount: pay }] : [])];
    change = p.cashGiven - pay;
  } else if (p.mode === 'split') {
    const seen = new Set<string>();
    for (const part of p.parts) {
      if (isOffsetMethod(part.method)) {
        if (!ex) return fail('validation', 'POS_NOT_SUPPORTED_YET', 'Đối trừ chỉ dùng trong đổi hàng', { method: part.method });
        offsetPaid += part.amount;
        continue;
      }
      if (!active.has(part.method)) return fail('validation', 'POS_UNKNOWN_METHOD', `Hình thức thanh toán ${part.method} không có trong danh mục`, { method: part.method });
      if (seen.has(part.method) || voucherPays.some((v) => v.methodCode === part.method)) return fail('validation', 'POS_DUPLICATE_METHOD', `Hình thức ${part.method} lặp lại`, { method: part.method });
      seen.add(part.method);
      const kind = paymentKind(part.method);
      if (kind === 'qr') { qrAmount += part.amount; continue; }
      if (kind === 'credit' || kind === 'offset') {
        return fail('validation', 'POS_NOT_SUPPORTED_YET', `Máy chủ POS chưa nhận phần ${part.method} trong chia tiền ở đợt này`, { method: part.method });
      }
    }
    const paid = p.parts.reduce((s, x) => s + x.amount, 0);
    if (paid + debt !== due) return fail('validation', 'POS_SPLIT_MISMATCH', `Các phần cộng ${paid}${debt ? ` + ghi nợ ${debt}` : ''}, ${due === total ? 'tổng đơn' : 'còn phải trả sau voucher'} ${due} (chênh ${paid + debt - due})`, { total, due, paid, debt });
    if (ex && offsetPaid !== ex.credit) {
      return fail('validation', 'POS_SPLIT_MISMATCH', `Phần đối trừ ${offsetPaid} phải đúng bằng tiền hàng trả ${ex.credit}`, { credit: ex.credit, offset: offsetPaid });
    }
    // NT-BH-057: phần QR chưa nhận tiền — không ghi thu tiền lúc bán (ghi khi xác nhận)
    qrParts = p.parts.filter((x) => !isOffsetMethod(x.method) && paymentKind(x.method) === 'qr' && x.amount > 0).map((x) => ({ methodCode: x.method, amount: x.amount }));
    payments = [...voucherPays, ...p.parts.filter((x) => !isOffsetMethod(x.method) && paymentKind(x.method) !== 'qr').map((x) => ({ methodCode: x.method, amount: x.amount }))];
  } else if (p.mode === 'qr') {
    // Trả hết bằng QR chuyển khoản (NT-BH-009): ghi sổ theo hình thức QR của danh mục; đơn chờ trả tiền.
    const qr = paymentMethods.find((m) => paymentKind(m.code) === 'qr');
    if (!qr) return fail('validation', 'POS_UNKNOWN_METHOD', 'Danh mục hình thức thanh toán chưa có QR chuyển khoản', { method: 'QR' });
    // NT-BH-057: trả hết bằng QR — phiếu bán chỉ ghi doanh thu + công nợ; thu tiền ghi khi tiền về / thu ngân xác nhận
    payments = [...voucherPays];
    qrParts = due > 0 ? [{ methodCode: qr.code, amount: due }] : [];
    qrAmount = due;
  } else {
    return fail('validation', 'POS_NOT_SUPPORTED_YET', 'Hình thức thanh toán chưa nhận ở đợt này');
  }

  // NT-BH-111: cắt phần tiền ship khỏi phần thu của phiếu bán (tiền mặt trước, rồi các hình thức còn lại) — ship phải thu đủ ngay.
  // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137 (chốt 23/12 1a-A, 24/12 2b): công tắc Bán ghi nợ bật → phần thu thật trả ship TRƯỚC, phần ship còn thiếu thành nợ ship
  //   (nằm trong `debt`). Nợ ship không được lớn hơn nợ của đơn — tức ship không trả bằng QR chờ tiền / voucher. Tắt: như cũ (đóng góp)
  let shipPayments: ComputedOrder['shipPayments'] = [];
  let shipDebt = 0;
  if (ship > 0) {
    const realPaid = payments.slice(voucherPays.length).reduce((t, x) => t + x.amount, 0);
    const shipPaid = input.allowDebt ? Math.min(ship, realPaid) : ship;
    shipDebt = ship - shipPaid;
    const cut = shipDebt > debt ? null : splitShip(payments, voucherPays.length, shipPaid);
    if (!cut) {
      const how = input.allowDebt ? 'tiền mặt / chuyển khoản / thẻ hoặc ghi nợ (không QR chờ tiền, không voucher)' : 'tiền mặt / chuyển khoản / thẻ (không ghi nợ, không QR chờ tiền, không voucher)';
      return fail('validation', 'POS_SPLIT_MISMATCH', `Tiền ship ${ship} phải trả bằng ${how}`, { field: 'shipCollect', ship });
    }
    payments = cut.payments;
    shipPayments = cut.ship;
  }
  const who = resolveCustomer(input);
  if ('problem' in who) return who;
  const customer = who.customer;
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: ghi nợ chỉ khi công tắc bật và có khách đủ tên + SĐT (khách lẻ phải nhập tên + SĐT để còn đòi) (đóng góp)
  if (debt > 0) {
    if (!input.allowDebt) return fail('validation', 'POS_DEBT_OFF', 'Cửa hàng chưa bật bán ghi nợ tại máy bán (BH17) — khách phải trả đủ', { debt });
    if (!customer || !customer.name.trim() || !customer.phone) return fail('validation', 'POS_DEBT_NEED_CUSTOMER', 'Ghi nợ phải có khách: nhập tên + SĐT người nợ', { field: 'customer', debt });
    // chốt 10/12: đổi hàng (kể cả kèm giao) được ghi nợ phần chênh còn thiếu — đối trừ + các phần thu + nợ = phải trả.
  }

  if (ex && p.mode !== 'split') return fail('validation', 'POS_SPLIT_MISMATCH', 'Đổi hàng phải có phần đối trừ đúng bằng tiền hàng trả', { credit: ex.credit });
  const offsets = ex && ex.credit > 0 ? [{ docKey: ex.returnDocKey, amount: ex.credit }] : [];
  return { lines, subtotal, taxTotal, total, payments, offsets, change, customer, qrAmount, qrParts, voucherUses, debt, shipPayments, shipDebt };
}

/**
 * NT-BH-111: tách `ship` khỏi các phần thu (bỏ `skip` phần voucher đầu danh sách) — tiền mặt trước, rồi theo thứ tự. Không đủ → null.
 * Phần thu còn 0 thì bỏ khỏi phiếu bán.
 */
export function splitShip(payments: readonly { methodCode: string; amount: number }[], skip: number, ship: number):
  { payments: { methodCode: string; amount: number }[]; ship: { methodCode: string; amount: number }[] } | null {
  const real = payments.slice(skip).map((p, i) => ({ ...p, i }));
  const order = [...real.filter((p) => paymentKind(p.methodCode) === 'cash'), ...real.filter((p) => paymentKind(p.methodCode) !== 'cash')];
  if (order.reduce((t, p) => t + p.amount, 0) < ship) return null;
  let left = ship;
  const take = new Map<number, number>();
  const out: { methodCode: string; amount: number }[] = [];
  for (const p of order) {
    if (left <= 0) break;
    const n = Math.min(p.amount, left);
    take.set(p.i, n);
    out.push({ methodCode: p.methodCode, amount: n });
    left -= n;
  }
  const rest = real.map((p) => ({ methodCode: p.methodCode, amount: p.amount - (take.get(p.i) ?? 0) })).filter((p) => p.amount > 0);
  return { payments: [...payments.slice(0, skip), ...rest], ship: out };
}

// ── Đầu ra ────────────────────────────────────────────────────────────────────────────────────────────────────────────

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: phân kho của dòng — quà (isGift) ở kho quà KKM, hàng bán ở kho bán; không đổi thuế / giá vốn (đóng góp)
/** Kho bán / kho quà của cửa hàng khi đã khai kho quà (NT-BH-028); không khai → không gửi kho ở dòng (như cũ). */
export type LineWarehouses = { sale: string; gift: string };

/**
 * Kho của một dòng: dòng quà (`isGift` máy gửi — quà theo chương trình / đổi điểm) ở kho quà, dòng còn lại ở kho bán. Chỉ là phân kho
 * trừ tồn (R-COMBO: phân kho = warehouses có sẵn); thuế, bill Z, giá vốn không suy từ kho — vẫn theo mã / chính sách.
 */
export function lineWarehouse(l: { isGift?: boolean }, wh: LineWarehouses | undefined): string | undefined {
  if (!wh) return undefined;
  return l.isGift ? wh.gift : wh.sale || undefined;
}

export function saleDocKey(branchCode: string, orderId: string): string {
  return `pos:${branchCode}:sale:${orderId}`;
}

/** Chứng từ sale (bizcity_ledger_intake@1). Không số tài khoản, không reasonCode (mặc định của loại). */
// [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064 (C2): dòng giảm theo lô → mỗi lô một dòng phiếu (lotNo / expDate), tiền giảm theo chương trình
// chỉ ở phần lô được giảm; phần thiếu tồn lô không ghi lô. Không có kế hoạch lô → dòng như cũ (Kernel tự phân lô hạn gần trước) (đóng góp)
type SaleDocLine = Record<string, unknown> & { lineKey: string; qty: number; unitQty: number; unitRatio: number; unitPrice: number; amountBeforeTax: number; discount: number; taxAmount: number };
function lotLines(l: PricedLine, line: SaleDocLine): SaleDocLine[] {
  if (l.draft.isGift || !l.draft.lotPlan?.length || !l.draft.promoLots?.length) return [line];
  const parts = splitLineByLots({
    qty: line.qty, base: roundMoney(l.draft.clientUnitPrice * l.draft.unitQty), promo: l.draft.promoDiscount ?? 0,
    money: { gross: l.money.gross, net: l.money.net, tax: l.money.tax, discountNet: l.money.discountNet },
    lotPlan: l.draft.lotPlan, promoLots: l.draft.promoLots,
  });
  if (!parts || parts.length < 1) return [line];
  return parts.map((p, i) => {
    const unitQty = p.qty / l.unitRatio;
    const { policyRef, ...rest } = line as SaleDocLine & { policyRef?: unknown };
    return {
      ...rest,
      lineKey: i === 0 ? line.lineKey : `${line.lineKey}~${i + 1}`,
      qty: p.qty, unitQty,
      unitPrice: roundMoney((p.money.net + p.money.discountNet) / unitQty),
      amountBeforeTax: p.money.net, discount: p.money.discountNet, taxAmount: p.money.tax,
      ...(p.lotNo || p.expDate ? { lotNo: p.lotNo, ...(p.expDate ? { expDate: p.expDate } : {}) } : {}),
      ...(p.promoted && policyRef ? { policyRef } : {}),
    };
  });
}

// [2026-12-08 08:28 PM Võ Hoàng] NGHIEM-THU — NT-BH-105: nhân viên lập phiếu đi cùng chứng từ (khối Nhân viên ở hoá đơn bán lẻ; sổ tự thêm vào DM04). Mã NV = định danh tài
// khoản (user:…), tên = tên hiển thị (Hoàng chốt 08/12); khoá API / AI không phải nhân viên → không gửi (đóng góp)
export type NhanVienLap = { code: string; name: string };
export function nhanVienLap(actor: { id: string; name?: string | null; kind?: string }): NhanVienLap | undefined {
  if (!actor.id || (actor.kind && actor.kind !== 'user')) return undefined;
  return { code: actor.id.slice(0, 64), name: (actor.name ?? '').trim().slice(0, 255) };
}

// [2026-12-16 02:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-128 (chốt 16/12 "như BH10"): dòng CÓ THU TIỀN mà không lên hoá đơn (Không khai thuế DM10 / bỏ tích
//   Xuất VAT BH18) không kê khai thuế — cả tiền gồm thuế vào doanh thu, không 33311 (cùng cách phiếu số đuôi Z của BH10, NT-BH-125). Chỉ đổi chứng từ gửi
//   sổ; tiền khách trả, bill, tổng đơn giữ nguyên. Dòng quà 0đ không đổi (thuế 0) (đóng góp)
/** Dòng chứng từ bán: thuế gộp vào tiền chưa thuế (chiết khấu, đơn giá quy theo cùng tỉ lệ để đơn giá × SL − chiết khấu = tiền). */
export function gopThueVaoDoanhThu<L extends SaleDocLine>(line: L): L {
  if (!line.taxAmount) return line;
  const gom = roundMoney(line.amountBeforeTax + line.taxAmount);
  const k = line.amountBeforeTax ? gom / line.amountBeforeTax : 1;
  const discount = roundMoney(line.discount * k);
  return { ...line, amountBeforeTax: gom, discount, taxAmount: 0, unitPrice: roundMoney((gom + discount) / (line.unitQty || 1)) };
}

// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: TK hạch toán thủ công của chương trình (BH18) → extra.lineAccounts của phiếu bán: dòng được giảm mang TK giảm giá + phần giảm
//   của chương trình (chưa thuế, theo tỉ lệ khuyến mại / tổng giảm của dòng); dòng quà mang TK giá vốn quà (đóng góp)
/** TK hạch toán thủ công theo mã chương trình (tham số `accounts`). */
export type PolicyAccounts = ReadonlyMap<string, { discount?: string; giftCogs?: string }>;
export function taiKhoanCuaChinhSach(params: unknown): { discount?: string; giftCogs?: string } | null {
  const a = params && typeof params === 'object' ? (params as { accounts?: unknown }).accounts : undefined;
  if (!a || typeof a !== 'object') return null;
  const s = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : undefined);
  const d = s((a as { discount?: unknown }).discount), g = s((a as { giftCogs?: unknown }).giftCogs);
  return d || g ? { ...(d ? { discount: d } : {}), ...(g ? { giftCogs: g } : {}) } : null;
}
type LineAccount = { discount?: string; discountAmount?: number; cogs?: string };
export function lineAccountOf(l: PricedLine, docDiscount: number, acc: PolicyAccounts | undefined): LineAccount | null {
  const key = l.draft.policyRef?.key;
  const a = key ? acc?.get(key) : undefined;
  if (!a) return null;
  if (l.draft.isGift) return a.giftCogs ? { cogs: a.giftCogs } : null;
  const promo = Math.max(0, l.draft.promoDiscount ?? 0);
  if (!a.discount || promo <= 0 || docDiscount <= 0 || l.money.discountGross <= 0) return null;
  return { discount: a.discount, discountAmount: roundMoney(docDiscount * Math.min(1, promo / l.money.discountGross)) };
}

export function toSaleDocument(o: ComputedOrder, meta: { draft: OrderDraft; branchCode: string; code: string; warehouses?: LineWarehouses; employee?: NhanVienLap; policyAccounts?: PolicyAccounts }) {
  const { draft } = meta;
  const khongHd = new Set(o.lines.filter((l) => !dongLenHoaDon(l)).map((l) => l.draft.lineId));
  const lineAccounts: Record<string, LineAccount> = {};
  const lines = o.lines.flatMap((l) => {
    const ls = lotLines(l, {
      lineKey: l.draft.lineId,
      sku: l.item.sku,
      // Kế toán khớp dòng theo định danh, mã chỉ để đọc. Riêng dòng quà theo chương trình: chỉ gửi mã (NT-BH-003) — khuôn BH12 chỉ biết
      // mã, cửa nạp so quà theo itemId ?? sku (IN-POL-004) nên gửi itemId là lệch giả; cửa nạp tự tra mặt hàng theo mã tại ngày chứng từ.
      // Đề xuất Core: IN-POL-004 quy cả hai phía về itemId trước khi so (ghi ở chữ chốt PHASE-031 · 00 §17).
      ...(l.item.itemId && !(l.draft.isGift && l.draft.policyRef) ? { itemId: l.item.itemId } : {}),
      name: l.item.name,
      unit: l.item.unit,
      qty: l.draft.unitQty * l.unitRatio,
      unitQty: l.draft.unitQty,
      unitRatio: l.unitRatio,
      // Đơn giá chưa thuế TRƯỚC giảm: đơn giá × SL − giảm ≈ thành tiền chưa thuế (LEDGER-INTAKE §3: amountBeforeTax đã trừ
      // chiết khấu, discount tách riêng). Lấy đơn giá sau giảm mà vẫn gửi discount là trừ chiết khấu hai lần.
      unitPrice: roundMoney((l.money.net + l.money.discountNet) / l.draft.unitQty),
      amountBeforeTax: l.money.net,
      discount: l.money.discountNet,
      taxCode: l.item.taxCode,
      taxAmount: l.money.tax,
      ...(l.draft.isGift || isBillZLine(l) ? { isGift: true } : {}),
      ...(lineWarehouse(l.draft, meta.warehouses) ? { warehouseCode: lineWarehouse(l.draft, meta.warehouses) } : {}),
      ...(l.draft.policyRef ? { policyRef: { key: l.draft.policyRef.key, version: l.draft.policyRef.version, line: l.draft.policyRef.line ?? (l.draft.isGift ? 'gift' : 'discount') } } : {}),
      // NT-BH-087 C8: quà tay / giảm tay mang lý do trên ghi chú dòng (Core chưa có lý do xuất theo dòng — giá vốn quà chung một tài khoản).
      ...(lineNote(l.draft) ? { note: lineNote(l.draft) } : {}),
    });
    const out = khongHd.has(l.draft.lineId) ? ls.map(gopThueVaoDoanhThu) : ls;
    const la = lineAccountOf(l, roundMoney(out.reduce((t, x) => t + x.discount, 0)), meta.policyAccounts);
    if (la) lineAccounts[l.draft.lineId] = la;
    return out;
  });
  const zLines = o.lines.filter((l) => laDongZ(l) || !dongLenHoaDon(l)).map((l) => l.draft.lineId);
  const thueGop = roundMoney(o.lines.filter((l) => khongHd.has(l.draft.lineId)).reduce((t, l) => t + l.money.tax, 0));
  return {
    docType: 'sale',
    docKey: saleDocKey(meta.branchCode, draft.id),
    version: 1,
    branchCode: meta.branchCode,
    docNo: meta.code,
    docDate: draft.businessDate,
    description: `Bán lẻ máy POS ${meta.code}`,
    // [2026-12-20 09:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8: đơn mới nộp sổ trước khi lưu; bản 1 ở sổ chứng từ chung là chính nội dung này
    sourceRef: { type: 'pos.order', id: draft.id, label: meta.code, version: 1 },
    ...(meta.employee ? { employee: meta.employee } : {}),
    ...(o.customer ? { partner: { code: o.customer.code, name: o.customer.name, ...(o.customer.phone ? { phone: o.customer.phone } : {}) } } : {}),
    lines,
    // Bản chính sách đã áp (NT-BH-003): đúng mảng Core trả, chỉ các chương trình có dòng trên phiếu — cửa nạp kiểm lại (IN-POL-001..004).
    ...(usedRefs(o, draft).length ? { policyRefs: usedRefs(o, draft) } : {}),
    payments: o.payments,
    ...(o.offsets.length ? { offsets: o.offsets } : {}),
    // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — dòng bill Z: sổ kho ghi cờ không hoá đơn theo từng dòng (0232 đọc extra.zLines) (đóng góp)
    // [2026-12-14 11:25 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: dòng mặt hàng Không khai thuế (có thu tiền) cũng ghi sổ kho cờ không hoá đơn (đóng góp)
    // NT-BH-127: dòng hàng bỏ tích Xuất VAT theo chương trình cũng vậy (dongLenHoaDon)
    // NT-BH-133: TK hạch toán thủ công của chương trình theo dòng (sổ đọc extra.lineAccounts).
    ...(zLines.length || Object.keys(lineAccounts).length ? { extra: { ...(zLines.length ? { zLines } : {}), ...(Object.keys(lineAccounts).length ? { lineAccounts } : {}) } } : {}),
    totals: { beforeTax: roundMoney(o.subtotal + thueGop), tax: roundMoney(o.taxTotal - thueGop), total: o.total }, // NT-BH-128
  };
}

function usedRefs(o: ComputedOrder, draft: OrderDraft) {
  const keys = new Set(o.lines.map((l) => l.draft.policyRef?.key).filter((k): k is string => Boolean(k)));
  return (draft.policyRefs ?? []).filter((r) => keys.has(r.key) && r.hash).map((r) => ({ key: r.key, version: r.version, hash: r.hash! }));
}

/** Hạn giữ mã QR (gia hạn được trong ngày bán — NT-BH-009). */
export const QR_HOLD_MS = 5 * 60_000;

/**
 * Tách bill Z cho đơn trả máy (NT-BH-019; cùng luật máy bán tgs_pos_react core/zBill.ts và POS cũ split_products_by_promo_sku):
 * dòng ứng viên = mã không gửi thuế; chỉ tách khi TẤT CẢ ứng viên cộng lại bằng 0đ (có dòng thu tiền thì không tách gì — phiếu thu
 * đã theo tổng đơn). Mã bill Z = mã đơn + "Z". Chỉ là cách trình bày đơn (in bill, bản sao website zsale / zexport): chứng từ bán
 * vẫn mang đủ dòng, dòng bill Z là dòng quà 0đ.
 */
export function splitBillZ<L extends { sendTax: boolean; amount: number; taxAmount: number }>(lines: readonly L[]): { main: L[]; z: L[] } {
  const z = lines.filter((l) => !l.sendTax);
  if (!z.length || z.reduce((t, l) => t + l.amount + l.taxAmount, 0) !== 0) return { main: [...lines], z: [] };
  return { main: lines.filter((l) => l.sendTax), z };
}

/** Đơn trả cho máy (khuôn Order của hợp đồng /pos/*). */
/**
 * Điểm thành viên của đơn (khuôn OrderLoyalty máy bán in bill) + phần thưởng đã đổi (module loyalty đọc lại khi ghi sổ điểm) —
 * NT-BH-020 bước 2. Có khi module loyalty đã báo giá cho đơn có khách.
 */
export type SnapshotLoyalty = {
  earned: number; redeemed: number; balanceAfter: number; tierKey: string; tierName: string;
  vouchers: { code: string; discountType: string; discountValue: number; maxDiscount: number; minOrderAmount: number; expiresAt: string | null }[];
  rewards: unknown[];
};

export function toOrderSnapshot(o: ComputedOrder, meta: { draft: OrderDraft; code: string; branch: BranchRow; createdAt: string; loyalty?: SnapshotLoyalty; usedVouchers?: string[]; issuedVouchers?: unknown[]; warehouses?: LineWarehouses; saleSource?: { code: string; name: string; offlineRaw?: string } }) {
  const { draft } = meta;
  const all = o.lines.map((l) => ({
      ...l.draft,
      name: l.item.name,
      unitRatio: l.unitRatio,
      unitPrice: l.draft.clientUnitPrice,
      taxRate: l.item.taxRate,
      amount: l.money.net,
      taxAmount: l.money.tax,
      promoDiscount: l.draft.promoDiscount ?? 0,
      promotions: [] as { promotionId: number; amount: number }[],
      ...(l.item.itemId ? { itemId: l.item.itemId } : {}),
      // false = không lên hoá đơn thuế (máy bán và hoá đơn điện tử đọc cờ này).
      sendTax: dongLenHoaDon(l), // NT-BH-127: + dòng bỏ tích Xuất VAT theo chương trình
      ...(l.voucherDiscount ? { voucherDiscount: l.voucherDiscount } : {}),
      ...(l.pointVoucherNet ? { pointVoucherNet: l.pointVoucherNet } : {}),
      // NT-BH-028: kho của dòng — bản sao đơn về website ghi phân kho theo trường này. Trả hàng nguyên vẹn vẫn về kho bán (luật kho: khách trả nhận KHH / KTL, không nhận KKM).
      // Máy có thể gửi warehouseCode ở dòng (đọc từ bootstrap) — máy chủ quyết theo cài đặt; chưa khai kho quà thì bỏ (undefined).
      warehouseCode: lineWarehouse(l.draft, meta.warehouses),
    }));
  const bill = splitBillZ(all);
  const payment = draft.payment.mode === 'cash' ? { ...draft.payment, change: o.change } : draft.payment;
  return {
    id: draft.id,
    code: meta.code,
    // Đơn có phần QR chờ tiền về / thu ngân xác nhận (NT-BH-009); hạn mã 5 phút, gia hạn trong ngày bán.
    status: (o.qrAmount > 0 ? 'awaiting_payment' : 'completed') as 'completed' | 'awaiting_payment',
    // NT-BH-057: `parts` = phần QR chưa ghi thu tiền — có trường này thì lúc xác nhận module gửi phiếu thu (đơn cũ không có: thu tiền đã ghi lúc bán).
    ...(o.qrAmount > 0 ? { qr: { amount: o.qrAmount, status: 'waiting' as const, expiresAt: new Date(Date.parse(meta.createdAt) + QR_HOLD_MS).toISOString(), parts: o.qrParts } } : {}),
    // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: phần khách nợ lại — đơn vẫn hoàn tất (đã giao hàng), công nợ 131 của phiếu bán còn mở (đóng góp)
    // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: `debt.ship` = phần nợ là tiền ship (đã nằm trong amount) — thu nợ đối trừ phần này trước (đóng góp)
    ...(o.debt > 0 ? { debt: { amount: o.debt, ...(o.shipDebt > 0 ? { ship: o.shipDebt } : {}) } } : {}),
    // [2026-12-11 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: tiền ship thu hộ (không vào total) — phiếu thu riêng; trạng thái phiếu order-service ghi thêm (đóng góp)
    // NT-BH-137: amount = toàn bộ tiền ship của đơn (đã thu + nợ); `debt` = phần ship khách nợ.
    ...(o.shipPayments.length || o.shipDebt > 0
      ? { shipCollect: { amount: o.shipPayments.reduce((t, p) => t + p.amount, 0) + o.shipDebt, payments: o.shipPayments, ...(o.shipDebt > 0 ? { debt: o.shipDebt } : {}) } }
      : {}),
    businessDate: draft.businessDate,
    createdAt: meta.createdAt,
    // [2026-12-14 10:20 AM Võ Hoàng] SUA-LOI — ghi chú hoá đơn thu ngân gõ (draft.note) vào bản chụp đơn: màn Đơn hàng, bill, BH13 đọc được (trước chỉ nằm ở draft) (đóng góp)
    ...(draft.note?.trim() ? { note: draft.note.trim() } : {}),
    // NT-BH-034: MST / email / địa chỉ / tên công ty thu ngân sửa tại chỗ — có thì lưu kèm để màn hoá đơn điền sẵn.
    customer: o.customer ? { id: o.customer.code, name: o.customer.name, phone: o.customer.phone, ...customerInvoiceInfoOf(draft.customer) } : { id: '', name: 'Khách lẻ', phone: '' },
    lines: bill.main,
    ...(bill.z.length ? { zBill: { code: `${meta.code}Z`, lines: bill.z } } : {}),
    subtotal: o.subtotal,
    taxTotal: o.taxTotal,
    total: o.total,
    payment,
    flags: { oversold: false, promoMismatch: false },
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: mã + tên kênh theo danh mục (máy cũ gửi tên → lưu mã); bản sao website ghi tên kênh (đóng góp)
    ...(meta.saleSource
      ? { saleSource: meta.saleSource.code, saleSourceName: meta.saleSource.name, ...(meta.saleSource.offlineRaw !== undefined ? { saleSourceOffline: meta.saleSource.offlineRaw } : {}) }
      : draft.saleSource ? { saleSource: draft.saleSource } : {}),
    promotions: [] as unknown[],
    ...(meta.loyalty ? { loyalty: meta.loyalty } : {}),
    ...(meta.usedVouchers?.length ? { usedVouchers: meta.usedVouchers } : {}),
    // NT-BH-026: voucher TGS / hãng đã trừ (module voucher đánh dấu đã dùng khi nhận sự kiện) và voucher lần mua sau tự phát (in trên bill).
    ...(o.voucherUses.length ? { voucherUses: o.voucherUses } : {}),
    ...(meta.issuedVouchers?.length ? { issuedVouchers: meta.issuedVouchers } : {}),
    branch: { code: meta.branch.code, name: meta.branch.name, taxCode: meta.branch.taxCode },
    mirror: { status: 'pending' as const },
  };
}
