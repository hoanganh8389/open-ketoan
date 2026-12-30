/**
 * Cài đặt bán hàng của module pos (BH17, phiếu NT-BH-008 §7) — khoá `bizcity.pos.*` khai ở settings.registry.json của module,
 * đọc bằng ctx.settings.get (chưa đặt thì mặc định của registry). Ghi: màn BH17 gọi đường chung của Core
 * `PUT /api/v1/settings/values/:key` (quyền settings:write, có phiên bản, ai đổi, lúc nào).
 * Chênh lệch két (NT-BH-014, chữ chốt nghiep-vu/20): bật lập phiếu kế toán + mã hai lý do loại journal — tài khoản khai ở lý do.
 */
// [2026-11-13 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: khoá chênh lệch két (lập phiếu, lý do thiếu / thừa) (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { parseDaysMap, parseShopList, parseWarehouseMap, type CrossShopPolicy } from './domain/returns.js';
import { POSTING_KEYS, cheDoOf, type CheDoGhiSo } from './ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — chế độ ghi sổ ở BH17 (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q3: hạn trả riêng từng shop (khoá bizcity.pos.return_days_by_shop, "CN02=7") (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028 kho quà KKM theo cửa hàng; NT-BH-027 bỏ khoá shop_codes (18/11 anh chốt: dạng shop mặc định) (đóng góp)

export const POS_SETTING_KEYS = {
  returnDays: 'bizcity.pos.return_days',
  requireOpenShift: 'bizcity.pos.require_open_shift',
  shiftScope: 'bizcity.pos.shift_scope',
  cashDiffAlert: 'bizcity.pos.cash_diff_alert',
  cashDiffJournal: 'bizcity.pos.cash_diff_journal',
  cashShortReason: 'bizcity.pos.cash_short_reason',
  cashOverReason: 'bizcity.pos.cash_over_reason',
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-024 Q3: kho KTL nhận hàng trả lỗi / hết hạn của từng cửa hàng (đóng góp)
  returnBadWarehouses: 'bizcity.pos.return_bad_warehouses',
  /** NT-BH-028: kho quà (loại KKM) của từng cửa hàng ("<cửa hàng>=<mã kho>"); chưa khai → quà trừ kho bán như cũ. */
  giftWarehouses: 'bizcity.pos.gift_warehouses',
  /** NT-BH-030 Q3: hạn trả riêng của shop ("<cửa hàng>=<số ngày>"); shop chưa khai → returnDays của công ty. */
  returnDaysByShop: 'bizcity.pos.return_days_by_shop',
  // [2026-11-29 02:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T1: công tắc trả / đổi hàng khác shop + danh sách shop không nhận (đóng góp)
  /** NT-BH-070: cho trả / đổi hàng của shop khác (cùng MST) — mặc định bật như NT-BH-030. */
  returnCrossShop: 'bizcity.pos.return_cross_shop',
  /** NT-BH-070: mã các cửa hàng KHÔNG nhận trả / đổi hàng của shop khác (khi công tắc bật). */
  returnCrossShopOffShops: 'bizcity.pos.return_cross_shop_off_shops',
  // [2026-12-08 09:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-106: khối Tính năng máy bán ở BH17 — công tắc ghi tên tính năng, mặc định tắt (máy bán chạy như cũ) (đóng góp)
  /** NT-BH-106: thu ngân sửa thông tin khách ở máy bán (không đổi SĐT). */
  featureCustomerEdit: 'bizcity.pos.feature_customer_edit',
  /** NT-BH-106: máy bán xem tồn các cửa hàng cùng chi nhánh / vùng (chỉ số lượng). */
  featureStockOthers: 'bizcity.pos.feature_stock_others',
  /** NT-BH-106 (chốt 09/12): mọi nhân viên máy bán được tặng quà / giảm ngoài CTKM (không cần có tên trong danh sách BH18 thẻ Kiểm soát). */
  featureManualPromoAll: 'bizcity.pos.feature_manual_promo_all',
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: bán ghi nợ tại máy bán — khách trả một phần, nợ phần còn lại (công nợ 131 theo khách) (đóng góp)
  /** NT-BH-108: cho khách nợ tại máy bán (trả một phần, ghi nợ phần còn lại; bắt tên + SĐT). */
  featureSellOnCredit: 'bizcity.pos.feature_sell_on_credit',
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: công tắc Đơn online (bot / lập tay) — open-ketoan một nhánh cho mọi đơn vị, tắt thì cổng đơn online từ chối (đóng góp)
  /** NT-BH-109: đơn online (bot chốt với khách / nhân viên lập tay) chờ ở máy bán; Hoàn tất mới ghi sổ. */
  featureOnlineOrders: 'bizcity.pos.feature_online_orders',
  // [2026-12-11 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-110 / NT-BH-111: công tắc hoá đơn chờ kế toán phát hành + tiền ship thu hộ (đóng góp)
  /** NT-BH-110: máy bán không phát hành hoá đơn; đơn vào hàng chờ, kế toán sửa / phát hành ở BH27 trong ngày. */
  featureInvoiceHold: 'bizcity.pos.feature_invoice_hold',
  /** NT-BH-111: ô Tiền ship khách trả cùng đơn — tiền giữ hộ (Có 33888), không doanh thu, không lên hoá đơn. */
  featureShipCollect: 'bizcity.pos.feature_ship_collect',
  // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: công tắc Bán số lượng lẻ (hàng cân, đong, đo) — ĐVT có tích Cho bán số lẻ ở DM15 nhận tới 3 chữ số lẻ (đóng góp)
  /** NT-DM-033: bán số lượng lẻ cho ĐVT có tích "Cho bán số lẻ" ở DM15 (tối đa 3 chữ số lẻ); tắt = mọi ĐVT số nguyên. */
  featureDecimalQty: 'bizcity.pos.feature_decimal_qty',
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-113: logo + website / Facebook in trên bill máy bán, chung cả công ty (đóng góp)
  receiptLogoUrl: 'bizcity.pos.receipt_logo_url',
  receiptWebsite: 'bizcity.pos.receipt_website',
  // [2026-12-11 11:41 AM Võ Hoàng] NGHIEM-THU — NT-BH-115: mốc % thời hạn còn lại để báo bot "cần đẩy bán" (đóng góp)
  /** NT-BH-115: lô còn dưới số % này của thời hạn sử dụng → bot thấy "cần đẩy bán". */
  expiryPushPct: 'bizcity.pos.expiry_push_pct',
  // [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: số ngày dự trữ khi gợi ý điều chuyển (Hoàng chốt 11/12) (đóng góp)
  /** NT-BH-116: dự trữ = bán bình quân 1 ngày (7 ngày) × số ngày này; BH28 dùng khi không truyền coverDays. */
  transferReserveDays: 'bizcity.pos.transfer_reserve_days',
  // [2026-12-12 Nguyễn Văn Thủy] TACHZ — bill Z nhận gì: chỉ quà 0đ (mặc định) hay cả dòng có tiền (bên bán hàng không xuất hoá đơn) (đóng góp)
  /** 'gift_only' = bill Z chỉ quà 0đ; 'any' = dòng Z thu tiền cũng được (không lên hoá đơn). Dùng ở máy bán + phiếu bán BH10. */
  billZMode: 'bizcity.pos.bill_z_mode',
  /** KHUNG-ERP: thời điểm ghi sổ chứng từ máy bán ('chot-ngay' | 'ngay') + cửa hàng ghi ngay (ngoại lệ). */
  postingMode: POSTING_KEYS.mode,
  postingNowShops: POSTING_KEYS.nowShops,
  // [2026-12-16 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-127 (chốt 16/12): bỏ công tắc NT-BH-121 "Tách quà Z theo chương trình" (bizcity.pos.feature_gift_z) —
  //   ô Xuất VAT ở BH18 quyết định ở mọi kênh, máy bán như BH10 / BH20. Giá trị cũ còn trong tenants.settings không ai đọc (đóng góp)
} as const;

/** Mặc định khi đọc lỗi / giá trị lạ (trùng mặc định của registry). */
export const POS_SETTING_DEFAULTS = {
  returnDays: 3, requireOpenShift: false, shiftScope: 'branch' as 'branch' | 'device', cashDiffAlert: 0,
  cashDiffJournal: true, cashShortReason: 'POS-THIEU-KET', cashOverReason: 'POS-THUA-KET',
  returnBadWarehouses: [] as string[],
  giftWarehouses: [] as string[],
  returnDaysByShop: [] as string[],
  returnCrossShop: true,
  returnCrossShopOffShops: [] as string[],
  featureCustomerEdit: false,
  featureStockOthers: false,
  featureManualPromoAll: false,
  featureSellOnCredit: false,
  featureOnlineOrders: false,
  featureInvoiceHold: false,
  featureShipCollect: false,
  featureDecimalQty: false,
  // [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-115 / NT-BH-116: hai ô số ở BH17 cạnh công tắc Đơn online (đóng góp)
  expiryPushPct: 30,
  transferReserveDays: 5,
  billZMode: 'gift_only' as BillZMode,
  postingMode: 'chot-ngay' as CheDoGhiSo,
  postingNowShops: [] as string[],
};

export type BillZMode = 'gift_only' | 'any';
/** Đọc chế độ bill Z (giá trị lạ = chỉ quà 0đ). */
export const billZModeOf = (v: unknown): BillZMode => (v === 'any' ? 'any' : 'gift_only');
export async function billZMode(ctx: Pick<ActionContext, 'settings'>): Promise<BillZMode> {
  return billZModeOf(await ctx.settings.get<unknown>(POS_SETTING_KEYS.billZMode));
}

export type PosSettings = typeof POS_SETTING_DEFAULTS;

/** Giá trị đã chuẩn hoá của khoá kho hàng lỗi: chỉ giữ "<cửa hàng>=<kho>" hợp lệ, xếp theo cửa hàng. */
const whList = (v: unknown) => [...parseWarehouseMap(v)].sort(([a], [b]) => a.localeCompare(b)).map(([b, w]) => `${b}=${w}`);

/** Mã lý do (1–32 ký tự, như reasonCode của chứng từ); lạ / trống → mặc định. */
const code = (v: unknown, d: string) => (typeof v === 'string' && /^\S{1,32}$/.test(v.trim()) ? v.trim() : d);
const int = (v: unknown, d: number, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d);

export async function posSettings(ctx: Pick<ActionContext, 'settings'>): Promise<PosSettings> {
  const [r, o, s, c, j, sr, or, bw, gw, rd, xs, xo, fc, fs, fm, fd, fo, fh, fsc, ep, tr, bz, pm, pn, fdq] = await Promise.all([
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnDays),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.requireOpenShift),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.shiftScope),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.cashDiffAlert),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.cashDiffJournal),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.cashShortReason),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.cashOverReason),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnBadWarehouses),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.giftWarehouses),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnDaysByShop),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnCrossShop),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnCrossShopOffShops),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureCustomerEdit),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureStockOthers),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureManualPromoAll),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureSellOnCredit),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureOnlineOrders),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureInvoiceHold),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureShipCollect),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.expiryPushPct),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.transferReserveDays),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.billZMode),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.postingMode),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.postingNowShops),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureDecimalQty),
  ]);
  return {
    returnDays: int(r, POS_SETTING_DEFAULTS.returnDays, 0, 60),
    requireOpenShift: typeof o === 'boolean' ? o : POS_SETTING_DEFAULTS.requireOpenShift,
    shiftScope: s === 'device' ? 'device' : 'branch',
    cashDiffAlert: int(c, POS_SETTING_DEFAULTS.cashDiffAlert, 0, 1_000_000_000),
    cashDiffJournal: typeof j === 'boolean' ? j : POS_SETTING_DEFAULTS.cashDiffJournal,
    cashShortReason: code(sr, POS_SETTING_DEFAULTS.cashShortReason),
    cashOverReason: code(or, POS_SETTING_DEFAULTS.cashOverReason),
    returnBadWarehouses: whList(bw),
    giftWarehouses: whList(gw),
    returnDaysByShop: [...parseDaysMap(rd)].sort(([a], [b]) => a.localeCompare(b)).map(([b, d]) => `${b}=${d}`),
    returnCrossShop: typeof xs === 'boolean' ? xs : POS_SETTING_DEFAULTS.returnCrossShop,
    returnCrossShopOffShops: parseShopList(xo),
    featureCustomerEdit: fc === true,
    featureStockOthers: fs === true,
    featureManualPromoAll: fm === true,
    featureSellOnCredit: fd === true,
    featureOnlineOrders: fo === true,
    featureInvoiceHold: fh === true,
    featureShipCollect: fsc === true,
    featureDecimalQty: fdq === true,
    expiryPushPct: int(ep, POS_SETTING_DEFAULTS.expiryPushPct, 1, 99),
    transferReserveDays: int(tr, POS_SETTING_DEFAULTS.transferReserveDays, 0, 30),
    billZMode: billZModeOf(bz),
    postingMode: cheDoOf(pm),
    postingNowShops: parseShopList(pn),
  };
}

/** NT-BH-106: tính năng máy bán đang bật (bootstrap gửi máy bán; action đọc kiểm lại). Giá trị lạ = tắt. */
export async function posFeatures(ctx: Pick<ActionContext, 'settings'>): Promise<{ customerEdit: boolean; stockOthers: boolean; manualPromoAll: boolean; sellOnCredit: boolean; onlineOrders: boolean; invoiceHold: boolean; shipCollect: boolean; giftZ: boolean; decimalQty: boolean }> {
  const [c, s, m, d, o, h, sc, dq] = await Promise.all([
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureCustomerEdit),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureStockOthers),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureManualPromoAll),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureSellOnCredit),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureOnlineOrders),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureInvoiceHold),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureShipCollect),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.featureDecimalQty),
  ]);
  // NT-BH-127: giftZ luôn true — máy bán (tgs_pos_react usePromotions) bỏ cờ quà Z của Core khi giftZ khác true; công tắc đã bỏ, quà bỏ tích Xuất VAT luôn sang bill Z
  return { customerEdit: c === true, stockOthers: s === true, manualPromoAll: m === true, sellOnCredit: d === true, onlineOrders: o === true, invoiceHold: h === true, shipCollect: sc === true, giftZ: true, decimalQty: dq === true };
}

/** Kho KTL nhận hàng trả lỗi / hết hạn theo cửa hàng (NT-BH-024): Map mã cửa hàng → mã kho; cửa hàng chưa khai thì không có. */
export async function returnBadWarehouses(ctx: Pick<ActionContext, 'settings'>): Promise<Map<string, string>> {
  return parseWarehouseMap(await ctx.settings.get<unknown>(POS_SETTING_KEYS.returnBadWarehouses));
}

/** Hạn trả hàng không cần duyệt (ngày, theo ngày bán). */
export async function returnDays(ctx: Pick<ActionContext, 'settings'>): Promise<number> {
  return int(await ctx.settings.get<unknown>(POS_SETTING_KEYS.returnDays), POS_SETTING_DEFAULTS.returnDays, 0, 60);
}

/** Hạn trả công ty + hạn riêng từng shop (NT-BH-030 Q3) — hạn của một shop: daysOf(policy, mã shop). */
export async function returnDaysPolicy(ctx: Pick<ActionContext, 'settings'>): Promise<{ days: number; byShop: Map<string, number> }> {
  const [days, by] = await Promise.all([returnDays(ctx), ctx.settings.get<unknown>(POS_SETTING_KEYS.returnDaysByShop)]);
  return { days, byShop: parseDaysMap(by) };
}

/** Kho quà KKM theo cửa hàng (NT-BH-028): Map mã cửa hàng → mã kho; cửa hàng chưa khai thì không có. */
export async function giftWarehouses(ctx: Pick<ActionContext, 'settings'>): Promise<Map<string, string>> {
  return parseWarehouseMap(await ctx.settings.get<unknown>(POS_SETTING_KEYS.giftWarehouses));
}

// [2026-11-29 02:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T1/T2: luật trả / đổi khác shop đọc ở BH17 (đóng góp)
/** Công tắc trả / đổi hàng khác shop + danh sách shop không nhận (NT-BH-070). Giá trị lạ → bật, danh sách trống (như NT-BH-030). */
export async function crossShopPolicy(ctx: Pick<ActionContext, 'settings'>): Promise<CrossShopPolicy> {
  const [on, off] = await Promise.all([
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnCrossShop),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.returnCrossShopOffShops),
  ]);
  return { enabled: typeof on === 'boolean' ? on : POS_SETTING_DEFAULTS.returnCrossShop, offShops: parseShopList(off) };
}

// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-113: bill máy bán — logo + website / Facebook chung (BH17); tên shop + SĐT mỗi shop khai ở máy bán (đóng góp)
/** Logo (URL http/https hoặc đường dẫn /…) + website / Facebook in trên bill. Giá trị lạ / trống → ''. */
export async function receiptSettings(ctx: Pick<ActionContext, 'settings'>): Promise<{ logoUrl: string; website: string }> {
  const [logo, web] = await Promise.all([
    ctx.settings.get<unknown>(POS_SETTING_KEYS.receiptLogoUrl),
    ctx.settings.get<unknown>(POS_SETTING_KEYS.receiptWebsite),
  ]);
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const url = text(logo, 500);
  return { logoUrl: /^(https?:\/\/|\/)\S+$/i.test(url) ? url : '', website: text(web, 200) };
}

/** NT-BH-115: mốc % thời hạn còn lại (1–99, mặc định 30); giá trị lạ → 30. */
export async function expiryPushPct(ctx: Pick<ActionContext, 'settings'>): Promise<number> {
  return int(await ctx.settings.get<unknown>(POS_SETTING_KEYS.expiryPushPct), 30, 1, 99);
}

// [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: đọc số ngày dự trữ điều chuyển (đóng góp)
/** NT-BH-116: số ngày dự trữ khi gợi ý điều chuyển (0–30, mặc định 5); giá trị lạ → 5. */
export async function transferReserveDays(ctx: Pick<ActionContext, 'settings'>): Promise<number> {
  return int(await ctx.settings.get<unknown>(POS_SETTING_KEYS.transferReserveDays), 5, 0, 30);
}

/** NT-BH-109: cổng đơn online (màn shop + khoá bot + đơn máy bán mang onlineOrderId) chỉ chạy khi BH17 bật "Đơn online". Đọc ngoài giao dịch module. */
// [2026-12-11 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: khoá công tắc hoá đơn chờ phát hành (đóng góp)
export async function requireInvoiceHold(ctx: Pick<ActionContext, 'settings'>): Promise<void> {
  if ((await ctx.settings.get<unknown>(POS_SETTING_KEYS.featureInvoiceHold)) !== true) {
    throw Errors.forbidden('Tính năng Hoá đơn POS chờ kế toán phát hành đang tắt (BH17 Cài đặt bán hàng, khối Tính năng máy bán) (POS_EINVOICE_HOLD_OFF)');
  }
}

export async function requireOnlineOrders(ctx: Pick<ActionContext, 'settings'>): Promise<void> {
  if ((await ctx.settings.get<unknown>(POS_SETTING_KEYS.featureOnlineOrders)) !== true) {
    throw Errors.forbidden('Tính năng Đơn online đang tắt (BH17 Cài đặt bán hàng, khối Tính năng máy bán) (POS_ONLINE_OFF)');
  }
}
