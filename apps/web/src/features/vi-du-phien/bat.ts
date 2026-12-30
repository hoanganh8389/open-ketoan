// [2026-12-23 10:50 PM Võ Hoàng] H2 — cờ mở ví dụ phiên làm việc: chỉ bản dev (vite dev) và khi máy bật khoá; không menu, không route (đóng góp)
/** Khoá máy để mở ví dụ (giá trị `'1'`), chỉ có tác dụng ở bản dev (`import.meta.env.DEV`). */
export const KHOA_VI_DU_PHIEN = 'ketoan.vi-du-phien';

/** Ví dụ phiên có mở không: bản dev VÀ (`VITE_VI_DU_PHIEN=1` hoặc `localStorage['ketoan.vi-du-phien'] = '1'`). Bản dựng sản xuất luôn tắt. */
export function viDuPhienBat(env: Record<string, unknown> | undefined = import.meta.env as Record<string, unknown> | undefined): boolean {
  if (!env?.DEV) return false;
  if (env.VITE_VI_DU_PHIEN === '1') return true;
  try { return localStorage.getItem(KHOA_VI_DU_PHIEN) === '1'; } catch { return false; } // nuot-loi: trình duyệt chặn bộ nhớ — giữ mặc định (tắt)
}
