// [2026-12-25 09:05 AM Võ Hoàng] BH31 — bước 3: thẻ / nhãn "Chờ Store Day" ở ACC14, chỉ đọc (NT-BH-141 D-SDRT-6) (đóng góp)
/**
 * "Chờ Store Day" ở ACC14 (Chứng từ chờ vào sổ) — CHỈ ĐỌC. Chứng từ máy bán (`pos:`, nguồn `pos`) đang `pending`: ngày chưa chốt
 * (cổng Kernel giữ với mã SD-HOLD khi POS đã đăng ký phạm vi) hoặc đã chốt nhưng kế toán chưa ghi (POS báo da-chuyen). Chưa có bút toán.
 * Thẻ này không có nút ghi sổ: ghi sổ vẫn theo luồng hiện hành (chốt ngày BH31, thẻ Chờ định khoản); thẻ chỉ để kế toán thấy và đối soát,
 * không nhầm là đã ghi. Lọc bằng tham số sẵn có của GET /api/v1/documents — không đổi API, không đổi luồng ghi.
 */

/** Khoá thẻ ở ACC14 (cũng là `?status=store-day` trên đường dẫn). */
export const STORE_DAY_TAB = 'store-day';

/** Tham số API của thẻ: chứng từ nguồn máy bán đang chờ. */
export const STORE_DAY_QUERY = { status: 'pending', sourceSystem: 'pos' } as const;

/** Mã giữ của cổng ghi sổ Store Day ở Kernel, có trong lời nhắn của chứng từ bị giữ (packages/kernel/src/modules/store-day/gate.ts). */
const HOLD_CODE = 'SD-HOLD';

/**
 * Chứng từ là "Chờ Store Day": đang chờ, không phải chờ huỷ, và là chứng từ máy bán hoặc bị cổng Store Day giữ.
 * Chứng từ đã ghi / lỗi / huỷ, hay chờ định khoản lại phiên bản mới (sổ còn theo bản cũ) thì không.
 */
export function laChoStoreDay(r: { status: string; postedVersion?: number | null; sourceSystem?: string | null; errorMessage?: string | null; cancelRequestedAt?: string | null }): boolean {
  if (r.status !== 'pending' || r.cancelRequestedAt || r.postedVersion) return false;
  return r.sourceSystem === 'pos' || (r.errorMessage ?? '').includes(HOLD_CODE);
}
