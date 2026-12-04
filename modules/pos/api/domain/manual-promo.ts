/**
 * Quà tay / giảm tay trên máy bán (phiếu NT-BH-087, Hoàng chốt 04/12/2026) — hàm thuần, không đọc CSDL.
 * - Giảm tay: dòng hàng có `manualDiscount` (> 0); quà tay: dòng quà `giftKey = 'tay:<lineId>'`, không `policyRef` / `promotionId`.
 * - Chỉ nhân viên có tên trong danh sách (BH18 thẻ Kiểm soát) được làm (C1); mỗi dòng bắt lý do gõ tự do 1–200 ký tự (C5).
 * - Hạ quà chương trình dưới mức (`giftEntitlements[].given < entitled`) bắt lý do, không cần quyền (C6).
 * - Đơn có mạng: thiếu quyền → POS_MANUAL_DISCOUNT; thiếu lý do → lỗi kiểm dữ liệu (không mã mới). Đơn mất mạng gửi bù: nhận (C10),
 *   thiếu quyền → lý do chờ duyệt MANUAL_PROMO_NO_RIGHT (BH13, cơ chế NT-BH-077).
 */
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: luật thuần quà tay / giảm tay, lý do, danh sách nhân viên (đóng góp)

/** Tiền tố giftKey của dòng quà tay. */
export const MANUAL_GIFT_PREFIX = 'tay:';
/** Độ dài tối đa của lý do (ký tự, sau khi bỏ khoảng trắng hai đầu). */
export const REASON_MAX = 200;

type GiftLike = { isGift?: boolean; giftKey?: string; policyRef?: unknown; promotionId?: number };
type ManualLike = GiftLike & { lineId: string; sku: string; manualDiscount?: { value: number }; manualReason?: unknown };

/** Dòng quà tay: quà có giftKey `tay:…`, không theo chương trình (không policyRef / promotionId). */
export const isManualGift = (l: GiftLike): boolean =>
  Boolean(l.isGift) && typeof l.giftKey === 'string' && l.giftKey.startsWith(MANUAL_GIFT_PREFIX) && !l.policyRef && l.promotionId === undefined;

/** Dòng giảm tay: dòng hàng (không quà) có tiền / % giảm nhập tay > 0. */
export const isManualDiscount = (l: { isGift?: boolean; manualDiscount?: { value: number } }): boolean =>
  !l.isGift && Boolean(l.manualDiscount) && l.manualDiscount!.value > 0;

/** Lý do đã bỏ khoảng trắng hai đầu ('' = chưa có). */
export const reasonOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export type ManualKind = 'discount' | 'gift';
export type ManualLine = { lineId: string; sku: string; kind: ManualKind };

/** Dòng cần quyền quà tay / giảm tay của đơn. */
export function manualLines(lines: readonly ManualLike[]): ManualLine[] {
  const out: ManualLine[] = [];
  for (const l of lines) {
    if (isManualGift(l)) out.push({ lineId: l.lineId, sku: l.sku, kind: 'gift' });
    else if (isManualDiscount(l)) out.push({ lineId: l.lineId, sku: l.sku, kind: 'discount' });
  }
  return out;
}

/** Câu báo người gửi không có trong danh sách (đơn có mạng) — nói rõ giảm tay / quà tay. */
export function noRightMessage(xs: readonly ManualLine[]): string {
  const gifts = xs.filter((x) => x.kind === 'gift').map((x) => x.sku);
  const discounts = xs.filter((x) => x.kind === 'discount').map((x) => x.sku);
  const parts = [
    ...(discounts.length ? [`giảm tay ${discounts.join(', ')}`] : []),
    ...(gifts.length ? [`quà ngoài chương trình ${gifts.join(', ')}`] : []),
  ];
  return `Tài khoản này không được giảm tay / tặng quà ngoài chương trình khuyến mại (${parts.join('; ')}) — nhờ người được chọn ở BH18 thẻ Kiểm soát, hoặc bỏ dòng đó`;
}

/** Thiếu lý do: dòng giảm tay / quà tay, hoặc quà chương trình bị hạ dưới mức (C5, C6). */
// [2026-12-04 01:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C5/C6: `field` là tên ô máy bán so (`manualReason` / `giftEntitlements`), vị trí ở `path` (đóng góp)
export type MissingReason = { field: 'manualReason' | 'giftEntitlements'; path: string; lineId?: string; sku: string; kind: ManualKind | 'gift-short' };

/**
 * Dòng thiếu lý do / lý do quá dài. `field` là tên ô (`manualReason` ở dòng giảm tay / quà tay, `giftEntitlements` khi hạ quà chương trình);
 * `path` chỉ đúng chỗ: `lines[i].manualReason` hoặc `giftEntitlements[i].reason`.
 * Lý do quá 200 ký tự trên dòng đã bị khuôn đơn chặn; ở đây chỉ còn thiếu.
 */
export function missingReasons(draft: { lines: readonly ManualLike[]; giftEntitlements?: readonly { sku: string; entitled: number; given: number; reason?: unknown }[] | undefined }): MissingReason[] {
  const out: MissingReason[] = [];
  draft.lines.forEach((l, i) => {
    const kind: ManualKind | null = isManualGift(l) ? 'gift' : isManualDiscount(l) ? 'discount' : null;
    if (kind && !reasonOf(l.manualReason)) out.push({ field: 'manualReason', path: `lines[${i}].manualReason`, lineId: l.lineId, sku: l.sku, kind });
  });
  (draft.giftEntitlements ?? []).forEach((g, i) => {
    if (g.given < g.entitled && !reasonOf(g.reason)) out.push({ field: 'giftEntitlements', path: `giftEntitlements[${i}].reason`, sku: g.sku, kind: 'gift-short' });
  });
  return out;
}

export function missingReasonMessage(xs: readonly MissingReason[]): string {
  const label = (x: MissingReason) => (x.kind === 'gift' ? `quà ngoài chương trình ${x.sku}` : x.kind === 'discount' ? `giảm tay ${x.sku}` : `hạ quà chương trình ${x.sku}`);
  return `Thiếu lý do (gõ 1–${REASON_MAX} ký tự): ${xs.map(label).join('; ')}`;
}

/** Lý do chờ duyệt của đơn mất mạng gửi bù khi người gửi không còn trong danh sách (C10). Mã UPPER_SNAKE trong DỮ LIỆU đơn, không phải mã lỗi. */
const NO_RIGHT = 'MANUAL_PROMO_NO_RIGHT' as const;
export function noRightOffline(xs: readonly ManualLine[], cashier: string) {
  return {
    reason: NO_RIGHT,
    message: `${cashier || 'Người gửi'} không có trong danh sách được tặng quà / giảm ngoài chương trình: ${xs.map((x) => `${x.kind === 'gift' ? 'quà tay' : 'giảm tay'} ${x.sku}`).join('; ')}`,
    items: xs.map((x) => ({ ...x })),
  };
}

/** Ghi chú dòng chứng từ: lý do quà tay / giảm tay (máy gửi ghi chú riêng thì giữ ghi chú đó). */
export function lineNote(l: ManualLike & { note?: string }): string | undefined {
  if (l.note) return l.note;
  const r = reasonOf(l.manualReason);
  if (!r) return undefined;
  if (isManualGift(l)) return `Quà ngoài CTKM: ${r}`;
  if (isManualDiscount(l)) return `Giảm tay: ${r}`;
  return undefined;
}

// ── Danh sách nhân viên (C1, C2) ──────────────────────────────────────────────────────────────────────────────────────────

/** Người dùng máy bán (đã lập đơn / phiếu trả / mở ca) — chọn được vào danh sách. Email: Core chưa mở khung nhìn người dùng cho module → null. */
export type Candidate = { userId: string; name: string; email: string | null; lastSeen: string | null };
export type StaffRow = { userId: string; name: string; email: string | null; grantedAt: string; grantedBy: string };

/** Định danh người dùng hợp lệ để chọn: `user:<số>` (không nhận khoá API / máy). */
export const isUserId = (id: string) => /^user:\d+$/.test(id);

/** Bỏ trùng, bỏ khoảng trắng, xếp tăng. */
export function normalizeUserIds(ids: readonly string[]): string[] {
  return [...new Set(ids.map((x) => x.trim()).filter(Boolean))].sort();
}

/** Gộp người dùng từ nhiều nguồn (đơn, phiếu trả, ca): một dòng mỗi người, tên mới nhất khác rỗng, lần gần nhất. */
export function mergeCandidates(rows: readonly { userId: string; name: string | null; at: string | null }[]): Candidate[] {
  const by = new Map<string, Candidate>();
  for (const r of rows) {
    if (!isUserId(r.userId)) continue;
    const cur = by.get(r.userId);
    const newer = !cur || (r.at ?? '') > (cur.lastSeen ?? '');
    const name = (r.name ?? '').trim();
    if (!cur) by.set(r.userId, { userId: r.userId, name, email: null, lastSeen: r.at });
    else by.set(r.userId, { ...cur, name: newer && name ? name : cur.name || name, lastSeen: newer ? r.at : cur.lastSeen });
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.userId.localeCompare(b.userId));
}

/** Mã chọn không có trong danh sách người dùng máy bán (và chưa có trong danh sách hiện tại) — từ chối lưu. */
export function unknownUserIds(ids: readonly string[], known: ReadonlySet<string>): string[] {
  return ids.filter((id) => !known.has(id));
}
