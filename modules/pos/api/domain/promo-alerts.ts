/**
 * Cảnh báo khuyến mại của BH18 thẻ Kiểm soát (phiếu NT-BH-092) — hàm thuần, không đọc CSDL:
 * - khoá ổn định của từng dòng cảnh báo (theo đơn: loại + đơn + chương trình + mã hàng / dòng; theo chương trình: loại + chương trình + cửa hàng + mức);
 * - dựng cảnh báo theo đơn từ chính hàm hậu kiểm của thẻ Kiểm soát (checkOrder, manualDiscounts, manualGifts — không chép luật);
 * - kế hoạch đồng bộ cảnh báo theo chương trình (E5): điều kiện mới → dòng mới; điều kiện hết → kết thúc đợt, đang mở thì tự Đã xử lý "Hết điều kiện";
 * - chuyển trạng thái (E2): Mới → Đã xem → Đã xử lý / Bỏ qua, Đã xử lý / Bỏ qua bắt ghi chú;
 * - phạm vi cửa hàng (E4): người bị giới hạn cửa hàng chỉ thấy cảnh báo của cửa hàng mình, chỉ xử lý cảnh báo nằm trọn trong cửa hàng mình.
 */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: hàm thuần cảnh báo khuyến mại — khoá, đợt, tự đóng, chuyển trạng thái (đóng góp)
import { checkOrder, manualDiscounts, manualGifts, type CtlOrder, type CtlPolicy, type Finding, type FindingKind, type ManualDiscountRow, type ManualGiftRow } from './promo-control.js';

// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: thêm loại tặng thừa (gift-over) và dòng giá 0 không có chương trình (zero-price) — migration 0019 (đóng góp)
export type OrderAlertKind = FindingKind | 'manual-discount' | 'manual-gift' | 'offline-over' | 'gift-over' | 'zero-price';
/** Loại cảnh báo theo đơn của NT-BH-100 (đọc thẳng từ bảng cảnh báo khi mở thẻ — không tính lại lúc đọc). */
export const GIFT_CHECK_KINDS = ['gift-over', 'zero-price'] as const;
export type ProgramAlertKind = 'expiring' | 'quota' | 'limit' | 'budget';
export type AlertKind = OrderAlertKind | ProgramAlertKind;
export const PROGRAM_KINDS: readonly ProgramAlertKind[] = ['expiring', 'quota', 'limit', 'budget'];
export type AlertStatus = 'new' | 'seen' | 'done' | 'ignored';
export const OPEN_STATUSES: readonly AlertStatus[] = ['new', 'seen'];
export const STATUS_LABEL: Record<AlertStatus, string> = { new: 'Mới', seen: 'Đã xem', done: 'Đã xử lý', ignored: 'Bỏ qua' };
/** Ghi chú khi cảnh báo theo chương trình tự đóng (E5). */
export const AUTO_NOTE = 'Hết điều kiện';
export const SYSTEM_ACTOR = 'system';
export const SYSTEM_NAME = 'Phần mềm (tự đóng)';
export type AlertSource = 'pos' | 'phieu-ban';

/** Một cảnh báo cần có (chưa lưu). `branches` rỗng = mọi cửa hàng. */
export type AlertCandidate = {
  scope: 'order' | 'program'; kind: AlertKind; key: string; branchCode: string; branches: string[]; policyKey: string;
  source: AlertSource | null; refId: string | null; refCode: string | null; date: string | null; detail: Record<string, unknown>;
};

const ref = (source: AlertSource, id: string) => `${source}:${id}`;

/** Khoá ổn định của từng loại dòng — dùng chung lúc sinh và lúc gắn trạng thái vào dòng của thẻ Kiểm soát. */
export const alertKey = {
  finding: (f: Pick<Finding, 'kind' | 'orderId' | 'key' | 'sku'>, source: AlertSource = 'pos') => `${f.kind}|${ref(source, f.orderId)}|${f.key}|${f.sku ?? ''}`,
  manual: (m: Pick<ManualDiscountRow, 'orderId' | 'lineId'>) => `manual-discount|${ref('pos', m.orderId)}|${m.lineId}`,
  gift: (g: Pick<ManualGiftRow, 'orderId' | 'lineId'>) => `manual-gift|${ref('pos', g.orderId)}|${g.lineId}`,
  offline: (o: { orderId: string; key: string }) => `offline-over|${ref('pos', o.orderId)}|${o.key}`,
  expiring: (p: { key: string }) => `expiring|${p.key}`,
  quota: (q: { key: string; branch: string; level: string }) => `quota|${q.key}|${q.branch}|${q.level}`,
  limit: (l: { key: string; kind: string; branch: string; level: string }) => `limit|${l.key}|${l.kind}|${l.branch || '@tong'}|${l.level}`,
  budget: (b: { key: string; level: string | null }) => `budget|${b.key}|${b.level ?? ''}`,
};

const orderBase = (source: AlertSource, o: { orderId: string; code: string; branch: string; date: string }) => ({
  scope: 'order' as const, branchCode: o.branch, branches: [o.branch], source, refId: o.orderId, refCode: o.code, date: o.date,
});

export const findingAlert = (f: Finding, source: AlertSource = 'pos'): AlertCandidate => ({
  ...orderBase(source, f), kind: f.kind, key: alertKey.finding(f, source), policyKey: f.key, detail: { ...f },
});
export const manualAlert = (m: ManualDiscountRow): AlertCandidate => ({
  ...orderBase('pos', m), kind: 'manual-discount', key: alertKey.manual(m), policyKey: '', detail: { ...m },
});
/** Quà tay: ảnh chụp không có giá vốn (giá vốn chỉ gắn lúc đọc cho người được xem). */
export const giftAlert = (g: ManualGiftRow): AlertCandidate => {
  const { orderId, code, branch, date, time, giver, lineId, sku, name, unit, qty, unitPrice, saleValue, reason } = g;
  return { ...orderBase('pos', g), kind: 'manual-gift', key: alertKey.gift(g), policyKey: '', detail: { orderId, code, branch, date, time, giver, lineId, sku, name, unit, qty, unitPrice, saleValue, reason } };
};
export type OfflineOverRow = { orderId: string; code: string; branch: string; date: string; key: string; name: string };
export const offlineAlert = (o: OfflineOverRow): AlertCandidate => ({
  ...orderBase('pos', o), kind: 'offline-over', key: alertKey.offline(o), policyKey: o.key, detail: { ...o },
});

/**
 * Cảnh báo theo đơn của một đơn / phiếu (E1, E6) — đúng các dòng thẻ Kiểm soát hiện cho đơn đó: lệch phạm vi, chồng áp riêng, tặng thiếu quà
 * (checkOrder), giảm tay, quà tay, vượt hạn mức khi mất mạng. `policyAt` = undefined khi không đọc được sổ chính sách → bỏ phần cần chính sách
 * (mở thẻ sẽ nạp bù). Phiếu bán BH10: không có giảm tay / quà tay theo nghĩa máy bán.
 */
export function orderAlertsOf(o: CtlOrder, policyAt: ((date: string, key: string) => CtlPolicy | undefined) | undefined,
  opts: { source?: AlertSource; offlineOver?: readonly string[]; names?: ReadonlyMap<string, string> } = {}): AlertCandidate[] {
  const source = opts.source ?? 'pos';
  const out: AlertCandidate[] = [];
  if (policyAt) {
    for (const f of checkOrder(o, policyAt)) out.push(findingAlert({ ...f, name: f.name || opts.names?.get(f.key) || '' }, source));
  }
  if (source === 'pos') {
    out.push(...manualDiscounts(o).map(manualAlert), ...manualGifts(o).map(giftAlert));
    for (const key of [...new Set(opts.offlineOver ?? [])]) {
      out.push(offlineAlert({ orderId: o.orderId, code: o.code, branch: o.branch, date: o.date, key, name: policyAt?.(o.date, key)?.name || opts.names?.get(key) || '' }));
    }
  }
  return dedupe(out);
}

export function dedupe(list: readonly AlertCandidate[]): AlertCandidate[] {
  const m = new Map<string, AlertCandidate>();
  for (const c of list) if (!m.has(c.key)) m.set(c.key, c);
  return [...m.values()];
}

/** Dòng chương trình của thẻ Kiểm soát (đủ trường để dựng cảnh báo). */
type PRow = { key: string; name: string; branches: string[] };
export type ProgramRows = {
  expiring: (PRow & Record<string, unknown>)[];
  quotas: ({ key: string; name: string; branch: string; level: string } & Record<string, unknown>)[];
  limits: ({ key: string; name: string; kind: string; branch: string; level: string } & Record<string, unknown>)[];
  budgets: ({ key: string; name: string; level: string | null } & Record<string, unknown>)[];
};

/**
 * Cảnh báo theo chương trình (E1, E5) từ các bảng của thẻ: sắp hết hạn, hạn mức lượt / số lượng sắp hết / đã hết, ngân sách ≥ 80 % / vượt.
 * Mức (sắp hết / đã hết / vượt) nằm trong khoá: lên mức nặng hơn = cảnh báo mới, mức cũ tự đóng. `branchesOf(key)` = phạm vi cửa hàng của
 * chương trình (rỗng = mọi cửa hàng) cho dòng cả chương trình.
 */
export function programAlertsOf(r: ProgramRows, branchesOf: (key: string) => string[]): AlertCandidate[] {
  const base = (kind: ProgramAlertKind, key: string, policyKey: string, branchCode: string, branches: string[], detail: Record<string, unknown>): AlertCandidate => ({
    scope: 'program', kind, key, branchCode, branches, policyKey, source: null, refId: null, refCode: null, date: null, detail,
  });
  return dedupe([
    ...r.expiring.map((p) => base('expiring', alertKey.expiring(p), p.key, '', p.branches, { ...p })),
    ...r.quotas.map((q) => base('quota', alertKey.quota(q), q.key, q.branch, [q.branch], { ...q })),
    ...r.limits.map((l) => base('limit', alertKey.limit(l), l.key, l.branch, l.branch ? [l.branch] : branchesOf(l.key), { ...l })),
    ...r.budgets.filter((b) => b.level).map((b) => base('budget', alertKey.budget(b), b.key, '', branchesOf(b.key), { ...b })),
  ]);
}

/** Đợt cảnh báo theo chương trình chưa kết thúc (cleared_at trống). */
export type LiveProgramAlert = { id: number; key: string; kind: ProgramAlertKind; status: AlertStatus };
export type SyncPlan = {
  /** Điều kiện chưa có đợt đang chạy → dòng mới (Mới). */
  insert: AlertCandidate[];
  /** Đợt đang chạy còn điều kiện → cập nhật ảnh chụp số liệu. */
  refresh: { id: number; detail: Record<string, unknown> }[];
  /** Đợt đang mở (Mới / Đã xem) mà điều kiện hết → tự Đã xử lý, "Hết điều kiện". */
  autoClose: number[];
  /** Đợt người dùng đã đóng mà điều kiện hết → chỉ kết thúc đợt (lần sau quay lại sinh dòng mới). */
  clear: number[];
};

/**
 * Kế hoạch đồng bộ (E5). Chỉ xét các loại `kinds` đã tính được ở lần này (vd ngân sách chỉ tính khi người mở được xem giá vốn) —
 * loại không tính thì không sinh, không đóng.
 */
export function syncPlan(live: readonly LiveProgramAlert[], current: readonly AlertCandidate[], kinds: readonly ProgramAlertKind[]): SyncPlan {
  const cur = new Map(current.filter((c) => c.scope === 'program' && kinds.includes(c.kind as ProgramAlertKind)).map((c) => [c.key, c]));
  const plan: SyncPlan = { insert: [], refresh: [], autoClose: [], clear: [] };
  const seen = new Set<string>();
  for (const a of live) {
    if (!kinds.includes(a.kind)) continue;
    const c = cur.get(a.key);
    if (c) {
      seen.add(a.key);
      plan.refresh.push({ id: a.id, detail: c.detail });
    } else if (OPEN_STATUSES.includes(a.status)) plan.autoClose.push(a.id);
    else plan.clear.push(a.id);
  }
  for (const [key, c] of cur) if (!seen.has(key)) plan.insert.push(c);
  return plan;
}

/** Trạng thái người dùng đặt được. */
export type TargetStatus = 'seen' | 'done' | 'ignored';
export type Transition = { ok: true; changed: boolean; note: string | null } | { ok: false; field: 'note' | 'status'; message: string };

/**
 * Đổi trạng thái (E2): Đã xem chỉ từ Mới (đã xem / đã đóng → không đổi); Đã xử lý / Bỏ qua từ Mới / Đã xem, bắt ghi chú; đã đóng thì không đổi nữa.
 */
export function transition(from: AlertStatus, to: TargetStatus, note: string | null | undefined): Transition {
  const n = (note ?? '').trim();
  if (to === 'seen') return { ok: true, changed: from === 'new', note: null };
  if (!n) return { ok: false, field: 'note', message: `${STATUS_LABEL[to]} cần ghi chú (vd "shop nhầm, đã nhắc")` };
  if (!OPEN_STATUSES.includes(from)) return { ok: false, field: 'status', message: `Cảnh báo đã ${STATUS_LABEL[from].toLowerCase()} — không đổi được nữa` };
  return { ok: true, changed: true, note: n.slice(0, 500) };
}

/** Thấy cảnh báo: không giới hạn cửa hàng, hoặc cảnh báo của mọi cửa hàng, hoặc có cửa hàng trong phạm vi. */
export function canSee(branches: readonly string[], scope: readonly string[] | null): boolean {
  return scope === null || branches.length === 0 || branches.some((b) => scope.includes(b));
}
/** Xử lý được: không giới hạn cửa hàng, hoặc mọi cửa hàng của cảnh báo đều trong phạm vi (cảnh báo cả chuỗi chỉ người không giới hạn xử lý). */
export function canHandleIn(branches: readonly string[], scope: readonly string[] | null): boolean {
  return scope === null || (branches.length > 0 && branches.every((b) => scope.includes(b)));
}
