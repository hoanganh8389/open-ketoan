/**
 * Chi phí khuyến mại theo chương trình (phiếu NT-BH-068) và quyết toán quà theo khách / từng lần nhận (NT-BH-069) — hàm thuần, không đọc
 * CSDL. Dùng chung: dòng quà trên chứng từ bán / trả (`GiftMove`), giá vốn bình quân tháng của cửa hàng có "tạm tính" (`costLookup`).
 * Tiền đồng (roundMoney), số lượng 4 số lẻ. Báo cáo nội bộ: không lên sổ.
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: tính chi phí khuyến mại, quyết toán quà (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

const add = (a: number, b: number) => roundMoney(a + b);
const addQty = (a: number, b: number) => Math.round((a + b) * 10_000) / 10_000;
const pct = (num: number, den: number) => (den ? Math.round((num / den) * 1000) / 10 : null);

/** Mã dòng đặc biệt (không phải mã chương trình BH18). */
export const LOYALTY_GIFT = '@diem-qua';
export const LOYALTY_VOUCHER = '@diem-voucher';
export const NO_PROGRAM = '@qua-khac';
export const SPECIAL_NAMES: Record<string, string> = {
  [LOYALTY_GIFT]: 'Đổi điểm — quà', [LOYALTY_VOUCHER]: 'Đổi điểm — voucher', [NO_PROGRAM]: 'Quà không gắn chương trình',
};
export const voucherKey = (campaignId: string) => `V:${campaignId}`;

// ── Giá vốn bình quân tháng + tạm tính ───────────────────────────────────────────────────────────────────────────────────
export type CostRow = { branchCode: string; year: number; month: number; sku: string; itemId: string | null; whType: string; unitCost: number };
/** Đơn giá vốn của một dòng quà: `provisional` = tháng bán chưa có giá, lấy tháng gần nhất (`month`); `unitCost` null = chưa có giá tháng nào. */
export type CostQuote = { unitCost: number | null; month: string | null; provisional: boolean };

const ym = (y: number, m: number) => y * 100 + m;
const ymText = (n: number) => `${Math.floor(n / 100)}-${String(n % 100).padStart(2, '0')}`;

/**
 * Tra đơn giá vốn (đồng / ĐVT nhỏ nhất) theo cửa hàng × tháng của ngày chứng từ × mặt hàng (định danh trước, mã sau; loại kho chung trước).
 * Tháng / mã chưa có giá → tháng gần nhất TRƯỚC có giá của cùng cửa hàng, không có thì tháng gần nhất SAU — "tạm tính" (NT-BH-068 T5).
 */
export function costLookup(rows: readonly CostRow[]) {
  // khoá cửa hàng|định danh hoặc cửa hàng|#mã → [tháng, đơn giá] xếp theo tháng.
  const by = new Map<string, Map<number, { cost: number; general: boolean }>>();
  const put = (k: string, month: number, cost: number, general: boolean) => {
    const m = by.get(k) ?? new Map<number, { cost: number; general: boolean }>();
    const old = m.get(month);
    if (!old || (general && !old.general)) m.set(month, { cost, general });
    by.set(k, m);
  };
  for (const r of rows) {
    const month = ym(r.year, r.month);
    if (r.itemId) put(`${r.branchCode}|${r.itemId}`, month, Number(r.unitCost), r.whType === '');
    put(`${r.branchCode}|#${r.sku}`, month, Number(r.unitCost), r.whType === '');
  }
  return (branchCode: string, sku: string, itemId: string | null | undefined, date: string): CostQuote => {
    const want = ym(Number(date.slice(0, 4)), Number(date.slice(5, 7)));
    const m = (itemId ? by.get(`${branchCode}|${itemId}`) : undefined) ?? by.get(`${branchCode}|#${sku}`);
    if (!m || !m.size) return { unitCost: null, month: null, provisional: false };
    const exact = m.get(want);
    if (exact) return { unitCost: exact.cost, month: ymText(want), provisional: false };
    const months = [...m.keys()].sort((a, b) => a - b);
    const before = months.filter((x) => x < want).at(-1);
    const pick = before ?? months.find((x) => x > want)!;
    return { unitCost: m.get(pick)!.cost, month: ymText(pick), provisional: true };
  };
}

// ── Dòng quà trên chứng từ (NT-BH-069 C11) ───────────────────────────────────────────────────────────────────────────────
export type GiftMove = {
  source: 'pos' | 'phieu-ban'; kind: 'sale' | 'return'; refId: string; refCode: string;
  /** Số chứng từ bán gốc (phiếu trả). */
  originalCode: string;
  date: string; branchCode: string; customerCode: string; customerName: string; phone: string;
  /** Mã chương trình (BH18), LOYALTY_GIFT (quà đổi điểm) hoặc NO_PROGRAM. */
  programKey: string;
  sku: string; itemId: string | null; name: string; unit: string;
  /** Số lượng theo ĐVT của chứng từ — âm với quà trả lại. */
  qty: number;
  /** Số lượng quy ĐVT nhỏ nhất — âm với quà trả lại. */
  baseQty: number;
  /** Giá bán lẻ hiện hành của cửa hàng theo ĐVT của dòng (gồm thuế); null = chưa có giá. */
  retailPrice?: number | null;
};
export type CostedGift = GiftMove & { unitCost: number | null; cost: number; costMonth: string | null; provisional: boolean; retailValue: number | null };

/** Gắn giá vốn (SL quy ĐVT nhỏ nhất × đơn giá vốn tháng) và trị giá bán lẻ cho dòng quà. Chưa có giá vốn → 0. */
export function costGifts(moves: readonly GiftMove[], lookup: ReturnType<typeof costLookup>): CostedGift[] {
  return moves.map((g) => {
    const q = lookup(g.branchCode, g.sku, g.itemId, g.date);
    return {
      ...g, unitCost: q.unitCost, cost: q.unitCost === null ? 0 : roundMoney(g.baseQty * q.unitCost), costMonth: q.month, provisional: q.provisional,
      retailValue: g.retailPrice === null || g.retailPrice === undefined ? null : roundMoney(g.retailPrice * g.qty),
    };
  });
}

/** Mã chương trình của dòng quà: mã trên dòng; quà đổi điểm (giftKey `lp:`) → LOYALTY_GIFT; không có → NO_PROGRAM. */
export function giftProgramOf(l: { giftKey?: string | null; policyKey?: string | null }): string {
  if (l.giftKey?.startsWith('lp:')) return LOYALTY_GIFT;
  return l.policyKey?.trim() || NO_PROGRAM;
}

// ── Voucher đổi điểm trên đơn máy bán (NT-BH-068 C4) ─────────────────────────────────────────────────────────────────────
type SnapLineV = { voucherDiscount?: number };
type SnapV = { usedVouchers?: string[]; lines?: SnapLineV[]; zBill?: { lines?: SnapLineV[] }; voucherUses?: { kind?: string; amount?: number }[] };

/**
 * Tiền voucher đổi điểm đã trừ trên đơn (gồm thuế): tổng `voucherDiscount` các dòng (gồm voucher đổi điểm + voucher TGS của module voucher)
 * trừ tiền voucher TGS (`voucherUses` kind discount). Đơn không dùng voucher đổi điểm (`usedVouchers` trống) → 0.
 */
export function pointVoucherAmount(s: SnapV): number {
  if (!s.usedVouchers?.length) return 0;
  const lines = [...(s.lines ?? []), ...(s.zBill?.lines ?? [])];
  const all = lines.reduce((t, l) => add(t, Number(l.voucherDiscount ?? 0)), 0);
  const tgs = (s.voucherUses ?? []).filter((v) => v.kind === 'discount').reduce((t, v) => add(t, Number(v.amount ?? 0)), 0);
  return Math.max(0, roundMoney(all - tgs));
}

// ── Chi phí theo chương trình (NT-BH-068) ────────────────────────────────────────────────────────────────────────────────
export type RowKind = 'promo' | 'voucher' | 'loyalty';
export type DocRef = { source: 'pos' | 'phieu-ban'; refId: string; refCode: string; date: string; branchCode: string; total: number };
/** Lượt dùng chương trình còn tính (promo_uses chưa trả lượt): tiền giảm gồm thuế. */
export type UseRow = { key: string; source: 'pos' | 'phieu-ban'; refId: string; discount: number };
export type VoucherRow = { campaignId: string; campaignName: string; issuer: 'tgs' | 'brand'; source: 'pos' | 'phieu-ban'; refId: string; refCode: string; date: string; branchCode: string; amount: number };
export type PointVoucherRow = { refId: string; amount: number };

/** Một chứng từ đóng góp vào một dòng báo cáo (chương trình / đợt voucher / đổi điểm). */
export type CostLine = {
  rowKey: string; rowKind: RowKind; source: 'pos' | 'phieu-ban'; refId: string; refCode: string; originalCode: string; kind: 'sale' | 'return';
  date: string; branchCode: string;
  /** Chứng từ bán có áp (đếm số đơn, doanh thu). */
  applied: boolean; revenue: number;
  discount: number; giftQty: number; giftCost: number; provisional: number; uncosted: number;
  voucherCount: number; voucherAmount: number; brandVoucher: boolean; pointsValue: number;
  /** Tổng chi phí = tiền giảm + giá vốn quà + voucher TGS + giá trị đổi điểm (voucher hãng không tính — T1). */
  cost: number;
};

export type CostInput = {
  uses: readonly UseRow[];
  gifts: readonly CostedGift[];
  vouchers: readonly VoucherRow[];
  pointVouchers: readonly PointVoucherRow[];
  /** Chứng từ bán theo `${source}:${refId}` — doanh thu, ngày, cửa hàng. */
  docs: ReadonlyMap<string, DocRef>;
  /** Lượt đã trả (trả cả đơn / huỷ / bỏ duyệt) theo `${mã}|${nguồn}:${id}` — chứng từ đó không đếm đơn / doanh thu cho chương trình (T9). */
  released?: ReadonlySet<string>;
};

const blank = (rowKey: string, rowKind: RowKind, d: { source: 'pos' | 'phieu-ban'; refId: string; refCode: string; date: string; branchCode: string }, kind: 'sale' | 'return', originalCode = ''): CostLine => ({
  rowKey, rowKind, source: d.source, refId: d.refId, refCode: d.refCode, originalCode, kind, date: d.date, branchCode: d.branchCode,
  applied: false, revenue: 0, discount: 0, giftQty: 0, giftCost: 0, provisional: 0, uncosted: 0, voucherCount: 0, voucherAmount: 0, brandVoucher: false, pointsValue: 0, cost: 0,
});

/** Gộp lượt dùng, dòng quà, voucher, voucher đổi điểm thành dòng đóng góp (chương trình × chứng từ). */
export function costLines(inp: CostInput): CostLine[] {
  const out = new Map<string, CostLine>();
  const get = (rowKey: string, rowKind: RowKind, d: DocRef | { source: 'pos' | 'phieu-ban'; refId: string; refCode: string; date: string; branchCode: string }, kind: 'sale' | 'return', originalCode = '') => {
    const k = `${rowKey}|${d.source}|${d.refId}|${kind}`;
    let l = out.get(k);
    if (!l) { l = blank(rowKey, rowKind, d, kind, originalCode); out.set(k, l); }
    return l;
  };
  const applyDoc = (l: CostLine, d: DocRef | undefined) => {
    if (l.kind !== 'sale' || l.applied) return;
    l.applied = true;
    l.revenue = d?.total ?? 0;
  };
  for (const u of inp.uses) {
    const d = inp.docs.get(`${u.source}:${u.refId}`);
    if (!d) continue; // chứng từ ngoài kỳ / ngoài phạm vi / chưa đọc được
    const l = get(u.key, 'promo', d, 'sale');
    applyDoc(l, d);
    l.discount = add(l.discount, u.discount);
  }
  for (const g of inp.gifts) {
    const loyalty = g.programKey === LOYALTY_GIFT;
    const l = get(g.programKey, loyalty ? 'loyalty' : 'promo', g, g.kind, g.originalCode);
    if (g.kind === 'sale' && !inp.released?.has(`${g.programKey}|${g.source}:${g.refId}`)) applyDoc(l, inp.docs.get(`${g.source}:${g.refId}`));
    l.giftQty = addQty(l.giftQty, g.baseQty);
    if (loyalty) l.pointsValue = add(l.pointsValue, g.cost); else l.giftCost = add(l.giftCost, g.cost);
    if (g.unitCost === null) l.uncosted += 1; else if (g.provisional) l.provisional += 1;
  }
  for (const v of inp.vouchers) {
    const d = inp.docs.get(`${v.source}:${v.refId}`);
    const l = get(voucherKey(v.campaignId), 'voucher', d ?? v, 'sale');
    applyDoc(l, d);
    l.voucherCount += 1;
    l.voucherAmount = add(l.voucherAmount, v.amount);
    l.brandVoucher = v.issuer === 'brand';
  }
  for (const p of inp.pointVouchers) {
    const d = inp.docs.get(`pos:${p.refId}`);
    if (!d || p.amount <= 0) continue;
    const l = get(LOYALTY_VOUCHER, 'loyalty', d, 'sale');
    applyDoc(l, d);
    l.pointsValue = add(l.pointsValue, p.amount);
  }
  for (const l of out.values()) l.cost = roundMoney(l.discount + l.giftCost + (l.brandVoucher ? 0 : l.voucherAmount) + l.pointsValue);
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.refCode.localeCompare(b.refCode) || a.rowKey.localeCompare(b.rowKey));
}

export type Metrics = {
  orders: number; revenue: number; discount: number; giftQty: number; giftCost: number; voucherCount: number; voucherAmount: number;
  pointsValue: number; cost: number; ratio: number | null; provisional: number; uncosted: number;
};
const zero = (): Metrics => ({ orders: 0, revenue: 0, discount: 0, giftQty: 0, giftCost: 0, voucherCount: 0, voucherAmount: 0, pointsValue: 0, cost: 0, ratio: null, provisional: 0, uncosted: 0 });

/** Cộng dòng đóng góp: số đơn / doanh thu đếm mỗi chứng từ một lần (một đơn áp hai chương trình không cộng trùng ở dòng tổng). */
function sum(lines: readonly CostLine[]): Metrics {
  const m = zero();
  const seen = new Set<string>();
  for (const l of lines) {
    const doc = `${l.source}:${l.refId}`;
    if (l.applied && !seen.has(doc)) { seen.add(doc); m.orders += 1; m.revenue = add(m.revenue, l.revenue); }
    m.discount = add(m.discount, l.discount); m.giftQty = addQty(m.giftQty, l.giftQty); m.giftCost = add(m.giftCost, l.giftCost);
    m.voucherCount += l.voucherCount; m.voucherAmount = add(m.voucherAmount, l.voucherAmount); m.pointsValue = add(m.pointsValue, l.pointsValue);
    m.cost = add(m.cost, l.cost); m.provisional += l.provisional; m.uncosted += l.uncosted;
  }
  m.ratio = pct(m.cost, m.revenue);
  return m;
}

export type ProgramRow = Metrics & { key: string; kind: RowKind; name: string; brandVoucher: boolean; shops: string };
export type ShopRow = Metrics & { key: string; branchCode: string };

const groupBy = <T>(xs: readonly T[], k: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of xs) { const key = k(x); m.set(key, [...(m.get(key) ?? []), x]); }
  return m;
};

/** Mỗi chương trình / đợt voucher / đổi điểm một dòng, xếp theo tổng chi phí giảm dần. */
export function promoCostByProgram(lines: readonly CostLine[], nameOf: (key: string) => string): ProgramRow[] {
  return [...groupBy(lines, (l) => l.rowKey)].map(([key, ls]) => ({
    key, kind: ls[0]!.rowKind, name: nameOf(key), brandVoucher: ls.some((l) => l.brandVoucher),
    shops: [...new Set(ls.map((l) => l.branchCode))].sort().join(', '), ...sum(ls),
  })).sort((a, b) => b.cost - a.cost || a.key.localeCompare(b.key));
}

/** Một chương trình theo cửa hàng. */
export function promoCostByShop(lines: readonly CostLine[], key: string): ShopRow[] {
  return [...groupBy(lines.filter((l) => l.rowKey === key), (l) => l.branchCode)].map(([branchCode, ls]) => ({ key, branchCode, ...sum(ls) }))
    .sort((a, b) => a.branchCode.localeCompare(b.branchCode));
}

/** Tổng cả báo cáo (đơn / doanh thu không đếm trùng). */
export const promoCostTotals = (lines: readonly CostLine[]) => sum(lines);

// ── Theo giai đoạn / so hai giai đoạn (checklist dòng 47) ────────────────────────────────────────────────────────────────
export type PeriodBy = 'month' | 'quarter';
export const METRICS = ['cost', 'orders', 'revenue', 'discount', 'giftQty', 'giftCost', 'voucherAmount', 'pointsValue'] as const;
export type MetricKey = typeof METRICS[number];

export const periodKey = (date: string, by: PeriodBy) => (by === 'month' ? date.slice(0, 7) : `${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`);

/** Các kỳ (tháng / quý) phủ khoảng ngày, theo thứ tự. */
export function periodsBetween(from: string, to: string, by: PeriodBy): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = ym(Number(to.slice(0, 4)), Number(to.slice(5, 7)));
  while (ym(y, m) <= end && out.length < 240) {
    const k = periodKey(`${y}-${String(m).padStart(2, '0')}-01`, by);
    if (out.at(-1) !== k) out.push(k);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

export type PivotRow = { key: string; kind: RowKind; name: string; branchCode: string; values: Record<string, number>; total: number };

/** Chương trình × cửa hàng (dòng) × kỳ (cột): giá trị một chỉ tiêu; cột cộng tính trên cả kỳ (đơn không đếm trùng giữa các tháng). */
export function promoCostPivot(lines: readonly CostLine[], o: { by: PeriodBy; metric: MetricKey; from: string; to: string; nameOf: (key: string) => string }): { periods: string[]; rows: PivotRow[] } {
  const periods = periodsBetween(o.from, o.to, o.by);
  const rows = [...groupBy(lines, (l) => `${l.rowKey}|${l.branchCode}`)].map(([, ls]) => {
    const values: Record<string, number> = {};
    for (const [p, pl] of groupBy(ls, (l) => periodKey(l.date, o.by))) values[p] = sum(pl)[o.metric];
    return { key: ls[0]!.rowKey, kind: ls[0]!.rowKind, name: o.nameOf(ls[0]!.rowKey), branchCode: ls[0]!.branchCode, values, total: sum(ls)[o.metric] };
  }).sort((a, b) => a.key.localeCompare(b.key) || a.branchCode.localeCompare(b.branchCode));
  return { periods, rows };
}

export type CompareRow = {
  key: string; kind: RowKind; name: string;
  orders1: number; orders2: number; revenue1: number; revenue2: number; cost1: number; cost2: number; ratio1: number | null; ratio2: number | null;
  costDiff: number; costPct: number | null; ordersDiff: number; revenueDiff: number;
};

/** So hai giai đoạn theo chương trình: số đơn, doanh thu, tổng chi phí, chi phí / doanh thu; chênh lệch kỳ 2 − kỳ 1, % so với kỳ 1. */
export function promoCostCompare(a: readonly CostLine[], b: readonly CostLine[], nameOf: (key: string) => string): CompareRow[] {
  const ga = groupBy(a, (l) => l.rowKey);
  const gb = groupBy(b, (l) => l.rowKey);
  const keys = [...new Set([...ga.keys(), ...gb.keys()])];
  return keys.map((key) => {
    const x = sum(ga.get(key) ?? []);
    const y = sum(gb.get(key) ?? []);
    const kind = (ga.get(key) ?? gb.get(key))![0]!.rowKind;
    return {
      key, kind, name: nameOf(key), orders1: x.orders, orders2: y.orders, revenue1: x.revenue, revenue2: y.revenue, cost1: x.cost, cost2: y.cost,
      ratio1: x.ratio, ratio2: y.ratio, costDiff: roundMoney(y.cost - x.cost), costPct: pct(y.cost - x.cost, x.cost), ordersDiff: y.orders - x.orders,
      revenueDiff: roundMoney(y.revenue - x.revenue),
    };
  }).sort((p, q) => Math.max(q.cost1, q.cost2) - Math.max(p.cost1, p.cost2) || p.key.localeCompare(q.key));
}

// ── Quyết toán quà (NT-BH-069) ───────────────────────────────────────────────────────────────────────────────────────────
export const RETAIL_CUSTOMER = 'Khách lẻ';
export type SettlementGroup = 'customer' | 'program' | 'sku' | 'shop';
export type SettlementRow = {
  key: string; label: string; extra: string;
  /** Số lần nhận = số chứng từ bán có quà (T1). */
  times: number; qtyIn: number; qtyBack: number; qtyNet: number; retailValue: number; cost: number; provisional: number; uncosted: number;
};

/** Tổng hợp quyết toán theo khách / chương trình / mã quà / cửa hàng (SL quy ĐVT nhỏ nhất). */
export function settlementSummary(gifts: readonly CostedGift[], by: SettlementGroup, nameOf: (key: string) => string): SettlementRow[] {
  const keyOf = (g: CostedGift) => (by === 'customer' ? g.customerCode || '' : by === 'program' ? g.programKey : by === 'sku' ? g.sku : g.branchCode);
  return [...groupBy(gifts, keyOf)].map(([key, gs]) => {
    const g0 = gs[0]!;
    const label = by === 'customer' ? (key ? gs.find((g) => g.customerName)?.customerName ?? '' : RETAIL_CUSTOMER) : by === 'program' ? nameOf(key) : by === 'sku' ? g0.name : key;
    const extra = by === 'customer' ? gs.find((g) => g.phone)?.phone ?? '' : by === 'sku' ? gs.find((g) => g.unit)?.unit ?? '' : '';
    const r: SettlementRow = { key, label, extra, times: new Set(gs.filter((g) => g.kind === 'sale').map((g) => `${g.source}:${g.refId}`)).size, qtyIn: 0, qtyBack: 0, qtyNet: 0, retailValue: 0, cost: 0, provisional: 0, uncosted: 0 };
    for (const g of gs) {
      if (g.baseQty >= 0) r.qtyIn = addQty(r.qtyIn, g.baseQty); else r.qtyBack = addQty(r.qtyBack, -g.baseQty);
      r.qtyNet = addQty(r.qtyNet, g.baseQty);
      r.retailValue = add(r.retailValue, g.retailValue ?? 0);
      r.cost = add(r.cost, g.cost);
      if (g.unitCost === null) r.uncosted += 1; else if (g.provisional) r.provisional += 1;
    }
    return r;
  }).sort((a, b) => b.cost - a.cost || a.key.localeCompare(b.key));
}

/** Lọc dòng quà quyết toán: chương trình (mã / tên), khách (mã / tên / SĐT), mã quà, nguồn quà — gõ một phần, không phân biệt hoa thường. */
export function filterGifts(gifts: readonly CostedGift[], f: { program?: string; customer?: string; sku?: string; source?: 'promo' | 'loyalty' }, nameOf: (key: string) => string): CostedGift[] {
  const has = (hay: string, needle?: string) => !needle || hay.toLowerCase().includes(needle.trim().toLowerCase());
  return gifts.filter((g) => has(`${g.programKey} ${nameOf(g.programKey)}`, f.program) && has(`${g.customerCode} ${g.customerName} ${g.phone}`, f.customer)
    && has(g.sku, f.sku) && (!f.source || (f.source === 'loyalty') === (g.programKey === LOYALTY_GIFT)));
}
