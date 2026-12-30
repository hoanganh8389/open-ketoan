// @bizcity-layer P module-sdk
// [2026-12-11 08:26 PM Johnny Chu - Chu Hoàng Anh] SIG-1-KY — chữ ký kiến trúc (R-SIG-1, SC-SIG-1); tệp do người đóng góp viết, chủ dự án ký nhận vào framework 11/12
// [2026-12-12 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-121: tham số tuỳ chọn `zGifts` (mã quà tách sang bill Z, không lên hoá đơn) — không đổi cách tính; sửa tệp có chữ ký kiến trúc: Võ Hoàng đóng dấu giao quyền (đóng góp)
// [2026-12-15 12:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: tham số tuỳ chọn `noVatGifts` / `noVatItems` (ô Xuất VAT bỏ tích trên dòng quà / dòng mặt hàng của chính sách bán) — không đổi cách tính; `zGifts` cũ đọc như quà bỏ tích (đóng góp)
// [2026-11-25 10:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-040 §2: ba khuôn khuyến mại @2 — giá riêng từng dòng, mua nhiều mã / quà lựa chọn, quà nhân bội số; phạm vi nhóm / nhãn (đóng góp)
/**
 * KHUYẾN MẠI @2 (phiếu NT-BH-040) — ba Rule Contract nội tuyến, phiên bản mới cạnh `@1` (khuôn `@1` giữ nguyên, chương trình cũ không chuyển):
 *   - `sale.promo.price_lines@2`  (K1): một chương trình nhiều mã, mỗi mã một cách giảm / một bảng bậc riêng;
 *   - `sale.promo.buy_x_get_y@2`  (K2a, K2b): mua nhiều mã (`any` gộp số lượng / `all` đủ từng mã), quà lựa chọn (`choose` trong `options`);
 *   - `sale.promo.order_gift@2`   (K4): quà theo tổng đơn, `multiply` nhân bội số ngưỡng, kẹp `maxTimes`.
 *
 * Quy ước như `@1` (sale-promo.ts): số lượng theo đơn vị nhỏ nhất; so theo `itemId` nếu có, không thì `sku`; tiền làm tròn đồng; `explain` tiếng Việt;
 * khối chung (thời gian, ưu tiên, áp riêng, điều kiện, trần NĐ81); `context.lenient` (cửa nạp tính lại) — thiếu dữ liệu thì `indeterminate`.
 *
 * Phạm vi (K3) `scope { skus?, groupCodes?, brandCodes? }`: dòng thuộc phạm vi khi mã nằm trong `skus`, HOẶC khớp mọi chiều nhóm / nhãn đã khai
 * (nhóm: một trong `groupCodes` nằm trong nhóm của dòng kể cả nhóm cha; nhãn: `brandCode` của dòng nằm trong `brandCodes`). Phạm vi trống = mọi dòng.
 * Khuôn thuần: nhóm / nhãn của dòng do BỘ TÍNH điền trước khi gọi (`lines[].groupCodes` = nhóm của mặt hàng + các nhóm cha, `lines[].brandCode`),
 * tra ở danh mục `bizcity_read.products`; nguồn bán không phải gửi. Trường vắng (undefined) = chưa biết → không đoán (chặn, hoặc `indeterminate` ở cửa nạp).
 *
 * Quà lựa chọn: `context.giftChoice` = các mã quà người bán đã chọn CHO CHƯƠNG TRÌNH NÀY (bộ tính lấy từ `giftChoice[policyKey]` của yêu cầu).
 * Chưa chọn / chọn sai → `pendingChoice` (các món được chọn, số món phải chọn) để máy bán hiện hộp "Chọn quà tặng"; `gifts` rỗng.
 */
import { z } from 'zod';
import { conditionsBlock, distribute, promoAccounts, promoConditions, requireCustomer, type PromoContext, type PromoDiscount } from './sale-promo.js';
import type { RuleContract, Treatment } from './types.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const sku = z.string().trim().min(1).max(64);
const code = z.string().trim().min(1).max(64);
const money = z.number().finite().min(0);
const pos = z.number().finite().positive();
const itemId = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, 'itemId không đúng khuôn');

const common = {
  validFrom: day.optional(),
  validTo: day.optional(),
  priority: z.number().int().min(-1000).max(1000).default(0),
  exclusive: z.boolean().default(false),
  conditions: promoConditions.optional(),
  legalCapPct: z.number().min(0).max(100).nullable().default(50),
  // [2026-12-12 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-121: mã quà tách sang bill Z (chỉ QUÀ — hàng bán luôn lên thuế); khuôn không đọc, bộ tính gắn cờ `z` cho quà (đóng góp)
  /** Mã quà tách sang bill Z (không xuất hoá đơn). Vắng / rỗng = quà lên hoá đơn như thường. */
  zGifts: z.array(sku).max(50).optional(),
  /** NT-BH-124: mã quà bỏ tích Xuất VAT (không hoá đơn). Vắng = mọi quà có Xuất VAT. */
  noVatGifts: z.array(sku).max(200).optional(),
  /** NT-BH-124: mã hàng (hàng mua / được giảm) bỏ tích Xuất VAT. Vắng = có Xuất VAT. */
  noVatItems: z.array(sku).max(200).optional(),
  /** NT-BH-133: trường khách bắt buộc khi đơn được áp chương trình — khuôn không đọc. Vắng = không bắt buộc. */
  requireCustomer: requireCustomer.optional(),
  /** NT-BH-133: hạch toán thủ công — TK giảm giá / TK giá vốn quà. Vắng = theo Quy tắc hạch toán. */
  accounts: promoAccounts.optional(),
};

export const promoScope = z.object({
  skus: z.array(sku).max(500).optional(),
  groupCodes: z.array(code).max(200).optional(),
  brandCodes: z.array(code).max(200).optional(),
}).strict();
export type PromoScope = z.infer<typeof promoScope>;

/** Dòng giỏ của khuôn @2: như @1, thêm nhóm / nhãn do bộ tính tra danh mục điền. */
export interface PromoLineV2 {
  lineKey: string; sku: string; qty: number; itemId?: string; price?: number;
  /** Nhóm của mặt hàng + các nhóm cha; [] = không có nhóm; vắng = chưa biết. */
  groupCodes?: string[];
  /** Nhãn của mặt hàng; null = không có nhãn; vắng = chưa biết. */
  brandCode?: string | null;
  // [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: lô dự kiến xuất của dòng (bộ tính dự phân lô hạn gần trước — đúng thứ tự Kernel tự
  // chọn khi phiếu không ghi lô); chỉ điền khi có chương trình lọc lô / HSD (đóng góp)
  /** Lô dự kiến xuất (hạn gần trước), tổng = qty; lô trống (lotNo '') = phần thiếu tồn lô; vắng = chưa biết. */
  lots?: LotPart[];
}
/** Một phần số lượng của dòng thuộc một lô. `expDate` YYYY-MM-DD hoặc null (lô không HSD). */
export interface LotPart { lotNo: string; expDate: string | null; qty: number }
/** Tiền giảm theo dòng; dòng giảm theo lô / HSD mang các phần lô được giảm (phiếu bán ghi lô để kho xuất đúng lô đã giảm). */
export type PromoDiscountV2 = PromoDiscount & { lots?: LotPart[] };
export interface PromoContextV2 extends PromoContext {
  /** Mã quà đã chọn cho chương trình này (buy_x_get_y@2). */
  giftChoice?: string[];
  /** NT-BH-144 (B3): tên + ĐVT gốc của mã trong danh mục — bộ tính điền cho combo@2 để in lý do "Thiếu 0,02 kg Thịt ba chỉ". Vắng = in mã. */
  itemNames?: Record<string, { name: string; unit?: string }>;
}
export interface PromoInputV2 { lines: PromoLineV2[]; context?: PromoContextV2 }
export interface GiftOut { sku: string; itemId?: string; qty: number }
export interface PendingChoice {
  /** Số món phải chọn. */
  choose: number;
  /** Số lần đủ điều kiện. */
  times: number;
  /** Các món được chọn, số lượng nếu chọn món đó. */
  options: GiftOut[];
  /** Lý do lựa chọn đang gửi không dùng được (chọn thiếu / thừa / sai món). */
  problem?: string;
}
export interface PromoOutputV2 {
  discounts: PromoDiscountV2[];
  gifts: GiftOut[];
  total: number;
  touched: string[];
  noPrice: string[];
  blocked?: string;
  indeterminate?: true;
  pendingChoice?: PendingChoice;
  /** Khuôn tự kẹp trần NĐ81 (combo@2: theo cả bộ) — Core không kẹp thêm theo dòng. */
  selfCapped?: true;
  detail?: Record<string, unknown>;
}

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
const EPS = 1e-9;
const okQty = (q: number) => Number.isFinite(q) && q > 0;
const hasPrice = (l: PromoLineV2) => l.price !== undefined && Number.isFinite(l.price) && l.price >= 0;
const vnd = (n: number) => n.toLocaleString('vi-VN');
const empty = (over: Partial<PromoOutputV2> = {}): PromoOutputV2 => ({ discounts: [], gifts: [], total: 0, touched: [], noPrice: [], ...over });
const matches = (t: { sku: string; itemId?: string }, l: { sku: string; itemId?: string }) => (t.itemId ? l.itemId === t.itemId : l.sku === t.sku);
const orderAmountOf = (lines: PromoLineV2[]): number | null => (lines.some((l) => !hasPrice(l)) ? null : lines.reduce((s, l) => s + Math.round(l.qty * l.price!), 0));

/**
 * Lọc dòng theo phạm vi. `unknown` = các dòng mà phạm vi cần nhóm / nhãn nhưng bộ tính chưa điền (không đoán).
 */
export function scopeLines(scope: PromoScope | undefined, lines: PromoLineV2[]): { lines: PromoLineV2[]; unknown: string[] } {
  const live = lines.filter((l) => okQty(l.qty));
  const skus = scope?.skus ?? [], groups = scope?.groupCodes ?? [], brands = scope?.brandCodes ?? [];
  if (!skus.length && !groups.length && !brands.length) return { lines: live, unknown: [] };
  const out: PromoLineV2[] = [];
  const unknown: string[] = [];
  for (const l of live) {
    if (skus.includes(l.sku)) { out.push(l); continue; }
    if (!groups.length && !brands.length) continue;
    if ((groups.length && l.groupCodes === undefined) || (brands.length && l.brandCode === undefined)) { unknown.push(l.lineKey); continue; }
    const g = !groups.length || (l.groupCodes ?? []).some((x) => groups.includes(x));
    const b = !brands.length || (l.brandCode != null && brands.includes(l.brandCode));
    if (g && b) out.push(l);
  }
  return { lines: out, unknown };
}
const unknownOut = (ctx: PromoContextV2 | undefined, unknown: string[]) => (ctx?.lenient
  ? empty({ indeterminate: true })
  : empty({ blocked: `phạm vi theo nhóm / nhãn — chưa biết nhóm / nhãn của ${unknown.length} dòng (bộ tính tra danh mục)`, detail: { unknown } }));

// ── a) Giá riêng từng dòng (K1) ─────────────────────────────────────────────────────────────────────────────────────
const way = { pct: z.number().positive().max(100).nullish(), amountPerUnit: pos.nullish(), unitPrice: money.nullish() };
// [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064 (CL-9): lọc lô / hạn dùng trên dòng giá — HSD còn ≤ N ngày (đẩy hàng cận date), tháng / năm
// HSD và lô cụ thể (plugin cũ: hsd_filter, loại 4 "Theo lô hàng"). Khai nhiều tiêu chí = phải khớp cả. Chỉ phần số lượng thuộc lô khớp được giảm (đóng góp)
export const lotFilter = z.object({
  /** HSD còn từ 0 tới N ngày kể từ ngày chứng từ (lô đã hết hạn không khớp). */
  expWithinDays: z.number().int().min(0).max(3650).optional(),
  /** Tháng HSD (YYYY-MM) — hsd_filter "Theo tháng/năm" cũ. */
  expMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'YYYY-MM').optional(),
  /** Năm HSD (YYYY) — hsd_filter "Theo năm" cũ. */
  expYear: z.string().regex(/^\d{4}$/, 'YYYY').optional(),
  /** Số lô cụ thể (loại 4 "Theo lô hàng" cũ). */
  lotNos: z.array(code).min(1).max(50).optional(),
}).strict().refine((f) => f.expWithinDays !== undefined || !!f.expMonth || !!f.expYear || !!f.lotNos?.length, 'Lọc lô / HSD phải có ít nhất một tiêu chí');
export type LotFilter = z.infer<typeof lotFilter>;
const dayNo = (d: string) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/** Lô có khớp bộ lọc không (lô trống / không HSD không khớp tiêu chí HSD). */
export function lotMatches(lot: LotPart, f: LotFilter, docDate: string | undefined): boolean {
  if (!lot.lotNo && !lot.expDate) return false;
  if (f.lotNos?.length && !f.lotNos.includes(lot.lotNo)) return false;
  if (f.expYear && lot.expDate?.slice(0, 4) !== f.expYear) return false;
  if (f.expMonth && lot.expDate?.slice(0, 7) !== f.expMonth) return false;
  if (f.expWithinDays !== undefined) {
    if (!lot.expDate || !docDate) return false;
    const left = dayNo(lot.expDate) - dayNo(docDate);
    if (left < 0 || left > f.expWithinDays) return false;
  }
  return true;
}
/** Phần của dòng thuộc lô khớp; `null` = chưa biết lô (bộ tính chưa dự phân lô). */
export function lotShare(l: PromoLineV2, f: LotFilter, docDate: string | undefined): { qty: number; lots: LotPart[] } | null {
  if (!l.lots) return null;
  const lots = l.lots.filter((x) => x.qty > 0 && lotMatches(x, f, docDate));
  return { qty: r4(Math.min(l.qty, lots.reduce((s, x) => s + x.qty, 0))), lots };
}

export const priceLinesParams = z.object({
  ...common,
  scope: promoScope.optional(),
  basis: z.enum(['qty', 'amount']).default('qty'),
  lines: z.array(z.object({
    sku, itemId: itemId.optional(), ...way,
    // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-16): "Tối đa (đ)" của plugin cũ — trần tiền giảm của cả mã trên một chứng từ, theo dòng / bậc (đóng góp)
    tiers: z.array(z.object({ min: pos, ...way, maxDiscount: money.optional() }).strict()).min(1).max(20).optional(),
    /** Số lượng tối đa được giảm trên một chứng từ (theo thứ tự dòng). */
    maxQty: pos.optional(),
    /** Trần tiền giảm của cả mã trên một chứng từ (không khai bậc, hoặc bậc không khai trần riêng). */
    maxDiscount: money.optional(),
    // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K7): khai theo đơn vị quy đổi (vd Thùng = 48): bậc số lượng, số lượng tối đa, giá / giảm
    // tiền mỗi cái tính theo đơn vị này; bộ tính quy về đơn vị nhỏ nhất (giỏ gửi theo đơn vị nhỏ nhất) (đóng góp)
    unit: z.object({ name: z.string().trim().min(1).max(32), ratio: pos }).strict().optional(),
    /** NT-BH-064: chỉ giảm phần số lượng thuộc lô khớp (lô dự kiến xuất của dòng). */
    lotFilter: lotFilter.optional(),
  }).strict()).min(1).max(500),
}).strict();
export type PriceLinesParams = z.infer<typeof priceLinesParams>;
type Way = { pct?: number | null; amountPerUnit?: number | null; unitPrice?: number | null };
const wayCount = (o: Way) => [o.pct, o.amountPerUnit, o.unitPrice].filter((x) => x !== null && x !== undefined).length;
const hasWay = (o: Way) => wayCount(o) > 0;
function discountOf(qty: number, price: number, w: Way): number {
  const g = Math.round(qty * price);
  const raw = w.pct != null ? Math.round((g * w.pct) / 100) : w.amountPerUnit != null ? Math.round(qty * w.amountPerUnit) : g - Math.round(qty * (w.unitPrice ?? 0));
  return Math.min(g, Math.max(0, raw));
}

export function evaluatePriceLines(p: PriceLinesParams, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const all = input.lines.filter((l) => okQty(l.qty));
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(all));
  if (blocked) return empty({ blocked });
  const sc = scopeLines(p.scope, input.lines);
  if (sc.unknown.length) return unknownOut(ctx, sc.unknown);
  const owner = new Map<string, number>(); // dòng giỏ → dòng chương trình đầu tiên khớp
  for (const l of sc.lines) { const i = p.lines.findIndex((e) => matches(e, l)); if (i >= 0) owner.set(l.lineKey, i); }
  const hit = sc.lines.filter((l) => owner.has(l.lineKey));
  if (!hit.length) return empty({ blocked: 'giỏ không có mã nào của chương trình' });
  if (hit.some((l) => !hasPrice(l)) && ctx?.lenient) return empty({ indeterminate: true });
  // NT-BH-064: dòng chương trình lọc lô / HSD cần lô dự kiến của dòng giỏ — chưa biết thì không đoán.
  const lotUnknown = hit.filter((l) => { const e = p.lines[owner.get(l.lineKey)!]!; return e.lotFilter && !l.lots; }).map((l) => l.lineKey);
  if (lotUnknown.length) {
    return ctx?.lenient ? empty({ indeterminate: true }) : empty({ blocked: `chương trình theo lô / hạn dùng — chưa biết lô của ${lotUnknown.length} dòng (bộ tính dự phân lô theo chi nhánh)`, detail: { lotUnknown } });
  }
  const discounts: PromoDiscountV2[] = [];
  const noPrice = hit.filter((l) => !hasPrice(l)).map((l) => l.lineKey);
  const entries: Record<string, unknown>[] = [];
  p.lines.forEach((e, i) => {
    // Lọc lô: mỗi dòng giỏ chỉ còn phần số lượng thuộc lô khớp (kèm các lô đó).
    const share = new Map<string, LotPart[]>();
    const ls = hit.filter((l) => owner.get(l.lineKey) === i && hasPrice(l)).flatMap((l) => {
      if (!e.lotFilter) return [l];
      const sh = lotShare(l, e.lotFilter, ctx?.docDate);
      if (!sh || sh.qty <= EPS) return [];
      share.set(l.lineKey, sh.lots);
      return [{ ...l, qty: sh.qty }];
    });
    if (!ls.length) return;
    const base = p.basis === 'qty' ? r4(ls.reduce((s, l) => s + l.qty, 0)) : ls.reduce((s, l) => s + Math.round(l.qty * l.price!), 0);
    // K7: đơn vị quy đổi — ngưỡng số lượng × tỉ lệ, giá / giảm tiền mỗi cái ÷ tỉ lệ (về đơn vị nhỏ nhất).
    const k = e.unit?.ratio ?? 1;
    const minOf = (m: number) => (p.basis === 'qty' ? m * k : m);
    const tier = e.tiers ? [...e.tiers].reverse().find((t) => base >= minOf(t.min) - EPS) : undefined;
    const w0: Way | undefined = e.tiers ? tier : e;
    const w: Way | undefined = w0 && k !== 1 ? { pct: w0.pct, amountPerUnit: w0.amountPerUnit != null ? w0.amountPerUnit / k : w0.amountPerUnit, unitPrice: w0.unitPrice != null ? w0.unitPrice / k : w0.unitPrice } : w0;
    entries.push({ sku: e.sku, base, ...(tier ? { tierMin: tier.min } : {}), ...(e.unit ? { unit: e.unit.name, ratio: k } : {}) });
    if (!w || !hasWay(w)) return;
    let room = e.maxQty != null ? e.maxQty * k : Infinity;
    let cash = (tier as { maxDiscount?: number } | undefined)?.maxDiscount ?? e.maxDiscount ?? Infinity;
    for (const l of ls) {
      if (room <= EPS || cash <= 0) break;
      const q = Math.min(l.qty, room); room = r4(room - q);
      const amount = Math.min(cash, discountOf(q, l.price!, w)); cash -= amount;
      if (amount > 0) discounts.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, amount, ...(share.has(l.lineKey) ? { lots: share.get(l.lineKey)! } : {}) });
    }
  });
  const total = discounts.reduce((s, d) => s + d.amount, 0);
  const touched = hit.map((l) => l.lineKey);
  if (!discounts.length) return empty({ blocked: 'chưa dòng nào đạt mức giảm của chương trình', noPrice, detail: { entries } });
  return { discounts, gifts: [], total, touched, noPrice, detail: { entries } };
}

// ── b) Mua nhiều mã, quà lựa chọn (K2a, K2b) ──────────────────────────────────────────────────────────────────────────
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (K1): mã hàng mua của Mua X tặng Y có lọc lô / HSD (plugin cũ: hsd_filter ở dòng mua) — chỉ
// phần số lượng thuộc lô khớp được đếm vào điều kiện mua; quà Y không lọc lô (chọn tạm T1, chờ Hoàng chốt) (đóng góp)
const target = z.object({ sku, itemId: itemId.optional(), qty: pos.optional(), lotFilter: lotFilter.optional() }).strict();
const bxgyBuy = z.object({
  /** Mã phải mua. Trống = mọi dòng trong phạm vi (cần `scope`). */
  items: z.array(target).max(50).default([]),
  /** any: Σ số lượng các mã ≥ qty; all: đủ `items[].qty` từng mã; each (plugin cũ, NT-BH-049): mỗi mã tính riêng, số lần = Σ floor(SL mã / items[].qty). */
  mode: z.enum(['any', 'all', 'each']).default('any'),
  qty: pos.optional(),
}).strict();
const bxgyGet = z.object({
  options: z.array(z.object({ sku, itemId: itemId.optional(), qty: pos }).strict()).min(1).max(20),
  choose: z.number().int().min(1).max(20).default(1),
}).strict();
// [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: nhiều combo mua – tặng trong một chương trình (plugin cũ loại 2: mỗi rule một bộ hàng mua + quà
// riêng). `combos` có thì tính từng combo, cộng quà; `buy` / `get` giữ bằng combo đầu cho bản cũ và chỗ đọc mã hàng (đóng góp)
export const buyXGetYV2Params = z.object({
  ...common,
  scope: promoScope.optional(),
  buy: bxgyBuy,
  get: bxgyGet,
  /** Nhiều combo (≥ 2): mỗi combo bộ hàng mua + quà riêng, tính độc lập rồi cộng quà; trống = một combo `buy` / `get`. */
  combos: z.array(z.object({ buy: bxgyBuy, get: bxgyGet }).strict()).min(1).max(20).optional(),
  repeat: z.boolean().default(true),
  maxGiftQty: pos.optional(),
}).strict();
export type BuyXGetYV2Params = z.infer<typeof buyXGetYV2Params>;

/** Nhiều combo: điều kiện chung xét một lần; mỗi combo tính như một chương trình một combo (quà chọn lọc theo quà của combo đó); cộng quà, gộp dòng chạm.
 *  Combo chưa chọn quà → trả `pendingChoice` của combo đó (máy bán hỏi lần lượt). */
function evaluateCombos(p: BuyXGetYV2Params, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  const gifts: GiftOut[] = [];
  const touched = new Set<string>();
  const reasons: string[] = [];
  const combos: unknown[] = [];
  for (const [i, c] of (p.combos ?? []).entries()) {
    const choice = (ctx?.giftChoice ?? []).filter((s) => c.get.options.some((o) => o.sku === s.trim()));
    const one = evaluateBuyXGetYV2({ ...p, buy: c.buy, get: c.get, combos: undefined, conditions: undefined },
      { ...input, ...(ctx ? { context: { ...ctx, giftChoice: choice } } : {}) });
    if (one.pendingChoice) return { ...one, touched: [...new Set([...touched, ...one.touched])], detail: { ...(one.detail ?? {}), combo: i + 1 } };
    if (one.indeterminate) return one;
    one.touched.forEach((k) => touched.add(k));
    gifts.push(...one.gifts);
    if (one.blocked) reasons.push(`combo ${i + 1}: ${one.blocked}`);
    combos.push({ combo: i + 1, ...(one.detail ?? {}) });
  }
  if (!gifts.length) return empty({ blocked: reasons.join('; ') || 'chưa đủ điều kiện mua của combo nào', detail: { combos } });
  return { discounts: [], gifts, total: 0, touched: [...touched], noPrice: [], detail: { combos } };
}

export function evaluateBuyXGetYV2(p: BuyXGetYV2Params, input: PromoInputV2): PromoOutputV2 {
  if (p.combos && p.combos.length > 1) return evaluateCombos(p, input);
  const ctx = input.context;
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  const sc = scopeLines(p.scope, input.lines);
  if (sc.unknown.length) return unknownOut(ctx, sc.unknown);
  const buyLines = p.buy.items.length ? sc.lines.filter((l) => p.buy.items.some((t) => matches(t, l))) : sc.lines;
  // NT-BH-067 (K1): mã mua có lọc lô → chỉ đếm phần số lượng thuộc lô khớp (lô dự kiến của dòng do bộ tính điền); chưa biết lô thì không đoán.
  const lotOf = (l: PromoLineV2) => p.buy.items.find((t) => matches(t, l))?.lotFilter;
  const lotUnknown = buyLines.filter((l) => lotOf(l) && !l.lots).map((l) => l.lineKey);
  if (lotUnknown.length) {
    return ctx?.lenient ? empty({ indeterminate: true }) : empty({ blocked: `chương trình theo lô / hạn dùng — chưa biết lô của ${lotUnknown.length} dòng hàng mua (bộ tính dự phân lô theo chi nhánh)`, detail: { lotUnknown } });
  }
  const buyLots: { lineKey: string; lots: LotPart[] }[] = [];
  const eff = new Map(buyLines.map((l) => {
    const f = lotOf(l);
    if (!f) return [l.lineKey, l.qty] as const;
    const sh = lotShare(l, f, ctx?.docDate)!;
    if (sh.qty > EPS) buyLots.push({ lineKey: l.lineKey, lots: sh.lots });
    return [l.lineKey, sh.qty] as const;
  }));
  const byLot = buyLines.some((l) => lotOf(l));
  const qtyOf = (t: { sku: string; itemId?: string }) => r4(buyLines.filter((l) => matches(t, l)).reduce((s, l) => s + eff.get(l.lineKey)!, 0));
  const bought = r4(buyLines.reduce((s, l) => s + eff.get(l.lineKey)!, 0));
  let times: number;
  if (p.buy.mode === 'all') times = Math.min(...p.buy.items.map((t) => Math.floor(qtyOf(t) / (t.qty ?? 1) + EPS)));
  else if (p.buy.mode === 'each') times = p.buy.items.reduce((s, t) => s + Math.floor(qtyOf(t) / (t.qty ?? 1) + EPS), 0);
  else times = Math.floor(bought / (p.buy.qty ?? 1) + EPS);
  if (!p.repeat) times = Math.min(times, 1);
  if (!Number.isFinite(times) || times <= 0) {
    const need = p.buy.mode === 'all' || p.buy.mode === 'each'
      ? p.buy.items.map((t) => `${t.qty ?? 1} ${t.sku}`).join(p.buy.mode === 'all' ? ' và ' : ' hoặc ')
      : `${p.buy.qty ?? 1} trong ${p.buy.items.length ? p.buy.items.map((t) => t.sku).join(', ') : 'phạm vi'}`;
    return empty({ blocked: `chưa đủ điều kiện mua (${need}); mới mua ${bought}${byLot ? ' (chỉ tính hàng thuộc lô / HSD của chương trình)' : ''}`, detail: { bought, times: 0 } });
  }
  const touched = buyLines.filter((l) => eff.get(l.lineKey)! > EPS).map((l) => l.lineKey);
  const cap = (list: GiftOut[]) => {
    let room = p.maxGiftQty ?? Infinity;
    const out: GiftOut[] = [];
    for (const g of list) { const q = r4(Math.min(g.qty, room)); if (q <= 0) break; out.push({ ...g, qty: q }); room = r4(room - q); }
    return out;
  };
  const per = (o: { sku: string; itemId?: string; qty: number }): GiftOut => ({ sku: o.sku, ...(o.itemId ? { itemId: o.itemId } : {}), qty: r4(times * o.qty) });
  const opts = p.get.options;
  const detail = { bought, times, ...(buyLots.length ? { buyLots } : {}) };
  if (opts.length <= p.get.choose) return { discounts: [], gifts: cap(opts.map(per)), total: 0, touched, noPrice: [], detail };
  const chosen = [...new Set((ctx?.giftChoice ?? []).map((x) => x.trim()).filter(Boolean))];
  const pending = (problem?: string): PromoOutputV2 => (ctx?.lenient
    ? empty({ indeterminate: true })
    : { ...empty({ touched, detail }), pendingChoice: { choose: p.get.choose, times, options: opts.map((o) => cap([per(o)])[0]!), ...(problem ? { problem } : {}) } });
  if (!chosen.length) return pending();
  const wrong = chosen.filter((s) => !opts.some((o) => o.sku === s));
  if (wrong.length) return pending(`${wrong.join(', ')} không có trong danh sách quà của chương trình`);
  if (chosen.length !== p.get.choose) return pending(`phải chọn ${p.get.choose} món quà, đang chọn ${chosen.length}`);
  return { discounts: [], gifts: cap(opts.filter((o) => chosen.includes(o.sku)).map(per)), total: 0, touched, noPrice: [], detail };
}

// ── c) Quà theo tổng đơn, nhân bội số (K4) ────────────────────────────────────────────────────────────────────────────
export const orderGiftV2Params = z.object({
  ...common,
  scope: promoScope.optional(),
  tiers: z.array(z.object({ minOrder: money, gifts: z.array(z.object({ sku, itemId: itemId.optional(), qty: pos }).strict()).min(1).max(20) }).strict()).min(1).max(20),
  /** Bật: tặng floor(tổng đơn / ngưỡng của bậc đạt được) lần quà của bậc đó. */
  multiply: z.boolean().default(false),
  maxTimes: z.number().int().positive().optional(),
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-16): quà theo giá trị đơn của plugin cũ — nhiều quà thì khách chọn (mặc định tặng hết) (đóng góp)
  /** Số món khách chọn trong quà của bậc; vắng = tặng hết các quà của bậc. */
  choose: z.number().int().min(1).max(20).optional(),
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (K2): lọc lô / HSD hàng tính tổng đơn — chỉ tiền phần hàng thuộc lô khớp được cộng vào tổng
  // xét quà; quà không lọc lô (chọn tạm T1, T3 — chờ Hoàng chốt) (đóng góp)
  /** Lọc lô / HSD của hàng tính tổng đơn (trong phạm vi); vắng = mọi lô. */
  lotFilter: lotFilter.optional(),
}).strict();
export type OrderGiftV2Params = z.infer<typeof orderGiftV2Params>;

export function evaluateOrderGiftV2(p: OrderGiftV2Params, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const sc = scopeLines(p.scope, input.lines);
  if (sc.unknown.length) return unknownOut(ctx, sc.unknown);
  const amount0 = orderAmountOf(sc.lines);
  if (amount0 === null) return ctx?.lenient ? empty({ indeterminate: true }) : empty({ blocked: 'cần đơn giá các dòng để tính tổng đơn', noPrice: sc.lines.filter((l) => !hasPrice(l)).map((l) => l.lineKey) });
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  // NT-BH-067 (K2): lọc lô của hàng tính tổng đơn — chưa biết lô thì không đoán; chỉ phần thuộc lô khớp được cộng.
  let counted = sc.lines;
  if (p.lotFilter) {
    const lotUnknown = sc.lines.filter((l) => !l.lots).map((l) => l.lineKey);
    if (lotUnknown.length) {
      return ctx?.lenient ? empty({ indeterminate: true }) : empty({ blocked: `chương trình theo lô / hạn dùng — chưa biết lô của ${lotUnknown.length} dòng (bộ tính dự phân lô theo chi nhánh)`, detail: { lotUnknown } });
    }
    counted = sc.lines.flatMap((l) => { const sh = lotShare(l, p.lotFilter!, ctx?.docDate)!; return sh.qty > EPS ? [{ ...l, qty: sh.qty }] : []; });
  }
  const amount = p.lotFilter ? orderAmountOf(counted)! : amount0;
  const tier = [...p.tiers].reverse().find((t) => amount >= t.minOrder);
  if (!tier) return empty({ blocked: `tổng đơn ${vnd(amount)} chưa đủ ${vnd(p.tiers[0]!.minOrder)}`, detail: { orderAmount: amount } });
  let times = p.multiply && tier.minOrder > 0 ? Math.floor(amount / tier.minOrder) : 1;
  if (p.multiply && p.maxTimes !== undefined) times = Math.min(times, p.maxTimes);
  const per = (g: { sku: string; itemId?: string; qty: number }): GiftOut => ({ sku: g.sku, ...(g.itemId ? { itemId: g.itemId } : {}), qty: r4(g.qty * times) });
  const touched = counted.map((l) => l.lineKey);
  const detail = { orderAmount: amount, tierMin: tier.minOrder, times };
  if (p.choose !== undefined && tier.gifts.length > p.choose) {
    const chosen = [...new Set((ctx?.giftChoice ?? []).map((x) => x.trim()).filter(Boolean))];
    const pending = (problem?: string): PromoOutputV2 => (ctx?.lenient
      ? empty({ indeterminate: true })
      : { ...empty({ touched, detail }), pendingChoice: { choose: p.choose!, times, options: tier.gifts.map(per), ...(problem ? { problem } : {}) } });
    if (!chosen.length) return pending();
    const wrong = chosen.filter((s) => !tier.gifts.some((g) => g.sku === s));
    if (wrong.length) return pending(`${wrong.join(', ')} không có trong danh sách quà của bậc đạt được`);
    if (chosen.length !== p.choose) return pending(`phải chọn ${p.choose} món quà, đang chọn ${chosen.length}`);
    return { discounts: [], gifts: tier.gifts.filter((g) => chosen.includes(g.sku)).map(per), total: 0, touched, noPrice: [], detail };
  }
  return { discounts: [], gifts: tier.gifts.map(per), total: 0, touched, noPrice: [], detail };
}

// ── Bộ ca chuẩn (NT-BH-040 §4, §5) ────────────────────────────────────────────────────────────────────────────────────
const L = (lineKey: string, s: string, qty: number, price?: number, extra: Partial<PromoLineV2> = {}): PromoLineV2 => ({ lineKey, sku: s, qty, ...(price !== undefined ? { price } : {}), ...extra });
const base = { priority: 0, exclusive: false, legalCapPct: 50 } as const;
type V<P> = { name: string; params: P; input: PromoInputV2; output: PromoOutputV2 };

export const priceLinesVectors: V<PriceLinesParams>[] = [
  { name: 'ca 1: A giá 90.000, B giảm 10 % — 2 A (100.000), 1 B (200.000) → giảm 20.000 + 20.000',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', unitPrice: 90_000 }, { sku: 'B', pct: 10 }] }, input: { lines: [L('a', 'A', 2, 100_000), L('b', 'B', 1, 200_000), L('c', 'C', 1, 50_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 2, amount: 20_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 20_000 }], gifts: [], total: 40_000, touched: ['a', 'b'], noPrice: [], detail: { entries: [{ sku: 'A', base: 2 }, { sku: 'B', base: 1 }] } } },
  { name: 'bậc riêng từng mã: A từ 3 cái giảm 10 %, từ 5 cái 20 %; B từ 2 cái giảm 5.000 / cái — 5 A, 1 B',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', tiers: [{ min: 3, pct: 10 }, { min: 5, pct: 20 }] }, { sku: 'B', tiers: [{ min: 2, amountPerUnit: 5_000 }] }] },
    input: { lines: [L('a', 'A', 5, 100_000), L('b', 'B', 1, 200_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 5, amount: 100_000 }], gifts: [], total: 100_000, touched: ['a', 'b'], noPrice: [], detail: { entries: [{ sku: 'A', base: 5, tierMin: 5 }, { sku: 'B', base: 1 }] } } },
  { name: 'maxQty 3: 5 A chỉ giảm 3 cái (10.000 / cái), rải theo thứ tự dòng',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', amountPerUnit: 10_000, maxQty: 3 }] }, input: { lines: [L('a1', 'A', 2, 100_000), L('a2', 'A', 3, 100_000)] },
    output: { discounts: [{ lineKey: 'a1', sku: 'A', qty: 2, amount: 20_000 }, { lineKey: 'a2', sku: 'A', qty: 3, amount: 10_000 }], gifts: [], total: 30_000, touched: ['a1', 'a2'], noPrice: [], detail: { entries: [{ sku: 'A', base: 5 }] } } },
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K7, K9): ca đơn vị quy đổi và khung giờ qua đêm (đóng góp)
  { name: 'K7 đơn vị Thùng = 4: từ 2 thùng giá 360.000 / thùng — 8 hộp × 100.000 → giá 90.000 / hộp, giảm 80.000',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', unit: { name: 'Thùng', ratio: 4 }, tiers: [{ min: 2, unitPrice: 360_000 }] }] }, input: { lines: [L('a', 'A', 8, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 8, amount: 80_000 }], gifts: [], total: 80_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 8, tierMin: 2, unit: 'Thùng', ratio: 4 }] } } },
  { name: 'K7 đơn vị Thùng = 4: 7 hộp chưa đủ 2 thùng → không áp',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', unit: { name: 'Thùng', ratio: 4 }, tiers: [{ min: 2, unitPrice: 360_000 }] }] }, input: { lines: [L('a', 'A', 7, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chưa dòng nào đạt mức giảm của chương trình', detail: { entries: [{ sku: 'A', base: 7, unit: 'Thùng', ratio: 4 }] } } },
  { name: 'K9 khung qua đêm 22:00–02:00, lúc 23:30 → áp 10 %',
    params: { ...base, basis: 'qty', conditions: { timeFrom: '22:00', timeTo: '02:00' }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { at: { time: '23:30' } } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 10_000 }], gifts: [], total: 10_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  { name: 'K9 khung qua đêm 22:00–02:00, lúc 12:00 → không áp',
    params: { ...base, basis: 'qty', conditions: { timeFrom: '22:00', timeTo: '02:00' }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { at: { time: '12:00' } } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chỉ áp 22:00–02:00 (qua đêm)' } },
  { name: 'K9 chỉ đơn bán sỉ — đơn máy bán (bán lẻ) → không áp',
    params: { ...base, basis: 'qty', conditions: { orderTypes: ['wholesale'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chỉ áp đơn bán sỉ' } },
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-065: ví dụ điều kiện kênh bán (đóng góp)
  { name: 'NT-BH-065 chỉ online — đơn kênh Gần shop (offline) → không áp',
    params: { ...base, basis: 'qty', conditions: { channelKinds: ['online'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { channel: 'GAN_SHOP', channelKind: 'offline' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chỉ áp kênh online' } },
  { name: 'NT-BH-065 chỉ online — đơn kênh Zalo (online) → áp 10 %',
    params: { ...base, basis: 'qty', conditions: { channelKinds: ['online'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { channel: 'ZALO', channelKind: 'online' } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 10_000 }], gifts: [], total: 10_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  { name: 'NT-BH-065 chỉ offline — đơn không mang kênh (mất mạng) → không áp',
    params: { ...base, basis: 'qty', conditions: { channelKinds: ['offline'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chương trình theo kênh bán — đơn chưa xác định kênh (online / offline)' } },
  { name: 'NT-BH-065 chọn kênh ZALO — đơn kênh Facebook (online) → không áp',
    params: { ...base, basis: 'qty', conditions: { channels: ['ZALO'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { channel: 'FACEBOOK', channelKind: 'online' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chỉ áp kênh ZALO' } },
  { name: 'K9 sinh nhật theo ngày — đúng ngày sinh → áp',
    params: { ...base, basis: 'qty', conditions: { birthdayScope: 'day' }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { docDate: '2026-11-27', customer: { birthday: '1990-11-27' } } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 10_000 }], gifts: [], total: 10_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  { name: 'K9 sinh nhật theo tuần — sinh 25/11, mua 27/11 (cùng tuần thứ Hai 23/11) → áp',
    params: { ...base, basis: 'qty', conditions: { birthdayScope: 'week' }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { docDate: '2026-11-27', customer: { birthday: '1990-11-25' } } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 10_000 }], gifts: [], total: 10_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  { name: 'làm tròn đồng: 3 A × 33.333 giảm 15 % → 15.000',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', pct: 15 }] }, input: { lines: [L('a', 'A', 3, 33_333)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 15_000 }], gifts: [], total: 15_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 3 }] } } },
  { name: 'giỏ không có mã của chương trình → không áp',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('c', 'C', 1, 50_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'giỏ không có mã nào của chương trình' } },
  { name: 'ca 6: phạm vi nhóm SUA-BOT — dòng thuộc nhóm khác → không áp',
    params: { ...base, basis: 'qty', scope: { groupCodes: ['SUA-BOT'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000, { groupCodes: ['SUA-NUOC'], brandCode: null })] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'giỏ không có mã nào của chương trình' } },
  { name: 'phạm vi nhóm SUA-BOT: dòng thuộc nhóm con (nhóm cha SUA-BOT) → áp',
    params: { ...base, basis: 'qty', scope: { groupCodes: ['SUA-BOT'] }, lines: [{ sku: 'A', pct: 10 }] }, input: { lines: [L('a', 'A', 1, 100_000, { groupCodes: ['SUA-BOT-1', 'SUA-BOT'], brandCode: 'VNM' })] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 10_000 }], gifts: [], total: 10_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  // [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: ca lọc lô / hạn dùng (đóng góp)
  { name: 'lô cận date: 3 lon A, lô L1 HSD 05/12 (còn 6 ngày) 1 lon + lô L2 HSD 01/06/2027 2 lon; HSD còn ≤ 30 ngày giảm 20 % → giảm 1 lon 20.000, ghi lô L1',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', pct: 20, lotFilter: { expWithinDays: 30 } }] },
    input: { lines: [L('a', 'A', 3, 100_000, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 1 }, { lotNo: 'L2', expDate: '2027-06-01', qty: 2 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 20_000, lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 1 }] }], gifts: [], total: 20_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 1 }] } } },
  { name: 'lô cụ thể (loại "Theo lô hàng" cũ): lô L2 giá 80.000 — 3 lon A (1 L1, 2 L2) → giảm 2 lon × 20.000',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', unitPrice: 80_000, lotFilter: { lotNos: ['L2'] } }] },
    input: { lines: [L('a', 'A', 3, 100_000, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 1 }, { lotNo: 'L2', expDate: '2027-06-01', qty: 2 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 2, amount: 40_000, lots: [{ lotNo: 'L2', expDate: '2027-06-01', qty: 2 }] }], gifts: [], total: 40_000, touched: ['a'], noPrice: [], detail: { entries: [{ sku: 'A', base: 2 }] } } },
  { name: 'tháng HSD 2027-06 (hsd_filter cũ): không lô nào khớp → không áp',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', pct: 10, lotFilter: { expMonth: '2027-07' } }] },
    input: { lines: [L('a', 'A', 2, 100_000, { lots: [{ lotNo: 'L2', expDate: '2027-06-01', qty: 2 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chưa dòng nào đạt mức giảm của chương trình', detail: { entries: [] } } },
  { name: 'chưa biết lô của dòng (bộ tính chưa dự phân lô) → chặn, không đoán',
    params: { ...base, basis: 'qty', lines: [{ sku: 'A', pct: 20, lotFilter: { expWithinDays: 30 } }] }, input: { lines: [L('a', 'A', 1, 100_000)], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chương trình theo lô / hạn dùng — chưa biết lô của 1 dòng (bộ tính dự phân lô theo chi nhánh)', detail: { lotUnknown: ['a'] } } },
];

const any3: BuyXGetYV2Params = {
  ...base, buy: { items: [{ sku: 'A' }, { sku: 'B' }], mode: 'any', qty: 3 }, get: { options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], choose: 1 }, repeat: true,
};
const AB = [L('a', 'A', 2), L('b', 'B', 1)];
export const buyXGetYV2Vectors: V<BuyXGetYV2Params>[] = [
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: hai combo trong một chương trình (đóng góp)
  { name: 'NT-BH-063: 2 combo — mua 2 A tặng 1 QA; mua 1 B tặng 2 QB (mỗi combo tính riêng, cộng quà)',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 }, repeat: true,
      combos: [{ buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 } },
        { buy: { items: [{ sku: 'B', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QB', qty: 2 }], choose: 1 } }] },
    input: { lines: [L('a', 'A', 4), L('b', 'B', 1)] },
    output: { discounts: [], gifts: [{ sku: 'QA', qty: 2 }, { sku: 'QB', qty: 2 }], total: 0, touched: ['a', 'b'], noPrice: [],
      detail: { combos: [{ combo: 1, bought: 4, times: 2 }, { combo: 2, bought: 1, times: 1 }] } } },
  { name: 'NT-BH-063: 2 combo — chỉ đủ combo 2 → chỉ quà combo 2',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 }, repeat: true,
      combos: [{ buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 } },
        { buy: { items: [{ sku: 'B', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QB', qty: 1 }], choose: 1 } }] },
    input: { lines: [L('a', 'A', 1), L('b', 'B', 1)] },
    output: { discounts: [], gifts: [{ sku: 'QB', qty: 1 }], total: 0, touched: ['b'], noPrice: [],
      detail: { combos: [{ combo: 1, bought: 1, times: 0 }, { combo: 2, bought: 1, times: 1 }] } } },
  { name: 'NT-BH-063: 2 combo, combo 2 có 2 quà lựa chọn, đã chọn QB2 → quà QA + QB2',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 }, repeat: true,
      combos: [{ buy: { items: [{ sku: 'A', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QA', qty: 1 }], choose: 1 } },
        { buy: { items: [{ sku: 'B', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'QB1', qty: 1 }, { sku: 'QB2', qty: 1 }], choose: 1 } }] },
    input: { lines: [L('a', 'A', 1), L('b', 'B', 1)], context: { giftChoice: ['QB2'] } },
    output: { discounts: [], gifts: [{ sku: 'QA', qty: 1 }, { sku: 'QB2', qty: 1 }], total: 0, touched: ['a', 'b'], noPrice: [],
      detail: { combos: [{ combo: 1, bought: 1, times: 1 }, { combo: 2, bought: 1, times: 1 }] } } },
  { name: 'ca 2: any — mua 3 trong {A, B}, chọn Q2 → tặng 1 Q2', params: any3, input: { lines: AB, context: { giftChoice: ['Q2'] } },
    output: { discounts: [], gifts: [{ sku: 'Q2', qty: 1 }], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 } } },
  { name: 'ca 3: như ca 2, chưa chọn quà → pendingChoice (Q1, Q2)', params: any3, input: { lines: AB },
    output: { discounts: [], gifts: [], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 }, pendingChoice: { choose: 1, times: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }] } } },
  { name: 'chọn sai món (Q9) → pendingChoice kèm lý do', params: any3, input: { lines: AB, context: { giftChoice: ['Q9'] } },
    output: { discounts: [], gifts: [], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 }, pendingChoice: { choose: 1, times: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], problem: 'Q9 không có trong danh sách quà của chương trình' } } },
  { name: 'chọn thừa (Q1, Q2 khi chỉ được 1) → pendingChoice kèm lý do', params: any3, input: { lines: AB, context: { giftChoice: ['Q1', 'Q2'] } },
    output: { discounts: [], gifts: [], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 }, pendingChoice: { choose: 1, times: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], problem: 'phải chọn 1 món quà, đang chọn 2' } } },
  { name: 'chọn thiếu (chọn 2, mới chọn Q1) → pendingChoice kèm lý do',
    params: { ...any3, get: { options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }, { sku: 'Q3', qty: 1 }], choose: 2 } }, input: { lines: AB, context: { giftChoice: ['Q1'] } },
    output: { discounts: [], gifts: [], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 }, pendingChoice: { choose: 2, times: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }, { sku: 'Q3', qty: 1 }], problem: 'phải chọn 2 món quà, đang chọn 1' } } },
  { name: 'chọn đủ 2 trong 3 → tặng theo thứ tự danh sách quà',
    params: { ...any3, get: { options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 2 }, { sku: 'Q3', qty: 1 }], choose: 2 } }, input: { lines: AB, context: { giftChoice: ['Q3', 'Q2'] } },
    output: { discounts: [], gifts: [{ sku: 'Q2', qty: 2 }, { sku: 'Q3', qty: 1 }], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 } } },
  { name: 'any lặp lại: 7 món → 2 lần, chỉ một quà thì không cần chọn',
    params: { ...any3, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 } }, input: { lines: [L('a', 'A', 4), L('b', 'B', 3), L('c', 'C', 9)] },
    output: { discounts: [], gifts: [{ sku: 'Q1', qty: 2 }], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 7, times: 2 } } },
  { name: 'ca 4: all — mua đủ 1 A và 1 B; giỏ 2 A → không tặng',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], mode: 'all' }, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 }, repeat: true }, input: { lines: [L('a', 'A', 2)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chưa đủ điều kiện mua (1 A và 1 B); mới mua 2', detail: { bought: 2, times: 0 } } },
  { name: 'all — 2 A + 1 B → 1 lần (thiếu B cho lần hai)',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], mode: 'all' }, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 }, repeat: true }, input: { lines: [L('a', 'A', 2), L('b', 'B', 1)] },
    output: { discounts: [], gifts: [{ sku: 'Q1', qty: 1 }], total: 0, touched: ['a', 'b'], noPrice: [], detail: { bought: 3, times: 1 } } },
  { name: 'maxGiftQty 1 kẹp quà dù đủ 2 lần',
    params: { ...any3, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 }, maxGiftQty: 1 }, input: { lines: [L('a', 'A', 6)] },
    output: { discounts: [], gifts: [{ sku: 'Q1', qty: 1 }], total: 0, touched: ['a'], noPrice: [], detail: { bought: 6, times: 2 } } },
  { name: 'phạm vi nhãn VNM, mua 2 bất kỳ (items trống) → chỉ tính dòng nhãn VNM',
    params: { ...base, scope: { brandCodes: ['VNM'] }, buy: { items: [], mode: 'any', qty: 2 }, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 }, repeat: true },
    input: { lines: [L('a', 'A', 1, undefined, { groupCodes: [], brandCode: 'VNM' }), L('b', 'B', 5, undefined, { groupCodes: [], brandCode: 'TH' }), L('c', 'C', 1, undefined, { groupCodes: [], brandCode: 'VNM' })] },
    output: { discounts: [], gifts: [{ sku: 'Q1', qty: 1 }], total: 0, touched: ['a', 'c'], noPrice: [], detail: { bought: 2, times: 1 } } },
  { name: 'phạm vi nhãn nhưng dòng chưa có nhãn (bộ tính chưa tra) → chặn, không đoán',
    params: { ...base, scope: { brandCodes: ['VNM'] }, buy: { items: [], mode: 'any', qty: 1 }, get: { options: [{ sku: 'Q1', qty: 1 }], choose: 1 }, repeat: true }, input: { lines: [L('a', 'A', 1)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'phạm vi theo nhóm / nhãn — chưa biết nhóm / nhãn của 1 dòng (bộ tính tra danh mục)', detail: { unknown: ['a'] } } },
  { name: 'cửa nạp (lenient) chưa biết quà đã chọn → không xác định', params: any3, input: { lines: AB, context: { lenient: true } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], indeterminate: true } },
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: ca lọc lô ở hàng mua của Mua X tặng Y (đóng góp)
  { name: 'NT-BH-067: mua 2 A HSD còn ≤ 30 ngày tặng 1 Q — 2 lon thuộc lô L1 (còn 6 ngày) → tặng 1 Q, ghi lô đã đếm',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 2, lotFilter: { expWithinDays: 30 } }], mode: 'each' }, get: { options: [{ sku: 'Q', qty: 1 }], choose: 1 }, repeat: true },
    input: { lines: [L('a', 'A', 2, undefined, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 2 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 1 }], total: 0, touched: ['a'], noPrice: [], detail: { bought: 2, times: 1, buyLots: [{ lineKey: 'a', lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 2 }] }] } } },
  { name: 'NT-BH-067: như trên, 4 lon A — L1 1 lon + L2 (HSD xa) 3 lon → chỉ đếm 1 lon, không tặng',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 2, lotFilter: { expWithinDays: 30 } }], mode: 'each' }, get: { options: [{ sku: 'Q', qty: 1 }], choose: 1 }, repeat: true },
    input: { lines: [L('a', 'A', 4, undefined, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 1 }, { lotNo: 'L2', expDate: '2027-06-01', qty: 3 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chưa đủ điều kiện mua (2 A); mới mua 1 (chỉ tính hàng thuộc lô / HSD của chương trình)', detail: { bought: 1, times: 0 } } },
  { name: 'NT-BH-067: hàng mua lọc lô nhưng dòng chưa biết lô → chặn, không đoán',
    params: { ...base, buy: { items: [{ sku: 'A', qty: 2, lotFilter: { lotNos: ['L1'] } }], mode: 'each' }, get: { options: [{ sku: 'Q', qty: 1 }], choose: 1 }, repeat: true },
    input: { lines: [L('a', 'A', 2)], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'chương trình theo lô / hạn dùng — chưa biết lô của 1 dòng hàng mua (bộ tính dự phân lô theo chi nhánh)', detail: { lotUnknown: ['a'] } } },
];

const og = (over: Partial<OrderGiftV2Params> = {}): OrderGiftV2Params => ({ ...base, multiply: true, tiers: [{ minOrder: 1_000_000, gifts: [{ sku: 'Q', qty: 1 }] }], ...over });
export const orderGiftV2Vectors: V<OrderGiftV2Params>[] = [
  { name: 'ca 5: multiply, ngưỡng 1.000.000 tặng 1 Q, maxTimes 3 — tổng 3.500.000 → 3 Q', params: og({ maxTimes: 3 }), input: { lines: [L('a', 'A', 7, 500_000)] },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 3 }], total: 0, touched: ['a'], noPrice: [], detail: { orderAmount: 3_500_000, tierMin: 1_000_000, times: 3 } } },
  { name: 'maxTimes kẹp: tổng 5.200.000, maxTimes 3 → 3 Q', params: og({ maxTimes: 3 }), input: { lines: [L('a', 'A', 52, 100_000)] },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 3 }], total: 0, touched: ['a'], noPrice: [], detail: { orderAmount: 5_200_000, tierMin: 1_000_000, times: 3 } } },
  { name: 'không bật multiply: tổng 3.500.000 → 1 Q (như @1)', params: og({ multiply: false }), input: { lines: [L('a', 'A', 7, 500_000)] },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 1 }], total: 0, touched: ['a'], noPrice: [], detail: { orderAmount: 3_500_000, tierMin: 1_000_000, times: 1 } } },
  { name: 'chưa đủ ngưỡng', params: og(), input: { lines: [L('a', 'A', 1, 900_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'tổng đơn 900.000 chưa đủ 1.000.000', detail: { orderAmount: 900_000 } } },
  { name: 'phạm vi nhóm SUA-BOT: chỉ cộng dòng thuộc nhóm', params: og({ scope: { groupCodes: ['SUA-BOT'] } }),
    input: { lines: [L('a', 'A', 2, 600_000, { groupCodes: ['SUA-BOT'], brandCode: null }), L('b', 'B', 5, 1_000_000, { groupCodes: ['TA'], brandCode: null })] },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 1 }], total: 0, touched: ['a'], noPrice: [], detail: { orderAmount: 1_200_000, tierMin: 1_000_000, times: 1 } } },
  { name: 'cửa nạp không có giá → không xác định', params: og(), input: { lines: [L('a', 'A', 5)], context: { lenient: true } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], indeterminate: true } },
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: quà theo tổng đơn chỉ tính hàng thuộc lô khớp (đóng góp)
  { name: 'NT-BH-067: tổng đơn ≥ 300.000 chỉ tính hàng lô L1 — 3 lon × 100.000, L1 1 lon → tổng xét quà 100.000, không tặng',
    params: og({ multiply: false, tiers: [{ minOrder: 300_000, gifts: [{ sku: 'Q', qty: 1 }] }], lotFilter: { lotNos: ['L1'] } }),
    input: { lines: [L('a', 'A', 3, 100_000, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 1 }, { lotNo: 'L2', expDate: '2027-06-01', qty: 2 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'tổng đơn 100.000 chưa đủ 300.000', detail: { orderAmount: 100_000 } } },
  { name: 'NT-BH-067: như trên, 3 lon đều lô L1 → tặng 1 Q',
    params: og({ multiply: false, tiers: [{ minOrder: 300_000, gifts: [{ sku: 'Q', qty: 1 }] }], lotFilter: { lotNos: ['L1'] } }),
    input: { lines: [L('a', 'A', 3, 100_000, { lots: [{ lotNo: 'L1', expDate: '2026-12-05', qty: 3 }] })], context: { docDate: '2026-11-29' } },
    output: { discounts: [], gifts: [{ sku: 'Q', qty: 1 }], total: 0, touched: ['a'], noPrice: [], detail: { orderAmount: 300_000, tierMin: 300_000, times: 1 } } },
];

// ── Khuôn ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const commonDocs = [
  { name: 'validFrom / validTo', type: 'YYYY-MM-DD', required: false, doc: 'Thời gian chương trình' },
  { name: 'priority', type: 'số nguyên', required: false, doc: 'Mặc định 0; lớn tính trước' },
  { name: 'exclusive', type: 'boolean', required: false, doc: 'Áp riêng: dòng đã dùng thì chương trình sau không áp' },
  { name: 'conditions', type: 'object', required: false, doc: 'weekdays[1..7], timeFrom / timeTo (HH:MM), minOrderAmount, couponCodes[], birthdayMonth, memberLevels[]' },
  { name: 'legalCapPct', type: 'số 0–100 | null', required: false, doc: 'Trần NĐ81 (mặc định 50 % tiền dòng); null = miễn' },
  { name: 'scope', type: '{ skus?, groupCodes?, brandCodes? }', required: false, doc: 'Phạm vi: mã trong skus, hoặc khớp mọi chiều nhóm (kể cả nhóm cha) / nhãn đã khai; bộ tính tự tra nhóm / nhãn ở danh mục' },
  { name: 'zGifts', type: 'string[]', required: false, doc: 'NT-BH-121: mã quà tách sang bill Z (không lên hoá đơn); chỉ quà, không đổi cách tính' },
  { name: 'noVatGifts', type: 'string[]', required: false, doc: 'NT-BH-124: mã quà bỏ tích Xuất VAT (không hoá đơn, không kê khai GTGT); đơn / phiếu áp chương trình kế thừa. zGifts (NT-BH-121) cũ cùng nghĩa' },
  { name: 'noVatItems', type: 'string[]', required: false, doc: 'NT-BH-124: mã hàng (hàng mua / được giảm) bỏ tích Xuất VAT; đơn / phiếu áp chương trình kế thừa' },
  { name: 'requireCustomer', type: '(phone|name|address|taxCode|email|birthday)[]', required: false, doc: 'NT-BH-133: trường khách bắt buộc khi đơn được áp chương trình; không đổi cách tính (máy bán chặn thanh toán, module pos kiểm lại)' },
  { name: 'accounts', type: '{ discount?, giftCogs? }', required: false, doc: 'NT-BH-133: hạch toán thủ công — TK giảm giá (Nợ, doanh thu ghi theo giá trước giảm) và TK giá vốn quà; vắng = theo Quy tắc hạch toán' },
];
const scopeStep = 'phạm vi: dòng có sku ∈ scope.skus, hoặc (groupCodes trống hoặc giao lines[].groupCodes) và (brandCodes trống hoặc chứa lines[].brandCode); thiếu nhóm / nhãn của dòng → chặn (cửa nạp: không xác định)';
const lineInput = 'lines[]: { lineKey, sku, qty, itemId?, price?, groupCodes? (nhóm + nhóm cha, bộ tính điền), brandCode? (bộ tính điền) }; context?';
const dateIssues = (p: { validFrom?: string; validTo?: string }) => (p.validFrom && p.validTo && p.validTo < p.validFrom ? [{ path: 'validTo', message: 'Ngày kết thúc trước ngày bắt đầu' }] : []);
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K9): giờ kết thúc trước giờ bắt đầu = khung qua đêm (conditionsBlock xử lý); chỉ chặn hai giờ trùng nhau (đóng góp)
const timeIssues = (p: { conditions?: { timeFrom?: string; timeTo?: string } }) => (p.conditions?.timeFrom && p.conditions.timeTo && p.conditions.timeTo === p.conditions.timeFrom ? [{ path: 'conditions.timeTo', message: 'Giờ kết thúc trùng giờ bắt đầu' }] : []);
const ascending = (xs: number[]) => xs.every((x, i) => i === 0 || x > xs[i - 1]!);
const keyOf = (t: { sku: string; itemId?: string }) => t.itemId ?? `sku:${t.sku}`;
const dupIssue = (list: { sku: string; itemId?: string }[], path: string, what: string) => (new Set(list.map(keyOf)).size !== list.length ? [{ path, message: `Một mã chỉ khai một lần trong ${what}` }] : []);
const treat = (o: PromoOutputV2): Treatment[] => [
  ...(o.gifts.length ? [{ on: 'gift', reasonCode: 'XTA1.4', confirmed: false }] : []),
  ...(o.total > 0 ? [{ on: 'discount', reasonCode: 'GGHB', confirmed: false }] : []),
];
const promoWindow = (p: { validFrom?: string; validTo?: string }) => ({ from: p.validFrom, to: p.validTo });
const explainOf = (title: string) => (_p: unknown, o: PromoOutputV2) =>
  o.indeterminate ? `${title}: không tính được (thiếu dữ liệu)`
    : o.pendingChoice ? `${title}: chờ chọn ${o.pendingChoice.choose} quà trong ${o.pendingChoice.options.map((x) => x.sku).join(', ')}${o.pendingChoice.problem ? ` — ${o.pendingChoice.problem}` : ''}`
      : o.blocked ? `${title}: ${o.blocked}`
        : o.gifts.length ? `${title}: tặng ${o.gifts.map((g) => `${g.qty} ${g.sku}`).join(', ')}`
          : `${title}: giảm ${vnd(o.total)} trên ${o.discounts.length} dòng`;

export const salePriceLines: RuleContract<PriceLinesParams, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.price_lines@2', domain: 'sale', title: 'Giá riêng từng mã (nhiều mã, mỗi mã một giá / một bậc)', params: priceLinesParams,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p), ...dupIssue(p.lines, 'lines', 'chương trình'),
    ...p.lines.flatMap((e, i) => {
      if (e.tiers) {
        return [
          ...(hasWay(e) ? [{ path: `lines.${i}`, message: `${e.sku}: đã khai bậc thì không khai thêm cách giảm của dòng` }] : []),
          ...(!ascending(e.tiers.map((t) => t.min)) ? [{ path: `lines.${i}.tiers`, message: `${e.sku}: các bậc phải tăng dần, không trùng mức` }] : []),
          ...e.tiers.flatMap((t, j) => (wayCount(t) === 1 ? [] : [{ path: `lines.${i}.tiers.${j}`, message: `${e.sku}: mỗi bậc chọn đúng một cách giảm: pct, amountPerUnit hoặc unitPrice` }])),
        ];
      }
      return wayCount(e) === 1 ? [] : [{ path: `lines.${i}`, message: `${e.sku}: chọn đúng một cách giảm (pct, amountPerUnit, unitPrice) hoặc khai bậc` }];
    }),
  ],
  window: promoWindow, evaluate: evaluatePriceLines, explain: explainOf('Giá riêng từng mã'), treatment: treat,
  describe: () => ({
    params: [...commonDocs,
      { name: 'basis', type: "'qty' | 'amount'", required: false, doc: 'Xét bậc theo số lượng (mặc định) hay tiền của chính mã đó' },
      { name: 'lines', type: '[{ sku, itemId?, pct | amountPerUnit | unitPrice, tiers?[{ min, pct | amountPerUnit | unitPrice }], maxQty? }]', required: true, doc: '1–500 mã; mỗi mã một cách giảm hoặc một bảng bậc riêng; maxQty = số lượng tối đa được giảm trên một chứng từ' }],
    spec: {
      input: lineInput,
      steps: ['kiểm điều kiện chung', scopeStep, 'mỗi dòng giỏ thuộc dòng chương trình ĐẦU TIÊN khớp (itemId nếu có, không thì sku)',
        'mỗi dòng chương trình: base = Σ qty (hoặc Σ tiền) các dòng giỏ của nó; có tiers thì lấy bậc cao nhất min ≤ base, không có bậc thì không giảm',
        'giảm từng dòng giỏ theo cách của dòng / bậc trên min(qty, phần maxQty còn lại), kẹp [0, tiền phần đó], làm tròn đồng'],
      output: 'PromoOutput (discounts theo dòng; detail.entries[{ sku, base, tierMin? }])',
    },
    vectors: priceLinesVectors,
  }),
};

export const saleBuyXGetYV2: RuleContract<BuyXGetYV2Params, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.buy_x_get_y@2', domain: 'sale', title: 'Mua nhiều mã tặng quà (quà lựa chọn)', params: buyXGetYV2Params,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p), ...dupIssue(p.buy.items, 'buy.items', 'phần mua'), ...dupIssue(p.get.options, 'get.options', 'danh sách quà'),
    ...(p.buy.mode === 'any' && p.buy.qty === undefined ? [{ path: 'buy.qty', message: 'Kiểu "mua bất kỳ" cần tổng số lượng phải mua' }] : []),
    ...(p.buy.mode !== 'any' && !p.buy.items.length ? [{ path: 'buy.items', message: 'Kiểu "mua đủ từng mã" / "mỗi mã tính riêng" cần danh sách mã phải mua' }] : []),
    ...(p.buy.mode !== 'any' ? p.buy.items.flatMap((t, i) => (t.qty === undefined ? [{ path: `buy.items.${i}.qty`, message: `${t.sku}: kiểu "mua đủ từng mã" cần số lượng của mã` }] : [])) : []),
    ...(!p.buy.items.length && !(p.scope?.skus?.length || p.scope?.groupCodes?.length || p.scope?.brandCodes?.length) ? [{ path: 'buy.items', message: 'Chưa khai mã phải mua hoặc phạm vi (nhóm / nhãn)' }] : []),
    ...(p.get.choose > p.get.options.length ? [{ path: 'get.choose', message: `Số quà được chọn (${p.get.choose}) lớn hơn số quà khai (${p.get.options.length})` }] : []),
    ...(p.maxGiftQty !== undefined && p.maxGiftQty < Math.min(...p.get.options.map((o) => o.qty)) ? [{ path: 'maxGiftQty', message: 'Trần quà nhỏ hơn số quà một lần — chính sách không bao giờ tặng đủ' }] : []),
  ],
  window: promoWindow, evaluate: evaluateBuyXGetYV2, explain: explainOf('Mua tặng quà'), treatment: treat,
  describe: () => ({
    params: [...commonDocs,
      // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: tài liệu khuôn — lọc lô của mã mua, lọc lô hàng tính tổng đơn (đóng góp)
      { name: 'buy.items', type: '[{ sku, itemId?, qty?, lotFilter? }]', required: false, doc: '0–50 mã phải mua; trống = mọi dòng trong phạm vi. lotFilter (như price_lines@2): chỉ đếm phần số lượng thuộc lô khớp; dòng chưa biết lô → chặn (cửa nạp: không xác định)' },
      { name: 'buy.mode', type: "'any' | 'all' | 'each'", required: false, doc: 'any (mặc định): Σ số lượng các mã ≥ buy.qty; all: đủ items[].qty từng mã; each: mỗi mã tính riêng (plugin cũ), số lần = Σ floor(SL mã / items[].qty)' },
      { name: 'buy.qty', type: 'number > 0', required: false, doc: 'Tổng số lượng một lần (kiểu any)' },
      { name: 'get.options', type: '[{ sku, itemId?, qty }]', required: true, doc: '1–20 món quà, số lượng một lần' },
      { name: 'get.choose', type: 'số nguyên 1..options', required: false, doc: 'Khách chọn bao nhiêu món (mặc định 1); bằng số món khai = tặng hết, không cần chọn' },
      { name: 'repeat', type: 'boolean', required: false, doc: 'Mặc định true' },
      { name: 'maxGiftQty', type: 'number > 0', required: false, doc: 'Trần tổng số lượng quà trên một chứng từ (theo thứ tự danh sách quà)' }],
    spec: {
      input: `${lineInput} — context.giftChoice: mã quà đã chọn cho chương trình này`,
      steps: ['kiểm điều kiện chung', scopeStep, 'dòng mua = dòng trong phạm vi khớp một buy.items (trống = mọi dòng trong phạm vi)',
        'any: times = floor(Σ qty / buy.qty + 1e-9); all: times = min floor(qty mã / items[].qty + 1e-9); each: times = Σ floor(qty mã / items[].qty + 1e-9); repeat = false → times ≤ 1',
        'options ≤ choose → tặng hết; không thì cần context.giftChoice: trống → pendingChoice; có mã ngoài options / số mã ≠ choose → pendingChoice + problem',
        'quà = món đã chọn theo thứ tự options, qty = round4(times × qty); kẹp maxGiftQty theo thứ tự', 'cửa nạp (lenient) cần chọn mà không biết lựa chọn → indeterminate'],
      output: 'PromoOutput + pendingChoice?{ choose, times, options[], problem? }',
    },
    vectors: buyXGetYV2Vectors,
  }),
};

export const saleOrderGiftV2: RuleContract<OrderGiftV2Params, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.order_gift@2', domain: 'sale', title: 'Quà theo tổng đơn (nhân bội số)', params: orderGiftV2Params,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p),
    ...(!ascending(p.tiers.map((t) => t.minOrder)) ? [{ path: 'tiers', message: 'Các bậc tổng đơn phải tăng dần, không trùng mức' }] : []),
    ...(p.multiply && p.tiers.some((t) => t.minOrder <= 0) ? [{ path: 'tiers', message: 'Nhân bội số cần ngưỡng tổng đơn > 0 ở mọi bậc' }] : []),
    ...(!p.multiply && p.maxTimes !== undefined ? [{ path: 'maxTimes', message: 'Số lần tối đa chỉ dùng khi bật nhân bội số' }] : []),
  ],
  window: promoWindow, evaluate: evaluateOrderGiftV2, explain: explainOf('Quà tổng đơn'), treatment: treat,
  describe: () => ({
    params: [...commonDocs,
      { name: 'tiers', type: '[{ minOrder, gifts[{ sku, itemId?, qty }] }]', required: true, doc: 'Quà của bậc cao nhất đạt được' },
      { name: 'multiply', type: 'boolean', required: false, doc: 'Bật: tặng floor(tổng đơn / ngưỡng bậc) lần quà' },
      { name: 'maxTimes', type: 'số nguyên > 0', required: false, doc: 'Trần số lần khi nhân bội số' },
      { name: 'choose', type: 'số nguyên 1..20', required: false, doc: 'Bậc có nhiều quà hơn choose → khách chọn choose món (context.giftChoice); vắng = tặng hết' },
      { name: 'lotFilter', type: '{ expWithinDays? | expMonth? | expYear? | lotNos? }', required: false, doc: 'Chỉ tiền phần hàng (trong phạm vi) thuộc lô khớp được cộng vào tổng đơn xét quà; dòng chưa biết lô → chặn (cửa nạp: không xác định)' }],
    spec: {
      input: lineInput,
      steps: [scopeStep, 'tổng đơn = Σ tiền trọn các dòng trong phạm vi (thiếu giá ở cửa nạp → không xác định)', 'kiểm điều kiện chung',
        'bậc cao nhất có minOrder ≤ tổng đơn', 'times = multiply ? min(floor(tổng đơn / minOrder), maxTimes) : 1; quà = qty × times (round4)'],
      output: 'PromoOutput (detail.times)',
    },
    vectors: orderGiftV2Vectors,
  }),
};

// ── d) Combo bộ sản phẩm (pool) — loại 13 của plugin cũ (NT-BH-049, S-CD-16) ─────────────────────────────────────────────
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: khuôn pool_combo@2 — mua đủ N mã KHÁC NHAU trong pool thì giảm % mọi dòng pool; chưa đủ thì giảm theo bậc SL từng mã (đóng góp)
export const poolComboParams = z.object({
  ...common,
  /** Các mã thuộc pool (1–500). */
  skus: z.array(sku).min(1).max(500),
  /** Bậc theo số lượng của CHÍNH mã đó (mua cùng mã) — áp khi chưa đủ combo. */
  qtyTiers: z.array(z.object({ min: pos, pct: z.number().positive().max(100) }).strict()).max(20).default([]),
  /** Combo: đủ `minDistinct` mã khác nhau thì giảm `pct` % trên mọi dòng pool. */
  combo: z.object({ minDistinct: z.number().int().min(1).max(500), pct: z.number().positive().max(100) }).strict().optional(),
  // [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: chỉ áp MỘT cách tính — 'qty' = chỉ bậc số lượng (mua cùng mã), 'combo' = chỉ quy tắc combo (mua khác nhau); vắng = như cũ (đủ combo thì combo, chưa đủ thì bậc) (đóng góp)
  /** Chỉ áp một cách tính: qty = chỉ bậc số lượng; combo = chỉ quy tắc combo. Vắng = combo trước, chưa đủ combo thì bậc số lượng. */
  only: z.enum(['qty', 'combo']).optional(),
}).strict();
export type PoolComboParams = z.infer<typeof poolComboParams>;

export function evaluatePoolCombo(p: PoolComboParams, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  const ls = input.lines.filter((l) => okQty(l.qty) && p.skus.includes(l.sku));
  if (!ls.length) return empty({ blocked: 'giỏ không có mã nào của combo' });
  const noPrice = ls.filter((l) => !hasPrice(l)).map((l) => l.lineKey);
  if (noPrice.length && ctx?.lenient) return empty({ indeterminate: true });
  const priced = ls.filter(hasPrice);
  const distinct = new Set(ls.map((l) => l.sku)).size;
  const touched = ls.map((l) => l.lineKey);
  const discounts: PromoDiscount[] = [];
  const pctOff = (l: PromoLineV2, pct: number) => Math.min(Math.round(l.qty * l.price!), Math.round((Math.round(l.qty * l.price!) * pct) / 100));
  const comboOn = p.only !== 'qty' && Boolean(p.combo && distinct >= p.combo.minDistinct);
  if (comboOn) {
    for (const l of priced) { const amount = pctOff(l, p.combo!.pct); if (amount > 0) discounts.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, amount }); }
  } else if (p.only !== 'combo') {
    const tiers = [...p.qtyTiers].sort((a, b) => a.min - b.min);
    for (const s of new Set(priced.map((l) => l.sku))) {
      const mine = priced.filter((l) => l.sku === s);
      const q = r4(ls.filter((l) => l.sku === s).reduce((t, l) => t + l.qty, 0));
      const tier = [...tiers].reverse().find((t) => q >= t.min - EPS);
      if (!tier) continue;
      for (const l of mine) { const amount = pctOff(l, tier.pct); if (amount > 0) discounts.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, amount }); }
    }
  }
  const total = discounts.reduce((t, d) => t + d.amount, 0);
  const detail = { distinct, combo: comboOn };
  if (!discounts.length) {
    const why = p.only === 'qty' || !p.combo ? 'chưa mã nào đạt bậc số lượng'
      : p.only === 'combo' ? `mới ${distinct} mã khác nhau, cần ${p.combo.minDistinct}`
      : `mới ${distinct} mã khác nhau, cần ${p.combo.minDistinct}; chưa mã nào đạt bậc số lượng`;
    return empty({ blocked: why, touched, noPrice, detail });
  }
  return { discounts, gifts: [], total, touched, noPrice, detail };
}

export const poolComboVectors: V<PoolComboParams>[] = [
  { name: 'pool A, B, C; combo 2 mã khác nhau giảm 20 % — A 100.000 + B 50.000 → giảm 20.000 + 10.000',
    params: { ...base, skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 } },
    input: { lines: [L('a', 'A', 1, 100_000), L('b', 'B', 1, 50_000), L('x', 'X', 1, 10_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 20_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 10_000 }], gifts: [], total: 30_000, touched: ['a', 'b'], noPrice: [], detail: { distinct: 2, combo: true } } },
  { name: 'chưa đủ combo — 3 A (100.000) đạt bậc 2 cái giảm 10 % → 30.000',
    params: { ...base, skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 } },
    input: { lines: [L('a', 'A', 3, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 30_000 }], gifts: [], total: 30_000, touched: ['a'], noPrice: [], detail: { distinct: 1, combo: false } } },
  { name: 'chưa đủ combo, chưa đạt bậc — 1 A → không giảm',
    params: { ...base, skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 } },
    input: { lines: [L('a', 'A', 1, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: ['a'], noPrice: [], blocked: 'mới 1 mã khác nhau, cần 2; chưa mã nào đạt bậc số lượng', detail: { distinct: 1, combo: false } } },
  // NT-BH-133: chỉ áp một cách tính.
  { name: 'NT-BH-133: chỉ bậc số lượng — 3 A + 1 B đủ 2 mã khác nhau nhưng không xét combo → chỉ A giảm 10 %',
    params: { ...base, skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 }, only: 'qty' },
    input: { lines: [L('a', 'A', 3, 100_000), L('b', 'B', 1, 50_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 30_000 }], gifts: [], total: 30_000, touched: ['a', 'b'], noPrice: [], detail: { distinct: 2, combo: false } } },
  { name: 'NT-BH-133: chỉ combo — 3 A + 1 B → 20 % cả hai mã',
    params: { ...base, skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 }, only: 'combo' },
    input: { lines: [L('a', 'A', 3, 100_000), L('b', 'B', 1, 50_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 60_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 10_000 }], gifts: [], total: 70_000, touched: ['a', 'b'], noPrice: [], detail: { distinct: 2, combo: true } } },
  { name: 'NT-BH-133: chỉ combo, chưa đủ mã — 3 A đạt bậc số lượng nhưng không giảm',
    params: { ...base, skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 }, only: 'combo' },
    input: { lines: [L('a', 'A', 3, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: ['a'], noPrice: [], blocked: 'mới 1 mã khác nhau, cần 2', detail: { distinct: 1, combo: false } } },
];

export const salePoolCombo: RuleContract<PoolComboParams, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.pool_combo@2', domain: 'sale', title: 'Combo bộ sản phẩm (mua đủ nhiều mã khác nhau)', params: poolComboParams,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p),
    ...(new Set(p.skus).size !== p.skus.length ? [{ path: 'skus', message: 'Một mã chỉ khai một lần trong pool' }] : []),
    ...(!ascending(p.qtyTiers.map((t) => t.min)) ? [{ path: 'qtyTiers', message: 'Các bậc số lượng phải tăng dần, không trùng mức' }] : []),
    ...(!p.combo && !p.qtyTiers.length ? [{ path: 'combo', message: 'Khai quy tắc combo hoặc ít nhất một bậc số lượng' }] : []),
    ...(p.only === 'qty' && !p.qtyTiers.length ? [{ path: 'qtyTiers', message: 'Chọn "chỉ theo số lượng" thì phải khai ít nhất một bậc số lượng' }] : []),
    ...(p.only === 'combo' && !p.combo ? [{ path: 'combo', message: 'Chọn "chỉ theo combo" thì phải khai quy tắc combo' }] : []),
    ...(p.combo && p.combo.minDistinct > p.skus.length ? [{ path: 'combo.minDistinct', message: `Số mã khác nhau tối thiểu (${p.combo.minDistinct}) lớn hơn số mã trong pool (${p.skus.length})` }] : []),
  ],
  window: promoWindow, evaluate: evaluatePoolCombo, explain: explainOf('Combo bộ sản phẩm'), treatment: treat,
  describe: () => ({
    params: [...commonDocs,
      { name: 'skus', type: 'string[]', required: true, doc: '1–500 mã thuộc pool' },
      { name: 'qtyTiers', type: '[{ min, pct }]', required: false, doc: 'Bậc theo số lượng của chính mã (chưa đủ combo)' },
      { name: 'combo', type: '{ minDistinct, pct }', required: false, doc: 'Đủ minDistinct mã khác nhau → giảm pct % mọi dòng pool' },
      { name: 'only', type: "'qty' | 'combo'", required: false, doc: 'NT-BH-133: chỉ áp một cách tính — qty = chỉ bậc số lượng, combo = chỉ quy tắc combo; vắng = combo trước, chưa đủ thì bậc' }],
    spec: {
      input: lineInput,
      steps: ['kiểm điều kiện chung', 'dòng pool = dòng có mã trong skus', 'distinct = số mã khác nhau của dòng pool',
        'only ≠ qty và distinct ≥ combo.minDistinct → giảm combo.pct % tiền từng dòng pool (làm tròn đồng)',
        'không thì (only ≠ combo) từng mã: SL mã ≥ bậc cao nhất có min ≤ SL → giảm pct % tiền các dòng của mã'],
      output: 'PromoOutput (detail { distinct, combo })',
    },
    vectors: poolComboVectors,
  }),
};

// ── e) Combo bộ sản phẩm (pool) bản 3 — hai mục cùng dạng bảng nhiều mức, giảm % hoặc giảm tiền (NT-BH-143) ──────────────────────
// [2026-12-24 04:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: khuôn mới pool_combo@3 — bậc số lượng và quy tắc combo đều nhiều mức, mỗi mức giảm % HOẶC
// giảm tiền mỗi đơn vị nhỏ nhất (chốt 24/12 câu 4); đủ số lượng tối thiểu mới áp, EPS chỉ khử sai số dấu phẩy động (chốt 24/12 câu 3); @2 giữ
// nguyên. Sửa tệp có chữ ký kiến trúc: Võ Hoàng đóng dấu giao quyền (đóng góp)
const poolWay = { pct: z.number().positive().max(100).optional(), amountPerUnit: pos.optional() };
export const poolComboV3Params = z.object({
  ...common,
  /** Các mã thuộc pool (1–500). */
  skus: z.array(sku).min(1).max(500),
  /** Chỉ áp một cách tính (NT-BH-133): qty = chỉ bậc số lượng; combo = chỉ quy tắc combo. Vắng = combo trước, chưa đủ combo thì bậc số lượng. */
  only: z.enum(['qty', 'combo']).optional(),
  /** Bậc theo số lượng của CHÍNH mã đó (đơn vị nhỏ nhất); mỗi bậc giảm % hoặc giảm tiền mỗi đơn vị nhỏ nhất. */
  qtyTiers: z.array(z.object({ min: pos, ...poolWay }).strict()).max(20).default([]),
  /** Mức combo: đủ `minDistinct` mã khác nhau thì giảm trên mọi dòng pool; lấy mức lớn nhất đạt được. */
  comboTiers: z.array(z.object({ minDistinct: z.number().int().min(1).max(500), ...poolWay }).strict()).max(20).default([]),
}).strict();
export type PoolComboV3Params = z.infer<typeof poolComboV3Params>;

export function evaluatePoolComboV3(p: PoolComboV3Params, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  const ls = input.lines.filter((l) => okQty(l.qty) && p.skus.includes(l.sku));
  if (!ls.length) return empty({ blocked: 'giỏ không có mã nào của combo' });
  const noPrice = ls.filter((l) => !hasPrice(l)).map((l) => l.lineKey);
  if (noPrice.length && ctx?.lenient) return empty({ indeterminate: true });
  const priced = ls.filter(hasPrice);
  const distinct = new Set(ls.map((l) => l.sku)).size;
  const touched = ls.map((l) => l.lineKey);
  const discounts: PromoDiscount[] = [];
  const off = (l: PromoLineV2, w: Way) => { const amount = discountOf(l.qty, l.price!, w); if (amount > 0) discounts.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, amount }); };
  const comboTier = p.only === 'qty' ? undefined : [...p.comboTiers].sort((a, b) => a.minDistinct - b.minDistinct).reverse().find((t) => distinct >= t.minDistinct);
  const tiers: { sku: string; min: number }[] = [];
  if (comboTier) for (const l of priced) off(l, comboTier);
  else if (p.only !== 'combo') {
    const qt = [...p.qtyTiers].sort((a, b) => a.min - b.min);
    for (const s of new Set(priced.map((l) => l.sku))) {
      const q = r4(ls.filter((l) => l.sku === s).reduce((t, l) => t + l.qty, 0));
      // Chốt 24/12 câu 3: phải đủ `min` — EPS chỉ khử sai số dấu phẩy động (0,1 + 0,2), không phải dung sai.
      const tier = [...qt].reverse().find((t) => q >= t.min - EPS);
      if (!tier) continue;
      tiers.push({ sku: s, min: tier.min });
      for (const l of priced.filter((x) => x.sku === s)) off(l, tier);
    }
  }
  const total = discounts.reduce((t, d) => t + d.amount, 0);
  const detail = { distinct, combo: Boolean(comboTier), ...(comboTier ? { comboTier: comboTier.minDistinct } : {}), tiers };
  if (!discounts.length) {
    const need = p.comboTiers.length ? Math.min(...p.comboTiers.map((t) => t.minDistinct)) : 0;
    const why = p.only === 'qty' || !p.comboTiers.length ? 'chưa mã nào đạt bậc số lượng'
      : p.only === 'combo' ? `mới ${distinct} mã khác nhau, cần ${need}`
      : `mới ${distinct} mã khác nhau, cần ${need}; chưa mã nào đạt bậc số lượng`;
    return empty({ blocked: why, touched, noPrice, detail });
  }
  return { discounts, gifts: [], total, touched, noPrice, detail };
}

const pool3 = (over: Partial<PoolComboV3Params> = {}): PoolComboV3Params => ({
  ...base, skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }, { min: 5, amountPerUnit: 8_000 }], comboTiers: [{ minDistinct: 2, pct: 5 }, { minDistinct: 3, amountPerUnit: 6_000 }], ...over,
});
/** Bộ ca chuẩn NT-BH-143 §4 (A 100.000, B 50.000, C 40.000 / cái). */
export const poolComboV3Vectors: V<PoolComboV3Params>[] = [
  { name: 'NT-BH-143 V1: 1 A + 1 B → combo mức 2 mã, 5 % → 5.000 + 2.500', params: pool3(),
    input: { lines: [L('a', 'A', 1, 100_000), L('b', 'B', 1, 50_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 5_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 2_500 }], gifts: [], total: 7_500, touched: ['a', 'b'], noPrice: [],
      detail: { distinct: 2, combo: true, comboTier: 2, tiers: [] } } },
  { name: 'NT-BH-143 V2: 1 A + 1 B + 2 C → combo mức 3 mã, 6.000 đ mỗi SP → 24.000', params: pool3(),
    input: { lines: [L('a', 'A', 1, 100_000), L('b', 'B', 1, 50_000), L('c', 'C', 2, 40_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 6_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 6_000 }, { lineKey: 'c', sku: 'C', qty: 2, amount: 12_000 }], gifts: [], total: 24_000, touched: ['a', 'b', 'c'], noPrice: [],
      detail: { distinct: 3, combo: true, comboTier: 3, tiers: [] } } },
  { name: 'NT-BH-143 V3: 3 A → chưa đủ combo; bậc 2 cái 10 % → 30.000', params: pool3(),
    input: { lines: [L('a', 'A', 3, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 30_000 }], gifts: [], total: 30_000, touched: ['a'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'A', min: 2 }] } } },
  { name: 'NT-BH-143 V4: 6 B → bậc 5 cái, 8.000 đ mỗi cái → 48.000', params: pool3(),
    input: { lines: [L('b', 'B', 6, 50_000)] },
    output: { discounts: [{ lineKey: 'b', sku: 'B', qty: 6, amount: 48_000 }], gifts: [], total: 48_000, touched: ['b'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'B', min: 5 }] } } },
  { name: 'NT-BH-143 V5: 1 C (40.000), mức giảm 50.000 đ mỗi SP → trần = tiền dòng 40.000', params: pool3({ qtyTiers: [{ min: 1, amountPerUnit: 50_000 }], comboTiers: [] }),
    input: { lines: [L('c', 'C', 1, 40_000)] },
    output: { discounts: [{ lineKey: 'c', sku: 'C', qty: 1, amount: 40_000 }], gifts: [], total: 40_000, touched: ['c'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'C', min: 1 }] } } },
  { name: 'NT-BH-143 V6: 3 A + 1 B, chỉ theo số lượng → không xét combo; A bậc 2 cái 10 % → 30.000', params: pool3({ only: 'qty' }),
    input: { lines: [L('a', 'A', 3, 100_000), L('b', 'B', 1, 50_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 3, amount: 30_000 }], gifts: [], total: 30_000, touched: ['a', 'b'], noPrice: [], detail: { distinct: 2, combo: false, tiers: [{ sku: 'A', min: 2 }] } } },
  { name: 'NT-BH-143 V8: D hộp 12.000, giỏ 1 Thùng (24 hộp — giỏ gửi theo đơn vị nhỏ nhất), từ 1 giảm 5.000 đ mỗi SP → 120.000',
    params: { ...base, skus: ['D'], qtyTiers: [{ min: 1, amountPerUnit: 5_000 }], comboTiers: [] },
    input: { lines: [L('d', 'D', 24, 12_000)] },
    output: { discounts: [{ lineKey: 'd', sku: 'D', qty: 24, amount: 120_000 }], gifts: [], total: 120_000, touched: ['d'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'D', min: 1 }] } } },
  { name: 'NT-BH-143 V9: E theo Gam, bậc từ 500 g (0,5 kg) giảm 10 %; giỏ 480 g → chưa đủ, không dung sai',
    params: { ...base, skus: ['E'], qtyTiers: [{ min: 500, pct: 10 }], comboTiers: [] },
    input: { lines: [L('e', 'E', 480, 300)] },
    output: { discounts: [], gifts: [], total: 0, touched: ['e'], noPrice: [], blocked: 'chưa mã nào đạt bậc số lượng', detail: { distinct: 1, combo: false, tiers: [] } } },
  { name: 'NT-BH-143 T8: A theo Kg (số lẻ), bậc từ 1,5 kg 10 %; giỏ 1,6 kg × 100.000 → 16.000',
    params: { ...base, skus: ['A'], qtyTiers: [{ min: 1.5, pct: 10 }], comboTiers: [] },
    input: { lines: [L('a', 'A', 1.6, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1.6, amount: 16_000 }], gifts: [], total: 16_000, touched: ['a'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'A', min: 1.5 }] } } },
  { name: 'NT-BH-143 T8: như trên, giỏ 1,49 kg → không áp',
    params: { ...base, skus: ['A'], qtyTiers: [{ min: 1.5, pct: 10 }], comboTiers: [] },
    input: { lines: [L('a', 'A', 1.49, 100_000)] },
    output: { discounts: [], gifts: [], total: 0, touched: ['a'], noPrice: [], blocked: 'chưa mã nào đạt bậc số lượng', detail: { distinct: 1, combo: false, tiers: [] } } },
  { name: 'NT-BH-143: số lẻ cộng nhiều dòng 0,1 + 0,2 kg đạt bậc 0,3 kg (EPS khử sai số dấu phẩy động)',
    params: { ...base, skus: ['A'], qtyTiers: [{ min: 0.3, pct: 10 }], comboTiers: [] },
    input: { lines: [L('a1', 'A', 0.1, 100_000), L('a2', 'A', 0.2, 100_000)] },
    output: { discounts: [{ lineKey: 'a1', sku: 'A', qty: 0.1, amount: 1_000 }, { lineKey: 'a2', sku: 'A', qty: 0.2, amount: 2_000 }], gifts: [], total: 3_000, touched: ['a1', 'a2'], noPrice: [], detail: { distinct: 1, combo: false, tiers: [{ sku: 'A', min: 0.3 }] } } },
];

const wayIssues = (rows: Way[], path: string, what: string) => rows.flatMap((t, i) => (wayCount(t) === 1 ? [] : [{ path: `${path}.${i}`, message: `${what} ${i + 1}: chọn đúng một cách giảm — % hoặc số tiền mỗi sản phẩm` }]));
const notAscending = (xs: number[], path: string, what: string) => xs.flatMap((x, i) => (i > 0 && !(x > xs[i - 1]!) ? [{ path: `${path}.${i}`, message: `${what} ${i + 1}: các mức phải tăng dần, không trùng` }] : []));
const poolWayDoc = 'pct (0–100] HOẶC amountPerUnit (đồng giảm mỗi đơn vị nhỏ nhất; trần = tiền dòng)';

export const salePoolComboV3: RuleContract<PoolComboV3Params, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.pool_combo@3', domain: 'sale', title: 'Combo bộ sản phẩm nhiều mức (giảm % hoặc giảm tiền)', params: poolComboV3Params,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p),
    ...(new Set(p.skus).size !== p.skus.length ? [{ path: 'skus', message: 'Một mã chỉ khai một lần trong pool' }] : []),
    ...wayIssues(p.qtyTiers, 'qtyTiers', 'Mức số lượng'), ...wayIssues(p.comboTiers, 'comboTiers', 'Mức combo'),
    ...notAscending(p.qtyTiers.map((t) => t.min), 'qtyTiers', 'Mức số lượng'), ...notAscending(p.comboTiers.map((t) => t.minDistinct), 'comboTiers', 'Mức combo'),
    ...p.comboTiers.flatMap((t, i) => (t.minDistinct > p.skus.length ? [{ path: `comboTiers.${i}`, message: `Mức combo ${i + 1}: số mã khác nhau (${t.minDistinct}) lớn hơn số mã trong pool (${p.skus.length})` }] : [])),
    ...(!p.comboTiers.length && !p.qtyTiers.length ? [{ path: 'comboTiers', message: 'Khai ít nhất một mức combo hoặc một mức số lượng' }] : []),
    ...(p.only === 'qty' && !p.qtyTiers.length ? [{ path: 'qtyTiers', message: 'Chọn "chỉ theo số lượng" thì phải khai ít nhất một mức số lượng' }] : []),
    ...(p.only === 'combo' && !p.comboTiers.length ? [{ path: 'comboTiers', message: 'Chọn "chỉ theo combo" thì phải khai ít nhất một mức combo' }] : []),
  ],
  window: promoWindow, evaluate: evaluatePoolComboV3, treatment: treat,
  // Bảng khuyến mại của máy bán in câu này (NT-BH-143 T7: "Combo 3 mã").
  explain: (_p, o) => {
    const tier = o.detail?.comboTier;
    return o.indeterminate || o.blocked || !o.discounts.length ? explainOf('Combo bộ sản phẩm')(_p, o)
      : `${typeof tier === 'number' ? `Combo ${tier} mã` : 'Combo bộ sản phẩm — theo số lượng'}: giảm ${vnd(o.total)} trên ${o.discounts.length} dòng`;
  },
  describe: () => ({
    params: [...commonDocs,
      { name: 'skus', type: 'string[]', required: true, doc: '1–500 mã thuộc pool' },
      { name: 'only', type: "'qty' | 'combo'", required: false, doc: 'Chỉ áp một cách tính (NT-BH-133); vắng = combo trước, chưa đủ thì bậc số lượng' },
      { name: 'qtyTiers', type: '[{ min, pct | amountPerUnit }]', required: false, doc: `Bậc theo số lượng của chính mã (đơn vị nhỏ nhất, số lẻ được); mỗi bậc ${poolWayDoc}` },
      { name: 'comboTiers', type: '[{ minDistinct, pct | amountPerUnit }]', required: false, doc: `Mức combo theo số mã khác nhau; mỗi mức ${poolWayDoc}` }],
    spec: {
      input: lineInput,
      steps: ['kiểm điều kiện chung', 'dòng pool = dòng có mã trong skus', 'distinct = số mã khác nhau của dòng pool',
        'only ≠ qty: mức combo = mức có minDistinct lớn nhất ≤ distinct → giảm mọi dòng pool theo mức đó',
        'không có mức combo và only ≠ combo: từng mã, SL mã (Σ, round4) ≥ min − 1e-9 của bậc cao nhất → giảm các dòng của mã theo bậc (1e-9 chỉ khử sai số dấu phẩy động, không dung sai)',
        'giảm một dòng: pct → round(tiền dòng × pct / 100); amountPerUnit → round(qty × amountPerUnit); kẹp [0, tiền dòng]'],
      output: 'PromoOutput (detail { distinct, combo, comboTier?, tiers[{ sku, min }] })',
    },
    vectors: poolComboV3Vectors,
  }),
};

// ── f) Combo giá cố định — nhiều bộ, mỗi bộ một giá trọn (NT-BH-144, R-COMBO) ─────────────────────────────────────────────
// [2026-12-24 04:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: khuôn mới combo@2 — nhiều bộ trong một chương trình; bộ = các mã + số lượng (ĐVT khai, quy về đơn
// vị nhỏ nhất) + giá trọn bộ; bộ xét theo thứ tự khai, hàng đã vào bộ trước không dùng lại; tiền giảm của bộ chia về dòng hàng thật theo tỉ lệ giá bán
// (`distribute`) — combo không phải mặt hàng (R-COMBO-1, R-COMBO-3); đủ số lượng mới thành bộ (chốt 24/12 câu 3); combo@1 giữ nguyên.
// Sửa tệp có chữ ký kiến trúc: Võ Hoàng đóng dấu giao quyền (đóng góp)
const bundleItem = z.object({
  sku, itemId: itemId.optional(),
  /** Số lượng theo `unit` (vắng = đơn vị nhỏ nhất); số lẻ được. */
  qty: pos,
  unit: z.object({ name: z.string().trim().min(1).max(32), ratio: pos }).strict().optional(),
}).strict();
export const comboV2Params = z.object({
  ...common,
  /** Chốt 25/12 (B5): combo giá cố định mặc định ÁP RIÊNG — dòng đã vào bộ thì chương trình tính sau không giảm chồng (khách trả đúng giá bộ). */
  exclusive: z.boolean().default(true),
  bundles: z.array(z.object({
    /** Mã bộ, duy nhất trong chương trình (định danh combo = mã chương trình + mã bộ, R-COMBO-2). */
    code: z.string().trim().min(1).max(32),
    /** Tên in trên bill / bảng khuyến mại. */
    name: z.string().trim().min(1).max(120),
    items: z.array(bundleItem).min(1).max(20),
    /** Giá trọn bộ, gồm thuế. */
    price: money,
    /** Tối đa số bộ / đơn; vắng = không giới hạn. */
    maxTimes: z.number().int().min(1).optional(),
  }).strict()).min(1).max(50),
}).strict();
export type ComboV2Params = z.infer<typeof comboV2Params>;

/** Số lượng của thành phần quy về đơn vị nhỏ nhất. */
const baseQty = (i: { qty: number; unit?: { ratio: number } }) => r4(i.qty * (i.unit?.ratio ?? 1));
const qtyText = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
// [2026-12-25 08:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 (chốt 25/12 B3): lý do "Thiếu 0,02 kg Thịt ba chỉ để thành bộ …" — tên + ĐVT từ danh mục (bộ tính điền
// `context.itemNames`), thiếu thì in mã; ĐVT = ĐVT khai ở thành phần, vắng = ĐVT gốc của mặt hàng. Cùng chốt: B2 discounts[].qty = SL thuộc bộ; B4 explain giữ
// lý do bộ chưa thành; B5 mặc định áp riêng + trần NĐ81 theo cả bộ (selfCapped). Sửa tệp có chữ ký kiến trúc: Võ Hoàng đóng dấu giao quyền (đóng góp)
const nameText = (t: { sku: string }, ctx: PromoContextV2 | undefined) => ctx?.itemNames?.[t.sku]?.name?.trim() || t.sku;
const unitText = (t: { sku: string; unit?: { name: string } }, ctx: PromoContextV2 | undefined) =>
  (t.unit?.name ?? ctx?.itemNames?.[t.sku]?.unit ?? '').trim().toLocaleLowerCase('vi-VN');
/** Một bộ đã áp (detail.bundles[]): dòng góp hàng + SL thuộc bộ + tiền giảm chia vào dòng; `cappedFrom` = giảm theo giá bộ trước khi kẹp trần NĐ81. */
export type ComboBundleOut = {
  code: string; name: string; times: number; discount: number; cappedFrom?: number; capPct?: number; retail?: number; price?: number;
  lines: { lineKey: string; qty: number; amount: number }[];
};

export function evaluateComboV2(p: ComboV2Params, input: PromoInputV2): PromoOutputV2 {
  const ctx = input.context;
  const blocked = conditionsBlock(p.conditions, ctx, orderAmountOf(input.lines.filter((l) => okQty(l.qty))));
  if (blocked) return empty({ blocked });
  const items = p.bundles.flatMap((b) => b.items);
  const ls = input.lines.filter((l) => okQty(l.qty) && items.some((t) => matches(t, l)));
  if (!ls.length) return empty({ blocked: 'giỏ không có mã nào của combo' });
  const noPrice = ls.filter((l) => !hasPrice(l)).map((l) => l.lineKey);
  if (noPrice.length) return ctx?.lenient ? empty({ indeterminate: true }) : empty({ blocked: 'combo — cần đơn giá các dòng', noPrice });
  // Số lượng còn lại của từng dòng (bộ trước ăn hàng thì bộ sau không dùng lại).
  const left = new Map(ls.map((l) => [l.lineKey, l.qty]));
  const perLine = new Map<string, number>();
  const used = new Map<string, number>();
  const bundles: ComboBundleOut[] = [];
  const reasons: string[] = [];
  // Bộ đã ăn hàng của mã (để lý do bộ sau nói "đã vào bộ …" thay vì chỉ "thiếu").
  const eatenBy = new Map<string, string[]>();
  const keyOf = (t: { sku: string; itemId?: string }) => t.itemId ?? t.sku;
  const capPct = p.legalCapPct ?? null;
  for (const b of p.bundles) {
    const avail = (t: z.infer<typeof bundleItem>) => r4(ls.filter((l) => matches(t, l)).reduce((s, l) => s + left.get(l.lineKey)!, 0));
    let times = Math.min(...b.items.map((t) => Math.floor(avail(t) / baseQty(t) + EPS)));
    if (b.maxTimes !== undefined) times = Math.min(times, b.maxTimes);
    if (times <= 0) {
      if (b.items.some((t) => avail(t) > EPS)) {
        const short = b.items.filter((t) => avail(t) + EPS < baseQty(t)).map((t) => {
          const k = t.unit?.ratio ?? 1;
          const unit = unitText(t, ctx);
          const miss = `${qtyText(r4((baseQty(t) - avail(t)) / k))}${unit ? ` ${unit}` : ''} ${nameText(t, ctx)}`;
          const inCart = r4(ls.filter((l) => matches(t, l)).reduce((s, l) => s + l.qty, 0));
          const by = inCart > avail(t) + EPS ? [...new Set(eatenBy.get(keyOf(t)) ?? [])] : [];
          return by.length ? `${miss} (đã vào bộ ${by.join(', ')})` : miss;
        });
        reasons.push(`Thiếu ${short.join(', ')} để thành bộ ${b.name}`);
      }
      continue;
    }
    // Phần hàng thuộc các bộ: mỗi thành phần lấy số lượng × số bộ theo thứ tự dòng.
    const parts = new Map<string, { lineKey: string; sku: string; qty: number; gross: number }>();
    const take = new Map<string, number>();
    for (const t of b.items) {
      let need = r4(baseQty(t) * times);
      for (const l of ls.filter((x) => matches(t, x))) {
        if (need <= EPS) break;
        const q = r4(Math.min(left.get(l.lineKey)! - (take.get(l.lineKey) ?? 0), need));
        if (q <= EPS) continue;
        need = r4(need - q);
        take.set(l.lineKey, r4((take.get(l.lineKey) ?? 0) + q));
        const cur = parts.get(l.lineKey);
        parts.set(l.lineKey, { lineKey: l.lineKey, sku: l.sku, qty: r4((cur?.qty ?? 0) + q), gross: 0 });
      }
    }
    for (const x of parts.values()) x.gross = Math.round(x.qty * ls.find((l) => l.lineKey === x.lineKey)!.price!);
    const retail = [...parts.values()].reduce((s, x) => s + x.gross, 0);
    const want = retail - times * b.price;
    if (want <= 0) { reasons.push(`${b.name}: giá bộ ${vnd(b.price)} không thấp hơn giá lẻ ${vnd(Math.round(retail / times))}`); continue; }
    // Chốt 25/12 (B5): trần NĐ81 xét trên CẢ BỘ (giá lẻ phần hàng thuộc bộ), không theo từng dòng; giảm ≤ trần thì khách trả đúng giá bộ.
    const cap = capPct === null ? Infinity : Math.floor((retail * capPct) / 100);
    const discount = Math.min(want, cap);
    if (discount <= 0) { reasons.push(`${b.name}: trần khuyến mại ${capPct} % — không giảm được`); continue; }
    for (const [k, q] of take) left.set(k, r4(left.get(k)! - q));
    const shares = new Map(distribute(discount, [...parts.values()]).map((d) => [d.lineKey, d.amount]));
    for (const [k, a] of shares) perLine.set(k, (perLine.get(k) ?? 0) + a);
    for (const x of parts.values()) used.set(x.lineKey, r4((used.get(x.lineKey) ?? 0) + x.qty));
    for (const t of b.items) eatenBy.set(keyOf(t), [...(eatenBy.get(keyOf(t)) ?? []), b.name]);
    bundles.push({ code: b.code, name: b.name, times, discount, ...(discount < want ? { cappedFrom: want, capPct: capPct!, retail, price: times * b.price } : {}),
      lines: [...parts.values()].map((x) => ({ lineKey: x.lineKey, qty: x.qty, amount: shares.get(x.lineKey) ?? 0 })) });
  }
  if (!bundles.length) return empty({ blocked: reasons.join('; ') || 'chưa đủ một bộ nào', detail: { bundles: [], ...(reasons.length ? { reasons } : {}) } });
  // Chốt 25/12 (B2): SL được giảm của dòng = phần thuộc các bộ đã áp (không phải cả dòng) — hạn mức "SL hàng được giảm" đếm theo số này.
  const discounts: PromoDiscount[] = ls.filter((l) => perLine.has(l.lineKey)).map((l) => ({ lineKey: l.lineKey, sku: l.sku, qty: used.get(l.lineKey)!, amount: perLine.get(l.lineKey)! }));
  const total = discounts.reduce((s, d) => s + d.amount, 0);
  return { discounts, gifts: [], total, touched: ls.filter((l) => used.has(l.lineKey)).map((l) => l.lineKey), noPrice: [], selfCapped: true,
    detail: { bundles, ...(reasons.length ? { reasons } : {}) } };
}

/** Bộ ca chuẩn NT-BH-144 §4: bí 60.000 / quả; thịt 360 đ / g (360.000 / kg); hành 50 đ / g. */
const BI_THIT = { code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', items: [{ sku: 'BI-DO', qty: 1 }, { sku: 'THIT', qty: 0.5, unit: { name: 'Kg', ratio: 1000 } }], price: 200_000 };
const BI_HANH = { code: 'BO-BI-HANH', name: 'Bí đỏ + hành 200 g', items: [{ sku: 'BI-DO', qty: 1 }, { sku: 'HANH', qty: 0.2, unit: { name: 'Kg', ratio: 1000 } }], price: 65_000 };
const combo2 = (bundles: ComboV2Params['bundles'] = [BI_THIT]): ComboV2Params => ({ ...base, bundles });
const bi = (n: number) => L('bi', 'BI-DO', n, 60_000);
const thit = (g: number) => L('thit', 'THIT', g, 360);
export const comboV2Vectors: V<ComboV2Params>[] = [
  { name: 'NT-BH-144 V1: 1 bí + 0,5 kg thịt → 1 bộ, giảm 40.000 (bí 10.000 · thịt 30.000)', params: combo2(), input: { lines: [bi(1), thit(500)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, amount: 10_000 }, { lineKey: 'thit', sku: 'THIT', qty: 500, amount: 30_000 }], gifts: [], total: 40_000, touched: ['bi', 'thit'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, discount: 40_000, lines: [{ lineKey: 'bi', qty: 1, amount: 10_000 }, { lineKey: 'thit', qty: 500, amount: 30_000 }] }] } } },
  { name: 'NT-BH-144 V2: 1 bí + 0,52 kg thịt → 1 bộ; 20 g thịt dư giá thường (SL được giảm của dòng thịt = 500 g thuộc bộ)', params: combo2(), input: { lines: [bi(1), thit(520)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, amount: 10_000 }, { lineKey: 'thit', sku: 'THIT', qty: 500, amount: 30_000 }], gifts: [], total: 40_000, touched: ['bi', 'thit'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, discount: 40_000, lines: [{ lineKey: 'bi', qty: 1, amount: 10_000 }, { lineKey: 'thit', qty: 500, amount: 30_000 }] }] } } },
  { name: 'NT-BH-144 V3: 1 bí + 0,48 kg thịt → không thành bộ (thiếu 20 g, không dung sai)', params: combo2(), input: { lines: [bi(1), thit(480)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'Thiếu 0,02 kg THIT để thành bộ Bí đỏ + thịt 500 g',
      detail: { bundles: [], reasons: ['Thiếu 0,02 kg THIT để thành bộ Bí đỏ + thịt 500 g'] } } },
  { name: 'NT-BH-144 V4: 2 bí + 1,1 kg thịt → 2 bộ, giảm 80.000', params: combo2(), input: { lines: [bi(2), thit(1100)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 2, amount: 20_000 }, { lineKey: 'thit', sku: 'THIT', qty: 1000, amount: 60_000 }], gifts: [], total: 80_000, touched: ['bi', 'thit'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 2, discount: 80_000, lines: [{ lineKey: 'bi', qty: 2, amount: 20_000 }, { lineKey: 'thit', qty: 1000, amount: 60_000 }] }] } } },
  { name: 'NT-BH-144 V5: như V4, tối đa 1 bộ / đơn → giảm 40.000; SL được giảm 1 bí + 500 g', params: combo2([{ ...BI_THIT, maxTimes: 1 }]), input: { lines: [bi(2), thit(1100)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, amount: 10_000 }, { lineKey: 'thit', sku: 'THIT', qty: 500, amount: 30_000 }], gifts: [], total: 40_000, touched: ['bi', 'thit'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, discount: 40_000, lines: [{ lineKey: 'bi', qty: 1, amount: 10_000 }, { lineKey: 'thit', qty: 500, amount: 30_000 }] }] } } },
  { name: 'NT-BH-144 V6: hai bộ dùng chung bí — 2 bí + 0,5 kg thịt + 0,2 kg hành → bộ 1 giảm 40.000, bộ 2 giảm 5.000 (bí 4.286 · hành 714)',
    params: combo2([BI_THIT, BI_HANH]), input: { lines: [bi(2), thit(500), L('hanh', 'HANH', 200, 50)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 2, amount: 14_286 }, { lineKey: 'thit', sku: 'THIT', qty: 500, amount: 30_000 }, { lineKey: 'hanh', sku: 'HANH', qty: 200, amount: 714 }], gifts: [], total: 45_000, touched: ['bi', 'thit', 'hanh'], noPrice: [], selfCapped: true,
      detail: { bundles: [
        { code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, discount: 40_000, lines: [{ lineKey: 'bi', qty: 1, amount: 10_000 }, { lineKey: 'thit', qty: 500, amount: 30_000 }] },
        { code: 'BO-BI-HANH', name: 'Bí đỏ + hành 200 g', times: 1, discount: 5_000, lines: [{ lineKey: 'bi', qty: 1, amount: 4_286 }, { lineKey: 'hanh', qty: 200, amount: 714 }] }] } } },
  { name: 'NT-BH-144 V7: giá bộ 260.000 cao hơn giá lẻ 240.000 → không áp, báo lý do', params: combo2([{ ...BI_THIT, price: 260_000 }]), input: { lines: [bi(1), thit(500)] },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'Bí đỏ + thịt 500 g: giá bộ 260.000 không thấp hơn giá lẻ 240.000',
      detail: { bundles: [], reasons: ['Bí đỏ + thịt 500 g: giá bộ 260.000 không thấp hơn giá lẻ 240.000'] } } },
  { name: 'NT-BH-144: bộ 1 thiếu, bộ 2 vẫn áp — 1 bí + 0,2 kg hành (không thịt) → chỉ bộ 2, lý do bộ 1 vẫn giữ',
    params: combo2([BI_THIT, BI_HANH]), input: { lines: [bi(1), L('hanh', 'HANH', 200, 50)] },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, amount: 4_286 }, { lineKey: 'hanh', sku: 'HANH', qty: 200, amount: 714 }], gifts: [], total: 5_000, touched: ['bi', 'hanh'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-HANH', name: 'Bí đỏ + hành 200 g', times: 1, discount: 5_000, lines: [{ lineKey: 'bi', qty: 1, amount: 4_286 }, { lineKey: 'hanh', qty: 200, amount: 714 }] }],
        reasons: ['Thiếu 0,5 kg THIT để thành bộ Bí đỏ + thịt 500 g'] } } },
  { name: 'NT-BH-144: cửa nạp (lenient) dòng thiếu giá → không xác định', params: combo2(), input: { lines: [L('bi', 'BI-DO', 1), thit(500)], context: { lenient: true } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], indeterminate: true } },
  // [2026-12-25 08:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 25/12: B2 (SL được giảm = phần thuộc bộ), B3 (lý do tên + ĐVT, hàng đã vào bộ trước), B4 (lý do bộ chưa thành vẫn
  // giữ khi đã có bộ áp), B5 (trần NĐ81 theo cả bộ) (đóng góp)
  { name: 'NT-BH-144 B2: 3 khoai + 3 miến, bộ 1 khoai + 1 miến tối đa 1 bộ → SL được giảm 1 + 1 = 2 (không phải 6)',
    params: combo2([{ code: 'KM', name: 'Khoai + miến', items: [{ sku: 'KHOAI', qty: 1 }, { sku: 'MIEN', qty: 1 }], price: 120_000, maxTimes: 1 }]),
    input: { lines: [L('k', 'KHOAI', 3, 69_000), L('m', 'MIEN', 3, 69_000)] },
    output: { discounts: [{ lineKey: 'k', sku: 'KHOAI', qty: 1, amount: 9_000 }, { lineKey: 'm', sku: 'MIEN', qty: 1, amount: 9_000 }], gifts: [], total: 18_000, touched: ['k', 'm'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'KM', name: 'Khoai + miến', times: 1, discount: 18_000, lines: [{ lineKey: 'k', qty: 1, amount: 9_000 }, { lineKey: 'm', qty: 1, amount: 9_000 }] }] } } },
  { name: 'NT-BH-144 B3: lý do theo danh mục — "Thiếu 0,02 kg Thịt ba chỉ để thành bộ …"', params: combo2(),
    input: { lines: [bi(1), thit(480)], context: { itemNames: { 'BI-DO': { name: 'Bí đỏ', unit: 'Quả' }, THIT: { name: 'Thịt ba chỉ', unit: 'Gam' } } } },
    output: { discounts: [], gifts: [], total: 0, touched: [], noPrice: [], blocked: 'Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g',
      detail: { bundles: [], reasons: ['Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g'] } } },
  { name: 'NT-BH-144 B3/B4: 1 bí + 0,5 kg thịt + 0,2 kg hành — bí đã vào bộ 1; bộ 2 báo "đã vào bộ", lý do vẫn có khi bộ 1 áp',
    params: combo2([BI_THIT, BI_HANH]),
    input: { lines: [bi(1), thit(500), L('hanh', 'HANH', 200, 50)], context: { itemNames: { 'BI-DO': { name: 'Bí đỏ', unit: 'Quả' }, THIT: { name: 'Thịt ba chỉ', unit: 'Gam' }, HANH: { name: 'Hành lá', unit: 'Gam' } } } },
    output: { discounts: [{ lineKey: 'bi', sku: 'BI-DO', qty: 1, amount: 10_000 }, { lineKey: 'thit', sku: 'THIT', qty: 500, amount: 30_000 }], gifts: [], total: 40_000, touched: ['bi', 'thit'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1, discount: 40_000, lines: [{ lineKey: 'bi', qty: 1, amount: 10_000 }, { lineKey: 'thit', qty: 500, amount: 30_000 }] }],
        reasons: ['Thiếu 1 quả Bí đỏ (đã vào bộ Bí đỏ + thịt 500 g) để thành bộ Bí đỏ + hành 200 g'] } } },
  { name: 'NT-BH-144 B5: bộ giá lẻ 300.000 bán 160.000 (giảm 46,7 % ≤ trần 50 % cả bộ) → khách trả đúng 160.000',
    params: combo2([{ code: 'AB', name: 'Bộ A + B', items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], price: 160_000 }]),
    input: { lines: [L('a', 'A', 1, 200_000), L('b', 'B', 1, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 93_334 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 46_666 }], gifts: [], total: 140_000, touched: ['a', 'b'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'AB', name: 'Bộ A + B', times: 1, discount: 140_000, lines: [{ lineKey: 'a', qty: 1, amount: 93_334 }, { lineKey: 'b', qty: 1, amount: 46_666 }] }] } } },
  { name: 'NT-BH-144 B5: bộ giá lẻ 300.000 bán 120.000 (giảm 60 %) → kẹp trần 50 % CẢ BỘ = 150.000, khách trả 150.000, có lý do',
    params: combo2([{ code: 'AB', name: 'Bộ A + B', items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], price: 120_000 }]),
    input: { lines: [L('a', 'A', 1, 200_000), L('b', 'B', 1, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 100_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 50_000 }], gifts: [], total: 150_000, touched: ['a', 'b'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'AB', name: 'Bộ A + B', times: 1, discount: 150_000, cappedFrom: 180_000, capPct: 50, retail: 300_000, price: 120_000,
        lines: [{ lineKey: 'a', qty: 1, amount: 100_000 }, { lineKey: 'b', qty: 1, amount: 50_000 }] }] } } },
  { name: 'NT-BH-144 B5: như trên, chương trình Miễn trần (legalCapPct null) → khách trả đúng 120.000',
    params: { ...combo2([{ code: 'AB', name: 'Bộ A + B', items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], price: 120_000 }]), legalCapPct: null },
    input: { lines: [L('a', 'A', 1, 200_000), L('b', 'B', 1, 100_000)] },
    output: { discounts: [{ lineKey: 'a', sku: 'A', qty: 1, amount: 120_000 }, { lineKey: 'b', sku: 'B', qty: 1, amount: 60_000 }], gifts: [], total: 180_000, touched: ['a', 'b'], noPrice: [], selfCapped: true,
      detail: { bundles: [{ code: 'AB', name: 'Bộ A + B', times: 1, discount: 180_000, lines: [{ lineKey: 'a', qty: 1, amount: 120_000 }, { lineKey: 'b', qty: 1, amount: 60_000 }] }] } } },
];

export const saleComboV2: RuleContract<ComboV2Params, PromoInputV2, PromoOutputV2> = {
  id: 'sale.promo.combo@2', domain: 'sale', title: 'Combo giá cố định (nhiều bộ, mỗi bộ một giá trọn)', params: comboV2Params,
  publishChecks: (p) => [
    ...dateIssues(p), ...timeIssues(p),
    ...p.bundles.flatMap((b, i) => [
      ...(p.bundles.findIndex((x) => x.code.toUpperCase() === b.code.toUpperCase()) !== i ? [{ path: `bundles.${i}.code`, message: `Bộ ${i + 1}: mã bộ ${b.code} trùng bộ khác` }] : []),
      ...dupIssue(b.items, `bundles.${i}.items`, `bộ ${b.code}`),
      ...(!(b.price > 0) ? [{ path: `bundles.${i}.price`, message: `Bộ ${b.code}: giá trọn bộ phải lớn hơn 0` }] : []),
    ]),
  ],
  window: promoWindow, evaluate: evaluateComboV2, treatment: treat,
  // Bảng khuyến mại / bill của máy bán in câu này (NT-BH-144 §3.3: "Bí đỏ + thịt 500 g × 1: −40.000").
  // Chốt 25/12: B4 — đã có bộ áp vẫn nối lý do các bộ chưa thành ("Thiếu … để thành bộ …") để máy bán hiện cho thu ngân; B5 — bộ bị kẹp trần nêu rõ.
  explain: (_p, o) => {
    const bs = (o.detail?.bundles ?? []) as ComboBundleOut[];
    if (o.indeterminate || o.blocked || !bs.length) return explainOf('Combo giá cố định')(_p, o);
    const one = (b: ComboBundleOut) => `${b.name} × ${b.times}: −${vnd(b.discount)}${b.cappedFrom !== undefined
      ? ` (trần khuyến mại ${b.capPct} % giá lẻ ${vnd(b.retail ?? 0)}: khách trả ${vnd((b.retail ?? 0) - b.discount)}, chưa được giá bộ ${vnd(b.price ?? 0)})` : ''}`;
    const why = (o.detail?.reasons ?? []) as string[];
    // Chốt 26/12: tên bộ in đúng như khai — không thêm chữ "Combo" phía trước (tên bộ thường đã có).
    return `${bs.map(one).join('; ')}${why.length ? ` · ${why.join('; ')}` : ''}`;
  },
  describe: () => ({
    params: [...commonDocs.map((d) => (d.name === 'exclusive' ? { ...d, doc: 'Áp riêng — combo@2 MẶC ĐỊNH true (chốt 25/12): dòng đã vào bộ thì chương trình sau không giảm chồng' }
      : d.name === 'legalCapPct' ? { ...d, doc: 'Trần NĐ81 — combo@2 xét trên CẢ BỘ (mặc định 50 % giá lẻ phần hàng thuộc bộ); null = miễn' } : d)),
      { name: 'bundles', type: '[{ code, name, items[{ sku, itemId?, qty, unit?{ name, ratio } }], price, maxTimes? }]', required: true,
        doc: '1–50 bộ; mỗi bộ 1–20 thành phần (qty theo unit, vắng = đơn vị nhỏ nhất; số lẻ được), giá trọn bộ gồm thuế, tối đa số bộ / đơn' }],
    spec: {
      input: lineInput,
      steps: ['kiểm điều kiện chung', 'thiếu đơn giá dòng thuộc combo → chặn (cửa nạp: không xác định)',
        'bộ xét theo thứ tự khai; số bộ = min floor(SL còn lại của mã / (qty × ratio) + 1e-9), kẹp maxTimes (1e-9 chỉ khử sai số, không dung sai)',
        'phần hàng thuộc bộ lấy theo thứ tự dòng; giá lẻ = Σ round(SL phần × đơn giá); giảm = giá lẻ − số bộ × price; ≤ 0 → bộ không áp, hàng không bị giữ',
        'trần NĐ81 (legalCapPct, null = miễn) xét trên CẢ BỘ: giảm ≤ floor(giá lẻ phần thuộc bộ × legalCapPct / 100); vượt thì kẹp, ghi cappedFrom (selfCapped: Core không kẹp thêm theo dòng)',
        'chia tiền giảm của bộ về dòng theo tỉ lệ tiền phần hàng (distribute: phần dư cho dòng tiền lớn nhất); hàng đã vào bộ không dùng cho bộ sau',
        'discounts[].qty = SL của dòng thuộc các bộ đã áp (đơn vị nhỏ nhất) — hạn mức "SL hàng được giảm" đếm theo số này',
        'bộ chưa thành: "Thiếu <SL> <ĐVT> <tên> để thành bộ <tên bộ>" (tên / ĐVT gốc từ context.itemNames, vắng = mã); hàng đã vào bộ trước ghi "(đã vào bộ …)"'],
      output: 'PromoOutput (selfCapped; detail { bundles[{ code, name, times, discount, cappedFrom?, capPct?, retail?, price?, lines[{ lineKey, qty, amount }] }], reasons? })',
    },
    vectors: comboV2Vectors,
  }),
};

export const SALE_PROMO_V2_CONTRACTS = [salePriceLines, saleBuyXGetYV2, saleOrderGiftV2, salePoolCombo, salePoolComboV3, saleComboV2];
