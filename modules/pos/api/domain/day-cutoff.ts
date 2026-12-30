// [2026-12-26 12:45 AM Võ Hoàng] L2-H9 — mốc cắt ngày theo chi nhánh: hàm thuần, không đọc CSDL (BL-30-HOI-TU-LANE-2.md §3, chủ chốt 25/12) (đóng góp)
/**
 * NGÀY KINH DOANH của một chứng từ POS theo mốc cắt ngày của chi nhánh (khoá `bizcity.pos.day_cutoff`, chuỗi `HH:MM`).
 *   - Giờ Việt Nam cố định +07:00 cho mọi cửa hàng (chủ chốt 25/12, STORE-DAY §6 dòng "Múi giờ"); chưa có cài đặt múi giờ.
 *   - Ngày kinh doanh = ngày lịch của (lúc lập chứng từ theo giờ Việt Nam − mốc cắt). Mốc 04:00 ⇒ bill 01:30 sáng ngày 15 thuộc ngày 14.
 *   - Mốc trống / chưa cấu hình = `00:00` ⇒ kết quả trùng `todayVn()` (hành vi trước L2-H9).
 *   - POS áp lúc lập chứng từ; Kernel nhận `docDate` như ngày kinh doanh, không tự suy ngày.
 * Cùng công thức với `businessDateOf(lúc, 420, phút)` của mô hình Store Day phía kế toán (module không import tệp app nên viết lại).
 * Chưa nối: khai khoá ở `modules/pos/settings.registry.json` và gọi hàm này lúc lập chứng từ (tệp đang ở dòng HT12-CHUAN + KHUNG-ERP).
 */

/** Giờ Việt Nam so với UTC, tính bằng phút. */
export const VN_TZ_OFFSET_MINUTES = 420;
/** Mốc cắt mặc định khi chi nhánh chưa đặt. */
export const DAY_CUTOFF_DEFAULT = '00:00';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Đọc mốc cắt `HH:MM` thành số phút sau 00:00 giờ Việt Nam.
 * Trống (`undefined`, `null`, chuỗi rỗng) ⇒ 0. Sai khuôn ⇒ `RangeError`: ngày chứng từ ảnh hưởng ghi sổ nên không lặng lẽ về 00:00.
 */
export function dayCutoffMinutes(value: unknown): number {
  if (value === undefined || value === null) return 0;
  if (typeof value !== 'string') throw new RangeError('Mốc cắt ngày phải là chuỗi HH:MM');
  const v = value.trim();
  if (v === '') return 0;
  const m = HHMM.exec(v);
  if (!m) throw new RangeError(`Mốc cắt ngày "${v}" không đúng khuôn HH:MM (00:00–23:59)`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Ngày kinh doanh `YYYY-MM-DD` của thời điểm `at` theo mốc cắt của chi nhánh (giờ +07:00 cố định). */
export function businessDateAt(at: Date | string | number, cutoff: unknown): string {
  const ms = at instanceof Date ? at.getTime() : typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(ms)) throw new RangeError('Thời điểm lập chứng từ không hợp lệ');
  return new Date(ms + (VN_TZ_OFFSET_MINUTES - dayCutoffMinutes(cutoff)) * 60_000).toISOString().slice(0, 10);
}
