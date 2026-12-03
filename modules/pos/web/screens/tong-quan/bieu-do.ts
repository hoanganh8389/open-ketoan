/** BH16 thẻ Tổng quan (NT-BH-083 C2): dựng số liệu cho 4 thẻ biểu đồ — hàm thuần, không gọi API. */
// [2026-12-03 05:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-083: số liệu biểu đồ BH16 (top 10 xếp giảm, tỷ trọng %, giờ đủ dải, kỳ trống) (đóng góp)

export const TOP_N = 10;

/** Một thanh ngang: nhãn, giá trị vẽ, tỷ lệ độ dài (0–100, so thanh lớn nhất), tỷ trọng % trong tổng (1 chữ số lẻ). */
export type Thanh = { key: string; label: string; value: number; width: number; share: number | null; sub?: string };

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Thanh ngang xếp giảm theo giá trị, lấy `n` dòng đầu; dòng ≤ 0 không vẽ (vd chi nhánh thuần âm vì trả nhiều hơn bán).
 * Tỷ trọng tính trên tổng các dòng dương của CẢ danh sách (không chỉ top n). Danh sách rỗng / toàn ≤ 0 → [].
 */
export function thanhNgang<T>(rows: readonly T[], pick: { key: (x: T) => string; label: (x: T) => string; value: (x: T) => number; sub?: (x: T) => string }, n = TOP_N): Thanh[] {
  const pos = rows.filter((x) => pick.value(x) > 0);
  const total = pos.reduce((s, x) => s + pick.value(x), 0);
  const top = [...pos].sort((a, b) => pick.value(b) - pick.value(a) || pick.key(a).localeCompare(pick.key(b))).slice(0, n);
  const max = top.length ? pick.value(top[0]!) : 0;
  return top.map((x) => {
    const value = pick.value(x);
    return { key: pick.key(x), label: pick.label(x), value, width: max > 0 ? (value / max) * 100 : 0, share: total > 0 ? round1((value / total) * 100) : null, ...(pick.sub ? { sub: pick.sub(x) } : {}) };
  });
}

export type Gio = { hour: number; orders: number; total: number };

/**
 * Cột theo giờ: đủ mọi giờ từ giờ có đơn đầu tiên tới giờ có đơn cuối cùng (giờ ở giữa không có đơn = 0, để thấy khoảng trống).
 * Không có giờ nào có doanh thu → [].
 */
export function duGio(rows: readonly Gio[]): Gio[] {
  const has = rows.filter((x) => x.total > 0 || x.orders > 0);
  if (!has.length) return [];
  const lo = Math.min(...has.map((x) => x.hour));
  const hi = Math.max(...has.map((x) => x.hour));
  const by = new Map(rows.map((x) => [x.hour, x]));
  return Array.from({ length: hi - lo + 1 }, (_, i) => by.get(lo + i) ?? { hour: lo + i, orders: 0, total: 0 });
}

export const gioText = (h: number) => `${String(h).padStart(2, '0')}:00`;
