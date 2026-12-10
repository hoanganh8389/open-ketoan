// [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng của mặt hàng → tự tính hạn dùng (HSD) trên phiếu nhập: dùng chung máy chủ + giao diện (đóng góp)
/**
 * Thời hạn sử dụng khai ở mặt hàng (products.shelf_life_value / _unit / _basis, migration 0194):
 *   - đổi ra NGÀY rồi cộng: ngày = đúng số ngày; 1 tháng = 30 ngày; 1 năm = 365 ngày (quy ước của đơn vị, không theo lịch);
 *   - mốc tính: 'mfg' = ngày sản xuất (NSX) ghi trên dòng; 'receipt' = ngày nhập hàng (ngày chứng từ).
 *   Ví dụ NSX 27/02/2026 + 2 tháng = + 60 ngày → HSD 28/04/2026.
 * Chỉ tự điền khi ô HSD đang trống hoặc đang đúng bằng số máy tính từ dữ liệu cũ — HSD người dùng sửa tay không bị ghi đè.
 */
import type { PurchaseKind } from './engine.js';

export type ShelfLifeUnit = 'day' | 'month' | 'year';
export type ShelfLifeBasis = 'mfg' | 'receipt';
export interface ShelfLife { value: number; unit: ShelfLifeUnit; basis: ShelfLifeBasis }

export const SHELF_LIFE_UNITS: Record<ShelfLifeUnit, { label: string; days: number }> = {
  day: { label: 'ngày', days: 1 },
  month: { label: 'tháng', days: 30 },
  year: { label: 'năm', days: 365 },
};
export const SHELF_LIFE_BASES: Record<ShelfLifeBasis, string> = { mfg: 'ngày sản xuất', receipt: 'ngày nhập hàng' };

/** Số ngày của thời hạn (tháng 30 ngày, năm 365 ngày). */
export const shelfLifeDays = (s: Pick<ShelfLife, 'value' | 'unit'>): number => s.value * SHELF_LIFE_UNITS[s.unit].days;

/** "2 tháng (60 ngày) từ ngày sản xuất" — chữ hiện cho người dùng. */
export function shelfLifeText(s: ShelfLife | null | undefined, withBasis = true): string {
  if (!s) return '';
  const d = shelfLifeDays(s);
  return `${s.value} ${SHELF_LIFE_UNITS[s.unit].label}${s.unit === 'day' ? '' : ` (${d} ngày)`}${withBasis ? ` từ ${SHELF_LIFE_BASES[s.basis]}` : ''}`;
}

/** Ngày yyyy-mm-dd + n ngày (theo UTC, không lệch múi giờ). Ngày không hợp lệ → undefined. */
export function addDaysIso(date: string, days: number): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return undefined;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return undefined;
  return new Date(t + days * 86_400_000).toISOString().slice(0, 10);
}

/** Đọc thời hạn từ 3 cột (hoặc object API); thiếu / sai → null. */
export function toShelfLife(value: unknown, unit: unknown, basis: unknown): ShelfLife | null {
  const v = Number(value);
  if (!Number.isInteger(v) || v <= 0) return null;
  if (unit !== 'day' && unit !== 'month' && unit !== 'year') return null;
  return { value: v, unit, basis: basis === 'receipt' ? 'receipt' : 'mfg' };
}

/** HSD tính được cho một dòng: mốc NSX mà dòng chưa có NSX → undefined (người dùng nhập tay). */
export function computeExpDate(s: ShelfLife | null | undefined, x: { mfgDate?: string; docDate?: string }): string | undefined {
  if (!s) return undefined;
  const base = s.basis === 'mfg' ? x.mfgDate : x.docDate;
  return base ? addDaysIso(base, shelfLifeDays(s)) : undefined;
}

/** Dòng phiếu mua là hàng NHẬP KHO (sinh lô): phiếu nhập, nhận hàng tặng, dòng nhận của phiếu đổi hàng. */
export const isInboundLine = (kind: PurchaseKind, l: { dir?: 'in' | 'out' }): boolean =>
  kind === 'receipt' || kind === 'gift_in' || (kind === 'exchange' && (l.dir ?? 'in') === 'in');

/**
 * HSD mới của dòng khi NSX / ngày phiếu / mã hàng đổi: `before` là dữ liệu trước khi đổi, `after` sau khi đổi.
 * Trả HSD mới nếu ô HSD đang trống hoặc đang là số máy tự tính từ `before`; không thì giữ nguyên (đã sửa tay).
 * Trả undefined = không đổi ô HSD; null = xoá số máy đã điền (vd xoá NSX của mặt hàng tính theo NSX).
 */
export function autoExpDate(
  s: ShelfLife | null | undefined, expDate: string | undefined,
  before: { mfgDate?: string; docDate?: string; shelf?: ShelfLife | null }, after: { mfgDate?: string; docDate?: string },
): string | null | undefined {
  const cu = computeExpDate(before.shelf === undefined ? s : before.shelf, before);
  if (expDate && expDate !== cu) return undefined;
  const moi = computeExpDate(s, after);
  if (moi) return moi !== expDate ? moi : undefined;
  return expDate ? null : undefined;
}
