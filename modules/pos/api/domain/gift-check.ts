/**
 * Tặng vượt chương trình và dòng giá 0 không có chương trình (phiếu NT-BH-100, Hoàng chốt 07/12/2026) — hàm thuần, không đọc CSDL.
 * - Tặng thừa (D1, D2): số quà của từng chương trình trên đơn / phiếu so với số quà Core tính lại cho đúng giỏ hàng, đúng bản chương trình.
 *   "Khách chọn N" (khuôn @2): lựa chọn của khách = các mã quà đang có trên đơn của chương trình đó (máy bán cũ không gửi lựa chọn vẫn kiểm được);
 *   chọn nhiều mã hơn N / mã ngoài danh sách quà → Core trả "chờ chọn" kèm lý do = vượt. Chương trình Core không kết luận được (ngoài phạm vi,
 *   điều kiện thiếu ngữ cảnh như ngày sinh khách, không trả lời) → không kết luận, không chặn.
 * - Dòng giá 0 (D3): dòng bán 0đ không phải quà theo chương trình, không phải quà tay / quà đổi điểm, không thuộc hàng Nội bộ; dòng quà không gắn
 *   chương trình (phiếu bán BH10 cho phép) cũng tính là "không có chương trình".
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: luật thuần tặng thừa (tính lại theo Core) và dòng giá 0 không có chương trình (đóng góp)

/** Một dòng để kiểm: số lượng và đơn giá quy về đơn vị nhỏ nhất. */
export type CheckLine = {
  lineKey: string; sku: string; qty: number; price: number; isGift?: boolean; policyKey?: string | undefined;
  /** Quà tay (NT-BH-087) / quà đổi điểm (NT-BH-020): căn cứ không phải chương trình Core — bỏ qua. */
  manual?: boolean; loyalty?: boolean;
  /** Hàng Nội bộ: luôn bán 0đ. */
  internal?: boolean;
};

/** Phần kết quả Core tính lại (core.policy.evaluate) dùng để so. */
export type GiftEval = {
  applied?: { policyRef: { key: string } }[];
  /** NT-BH-121: `z` = quà mã đã tích Z ở chương trình (zGifts) → bill Z. */
  // [2026-12-15 12:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: quà bỏ tích Xuất VAT ở chương trình (`xuatVat: false`; dữ liệu cũ `z`) → bill Z (đóng góp)
  gifts?: { sku: string; qty: number; z?: boolean; xuatVat?: boolean; policyRef: { key: string } }[];
  pendingChoices?: { key: string; choose: number; options: { sku: string; qty: number }[]; problem?: string }[];
};

// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: quà Z theo chương trình — máy chủ gắn / bỏ cờ zBill trên dòng quà theo Core, không tin máy bán (đóng góp)
/** Khoá `<chương trình>|<mã quà>` của các quà Core đánh dấu Z. */
export function zGiftKeysOf(ev: GiftEval): Set<string> {
  return new Set((ev.gifts ?? []).filter((g) => g.xuatVat === false || g.z).map((g) => `${g.policyRef.key}|${g.sku}`));
}

type ZLine = { sku: string; isGift?: boolean | undefined; giftKey?: string | undefined; policyRef?: { key: string } | undefined; zBill?: boolean | undefined };
/**
 * Gắn cờ bill Z cho dòng quà theo chương trình mà Core đánh dấu Z (công tắc BH17 bật). Chỉ THÊM cờ: không bỏ cờ máy bán gửi (quà tay /
 * "Tặng quà Z" của tài liệu 54 vẫn như cũ); không đụng quà tay `tay:`, quà đổi điểm `lp:`. Tắt / Core không trả lời → giữ nguyên.
 */
export function retagZ<L extends ZLine>(lines: readonly L[], zKeys: ReadonlySet<string> | null, on: boolean): { lines: L[]; changed: boolean } {
  if (!on || !zKeys?.size) return { lines: [...lines], changed: false };
  let changed = false;
  const out = lines.map((l) => {
    if (l.zBill || !l.isGift || !l.policyRef || l.giftKey?.startsWith('tay:') || l.giftKey?.startsWith('lp:')) return l;
    if (!zKeys.has(`${l.policyRef.key}|${l.sku}`)) return l;
    changed = true;
    return { ...l, zBill: true };
  });
  return { lines: out, changed };
}

export type GiftOver = { key: string; sku: string; sent: number; entitled: number; why: string };
export type ZeroPrice = { lineKey: string; sku: string; qty: number; why: 'zero-price' | 'gift-no-policy' };

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Dòng quà theo chương trình Core (không quà tay / đổi điểm). */
// [2026-12-08 Võ Hoàng] NGHIEM-THU — NT-BH-100: dòng quà SL 0 (thu ngân hạ hết) không tính là món khách chọn (đóng góp)
const programGifts = (lines: readonly CheckLine[]) => lines.filter((l) => l.isGift && l.policyKey && !l.manual && !l.loyalty && l.qty > 0);

/** Số quà máy / phiếu gửi theo chương trình × mã hàng (đơn vị nhỏ nhất). */
export function sentGifts(lines: readonly CheckLine[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const l of programGifts(lines)) {
    const m = out.get(l.policyKey!) ?? new Map<string, number>();
    m.set(l.sku, r4((m.get(l.sku) ?? 0) + l.qty));
    out.set(l.policyKey!, m);
  }
  return out;
}

/** Lựa chọn quà của khách theo chương trình = các mã quà đang có trên đơn (gửi Core `giftChoice`). */
export function giftChoiceOf(lines: readonly CheckLine[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, m] of sentGifts(lines)) out[key] = [...m.keys()].sort();
  return out;
}

/** Dòng hàng bán gửi Core tính lại (không quà, số lượng > 0). */
export const evalLinesOf = (lines: readonly CheckLine[]) =>
  lines.filter((l) => !l.isGift && l.qty > 0).map((l) => ({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, price: Math.max(0, l.price) }));

/**
 * So số quà gửi với Core tính lại. Chỉ kết luận cho chương trình Core áp được (applied) hoặc báo "chờ chọn" kèm lý do (chọn thừa / sai món);
 * chương trình bị bỏ qua vì lý do khác → không kết luận.
 */
export function giftOverOf(lines: readonly CheckLine[], ev: GiftEval): GiftOver[] {
  const sent = sentGifts(lines);
  const applied = new Set((ev.applied ?? []).map((a) => a.policyRef.key));
  const entitled = new Map<string, number>();
  for (const g of ev.gifts ?? []) entitled.set(`${g.policyRef.key}|${g.sku}`, r4((entitled.get(`${g.policyRef.key}|${g.sku}`) ?? 0) + g.qty));
  const out: GiftOver[] = [];
  for (const [key, bySku] of [...sent].sort(([a], [b]) => a.localeCompare(b))) {
    const pc = (ev.pendingChoices ?? []).find((p) => p.key === key && p.problem);
    if (pc) {
      // [2026-12-08 Võ Hoàng] NGHIEM-THU — NT-BH-100: "chờ chọn" chỉ là vượt khi chọn THỪA món hoặc SAI món; khách lấy ÍT món hơn số được chọn
      // (vd được 2, lấy 1; thu ngân hạ quà) không phải tặng thừa — chỉ xét SL từng món không quá SL của lựa chọn đó (đóng góp)
      const optQty = (sku: string) => pc.options.find((o) => o.sku === sku)?.qty ?? 0;
      const inOpts = [...bySku.keys()].filter((sku) => pc.options.some((o) => o.sku === sku));
      const wrongSku = /không có trong danh sách quà/.test(pc.problem!);
      const why = `${pc.problem} (được chọn ${pc.choose} món)`;
      for (const [sku, qty] of [...bySku].sort(([a], [b]) => a.localeCompare(b))) {
        const e = optQty(sku);
        const isWrong = wrongSku && !pc.options.some((o) => o.sku === sku);
        if (isWrong || inOpts.length > pc.choose) out.push({ key, sku, sent: qty, entitled: e, why });
        else if (pc.options.some((o) => o.sku === sku) && qty > e + 1e-9) out.push({ key, sku, sent: qty, entitled: e, why: `tặng ${qty}, chương trình chỉ cho ${e}` });
      }
      continue;
    }
    if (!applied.has(key)) continue;
    for (const [sku, qty] of [...bySku].sort(([a], [b]) => a.localeCompare(b))) {
      const e = entitled.get(`${key}|${sku}`) ?? 0;
      if (qty > e + 1e-9) out.push({ key, sku, sent: qty, entitled: e, why: e > 0 ? `tặng ${qty}, chương trình chỉ cho ${e}` : 'mã quà không thuộc kết quả chương trình' });
    }
  }
  return out;
}

/** Dòng giá 0 không có chương trình (D3). */
export function zeroPriceOf(lines: readonly CheckLine[]): ZeroPrice[] {
  const out: ZeroPrice[] = [];
  for (const l of lines) {
    if (l.manual || l.loyalty || l.internal || l.qty <= 0) continue;
    if (l.isGift && !l.policyKey) out.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, why: 'gift-no-policy' });
    else if (!l.isGift && l.price === 0) out.push({ lineKey: l.lineKey, sku: l.sku, qty: l.qty, why: 'zero-price' });
  }
  return out;
}

/** Câu báo cho thu ngân / người lập phiếu. */
export const giftOverMessage = (list: readonly GiftOver[]) =>
  `Quà vượt chương trình: ${list.map((g) => `${g.sku} (${g.key}) — ${g.why}`).join('; ')}. Bấm tính lại khuyến mại rồi gửi lại`;

export const zeroPriceMessage = (z: ZeroPrice) =>
  z.why === 'gift-no-policy' ? `Dòng quà ${z.sku} không gắn chương trình khuyến mại` : `Dòng ${z.sku} giá 0đ mà không thuộc chương trình khuyến mại nào`;
