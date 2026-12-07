// [2026-12-07 09:00 PM Võ Hoàng] Sửa BH10 — ô chọn mã hàng trên dòng phiếu: tồn theo chi nhánh ĐANG CHỌN của phiếu (không theo chi nhánh lúc mở màn),
// danh sách xổ đủ rộng để thanh cuộn dọc không che cột Tồn (đóng góp)
/**
 * Hàm thuần (không React) cho ô chọn mã hàng (`ItemPicker`, components/pickers.tsx) — có test `ton-chon-hang.test.ts`.
 */

/** Cột Tồn của danh sách chọn mã hàng: lấy tồn của chi nhánh / phân kho nào, nhãn tiêu đề, có hiện số hay không. */
export interface CotTon {
  /** Mã chi nhánh gửi API tồn; undefined = cộng mọi chi nhánh. */
  branch: string | undefined;
  /** Mã phân kho gửi API tồn (`warehouseCode`); undefined = cả chi nhánh. */
  warehouse: string | undefined;
  /** Tiêu đề cột. */
  label: string;
  /** false = không hiện số tồn (phiếu chưa chọn chi nhánh / kho) — ô hiện "–". */
  show: boolean;
}

// [2026-12-07 09:40 PM Võ Hoàng] Sửa BH10 (chốt Hoàng) — tồn theo phân kho đang chọn trên phiếu (Kho xuất hàng / kho nhận / kho xuất chuyển / kho kiểm) (đóng góp)
/** Nhãn "CN02-K1": mã kho đã mang mã chi nhánh ở đầu thì giữ nguyên mã kho. */
export const nhanKho = (branch: string, kho: string): string => (kho.startsWith(branch) ? kho : `${branch}-${kho}`);

/**
 * Chi nhánh / kho lấy tồn:
 *   - `phieu` undefined: ô chọn không gắn phiếu (bộ lọc, danh mục…) → chi nhánh đang làm việc (`lamViec`), không có thì cộng mọi chi nhánh.
 *   - `phieu` = '' : phiếu chưa chọn chi nhánh → không hiện tồn của chi nhánh khác (ô "–").
 *   - `phieu` = mã, `kho` undefined (phiếu không có ô kho): tồn cả chi nhánh đang chọn, nhãn "Tồn (CN02)".
 *   - `phieu` = mã, `kho` = '' (phiếu có ô kho nhưng chưa có kho — chi nhánh chưa thiết lập kho): ô "–", nhãn "Tồn (chưa chọn kho)".
 *   - `phieu` = mã, `kho` = mã: tồn của đúng phân kho, nhãn "Tồn (CN02-K1)". Đổi chi nhánh / kho → đổi theo.
 */
export function cotTon(phieu: string | undefined, lamViec: string, kho?: string): CotTon {
  if (phieu === undefined) { const b = lamViec.trim() || undefined; return { branch: b, warehouse: undefined, label: b ? `Tồn (${b})` : 'Tồn', show: true }; }
  const b = phieu.trim();
  if (!b) return { branch: undefined, warehouse: undefined, label: 'Tồn (chưa chọn CN)', show: false };
  if (kho === undefined) return { branch: b, warehouse: undefined, label: `Tồn (${b})`, show: true };
  const k = kho.trim();
  return k ? { branch: b, warehouse: k, label: `Tồn (${nhanKho(b, k)})`, show: true } : { branch: b, warehouse: undefined, label: 'Tồn (chưa chọn kho)', show: false };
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
