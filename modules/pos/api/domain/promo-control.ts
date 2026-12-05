/**
 * BH18 thẻ Kiểm soát (phiếu NT-BH-085) — hàm thuần, không đọc CSDL: hậu kiểm từng đơn máy bán so với bản chương trình đúng ngày bán
 * (không gọi Core tính lại — K6), tặng thiếu quà (máy bán gửi số quà được hưởng — K7), chiết khấu nhập tay (K8), hạn mức lượt sắp hết /
 * đã hết (K4), chương trình sắp hết hạn theo cài đặt (K5). Không có giá vốn.
 */
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: hàm thuần thẻ Kiểm soát BH18 (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { lineMoney } from './order.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C12: bảng Quà tay, người giảm + lý do ở chiết khấu tay, lý do ở tặng thiếu quà (đóng góp)
import { isManualGift, reasonOf } from './manual-promo.js';
import { skusOf, windowOf } from './promo.js';
import { addDays } from './store-alerts.js';

// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S2: thẻ Kiểm soát đọc cả chương trình bán BH12 (`sale.program.*`) như chương trình BH18 (đóng góp)
/**
 * Khuôn luật thẻ Kiểm soát xét: khuyến mại BH18 (`sale.promo.*`) và chương trình bán BH12 (`sale.program.*`, vd `sale.program.gift@1`).
 * Cả hai do `core.policy.list` trả theo bản hiệu lực ở ngày hỏi — cùng một cách đọc "bản đúng ngày bán".
 */
export const CONTROL_CONTRACT_PREFIXES: readonly string[] = ['sale.promo.', 'sale.program.'];
export const isControlContract = (contract: string) => CONTROL_CONTRACT_PREFIXES.some((x) => contract.startsWith(x));

/**
 * Mã hàng thuộc phạm vi chương trình (xét dòng được giảm). BH12 chỉ có một mặt hàng mua `sku` (quà `giftSku` — dòng quà không xét);
 * khuôn BH18 theo `skusOf`. `null` / rỗng = không giới hạn mã.
 */
export function scopeSkusOf(contract: string, params: Record<string, unknown>): string[] | null {
  if (contract.startsWith('sale.program.')) {
    const s = [params.sku, params.giftSku].filter((x): x is string => typeof x === 'string' && x.trim() !== '');
    return [...new Set(s)];
  }
  return skusOf(contract, params);
}

/** Đầu câu của dòng hậu kiểm "không có bản hiệu lực ngày bán" — nhận ra cảnh báo nhầm cũ (NT-BH-094) để tự đóng. */
export const NO_VERSION_PREFIX = 'Không có bản hiệu lực';

/** Chương trình (bản hiệu lực ở một ngày) — từ core.policy.list. */
export type CtlPolicy = { key: string; name: string; contract: string; params: Record<string, unknown>; branchCodes: string[]; from: string; to: string | null };

export function toCtlPolicy(p: { policyKey: string; ruleContract: string; params: Record<string, unknown> | null; scope?: { branchCodes?: string[] }; effectiveFrom: string | null; effectiveTo?: string | null }): CtlPolicy {
  const params = p.params ?? {};
  const w = windowOf(params, p.effectiveFrom, p.effectiveTo ?? null);
  return { key: p.policyKey, name: String(params.name ?? ''), contract: p.ruleContract, params, branchCodes: p.scope?.branchCodes ?? [], ...w };
}

export type CtlLine = {
  sku: string; name?: string; unitQty: number; clientUnitPrice?: number; unitPrice?: number;
  isGift?: boolean; policyRef?: { key: string; line?: string }; promoDiscount?: number;
  manualDiscount?: { kind: 'amount' | 'percent'; value: number };
  /** NT-BH-087: quà tay (giftKey `tay:…`), lý do giảm tay / quà tay; định danh + ĐVT để tra giá vốn. */
  lineId?: string; giftKey?: string; promotionId?: number; manualReason?: string; itemId?: string; unitName?: string; unitRatio?: number;
};
/** Quà máy bán tính theo chương trình và số thực tặng (K7) — `draft.giftEntitlements`; `reason` = lý do hạ quà (NT-BH-087 C6). */
export type GiftEntitlement = { policyKey: string; sku: string; entitled: number; given: number; reason?: string };
/** `time`: lúc máy chủ nhận đơn (ISO) — cột giờ của bảng Quà tay (NT-BH-087). */
export type CtlOrder = { orderId: string; code: string; branch: string; date: string; cashier: string; lines: CtlLine[]; gifts?: GiftEntitlement[]; time?: string };

export type FindingKind = 'branch' | 'sku' | 'date' | 'exclusive' | 'gift-short';
export const FINDING_LABEL: Record<FindingKind, string> = {
  branch: 'Cửa hàng ngoài phạm vi chương trình',
  sku: 'Mã hàng ngoài phạm vi chương trình',
  date: 'Bán ngoài thời gian chương trình',
  exclusive: 'Chồng chương trình "áp riêng"',
  'gift-short': 'Tặng ít hơn mức chương trình',
};
export type Finding = {
  kind: FindingKind; orderId: string; code: string; branch: string; date: string; cashier: string;
  key: string; name: string; sku?: string; entitled?: number; given?: number; message: string;
  /** NT-BH-087 C6: lý do thu ngân hạ quà (tặng thiếu). */
  reason?: string;
};

const vn = (n: number) => n.toLocaleString('vi-VN');

/** Giỏ quà máy bán gửi (bỏ dòng sai khuôn). */
export function giftEntitlementsOf(v: unknown): GiftEntitlement[] {
  if (!Array.isArray(v)) return [];
  const out: GiftEntitlement[] = [];
  for (const x of v) {
    const o = (x ?? {}) as Record<string, unknown>;
    const entitled = Number(o.entitled);
    const given = Number(o.given);
    if (typeof o.policyKey !== 'string' || typeof o.sku !== 'string' || !Number.isFinite(entitled) || !Number.isFinite(given)) continue;
    const reason = reasonOf(o.reason);
    out.push({ policyKey: o.policyKey, sku: o.sku, entitled, given, ...(reason ? { reason } : {}) });
  }
  return out;
}

/**
 * Hậu kiểm một đơn (K6, K7). `policyAt(date, key)`: bản chương trình hiệu lực ngày bán, không có → `undefined`.
 * - Cửa hàng ngoài `branchCodes` (rỗng = mọi cửa hàng).
 * - Dòng được giảm có mã ngoài phạm vi mã hàng của chương trình (dòng quà không xét — quà có thể là mã khác phạm vi mua).
 * - Ngày bán ngoài khoảng chương trình hoặc không có bản hiệu lực ngày bán.
 * - Một đơn có từ hai chương trình mà ít nhất một chương trình "áp riêng" (cả hai cho áp đồng thời → hợp lệ, Q7).
 * - Quà thực tặng < quà chương trình cho (máy bán gửi).
 */
export function checkOrder(o: CtlOrder, policyAt: (date: string, key: string) => CtlPolicy | undefined): Finding[] {
  const out: Finding[] = [];
  const base = { orderId: o.orderId, code: o.code, branch: o.branch, date: o.date, cashier: o.cashier };
  const keys = [...new Set(o.lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)))].sort();
  const pols = new Map<string, CtlPolicy | undefined>(keys.map((k) => [k, policyAt(o.date, k)]));
  for (const key of keys) {
    const p = pols.get(key);
    const name = p?.name ?? '';
    if (!p) {
      out.push({ ...base, kind: 'date', key, name, message: `${NO_VERSION_PREFIX} của ${key} ngày ${o.date}` });
      continue;
    }
    if (o.date < p.from || (p.to !== null && o.date > p.to)) {
      out.push({ ...base, kind: 'date', key, name, message: `${key} chạy ${p.from || '…'} – ${p.to ?? 'không hạn'}, đơn bán ${o.date}` });
    }
    if (p.branchCodes.length && !p.branchCodes.includes(o.branch)) {
      out.push({ ...base, kind: 'branch', key, name, message: `${key} chỉ cho ${p.branchCodes.join(', ')}, đơn bán ở ${o.branch}` });
    }
    const scope = scopeSkusOf(p.contract, p.params);
    if (scope && scope.length) {
      const wrong = [...new Set(o.lines.filter((l) => l.policyRef?.key === key && !l.isGift && !scope.includes(l.sku)).map((l) => l.sku))];
      for (const sku of wrong) out.push({ ...base, kind: 'sku', key, name, sku, message: `${sku} không thuộc mã hàng của ${key}` });
    }
  }
  if (keys.length > 1) {
    const solo = keys.filter((k) => Boolean(pols.get(k)?.params.exclusive));
    for (const key of solo) {
      const others = keys.filter((k) => k !== key);
      out.push({ ...base, kind: 'exclusive', key, name: pols.get(key)?.name ?? '', message: `${key} áp riêng nhưng đơn còn áp ${others.join(', ')}` });
    }
  }
  for (const g of o.gifts ?? []) {
    if (g.given >= g.entitled) continue;
    out.push({
      ...base, kind: 'gift-short', key: g.policyKey, name: pols.get(g.policyKey)?.name ?? '', sku: g.sku, entitled: g.entitled, given: g.given,
      message: `CT cho ${vn(g.entitled)}, tặng ${vn(g.given)}, thiếu ${vn(Math.round((g.entitled - g.given) * 10_000) / 10_000)}`,
      ...(g.reason ? { reason: g.reason } : {}),
    });
  }
  return out;
}

/** `giver` = người gửi đơn (người giảm — NT-BH-087), `reason` = lý do giảm tay ('' với đơn trước NT-BH-087 / đơn mất mạng thiếu lý do). */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: `lineId` của dòng giảm tay — khoá ổn định của cảnh báo giảm tay (đóng góp)
export type ManualDiscountRow = { orderId: string; code: string; branch: string; date: string; cashier: string; giver: string; lineId: string; sku: string; name: string; qty: number; kind: 'amount' | 'percent'; value: number; amount: number; reason: string };

/** Dòng có chiết khấu nhập tay (K8): tiền giảm gồm thuế của riêng phần nhập tay. */
export function manualDiscounts(o: CtlOrder): ManualDiscountRow[] {
  return o.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.manualDiscount && !l.isGift).map(({ l, i }) => {
    const price = Number(l.clientUnitPrice ?? l.unitPrice ?? 0);
    const md = l.manualDiscount!;
    return {
      orderId: o.orderId, code: o.code, branch: o.branch, date: o.date, cashier: o.cashier, giver: o.cashier, lineId: l.lineId ?? String(i), sku: l.sku, name: l.name ?? l.sku, qty: l.unitQty,
      kind: md.kind, value: md.value, amount: lineMoney(price, l.unitQty, 0, md, 0).discountGross, reason: reasonOf(l.manualReason),
    };
  }).filter((r) => r.amount > 0);
}

// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C12: dòng quà tay (quà ngoài chương trình) của đơn (đóng góp)
/**
 * Dòng quà tay (NT-BH-087): giá bán = giá bảng giá máy gửi (`clientUnitPrice`, chỉ để xem — dòng quà 0đ) × SL. Giá vốn gắn ở lớp đọc
 * (promo-control.ts) chỉ cho người được xem giá vốn.
 */
export type ManualGiftRow = {
  orderId: string; code: string; branch: string; date: string; time: string; giver: string; lineId: string; sku: string; name: string; unit: string;
  qty: number; unitRatio: number; itemId: string | null; unitPrice: number; saleValue: number; reason: string;
};
export function manualGifts(o: CtlOrder): ManualGiftRow[] {
  return o.lines.filter((l) => isManualGift(l)).map((l, i) => {
    const price = Number(l.clientUnitPrice ?? l.unitPrice ?? 0) || 0;
    return {
      orderId: o.orderId, code: o.code, branch: o.branch, date: o.date, time: o.time ?? '', giver: o.cashier, lineId: l.lineId ?? String(i), sku: l.sku,
      name: l.name ?? l.sku, unit: l.unitName ?? '', qty: l.unitQty, unitRatio: Number(l.unitRatio ?? 1) || 1, itemId: l.itemId ?? null,
      unitPrice: price, saleValue: roundMoney(price * l.unitQty), reason: reasonOf(l.manualReason),
    };
  });
}

/** Ngưỡng hạn mức sắp hết (K4, Hoàng chốt 04/12). */
export const QUOTA_NEAR = 0.8;
export type QuotaLevel = 'near' | 'out';
export function quotaLevel(used: number, quota: number): QuotaLevel | null {
  if (quota <= 0 || used >= quota) return 'out';
  return used / quota >= QUOTA_NEAR ? 'near' : null;
}

/** Số ngày báo sắp hết hạn (K5): cài đặt `bizcity.pos.promo_expiry_days`, mặc định 3, 0–60. */
export const EXPIRY_DAYS_DEFAULT = 3;
export function expiryDaysOf(v: unknown): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 60 ? n : EXPIRY_DAYS_DEFAULT;
}

/** Chương trình còn ≤ `days` ngày đến ngày kết thúc (kể cả kết thúc hôm nay); không hạn / đã qua → false. */
export function expiringSoon(p: Pick<CtlPolicy, 'to'>, today: string, days: number): boolean {
  return p.to !== null && p.to >= today && p.to <= addDays(today, days);
}

/** Ngày còn lại đến hết chương trình (0 = hết hôm nay). */
export const daysLeft = (to: string, today: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S2: cảnh báo nhầm "không có bản hiệu lực" còn mở mà lần tính lại không còn → tự đóng (đóng góp)
/** Cảnh báo theo đơn đang mở (Mới / Đã xem) loại `date` mang câu "không có bản hiệu lực" (đã lưu trước NT-BH-094). */
export type LiveNoVersionAlert = { id: number; key: string; message: string };
/**
 * Kế hoạch dọn cảnh báo nhầm (NT-BH-094 S2) — `current` = cảnh báo theo đơn vừa tính lại cho đúng các đơn của kỳ:
 * - không còn khoá đó → tự Đã xử lý "Hết điều kiện" (chương trình BH12 trước đây bị bỏ khỏi sổ đọc);
 * - còn khoá nhưng câu đã khác (vd nay đọc được bản, đơn bán ngoài thời gian chương trình) → cập nhật ảnh chụp;
 * - vẫn "không có bản hiệu lực" (thật sự không có bản) → giữ nguyên.
 */
export function noVersionCleanup(live: readonly LiveNoVersionAlert[], current: readonly { key: string; detail: Record<string, unknown> }[]) {
  const cur = new Map(current.map((c) => [c.key, c]));
  const plan = { autoClose: [] as number[], refresh: [] as { id: number; detail: Record<string, unknown> }[] };
  for (const a of live) {
    if (!a.message.startsWith(NO_VERSION_PREFIX)) continue;
    const c = cur.get(a.key);
    if (!c) plan.autoClose.push(a.id);
    else if (String(c.detail.message ?? '') !== a.message) plan.refresh.push({ id: a.id, detail: c.detail });
  }
  return plan;
}
