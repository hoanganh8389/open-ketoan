// @bizcity-layer P ui-kit
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C3 / C4): hàm thuần chọn cửa hàng dùng chung BH18 / BH19 / BH21 — "Tất cả cửa hàng" tích hết các
// cửa hàng con mà vẫn bỏ được từng cái; bỏ một → "Tất cả" tự bỏ; tích đủ lại → "Tất cả" tự tích; bỏ "Tất cả" → bỏ hết. Không đụng React để test (đóng góp)
/**
 *   all = true   → áp TẤT CẢ như cũ (codes luôn rỗng — màn gửi đúng khuôn cũ của mình, vd branchCodes: [])
 *   all = false  → áp đúng danh sách `codes` đang tích (rỗng = chưa chọn cửa hàng nào; màn tự báo lỗi)
 */
export interface ChonCuaHangValue { all: boolean; codes: string[] }

/** Các cửa hàng con đang hiện tích: "Tất cả" tích = mọi cửa hàng trong danh sách. */
export function cuaHangDangTich(v: ChonCuaHangValue, allCodes: readonly string[]): string[] {
  return v.all ? [...allCodes] : v.codes;
}

/** Tích / bỏ "Tất cả cửa hàng": tích = tất cả (codes rỗng); bỏ = bỏ hết. */
export function tichTatCa(on: boolean): ChonCuaHangValue {
  return { all: on, codes: [] };
}

/**
 * Tích / bỏ một hoặc nhiều cửa hàng con. Đang "Tất cả" mà bỏ một → chuyển sang danh sách mọi cửa hàng trừ cái đó.
 * Sau khi đổi, danh sách phủ đủ mọi cửa hàng (allCodes khác rỗng) → tự về "Tất cả". Mã ngoài danh sách (cửa hàng ngừng) giữ nguyên.
 */
export function tichCuaHang(v: ChonCuaHangValue, codes: readonly string[], on: boolean, allCodes: readonly string[]): ChonCuaHangValue {
  const cur = cuaHangDangTich(v, allCodes);
  const bo = new Set(codes);
  const next = on ? [...new Set([...cur, ...codes])] : cur.filter((c) => !bo.has(c));
  const co = new Set(next);
  if (allCodes.length > 0 && allCodes.every((c) => co.has(c))) return tichTatCa(true);
  return { all: false, codes: next };
}

/** Câu lỗi khi chưa chọn cửa hàng nào (null = hợp lệ). */
export function loiChonCuaHang(v: ChonCuaHangValue): string | null {
  return !v.all && v.codes.length === 0 ? 'Chọn ít nhất một cửa hàng, hoặc tích Tất cả cửa hàng' : null;
}
