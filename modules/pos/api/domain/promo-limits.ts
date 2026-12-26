/**
 * Ngân sách + hạn mức số lượng của chương trình khuyến mại (phiếu NT-BH-088) — hàm thuần, không đọc CSDL.
 * - Hạn mức số lượng (D4): tối đa SL quà tặng / SL hàng được giảm, mỗi loại có mức tổng cả chương trình và mức từng cửa hàng (mặc định
 *   mỗi cửa hàng + mức riêng). Trống = không giới hạn. Đếm theo ĐVT nhỏ nhất (D10).
 * - Hết mức nào trước chặn mức đó (D5): còn lại = min(tổng còn, cửa hàng còn), không âm.
 * - Ngân sách (D1–D3): một số tiền cho cả chương trình; đã dùng = BH24 tổng chi phí; chỉ cảnh báo — sắp hết ≥ 80 %, vượt > 100 %.
 * - Chọn cả chi nhánh (D9): nhóm cửa hàng theo đơn vị cấp trên của cơ cấu tổ chức (DM16, `unit_parent_code`).
 */
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hàm thuần hạn mức số lượng / ngân sách chương trình khuyến mại (đóng góp)
import { roundMoney, z } from '@bizcity/module-sdk';

/** Dòng mức tổng cả chương trình (kèm ngân sách) trong promo_limits. */
export const LIMIT_TOTAL = '@tong';
/** Dòng mức mặc định cho mỗi cửa hàng chưa khai riêng. */
export const LIMIT_EACH = '*';
export const LIMIT_KINDS = ['gift', 'discountQty'] as const;
export type LimitKind = (typeof LIMIT_KINDS)[number];
export const KIND_LABEL: Record<LimitKind, string> = { gift: 'SL quà tặng', discountQty: 'SL hàng được giảm' };

const qty = z.number().min(0, 'Hạn mức không được âm').max(1_000_000_000);
export const limitPartSchema = z.object({
  /** Mức tổng cả chương trình. */
  total: qty.optional(),
  /** Mức mỗi cửa hàng (cửa hàng chưa khai riêng). */
  perShop: qty.optional(),
  /** Mức riêng từng cửa hàng: { "CN01": 50 }. */
  shops: z.record(z.string().trim().min(1).max(32), qty).optional(),
});
export type LimitPart = z.infer<typeof limitPartSchema>;
export const limitsSchema = z.object({
  /** Ngân sách tiền cả chương trình (đồng). */
  budget: z.number().min(0, 'Ngân sách không được âm').max(1_000_000_000_000).optional(),
  gift: limitPartSchema.optional(),
  discountQty: limitPartSchema.optional(),
});
export type Limits = z.infer<typeof limitsSchema>;

/** Một dòng bảng promo_limits. */
export type LimitRow = { branch: string; giftMax: number | null; discountQtyMax: number | null; budget: number | null };
const COL: Record<LimitKind, 'giftMax' | 'discountQtyMax'> = { gift: 'giftMax', discountQty: 'discountQtyMax' };

export const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Bỏ phần trống (không có ô nào). */
export function cleanLimits(l: Limits | null | undefined): Limits {
  const part = (p?: LimitPart): LimitPart | undefined => {
    if (!p) return undefined;
    const shops = Object.fromEntries(Object.entries(p.shops ?? {}).map(([b, v]) => [b.trim(), r4(v)]).filter(([b]) => b));
    const out: LimitPart = {
      ...(p.total !== undefined ? { total: r4(p.total) } : {}), ...(p.perShop !== undefined ? { perShop: r4(p.perShop) } : {}),
      ...(Object.keys(shops).length ? { shops } : {}),
    };
    return Object.keys(out).length ? out : undefined;
  };
  const gift = part(l?.gift);
  const discountQty = part(l?.discountQty);
  return { ...(l?.budget !== undefined ? { budget: roundMoney(l.budget) } : {}), ...(gift ? { gift } : {}), ...(discountQty ? { discountQty } : {}) };
}

export const isEmptyLimits = (l: Limits | null | undefined) => Object.keys(cleanLimits(l)).length === 0;

/** Mức → dòng bảng (mỗi cửa hàng / mặc định / tổng một dòng). */
export function limitRows(l: Limits | null | undefined): LimitRow[] {
  const c = cleanLimits(l);
  const m = new Map<string, LimitRow>();
  const row = (b: string) => { let r = m.get(b); if (!r) { r = { branch: b, giftMax: null, discountQtyMax: null, budget: null }; m.set(b, r); } return r; };
  for (const kind of LIMIT_KINDS) {
    const p = c[kind];
    if (!p) continue;
    if (p.total !== undefined) row(LIMIT_TOTAL)[COL[kind]] = p.total;
    if (p.perShop !== undefined) row(LIMIT_EACH)[COL[kind]] = p.perShop;
    for (const [b, v] of Object.entries(p.shops ?? {})) row(b)[COL[kind]] = v;
  }
  if (c.budget !== undefined) row(LIMIT_TOTAL).budget = c.budget;
  return [...m.values()].sort((a, b) => a.branch.localeCompare(b.branch));
}

/** Dòng bảng → mức (ngược của limitRows). */
export function limitsOf(rows: readonly LimitRow[]): Limits {
  const out: Limits = {};
  for (const kind of LIMIT_KINDS) {
    const p: LimitPart = {};
    for (const r of rows) {
      const v = r[COL[kind]];
      if (v === null) continue;
      if (r.branch === LIMIT_TOTAL) p.total = v;
      else if (r.branch === LIMIT_EACH) p.perShop = v;
      else p.shops = { ...(p.shops ?? {}), [r.branch]: v };
    }
    if (Object.keys(p).length) out[kind] = p;
  }
  const b = rows.find((r) => r.branch === LIMIT_TOTAL)?.budget;
  if (b !== null && b !== undefined) out.budget = b;
  return cleanLimits(out);
}

/** Chương trình có hạn mức số lượng (quà hoặc hàng được giảm). */
export const hasQtyLimit = (rows: readonly LimitRow[]) => rows.some((r) => r.giftMax !== null || r.discountQtyMax !== null);

/** Mức tổng và mức của cửa hàng (dòng riêng, không thì dòng mặc định); null = không giới hạn. */
export function maxOf(rows: readonly LimitRow[], branch: string, kind: LimitKind): { total: number | null; shop: number | null } {
  const col = COL[kind];
  const total = rows.find((r) => r.branch === LIMIT_TOTAL)?.[col] ?? null;
  const own = rows.find((r) => r.branch === branch && branch !== LIMIT_TOTAL && branch !== LIMIT_EACH)?.[col] ?? null;
  return { total, shop: own ?? rows.find((r) => r.branch === LIMIT_EACH)?.[col] ?? null };
}

/** Còn lại = min(tổng còn, cửa hàng còn), không âm; null = không giới hạn. */
export function remainingOf(max: { total: number | null; shop: number | null }, usedTotal: number, usedShop: number): number | null {
  const parts = [max.total === null ? null : max.total - usedTotal, max.shop === null ? null : max.shop - usedShop].filter((x): x is number => x !== null);
  return parts.length ? r4(Math.max(0, Math.min(...parts))) : null;
}

/** Dòng đơn đủ để đếm số lượng theo chương trình. */
export type QtyLine = {
  policyRef?: { key: string } | undefined; isGift?: boolean | undefined; unitQty: number; unitRatio?: number | undefined;
  promoDiscount?: number | undefined; promoQty?: number | undefined; lineId?: string | undefined; sku?: string | undefined;
};
export type QtyUse = { gift: number; discountQty: number };

const baseQty = (l: QtyLine) => r4(l.unitQty * (l.unitRatio ?? 1));

/**
 * Số lượng dùng theo chương trình của một đơn (D10): quà = SL dòng quà quy ĐVT nhỏ nhất; hàng được giảm = `promoQty` (máy bán chỉ giảm một
 * phần dòng) hoặc cả dòng (dòng có tiền giảm theo chương trình).
 */
export function qtyUsesOf(lines: readonly QtyLine[]): Map<string, QtyUse> {
  const m = new Map<string, QtyUse>();
  for (const l of lines) {
    const key = l.policyRef?.key;
    if (!key) continue;
    const u = m.get(key) ?? { gift: 0, discountQty: 0 };
    if (l.isGift) u.gift = r4(u.gift + baseQty(l));
    else if ((l.promoDiscount ?? 0) > 0) u.discountQty = r4(u.discountQty + (l.promoQty ?? baseQty(l)));
    m.set(key, u);
  }
  return m;
}

// [2026-12-25 08:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 25/12 B2: dòng combo giá cố định không gửi promoQty → đếm theo phần hàng thuộc bộ ghi ở `combo`
// (Σ combo[].qty của chính chương trình, đơn vị nhỏ nhất — Core trả), không đếm cả dòng (đóng góp)
/** SL được giảm máy gửi (`promoQty`); vắng mà dòng có bộ combo của chính chương trình → Σ SL thuộc bộ; không có cả hai → undefined (đếm cả dòng). */
export function promoQtyOf(d: { promoQty?: number | undefined; policyRef?: { key: string } | undefined; combo?: readonly { key: string; qty?: number | undefined }[] | undefined }): number | undefined {
  if (d.promoQty !== undefined) return d.promoQty;
  const own = (d.combo ?? []).filter((c) => c.key === d.policyRef?.key && c.qty !== undefined);
  return own.length ? r4(own.reduce((t, c) => t + c.qty!, 0)) : undefined;
}

/** Dòng mang `promoQty` lớn hơn số lượng (ĐVT nhỏ nhất) của dòng — máy gửi sai. */
export function promoQtyIssues(lines: readonly QtyLine[]): { lineId: string; sku: string; promoQty: number; baseQty: number }[] {
  return lines.filter((l) => l.promoQty !== undefined && l.promoQty > baseQty(l) + 1e-9)
    .map((l) => ({ lineId: l.lineId ?? '', sku: l.sku ?? '', promoQty: l.promoQty!, baseQty: baseQty(l) }));
}

/** Trạng thái một loại hạn mức của chương trình ở một cửa hàng. */
export type KindState = { max: { total: number | null; shop: number | null }; usedTotal: number; usedShop: number; remaining: number | null };
export type LimitState = { key: string; gift: KindState; discountQty: KindState };

export function stateOf(key: string, rows: readonly LimitRow[], branch: string, used: { total: QtyUse; shop: QtyUse }): LimitState {
  const one = (kind: LimitKind): KindState => {
    const max = maxOf(rows, branch, kind);
    return { max, usedTotal: used.total[kind], usedShop: used.shop[kind], remaining: remainingOf(max, used.total[kind], used.shop[kind]) };
  };
  return { key, gift: one('gift'), discountQty: one('discountQty') };
}

/** Đơn vượt phần còn lại (đúng khuôn chi tiết lỗi POS_PROMO_QUOTA của hợp đồng máy bán). */
export type LimitShort = { policyKey: string; kind: LimitKind; remaining: number; need: number; total: number | null; shop: number | null; usedTotal: number; usedShop: number };

export function limitShorts(states: readonly LimitState[], need: ReadonlyMap<string, QtyUse>): LimitShort[] {
  const out: LimitShort[] = [];
  for (const s of states) {
    const n = need.get(s.key);
    if (!n) continue;
    for (const kind of LIMIT_KINDS) {
      const k = s[kind];
      if (k.remaining === null || n[kind] <= 0 || n[kind] <= k.remaining + 1e-9) continue;
      out.push({ policyKey: s.key, kind, remaining: k.remaining, need: n[kind], total: k.max.total, shop: k.max.shop, usedTotal: k.usedTotal, usedShop: k.usedShop });
    }
  }
  return out.sort((a, b) => a.policyKey.localeCompare(b.policyKey) || a.kind.localeCompare(b.kind));
}

const vn = (n: number) => n.toLocaleString('vi-VN');

/** Câu báo vượt hạn mức số lượng: "KM-A — SL quà tặng còn 1, đơn 2". */
export function limitMessage(shorts: readonly LimitShort[], branch: string): string {
  return `Chương trình khuyến mại hết hạn mức số lượng ở ${branch}: ${shorts.map((s) => `${s.policyKey} — ${KIND_LABEL[s.kind]} còn ${vn(s.remaining)}, đơn ${vn(s.need)}`).join('; ')}`
    + ' — tặng / giảm tới phần còn lại (hoặc bỏ khuyến mại đó) rồi thanh toán lại';
}

/** Cảnh báo ngân sách (D3): sắp hết ≥ 80 %, vượt > 100 %. Ngân sách 0 mà đã dùng > 0 = vượt. */
export const BUDGET_NEAR = 0.8;
export type BudgetLevel = 'near' | 'over';
export function budgetLevel(used: number, budget: number | null | undefined): BudgetLevel | null {
  if (budget === null || budget === undefined) return null;
  if (used > budget) return 'over';
  if (budget > 0 && used / budget >= BUDGET_NEAR) return 'near';
  return null;
}
/** % đã dùng ngân sách (1 số lẻ); ngân sách 0 → null. */
export const budgetPct = (used: number, budget: number | null | undefined) => (budget ? Math.round((used / budget) * 1000) / 10 : null);

/** Mức hạn mức số lượng (như lượt K4): hết khi đã dùng ≥ mức; sắp hết ≥ 80 %. */
export function qtyLevel(used: number, max: number): 'near' | 'out' | null {
  if (max <= 0 || used >= max) return 'out';
  return used / max >= BUDGET_NEAR ? 'near' : null;
}

/** Câu tóm tắt thay đổi cho nhật ký: "Tối đa SL quà tặng — tổng: 3 → 5". */
export function limitChanges(before: Limits | null | undefined, after: Limits | null | undefined): string[] {
  const a = cleanLimits(before);
  const b = cleanLimits(after);
  const out: string[] = [];
  const show = (v: number | undefined, money = false) => (v === undefined ? 'trống' : money ? `${vn(v)}đ` : vn(v));
  if (a.budget !== b.budget) out.push(`Ngân sách: ${show(a.budget, true)} → ${show(b.budget, true)}`);
  for (const kind of LIMIT_KINDS) {
    const pa = a[kind] ?? {};
    const pb = b[kind] ?? {};
    const label = `Tối đa ${KIND_LABEL[kind]}`;
    if (pa.total !== pb.total) out.push(`${label} — tổng: ${show(pa.total)} → ${show(pb.total)}`);
    if (pa.perShop !== pb.perShop) out.push(`${label} — mỗi cửa hàng: ${show(pa.perShop)} → ${show(pb.perShop)}`);
    for (const shop of [...new Set([...Object.keys(pa.shops ?? {}), ...Object.keys(pb.shops ?? {})])].sort()) {
      const x = pa.shops?.[shop];
      const y = pb.shops?.[shop];
      if (x !== y) out.push(`${label} — ${shop}: ${show(x)} → ${show(y)}`);
    }
  }
  return out;
}

/** Cửa hàng có trong danh mục (bizcity_read.branches) — đơn vị cấp trên theo cơ cấu tổ chức DM16. */
export type BranchUnit = { code: string; name: string; unitParentCode: string | null; isActive: boolean };
export type BranchGroup = { code: string; name: string; shops: { code: string; name: string }[] };

/** Nhóm cửa hàng đang dùng theo đơn vị cấp trên (D9 "Chọn cả chi nhánh"); cửa hàng chưa có cấp trên không vào nhóm nào. */
export function branchGroups(branches: readonly BranchUnit[]): BranchGroup[] {
  const names = new Map(branches.map((b) => [b.code, b.name]));
  const m = new Map<string, BranchGroup>();
  for (const b of branches) {
    if (!b.isActive || !b.unitParentCode) continue;
    let g = m.get(b.unitParentCode);
    if (!g) { g = { code: b.unitParentCode, name: names.get(b.unitParentCode) ?? b.unitParentCode, shops: [] }; m.set(b.unitParentCode, g); }
    g.shops.push({ code: b.code, name: b.name });
  }
  for (const g of m.values()) g.shops.sort((a, b) => a.code.localeCompare(b.code));
  return [...m.values()].filter((g) => g.shops.length).sort((a, b) => a.code.localeCompare(b.code));
}

/** Mã chi nhánh (đơn vị cấp trên) của cửa hàng; không có → ''. */
export const unitOf = (groups: readonly BranchGroup[]) => {
  const m = new Map(groups.flatMap((g) => g.shops.map((s) => [s.code, g.code] as const)));
  return (shop: string) => m.get(shop) ?? '';
};

// [2026-12-07 06:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (13): nhóm cửa hàng theo phạm vi quyền (đóng góp)
/** Nhóm cửa hàng chỉ giữ cửa hàng trong phạm vi; nhóm không còn cửa hàng nào thì bỏ. Phạm vi null = mọi cửa hàng. */
export function nhomTrongPhamVi<G extends { shops: { code: string }[] }>(groups: readonly G[], scope: readonly string[] | null): G[] {
  if (!scope) return [...groups];
  return groups.map((g) => ({ ...g, shops: g.shops.filter((s) => scope.includes(s.code)) })).filter((g) => g.shops.length > 0);
}
