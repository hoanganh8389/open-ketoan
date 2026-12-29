/**
 * Chương trình khuyến mại (phiếu NT-BH-025) — hàm thuần, không đọc CSDL: khuôn nháp, mã hàng của chương trình, cảnh báo trùng
 * (cùng mã hàng, cùng cửa hàng, giao thời gian), hạn mức lượt theo cửa hàng, lượt dùng của một đơn.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: hàm thuần nháp / trùng / hạn mức khuyến mại (đóng góp)
import { z } from '@bizcity/module-sdk';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hạn mức số lượng / ngân sách đi kèm bản nháp (đặt lúc duyệt), số lượng dùng theo ĐVT nhỏ nhất (đóng góp)
import { limitsSchema, qtyUsesOf } from './promo-limits.js';

/** Khuôn khuyến mại nội tuyến của màn BH18 (Core kiểm lại nội dung khi phát hành). */
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: mở ba khuôn @2 (NT-BH-040) cho bản nháp — trước đây màn có loại @2 nhưng lưu bị từ chối (đóng góp)
export const PROMO_CONTRACTS = [
  'sale.promo.tiered@1', 'sale.promo.order_discount@1', 'sale.promo.order_gift@1',
  'sale.promo.combo@1', 'sale.promo.cheapest_free@1', 'sale.promo.buy_x_get_y@1',
  'sale.promo.price_lines@2', 'sale.promo.buy_x_get_y@2', 'sale.promo.order_gift@2',
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-16): combo bộ sản phẩm (pool) — loại 13 của plugin cũ (đóng góp)
  'sale.promo.pool_combo@2',
  // [2026-12-24 04:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: pool nhiều mức (@3); NT-BH-144: combo giá cố định nhiều bộ (combo@2) (đóng góp)
  'sale.promo.pool_combo@3', 'sale.promo.combo@2',
] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
export const quotaSchema = z.object({
  /** Số lượt (đơn) mỗi cửa hàng — áp cho mọi cửa hàng của chương trình chưa khai riêng. */
  perBranch: z.number().int().min(0).max(1_000_000).optional(),
  /** Số lượt riêng từng cửa hàng: { "CN01": 2 }. */
  branches: z.record(z.string().trim().min(1).max(32), z.number().int().min(0).max(1_000_000)).optional(),
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K6): số lượt tối đa mỗi khách (đơn có khách; khách lẻ không giới hạn) (đóng góp)
  perCustomer: z.number().int().min(1).max(1_000_000).optional(),
  /** NT-BH-088: hạn mức số lượng quà / hàng được giảm + ngân sách — ghi vào promo_limits lúc duyệt; trống = giữ mức đang có. */
  limits: limitsSchema.optional(),
});
export type Quota = z.infer<typeof quotaSchema>;

export const draftContentSchema = z.object({
  key: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/, 'Mã khuyến mại: 2–64 ký tự chữ, số, dấu chấm, gạch'),
  ruleContract: z.enum(PROMO_CONTRACTS),
  params: z.record(z.string(), z.unknown()),
  branchCodes: z.array(z.string().trim().min(1).max(32)).max(500).default([]),
  effectiveFrom: day,
  reason: z.string().trim().max(500).optional(),
  quota: quotaSchema.nullable().optional(),
});
export type DraftContent = z.infer<typeof draftContentSchema>;

/** Mã hàng chương trình xét đến; `null` = cả đơn (khuyến mại theo tổng đơn không giới hạn nhóm hàng). */
export function skusOf(contract: string, p: Record<string, unknown>): string[] | null {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const sku = (v: unknown) => (v && typeof v === 'object' && typeof (v as { sku?: unknown }).sku === 'string' ? [(v as { sku: string }).sku] : []);
  switch (contract) {
    case 'sale.promo.combo@1': return [...new Set((Array.isArray(p.items) ? p.items : []).flatMap(sku))];
    // NT-BH-144: mã thành phần của mọi bộ.
    case 'sale.promo.combo@2': return [...new Set((Array.isArray(p.bundles) ? p.bundles : []).flatMap((b) => (b && typeof b === 'object' && Array.isArray((b as { items?: unknown }).items) ? (b as { items: unknown[] }).items : [])).flatMap(sku))];
    case 'sale.promo.buy_x_get_y@1': return [...new Set([...sku(p.buy), ...sku(p.get)])];
    // NT-BH-049: khuôn @2 — mã của dòng / mã mua + quà / mã lẻ của phạm vi; phạm vi chỉ nhóm / nhãn (không mã lẻ) coi như cả đơn.
    case 'sale.promo.price_lines@2': return [...new Set((Array.isArray(p.lines) ? p.lines : []).flatMap(sku))];
    case 'sale.promo.buy_x_get_y@2': {
      // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: nhiều combo — mã mua / quà của mọi combo (đóng góp)
      type Combo = { buy?: { items?: unknown[] }; get?: { options?: unknown[] } };
      const all: Combo[] = [{ buy: p.buy as Combo['buy'], get: p.get as Combo['get'] }, ...(Array.isArray(p.combos) ? (p.combos as Combo[]) : [])];
      const sc = list(((p.scope ?? {}) as { skus?: unknown }).skus);
      const s = [...new Set([...all.flatMap((c) => (c.buy?.items ?? []).flatMap(sku)), ...sc])];
      return s.length ? [...new Set([...s, ...all.flatMap((c) => (c.get?.options ?? []).flatMap(sku))])] : null;
    }
    case 'sale.promo.order_gift@2': { const s = list(((p.scope ?? {}) as { skus?: unknown }).skus); return s.length ? s : null; }
    case 'sale.promo.order_discount@1':
    case 'sale.promo.order_gift@1': { const s = list(p.skus); return s.length ? s : null; }
    default: return list(p.skus);
  }
}

/** Cửa sổ chiến dịch: từ max(ngày áp, validFrom) tới min(effectiveTo, validTo); trống = không hạn. */
export function windowOf(p: Record<string, unknown>, effectiveFrom: string | null, effectiveTo: string | null = null): { from: string; to: string | null } {
  const vf = typeof p.validFrom === 'string' ? p.validFrom : '';
  const vt = typeof p.validTo === 'string' ? p.validTo : null;
  const from = [vf, effectiveFrom ?? ''].sort().pop() ?? '';
  const to = [vt, effectiveTo].filter((x): x is string => Boolean(x)).sort()[0] ?? null;
  return { from, to };
}

export type PromoShape = { key: string; contract: string; params: Record<string, unknown>; branchCodes: string[]; from: string; to: string | null };
// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 11: kèm áp riêng / ưu tiên của chương trình kia + khoảng thời gian giao của hai bên (hộp cảnh báo trùng dạng bảng) (đóng góp)
export type Overlap = {
  key: string; source: 'published' | 'draft'; status: string; name: string; branches: string[]; from: string; to: string | null; skus: string[] | null;
  /** Chương trình kia "áp riêng" (`params.exclusive`) — không áp đồng thời chương trình khác. */
  exclusive: boolean;
  /** Độ ưu tiên của chương trình kia (`params.priority`, mặc định 0). */
  priority: number;
  /** Khoảng thời gian giao của hai chương trình (to null = không hạn). */
  overlapFrom: string; overlapTo: string | null;
};

/** Áp riêng / ưu tiên của một nội dung chương trình. */
export const stackOf = (p: Record<string, unknown> | null | undefined) => ({ exclusive: p?.exclusive === true, priority: Number(p?.priority ?? 0) || 0 });
/** Giao hai khoảng hiệu lực (đã biết là giao nhau): từ = muộn hơn, đến = sớm hơn (null = không hạn). */
export const windowMeet = (a: { from: string; to: string | null }, b: { from: string; to: string | null }) => ({
  overlapFrom: [a.from, b.from].sort().pop() ?? '', overlapTo: [a.to, b.to].filter((x): x is string => Boolean(x)).sort()[0] ?? null,
});

// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C3, C4): điều kiện kênh của chương trình — máy chủ kiểm lại khi nhận đơn (cùng luật
// channelBlock của khuôn Core, NT-BH-065) và kiểm trùng theo kênh: hai chương trình không có kênh chung thì không trùng (đóng góp)
/** Điều kiện kênh của chương trình (`params.conditions`). */
export type ChannelCond = { channelKinds?: string[]; channels?: string[] };
export const channelCondOf = (p: Record<string, unknown> | null | undefined): ChannelCond | null => {
  const c = (p?.conditions ?? null) as ChannelCond | null;
  return c && (c.channelKinds?.length || c.channels?.length) ? { ...(c.channelKinds?.length ? { channelKinds: c.channelKinds } : {}), ...(c.channels?.length ? { channels: c.channels } : {}) } : null;
};
/** Lý do kênh của đơn (`channel` mã, `kind` loại) không đạt điều kiện kênh; null = đạt / không có điều kiện. */
export function channelMismatch(c: ChannelCond | null | undefined, channel: string | null | undefined, kind: string | null | undefined): string | null {
  if (!c || (!c.channelKinds?.length && !c.channels?.length)) return null;
  const code = (channel ?? '').trim().toUpperCase();
  if (c.channelKinds?.length) {
    if (kind !== 'online' && kind !== 'offline') return 'chương trình theo kênh bán — đơn chưa xác định kênh (online / offline)';
    if (!c.channelKinds.includes(kind)) return `chỉ áp kênh ${c.channelKinds.map((k) => (k === 'online' ? 'online' : 'tại cửa hàng (offline)')).join(', ')}`;
  }
  if (c.channels?.length) {
    if (!code) return 'chương trình theo kênh bán — đơn chưa có mã kênh';
    if (!c.channels.some((x) => x.trim().toUpperCase() === code)) return `chỉ áp kênh ${c.channels.join(', ')}`;
  }
  return null;
}
export type PromoChannelIssue = { key: string; channel: string; kind: string | null; why: string };
export const promoChannelMessage = (xs: readonly PromoChannelIssue[]) =>
  `Khuyến mại không áp được cho kênh bán ${xs[0]!.channel}: ${xs.map((x) => `${x.key} — ${x.why}`).join('; ')} — chọn đúng kênh trên hoá đơn rồi tính lại khuyến mại`;
/**
 * Hai điều kiện kênh không bao giờ cùng đạt một đơn. Vắng điều kiện = mọi kênh. Kênh chọn cụ thể so loại qua `kindOf` (danh mục Kênh bán hàng);
 * kênh không tra được loại → coi như có thể trùng (nhắc thừa hơn bỏ sót — chọn tạm T6).
 */
export function channelsDisjoint(a: ChannelCond | null | undefined, b: ChannelCond | null | undefined, kindOf: (code: string) => string | undefined = () => undefined): boolean {
  if (!a || !b) return false;
  const ka = a.channelKinds?.length ? a.channelKinds : null, kb = b.channelKinds?.length ? b.channelKinds : null;
  const up = (xs?: string[]) => (xs?.length ? xs.map((x) => x.trim().toUpperCase()) : null);
  const ca = up(a.channels), cb = up(b.channels);
  if (!ca && !cb) return Boolean(ka && kb && !ka.some((k) => kb.includes(k)));
  const codes = ca && cb ? ca.filter((x) => cb.includes(x)) : (ca ?? cb)!;
  return !codes.some((code) => {
    const k = kindOf(code);
    return !k || ((!ka || ka.includes(k)) && (!kb || kb.includes(k)));
  });
}

/** Hai chương trình trùng: cùng mã hàng (cả đơn coi như trùng mọi mã), cùng cửa hàng (rỗng = mọi cửa hàng), thời gian giao nhau. */
export function overlapOf(a: PromoShape, b: PromoShape, kindOf?: (code: string) => string | undefined): { skus: string[] | null; branches: string[] } | null {
  if (a.key === b.key) return null;
  // NT-BH-067 (C4): khác kênh (Chỉ online ↔ Chỉ offline, chọn kênh không chung) → không bao giờ cùng áp một đơn → không trùng.
  if (channelsDisjoint(channelCondOf(a.params), channelCondOf(b.params), kindOf)) return null;
  const sa = skusOf(a.contract, a.params);
  const sb = skusOf(b.contract, b.params);
  let skus: string[] | null = null;
  if (sa && sb) {
    skus = sa.filter((s) => sb.includes(s));
    if (!skus.length) return null;
  } else skus = sa ?? sb;
  let branches: string[] = [];
  if (a.branchCodes.length && b.branchCodes.length) {
    branches = a.branchCodes.filter((x) => b.branchCodes.includes(x));
    if (!branches.length) return null;
  } else branches = a.branchCodes.length ? a.branchCodes : b.branchCodes;
  if (a.to && b.from && a.to < b.from) return null;
  if (b.to && a.from && b.to < a.from) return null;
  return { skus, branches };
}

/** Dòng hạn mức theo khách trong promo_quotas (NT-BH-049, K6) — không trùng mã cửa hàng thật. */
export const CUSTOMER_QUOTA = '@khach';

/** Hạn mức thành dòng bảng promo_quotas: cửa hàng `*` = mặc định; `@khach` = lượt mỗi khách. */
export function quotaRows(q: Quota | null | undefined): { branch: string; quota: number }[] {
  if (!q) return [];
  const rows = Object.entries(q.branches ?? {}).map(([branch, quota]) => ({ branch, quota }));
  if (q.perBranch !== undefined) rows.push({ branch: '*', quota: q.perBranch });
  if (q.perCustomer !== undefined) rows.push({ branch: CUSTOMER_QUOTA, quota: q.perCustomer });
  return rows;
}

/** Hạn mức của cửa hàng: dòng riêng, không thì dòng `*`; không có = không giới hạn (undefined). */
export function quotaFor(rows: readonly { branch_code: string; quota: number }[], branch: string): number | undefined {
  return (rows.find((r) => r.branch_code === branch && branch !== CUSTOMER_QUOTA) ?? rows.find((r) => r.branch_code === '*'))?.quota;
}

export type PromoUse = {
  key: string; discount: number; giftQty: number;
  /** NT-BH-088: số quà / số hàng được giảm quy ĐVT nhỏ nhất (đếm hạn mức số lượng). */
  giftBaseQty: number; discountQty: number;
};

/**
 * Lượt dùng của một đơn theo chương trình: dòng mang policyRef; tiền giảm = promoDiscount / discount của dòng, quà = SL dòng quà (ĐVT bán).
 * NT-BH-088: `ratio` (ĐVT bán → ĐVT nhỏ nhất, thiếu = 1), `promoQty` (máy bán chỉ giảm một phần dòng) → số quà / hàng được giảm quy ĐVT nhỏ nhất.
 */
export function usesOf(lines: readonly { policyRef?: { key: string } | undefined; isGift?: boolean | undefined; qty: number; discount?: number | undefined; ratio?: number | undefined; promoQty?: number | undefined }[]): PromoUse[] {
  const m = new Map<string, PromoUse>();
  for (const l of lines) {
    const key = l.policyRef?.key;
    if (!key) continue;
    const u = m.get(key) ?? { key, discount: 0, giftQty: 0, giftBaseQty: 0, discountQty: 0 };
    if (l.isGift) u.giftQty = Math.round((u.giftQty + l.qty) * 10_000) / 10_000;
    else u.discount += Math.max(0, l.discount ?? 0);
    m.set(key, u);
  }
  const qty = qtyUsesOf(lines.map((l) => ({ policyRef: l.policyRef, isGift: l.isGift, unitQty: l.qty, unitRatio: l.ratio, promoDiscount: l.discount, promoQty: l.promoQty })));
  for (const u of m.values()) { const q = qty.get(u.key); if (q) { u.giftBaseQty = q.gift; u.discountQty = q.discountQty; } }
  return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export type QuotaShort = { key: string; quota: number; used: number };

/** Câu báo hết lượt: "KM-BAC hết lượt ở CN01 (đã dùng 2/2)". */
export function quotaMessage(short: readonly QuotaShort[], branch: string): string {
  return `Chương trình khuyến mại hết lượt ở ${branch}: ${short.map((s) => `${s.key} (đã dùng ${s.used}/${s.quota})`).join('; ')} — bỏ khuyến mại đó khỏi đơn rồi thanh toán lại`;
}

export const DRAFT_STATUS = ['draft', 'pending', 'approved', 'published', 'rejected'] as const;
export type DraftStatus = (typeof DRAFT_STATUS)[number];
/** Trạng thái còn sửa được (nháp đang mở). */
export const EDITABLE: readonly DraftStatus[] = ['draft', 'pending', 'rejected'];
