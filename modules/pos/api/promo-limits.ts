/**
 * Ngân sách + hạn mức số lượng chương trình khuyến mại (phiếu NT-BH-088) — đọc / ghi bảng của module (promo_limits, promo_limit_log,
 * promo_uses), đọc cơ cấu cửa hàng ở khung nhìn bizcity_read.branches (unit_parent_code, NT-BH-080). Ngân sách đã dùng = BH24 tổng chi phí:
 * dùng lại promoCostData (promo-cost.ts), không tính công thức riêng. Tính ở domain/promo-limits.ts.
 */
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hạn mức số lượng / ngân sách chương trình khuyến mại (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import {
  branchGroups, budgetLevel, budgetPct, hasQtyLimit, limitChanges, limitRows, limitShorts, limitsOf, r4, stateOf,
  type BranchGroup, type BudgetLevel, type LimitRow, type LimitShort, type LimitState, type Limits, type QtyUse,
} from './domain/promo-limits.js';
import { promoCostByShop } from './domain/promo-cost.js';
import { promoCostData } from './promo-cost.js';
import type { Tx } from './promo.js';
import { todayVn } from './read.js';

const lockKey = async (tx: Tx, key: string) => { await sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`.execute(tx); };
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Dòng hạn mức theo chương trình (mọi chương trình khi không truyền `keys`). */
export async function limitRowsOf(tx: Tx, keys?: readonly string[]): Promise<Map<string, LimitRow[]>> {
  if (keys && !keys.length) return new Map();
  const rows = (await sql<{ policy_key: string; branch_code: string; gift_max: string | null; discount_qty_max: string | null; budget: string | null }>`
    SELECT policy_key, branch_code, gift_max, discount_qty_max, budget FROM mod_pos.promo_limits
     ${keys ? sql`WHERE policy_key IN (${sql.join([...keys])})` : sql``} ORDER BY policy_key, branch_code`.execute(tx)).rows;
  const m = new Map<string, LimitRow[]>();
  for (const r of rows) {
    m.set(r.policy_key, [...(m.get(r.policy_key) ?? []), { branch: r.branch_code, giftMax: num(r.gift_max), discountQtyMax: num(r.discount_qty_max), budget: num(r.budget) }]);
  }
  return m;
}

/** Số lượng đã dùng (chưa trả) theo chương trình × cửa hàng; `excludeRef`: bỏ đơn / phiếu đang xét. */
async function usedRows(tx: Tx, keys: readonly string[], excludeRef?: string) {
  if (!keys.length) return [];
  return (await sql<{ policy_key: string; branch_code: string; gift: string; dq: string }>`
    SELECT policy_key, branch_code, sum(gift_base_qty) AS gift, sum(discount_qty) AS dq FROM mod_pos.promo_uses
     WHERE released_at IS NULL AND policy_key IN (${sql.join([...keys])}) ${excludeRef ? sql`AND ref_id <> ${excludeRef}` : sql``}
     GROUP BY policy_key, branch_code`.execute(tx)).rows.map((r) => ({ key: r.policy_key, branch: r.branch_code, gift: Number(r.gift), discountQty: Number(r.dq) }));
}

const usedOf = (rows: Awaited<ReturnType<typeof usedRows>>, key: string, branch: string): { total: QtyUse; shop: QtyUse } => {
  const total = { gift: 0, discountQty: 0 };
  const shop = { gift: 0, discountQty: 0 };
  for (const r of rows) {
    if (r.key !== key) continue;
    total.gift = r4(total.gift + r.gift); total.discountQty = r4(total.discountQty + r.discountQty);
    if (r.branch === branch) { shop.gift = r4(shop.gift + r.gift); shop.discountQty = r4(shop.discountQty + r.discountQty); }
  }
  return { total, shop };
};

/** Trạng thái hạn mức số lượng của các chương trình ở một cửa hàng (chỉ chương trình có hạn mức số lượng). */
export async function limitState(tx: Tx, branch: string, keys?: readonly string[], excludeRef?: string): Promise<LimitState[]> {
  const rowsBy = await limitRowsOf(tx, keys ? [...new Set(keys)].sort() : undefined);
  const list = [...rowsBy].filter(([, rows]) => hasQtyLimit(rows)).map(([k]) => k).sort();
  const used = await usedRows(tx, list, excludeRef);
  return list.map((key) => stateOf(key, rowsBy.get(key)!, branch, usedOf(used, key, branch)));
}

/**
 * Máy bán nhận đơn: khoá chương trình (mức tổng chung mọi cửa hàng — thứ tự mã cố định) tới hết giao dịch rồi đếm; trả phần vượt.
 * Chỉ khoá chương trình có hạn mức số lượng (chương trình khác không phải chạy nối tiếp).
 */
export async function checkLimits(tx: Tx, branch: string, need: ReadonlyMap<string, QtyUse>, excludeRef: string): Promise<LimitShort[]> {
  const keys = [...need.keys()].sort();
  if (!keys.length) return [];
  const rowsBy = await limitRowsOf(tx, keys);
  const limited = keys.filter((k) => hasQtyLimit(rowsBy.get(k) ?? []));
  if (!limited.length) return [];
  for (const k of limited) await lockKey(tx, `pos:promo-limit:${k}`);
  return limitShorts(await limitState(tx, branch, limited, excludeRef), need);
}

/** GET /promo/limits cho máy bán: chương trình có hạn mức số lượng — còn lại (min tổng / cửa hàng; null = không giới hạn). */
export async function posLimits(tx: Tx, branch: string) {
  return (await limitState(tx, branch)).map((s) => ({ policyKey: s.key, gift: { remaining: s.gift.remaining }, discountQty: { remaining: s.discountQty.remaining } }));
}

/**
 * Ghi mức của một chương trình (thay hết dòng cũ). Đổi thì ghi nhật ký (ai, giờ, cũ → mới); không đổi thì thôi.
 * `keepBudget`: giữ ngân sách đang có khi `next` không mang ngân sách (người sửa không được xem giá vốn / bản nháp không khai ngân sách).
 */
export async function saveLimits(tx: Tx, ctx: ActionContext, key: string, next: Limits | null | undefined, o: { source: 'edit' | 'approve'; draftId?: string | null; keepBudget?: boolean }) {
  await lockKey(tx, `pos:promo-limit:${key}`);
  const before = limitsOf((await limitRowsOf(tx, [key])).get(key) ?? []);
  const merged = o.keepBudget && next?.budget === undefined && before.budget !== undefined ? { ...(next ?? {}), budget: before.budget } : next;
  const rows = limitRows(merged);
  const after = limitsOf(rows);
  const changes = limitChanges(before, after);
  if (!changes.length) return { key, limits: after, changes };
  await sql`DELETE FROM mod_pos.promo_limits WHERE policy_key = ${key}`.execute(tx);
  for (const r of rows) {
    await sql`INSERT INTO mod_pos.promo_limits (tenant_id, policy_key, branch_code, gift_max, discount_qty_max, budget, updated_by)
      VALUES (${ctx.tenant.id}, ${key}, ${r.branch}, ${r.giftMax}, ${r.discountQtyMax}, ${r.budget}, ${ctx.actor.id})`.execute(tx);
  }
  await sql`INSERT INTO mod_pos.promo_limit_log (tenant_id, policy_key, source, draft_id, old_value, new_value, note, actor, actor_name)
    VALUES (${ctx.tenant.id}, ${key}, ${o.source}, ${o.draftId ?? null}::uuid, ${JSON.stringify(before)}::jsonb, ${JSON.stringify(after)}::jsonb,
            ${changes.join('; ')}, ${ctx.actor.id}, ${ctx.actor.name || null})`.execute(tx);
  return { key, limits: after, changes };
}

/** Nhật ký sửa hạn mức của một chương trình (mới nhất trước). */
export async function limitLog(tx: Tx, key: string) {
  return (await sql<{ source: string; old_value: Limits; new_value: Limits; note: string; actor: string; actor_name: string | null; at: Date }>`
    SELECT source, old_value, new_value, note, actor, actor_name, at FROM mod_pos.promo_limit_log WHERE policy_key = ${key} ORDER BY at DESC, id DESC LIMIT 200`.execute(tx)).rows
    .map((r) => ({ source: r.source, before: r.old_value, after: r.new_value, note: r.note, actor: r.actor, actorName: r.actor_name ?? '', at: r.at.toISOString() }));
}

/** Nhóm cửa hàng theo chi nhánh (đơn vị cấp trên theo cơ cấu tổ chức DM16). */
export async function branchGroupsOf(tx: Tx): Promise<BranchGroup[]> {
  const rows = (await sql<{ code: string; name: string; unit_parent_code: string | null; is_active: boolean | null }>`
    SELECT code, name, unit_parent_code, is_active FROM bizcity_read.branches ORDER BY code`.execute(tx)).rows;
  return branchGroups(rows.map((r) => ({ code: r.code, name: r.name, unitParentCode: r.unit_parent_code, isActive: r.is_active !== false })));
}

/** Số lượng đã dùng theo chương trình × cửa hàng (mọi kỳ, chưa trả) — bảng hạn mức ở BH18. */
export async function usedByShop(tx: Tx, keys: readonly string[]) {
  return usedRows(tx, keys);
}

export type BudgetUse = { key: string; budget: number; used: number; pct: number | null; level: BudgetLevel | null; shops: { branch: string; used: number }[] };

/**
 * Ngân sách đã dùng (D2) = tổng chi phí BH24 của chương trình (tiền giảm + giá vốn quà) từ ngày đơn đầu tiên áp chương trình tới hôm nay,
 * mọi cửa hàng (ngân sách cả chương trình). Chỉ gọi khi người xem được xem giá vốn (pos:report).
 */
export async function budgetUsage(ctx: ActionContext, budgets: ReadonlyMap<string, number>): Promise<BudgetUse[]> {
  const keys = [...budgets.keys()].sort();
  if (!keys.length) return [];
  const first = await ctx.data.module(async (tx: Tx) => (await sql<{ d: string | null }>`
    SELECT min(business_date)::text AS d FROM mod_pos.promo_uses WHERE policy_key IN (${sql.join(keys)})`.execute(tx)).rows[0]?.d ?? null);
  const today = todayVn();
  const lines = first
    ? (await promoCostData(ctx, { from: first < today ? first : today, to: today, branches: [], channels: [], empty: false }, { kinds: ['promo'] })).lines
    : [];
  return keys.map((key) => {
    const shops = promoCostByShop(lines, key).map((s) => ({ branch: s.branchCode, used: s.cost }));
    const used = roundMoney(shops.reduce((t, s) => t + s.used, 0));
    const budget = budgets.get(key)!;
    return { key, budget, used, pct: budgetPct(used, budget), level: budgetLevel(used, budget), shops };
  });
}

/** Ngân sách đang đặt theo chương trình (dòng tổng). */
export const budgetsOf = (rowsBy: ReadonlyMap<string, LimitRow[]>) =>
  new Map([...rowsBy].flatMap(([key, rows]) => { const b = rows.find((r) => r.budget !== null)?.budget; return b === null || b === undefined ? [] : [[key, b] as const]; }));
