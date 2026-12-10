/**
 * BH18 thẻ Kiểm soát (phiếu NT-BH-085) — đọc đơn máy bán trong kỳ (mod_pos.orders), sổ chính sách (core.policy.list), hạn mức lượt
 * (promo_quotas + promo_uses), đơn mất mạng lệch khuyến mại (offline_reviews) rồi gom bằng hàm thuần domain/promo-control.ts.
 * Chỉ đọc. Không có giá vốn — trừ bảng Quà tay (NT-BH-087 C12): cột giá vốn chỉ khi người xem có `pos:report` (như Báo cáo bán hàng NT-BH-043).
 * Chỉ đơn máy bán (phiếu bán BH10 không xét ở đợt B).
 */
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: số liệu thẻ Kiểm soát BH18 (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import {
  checkOrder, daysLeft, expiringSoon, expiryDaysOf, giftEntitlementsOf, isControlContract, manualDiscounts, quotaLevel, toCtlPolicy,
  type CtlLine, type CtlOrder, type CtlPolicy, type Finding, type ManualDiscountRow, type QuotaLevel,
} from './domain/promo-control.js';
import { CUSTOMER_QUOTA, quotaFor } from './domain/promo.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C12: bảng Quà tay (giá bán; giá vốn tháng cho người có pos:report), lý do từng dòng (đóng góp)
import { manualGifts, type ManualGiftRow } from './domain/promo-control.js';
import { isManualGift, reasonOf } from './domain/manual-promo.js';
import { costLookup } from './domain/promo-cost.js';
import { costRows } from './promo-cost.js';
import type { Tx } from './promo.js';
import { todayVn } from './read.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D3, D5, D9): hạn mức số lượng sắp hết / đã hết, ngân sách sắp hết / vượt (đã dùng = BH24, chỉ người có pos:report), cột chi nhánh (đóng góp)
import { LIMIT_KINDS, LIMIT_EACH, LIMIT_TOTAL, hasQtyLimit, maxOf, qtyLevel, unitOf, type BranchGroup, type BudgetLevel, type LimitKind } from './domain/promo-limits.js';
import { branchGroupsOf, budgetUsage, budgetsOf, limitRowsOf, usedByShop } from './promo-limits.js';
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092 (E1): bảng đơn vượt hạn mức khi mất mạng; chế độ chỉ tính chương trình (đồng bộ cảnh báo theo chương trình cả chuỗi) (đóng góp)
import type { OfflineOverRow } from './domain/promo-alerts.js';

export const PROMO_EXPIRY_KEY = 'bizcity.pos.promo_expiry_days';

export type ControlFilter = { from: string; to: string; branches: string[]; empty: boolean };

type PolicyView = { policyKey: string; ruleContract: string; params: Record<string, unknown> | null; scope?: { branchCodes?: string[] }; effectiveFrom: string | null; effectiveTo?: string | null };

/** Bản chương trình hiệu lực ở từng ngày — khuyến mại BH18 và chương trình bán BH12 (đệm theo ngày trong một lần gọi). */
export function policyBook(ctx: Pick<ActionContext, 'actions'>) {
  const cache = new Map<string, Promise<Map<string, CtlPolicy>>>();
  const at = (date: string) => {
    let p = cache.get(date);
    if (!p) {
      p = ctx.actions.call<{ items: PolicyView[] }>('core.policy.list', { domain: 'sale', at: date })
        // [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S2: cả chương trình bán BH12 (sale.program.*) — hết báo nhầm "Không có bản hiệu lực" (đóng góp)
        .then((r) => new Map(r.items.filter((x) => isControlContract(x.ruleContract)).map((x) => [x.policyKey, toCtlPolicy(x)])));
      cache.set(date, p);
    }
    return p;
  };
  return { at };
}

const inScope = (p: CtlPolicy, branches: readonly string[]) => !branches.length || !p.branchCodes.length || p.branchCodes.some((b) => branches.includes(b));
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;

type OrderRow = { order_id: string; code: string; branch_code: string; business_date: string; cashier: string; total: string; lines: CtlLine[] | null; zlines: CtlLine[] | null; gifts: unknown; created_at?: string };
/** Dòng quà tay kèm giá vốn (chỉ khi người xem được xem giá vốn): đơn giá vốn tháng / tạm tính, tiền = SL quy ĐVT nhỏ nhất × đơn giá. */
export type ManualGiftView = ManualGiftRow & { unitCost?: number | null; costAmount?: number | null; costMonth?: string | null; provisional?: boolean };

export type PolicyRow = { key: string; name: string; from: string; to: string | null; branches: string[]; orders: number; daysLeft: number | null };
export type QuotaRow = { key: string; name: string; branch: string; quota: number; used: number; level: QuotaLevel; unit?: string };
/** NT-BH-088: hạn mức số lượng sắp hết / đã hết — `branch` '' = mức tổng cả chương trình. */
export type LimitCtlRow = { key: string; name: string; kind: LimitKind; branch: string; unit: string; max: number; used: number; level: QuotaLevel };
/** NT-BH-088: ngân sách của chương trình (chỉ người được xem giá vốn) — đã dùng theo từng cửa hàng. */
export type BudgetRow = { key: string; name: string; budget: number; used: number; pct: number | null; level: BudgetLevel | null; shops: { branch: string; unit: string; used: number }[] };
export type ControlResult = {
  summary: {
    running: number; unused: number; expiring: number; expired: number;
    orders: number; revenue: number; discount: number; gifts: number;
    manualLines: number; manualAmount: number; giftShortOrders: number; findings: number; offlinePending: number; quotaNear: number; quotaOut: number;
    /** NT-BH-087: số dòng quà tay, tổng giá bán quà tay. */
    manualGiftLines: number; manualGiftValue: number;
    /** NT-BH-088: hạn mức số lượng sắp hết / đã hết; ngân sách sắp hết / vượt (0 khi không được xem). */
    limitNear: number; limitOut: number; budgetNear: number; budgetOver: number;
    /** NT-BH-092: số dòng đơn máy bán vượt hạn mức lượt / số lượng khi mất mạng (gửi bù vẫn nhận). */
    offlineOver: number;
  };
  running: PolicyRow[]; unused: PolicyRow[]; expiring: PolicyRow[]; expired: PolicyRow[];
  quotas: QuotaRow[]; findings: Finding[]; manual: ManualDiscountRow[]; manualGifts: ManualGiftView[];
  expiryDays: number;
  /** NT-BH-088: hạn mức số lượng, ngân sách (rỗng khi không được xem), nhóm cửa hàng theo chi nhánh (lọc chi nhánh). */
  limits: LimitCtlRow[]; budgets: BudgetRow[]; groups: BranchGroup[];
  /** NT-BH-092: đơn máy bán vượt hạn mức khi mất mạng (promo_uses.offline_over) trong kỳ. */
  offlineOver: OfflineOverRow[];
};

/** `programOnly` (NT-BH-092): bỏ phần đơn trong kỳ — chỉ cần bảng chương trình (sắp hết hạn, hạn mức, ngân sách) để đồng bộ cảnh báo. */
export async function promoControl(ctx: ActionContext, f: ControlFilter, opts: { canCost?: boolean; programOnly?: boolean } = {}): Promise<ControlResult> {
  const today = todayVn();
  const expiryDays = expiryDaysOf(await ctx.settings.get<unknown>(PROMO_EXPIRY_KEY));
  const book = policyBook(ctx);
  const [nowList, fromList] = await Promise.all([book.at(today), book.at(f.from)]);
  const branches = f.branches;

  const data = f.empty ? null : await ctx.data.module(async (tx: Tx) => {
    const bf = branches.length ? sql`AND branch_code IN (${sql.join(branches)})` : sql``;
    const orders = opts.programOnly ? [] : (await sql<OrderRow>`
      SELECT order_id, code, branch_code, business_date::text AS business_date, COALESCE(NULLIF(cashier_name, ''), created_by) AS cashier, total::text AS total,
             snapshot->'lines' AS lines, snapshot->'zBill'->'lines' AS zlines, draft->'giftEntitlements' AS gifts,
             to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS') AS created_at
        FROM mod_pos.orders
       WHERE status <> 'cancelled' AND business_date BETWEEN ${f.from} AND ${f.to} ${bf}
       ORDER BY business_date, code`.execute(tx)).rows;
    const usedKeys = new Set((await sql<{ policy_key: string }>`
      SELECT DISTINCT policy_key FROM mod_pos.promo_uses WHERE released_at IS NULL AND business_date BETWEEN ${f.from} AND ${f.to} ${bf}`.execute(tx)).rows.map((r) => r.policy_key));
    const quotaRows = (await sql<{ policy_key: string; branch_code: string; quota: number }>`
      SELECT policy_key, branch_code, quota FROM mod_pos.promo_quotas WHERE branch_code <> ${CUSTOMER_QUOTA}`.execute(tx)).rows;
    const used = quotaRows.length ? (await sql<{ policy_key: string; branch_code: string; n: string }>`
      SELECT policy_key, branch_code, count(*) AS n FROM mod_pos.promo_uses
       WHERE released_at IS NULL AND policy_key IN (${sql.join([...new Set(quotaRows.map((q) => q.policy_key))])}) ${bf}
       GROUP BY policy_key, branch_code`.execute(tx)).rows : [];
    const offlineOver = opts.programOnly ? [] : (await sql<{ ref_id: string; ref_code: string | null; branch_code: string; business_date: string; policy_key: string }>`
      SELECT ref_id, ref_code, branch_code, business_date::text AS business_date, policy_key FROM mod_pos.promo_uses
       WHERE source = 'pos' AND offline_over AND business_date BETWEEN ${f.from} AND ${f.to} ${bf}
       ORDER BY business_date, ref_code, policy_key`.execute(tx)).rows;
    const offline = (await sql<{ n: string }>`
      SELECT count(*) AS n FROM mod_pos.offline_reviews
       WHERE status = 'pending_approval' AND business_date BETWEEN ${f.from} AND ${f.to} ${bf}
         AND EXISTS (SELECT 1 FROM jsonb_array_elements(reasons) r WHERE r->>'reason' LIKE 'PROMO%')`.execute(tx)).rows[0]!.n;
    const names = new Map((await sql<{ policy_key: string; reason: string | null }>`
      SELECT DISTINCT ON (policy_key) policy_key, reason FROM mod_pos.promo_drafts ORDER BY policy_key, updated_at DESC`.execute(tx)).rows.map((r) => [r.policy_key, r.reason ?? '']));
    // NT-BH-088: hạn mức số lượng / ngân sách (mọi kỳ, như hạn mức lượt) + nhóm chi nhánh.
    const limitRows = await limitRowsOf(tx);
    const limitUsed = await usedByShop(tx, [...limitRows.keys()]);
    const groups = await branchGroupsOf(tx);
    return { orders, usedKeys, quotaRows, used, offline: Number(offline), names, limitRows, limitUsed, groups, offlineOver };
  });

  const nameOf = (key: string, p?: CtlPolicy) => p?.name || data?.names.get(key) || '';

  // ── Đơn: hậu kiểm, chiết khấu tay, tổng ─────────────────────────────────────────────────────────────────────────────
  const findings: Finding[] = [];
  const manual: ManualDiscountRow[] = [];
  let mgifts: ManualGiftView[] = [];
  let orders = 0, revenue = 0, discount = 0, gifts = 0;
  const giftShort = new Set<string>();
  const ordersByKey = new Map<string, number>();
  for (const r of data?.orders ?? []) {
    const lines = [...(r.lines ?? []), ...(r.zlines ?? [])].map((l) => ({ ...l, unitQty: num(l.unitQty), promoDiscount: num(l.promoDiscount) }));
    const o: CtlOrder = { orderId: r.order_id, code: r.code, branch: r.branch_code, date: r.business_date, cashier: r.cashier, lines, gifts: giftEntitlementsOf(r.gifts), time: r.created_at ?? '' };
    const keys = new Set(lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)));
    if (keys.size) {
      orders += 1;
      revenue += num(r.total);
      for (const k of keys) ordersByKey.set(k, (ordersByKey.get(k) ?? 0) + 1);
      for (const l of lines) {
        if (!l.policyRef) continue;
        if (l.isGift) gifts += l.unitQty;
        else discount += l.promoDiscount ?? 0;
      }
    }
    const list = keys.size || o.gifts?.length ? await book.at(o.date) : new Map<string, CtlPolicy>();
    const fs = checkOrder(o, (_d, key) => list.get(key));
    for (const x of fs) {
      if (!x.name) x.name = nameOf(x.key);
      if (x.kind === 'gift-short') giftShort.add(x.orderId);
    }
    findings.push(...fs);
    manual.push(...manualDiscounts(o));
    mgifts.push(...manualGifts(o));
  }
  // NT-BH-087 C12: giá vốn quà tay (tháng bán; chưa có → tháng gần nhất, "tạm tính") — chỉ người được xem giá vốn.
  const canCost = opts.canCost ?? ctx.can('pos:report');
  ctx.meta('cost', canCost);
  if (canCost && mgifts.length) {
    const lookup = costLookup(await ctx.data.module((tx: Tx) => costRows(tx, mgifts.map((g) => ({ sku: g.sku, itemId: g.itemId, branchCode: g.branch })))));
    mgifts = mgifts.map((g) => {
      const q = lookup(g.branch, g.sku, g.itemId, g.date);
      const baseQty = Math.round(g.qty * g.unitRatio * 10_000) / 10_000;
      return { ...g, unitCost: q.unitCost, costAmount: q.unitCost === null ? null : roundMoney(baseQty * q.unitCost), costMonth: q.month, provisional: q.provisional };
    });
  }

  // ── Chương trình ───────────────────────────────────────────────────────────────────────────────────────────────────
  const row = (p: CtlPolicy): PolicyRow => ({
    key: p.key, name: nameOf(p.key, p), from: p.from, to: p.to, branches: p.branchCodes, orders: ordersByKey.get(p.key) ?? 0,
    daysLeft: p.to ? daysLeft(p.to, today) : null,
  });
  const running = [...nowList.values()].filter((p) => inScope(p, branches) && p.from <= today && (p.to === null || p.to >= today)).map(row);
  const unused = running.filter((p) => !(data?.usedKeys.has(p.key)));
  const expiring = [...nowList.values()].filter((p) => inScope(p, branches) && expiringSoon(p, today, expiryDays)).map(row)
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  const expiredMap = new Map<string, CtlPolicy>();
  for (const p of [...fromList.values(), ...nowList.values()]) {
    if (inScope(p, branches) && p.to !== null && p.to >= f.from && p.to < today && p.to <= f.to) expiredMap.set(p.key, p);
  }
  const expired = [...expiredMap.values()].map(row);

  // ── Hạn mức lượt: sắp hết (≥ 80 %) / đã hết ───────────────────────────────────────────────────────────────────────────
  const quotas: QuotaRow[] = [];
  if (data) {
    const byKey = new Map<string, { branch_code: string; quota: number }[]>();
    for (const q of data.quotaRows) byKey.set(q.policy_key, [...(byKey.get(q.policy_key) ?? []), q]);
    for (const [key, rows] of byKey) {
      const p = nowList.get(key);
      if (p && !inScope(p, branches)) continue;
      const shops = new Set<string>([
        ...rows.map((r) => r.branch_code).filter((b) => b !== '*'),
        ...data.used.filter((u) => u.policy_key === key).map((u) => u.branch_code),
        ...(rows.some((r) => r.branch_code === '*') && p ? p.branchCodes : []),
      ]);
      for (const b of shops) {
        if (branches.length && !branches.includes(b)) continue;
        const quota = quotaFor(rows, b);
        if (quota === undefined) continue;
        const n = Number(data.used.find((u) => u.policy_key === key && u.branch_code === b)?.n ?? 0);
        const level = quotaLevel(n, quota);
        if (level) quotas.push({ key, name: nameOf(key, p), branch: b, quota, used: n, level });
      }
    }
    quotas.sort((a, b) => (a.level === b.level ? a.key.localeCompare(b.key) || a.branch.localeCompare(b.branch) : a.level === 'out' ? -1 : 1));
  }

  // ── NT-BH-088: hạn mức số lượng (tổng + từng cửa hàng) sắp hết ≥ 80 % / đã hết; ngân sách sắp hết ≥ 80 % / vượt > 100 % ─────────────
  const groups = data?.groups ?? [];
  const unit = unitOf(groups);
  for (const q of quotas) q.unit = unit(q.branch);
  const limits: LimitCtlRow[] = [];
  if (data) {
    for (const [key, rows] of data.limitRows) {
      if (!hasQtyLimit(rows)) continue;
      const p = nowList.get(key);
      if (p && !inScope(p, branches)) continue;
      const used = data.limitUsed.filter((u) => u.key === key);
      const shops = new Set<string>([
        ...rows.map((r) => r.branch).filter((b) => b !== LIMIT_TOTAL && b !== LIMIT_EACH), ...used.map((u) => u.branch),
        ...(rows.some((r) => r.branch === LIMIT_EACH) && p ? p.branchCodes : []),
      ]);
      for (const kind of LIMIT_KINDS) {
        const total = rows.find((r) => r.branch === LIMIT_TOTAL)?.[kind === 'gift' ? 'giftMax' : 'discountQtyMax'] ?? null;
        if (total !== null) {
          const n = Number(used.reduce((t, u) => t + u[kind], 0).toFixed(4));
          const level = qtyLevel(n, total);
          if (level) limits.push({ key, name: nameOf(key, p), kind, branch: '', unit: '', max: total, used: n, level });
        }
        for (const b of shops) {
          if (branches.length && !branches.includes(b)) continue;
          const max = maxOf(rows, b, kind).shop;
          if (max === null) continue;
          const n = Number((used.find((u) => u.branch === b)?.[kind] ?? 0).toFixed(4));
          const level = qtyLevel(n, max);
          if (level) limits.push({ key, name: nameOf(key, p), kind, branch: b, unit: unit(b), max, used: n, level });
        }
      }
    }
    limits.sort((a, b) => (a.level === b.level ? a.key.localeCompare(b.key) || a.branch.localeCompare(b.branch) || a.kind.localeCompare(b.kind) : a.level === 'out' ? -1 : 1));
  }
  // Ngân sách là số liệu chi phí: chỉ người được xem giá vốn (canCost, như bảng Quà tay); cả chương trình, không lọc theo cửa hàng (D1).
  const budgets: BudgetRow[] = data && canCost
    ? (await budgetUsage(ctx, budgetsOf(data.limitRows))).filter((b) => { const p = nowList.get(b.key); return !p || inScope(p, branches); })
      .map((b) => ({ ...b, name: nameOf(b.key, nowList.get(b.key)), shops: b.shops.map((s) => ({ ...s, unit: unit(s.branch) })) }))
      .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || a.key.localeCompare(b.key))
    : [];

  const offlineOver: OfflineOverRow[] = (data?.offlineOver ?? []).map((r) => ({
    orderId: r.ref_id, code: r.ref_code ?? '', branch: r.branch_code, date: r.business_date, key: r.policy_key, name: nameOf(r.policy_key, nowList.get(r.policy_key)),
  }));
  const round = (n: number) => roundMoney(n);
  const qty4 = (n: number) => Number(n.toFixed(4));
  return {
    summary: {
      running: running.length, unused: unused.length, expiring: expiring.length, expired: expired.length,
      orders, revenue: round(revenue), discount: round(discount), gifts: qty4(gifts),
      manualLines: manual.length, manualAmount: round(manual.reduce((s, m) => s + m.amount, 0)),
      giftShortOrders: giftShort.size, findings: findings.filter((x) => x.kind !== 'gift-short').length,
      offlinePending: data?.offline ?? 0,
      quotaNear: quotas.filter((q) => q.level === 'near').length, quotaOut: quotas.filter((q) => q.level === 'out').length,
      manualGiftLines: mgifts.length, manualGiftValue: round(mgifts.reduce((t, g) => t + g.saleValue, 0)),
      limitNear: limits.filter((x) => x.level === 'near').length, limitOut: limits.filter((x) => x.level === 'out').length,
      budgetNear: budgets.filter((b) => b.level === 'near').length, budgetOver: budgets.filter((b) => b.level === 'over').length,
      offlineOver: offlineOver.length,
    },
    running, unused, expiring, expired, quotas, findings, manual, manualGifts: mgifts, expiryDays, limits, budgets, groups, offlineOver,
  };
}

export type ControlOrderLine = {
  lineId: string; sku: string; name: string; unit: string; qty: number; unitPrice: number; promoDiscount: number; manualDiscount: number;
  amount: number; isGift: boolean; policyKey: string;
  /** NT-BH-087: quà tay (ngoài chương trình) và lý do giảm tay / quà tay của dòng. */
  manualGift: boolean; reason: string;
};

/** Một đơn của thẻ Kiểm soát (K9 — bấm dòng xem đơn): dòng hàng, chương trình, tiền giảm, chiết khấu tay, quà được hưởng. Không giá vốn. */
export async function promoControlOrder(ctx: ActionContext, orderId: string, branches: readonly string[] | null) {
  const r = await ctx.data.module(async (tx: Tx) => (await sql<OrderRow & { status: string }>`
    SELECT order_id, code, branch_code, business_date::text AS business_date, COALESCE(NULLIF(cashier_name, ''), created_by) AS cashier, total::text AS total, status,
           snapshot->'lines' AS lines, snapshot->'zBill'->'lines' AS zlines, draft->'giftEntitlements' AS gifts
      FROM mod_pos.orders WHERE order_id = ${orderId}`.execute(tx)).rows[0]);
  if (!r || (branches && !branches.includes(r.branch_code))) return null;
  const lines: ControlOrderLine[] = [...(r.lines ?? []), ...(r.zlines ?? [])].map((l, i) => {
    const x = l as CtlLine & { lineId?: string; unitName?: string; amount?: number; taxAmount?: number };
    const md = manualDiscounts({ orderId: '', code: '', branch: '', date: '', cashier: '', lines: [{ ...x, unitQty: num(x.unitQty) }] })[0];
    return {
      lineId: x.lineId ?? String(i), sku: x.sku, name: x.name ?? x.sku, unit: x.unitName ?? '', qty: num(x.unitQty),
      unitPrice: num(x.clientUnitPrice ?? x.unitPrice), promoDiscount: num(x.promoDiscount), manualDiscount: md?.amount ?? 0,
      amount: roundMoney(num(x.amount) + num(x.taxAmount)), isGift: Boolean(x.isGift), policyKey: x.policyRef?.key ?? '',
      manualGift: isManualGift(x), reason: reasonOf(x.manualReason),
    };
  });
  return {
    orderId: r.order_id, code: r.code, branch: r.branch_code, date: r.business_date, cashier: r.cashier, total: num(r.total), status: r.status,
    lines, gifts: giftEntitlementsOf(r.gifts),
  };
}
