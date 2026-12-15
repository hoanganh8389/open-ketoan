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

// [2026-12-14 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: nút kỳ nhanh của thẻ Bán lẻ tại quầy (BH29) (đóng góp)
// [2026-12-14 03:40 PM Võ Hoàng] NT-BH-123: thêm 'nam' = Năm nay (CSDL tự cộng, hết trần 92 ngày) (đóng góp)
export type KyMa = 'hom-nay' | '7-ngay' | '28-ngay' | 'thang' | 'quy' | 'nam';
const lui = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/** Kỳ nhanh → từ / đến; `today` = hôm nay giờ Việt Nam (yyyy-mm-dd), đến = hôm nay; 7 / 28 ngày tính cả hôm nay. */
export function kyNhanh(ma: KyMa, today: string): { from: string; to: string } {
  if (ma === 'hom-nay') return { from: today, to: today };
  if (ma === '7-ngay') return { from: lui(today, 6), to: today };
  if (ma === '28-ngay') return { from: lui(today, 27), to: today };
  if (ma === 'thang') return { from: `${today.slice(0, 8)}01`, to: today };
  if (ma === 'nam') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  const q = Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1;
  return { from: `${today.slice(0, 5)}${String(q).padStart(2, '0')}-01`, to: today };
}
