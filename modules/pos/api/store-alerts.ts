/**
 * Số liệu cảnh báo cửa hàng (phiếu NT-BH-076, BH26). Đọc bảng của module (đơn máy bán, phiếu trả, ca), khung nhìn Core đã khai
 * (`stock_on_hand`, `branches`, `products`, `branch_prices`, `item_groups`), sổ cái qua `ctx.port(LEDGER).query` (chi phí có ghi chi nhánh) và phiếu
 * BH10 / BH11 qua action ĐỌC `phieu-ban.customer.docs` — không đọc bảng của module khác. Module phiếu bán chưa bật / thiếu quyền → chưa gồm
 * BH10 (meta 'unavailable'); sổ không đọc được → ô chi phí 'na'. Tính ở domain/store-alerts.ts.
 */
// [2026-11-30 03:32 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: đọc số liệu cảnh báo cửa hàng (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { orderChannelSql } from './channels.js';
import { channelKey } from './domain/channels.js';
import {
  compareRange, daysBetween, hasActivity, highStockRows, parseThresholds, revenueBreakdown, riskOf, salesWindow, shopCells, slowRows, thresholdsFor,
  type ParsedThresholds, type RevenueFact, type ShopFacts, type StockItem, type Thresholds,
} from './domain/store-alerts.js';
import { todayVn } from './read.js';
import { POS_SETTING_DEFAULTS, posSettings } from './settings.js';
import { LEDGER } from '@ketoan/ledger-port';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type Src = 'ok' | 'unavailable';
export type AlertFilter = { from: string; to: string; branches: string[]; empty: boolean };

export const ALERT_KEYS = { thresholds: 'bizcity.pos.alert_thresholds', costAccounts: 'bizcity.pos.alert_cost_accounts' } as const;

type PbLine = { sku: string; name: string; unit: string; qty: number; amount: number; isGift: boolean };
type PbDoc = { id: string; kind: 'sale' | 'sale_return'; docNo: string; docDate: string; branchCode: string; channel: string; originalDocNo: string | null; total: number; lines: PbLine[] };

/** Gọi action đọc của module khác; module chưa bật / thiếu quyền đọc → null. */
async function tryCall<T>(ctx: ActionContext, id: string, input: Record<string, unknown>): Promise<T | null> {
  try {
    return await ctx.actions.call<T>(id, input);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== 'NOT_FOUND' && code !== 'FORBIDDEN') throw e;
    return null;
  }
}

/** Ngưỡng (chung + riêng) và đầu số TK chi phí (khoá bizcity.pos.alert_cost_accounts; mặc định của registry). */
export async function alertSettings(ctx: Pick<ActionContext, 'settings'>): Promise<{ thresholds: ParsedThresholds; costAccounts: string[] }> {
  const [t, a] = await Promise.all([ctx.settings.get<unknown>(ALERT_KEYS.thresholds), ctx.settings.get<unknown>(ALERT_KEYS.costAccounts)]);
  const costAccounts = [...new Set((Array.isArray(a) ? a : []).filter((x): x is string => typeof x === 'string' && /^\d{1,10}$/.test(x.trim())).map((x) => x.trim()))];
  return { thresholds: parseThresholds(t), costAccounts };
}

async function shops(tx: Tx, f: AlertFilter): Promise<{ code: string; name: string }[]> {
  return (await sql<{ code: string; name: string }>`
    SELECT code, name FROM bizcity_read.branches WHERE is_active IS NOT FALSE
      ${f.branches.length ? sql`AND code IN (${sql.join(f.branches)})` : sql``}
     ORDER BY code`.execute(tx)).rows;
}

const inB = (col: string, branches: readonly string[]) => (branches.length ? sql`AND ${sql.ref(col)} IN (${sql.join([...branches])})` : sql``);

/** Tiền bán (đơn hoàn tất, gồm thuế) và tiền trả (phiếu trả, gồm thuế) của máy bán theo cửa hàng. */
async function posTotals(tx: Tx, from: string, to: string, branches: readonly string[]) {
  const out = new Map<string, { sales: number; returns: number }>();
  const get = (b: string) => out.get(b) ?? out.set(b, { sales: 0, returns: 0 }).get(b)!;
  for (const r of (await sql<{ branch_code: string; s: string }>`
    SELECT branch_code, sum(total)::text AS s FROM mod_pos.orders WHERE status = 'completed' AND business_date BETWEEN ${from}::date AND ${to}::date ${inB('branch_code', branches)}
     GROUP BY branch_code`.execute(tx)).rows) get(r.branch_code).sales = Number(r.s);
  for (const r of (await sql<{ branch_code: string; s: string }>`
    SELECT branch_code, sum(refund_total)::text AS s FROM mod_pos.returns WHERE business_date BETWEEN ${from}::date AND ${to}::date ${inB('branch_code', branches)}
     GROUP BY branch_code`.execute(tx)).rows) get(r.branch_code).returns = Number(r.s);
  return out;
}

function addPb(out: Map<string, { sales: number; returns: number }>, docs: readonly PbDoc[], from: string, to: string) {
  for (const d of docs) {
    if (d.docDate < from || d.docDate > to) continue;
    const x = out.get(d.branchCode) ?? out.set(d.branchCode, { sales: 0, returns: 0 }).get(d.branchCode)!;
    if (d.kind === 'sale') x.sales = roundMoney(x.sales + Number(d.total));
    else x.returns = roundMoney(x.returns + Math.abs(Number(d.total)));
  }
}

async function pbDocs(ctx: ActionContext, from: string, to: string, branches: readonly string[]): Promise<PbDoc[] | null> {
  const r = await tryCall<{ docs: PbDoc[] }>(ctx, 'phieu-ban.customer.docs', { from, to, ...(branches.length ? { branchCodes: branches.join(',') } : {}) });
  return r ? r.docs : null;
}

/**
 * Cài đặt máy bán dùng ở đây — đọc TRƯỚC khi mở giao dịch của module (đọc cấu hình trong giao dịch vai trò module bị từ chối và làm hỏng
 * giao dịch): kho không xét tồn cao / chậm bán (kho quà KKM, kho hàng lỗi KTL của cửa hàng — BH17), mức nhắc chênh lệch két của Sổ ca.
 */
async function posOpts(ctx: ActionContext): Promise<{ excluded: Set<string>; cashAlert: number }> {
  const s = await posSettings(ctx).catch(() => POS_SETTING_DEFAULTS); // nuot-loi: đọc cài đặt lỗi thì xét mọi kho, mọi chênh lệch (như cài đặt mặc định)
  return {
    excluded: new Set([...s.giftWarehouses, ...s.returnBadWarehouses].map((x) => `${x.slice(0, x.indexOf('='))}|${x.slice(x.indexOf('=') + 1)}`)),
    cashAlert: s.cashDiffAlert,
  };
}
type PosOpts = Awaited<ReturnType<typeof posOpts>>;

type StockRow = { branch_code: string; warehouse_code: string; item_id: string | null; sku: string; qty: string };
type SaleAgg = { qty: number; last: string };

/** Tồn (stock_on_hand) + bán trong cửa sổ (máy bán + BH10) → mặt hàng của từng cửa hàng; mã tồn âm. */
async function stockFacts(o: PosOpts, tx: Tx, f: AlertFilter, branches: readonly string[], t: (b: string) => Thresholds, docs: readonly PbDoc[]) {
  const excluded = o.excluded;
  const rows = (await sql<StockRow>`
    SELECT branch_code, warehouse_code, item_id, sku, qty::text FROM bizcity_read.stock_on_hand WHERE qty <> 0 ${inB('branch_code', branches)}`.execute(tx)).rows;
  const negative = new Map<string, { sku: string; itemId: string | null; warehouse: string; qty: number }[]>();
  const items = new Map<string, Map<string, StockItem & { itemId: string | null }>>();
  for (const r of rows) {
    const qty = Number(r.qty);
    if (qty < 0) (negative.get(r.branch_code) ?? negative.set(r.branch_code, []).get(r.branch_code)!).push({ sku: r.sku, itemId: r.item_id, warehouse: r.warehouse_code, qty });
    if (excluded.has(`${r.branch_code}|${r.warehouse_code}`)) continue;
    const key = r.item_id ?? `sku:${r.sku}`;
    const m = items.get(r.branch_code) ?? items.set(r.branch_code, new Map()).get(r.branch_code)!;
    const it = m.get(key) ?? { key, sku: r.sku, itemId: r.item_id, name: '', unit: '', qty: 0, soldQty: 0, lastSale: null, price: null };
    it.qty = Math.round((it.qty + qty) * 10_000) / 10_000;
    m.set(key, it);
  }
  // Bán trong cửa sổ: từ ngày sớm nhất cần xét (chậm bán) tới cuối kỳ; số đã bán chỉ cộng trong kỳ.
  const w = branches.reduce((acc, b) => { const x = salesWindow(f.from, f.to, t(b)); return x.from < acc ? x.from : acc; }, salesWindow(f.from, f.to, t('')).from);
  const sales = new Map<string, SaleAgg>(); // "<cửa hàng>|<item_id | sku:mã>"
  const add = (k: string, qty: number, d: string) => {
    const s = sales.get(k) ?? { qty: 0, last: d };
    if (d >= f.from) s.qty += qty;
    if (d > s.last) s.last = d;
    sales.set(k, s);
  };
  for (const r of (await sql<{ branch_code: string; item_id: string | null; sku: string; d: string; q: string }>`
    SELECT o.branch_code, l.item_id, l.sku, o.business_date::text AS d, sum(l.unit_qty * l.unit_ratio)::text AS q
      FROM mod_pos.orders o JOIN mod_pos.order_lines l ON l.tenant_id = o.tenant_id AND l.order_id = o.order_id
     WHERE o.status = 'completed' AND o.business_date BETWEEN ${w}::date AND ${f.to}::date ${inB('o.branch_code', branches)}
     GROUP BY 1, 2, 3, 4`.execute(tx)).rows) {
    add(`${r.branch_code}|${r.item_id ?? `sku:${r.sku}`}`, Number(r.q), r.d);
    if (r.item_id) add(`${r.branch_code}|sku:${r.sku}`, Number(r.q), r.d);
  }
  const pbSale = docs.filter((d) => d.kind === 'sale' && d.docDate >= w);
  const ratio = await unitRatios(tx, [...new Set(pbSale.flatMap((d) => d.lines.map((l) => l.sku)))]);
  for (const d of pbSale) for (const l of d.lines) add(`${d.branchCode}|sku:${l.sku}`, Number(l.qty) * ratio(l.sku, l.unit), d.docDate);
  for (const [b, m] of items) {
    for (const it of m.values()) {
      const s1 = sales.get(`${b}|${it.key}`);
      const s2 = it.itemId ? sales.get(`${b}|sku:${it.sku}`) : undefined;
      // Đơn máy bán có item_id cộng cả vào khoá mã (để khớp phiếu BH10 chỉ có mã) — lấy số lớn hơn, không cộng hai lần.
      if (!s1 && !s2) continue;
      it.soldQty = Math.round(Math.max(s1?.qty ?? 0, s2?.qty ?? 0) * 10_000) / 10_000;
      it.lastSale = [s1?.last, s2?.last].filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
    }
  }
  return { negative, items, window: w };
}

/** Tỉ lệ ĐVT → ĐVT nhỏ nhất (phiếu BH10 chỉ ghi tên ĐVT): ĐVT gốc = 1; ĐVT khác theo bảng giá; không thấy = 1. */
async function unitRatios(tx: Tx, skus: readonly string[]) {
  const ratio = new Map<string, number>();
  for (let i = 0; i < skus.length; i += 1000) {
    const part = skus.slice(i, i + 1000);
    for (const r of (await sql<{ sku: string; unit: string | null }>`SELECT sku, unit FROM bizcity_read.products WHERE sku IN (${sql.join(part)})`.execute(tx)).rows) {
      if (r.unit) ratio.set(`${r.sku}|${r.unit}`, 1);
    }
    for (const r of (await sql<{ sku: string; unit: string; ratio: string }>`SELECT DISTINCT sku, unit, ratio::text FROM bizcity_read.branch_prices WHERE sku IN (${sql.join(part)})`.execute(tx)).rows) {
      if (!ratio.has(`${r.sku}|${r.unit}`)) ratio.set(`${r.sku}|${r.unit}`, Number(r.ratio) || 1);
    }
  }
  return (sku: string, unit: string) => ratio.get(`${sku}|${unit}`) ?? 1;
}

type CostRow = { branchCode: string; account: string; partner: string; amount: number };

/** Chi phí (Nợ − Có) các TK chi phí có ghi chi nhánh trong kỳ, theo chi nhánh × TK × đối tượng. Không đọc được sổ → null. */
async function costRows(ctx: ActionContext, from: string, to: string, branches: readonly string[], accounts: readonly string[]): Promise<CostRow[] | null> {
  if (!accounts.length) return [];
  try {
    const q = { from, to, accounts: [...accounts], groupBy: ['branch', 'account', 'partner'] as ('branch' | 'account' | 'partner')[], ...(branches.length && branches.length <= 100 ? { branchCodes: [...branches] } : {}) };
    const rows = await ctx.port(LEDGER).query(q);
    return rows.filter((r) => r.branchCode && (!branches.length || branches.includes(r.branchCode)))
      .map((r) => ({ branchCode: r.branchCode!, account: r.accountCode ?? '', partner: r.partnerCode ?? '', amount: roundMoney(r.debit - r.credit) }))
      .filter((r) => r.amount !== 0);
  } catch {
    return null; // nuot-loi: người xem không đọc được sổ / sổ lỗi → ô chi phí "không đọc được sổ", các ô khác vẫn hiện
  }
}
const sumBy = (rows: readonly CostRow[] | null, b: string) => (rows === null ? null : roundMoney(rows.filter((r) => r.branchCode === b).reduce((s, r) => s + r.amount, 0)));

/** Ca chốt trong kỳ có lệch vượt mức nhắc của Sổ ca; đơn QR còn chờ tiền tới cuối kỳ; ca mở từ hôm trước. */
async function opsFacts(o: PosOpts, tx: Tx, f: AlertFilter, branches: readonly string[]) {
  const alert = o.cashAlert;
  const today = todayVn();
  const cash = (await sql<{ shift_id: string; branch_code: string; d: string; opened_by_name: string; expected_cash: string; counted_cash: string; difference: string; note: string | null }>`
    SELECT shift_id, branch_code, (closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d, opened_by_name, expected_cash::text, counted_cash::text, difference::text, note
      FROM mod_pos.shifts
     WHERE status = 'closed' AND difference IS NOT NULL AND difference <> 0 AND abs(difference) > ${alert}
       AND (closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('branch_code', branches)}
     ORDER BY closed_at`.execute(tx)).rows;
  const qr = (await sql<{ order_id: string; code: string; branch_code: string; d: string; total: string; created_at: string }>`
    SELECT order_id, code, branch_code, business_date::text AS d, total::text, created_at::text FROM mod_pos.orders
     WHERE status = 'awaiting_payment' AND business_date <= ${f.to}::date ${inB('branch_code', branches)} ORDER BY business_date, code`.execute(tx)).rows;
  const open = (await sql<{ shift_id: string; branch_code: string; d: string; opened_by_name: string; opening_cash: string }>`
    SELECT shift_id, branch_code, (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d, opened_by_name, opening_cash::text FROM mod_pos.shifts
     WHERE status = 'open' AND (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < ${today}::date ${inB('branch_code', branches)} ORDER BY opened_at`.execute(tx)).rows;
  return { cash, qr, open, alert };
}

export type ShopSummary = {
  branchCode: string; branchName: string; cells: ReturnType<typeof shopCells>; red: number; yellow: number; risk: number; thresholds: Thresholds;
  net: number; prevNet: number; sales: number; returns: number; cost: number | null; prevCost: number | null;
  /** NT-BH-076 (chốt 30/11): mã tồn cao theo số ngày bán đủ — màn bỏ mã đã có tồn max (xét theo max) rồi tính lại ô. */
  highItems: { sku: string; level: string }[];
};

/** Bảng tổng: mỗi cửa hàng một dòng (bỏ cửa hàng không phát sinh, không tồn). */
export async function storeAlerts(ctx: ActionContext, f: AlertFilter) {
  const cfg = await alertSettings(ctx);
  const tOf = (b: string) => thresholdsFor(cfg.thresholds, b);
  const prev = compareRange(f.from, f.to);
  const meta = { phieuBan: 'ok' as Src, ledger: 'ok' as Src, compare: prev, costAccounts: cfg.costAccounts, periodDays: daysBetween(f.from, f.to) + 1 };
  if (f.empty) return { rows: [] as ShopSummary[], meta };
  const shopList = await ctx.data.module((tx) => shops(tx, f));
  const codes = shopList.map((s) => s.code);
  const look = salesWindow(f.from, f.to, codes.reduce((acc, b) => { const t = tOf(b); return t.slow_days_red > acc.slow_days_red ? t : acc; }, tOf('')));
  const docsAll = await pbDocs(ctx, look.from < prev.from ? look.from : prev.from, f.to, f.branches);
  if (docsAll === null) meta.phieuBan = 'unavailable';
  const docs = docsAll ?? [];
  const [cost, prevCost] = [await costRows(ctx, f.from, f.to, f.branches, cfg.costAccounts), await costRows(ctx, prev.from, prev.to, f.branches, cfg.costAccounts)];
  if (cost === null || prevCost === null) meta.ledger = 'unavailable';
  const opts = await posOpts(ctx);
  return ctx.data.module(async (tx) => {
    const cur = await posTotals(tx, f.from, f.to, f.branches);
    const old = await posTotals(tx, prev.from, prev.to, f.branches);
    addPb(cur, docs, f.from, f.to);
    addPb(old, docs, prev.from, prev.to);
    const stock = await stockFacts(opts, tx, f, f.branches, tOf, docs);
    const ops = await opsFacts(opts, tx, f, f.branches);
    const rows: ShopSummary[] = [];
    for (const s of shopList) {
      const t = tOf(s.code);
      const items = [...(stock.items.get(s.code)?.values() ?? [])];
      const c = cur.get(s.code) ?? { sales: 0, returns: 0 };
      const p = old.get(s.code) ?? { sales: 0, returns: 0 };
      const cashRows = ops.cash.filter((x) => x.branch_code === s.code);
      const facts: ShopFacts = {
        branchCode: s.code, branchName: s.name, sales: c.sales, returns: c.returns, prevSales: p.sales, prevReturns: p.returns,
        negative: new Set((stock.negative.get(s.code) ?? []).map((x) => x.itemId ?? x.sku)).size,
        high: highStockRows(items, meta.periodDays, t), slow: slowRows(items, f.to, t),
        cost: sumBy(cost, s.code), prevCost: sumBy(prevCost, s.code),
        cash: { count: cashRows.length, amount: roundMoney(cashRows.reduce((x, r) => x + Math.abs(Number(r.difference)), 0)) },
        qr: ops.qr.filter((x) => x.branch_code === s.code).length, openShifts: ops.open.filter((x) => x.branch_code === s.code).length,
      };
      if (!hasActivity(facts, items.length)) continue;
      const cells = shopCells(facts, t);
      rows.push({
        branchCode: s.code, branchName: s.name, cells, ...riskOf(cells), thresholds: t,
        net: roundMoney(c.sales - c.returns), prevNet: roundMoney(p.sales - p.returns), sales: c.sales, returns: c.returns, cost: facts.cost, prevCost: facts.prevCost,
        highItems: facts.high.map((r) => ({ sku: r.sku, level: r.level })),
      });
    }
    rows.sort((a, b) => b.risk - a.risk || a.branchCode.localeCompare(b.branchCode));
    return { rows, meta };
  });
}

// ── Chi tiết một ô ───────────────────────────────────────────────────────────────────────────────────────────────────

async function namesAndPrices(tx: Tx, branch: string, items: readonly { sku: string; key: string }[]) {
  const skus = [...new Set(items.map((i) => i.sku))];
  const names = new Map<string, { name: string; unit: string }>();
  const prices = new Map<string, number>();
  for (let i = 0; i < skus.length; i += 1000) {
    const part = skus.slice(i, i + 1000);
    for (const r of (await sql<{ sku: string; name: string; unit: string | null }>`SELECT sku, name, unit FROM bizcity_read.products WHERE sku IN (${sql.join(part)})`.execute(tx)).rows) names.set(r.sku, { name: r.name, unit: r.unit ?? '' });
    for (const r of (await sql<{ sku: string; price: string }>`
      SELECT sku, price::text FROM bizcity_read.branch_prices WHERE branch_code = ${branch} AND ratio = 1 AND price IS NOT NULL AND sku IN (${sql.join(part)})`.execute(tx)).rows) prices.set(r.sku, Number(r.price));
  }
  return { names, prices };
}

export type AlertDetailKind = 'revenue' | 'negative' | 'high' | 'slow' | 'cost' | 'returns' | 'cash' | 'qr' | 'shift';

/** Chi tiết một ô (một cửa hàng × một loại). */
export async function storeAlertDetail(ctx: ActionContext, f: AlertFilter, branch: string, kind: AlertDetailKind): Promise<{ rows: Record<string, unknown>[]; meta: Record<string, unknown> }> {
  const cfg = await alertSettings(ctx);
  const t = thresholdsFor(cfg.thresholds, branch);
  const prev = compareRange(f.from, f.to);
  const one = [branch];
  const ff = { ...f, branches: one };
  const meta: Record<string, unknown> = { thresholds: t, compare: prev, branch };
  if (kind === 'cost') {
    const [cur, old] = [await costRows(ctx, f.from, f.to, one, cfg.costAccounts), await costRows(ctx, prev.from, prev.to, one, cfg.costAccounts)];
    if (cur === null || old === null) return { rows: [], meta: { ...meta, ledger: 'unavailable' } };
    const m = new Map<string, { by: 'account' | 'partner'; key: string; current: number; previous: number }>();
    for (const [rows, isPrev] of [[cur, false], [old, true]] as const) {
      for (const r of rows) {
        for (const [by, key] of [['account', r.account], ['partner', r.partner]] as const) {
          const k = `${by}|${key}`;
          const x = m.get(k) ?? { by, key, current: 0, previous: 0 };
          if (isPrev) x.previous = roundMoney(x.previous + r.amount); else x.current = roundMoney(x.current + r.amount);
          m.set(k, x);
        }
      }
    }
    const partners = [...new Set([...m.values()].filter((x) => x.by === 'partner' && x.key).map((x) => x.key))];
    const pn = new Map(partners.length ? (await ctx.data.module(async (tx) => (await sql<{ code: string; name: string }>`
      SELECT code, name FROM bizcity_read.partners WHERE code IN (${sql.join(partners)})`.execute(tx)).rows)).map((r) => [r.code, r.name] as const) : []);
    const rows = [...m.values()].map((x) => ({ ...x, name: x.by === 'partner' ? (x.key ? (pn.get(x.key) ?? '') : '(không đối tượng)') : '', diff: roundMoney(x.current - x.previous) }))
      .sort((a, b) => (a.by === b.by ? b.current - a.current || a.key.localeCompare(b.key) : a.by === 'account' ? -1 : 1));
    return { rows, meta: { ...meta, costAccounts: cfg.costAccounts } };
  }
  const needDocs = kind === 'revenue' || kind === 'returns' || kind === 'high' || kind === 'slow';
  const look = salesWindow(f.from, f.to, t);
  const docs = needDocs ? await pbDocs(ctx, kind === 'revenue' ? prev.from : look.from, f.to, one) : [];
  meta.phieuBan = docs === null ? 'unavailable' : 'ok';
  const pb = docs ?? [];
  const opts = await posOpts(ctx);
  return ctx.data.module(async (tx) => {
    if (kind === 'revenue') {
      const facts: RevenueFact[] = [];
      for (const [from, to, isPrev] of [[f.from, f.to, false], [prev.from, prev.to, true]] as const) {
        for (const r of (await sql<{ channel: string; group_code: string; amount: string }>`
          SELECT ${orderChannelSql('o.snapshot')} AS channel, coalesce(p1.group_code, p2.group_code, '') AS group_code, sum(l.amount)::text AS amount
            FROM mod_pos.orders o JOIN mod_pos.order_lines l ON l.tenant_id = o.tenant_id AND l.order_id = o.order_id
            LEFT JOIN bizcity_read.products p1 ON p1.item_id = l.item_id LEFT JOIN bizcity_read.products p2 ON p2.sku = l.sku AND l.item_id IS NULL
           WHERE o.status = 'completed' AND o.branch_code = ${branch} AND o.business_date BETWEEN ${from}::date AND ${to}::date GROUP BY 1, 2`.execute(tx)).rows) {
          facts.push({ by: 'channel', key: r.channel, amount: Number(r.amount), prev: isPrev }, { by: 'group', key: r.group_code, amount: Number(r.amount), prev: isPrev });
        }
        for (const r of (await sql<{ channel: string; group_code: string; amount: string }>`
          SELECT ${orderChannelSql('o.snapshot')} AS channel, coalesce(p1.group_code, p2.group_code, '') AS group_code, sum(rl.refund)::text AS amount
            FROM mod_pos.returns r JOIN mod_pos.return_lines rl ON rl.tenant_id = r.tenant_id AND rl.return_id = r.return_id
            JOIN mod_pos.orders o ON o.tenant_id = r.tenant_id AND o.order_id = r.order_id
            LEFT JOIN bizcity_read.products p1 ON p1.item_id = rl.item_id LEFT JOIN bizcity_read.products p2 ON p2.sku = rl.sku AND rl.item_id IS NULL
           WHERE r.branch_code = ${branch} AND r.business_date BETWEEN ${from}::date AND ${to}::date GROUP BY 1, 2`.execute(tx)).rows) {
          facts.push({ by: 'channel', key: r.channel, amount: -Number(r.amount), prev: isPrev }, { by: 'group', key: r.group_code, amount: -Number(r.amount), prev: isPrev });
        }
        const pbIn = pb.filter((d) => d.docDate >= from && d.docDate <= to);
        const groups = new Map((pbIn.length ? (await sql<{ sku: string; group_code: string | null }>`
          SELECT sku, group_code FROM bizcity_read.products WHERE sku IN (${sql.join([...new Set(pbIn.flatMap((d) => d.lines.map((l) => l.sku))), ''])})`.execute(tx)).rows : []).map((r) => [r.sku, r.group_code ?? ''] as const));
        for (const d of pbIn) {
          const sign = d.kind === 'sale' ? 1 : -1;
          const ch = channelKey(d.channel);
          for (const l of d.lines) {
            const amount = sign * Math.abs(Number(l.amount));
            facts.push({ by: 'channel', key: ch, amount, prev: isPrev }, { by: 'group', key: groups.get(l.sku) ?? '', amount, prev: isPrev });
          }
        }
      }
      const gn = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM bizcity_read.item_groups`.execute(tx)).rows.map((r) => [r.code, r.name] as const));
      const cn = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM mod_pos.sale_channels`.execute(tx)).rows.map((r) => [r.code, r.name] as const));
      const rows = revenueBreakdown(facts, (by, key) => (by === 'channel' ? (cn.get(key) ?? key) : key ? (gn.get(key) ?? key) : '(chưa có nhóm)'));
      return { rows, meta: { ...meta, phieuBan: meta.phieuBan } };
    }
    if (kind === 'negative') {
      const rows = (await sql<{ warehouse_code: string; item_id: string | null; sku: string; qty: string }>`
        SELECT warehouse_code, item_id, sku, qty::text FROM bizcity_read.stock_on_hand WHERE branch_code = ${branch} AND qty < 0 ORDER BY sku, warehouse_code`.execute(tx)).rows;
      const np = await namesAndPrices(tx, branch, rows.map((r) => ({ sku: r.sku, key: r.sku })));
      return { rows: rows.map((r) => ({ sku: r.sku, name: np.names.get(r.sku)?.name ?? '', unit: np.names.get(r.sku)?.unit ?? '', warehouse: r.warehouse_code, qty: Number(r.qty) })), meta };
    }
    if (kind === 'high' || kind === 'slow') {
      const stock = await stockFacts(opts, tx, ff, one, () => t, pb);
      const items = [...(stock.items.get(branch)?.values() ?? [])];
      const periodDays = daysBetween(f.from, f.to) + 1;
      const picked = kind === 'high' ? highStockRows(items, periodDays, t) : slowRows(items, f.to, t);
      const np = await namesAndPrices(tx, branch, picked);
      const withNames = picked.map((i) => ({ ...i, name: np.names.get(i.sku)?.name ?? '', unit: np.names.get(i.sku)?.unit ?? '', price: np.prices.get(i.sku) ?? null }));
      const rows = (kind === 'high' ? highStockRows(withNames, periodDays, t) : slowRows(withNames, f.to, t)).map((r) => ({ ...r, max: null }));
      return { rows, meta: { ...meta, window: stock.window, periodDays, maxSource: 'pending' } };
    }
    if (kind === 'returns') {
      const pos = (await sql<{ code: string; d: string; order_code: string; refund_total: string; reason: string; cashier_name: string | null }>`
        SELECT r.code, r.business_date::text AS d, o.code AS order_code, r.refund_total::text, r.reason, r.cashier_name FROM mod_pos.returns r JOIN mod_pos.orders o ON o.tenant_id = r.tenant_id AND o.order_id = r.order_id
         WHERE r.branch_code = ${branch} AND r.business_date BETWEEN ${f.from}::date AND ${f.to}::date ORDER BY r.business_date, r.code`.execute(tx)).rows;
      const rows = [
        ...pos.map((r) => ({ source: 'pos', date: r.d, code: r.code, originalCode: r.order_code, amount: Number(r.refund_total), reason: r.reason })),
        ...pb.filter((d) => d.kind === 'sale_return' && d.docDate >= f.from && d.docDate <= f.to)
          .map((d) => ({ source: 'phieu-ban', date: d.docDate, code: d.docNo, originalCode: d.originalDocNo ?? '', amount: Math.abs(Number(d.total)), reason: '' })),
      ].sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
      return { rows, meta };
    }
    const ops = await opsFacts(opts, tx, ff, one);
    if (kind === 'cash') {
      return { rows: ops.cash.map((r) => ({ shiftId: r.shift_id, date: r.d, cashier: r.opened_by_name, expected: Number(r.expected_cash), counted: Number(r.counted_cash), difference: Number(r.difference), note: r.note ?? '' })), meta: { ...meta, alert: ops.alert } };
    }
    if (kind === 'qr') return { rows: ops.qr.map((r) => ({ orderId: r.order_id, code: r.code, date: r.d, total: Number(r.total), createdAt: r.created_at })), meta };
    return { rows: ops.open.map((r) => ({ shiftId: r.shift_id, date: r.d, cashier: r.opened_by_name, openingCash: Number(r.opening_cash) })), meta };
  });
}
