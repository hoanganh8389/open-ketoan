// [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: kiểm số lượng lẻ của dòng bán theo cờ Cho bán số lẻ ở DM15 (đóng góp)
/**
 * Bán số lẻ theo ĐVT (NT-DM-033, chốt 24/12) — chỉ chạy khi BH17 ⑦ bật "Bán số lượng lẻ" (bizcity.pos.feature_decimal_qty).
 *   - ĐVT có tích "Cho bán số lẻ" (unit_names.allow_decimal): số lượng tối đa 3 chữ số lẻ (một luật chung, 0,001);
 *   - ĐVT không tích / chưa có ở danh mục: chỉ số nguyên.
 * Hàm thuần: người gọi đọc tên ĐVT có tích (`bizcity_read.unit_names`) và ném lỗi kiểm dữ liệu (VALIDATION_ERROR, details.field).
 */
export const MAX_QTY_DECIMALS = 3;

/** Số chữ số lẻ của số (đã bỏ sai số dấu phẩy động: 0.1 + 0.2 → 1 chữ số). */
export function decimalsOf(n: number): number {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const s = Number(n.toPrecision(12)).toString();
  if (s.includes('e-')) return Number(s.split('e-')[1]) + (s.split('e')[0]!.split('.')[1]?.length ?? 0);
  return s.split('.')[1]?.length ?? 0;
}

export type QtyDecimalIssue = { lineId: string; sku: string; unitName: string; unitQty: number; allowDecimal: boolean };

/** Dòng sai luật số lẻ. `allowed`: tên ĐVT (viết thường) có tích Cho bán số lẻ. */
export function qtyDecimalIssues(lines: readonly { lineId: string; sku: string; unitName: string; unitQty: number }[], allowed: ReadonlySet<string>): QtyDecimalIssue[] {
  const out: QtyDecimalIssue[] = [];
  for (const l of lines) {
    const d = decimalsOf(l.unitQty);
    if (!d) continue;
    const allowDecimal = allowed.has(l.unitName.trim().toLowerCase());
    if (!allowDecimal || d > MAX_QTY_DECIMALS) out.push({ lineId: l.lineId, sku: l.sku, unitName: l.unitName, unitQty: l.unitQty, allowDecimal });
  }
  return out;
}

const vn = (n: number) => String(n).replace('.', ',');

/** Câu báo cho thu ngân: "Hộp không bán số lẻ (mã 100021001: 0,3)" / "Số lượng tối đa 3 chữ số lẻ (mã …: 0,1555 Kg)". Phiếu trả: verb 'trả'. */
export function qtyDecimalMessage(issues: readonly QtyDecimalIssue[], verb: 'bán' | 'trả' = 'bán'): string {
  return issues.map((i) => (i.allowDecimal
    ? `Số lượng ${verb === 'trả' ? 'trả ' : ''}tối đa ${MAX_QTY_DECIMALS} chữ số lẻ (mã ${i.sku}: ${vn(i.unitQty)} ${i.unitName})`
    : `${i.unitName} không ${verb} số lẻ (mã ${i.sku}: ${vn(i.unitQty)})`)).join('; ');
}

// [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033: so số lượng lẻ không lệch dấu phẩy động + luật số lẻ cho phiếu trả hàng (đóng góp)
/** Số lượng làm tròn 6 chữ số lẻ để so (0,3 − 0,1 = 0,19999… → 0,2). Cột số lượng của module là numeric(18,4). */
export const roundQty = (n: number): number => Math.round(n * 1_000_000) / 1_000_000;

/**
 * Phiếu trả (NT-DM-033): cùng luật với dòng bán, theo ĐVT của dòng đã bán. Trả ĐÚNG phần còn lại của dòng thì luôn nhận
 * (dòng bán số lẻ lúc ĐVT còn tích / đơn mất mạng gửi bù — khách trả lại đúng thứ đã mua, không để kẹt số lẻ không trả được).
 * Dòng không có trong đơn bỏ qua (kiểm số lượng trả báo lỗi riêng).
 */
export function returnQtyDecimalIssues(
  req: readonly { lineId: string; qty: number }[],
  sold: readonly { lineId: string; sku: string; unitName: string; soldQty: number }[],
  returned: ReadonlyMap<string, { qty: number }>,
  allowed: ReadonlySet<string>,
): QtyDecimalIssue[] {
  const want = new Map<string, number>();
  for (const l of req) want.set(l.lineId, (want.get(l.lineId) ?? 0) + l.qty);
  const lines: { lineId: string; sku: string; unitName: string; unitQty: number }[] = [];
  for (const [lineId, q] of want) {
    const s = sold.find((x) => x.lineId === lineId);
    if (!s) continue;
    if (roundQty(q) === roundQty(s.soldQty - (returned.get(lineId)?.qty ?? 0))) continue;
    lines.push({ lineId, sku: s.sku, unitName: s.unitName, unitQty: roundQty(q) });
  }
  return qtyDecimalIssues(lines, allowed);
}
