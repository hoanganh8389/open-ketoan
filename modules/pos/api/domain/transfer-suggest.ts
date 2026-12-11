/**
 * Tổng hợp hàng cần điều chuyển cho đơn tạm (phiếu NT-BH-116, chốt 11/12/2026 docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C3) — hàm thuần.
 *
 * Theo từng cửa hàng × mã hàng, với đơn online còn mở (Mới / Đã xác nhận / Đang giao) tới hạn trong khung giờ đang xem (3 · 5 · 7 · 10 giờ tới;
 * tới hạn = giờ hẹn lại NT-BH-114, chưa hẹn thì giờ lập đơn — đơn đã quá giờ coi như tới hạn ngay):
 *   Cần      = SL các đơn tạm tới hạn + dự trữ bán lẻ (bán 7 ngày ÷ 7 × số ngày dự trữ, làm tròn lên)
 *   Thiếu    = Cần − Tồn kho bán (máy bán chưa giữ tồn cho đơn tạm — đơn tạm chỉ trừ tồn lúc Hoàn tất)
 *   Dư       = Tồn − SL đơn tạm tới hạn của chính nơi đó − dự trữ bán lẻ của nơi đó (nơi xuất cũng giữ đủ bán N ngày)
 * Gợi ý nguồn: các cửa hàng khác và kho tổng (chi nhánh cấp "branch") còn Dư > 0, nhiều dư trước; chia phần thiếu lần lượt cho từng nguồn.
 * Ví dụ bản rà soát 09/12: trứng gà Tuệ Tĩnh cần thêm 390 — tồn lúc 16:30, bán 7 ngày, đủ bán 5 ngày → mặc định 5 ngày dự trữ.
 * Số lượng tính ở ĐVT nhỏ nhất.
 */
// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: tính hàng thiếu cho đơn tạm + gợi ý nguồn điều chuyển (đóng góp)

export const HORIZONS = [3, 5, 7, 10] as const;
export const DEFAULT_COVER_DAYS = 5;

export type SuggestBranch = { code: string; name: string; level: string | null };
export type SuggestOrder = { code: string; branch: string; dueAt: string; lines: { sku: string; qty: number }[] };
export type SuggestInput = {
  now: string; horizonHours: number; coverDays: number;
  branches: readonly SuggestBranch[];
  orders: readonly SuggestOrder[];
  /** Tồn kho bán: chi nhánh → mã → SL. */
  stock: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** Bán 7 ngày gần nhất (đơn máy bán đã thu): chi nhánh → mã → SL. */
  sold7: ReadonlyMap<string, ReadonlyMap<string, number>>;
  names: ReadonlyMap<string, { name: string; unit: string }>;
};
export type SuggestSource = { branch: string; name: string; isHub: boolean; available: number; ownNeed: number; sold7: number; spare: number; suggest: number };
export type SuggestRow = {
  branch: string; branchName: string; sku: string; name: string; unit: string;
  orderQty: number; orderCodes: string[]; sold7: number; reserve: number; need: number; available: number; short: number;
  sources: SuggestSource[]; uncovered: number;
};

const get = (m: ReadonlyMap<string, ReadonlyMap<string, number>>, b: string, s: string) => m.get(b)?.get(s) ?? 0;
/** Dự trữ bán lẻ: bán 7 ngày ÷ 7 × số ngày, làm tròn lên (số lượng hàng, không phải tiền). */
export const reserveOf = (sold7: number, coverDays: number) => (sold7 > 0 && coverDays > 0 ? Math.ceil((sold7 / 7) * coverDays) : 0);

/** Đơn tới hạn trong khung: giờ tới hạn ≤ bây giờ + số giờ. */
export function dueWithin(orders: readonly SuggestOrder[], now: string, hours: number): SuggestOrder[] {
  const limit = new Date(now).getTime() + hours * 3_600_000;
  return orders.filter((o) => new Date(o.dueAt).getTime() <= limit);
}

export function suggestTransfers(i: SuggestInput): SuggestRow[] {
  const due = dueWithin(i.orders, i.now, i.horizonHours);
  // chi nhánh → mã → { SL, các đơn }
  const demand = new Map<string, Map<string, { qty: number; codes: Set<string> }>>();
  for (const o of due) {
    for (const l of o.lines) {
      const b = demand.get(o.branch) ?? new Map<string, { qty: number; codes: Set<string> }>();
      const d = b.get(l.sku) ?? { qty: 0, codes: new Set<string>() };
      d.qty += l.qty;
      d.codes.add(o.code);
      b.set(l.sku, d);
      demand.set(o.branch, b);
    }
  }
  const ownNeed = (b: string, s: string) => demand.get(b)?.get(s)?.qty ?? 0;
  const name = (b: string) => i.branches.find((x) => x.code === b)?.name ?? b;
  const rows: SuggestRow[] = [];
  for (const [branch, skus] of [...demand].sort(([a], [b]) => a.localeCompare(b))) {
    for (const [sku, d] of [...skus].sort(([a], [b]) => a.localeCompare(b))) {
      const sold = get(i.sold7, branch, sku);
      const reserve = reserveOf(sold, i.coverDays);
      const available = get(i.stock, branch, sku);
      const need = d.qty + reserve;
      const short = Math.max(0, need - available);
      const sources = i.branches.filter((x) => x.code !== branch).map((x) => {
        const av = get(i.stock, x.code, sku);
        const own = ownNeed(x.code, sku);
        const s7 = get(i.sold7, x.code, sku);
        return { branch: x.code, name: x.name, isHub: x.level === 'branch', available: av, ownNeed: own, sold7: s7, spare: Math.max(0, av - own - reserveOf(s7, i.coverDays)), suggest: 0 };
      }).filter((x) => x.spare > 0).sort((a, b) => b.spare - a.spare || Number(b.isHub) - Number(a.isHub) || a.branch.localeCompare(b.branch));
      let left = short;
      for (const s of sources) {
        if (left <= 0) break;
        s.suggest = Math.min(s.spare, left);
        left -= s.suggest;
      }
      const meta = i.names.get(sku);
      rows.push({
        branch, branchName: name(branch), sku, name: meta?.name ?? sku, unit: meta?.unit ?? '',
        orderQty: d.qty, orderCodes: [...d.codes].sort(), sold7: sold, reserve, need, available, short, sources, uncovered: left,
      });
    }
  }
  // Thiếu trước, thiếu nhiều trước.
  return rows.sort((a, b) => Number(b.short > 0) - Number(a.short > 0) || b.short - a.short || a.branch.localeCompare(b.branch) || a.sku.localeCompare(b.sku));
}
