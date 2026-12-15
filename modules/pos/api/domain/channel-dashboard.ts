/**
 * Bảng điều hành theo kênh bán (phiếu NT-BH-075, BH16 thẻ "Theo kênh") — hàm thuần, không đọc CSDL: kỳ so sánh (cùng kỳ tháng trước / kỳ liền
 * trước / cùng kỳ năm trước), % thay đổi, gộp đơn máy bán + phiếu BH10 / BH11 theo kênh: số đơn, doanh thu, khuyến mại, trả hàng, thuần, đơn TB,
 * số khách, khách mới, doanh thu chưa thuế, giá vốn (bình quân tháng / tạm tính — hàm tra của NT-BH-068), lãi gộp; theo ngày online / offline;
 * top mặt hàng và từng cửa hàng của kênh. Tiền đồng (roundMoney). Báo cáo nội bộ: không lên sổ.
 */
// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: kỳ so sánh, gộp số theo kênh, lãi gộp tạm tính cho bảng điều hành BH16 (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { channelKey, type Channel, type ChannelKind } from './channels.js';
import { isNewIn } from './customer-report.js';
import type { CostQuote } from './promo-cost.js';

// ── Kỳ so sánh (KB2) ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type CompareMode = 'month' | 'prev' | 'year';
export const COMPARE_MODES = ['month', 'prev', 'year'] as const;
export const COMPARE_LABEL: Record<CompareMode, string> = { month: 'cùng kỳ tháng trước', prev: 'kỳ liền trước', year: 'cùng kỳ năm trước' };

const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthLen = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Số ngày của kỳ (gồm hai đầu). */
export const daysOf = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY) + 1;

/** Lùi `months` tháng: ngày không có ở tháng đích → ngày cuối tháng; ngày cuối tháng → ngày cuối tháng đích. */
function backMonths(date: string, months: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  const idx = y * 12 + (m - 1) - months;
  const ty = Math.floor(idx / 12);
  const tm = (idx % 12) + 1;
  const len = monthLen(ty, tm);
  const day = d === monthLen(y, m) ? len : Math.min(d, len);
  return `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Kỳ so sánh của kỳ `from..to` (KB2). */
export function compareRange(from: string, to: string, mode: CompareMode): { from: string; to: string } {
  if (mode === 'prev') {
    const prevTo = toMs(from) - DAY;
    return { from: toDay(prevTo - (daysOf(from, to) - 1) * DAY), to: toDay(prevTo) };
  }
  const n = mode === 'year' ? 12 : 1;
  return { from: backMonths(from, n), to: backMonths(to, n) };
}

/** % thay đổi so kỳ so sánh, 1 số lẻ; kỳ so = 0 → null ("mới" / không so được). */
export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}
const pct = (num: number, den: number) => (den ? Math.round((num / den) * 1000) / 10 : null);

// ── Số liệu nguồn ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Một dòng hàng của chứng từ: SL quy ĐVT nhỏ nhất (âm với hàng trả về), tiền gồm thuế, tiền chưa thuế. */
// [2026-12-14 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: chứng từ / dòng gộp sẵn trong CSDL — `count` số chứng từ, `n` số dòng gốc (mặc định 1) (đóng góp)
/** `n` = số dòng gốc gộp trong dòng này (dòng gộp sẵn ở CSDL; mặc định 1) — đếm dòng tạm tính / chưa có giá vốn. */
export type DashLine = { sku: string; name: string; itemId: string | null; baseQty: number; amount: number; net: number; isGift: boolean; n?: number };
/**
 * Một chứng từ trong kỳ: đơn máy bán / phiếu BH10 (`sale`) hoặc phiếu trả (`return`, kênh + khách của đơn gốc).
 * `revenue` = khách phải trả (gồm thuế, sau khuyến mại); `returns` = tiền hoàn (gồm thuế); `netBeforeTax` âm với phiếu trả.
 */
export type DashFact = {
  source: 'pos' | 'phieu-ban'; kind: 'sale' | 'return'; refId: string; date: string; branchCode: string; channel: string; customerCode: string;
  revenue: number; discount: number; returns: number; netBeforeTax: number; lines: DashLine[];
  /** Số chứng từ gộp trong dòng này (gộp sẵn ở CSDL; mặc định 1; 0 = dòng chỉ mang dòng hàng / khách). */
  count?: number;
};
export type CostOf = (branchCode: string, sku: string, itemId: string | null | undefined, date: string) => CostQuote;

export type Metrics = {
  orders: number; revenue: number; discount: number; returns: number; net: number; avgOrder: number | null;
  customers: number; newCustomers: number; netBeforeTax: number; cost: number; grossProfit: number; margin: number | null;
  provisional: number; uncosted: number;
};
export type Kpi = Metrics & { onlineNet: number; onlineShare: number | null };
export type ShopRow = { branchCode: string; orders: number; revenue: number; returns: number; net: number; grossProfit: number };
export type TopItem = { sku: string; name: string; qty: number; revenue: number };
export type ChannelRow = Metrics & {
  code: string; name: string; kind: ChannelKind | ''; share: number | null;
  prevOrders: number; prevNet: number; netChange: number | null; ordersChange: number | null;
  top: TopItem[]; shops: ShopRow[];
};
export type DayRow = { date: string; online: number; offline: number };

type Acc = Omit<Metrics, 'avgOrder' | 'customers' | 'newCustomers' | 'margin'> & { cust: Set<string>; fresh: Set<string> };
const acc = (): Acc => ({ orders: 0, revenue: 0, discount: 0, returns: 0, net: 0, netBeforeTax: 0, cost: 0, grossProfit: 0, provisional: 0, uncosted: 0, cust: new Set(), fresh: new Set() });

function addFact(a: Acc, f: DashFact, cost: { cost: number; provisional: number; uncosted: number }, isNew: boolean) {
  if (f.kind === 'sale') a.orders += f.count ?? 1;
  a.revenue = roundMoney(a.revenue + f.revenue);
  a.discount = roundMoney(a.discount + f.discount);
  a.returns = roundMoney(a.returns + f.returns);
  a.net = roundMoney(a.revenue - a.returns);
  a.netBeforeTax = roundMoney(a.netBeforeTax + f.netBeforeTax);
  a.cost = roundMoney(a.cost + cost.cost);
  a.grossProfit = roundMoney(a.netBeforeTax - a.cost);
  a.provisional += cost.provisional;
  a.uncosted += cost.uncosted;
  if (f.kind === 'sale' && f.customerCode) {
    a.cust.add(f.customerCode);
    if (isNew) a.fresh.add(f.customerCode);
  }
}
const done = ({ cust, fresh, ...a }: Acc): Metrics => ({
  ...a, avgOrder: a.orders ? roundMoney(a.revenue / a.orders) : null, customers: cust.size, newCustomers: fresh.size, margin: pct(a.grossProfit, a.netBeforeTax),
});

/** Giá vốn của một chứng từ: Σ SL quy ĐVT nhỏ nhất × đơn giá vốn tháng (tháng chưa tính → tạm tính; không có → chưa có giá vốn, tính 0). */
export function factCost(f: DashFact, costOf: CostOf): { cost: number; provisional: number; uncosted: number } {
  let cost = 0;
  let provisional = 0;
  let uncosted = 0;
  for (const l of f.lines) {
    if (!l.baseQty) continue;
    const q = costOf(f.branchCode, l.sku, l.itemId, f.date);
    if (q.unitCost === null) { uncosted += l.n ?? 1; continue; }
    if (q.provisional) provisional += l.n ?? 1;
    cost = roundMoney(cost + roundMoney(l.baseQty * q.unitCost));
  }
  return { cost, provisional, uncosted };
}

export type DashInput = {
  facts: readonly DashFact[];
  prevFacts: readonly DashFact[];
  channels: readonly Channel[];
  costOf: CostOf;
  /** Ngày mua đầu tiên trên toàn hệ thống của khách (KH2). */
  firstDates: ReadonlyMap<string, string>;
  range: { from: string; to: string };
  prevRange: { from: string; to: string };
  kind?: ChannelKind;
  top?: number;
};

type Summary = { total: Acc; online: Acc; byChannel: Map<string, Acc>; byShop: Map<string, Map<string, ShopRow>>; top: Map<string, Map<string, TopItem>>; days: Map<string, DayRow> };

function summarize(facts: readonly DashFact[], inp: DashInput, range: { from: string; to: string }): Summary {
  const kindOf = new Map(inp.channels.map((c) => [c.code, c.kind]));
  const s: Summary = { total: acc(), online: acc(), byChannel: new Map(), byShop: new Map(), top: new Map(), days: new Map() };
  for (const raw of facts) {
    const f = { ...raw, channel: channelKey(raw.channel) };
    const kind = kindOf.get(f.channel) ?? '';
    if (inp.kind && kind !== inp.kind) continue;
    const cost = factCost(f, inp.costOf);
    const isNew = Boolean(f.customerCode) && isNewIn(inp.firstDates.get(f.customerCode) ?? null, range);
    addFact(s.total, f, cost, isNew);
    if (kind === 'online') addFact(s.online, f, cost, isNew);
    const c = s.byChannel.get(f.channel) ?? acc();
    addFact(c, f, cost, isNew);
    s.byChannel.set(f.channel, c);
    // Từng cửa hàng của kênh.
    const shops = s.byShop.get(f.channel) ?? new Map<string, ShopRow>();
    const sh = shops.get(f.branchCode) ?? { branchCode: f.branchCode, orders: 0, revenue: 0, returns: 0, net: 0, grossProfit: 0 };
    sh.orders += f.kind === 'sale' ? f.count ?? 1 : 0;
    sh.revenue = roundMoney(sh.revenue + f.revenue);
    sh.returns = roundMoney(sh.returns + f.returns);
    sh.net = roundMoney(sh.revenue - sh.returns);
    sh.grossProfit = roundMoney(sh.grossProfit + f.netBeforeTax - cost.cost);
    shops.set(f.branchCode, sh);
    s.byShop.set(f.channel, shops);
    if (f.kind !== 'sale') continue;
    // Doanh thu theo ngày (trước trừ trả — T5), kênh chưa khai loại tính offline.
    const d = s.days.get(f.date) ?? { date: f.date, online: 0, offline: 0 };
    if (kind === 'online') d.online = roundMoney(d.online + f.revenue); else d.offline = roundMoney(d.offline + f.revenue);
    s.days.set(f.date, d);
    // Mặt hàng (dòng có tiền, không quà): SL quy ĐVT nhỏ nhất, doanh thu gồm thuế.
    const top = s.top.get(f.channel) ?? new Map<string, TopItem>();
    for (const l of f.lines) {
      if (l.isGift) continue;
      const t = top.get(l.sku) ?? { sku: l.sku, name: l.name, qty: 0, revenue: 0 };
      t.qty = Math.round((t.qty + l.baseQty) * 10_000) / 10_000;
      t.revenue = roundMoney(t.revenue + l.amount);
      top.set(l.sku, t);
    }
    s.top.set(f.channel, top);
  }
  return s;
}

/** Thẻ số tổng (thêm doanh thu thuần kênh online và % online). */
const kpiOf = (s: Summary): Kpi => {
  const m = done(s.total);
  const onlineNet = s.online.net;
  return { ...m, onlineNet, onlineShare: pct(onlineNet, m.net) };
};

const KPI_KEYS = ['orders', 'revenue', 'returns', 'net', 'avgOrder', 'customers', 'newCustomers', 'onlineShare', 'grossProfit', 'margin'] as const;
export type KpiChange = Record<typeof KPI_KEYS[number], number | null>;

/**
 * Bảng điều hành theo kênh: thẻ số kỳ này / kỳ so + % thay đổi, mỗi kênh (thứ tự thuần giảm dần) có số kỳ so, tỷ trọng, top mặt hàng, cửa hàng;
 * doanh thu theo ngày (đủ mọi ngày của kỳ). Kênh chỉ có ở kỳ so vẫn hiện (số kỳ này = 0) để thấy kênh tụt.
 */
export function channelDashboard(inp: DashInput) {
  const cur = summarize(inp.facts, inp, inp.range);
  const prev = summarize(inp.prevFacts, inp, inp.prevRange);
  const kpi = kpiOf(cur);
  const prevKpi = kpiOf(prev);
  const change = Object.fromEntries(KPI_KEYS.map((k) => [k, k === 'onlineShare' || k === 'margin'
    ? (kpi[k] === null || prevKpi[k] === null ? null : Math.round((kpi[k]! - prevKpi[k]!) * 10) / 10)
    : pctChange(kpi[k] ?? 0, prevKpi[k] ?? 0)])) as KpiChange;
  const meta = new Map(inp.channels.map((c) => [c.code, c]));
  const codes = [...new Set([...cur.byChannel.keys(), ...prev.byChannel.keys()])];
  const rows: ChannelRow[] = codes.map((code) => {
    const m = done(cur.byChannel.get(code) ?? acc());
    const p = done(prev.byChannel.get(code) ?? acc());
    return {
      ...m, code, name: meta.get(code)?.name ?? code, kind: meta.get(code)?.kind ?? '', share: pct(m.net, kpi.net),
      prevOrders: p.orders, prevNet: p.net, netChange: pctChange(m.net, p.net), ordersChange: pctChange(m.orders, p.orders),
      top: [...(cur.top.get(code)?.values() ?? [])].sort((a, b) => b.revenue - a.revenue || a.sku.localeCompare(b.sku)).slice(0, inp.top ?? 10),
      shops: [...(cur.byShop.get(code)?.values() ?? [])].sort((a, b) => b.net - a.net || a.branchCode.localeCompare(b.branchCode)),
    };
  });
  const order = new Map(inp.channels.map((c) => [c.code, c.sortOrder]));
  rows.sort((a, b) => b.net - a.net || (order.get(a.code) ?? 1e9) - (order.get(b.code) ?? 1e9) || a.code.localeCompare(b.code));
  const byDay: DayRow[] = [];
  for (let t = toMs(inp.range.from); t <= toMs(inp.range.to); t += DAY) {
    const d = toDay(t);
    byDay.push(cur.days.get(d) ?? { date: d, online: 0, offline: 0 });
  }
  return { kpi, prevKpi, change, channels: rows, byDay };
}
