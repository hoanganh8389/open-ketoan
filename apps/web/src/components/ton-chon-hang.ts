// [2026-12-07 09:00 PM Võ Hoàng] Sửa BH10 — ô chọn mã hàng trên dòng phiếu: tồn theo chi nhánh ĐANG CHỌN của phiếu (không theo chi nhánh lúc mở màn),
// danh sách xổ đủ rộng để thanh cuộn dọc không che cột Tồn (đóng góp)
/**
 * Hàm thuần (không React) cho ô chọn mã hàng (`ItemPicker`, components/pickers.tsx) — có test `ton-chon-hang.test.ts`.
 */

/** Cột Tồn của danh sách chọn mã hàng: lấy tồn của chi nhánh nào, nhãn tiêu đề, có hiện số hay không. */
export interface CotTon {
  /** Mã chi nhánh gửi API tồn; undefined = cộng mọi chi nhánh. */
  branch: string | undefined;
  /** Tiêu đề cột. */
  label: string;
  /** false = không hiện số tồn (phiếu chưa chọn chi nhánh) — ô hiện "–". */
  show: boolean;
}

/**
 * Chi nhánh lấy tồn:
 *   - `phieu` undefined: ô chọn không gắn phiếu (bộ lọc, danh mục…) → chi nhánh đang làm việc (`lamViec`), không có thì cộng mọi chi nhánh.
 *   - `phieu` = '' : phiếu chưa chọn chi nhánh → không hiện tồn của chi nhánh khác (ô "–").
 *   - `phieu` = mã: tồn của đúng chi nhánh đang chọn trên phiếu (đổi chi nhánh → đổi theo).
 * Tồn tính theo chi nhánh (sổ kho cả chi nhánh, gồm kho mặc định khi chi nhánh chưa thiết lập kho) — API chưa tách theo kho.
 */
export function cotTon(phieu: string | undefined, lamViec: string): CotTon {
  if (phieu === undefined) { const b = lamViec.trim() || undefined; return { branch: b, label: b ? `Tồn (${b})` : 'Tồn', show: true }; }
  const b = phieu.trim();
  return b ? { branch: b, label: `Tồn (${b})`, show: true } : { branch: undefined, label: 'Tồn (chưa chọn CN)', show: false };
}

/** Bề rộng thanh cuộn dọc chừa sẵn (trình duyệt Windows 17px) + viền 2 bên. */
export const CHO_THANH_CUON = 18;
export const VIEN = 2;
/** Lề trái + phải của mỗi dòng (.picker-opt padding 0 8px). */
export const LE_DONG = 16;
export const KHE_COT = 8;
export const RONG_MA = 110;

/**
 * Bề rộng danh sách xổ dạng bảng: cột Mã + Tên + các cột thêm + khe giữa các cột (số cột − 1) + lề dòng + viền + thanh cuộn —
 * đủ để cột cuối (Tồn, căn phải) không nằm dưới thanh cuộn.
 */
export function rongBangChon(cot: readonly { width: number }[], rongTen: number): number {
  const soCot = 2 + cot.length;
  return RONG_MA + rongTen + cot.reduce((n, c) => n + c.width, 0) + (soCot - 1) * KHE_COT + LE_DONG + VIEN + CHO_THANH_CUON;
}
