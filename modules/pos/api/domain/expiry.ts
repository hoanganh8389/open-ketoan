/**
 * Hạn dùng cho bot bán online (phiếu NT-BH-115, chốt 11/12/2026 docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C4) — hàm thuần.
 *
 * Ớt Chuông có cả hàng ngắn ngày (hoa quả, thịt: hạn tính bằng ngày) lẫn dài hạn (bánh kẹo: tính bằng tháng) → mốc cố định 3 / 6 tháng không
 * dùng chung được. Dùng **% thời hạn còn lại** theo thời hạn sử dụng đã khai ở mặt hàng (NT-DM-020, products.shelf_life_*):
 *   phần trăm còn lại = số ngày còn tới hạn ÷ thời hạn sử dụng (ngày) × 100; dưới mốc `pushPct` (BH17, mặc định 30) → "cần đẩy bán".
 *   Ví dụ dâu 4 ngày còn 1 ngày = 25% → cần đẩy; kẹo 12 tháng còn 2 tháng (60 / 360 ngày) ≈ 16,6% → cần đẩy.
 * Quy đổi như phiếu nhập (modules/mua-hang han-dung.ts): 1 tháng = 30 ngày, 1 năm = 365 ngày.
 * Lô không có hạn dùng → "không hạn". Lô quá hạn → "quá hạn". Mặt hàng chưa khai thời hạn → không phân tốt / đẩy, chỉ báo hạn gần nhất.
 */
// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-115: phân lô theo % thời hạn còn lại — còn tốt / cần đẩy / quá hạn (đóng góp)

export type ShelfLifeUnit = 'day' | 'month' | 'year';
export type ShelfLife = { value: number; unit: ShelfLifeUnit };
export type LotQty = { lotNo: string; expDate: string | null; qty: number };
export type LotState = 'good' | 'push' | 'expired' | 'no_expiry' | 'unknown';
export type LotView = LotQty & { daysLeft: number | null; pctLeft: number | null; state: LotState };

export const LOT_STATE_LABEL: Record<LotState, string> = {
  good: 'Còn tốt', push: 'Cần đẩy bán', expired: 'Quá hạn', no_expiry: 'Không hạn dùng', unknown: 'Chưa khai thời hạn mặt hàng',
};

const DAYS: Record<ShelfLifeUnit, number> = { day: 1, month: 30, year: 365 };

/** Thời hạn sử dụng ra ngày; chưa khai / sai → null. */
export function shelfDays(s: ShelfLife | null): number | null {
  if (!s || !(s.value > 0) || !DAYS[s.unit]) return null;
  return s.value * DAYS[s.unit];
}

/** Đọc 2 cột products.shelf_life_value / shelf_life_unit (cả hai cùng có mới hợp lệ). */
export function shelfLifeOf(value: unknown, unit: unknown): ShelfLife | null {
  const v = Number(value);
  return Number.isInteger(v) && v > 0 && (unit === 'day' || unit === 'month' || unit === 'year') ? { value: v, unit } : null;
}

/** Số ngày từ `today` tới `exp` (YYYY-MM-DD); âm = đã quá hạn. */
export function daysUntil(today: string, exp: string): number {
  const d = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.floor((d(exp) - d(today)) / 86_400_000);
}

export function classifyLot(lot: LotQty, shelf: ShelfLife | null, today: string, pushPct: number): LotView {
  if (!lot.expDate) return { ...lot, daysLeft: null, pctLeft: null, state: 'no_expiry' };
  const daysLeft = daysUntil(today, lot.expDate);
  const lifeDays = shelfDays(shelf);
  const pctLeft = lifeDays ? Math.floor((Math.max(daysLeft, 0) / lifeDays) * 1000) / 10 : null;
  if (daysLeft < 0) return { ...lot, daysLeft, pctLeft, state: 'expired' };
  if (pctLeft === null) return { ...lot, daysLeft, pctLeft, state: 'unknown' };
  return { ...lot, daysLeft, pctLeft, state: pctLeft < pushPct ? 'push' : 'good' };
}

export type ExpirySummary = {
  /** Tổng tồn theo lô (lô số lượng dương). */
  qty: number;
  good: number | null; push: number | null; expired: number; noExpiry: number;
  /** Hạn gần nhất của lô còn hạn (chưa quá hạn); không có → null. */
  nearestExp: string | null; daysLeft: number | null;
};

/**
 * Gom lô của một mặt hàng ở một shop. Mặt hàng chưa khai thời hạn → good / push = null (không phân), vẫn có hạn gần nhất.
 * Lô số lượng ≤ 0 (xuất vượt lô) bỏ qua.
 */
export function summarizeLots(lots: readonly LotQty[], shelf: ShelfLife | null, today: string, pushPct: number): { summary: ExpirySummary; lots: LotView[] } {
  const views = lots.filter((l) => l.qty > 0).map((l) => classifyLot(l, shelf, today, pushPct))
    .sort((a, b) => (a.expDate ?? '9999-12-31').localeCompare(b.expDate ?? '9999-12-31') || a.lotNo.localeCompare(b.lotNo));
  const sum = (st: LotState) => views.filter((v) => v.state === st).reduce((t, v) => t + v.qty, 0);
  const known = shelfDays(shelf) !== null;
  const live = views.find((v) => v.expDate && (v.daysLeft ?? -1) >= 0);
  return {
    summary: {
      qty: views.reduce((t, v) => t + v.qty, 0),
      good: known ? sum('good') : null, push: known ? sum('push') : null, expired: sum('expired'), noExpiry: sum('no_expiry'),
      nearestExp: live?.expDate ?? null, daysLeft: live?.daysLeft ?? null,
    },
    lots: views,
  };
}
