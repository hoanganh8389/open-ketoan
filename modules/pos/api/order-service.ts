/**
 * Nhận một đơn bán (dùng chung cho POST /orders và đơn mới của POST /exchanges). Gọi trong handler của action ghi: runtime bọc
 * cả handler trong một giao dịch, nên kiểm + cấp mã + nộp chứng từ sale + lưu đơn cùng thành công hoặc cùng huỷ.
 */
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { computeOrder, couponCodes, dongLenHoaDon, lineWarehouse, nhanVienLap, saleDocKey, toOrderSnapshot, taiKhoanCuaChinhSach, toSaleDocument, type LineWarehouses, type OrderProblem } from './domain/order.js';
import { customerInvoiceInfoOf, type OrderDraft } from './domain/schema.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027: số bill theo dạng của cửa hàng (shop / HD) (đóng góp)
import { issueCodes, wasIssued } from './codes.js';
import { schemeOf } from './domain/codes.js';
import { activePaymentMethods, catalogFor, decimalUnitsOf, partnerByCode, pricesFor, resolveBranch, todayVn } from './read.js';
import { qtyDecimalIssues, qtyDecimalMessage } from './domain/qty-decimals.js'; // NT-DM-033
import { changedMessage, checkPrices, noPriceMessage, type PriceIssue } from './domain/price.js';
import { giftWarehouses, posSettings } from './settings.js';
import { openShiftOf } from './shifts.js';
import { serviceSkus, stockAtWarehouse, stockOf, warehousesFor } from './catalog.js';
import { stockShortMessage, typedShortages, type StockShort } from './domain/stock.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: hạn mức lượt khuyến mại theo cửa hàng (đóng góp)
import { usesOf } from './domain/promo.js';
import { checkCustomerQuota, checkQuota, quotaMessage, recordUses } from './promo.js';
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C3): máy chủ kiểm lại điều kiện kênh của khuyến mại trên đơn (đóng góp)
import { promoChannelIssues } from './promo.js';
import { promoChannelMessage } from './domain/promo.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS / hãng, voucher lần mua sau tự phát (đóng góp)
import type { QuotedVoucher } from './domain/voucher.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh bán của đơn theo danh mục Kênh bán hàng (đóng góp)
import { resolveSaleSource } from './channels.js';
// [2026-11-28 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-060: voucher đổi điểm → phiếu kế toán chiết khấu thương mại (đóng góp)
import { pointVoucherJournal } from './domain/point-voucher.js';
import { submitPointVoucherJournal } from './point-voucher.js';
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: đơn giao trả trước — dòng phí ship theo phí nhập (không theo bảng giá), lưu thông tin giao cùng đơn (đóng góp)
import { deliveryProblem, priceCheckedLines, shipLineIds, vouchersWithoutShip, withoutShip } from './domain/delivery.js';
import { deliverySettings, recordDelivery } from './delivery.js';
// [2026-12-01 12:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: đơn mất mạng gửi bù — không từ chối vì lệch giá / khuyến mại; ghi theo tiền đã thu + chờ duyệt (đóng góp)
import { alignToCollected, flaggedReasons, missingRefs, qtyDecimalOffline, receiptOf, type OfflineReason } from './domain/offline-review.js';
import { offlineCustomer, recheckPromo, recordReview } from './offline-review.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: quà tay / giảm tay theo danh sách nhân viên (BH18 thẻ Kiểm soát), bắt lý do (đóng góp)
import { manualLines, missingReasonMessage, missingReasons, noRightMessage, noRightOffline } from './domain/manual-promo.js';
import { hasManualRight } from './manual-promo.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hạn mức số lượng quà / hàng được giảm — hết thì không nhận (POS_PROMO_QUOTA), mất mạng nhận + đánh dấu (đóng góp)
import { limitMessage, promoQtyIssues, promoQtyOf, qtyUsesOf } from './domain/promo-limits.js';
import { checkLimits } from './promo-limits.js';
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092 (E6): cảnh báo khuyến mại theo đơn sinh lúc máy chủ nhận đơn — cùng hàm hậu kiểm của thẻ Kiểm soát (đóng góp)
import { giftEntitlementsOf, type CtlLine } from './domain/promo-control.js';
import type { AlertCandidate } from './domain/promo-alerts.js';
import { receiveAlerts, recordAlerts } from './promo-alerts.js';
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D1, D3): tặng thừa → đơn có mạng không nhận; đơn mất mạng nhận + cảnh báo; dòng giá 0 không có chương trình → cảnh báo (đóng góp)
import { ganKhongVatHang, giftOverMessage, khongVatCuaChinhSach, retagZ, type ChinhSachKhongVat } from './domain/gift-check.js';
import { checkGifts, type GiftCheck } from './gift-check.js';
import { checkLinesOfDraft, giftCheckAlerts } from './domain/gift-check-pos.js';
import { vnClock } from './domain/offline-review.js';
import { khachBatBuocCua, khachThieu, khachThieuMessage, type KhachField } from './domain/khach-bat-buoc.js';
import { soPos } from './ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)
import { submitShipCollect } from './ship-collect.js';
import { draftBuyer, insertHold } from './einvoice-holds.js';
import { isPlaceholderBuyerName } from './domain/invoice-buyer.js';
import { checkOnlineOpen, closeOnline } from './online-orders.js';

export const EINVOICE_NONE = { required: false, lines: [] as unknown[], warnings: [] as string[] };

/**
 * Lỗi nghiệp vụ → Errors.*: `details = { reason, ...dữ liệu }` — danh sách (mã hàng…) ở `items`, dữ liệu dạng object trải
 * phẳng cạnh `reason`. Không dùng `details.context` vì khoá đó chỉ dành cho ngữ cảnh chứng từ (BIZCITY-ERRORS §4b).
 */
export function raise(p: OrderProblem): never {
  const extra = p.details === undefined ? {} : Array.isArray(p.details) ? { items: p.details } : (p.details as Record<string, unknown>);
  const details = { ...extra, reason: p.reason };
  throw p.kind === 'conflict' ? Errors.conflict(p.message, details) : Errors.validation(p.message, details);
}

/** Vi phạm UNIQUE (23505) — hai máy gửi đồng thời vượt qua bước kiểm. */
export const isUniqueViolation = (err: unknown) => (err as { code?: string } | null)?.code === '23505';

/** Khoá theo giao dịch (tự nhả lúc commit / huỷ): hai lần gửi cùng khoá chạy nối tiếp. */
export async function lockKey(tx: Parameters<Parameters<ActionContext['data']['module']>[0]>[0], key: string): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`.execute(tx);
}

// [2026-11-15 07:50 PM Võ Hoàng] POS-LOYALTY — NT-BH-020 bước 2: hỏi module loyalty trước khi nhận đơn (đóng góp)
type QuoteReward = { index: string; kind: 'gift' | 'voucher'; points: number; sku?: string; quantity?: number; voucher?: { code: string; discountType: string; discountValue: number; maxDiscount: number; minOrderAmount: number; expiresAt: string | null } };
type Quote = { enabled: boolean; tierKey?: string; tierName?: string; balance?: number; rewards: QuoteReward[]; points: number; earned: number; voucher?: { code: string; amount: number }; problems: string[] };

/**
 * Đổi điểm / voucher / điểm đơn này (NT-BH-020 bước 2): hỏi action đọc `loyalty.redeem.quote` của module loyalty (gọi chéo theo mã,
 * quyền của thu ngân). Đơn có đổi điểm hoặc voucher mà module chưa bật / báo lỗi → chặn, nói rõ. Đơn chỉ có khách: hỏi để in điểm
 * trên bill, module chưa bật thì bỏ qua. `base`: đơn tính thử chưa có voucher (tổng để kiểm đơn tối thiểu, chia tiền giảm).
 */
/** Bỏ các mã là "mã giảm giá" của chương trình khuyến mại đơn đang áp (theo policyRefs) — Core đã tính, không phải voucher đổi điểm. */
async function nonPolicyCoupons(ctx: ActionContext, draft: OrderDraft, coupons: string[]): Promise<string[]> {
  const keys = new Set((draft.policyRefs ?? []).map((r) => r.key));
  if (!coupons.length || !keys.size) return coupons;
  let items: { policyKey: string; params: unknown }[] = [];
  try {
    items = (await ctx.actions.call<{ items: { policyKey: string; params: unknown }[] }>('core.policy.list', { domain: 'sale', at: draft.businessDate })).items;
  } catch { return coupons; }
  const used = new Set(items.filter((i) => keys.has(i.policyKey)).flatMap((i) => {
    const c = (i.params as { conditions?: { couponCodes?: unknown } } | null)?.conditions?.couponCodes;
    return Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string').map((x) => x.trim().toUpperCase()) : [];
  }));
  return coupons.filter((c) => !used.has(c));
}

async function quoteLoyalty(ctx: ActionContext, draft: OrderDraft, branchCode: string, base: ReturnType<typeof computeOrder>) {
  if ('problem' in base) raise(base.problem);
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: mã giảm giá CHUNG của chương trình khuyến mại (BH18, ô "Mã giảm giá" / loại Voucher – Mã giảm giá
  // của plugin cũ) đã được Core tính theo dòng (policyRef + promoDiscount) — không đem tra như voucher đổi điểm (trước: đơn bị từ chối
  // "Không có voucher …"). Chỉ mã KHÔNG thuộc chương trình nào đơn đang áp mới hỏi module loyalty (đóng góp)
  const coupons = await nonPolicyCoupons(ctx, draft, couponCodes(draft));
  const redeem = draft.loyalty?.redeem ?? [];
  const customer = base.customer?.code;
  if (redeem.length && !customer) throw Errors.validation('Đổi điểm phải chọn khách thành viên', { field: 'loyalty' });
  if (!customer && !coupons.length) return null;
  const must = coupons.length > 0 || redeem.length > 0;
  let q: Quote;
  try {
    q = await ctx.actions.call<Quote>('loyalty.redeem.quote', {
      ...(customer ? { customer } : {}), branch: branchCode, orderId: draft.id, orderTotal: base.total, redeem,
      items: base.lines.filter((l) => !l.draft.isGift).map((l) => ({ sku: l.item.sku, qty: l.draft.unitQty * l.unitRatio })),
      ...(coupons[0] ? { voucher: coupons[0] } : {}),
    });
  } catch (e) {
    if (!must) return null;
    throw Errors.validation(`Chưa đổi điểm / dùng voucher được: ${(e as Error).message}`, { field: coupons.length ? 'promotionSelections' : 'loyalty' });
  }
  if (q.problems.length) throw Errors.validation(q.problems.join('; '), { field: coupons.length && !redeem.length ? 'promotionSelections' : 'loyalty' });
  if (!q.enabled && !q.voucher) return null;
  const gifts = new Map(q.rewards.filter((r) => r.kind === 'gift' && r.sku).map((r) => [r.index, { sku: r.sku!, quantity: r.quantity ?? 1 }]));
  const issued = q.rewards.filter((r) => r.kind === 'voucher' && r.voucher).map((r) => r.voucher!);
  return {
    input: { gifts, ...(q.voucher ? { voucher: q.voucher } : {}) },
    snapshot: q.enabled && customer
      ? {
          earned: q.earned, redeemed: q.points, balanceAfter: (q.balance ?? 0) - q.points + q.earned, tierKey: q.tierKey ?? '', tierName: q.tierName ?? '',
          vouchers: issued.map((v) => ({ code: v.code, discountType: v.discountType, discountValue: v.discountValue, maxDiscount: v.maxDiscount, minOrderAmount: v.minOrderAmount, expiresAt: v.expiresAt })),
          rewards: q.rewards,
        }
      : undefined,
  };
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: hỏi module voucher trước khi nhận đơn có voucher / có khách (đóng góp)
type VoucherProblem = { code: string; reason: string; message: string };
type VoucherQuote = { vouchers: QuotedVoucher[]; problems: VoucherProblem[]; issue: Record<string, unknown>[] };

/**
 * Voucher TGS / hãng (NT-BH-026). Đơn có mã: khoá theo từng mã (pg_advisory_xact_lock(hashtext('voucher:'||mã)), thứ tự cố định — cùng khoá
 * phiếu bán BH10 lấy lúc duyệt) tới hết giao dịch, rồi
 * 1. mã đang dùng ở đơn máy bán khác (mod_pos.voucher_uses chưa trả — gồm đơn module voucher chưa nhận sự kiện) → VOUCHER_USED;
 * 2. hỏi action đọc `voucher.order.quote` của module voucher: của khách này, chưa dùng, còn hạn, đơn tối thiểu, giỏ có sản phẩm / nhãn.
 * Đơn có khách (không mất mạng): hỏi luôn voucher lần mua sau tự phát (mã định theo đơn — in trên bill; module voucher thêm mã khi nhận
 * pos.order.recorded). Module voucher chưa bật / thu ngân thiếu quyền voucher:use: đơn có mã → VOUCHER_UNAVAILABLE; đơn không mã → bỏ qua.
 * Cửa sổ rủi ro: mã vừa dùng ở phiếu bán BH10 mà module voucher chưa nhận sự kiện duyệt (outbox) thì quote chưa thấy — module voucher ghi
 * "dùng trùng" vào nhật ký mã khi nhận sự kiện thứ hai (giữ lần đầu) để kế toán xử lý.
 */
async function quoteVouchers(ctx: ActionContext, tx: Parameters<Parameters<ActionContext['data']['module']>[0]>[0], draft: OrderDraft, branchCode: string,
  base: ReturnType<typeof computeOrder>): Promise<{ vouchers: QuotedVoucher[]; issue: Record<string, unknown>[] }> {
  if ('problem' in base) raise(base.problem);
  const codes = [...new Set((draft.vouchers ?? []).map((c) => c.trim().toUpperCase()))];
  const customer = base.customer;
  if (codes.length && !customer) throw Errors.validation('Đơn dùng voucher phải chọn khách (voucher gắn SĐT khách, chỉ khách đó dùng)', { reason: 'VOUCHER_NEED_CUSTOMER', field: 'customer' });
  if (!customer) return { vouchers: [], issue: [] };
  for (const code of [...codes].sort()) await lockKey(tx, `voucher:${code}`);
  if (codes.length) {
    const held = (await sql<{ code: string; order_code: string; business_date: string; branch_code: string }>`
      SELECT code, order_code, business_date::text AS business_date, branch_code FROM mod_pos.voucher_uses
       WHERE code IN (${sql.join(codes)}) AND released_at IS NULL AND order_id <> ${draft.id}`.execute(tx)).rows;
    if (held.length) {
      throw Errors.validation(held.map((h) => `Voucher ${h.code} đã dùng ở đơn ${h.order_code} ngày ${h.business_date} (${h.branch_code})`).join('; '),
        { reason: 'VOUCHER_USED', field: 'vouchers', items: held.map((h) => ({ code: h.code, usedIn: { source: 'pos', refCode: h.order_code, branch: h.branch_code, date: h.business_date } })) });
    }
  }
  let q: VoucherQuote;
  try {
    q = await ctx.actions.call<VoucherQuote>('voucher.order.quote', {
      customer: customer.code, ...(customer.phone ? { phone: customer.phone } : {}), branch: branchCode, refId: draft.id, date: draft.businessDate,
      orderTotal: base.total, codes, issue: !draft.offlineCreatedAt,
      items: base.lines.filter((l) => !l.draft.isGift).map((l) => ({ sku: l.item.sku, qty: l.draft.unitQty * l.unitRatio, amount: l.money.gross })),
    });
  } catch (e) {
    if (!codes.length) return { vouchers: [], issue: [] };
    throw Errors.validation(`Chưa dùng voucher được: ${(e as Error).message}`, { reason: 'VOUCHER_UNAVAILABLE', field: 'vouchers' });
  }
  if (q.problems.length) {
    throw Errors.validation(q.problems.map((p) => p.message).join('; '), { reason: q.problems[0]!.reason, field: 'vouchers', items: q.problems });
  }
  return { vouchers: codes.map((c) => q.vouchers.find((v) => v.code === c)).filter((v): v is QuotedVoucher => Boolean(v)), issue: q.issue };
}

/**
 * Khoá chi nhánh × mã rồi so số xuất (ĐVT nhỏ nhất) với tồn cửa hàng. Trả danh sách mã thiếu (rỗng = đủ).
 * NT-BH-028: dòng có `warehouse` (dòng quà khi cửa hàng khai kho quà) kiểm tồn của đúng kho đó, không cộng chung với kho bán; khoá vẫn
 * theo chi nhánh × mã (gồm mọi kho của mã — chặt hơn, cùng khoá phiếu bán BH10 lấy).
 */
export async function checkStock(tx: Parameters<Parameters<ActionContext['data']['module']>[0]>[0], branchCode: string,
  lines0: readonly { sku: string; qty: number; warehouse?: string; z?: boolean }[], day: string = todayVn()): Promise<StockShort[]> {
  // [2026-11-21 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.3: dòng mặt hàng dịch vụ không ghi thẻ kho → không khoá, không kiểm tồn (đóng góp)
  const svc = await serviceSkus(tx, lines0.map((l) => l.sku), day);
  const lines = lines0.filter((l) => !svc.has(l.sku));
  const skus = [...new Set(lines.map((l) => l.sku))].sort();
  for (const sku of skus) await lockKey(tx, `pos:stock:${branchCode}:${sku}`);
  // [2026-12-13 Võ Hoàng] NGHIEM-THU — NT-BH-122: mỗi kho kiểm tồn tổng (mọi dòng) và tồn có hoá đơn (dòng không bill Z) (đóng góp)
  const typed = (rows: readonly { sku: string; total: number; z: number; available: number }[]) =>
    new Map(rows.map((x) => [x.sku, { total: x.total, z: x.z, invoiced: x.available }] as const));
  const sale = lines.filter((l) => !l.warehouse);
  const out = typedShortages(sale, typed(await stockOf(tx, branchCode, [...new Set(sale.map((l) => l.sku))])));
  const byWh = new Map<string, { sku: string; qty: number; z?: boolean }[]>();
  for (const l of lines) if (l.warehouse) byWh.set(l.warehouse, [...(byWh.get(l.warehouse) ?? []), l]);
  for (const [wh, ls] of [...byWh].sort(([a], [b]) => a.localeCompare(b))) {
    const h = typed(await stockAtWarehouse(tx, branchCode, wh, [...new Set(ls.map((l) => l.sku))]));
    out.push(...typedShortages(ls, h).map((x) => ({ ...x, warehouse: wh, gift: true })));
  }
  return out;
}

// [2026-12-16 12:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-127: mã hàng bỏ tích Xuất VAT của các chương trình trên đơn — core.policy.list tại ngày bán (bản hiệu lực,
//   cùng cách phiếu bán BH10 chinhSachKhongVatOf). Core không trả lời → rỗng: dòng hàng lên hoá đơn như thường, không chặn bán (đóng góp)
// [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: cùng lần đọc trả thêm trường khách bắt buộc của từng chương trình (đóng góp)
async function chinhSachKhongVatOf(ctx: Pick<ActionContext, 'actions'>, date: string, keys: readonly string[]): Promise<{ khongVat: Map<string, ChinhSachKhongVat>; khachBatBuoc: Map<string, KhachField[]>; taiKhoan: Map<string, { discount?: string; giftCogs?: string }> }> {
  if (!keys.length) return { khongVat: new Map(), khachBatBuoc: new Map(), taiKhoan: new Map() };
  let items: { policyKey: string; params: unknown }[];
  try {
    items = (await ctx.actions.call<{ items: typeof items }>('core.policy.list', { domain: 'sale', at: date })).items;
  } catch { return { khongVat: new Map(), khachBatBuoc: new Map(), taiKhoan: new Map() }; } // nuot-loi: Core không trả lời — dòng hàng lên hoá đơn như thường, không chặn bán (máy bán đã kiểm khách bắt buộc)
  const mine = items.filter((i) => keys.includes(i.policyKey));
  return {
    khongVat: new Map(mine.map((i) => [i.policyKey, khongVatCuaChinhSach(i.params)] as const)),
    khachBatBuoc: new Map(mine.map((i) => [i.policyKey, khachBatBuocCua(i.params)] as const).filter(([, f]) => f.length)),
    // NT-BH-133: TK hạch toán thủ công của chương trình.
    taiKhoan: new Map(mine.flatMap((i) => { const a = taiKhoanCuaChinhSach(i.params); return a ? [[i.policyKey, a] as const] : []; })),
  };
}

export type CreatedOrder = { order: Record<string, unknown>; nextReservedCodes: string[]; einvoiceReview: typeof EINVOICE_NONE; replayed: boolean };

export async function createOrder(ctx: ActionContext, draft: OrderDraft, opts: { exchange?: { credit: number; returnDocKey: string } } = {}): Promise<CreatedOrder> {
  const { requireOpenShift, featureManualPromoAll, featureSellOnCredit, featureOnlineOrders, featureShipCollect, featureInvoiceHold, featureDecimalQty, billZMode } = await posSettings(ctx);
  // Cài đặt đọc ngoài giao dịch của module: kho quà theo cửa hàng (NT-BH-028).
  const giftMap = await giftWarehouses(ctx);
  // [2026-11-30 11:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: mã phí ship (BH17), chỉ đơn giao đọc; chốt 30/11 câu 3: hỏi voucher / điểm và trừ voucher bỏ dòng phí ship (đóng góp)
  const ship = draft.delivery ? await deliverySettings(ctx) : null;
  // [2026-12-16 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-127: ô Xuất VAT của các chương trình trên đơn (BH18), đọc ngoài giao dịch module (đóng góp)
  const { khongVat, khachBatBuoc, taiKhoan } = await chinhSachKhongVatOf(ctx, draft.businessDate, [...new Set([...(draft.policyRefs ?? []).map((r) => r.key), ...draft.lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k))])]);
  const prepared = await ctx.data.module(async (tx) => {
    await lockKey(tx, `pos:order:${draft.id}`);
    const old = (await sql<{ snapshot: Record<string, unknown>; same: boolean }>`
      SELECT snapshot, draft = ${JSON.stringify(draft)}::jsonb AS same FROM mod_pos.orders WHERE order_id = ${draft.id}`.execute(tx)).rows[0];
    if (old && !old.same) {
      throw Errors.conflict(`Đơn ${draft.id} đã nhận với nội dung khác — máy phải tạo đơn mới (id mới) thay vì sửa đơn đã gửi`, { reason: 'POS_ORDER_ID_REUSED', orderId: draft.id });
    }
    if (old) return { kind: 'replay', snapshot: old.snapshot } as const;

    const branch = await resolveBranch(tx, draft.branchCode);
    // Cài đặt bán hàng bắt buộc mở ca (NT-BH-011): đơn ngoại tuyến gửi bù vẫn nhận — hàng đã bán thật.
    if (requireOpenShift && !draft.offlineCreatedAt && !(await openShiftOf(tx, branch.code))) {
      throw Errors.conflict(`Chi nhánh ${branch.code} chưa mở ca — mở ca rồi mới bán (Cài đặt bán hàng)`, { reason: 'POS_SHIFT_REQUIRED', branchCode: branch.code });
    }
    // NT-BH-031: mã kênh (máy bán cũ gửi tên) phải có trong danh mục và đang dùng; không gửi → kênh mặc định (Gần shop).
    const saleSource = await resolveSaleSource(tx, ctx.tenant.id, draft.saleSource, Boolean(draft.offlineCreatedAt));
    // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: đơn ra từ đơn online chờ — đơn chờ còn chờ, đúng cửa hàng (đóng góp)
    if (draft.onlineOrderId) {
      if (!featureOnlineOrders) throw Errors.forbidden('Tính năng Đơn online đang tắt (BH17 Cài đặt bán hàng) — bỏ liên kết đơn online rồi bán như đơn thường (POS_ONLINE_OFF)');
      await checkOnlineOpen(tx, draft.onlineOrderId, branch.code);
    }
    const catalog = await catalogFor(tx, draft.lines.map((l) => l.sku));
    // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: BH17 ⑦ bật Bán số lượng lẻ → ĐVT có tích ở DM15 tối đa 3 chữ số lẻ, ĐVT khác số nguyên.
    //   Lỗi kiểm dữ liệu `field: lines.unitQty` (không thêm mã reason). Tắt: như cũ. Đơn mất mạng gửi bù: hàng đã giao → nhận (đóng góp)
    // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033 R6 (Hoàng chốt 25/12, cách B): đơn mất mạng gửi bù sai luật số lẻ (ĐVT đã bỏ tích / công tắc vừa bật)
    //   → vẫn nhận, ghi sổ theo tiền đã thu, chờ duyệt BH13 lý do QTY_DECIMAL (cơ chế NT-BH-077) (đóng góp)
    const decimalBad = featureDecimalQty ? qtyDecimalIssues(draft.lines, await decimalUnitsOf(tx, draft.lines.map((l) => l.unitName))) : [];
    if (decimalBad.length && !draft.offlineCreatedAt) throw Errors.validation(qtyDecimalMessage(decimalBad), { field: 'lines.unitQty', items: decimalBad });
    // [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-022 (đóng góp): bán đúng bảng giá cửa hàng, không giảm tay, chưa có giá thì không bán.
    // Đơn bán dự phòng lúc mất mạng gửi bù mà giá đã đổi / chưa có giá: hàng đã giao, tiền đã thu → nhận, đánh dấu cho kế toán xem.
    // NT-BH-073: đơn giao — phí ship > 0 phải có mã dịch vụ + dòng phí ship đúng phí; dòng phí ship không xét bảng giá; đổi hàng không kèm giao.
    const dp = deliveryProblem(draft, ship?.feeSku ?? '', { exchange: Boolean(opts.exchange), exchangeDelivery: featureSellOnCredit });
    if (dp) raise(dp);
    const pc = checkPrices(priceCheckedLines(draft, ship?.feeSku ?? ''), catalog, await pricesFor(tx, branch.code, draft.lines.map((l) => l.sku)));
    // [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C1 / C3 / C5 / C6 / C10: giảm tay / quà tay chỉ người có tên trong danh sách (BH18 thẻ Kiểm soát);
    // mỗi dòng bắt lý do, hạ quà chương trình bắt lý do. Đơn mất mạng gửi bù: nhận theo quyền đã nhớ — không còn tên thì chờ duyệt BH13 (đóng góp)
    const manual = manualLines(draft.lines);
    const manualRight = manual.length ? await hasManualRight(tx, ctx.actor.id, featureManualPromoAll) : true;
    if (manual.length && !manualRight && !draft.offlineCreatedAt) {
      throw Errors.validation(noRightMessage(manual), { reason: 'POS_MANUAL_DISCOUNT', items: manual.map((m) => (m.kind === 'gift' ? { lineId: m.lineId, sku: m.sku, gift: true } : { lineId: m.lineId, sku: m.sku })) });
    }
    if (!draft.offlineCreatedAt) {
      const miss = missingReasons(draft);
      if (miss.length) throw Errors.validation(missingReasonMessage(miss), { field: miss[0]!.field, items: miss });
    }
    const priceOffline: PriceIssue[] = draft.offlineCreatedAt ? [...pc.noPrice, ...pc.changed] : [];
    if (!draft.offlineCreatedAt && pc.noPrice.length) throw Errors.validation(noPriceMessage(pc.noPrice, branch.code), { reason: 'POS_NO_PRICE', items: pc.noPrice });
    if (!draft.offlineCreatedAt && pc.changed.length) throw Errors.conflict(changedMessage(pc.changed), { reason: 'POS_PRICE_CHANGED', items: pc.changed });
    const paymentMethods = await activePaymentMethods(tx);
    // NT-BH-077: đơn mất mạng — khách nhập SĐT lúc mất mạng khớp danh mục theo SĐT (tích điểm đúng khách); `work` là bản tính, đơn gốc giữ nguyên.
    const offline = Boolean(draft.offlineCreatedAt);
    let work = offline ? await offlineCustomer(tx, draft) : draft;
    const partner = 'partnerId' in work.customer ? await partnerByCode(tx, work.customer.partnerId) : null;
    const base = { catalog, paymentMethods, partner, ...(opts.exchange ? { exchange: opts.exchange } : {}), ...(offline ? { offline: true } : {}), allowShipCollect: featureShipCollect, allowDebt: featureSellOnCredit, billZMode };
    let lenient = computeOrder({ ...base, draft: work, loyalty: { lenient: true } });
    // NT-BH-077: tiền máy bán đã thu khác tổng tính từ dòng → ghi sổ theo tiền đã thu (chia phần chênh vào dòng), lý do TOTAL_MISMATCH.
    const offlineReasons: OfflineReason[] = [];
    if (offline && !('problem' in lenient) && lenient.total !== draft.clientTotal) {
      const a = alignToCollected(work, lenient.total, new Map(lenient.lines.map((l) => [l.draft.lineId, l.money.gross])));
      offlineReasons.push(a.reason);
      work = a.draft;
      lenient = computeOrder({ ...base, draft: work, loyalty: { lenient: true } });
    }
    const loyalty = await quoteLoyalty(ctx, work, branch.code, withoutShip(lenient, work, ship?.feeSku ?? ''));
    const vq = await quoteVouchers(ctx, tx, work, branch.code, withoutShip(lenient, work, ship?.feeSku ?? ''));
    const full = () => computeOrder({ ...base, draft: work, ...(loyalty ? { loyalty: { ...loyalty.input, skipLines: shipLineIds(work, ship?.feeSku ?? '') } } : {}), vouchers: vouchersWithoutShip(vq.vouchers, work, ship?.feeSku ?? '') });
    let computed = full();
    if ('problem' in computed) raise(computed.problem);

    // [2026-11-16 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021 chặn bán quá tồn (đóng góp)
    // Khoá theo chi nhánh × mã (thứ tự mã cố định, tránh khoá chéo) tới hết giao dịch: hai máy cùng bán một mã chạy nối tiếp,
    // đơn sau thấy tồn đã trừ đơn trước. Đơn bán dự phòng lúc mất mạng gửi bù: hàng đã giao → nhận, đánh dấu cho kế toán xem.
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: cửa hàng khai kho quà (KKM) → dòng quà trừ / kiểm tồn ở kho quà, dòng bán ở kho bán (đóng góp)
    const whs = await warehousesFor(tx, branch.code, giftMap);
    const hasGift = computed.lines.some((l) => l.draft.isGift);
    if (whs.issue && hasGift) {
      throw Errors.validation(`Kho quà của cửa hàng ${branch.code} không dùng được: ${whs.issue} — kế toán chọn lại kho khuyến mại (KKM) ở Cài đặt bán hàng (BH17)`,
        { reason: 'POS_GIFT_WAREHOUSE', branchCode: branch.code });
    }
    const warehouses: LineWarehouses | undefined = whs.gift ? { sale: whs.sale, gift: whs.gift } : undefined;
    const stockShort = await checkStock(tx, branch.code, computed.lines.map((l) => ({
      sku: l.item.sku, qty: l.draft.unitQty * l.unitRatio, ...(warehouses && l.draft.isGift ? { warehouse: lineWarehouse(l.draft, warehouses) } : {}),
      // [2026-12-14 11:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: mặt hàng Không khai thuế → dòng bán đi bill Z (không lên hoá đơn điện tử / tờ khai), vẫn doanh thu, giá vốn, tồn (đóng góp)
      ...(!dongLenHoaDon(l) ? { z: true } : {}), // NT-BH-127: dongLenHoaDon gồm zBill, Khai thuế, Xuất VAT theo chương trình
    })));
    if (stockShort.length && !draft.offlineCreatedAt) {
      const giftOnly = stockShort.every((x) => x.gift);
      throw Errors.validation(stockShortMessage(stockShort, branch.code), { reason: giftOnly ? 'POS_GIFT_STOCK_SHORT' : 'POS_STOCK_SHORT', items: stockShort });
    }

    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: chương trình có hạn mức lượt ở cửa hàng — khoá cửa hàng × chương trình rồi đếm lượt
    // đã dùng (đơn máy bán + phiếu bán BH10 chưa trả lượt). Hết lượt → không nhận; đơn mất mạng gửi bù → nhận, đánh dấu (đóng góp).
    const promoKeys = computed.lines.map((l) => l.draft.policyRef?.key).filter((k): k is string => Boolean(k));
    const quotaShort = await checkQuota(tx, branch.code, promoKeys, draft.id);
    if (quotaShort.length && !draft.offlineCreatedAt) {
      throw Errors.validation(quotaMessage(quotaShort, branch.code), { reason: 'POS_PROMO_QUOTA', items: quotaShort });
    }
    // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K6): lượt khuyến mại theo khách — khách đã dùng hết lượt thì không nhận đơn còn áp (đóng góp)
    const customerShort = await checkCustomerQuota(tx, computed.customer?.code ?? null, promoKeys, draft.id);
    if (customerShort.length && !draft.offlineCreatedAt) {
      throw Errors.validation(`Khách ${customerShort[0]!.customer} đã dùng hết lượt khuyến mại: ${customerShort.map((s) => `${s.key} (đã dùng ${s.used}/${s.quota})`).join('; ')} — bỏ khuyến mại đó khỏi đơn rồi thanh toán lại`,
        { reason: 'POS_PROMO_QUOTA', items: customerShort });
    }
    // [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D5, D6, D8): hạn mức số lượng quà / hàng được giảm (tổng + cửa hàng) — khoá chương trình rồi đếm số đã dùng (đơn máy bán +
    // phiếu bán BH10 chưa trả). Đơn vượt phần còn lại → không nhận, mã hạn mức sẵn có POS_PROMO_QUOTA (máy bán tặng / giảm tới phần còn lại);
    // đơn mất mạng gửi bù → nhận, đếm vào đã dùng, đánh dấu "vượt khi mất mạng". `promoQty` (máy bán chỉ giảm một phần dòng) ≤ SL dòng (đóng góp)
    const qtyLines = computed.lines.map((l) => ({
      lineId: l.draft.lineId, sku: l.draft.sku, policyRef: l.draft.policyRef, isGift: l.draft.isGift, unitQty: l.draft.unitQty, unitRatio: l.unitRatio,
      promoDiscount: l.draft.promoDiscount, promoQty: promoQtyOf(l.draft), // NT-BH-144 B2: thiếu promoQty thì đếm theo bộ combo của dòng
    }));
    const qtyBad = promoQtyIssues(qtyLines);
    if (qtyBad.length && !draft.offlineCreatedAt) {
      throw Errors.validation(`Số lượng được giảm theo chương trình lớn hơn số lượng dòng: ${qtyBad.map((x) => `${x.sku} (${x.promoQty} > ${x.baseQty})`).join('; ')} — tính lại khuyến mại rồi gửi lại`,
        { field: 'promoQty', items: qtyBad });
    }
    const limitShort = await checkLimits(tx, branch.code, qtyUsesOf(qtyLines), draft.id);
    if (limitShort.length && !draft.offlineCreatedAt) {
      const first = limitShort[0]!;
      throw Errors.validation(limitMessage(limitShort, branch.code), { reason: 'POS_PROMO_QUOTA', policyKey: first.policyKey, kind: first.kind, remaining: first.remaining, items: limitShort });
    }
    // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C3): dòng mang chương trình có điều kiện kênh (BH18 "Kênh bán") phải khớp kênh của đơn — máy bán tính theo kênh đang chọn,
    // đổi kênh sau khi tính thì không nhận; đơn mất mạng gửi bù → nhận, đánh dấu cho kế toán xem (như hạn mức lượt) (đóng góp)
    const channelShort = await promoChannelIssues(ctx, tx, draft.businessDate, promoKeys, saleSource.code);
    if (channelShort.length && !draft.offlineCreatedAt) {
      throw Errors.validation(promoChannelMessage(channelShort), { field: 'saleChannel', items: channelShort });
    }
    // NT-BH-133: chương trình bắt buộc thông tin khách — khách thiếu (hoặc Khách lẻ) thì không nhận; đơn mất mạng gửi bù → nhận như các hạn mức khác.
    const thieuKhach = khachThieu(khachBatBuoc, promoKeys, computed.customer ? { ...computed.customer, ...customerInvoiceInfoOf(draft.customer) } : null, true);
    if (thieuKhach.length && !draft.offlineCreatedAt) {
      throw Errors.validation(khachThieuMessage(thieuKhach), { field: 'customer', items: thieuKhach });
    }
    // NT-BH-100 (D1): máy chủ tự tính lại quà theo đúng bản chương trình trên đơn (Core), lựa chọn "khách chọn N" = mã quà trên đơn. Quà vượt →
    // đơn có mạng không nhận (lỗi kiểm dữ liệu `field: giftQty` — ERROR_REASONS ở lõi, không thêm mã); đơn mất mạng gửi bù → nhận như cũ, cảnh báo.
    const giftCheck: GiftCheck = await checkGifts(ctx, {
      docDate: draft.businessDate, branchCode: branch.code, channel: saleSource.code, lines: checkLinesOfDraft(work.lines, catalog),
      versions: new Map((work.policyRefs ?? []).map((r) => [r.key, r.version])),
      at: vnClock(draft.offlineCreatedAt ?? new Date().toISOString()), coupons: couponCodes(work),
    });
    if (giftCheck.giftOver?.length && !draft.offlineCreatedAt) {
      throw Errors.validation(giftOverMessage(giftCheck.giftOver), { field: 'giftQty', items: giftCheck.giftOver });
    }
    // [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: quà Z theo chương trình — máy chủ tự gắn zBill cho quà Core đánh dấu Z (máy bán cũ / thiếu cờ
    // vẫn tách đúng). Chỉ đổi phân bill Z (tiền, tồn không đổi) → tính lại đơn (đóng góp)
    // [2026-12-16 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-127 (chốt 16/12): bỏ công tắc BH17 — luôn gắn; thêm dòng hàng bỏ tích Xuất VAT theo chương trình
    //   → xuatVat: false (không lên hoá đơn, như BH10 / BH20) (đóng góp)
    const z = retagZ(work.lines, giftCheck.zGifts);
    const kv = ganKhongVatHang(z.lines, khongVat, (work.policyRefs ?? []).map((r) => r.key));
    if (z.changed || kv.changed) {
      work = { ...work, lines: kv.lines };
      const again = full();
      if ('problem' in again) raise(again.problem);
      computed = again;
    }

    // Mã phiếu: dùng số máy đã được cấp trước (đúng khuôn, đã cấp, chưa dùng); không thì cấp số mới. Khoá theo số để hai máy
    // cùng dùng một số đã cấp không cùng qua bước "chưa dùng".
    // NT-BH-027: dạng shop ({shop}BT…, liên tục) mặc định; mã chi nhánh không dựng được mã 12 ký tự thì HD theo tháng như cũ.
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 (18/11 anh chốt): dạng shop mặc định, bỏ khoá bật / tắt (đóng góp)
    const scheme = schemeOf(branch.code);
    let code: string | undefined;
    if (draft.reservedCode && await wasIssued(tx, branch.code, 'sale', draft.businessDate, draft.reservedCode, scheme)) {
      await lockKey(tx, `pos:code:${branch.code}:${draft.reservedCode!}`);
      const used = (await sql<{ n: number }>`
        SELECT 1 AS n FROM mod_pos.orders WHERE branch_code = ${branch.code} AND code = ${draft.reservedCode!}`.execute(tx)).rows.length > 0;
      if (!used) code = draft.reservedCode!;
    }
    code ??= (await issueCodes(tx, ctx.tenant.id, branch.code, 'sale', draft.businessDate, 1, scheme))[0]!;
    // NT-BH-077: đơn mất mạng — thiếu căn cứ chương trình, bản cũ / tính lại khác (Core), giá / lượt / kênh / tồn đã đánh dấu → lý do chờ duyệt.
    if (offline) {
      const refs = missingRefs(draft);
      if (refs) offlineReasons.push(refs);
      if (manual.length && !manualRight) offlineReasons.push(noRightOffline(manual, ctx.actor.name));
      if (decimalBad.length) offlineReasons.push(qtyDecimalOffline(decimalBad)); // NT-DM-033 R6
      offlineReasons.push(...await recheckPromo(ctx, draft, branch.code, saleSource.code));
      offlineReasons.push(...flaggedReasons({ price: priceOffline, quota: [...quotaShort, ...customerShort], channel: channelShort, stock: stockShort, limits: limitShort }));
    }
    return { kind: 'new', computed, work, branch, code, loyalty, stockShort, priceOffline, quotaShort, limitShort, issuedVouchers: vq.issue, warehouses, saleSource, channelShort, offlineReasons, giftCheck } as const;
  });
  if (prepared.kind === 'replay') return { order: prepared.snapshot, nextReservedCodes: [], einvoiceReview: EINVOICE_NONE, replayed: true };

  const { computed, work, branch, code, loyalty, stockShort, priceOffline, quotaShort, limitShort, issuedVouchers, warehouses, saleSource, channelShort, offlineReasons, giftCheck } = prepared;
  const employee = nhanVienLap(ctx.actor); // NT-BH-105
  const doc = toSaleDocument(computed, { draft: work, branchCode: branch.code, code, ...(warehouses ? { warehouses } : {}), ...(employee ? { employee } : {}), ...(taiKhoan.size ? { policyAccounts: taiKhoan } : {}) });
  const submitted = await soPos(ctx).submit(doc, { ngay: computed.debt > 0 }); // KHUNG-ERP: đơn ghi nợ ghi sổ ngay (công nợ 131 đúng tức thời)
  const order = toOrderSnapshot(computed, { draft: work, code, branch, createdAt: new Date().toISOString(), ...(loyalty?.snapshot ? { loyalty: loyalty.snapshot } : {}), ...(loyalty?.input.voucher ? { usedVouchers: [loyalty.input.voucher.code] } : {}), issuedVouchers, ...(warehouses ? { warehouses } : {}), saleSource });
  if (stockShort.length) Object.assign(order, { stockShortOffline: stockShort });
  if (priceOffline.length) Object.assign(order, { priceChangedOffline: priceOffline });
  if (quotaShort.length) Object.assign(order, { promoQuotaOffline: quotaShort });
  // NT-BH-088 (D8): đơn mất mạng gửi bù vượt hạn mức số lượng — nhận, đánh dấu.
  if (limitShort.length) Object.assign(order, { promoLimitOffline: limitShort });
  // NT-BH-067 (C3): đơn mất mạng gửi bù mang khuyến mại sai kênh — nhận (khách đã trả tiền), đánh dấu.
  if (channelShort.length) Object.assign(order, { promoChannelOffline: channelShort });
  // NT-BH-073: đơn giao — thông tin giao in trên bill / xem lại ở chi tiết đơn (trạng thái theo dõi ở mod_pos.deliveries).
  // NT-BH-077: biên nhận nghiệp vụ của đơn mất mạng (khuôn open-silk): posted = khớp; pending_approval = đã ghi sổ theo tiền thu, chờ quản lý duyệt.
  if (draft.offlineCreatedAt) Object.assign(order, { offlineReview: receiptOf(offlineReasons, draft.offlineCreatedAt) });
  if (draft.delivery) Object.assign(order, { delivery: { ...draft.delivery, ...(ship?.feeSku ? { feeSku: ship.feeSku } : {}) } }); // [2026-11-30 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: feeSku cho module loyalty bỏ dòng phí ship khi tích điểm (đóng góp)
  // [2026-11-28 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-060: phần chưa thuế của voucher đổi điểm: Nợ chiết khấu thương mại / Có doanh thu (doanh thu ghi đủ giá) (đóng góp)
  const pvNet = computed.lines.reduce((t, l) => t + (l.pointVoucherNet ?? 0), 0);
  const pvDoc = loyalty?.input.voucher ? pointVoucherJournal({ branchCode: branch.code, orderId: draft.id, orderCode: code, businessDate: draft.businessDate, voucherCode: loyalty.input.voucher.code, amountNet: pvNet }) : null;
  if (pvDoc) Object.assign(order, { pointVoucherJournal: await submitPointVoucherJournal(ctx, pvDoc) });
  // [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: tiền ship thu hộ — phiếu thu riêng (Có 33888), trạng thái vào đơn (đóng góp)
  // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: đơn ship ghi nợ — -SHK ghi đủ ship kể cả phần khách nợ (đóng góp)
  if (computed.shipPayments.length || computed.shipDebt > 0) {
    Object.assign(order, { shipCollect: await submitShipCollect(ctx, { branchCode: branch.code, orderId: draft.id, orderCode: code, businessDate: draft.businessDate, customer: computed.customer }, computed.shipPayments, computed.shipDebt, computed.debt > 0) });
  }
  // [2026-12-11 04:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: công tắc hoá đơn chờ phát hành bật → máy bán không phát hành tại quầy; đơn vào hàng chờ BH27 (đóng góp)
  if (featureInvoiceHold) Object.assign(order, { einvoiceHold: { status: 'waiting' } });
  // NT-BH-092 (E6): cảnh báo theo đơn (lệch phạm vi, chồng áp riêng, tặng thiếu quà, giảm tay, quà tay, vượt hạn mức khi mất mạng) — ghi cùng giao dịch với đơn.
  let alerts: AlertCandidate[] = [];
  try {
    const snap = order as unknown as { lines?: CtlLine[]; zBill?: { lines?: CtlLine[] } };
    const lines = [...(snap.lines ?? []), ...(snap.zBill?.lines ?? [])].map((l) => ({ ...l, unitQty: Number(l.unitQty) || 0, promoDiscount: Number(l.promoDiscount ?? 0) || 0 }));
    alerts = await receiveAlerts(ctx, {
      orderId: draft.id, code, branch: branch.code, date: draft.businessDate, cashier: ctx.actor.name || ctx.actor.id, lines,
      gifts: giftEntitlementsOf((draft as { giftEntitlements?: unknown }).giftEntitlements), time: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 19),
    }, [...quotaShort.map((q) => q.key), ...limitShort.map((q) => q.policyKey)]);
    // NT-BH-100: tặng thừa (đơn mất mạng gửi bù — đơn có mạng đã bị chặn) và dòng giá 0 không có chương trình — máy chủ tự tính, không dùng số máy gửi.
    alerts = [...alerts, ...giftCheckAlerts('pos', { orderId: draft.id, code, branch: branch.code, date: draft.businessDate }, giftCheck)];
  } catch {
    alerts = []; // nuot-loi: dựng cảnh báo lỗi không được làm hỏng đơn đã thu tiền — mở thẻ Kiểm soát nạp bù cảnh báo của đơn
  }

  try {
    await ctx.data.module(async (tx) => {
      await sql`
        INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, customer_code,
                                    subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by, cashier_name, sale_doc)
        VALUES (${ctx.tenant.id}, ${draft.id}, ${branch.code}, ${code}, ${draft.businessDate}, ${order.status},
                ${computed.customer?.code ?? null}, ${computed.subtotal}, ${computed.taxTotal}, ${computed.total},
                ${saleDocKey(branch.code, draft.id)}, ${submitted.status}, ${JSON.stringify(order)}::jsonb,
                ${JSON.stringify(draft)}::jsonb, ${ctx.actor.id}, ${ctx.actor.name || null},
                ${JSON.stringify(doc)}::jsonb)`.execute(tx); // [2026-12-12 Võ Hoàng] NT-BH-120: chứng từ đã gửi sổ — gốc khi chuyển dòng sang bill Z (đóng góp)
      // Lượt dùng chương trình khuyến mại (NT-BH-025): một dòng mỗi chương trình của đơn, cùng giao dịch với đơn.
      // NT-BH-088: kèm tỉ lệ ĐVT + promoQty để ghi số quà / hàng được giảm quy ĐVT nhỏ nhất.
      const uses = usesOf(computed.lines.map((l) => ({ policyRef: l.draft.policyRef, isGift: l.draft.isGift, qty: l.draft.unitQty, discount: l.draft.promoDiscount, ratio: l.unitRatio, promoQty: promoQtyOf(l.draft) })));
      // NT-BH-073: dòng đơn giao (Chờ lấy hàng) cùng giao dịch với đơn.
      if (draft.delivery) await recordDelivery(tx, ctx, { orderId: draft.id, orderCode: code, branchCode: branch.code, businessDate: draft.businessDate, delivery: draft.delivery });
      // NT-BH-109: đóng đơn online chờ cùng giao dịch với đơn.
      if (draft.onlineOrderId) await closeOnline(tx, ctx, draft.onlineOrderId, draft.id, code);
      // NT-BH-077: dòng chờ duyệt cùng giao dịch với đơn (chỉ khi có lý do).
      await recordReview(tx, ctx, { orderId: draft.id, orderCode: code, branchCode: branch.code, businessDate: draft.businessDate, offlineCreatedAt: draft.offlineCreatedAt,
        total: computed.total, clientTotal: draft.clientTotal, reasons: offlineReasons });
      await recordUses(tx, ctx.tenant.id, { source: 'pos', refId: draft.id, refCode: code, branch: branch.code, date: draft.businessDate, uses, offlineOver: [...quotaShort.map((q) => q.key), ...limitShort.map((q) => q.policyKey)], customer: computed.customer?.code ?? null });
      if (alerts.length) await recordAlerts(tx, ctx.tenant.id, alerts);
      // NT-BH-110: hàng chờ phát hành giữ chứng từ bán đã nộp (gốc để kế toán sửa — sổ không trả lại nội dung chứng từ).
      if (featureInvoiceHold) {
        await insertHold(tx, ctx.tenant.id, {
          orderId: draft.id, branchCode: branch.code, code, businessDate: draft.businessDate, doc, total: computed.total, paid: computed.total - (computed.debt - computed.shipDebt), exchange: Boolean(opts.exchange), // NT-BH-137: nợ ship không phải tiền hàng
          // NT-BH-118: người mua nháp = khách của đơn (tên, SĐT, thông tin hoá đơn ô khách) đè bằng ô hoá đơn nháp thu ngân ghi — không kiểm bắt buộc.
          buyer: draftBuyer(computed.customer && !isPlaceholderBuyerName(computed.customer.name) ? { name: computed.customer.name, phone: computed.customer.phone } : null, customerInvoiceInfoOf(draft.customer), draft.einvoiceDraft),
        });
      }
      // Voucher TGS / hãng (NT-BH-026): mã đang dùng duy nhất (chỉ mục voucher_uses_live) — cùng giao dịch với đơn, còn giữ khoá theo mã.
      for (const v of computed.voucherUses) {
        await sql`INSERT INTO mod_pos.voucher_uses (tenant_id, code, order_id, order_code, branch_code, business_date, kind, method_code, amount, face_value, campaign_id)
          VALUES (${ctx.tenant.id}, ${v.code}, ${draft.id}, ${code}, ${branch.code}, ${draft.businessDate}, ${v.kind}, ${v.methodCode ?? null}, ${v.amount}, ${v.faceValue}, ${v.campaignId})`.execute(tx);
      }
      // Dòng đơn lưu định danh mặt hàng (item_id, ADR-0017 / STD-DATA-6); mã và tên chỉ là ảnh chụp lúc bán.
      for (const l of computed.lines) {
        await sql`
          INSERT INTO mod_pos.order_lines (tenant_id, order_id, line_key, item_id, sku, item_name, unit_name, unit_qty, unit_ratio,
                                           amount, amount_before_tax, tax_amount, discount, tax_code, send_tax)
          VALUES (${ctx.tenant.id}, ${draft.id}, ${l.draft.lineId}, ${l.item.itemId}, ${l.item.sku}, ${l.item.name}, ${l.draft.unitName},
                  ${l.draft.unitQty}, ${l.unitRatio}, ${l.money.gross}, ${l.money.net}, ${l.money.tax}, ${l.money.discountNet},
                  ${l.item.taxCode}, ${dongLenHoaDon(l)})`.execute(tx); // NT-BH-127
      }
    });
  } catch (err) {
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: chốt chặn cuối — mã voucher đang dùng ở đơn khác (đóng góp)
    if (isUniqueViolation(err) && (err as { constraint?: string }).constraint === 'voucher_uses_live') {
      throw Errors.validation('Voucher vừa được dùng ở đơn khác — bỏ voucher đó rồi gửi lại', { reason: 'VOUCHER_USED', field: 'vouchers' });
    }
    if (isUniqueViolation(err)) throw Errors.conflict(`Mã phiếu ${code} hoặc đơn ${draft.id} vừa được máy khác dùng — gửi lại đơn`, { reason: 'POS_CODE_TAKEN', code });
    throw err;
  }
  ctx.evidence.note('pos.order', { code, docKey: doc.docKey, docStatus: submitted.status, total: computed.total });
  // Bản sao WP (local_ledger) nhận qua webhook app: sự kiện ghi cùng giao dịch (outbox) — đơn hỏng thì không có sự kiện.
  // Đơn QR chờ tiền: chưa có bản sao (website chỉ ghi đơn đã hoàn tất) — phát lúc xác nhận tiền về (NT-BH-009).
  if (order.status === 'completed') await ctx.events.emit('pos.order.recorded', { orderId: draft.id, code, branchCode: branch.code, docKey: doc.docKey, version: 1, cashier: { name: ctx.actor.name }, order }, {
    subject: `pos.order:${draft.id}`, dedupeKey: `pos.order.recorded:${draft.id}`,
  });
  return { order, nextReservedCodes: [], einvoiceReview: EINVOICE_NONE, replayed: false };
}
