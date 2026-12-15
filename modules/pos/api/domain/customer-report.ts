/**
 * Báo cáo khách hàng (phiếu NT-BH-034 §2 B; ERP Report e, Report g) — hàm thuần, không đọc CSDL. Gộp từng lần mua (đơn máy bán, phiếu bán
 * BH10) và lần trả thành dòng khách × kỳ × cửa hàng: số đơn, tiền hàng, giảm giá, thực trả, trả hàng, voucher, điểm tích / đổi, quà (số lượng,
 * giá trị theo giá bán). Tiền gồm thuế, cộng bằng roundMoney (đồng). Báo cáo nội bộ: không lên sổ.
 */
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: gộp báo cáo khách hàng (đơn máy bán + phiếu BH10, voucher, điểm, quà) (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

export type PurchaseLine = {
  sku: string; name: string; unit: string; qty: number; unitPrice: number; discount: number; amount: number; isGift: boolean; promo: string | null;
  /** Giá trị quà theo giá bán (chỉ dòng quà; null = chưa có giá bán). */
  giftValue?: number | null;
  /** NT-BH-071 KH1: loại quà (chỉ dòng quà) — promo quà khuyến mại / points quà đổi điểm / zero hàng 0đ khác (bill Z, nội bộ). */
  giftKind?: GiftKind;
};
export type PurchaseVoucher = { code: string; campaignName: string; amount: number };
export type Purchase = {
  source: 'pos' | 'phieu-ban'; kind: 'sale' | 'return'; refId: string; refCode: string; date: string; branchCode: string; channel: string;
  customerCode: string; customerName: string; phone: string;
  /** Tiền hàng trước giảm (dòng không phải quà), gồm thuế. */
  goods: number;
  /** Giảm giá (khuyến mại, voucher TGS, giảm tay) = tiền hàng − thành tiền dòng hàng. */
  discount: number;
  /** Thực trả của lần mua (khách phải trả, gồm thuế); lần trả = 0. */
  total: number;
  /** Tiền trả hàng (lần trả); lần mua = 0. */
  returns: number;
  originalCode?: string | null;
  vouchers: PurchaseVoucher[];
  pointsEarned: number;
  pointsRedeemed: number;
  lines: PurchaseLine[];
  /** NT-BH-071 NK3: hạng của khách lúc mua (đơn máy bán: hạng ghi trên đơn; còn lại: hạng hiện tại); '' = không có. */
  tier?: string;
  /** NT-BH-071: khuyến mại + voucher của lần mua theo cách tính của BH22 (lọc BH22 theo khách ra cùng số). */
  channelDiscount?: number;
  /** NT-BH-071 KH3: voucher đổi điểm đã dùng ở đơn máy bán (gộp vào `vouchers` sau khi đọc module Voucher). */
  pointVouchers?: PurchaseVoucher[];
};

export const RETAIL_NAME = 'Khách lẻ';

/** Dòng 0đ (quà theo chương trình, quà đổi điểm, hàng bill Z 0đ) tính là quà. */
export const isGiftLine = (l: { isGift?: boolean; amount: number; qty: number; unitPrice: number }) => Boolean(l.isGift) || (l.amount === 0 && l.unitPrice * l.qty === 0);

/** Gắn giá trị quà theo giá bán (`priceOf(sku, ĐVT)` gồm thuế; không có giá → đơn giá trên dòng nếu > 0, không thì null). */
export function withGiftValues(lines: PurchaseLine[], priceOf: (sku: string, unit: string) => number | null): PurchaseLine[] {
  return lines.map((l) => {
    if (!l.isGift) return l;
    const p = priceOf(l.sku, l.unit) ?? (l.unitPrice > 0 ? l.unitPrice : null);
    return { ...l, giftValue: p === null ? null : roundMoney(p * l.qty) };
  });
}

export type CustomerRow = {
  customerCode: string; customerName: string; phone: string; branchCode: string; period: string;
  orders: number; posOrders: number; phieuBanDocs: number; goods: number; discount: number; net: number; returns: number; netAfterReturns: number;
  voucherCount: number; voucherAmount: number; pointsEarned: number; pointsRedeemed: number; giftQty: number; giftValue: number;
  /** Mọi cửa hàng khách đã mua trong kỳ báo cáo (không chỉ cửa hàng của dòng). */
  shops: string;
  /** NT-BH-071 KH1: quà tách 3 loại (SL, giá trị theo giá bán). */
  giftPromoQty: number; giftPromoValue: number; giftPointsQty: number; giftPointsValue: number; giftZeroQty: number; giftZeroValue: number;
};

const add = (a: number, b: number) => roundMoney(a + b);
const addQty = (a: number, b: number) => Math.round((a + b) * 10_000) / 10_000;

/** Kỳ của một lần mua: cả khoảng (`from..to`) hoặc theo tháng (YYYY-MM). */
export const periodOf = (date: string, by: 'range' | 'month', range: { from: string; to: string }) => (by === 'month' ? date.slice(0, 7) : `${range.from}..${range.to}`);

/** Gộp lần mua / trả thành dòng khách × kỳ × cửa hàng, xếp theo thực trả giảm dần rồi tên khách. */
export function customerReport(list: readonly Purchase[], opt: { groupBy: 'range' | 'month'; from: string; to: string; byBranch?: boolean }): CustomerRow[] {
  const rows = new Map<string, CustomerRow>();
  const shops = new Map<string, Set<string>>();
  // NT-BH-071 A6: byBranch = false → một dòng mỗi khách × kỳ (cửa hàng để trống).
  const byBranch = opt.byBranch !== false;
  for (const p of list) {
    const key = `${p.customerCode}|${periodOf(p.date, opt.groupBy, opt)}|${byBranch ? p.branchCode : ''}`;
    let r = rows.get(key);
    if (!r) {
      r = {
        customerCode: p.customerCode, customerName: p.customerName || (p.customerCode ? '' : RETAIL_NAME), phone: p.phone, branchCode: byBranch ? p.branchCode : '',
        period: periodOf(p.date, opt.groupBy, opt), orders: 0, posOrders: 0, phieuBanDocs: 0, goods: 0, discount: 0, net: 0, returns: 0, netAfterReturns: 0,
        voucherCount: 0, voucherAmount: 0, pointsEarned: 0, pointsRedeemed: 0, giftQty: 0, giftValue: 0, shops: '',
        giftPromoQty: 0, giftPromoValue: 0, giftPointsQty: 0, giftPointsValue: 0, giftZeroQty: 0, giftZeroValue: 0,
      };
      rows.set(key, r);
    }
    if (!r.customerName && p.customerName) r.customerName = p.customerName;
    if (!r.phone && p.phone) r.phone = p.phone;
    if (p.kind === 'sale') {
      r.orders += 1;
      if (p.source === 'pos') r.posOrders += 1; else r.phieuBanDocs += 1;
      r.goods = add(r.goods, p.goods);
      r.discount = add(r.discount, p.discount);
      r.net = add(r.net, p.total);
      const s = shops.get(p.customerCode) ?? new Set<string>();
      s.add(p.branchCode);
      shops.set(p.customerCode, s);
    } else {
      r.returns = add(r.returns, p.returns);
    }
    r.voucherCount += p.vouchers.length;
    r.voucherAmount = add(r.voucherAmount, p.vouchers.reduce((t, v) => add(t, v.amount), 0));
    r.pointsEarned = addQty(r.pointsEarned, p.pointsEarned);
    r.pointsRedeemed = addQty(r.pointsRedeemed, p.pointsRedeemed);
    if (p.kind === 'sale') {
      for (const l of p.lines) {
        if (!l.isGift) continue;
        r.giftQty = addQty(r.giftQty, l.qty);
        r.giftValue = add(r.giftValue, l.giftValue ?? 0);
        const k = l.giftKind ?? 'zero';
        if (k === 'promo') { r.giftPromoQty = addQty(r.giftPromoQty, l.qty); r.giftPromoValue = add(r.giftPromoValue, l.giftValue ?? 0); }
        else if (k === 'points') { r.giftPointsQty = addQty(r.giftPointsQty, l.qty); r.giftPointsValue = add(r.giftPointsValue, l.giftValue ?? 0); }
        else { r.giftZeroQty = addQty(r.giftZeroQty, l.qty); r.giftZeroValue = add(r.giftZeroValue, l.giftValue ?? 0); }
      }
    }
    r.netAfterReturns = roundMoney(r.net - r.returns);
  }
  const out = [...rows.values()].map((r) => ({ ...r, shops: [...(shops.get(r.customerCode) ?? [])].sort().join(', ') }));
  return out.sort((a, b) => b.net - a.net || a.customerName.localeCompare(b.customerName, 'vi') || a.branchCode.localeCompare(b.branchCode) || a.period.localeCompare(b.period));
}

/** Tổng cả báo cáo (dòng tổng của màn). */
export function customerTotals(rows: readonly CustomerRow[]) {
  const t = { customers: new Set(rows.map((r) => r.customerCode)).size, orders: 0, goods: 0, discount: 0, net: 0, returns: 0, netAfterReturns: 0, voucherAmount: 0, pointsEarned: 0, pointsRedeemed: 0, giftQty: 0, giftValue: 0,
    giftPromoQty: 0, giftPromoValue: 0, giftPointsQty: 0, giftPointsValue: 0, giftZeroQty: 0, giftZeroValue: 0 };
  for (const r of rows) {
    t.orders += r.orders;
    t.goods = add(t.goods, r.goods); t.discount = add(t.discount, r.discount); t.net = add(t.net, r.net); t.returns = add(t.returns, r.returns);
    t.netAfterReturns = add(t.netAfterReturns, r.netAfterReturns); t.voucherAmount = add(t.voucherAmount, r.voucherAmount);
    t.pointsEarned = addQty(t.pointsEarned, r.pointsEarned); t.pointsRedeemed = addQty(t.pointsRedeemed, r.pointsRedeemed);
    t.giftQty = addQty(t.giftQty, r.giftQty); t.giftValue = add(t.giftValue, r.giftValue);
    t.giftPromoQty = addQty(t.giftPromoQty, r.giftPromoQty); t.giftPromoValue = add(t.giftPromoValue, r.giftPromoValue);
    t.giftPointsQty = addQty(t.giftPointsQty, r.giftPointsQty); t.giftPointsValue = add(t.giftPointsValue, r.giftPointsValue);
    t.giftZeroQty = addQty(t.giftZeroQty, r.giftZeroQty); t.giftZeroValue = add(t.giftZeroValue, r.giftZeroValue);
  }
  return t;
}

// [2026-11-29 11:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: báo cáo khách tổng hợp — loại quà, khách mới / cũ, voucher 4 cột, điểm cuối kỳ, nơi / kênh mua nhiều nhất, lọc nhóm / loại khách, khách × mặt hàng (đóng góp)
// ── NT-BH-071 (đề xuất 102 đợt 1: KH1–KH6, NK1–NK4) ──────────────────────────────────────────────────────────────────────────────

/** KH1: loại quà — promo (dòng quà có chương trình), points (quà đổi điểm, giftKey `lp:…`), zero (dòng 0đ khác: bill Z, hàng nội bộ). */
export type GiftKind = 'promo' | 'points' | 'zero';
export const giftKindOf = (l: { promo: string | null; giftKey?: string | null }): GiftKind =>
  (l.giftKey?.startsWith('lp:') ? 'points' : l.promo ? 'promo' : 'zero');

export type CustomerType = 'personal' | 'business';
/** NK1: cá nhân / doanh nghiệp theo ô Loại khách của hồ sơ; ô trống → có MST là doanh nghiệp. */
export const customerTypeOf = (p: { customerType?: string | null; taxCode?: string | null }): CustomerType =>
  (p.customerType === 'business' || p.customerType === 'personal' ? p.customerType : (p.taxCode ?? '').trim() ? 'business' : 'personal');

/** Một mã voucher của khách (module Voucher hoặc voucher đổi điểm). Ngày dạng YYYY-MM-DD (giờ Việt Nam); value = mệnh giá / trần giảm (0 = không rõ). */
export type VoucherFact = { code: string; source: 'voucher' | 'loyalty'; issuedOn: string; expiresOn: string | null; usedOn: string | null; closedOn: string | null; value: number };

/** Thông tin mức khách (không theo bộ lọc cửa hàng / kênh). */
export type CustomerInfo = {
  name: string; groupCode: string; customerType: CustomerType;
  /** KH2: lần mua đầu / gần nhất (tới hết kỳ) trên toàn hệ thống. */
  firstDate: string | null; lastDate: string | null;
  tierEnd: string; tierNow: string; pointsEnd: number | null; vouchers: VoucherFact[];
};

const DAY = 86_400_000;
const shiftDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Khoảng ngày của kỳ một dòng: cả khoảng = from..to; theo tháng = tháng đó, cắt trong from..to. */
export function periodRange(period: string, range: { from: string; to: string }): { from: string; to: string } {
  if (!/^\d{4}-\d{2}$/.test(period)) return range;
  const start = `${period}-01`;
  const end = shiftDay(`${shiftDay(`${period}-28`, 4).slice(0, 7)}-01`, -1);
  return { from: start < range.from ? range.from : start, to: end > range.to ? range.to : end };
}

/** KH2: khách mới trong kỳ = lần mua đầu tiên trên toàn hệ thống rơi vào kỳ. */
export const isNewIn = (firstDate: string | null, r: { from: string; to: string }) => firstDate !== null && firstDate >= r.from && firstDate <= r.to;

/**
 * KH3: voucher của khách tính tới ngày chốt `asOf` (= cuối kỳ, kỳ chưa hết thì hôm nay):
 * - Được phát: phát trong from..asOf;
 * - Còn hạn chưa dùng: đã phát, chưa dùng / thu hồi tới asOf, hạn trống hoặc ≥ asOf (`nextExpiry` = hạn gần nhất trong số này);
 * - Hết hạn chưa dùng: hạn rơi vào from..asOf−1, chưa dùng / thu hồi trước hạn.
 */
export function voucherStats(list: readonly VoucherFact[], from: string, asOf: string) {
  const s = { issued: 0, issuedValue: 0, active: 0, activeValue: 0, expired: 0, expiredValue: 0, nextExpiry: null as string | null };
  for (const v of list) {
    if (v.issuedOn > asOf) continue;
    const doneBy = (d: string) => (v.usedOn !== null && v.usedOn <= d) || (v.closedOn !== null && v.closedOn <= d);
    if (v.issuedOn >= from) { s.issued += 1; s.issuedValue = add(s.issuedValue, v.value); }
    if (!doneBy(asOf) && (v.expiresOn === null || v.expiresOn >= asOf)) {
      s.active += 1; s.activeValue = add(s.activeValue, v.value);
      if (v.expiresOn && (!s.nextExpiry || v.expiresOn < s.nextExpiry)) s.nextExpiry = v.expiresOn;
    } else if (v.expiresOn !== null && v.expiresOn >= from && v.expiresOn < asOf && !doneBy(v.expiresOn)) {
      s.expired += 1; s.expiredValue = add(s.expiredValue, v.value);
    }
  }
  return s;
}

/** Lọc theo nhóm / loại khách (NK1, NK3, NK4) — xét từng lần mua; khách vãng lai (không chọn khách) chỉ qua được lọc "Vãng lai". */
export type CustomerQuery = {
  /** Mã nhóm DM08; '-' = chưa phân nhóm. */
  groups?: string[]; member?: 'member' | 'guest'; ctype?: CustomerType; newOld?: 'new' | 'old';
  /** Hạng lúc mua (tên hạng, không phân biệt hoa thường / dấu). */
  tiers?: string[];
  /** Tìm khách: tên / SĐT / mã. */
  q?: string;
};

export const hasCustomerQuery = (f: CustomerQuery) => Boolean(f.groups?.length || f.member || f.ctype || f.newOld || f.tiers?.length || f.q);

export function purchaseMatches(p: Purchase, info: CustomerInfo | undefined, f: CustomerQuery, opt: { groupBy: 'range' | 'month'; from: string; to: string }): boolean {
  const guest = !p.customerCode;
  if (f.member && (f.member === 'guest') !== guest) return false;
  if (guest) return !(f.groups?.length || f.ctype || f.newOld || f.tiers?.length || f.q);
  if (f.groups?.length) {
    const g = info?.groupCode ?? '';
    if (!f.groups.some((x) => (x === '-' ? !g : x.toUpperCase() === g.toUpperCase()))) return false;
  }
  if (f.ctype && (info?.customerType ?? 'personal') !== f.ctype) return false;
  if (f.newOld) {
    const isNew = isNewIn(info?.firstDate ?? null, periodRange(periodOf(p.date, opt.groupBy, opt), opt));
    if (isNew !== (f.newOld === 'new')) return false;
  }
  if (f.tiers?.length) {
    const t = fold(p.tier ?? '');
    if (!t || !f.tiers.some((x) => fold(x) === t)) return false;
  }
  if (f.q) {
    const hay = fold(`${p.customerCode} ${p.phone} ${p.customerName} ${info?.name ?? ''}`);
    if (!fold(f.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}

export type CustomerExtra = {
  /** NK1: thành viên (có chọn khách) / vãng lai. */
  customerKind: 'member' | 'guest'; groupCode: string; customerType: CustomerType | '';
  /** KH2: 'Mới' / 'Cũ' theo kỳ của dòng ('' với khách vãng lai). */
  newOld: '' | 'Mới' | 'Cũ'; /** Mã đi kèm newOld: phép đếm dùng cờ này. */ isNew: boolean; firstPurchase: string | null; lastPurchase: string | null; daysSinceLast: number | null;
  /** Thực trả ÷ số đơn của dòng. */
  avgOrder: number;
  tierEnd: string; pointsEnd: number | null;
  vouchersIssued: number; vouchersIssuedValue: number; vouchersActive: number; vouchersActiveValue: number; vouchersExpired: number; vouchersExpiredValue: number;
  voucherNextExpiry: string | null;
  /** KH4: tên (mã) các cửa hàng đã mua; cửa hàng / kênh mua nhiều nhất "Tên (n đơn)". */
  shopNames: string; topShop: string; topChannel: string;
};

type Tally = Map<string, { n: number; net: number }>;
const tally = (m: Tally, k: string, net: number) => { const x = m.get(k) ?? { n: 0, net: 0 }; x.n += 1; x.net = add(x.net, net); m.set(k, x); };
/** Nhiều đơn nhất; hoà → thực trả lớn hơn; hoà → mã nhỏ hơn. */
const topOf = (m: Tally | undefined) => [...(m ?? new Map<string, { n: number; net: number }>()).entries()]
  .sort((a, b) => b[1].n - a[1].n || b[1].net - a[1].net || a[0].localeCompare(b[0]))[0] ?? null;

/**
 * Gắn cột mức khách vào dòng báo cáo (KH2–KH4, A4). `purchases` = các lần mua đã qua bộ lọc (để tính cửa hàng / kênh nhiều nhất trong kỳ);
 * `info` = thông tin mức khách theo mã khách; `asOf` = ngày chốt (cuối kỳ, kỳ chưa hết thì hôm nay).
 */
export function decorateRows(
  rows: readonly CustomerRow[], purchases: readonly Purchase[], info: ReadonlyMap<string, CustomerInfo>,
  names: { branches: ReadonlyMap<string, string>; channels: ReadonlyMap<string, string> },
  opt: { groupBy: 'range' | 'month'; from: string; to: string; asOf: string },
): (CustomerRow & CustomerExtra)[] {
  const shops = new Map<string, Tally>();
  const chans = new Map<string, Tally>();
  for (const p of purchases) {
    if (p.kind !== 'sale') continue;
    if (!shops.has(p.customerCode)) { shops.set(p.customerCode, new Map()); chans.set(p.customerCode, new Map()); }
    tally(shops.get(p.customerCode)!, p.branchCode, p.total);
    tally(chans.get(p.customerCode)!, p.channel, p.total);
  }
  const bName = (c: string) => names.branches.get(c) || c;
  const cName = (c: string) => names.channels.get(c) || c;
  return rows.map((r) => {
    const guest = !r.customerCode;
    const ci = guest ? undefined : info.get(r.customerCode);
    const v = voucherStats(ci?.vouchers ?? [], opt.from, opt.asOf);
    const ts = topOf(shops.get(r.customerCode));
    const tc = topOf(chans.get(r.customerCode));
    const last = ci?.lastDate ?? null;
    // [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: đếm khách mới bằng cờ, không bằng chữ
    const isNew = !guest && isNewIn(ci?.firstDate ?? null, periodRange(r.period, opt));
    return {
      ...r,
      customerKind: guest ? 'guest' : 'member', groupCode: ci?.groupCode ?? '', customerType: guest ? '' : (ci?.customerType ?? 'personal'),
      newOld: guest ? '' : isNew ? 'Mới' : 'Cũ', isNew,
      firstPurchase: ci?.firstDate ?? null, lastPurchase: last, daysSinceLast: guest || !last ? null : Math.max(0, daysBetween(last, opt.asOf)),
      avgOrder: r.orders ? roundMoney(r.net / r.orders) : 0,
      tierEnd: ci?.tierEnd ?? '', pointsEnd: ci?.pointsEnd ?? null,
      vouchersIssued: v.issued, vouchersIssuedValue: v.issuedValue, vouchersActive: v.active, vouchersActiveValue: v.activeValue,
      vouchersExpired: v.expired, vouchersExpiredValue: v.expiredValue, voucherNextExpiry: v.nextExpiry,
      shopNames: [...(shops.get(r.customerCode)?.keys() ?? [])].sort().map((c) => (bName(c) === c ? c : `${bName(c)} (${c})`)).join(', '),
      topShop: ts ? `${bName(ts[0])} (${ts[1].n} đơn)` : '', topChannel: tc ? `${cName(tc[0])} (${tc[1].n} đơn)` : '',
    };
  });
}

/** Lọc mức dòng: số ngày chưa mua ≥ N; còn voucher hết hạn trong N ngày tính từ ngày chốt. */
export function filterRows<R extends CustomerExtra>(rows: readonly R[], f: { minDaysSince?: number; voucherExpiringDays?: number }, asOf: string): R[] {
  return rows.filter((r) => {
    if (f.minDaysSince !== undefined && (r.daysSinceLast === null || r.daysSinceLast < f.minDaysSince)) return false;
    if (f.voucherExpiringDays !== undefined && (!r.voucherNextExpiry || r.voucherNextExpiry > shiftDay(asOf, f.voucherExpiringDays))) return false;
    return true;
  });
}

/** Số mức khách cho thẻ số: khách mới / cũ (không trùng), voucher được phát / còn hạn / hết hạn (mỗi khách một lần). */
export function customerExtraTotals(rows: readonly (CustomerRow & CustomerExtra)[]) {
  const seen = new Set<string>();
  const newSeen = new Set<string>();
  const t = { newCustomers: 0, oldCustomers: 0, vouchersIssued: 0, vouchersIssuedValue: 0, vouchersActive: 0, vouchersActiveValue: 0, vouchersExpired: 0, vouchersExpiredValue: 0 };
  for (const r of rows) {
    if (!r.customerCode) continue;
    if (r.isNew) newSeen.add(r.customerCode);
    if (seen.has(r.customerCode)) continue;
    seen.add(r.customerCode);
    t.vouchersIssued += r.vouchersIssued; t.vouchersIssuedValue = add(t.vouchersIssuedValue, r.vouchersIssuedValue);
    t.vouchersActive += r.vouchersActive; t.vouchersActiveValue = add(t.vouchersActiveValue, r.vouchersActiveValue);
    t.vouchersExpired += r.vouchersExpired; t.vouchersExpiredValue = add(t.vouchersExpiredValue, r.vouchersExpiredValue);
  }
  t.newCustomers = newSeen.size;
  t.oldCustomers = seen.size - newSeen.size;
  return t;
}

/** KH6: một dòng khách × mặt hàng × ĐVT. Đơn giá dòng = thành tiền dòng ÷ SL (gồm thuế, sau giảm). */
export type CustomerItemRow = {
  customerCode: string; customerName: string; phone: string; sku: string; name: string; unit: string;
  qty: number; goods: number; discount: number; amount: number; avgPrice: number; minPrice: number; maxPrice: number;
  times: number; lastDate: string; shops: string;
};

/** Gộp dòng hàng có tiền (không quà) của các lần mua thành khách × mặt hàng; xếp thành tiền giảm dần. Chưa trừ hàng trả. */
export function customerItems(list: readonly Purchase[]): CustomerItemRow[] {
  const rows = new Map<string, CustomerItemRow & { refs: Set<string>; shopSet: Set<string> }>();
  for (const p of list) {
    if (p.kind !== 'sale') continue;
    for (const l of p.lines) {
      if (l.isGift || !(l.qty > 0)) continue;
      const key = `${p.customerCode}|${l.sku}|${l.unit}`;
      let r = rows.get(key);
      if (!r) {
        r = {
          customerCode: p.customerCode, customerName: p.customerName || (p.customerCode ? '' : RETAIL_NAME), phone: p.phone, sku: l.sku, name: l.name, unit: l.unit,
          qty: 0, goods: 0, discount: 0, amount: 0, avgPrice: 0, minPrice: Number.POSITIVE_INFINITY, maxPrice: 0, times: 0, lastDate: '', shops: '', refs: new Set(), shopSet: new Set(),
        };
        rows.set(key, r);
      }
      if (!r.customerName && p.customerName) r.customerName = p.customerName;
      if (!r.phone && p.phone) r.phone = p.phone;
      const price = roundMoney(l.amount / l.qty);
      r.qty = addQty(r.qty, l.qty);
      r.goods = add(r.goods, roundMoney(l.unitPrice * l.qty));
      r.discount = add(r.discount, l.discount);
      r.amount = add(r.amount, l.amount);
      r.minPrice = Math.min(r.minPrice, price);
      r.maxPrice = Math.max(r.maxPrice, price);
      r.refs.add(`${p.source}:${p.refId}`);
      r.shopSet.add(p.branchCode);
      if (p.date > r.lastDate) r.lastDate = p.date;
    }
  }
  return [...rows.values()].map(({ refs, shopSet, ...r }) => ({
    ...r, avgPrice: r.qty ? roundMoney(r.amount / r.qty) : 0, minPrice: Number.isFinite(r.minPrice) ? r.minPrice : 0, times: refs.size, shops: [...shopSet].sort().join(', '),
  })).sort((a, b) => b.amount - a.amount || a.customerName.localeCompare(b.customerName, 'vi') || a.sku.localeCompare(b.sku));
}
