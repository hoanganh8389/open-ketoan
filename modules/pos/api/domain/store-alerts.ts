/**
 * Cảnh báo cửa hàng bất thường (phiếu NT-BH-076, BH26) — hàm thuần: ngưỡng chung + riêng từng cửa hàng (khoá bizcity.pos.alert_thresholds),
 * kỳ so (cùng kỳ tháng trước), mức đỏ / vàng / xanh của từng ô, mặt hàng tồn cao / chậm bán, điểm rủi ro. Không I/O; số liệu đọc ở
 * ../store-alerts.ts. Tiền tròn đồng (roundMoney); tỉ lệ % một chữ số lẻ.
 */
// [2026-11-30 03:31 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: hàm thuần cảnh báo cửa hàng (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

/** Loại cảnh báo (cột của BH26). `expiry` (lô cận date) do màn tính từ Tồn theo lô của Mua hàng. */
export const ALERT_KINDS = ['revenue', 'negative', 'high', 'slow', 'cost', 'expiry', 'returns', 'cash', 'qr', 'shift'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type Level = 'red' | 'yellow' | 'green' | 'na';

/**
 * Ngưỡng mặc định (T6 của phiếu). Hai mức vàng / đỏ; 0 = tắt mức đó. Loại theo mặt hàng (tồn cao, chậm bán, cận date): ngưỡng là số NGÀY
 * xét từng mã. Cận date: "còn ≤ N ngày" (mức đỏ nhỏ hơn mức vàng).
 * [2026-11-30 04:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-076 (chốt 30/11 câu 1): vượt tồn max (MH16 / MH17, màn đọc qua API Mua hàng) — % vượt = (tồn − max) ÷ max;
 * LỚN HƠN ngưỡng vàng (0 = mọi mã vượt) / đỏ (mặc định 100 % = tồn hơn gấp đôi max). Mã có max xét theo max, không theo số ngày bán đủ (CB3).
 */
export const THRESHOLD_DEFAULTS = {
  revenue_drop_yellow: 15, revenue_drop_red: 30,
  negative_stock_yellow: 0, negative_stock_red: 1,
  high_stock_days_yellow: 60, high_stock_days_red: 120,
  slow_days_yellow: 30, slow_days_red: 60,
  expiry_days_yellow: 60, expiry_days_red: 30,
  cost_ratio_yellow: 10, cost_ratio_red: 15,
  cost_growth_yellow: 30, cost_growth_red: 50,
  return_ratio_yellow: 5, return_ratio_red: 10,
  cash_diff_yellow: 1, cash_diff_red: 500_000,
  qr_pending_yellow: 1, qr_pending_red: 3,
  open_shift_yellow: 0, open_shift_red: 1,
  over_max_pct_yellow: 0, over_max_pct_red: 100,
} as const;
export type ThresholdKey = keyof typeof THRESHOLD_DEFAULTS;
export type Thresholds = Record<ThresholdKey, number>;
export const THRESHOLD_KEYS = Object.keys(THRESHOLD_DEFAULTS) as ThresholdKey[];
const MAX_THRESHOLD = 1_000_000_000;

export type ParsedThresholds = { common: Thresholds; byShop: Map<string, Partial<Thresholds>> };

/**
 * Đọc khoá bizcity.pos.alert_thresholds: mảng "<chỉ tiêu>=<số>" (chung) và "<cửa hàng>:<chỉ tiêu>=<số>" (riêng). Dòng sai (chỉ tiêu lạ, số âm /
 * không phải số, quá lớn) bỏ qua — giữ mặc định.
 */
export function parseThresholds(v: unknown): ParsedThresholds {
  const common: Thresholds = { ...THRESHOLD_DEFAULTS };
  const byShop = new Map<string, Partial<Thresholds>>();
  for (const raw of Array.isArray(v) ? v : []) {
    if (typeof raw !== 'string') continue;
    const m = /^\s*(?:([^:=\s]+)\s*:\s*)?([a-z_]+)\s*=\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(raw);
    if (!m) continue;
    const key = m[2] as ThresholdKey;
    if (!(key in THRESHOLD_DEFAULTS)) continue;
    const n = Number(m[3]!.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > MAX_THRESHOLD) continue;
    if (m[1]) byShop.set(m[1], { ...byShop.get(m[1]), [key]: n });
    else common[key] = n;
  }
  return { common, byShop };
}

/** Ngưỡng của một cửa hàng = chung, đè bằng phần riêng (ô để trống = theo chung). */
export const thresholdsFor = (p: ParsedThresholds, branch: string): Thresholds => ({ ...p.common, ...p.byShop.get(branch) });

/** Ghi lại khoá từ chung + riêng: chỉ ghi chỉ tiêu khác mặc định (chung) / khác chung (riêng), xếp theo cửa hàng. */
export function serializeThresholds(common: Partial<Thresholds>, byShop: Record<string, Partial<Thresholds>>): string[] {
  const out: string[] = [];
  const c: Thresholds = { ...THRESHOLD_DEFAULTS, ...common };
  for (const k of THRESHOLD_KEYS) if (c[k] !== THRESHOLD_DEFAULTS[k]) out.push(`${k}=${c[k]}`);
  for (const shop of Object.keys(byShop).sort()) {
    for (const k of THRESHOLD_KEYS) {
      const x = byShop[shop]![k];
      if (x !== undefined && x !== c[k]) out.push(`${shop}:${k}=${x}`);
    }
  }
  return out;
}

/** Giá trị càng lớn càng xấu: ≥ đỏ → đỏ; ≥ vàng → vàng. Ngưỡng 0 = tắt mức đó. Không có số → 'na'. */
export function levelAtLeast(value: number | null, yellow: number, red: number): Level {
  if (value === null || !Number.isFinite(value)) return 'na';
  if (red > 0 && value >= red) return 'red';
  if (yellow > 0 && value >= yellow) return 'yellow';
  return 'green';
}

/** Giá trị càng nhỏ càng xấu (ngày còn hạn): ≤ đỏ → đỏ; ≤ vàng → vàng. Ngưỡng 0 = tắt mức đó (hết hạn luôn đỏ). */
export function levelAtMost(value: number, yellow: number, red: number): Level {
  if (value <= 0 || (red > 0 && value <= red)) return 'red';
  if (yellow > 0 && value <= yellow) return 'yellow';
  return 'green';
}

const RANK: Record<Level, number> = { na: 0, green: 1, yellow: 2, red: 3 };
/** Mức nặng nhất (danh sách rỗng → xanh). */
export function worst(levels: readonly Level[]): Level {
  return levels.reduce<Level>((a, b) => (RANK[b] > RANK[a] ? b : a), 'green');
}

// ── Ngày ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const ms = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Số ngày từ a tới b (b − a). */
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY_MS);
export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY_MS);
const monthLen = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Lùi một tháng: ngày không có ở tháng trước → ngày cuối tháng; ngày cuối tháng → ngày cuối tháng trước. */
export function backMonth(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  const ty = m === 1 ? y - 1 : y;
  const tm = m === 1 ? 12 : m - 1;
  const len = monthLen(ty, tm);
  const day = d === monthLen(y, m) ? len : Math.min(d, len);
  return `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Kỳ so = cùng kỳ tháng trước (KB2, đề xuất 102). */
export const compareRange = (from: string, to: string) => ({ from: backMonth(from), to: backMonth(to) });

/** % thay đổi (một chữ số lẻ); kỳ so = 0 → null. */
export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}
const pct = (a: number, b: number): number | null => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

// ── Mặt hàng: tồn cao, chậm bán ───────────────────────────────────────────────────────────────────────────────────────

/** Một mặt hàng có tồn ở kho bán của cửa hàng: tồn (ĐVT nhỏ nhất), đã bán trong kỳ, ngày bán cuối (trong cửa sổ xét), giá bán / ĐVT nhỏ nhất. */
export type StockItem = { key: string; sku: string; name: string; unit: string; qty: number; soldQty: number; lastSale: string | null; price: number | null };
export type HighRow = StockItem & { perDay: number; coverDays: number; value: number | null; level: Level };
export type SlowRow = StockItem & { idleDays: number | null; value: number | null; level: Level };

const valueOf = (i: StockItem) => (i.price === null ? null : roundMoney(i.qty * i.price));

/** Tồn cao (CB3, T3): mã có bán trong kỳ, đủ bán = tồn ÷ (đã bán ÷ số ngày kỳ) vượt ngưỡng ngày. */
export function highStockRows(items: readonly StockItem[], periodDays: number, t: Thresholds): HighRow[] {
  const out: HighRow[] = [];
  for (const i of items) {
    if (i.qty <= 0 || i.soldQty <= 0) continue;
    const perDay = i.soldQty / Math.max(1, periodDays);
    const coverDays = Math.round((i.qty / perDay) * 10) / 10;
    // Vượt ngưỡng: đủ bán LỚN HƠN số ngày (> 60), không phải bằng.
    const red = t.high_stock_days_red;
    const yellow = t.high_stock_days_yellow;
    const level: Level = red > 0 && coverDays > red ? 'red' : yellow > 0 && coverDays > yellow ? 'yellow' : 'green';
    if (level === 'green') continue;
    out.push({ ...i, perDay: Math.round(perDay * 100) / 100, coverDays, value: valueOf(i), level });
  }
  return out.sort((a, b) => b.coverDays - a.coverDays || a.sku.localeCompare(b.sku));
}

/**
 * Chậm bán: tồn > 0, không bán ≥ N ngày tính tới `to`. `lastSale` null = không bán trong cửa sổ xét (≥ ngưỡng đỏ) → đỏ, số ngày để trống.
 */
export function slowRows(items: readonly StockItem[], to: string, t: Thresholds): SlowRow[] {
  const out: SlowRow[] = [];
  for (const i of items) {
    if (i.qty <= 0) continue;
    const idleDays = i.lastSale ? daysBetween(i.lastSale, to) : null;
    const level = idleDays === null ? (t.slow_days_red > 0 ? 'red' : t.slow_days_yellow > 0 ? 'yellow' : 'green') : levelAtLeast(idleDays, t.slow_days_yellow, t.slow_days_red);
    if (level === 'green' || level === 'na') continue;
    out.push({ ...i, idleDays, value: valueOf(i), level });
  }
  return out.sort((a, b) => (b.idleDays ?? Infinity) - (a.idleDays ?? Infinity) || a.sku.localeCompare(b.sku));
}

/** Cửa sổ ngày phải đọc bán hàng để xét chậm bán (đủ ngưỡng đỏ / vàng) và tốc độ bán (kỳ). */
export function salesWindow(from: string, to: string, t: Thresholds): { from: string; to: string } {
  const look = Math.max(t.slow_days_red, t.slow_days_yellow, 1);
  const w = addDays(to, -look);
  return { from: w < from ? w : from, to };
}

// ── Ô của một cửa hàng ───────────────────────────────────────────────────────────────────────────────────────────────

export type Cell = { level: Level; value: number | null; text: string; count?: number };
export type ShopFacts = {
  branchCode: string; branchName: string;
  sales: number; returns: number; prevSales: number; prevReturns: number;
  negative: number; high: readonly HighRow[]; slow: readonly SlowRow[];
  /** Chi phí 641 + 642 có ghi chi nhánh (Nợ − Có); null = không đọc được sổ. */
  cost: number | null; prevCost: number | null;
  cash: { count: number; amount: number }; qr: number; openShifts: number;
};

const vn = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
const pctText = (n: number) => `${n.toLocaleString('vi-VN')} %`;
const itemCell = (rows: readonly { level: Level }[]): Cell => ({
  level: worst(rows.map((r) => r.level)), value: rows.length, count: rows.filter((r) => r.level === 'red').length,
  text: rows.length ? `${rows.length} mã` : '',
});

/** Doanh thu thuần (bán − trả, gồm thuế). */
export const netOf = (sales: number, returns: number) => roundMoney(sales - returns);

/** Các ô (trừ `expiry` — màn tính) của một cửa hàng theo ngưỡng của cửa hàng đó. */
export function shopCells(f: ShopFacts, t: Thresholds): Record<Exclude<AlertKind, 'expiry'>, Cell> {
  const net = netOf(f.sales, f.returns);
  const prevNet = netOf(f.prevSales, f.prevReturns);
  const change = pctChange(net, prevNet);
  const drop = change === null ? null : -change;
  const revenue: Cell = change === null
    ? { level: 'green', value: null, text: prevNet ? '' : 'chưa có kỳ so' }
    : { level: levelAtLeast(drop, t.revenue_drop_yellow, t.revenue_drop_red), value: change, text: `${change > 0 ? '+' : ''}${pctText(change)}` };

  let cost: Cell;
  if (f.cost === null) cost = { level: 'na', value: null, text: 'không đọc được sổ' };
  else {
    const ratio = pct(f.cost, net);
    const growth = f.prevCost === null ? null : pctChange(f.cost, f.prevCost);
    const level = f.cost <= 0 ? 'green' : worst([
      ratio === null ? 'green' : levelAtLeast(ratio, t.cost_ratio_yellow, t.cost_ratio_red),
      growth === null ? 'green' : levelAtLeast(growth, t.cost_growth_yellow, t.cost_growth_red),
    ]);
    cost = { level, value: ratio, text: f.cost ? `${ratio === null ? vn(f.cost) : pctText(ratio)}${growth !== null && growth > 0 ? ` (+${pctText(growth)})` : ''}` : '' };
  }
  const retRatio = pct(f.returns, f.sales);
  return {
    revenue,
    negative: { level: levelAtLeast(f.negative, t.negative_stock_yellow, t.negative_stock_red), value: f.negative, text: f.negative ? `${f.negative} mã` : '' },
    high: itemCell(f.high),
    slow: itemCell(f.slow),
    cost,
    returns: { level: retRatio === null ? 'green' : levelAtLeast(retRatio, t.return_ratio_yellow, t.return_ratio_red), value: retRatio, text: f.returns ? pctText(retRatio ?? 0) : '' },
    cash: {
      level: f.cash.count ? levelAtLeast(f.cash.amount, t.cash_diff_yellow, t.cash_diff_red) : 'green', value: f.cash.amount, count: f.cash.count,
      text: f.cash.count ? `${f.cash.count} ca · ${vn(f.cash.amount)}` : '',
    },
    qr: { level: levelAtLeast(f.qr, t.qr_pending_yellow, t.qr_pending_red), value: f.qr, text: f.qr ? `${f.qr} đơn` : '' },
    shift: { level: levelAtLeast(f.openShifts, t.open_shift_yellow, t.open_shift_red), value: f.openShifts, text: f.openShifts ? `${f.openShifts} ca` : '' },
  };
}

/** Điểm rủi ro = số ô đỏ × 2 + số ô vàng. */
export function riskOf(cells: Readonly<Record<string, { level: Level }>>): { red: number; yellow: number; risk: number } {
  const ls = Object.values(cells).map((c) => c.level);
  const red = ls.filter((l) => l === 'red').length;
  const yellow = ls.filter((l) => l === 'yellow').length;
  return { red, yellow, risk: red * 2 + yellow };
}

/** Có gì để hiện không (cửa hàng không phát sinh, không tồn → bỏ dòng). */
export const hasActivity = (f: ShopFacts, stockItems: number) =>
  Boolean(f.sales || f.returns || f.prevSales || f.prevReturns || f.negative || stockItems || f.cost || f.prevCost || f.cash.count || f.qr || f.openShifts);

// ── Chi tiết doanh thu theo kênh / nhóm hàng ─────────────────────────────────────────────────────────────────────────

export type RevenueFact = { by: 'channel' | 'group'; key: string; amount: number; prev: boolean };
export type RevenueRow = { by: 'channel' | 'group'; key: string; name: string; current: number; previous: number; diff: number; change: number | null };

/** Gom doanh thu thuần theo kênh / nhóm hàng (kỳ này, kỳ so), xếp phần giảm nhiều nhất lên đầu. */
export function revenueBreakdown(facts: readonly RevenueFact[], nameOf: (by: 'channel' | 'group', key: string) => string): RevenueRow[] {
  const m = new Map<string, { by: 'channel' | 'group'; key: string; cur: number; prev: number }>();
  for (const f of facts) {
    const k = `${f.by}|${f.key}`;
    const r = m.get(k) ?? { by: f.by, key: f.key, cur: 0, prev: 0 };
    if (f.prev) r.prev = roundMoney(r.prev + f.amount);
    else r.cur = roundMoney(r.cur + f.amount);
    m.set(k, r);
  }
  return [...m.values()].map((r) => ({ by: r.by, key: r.key, name: nameOf(r.by, r.key), current: r.cur, previous: r.prev, diff: roundMoney(r.cur - r.prev), change: pctChange(r.cur, r.prev) }))
    .sort((a, b) => (a.by === b.by ? a.diff - b.diff || a.key.localeCompare(b.key) : a.by === 'channel' ? -1 : 1));
}
