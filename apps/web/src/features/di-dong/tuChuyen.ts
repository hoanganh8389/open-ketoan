// [2026-12-24 11:37 AM kiennt] NT-HT-007 — GĐ3: điện thoại mở trang chủ / đăng nhập của bản máy tính thì tự sang app cửa hàng /m; chọn "Bản máy tính" thì nhớ, không chuyển nữa (đóng góp)
/**
 * ============================================================================================================================
 * TỰ CHUYỂN ĐIỆN THOẠI SANG /m — hàm thuần, App.tsx gọi (tệp nhỏ: bản máy tính không nạp thêm khung /m)
 * ----------------------------------------------------------------------------------------------------------------------------
 * - Chỉ chuyển khi mở đúng trang chủ "/" hoặc "/dang-nhap": đường dẫn sâu (link màn máy tính gửi qua tin nhắn, nút "Mở màn trên
 *   bản máy tính" của /m) giữ nguyên, không bị kéo về /m.
 * - Điện thoại = trình duyệt báo thiết bị di động (Android Mobile, iPhone, iPod…), hoặc màn cảm ứng có cạnh ngắn < 600px.
 *   iPad / máy tính bảng không chuyển (đủ chỗ cho bản máy tính).
 * - Bấm "Bản máy tính" ở /m ⇒ ghi nhớ trên máy (localStorage), không chuyển nữa; mở lại /m (biểu tượng app) ⇒ bỏ ghi nhớ.
 * ============================================================================================================================
 */

/** Khoá ghi nhớ "dùng bản máy tính trên máy này". */
export const KHOA_MAY_TINH = 'dd-ban-may-tinh';

export interface ThietBi { ua: string; canhNgan: number; camUng: boolean }

const UA_DI_DONG = /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|Opera Mini|BlackBerry|webOS.+Mobile/i;

export function laDienThoai(tb: ThietBi): boolean {
  if (/iPad|Tablet/i.test(tb.ua)) return false;
  if (UA_DI_DONG.test(tb.ua)) return true;
  return tb.camUng && tb.canhNgan > 0 && tb.canhNgan < 600;
}

/** Đích chuyển (hoặc null = ở lại bản máy tính). */
export function dichChuyen(duongDan: string, tb: ThietBi, nhoMayTinh: boolean): string | null {
  if (nhoMayTinh || !laDienThoai(tb)) return null;
  if (duongDan === '/' || duongDan === '') return '/m';
  if (duongDan === '/dang-nhap') return '/m/dang-nhap';
  return null;
}

/** Thiết bị của trình duyệt đang chạy. */
export function thietBiNay(): ThietBi {
  if (typeof window === 'undefined') return { ua: '', canhNgan: 0, camUng: false };
  const s = window.screen;
  return { ua: navigator.userAgent, canhNgan: Math.min(s?.width ?? 0, s?.height ?? 0), camUng: (navigator.maxTouchPoints ?? 0) > 0 };
}

const doc = (): boolean => { try { return localStorage.getItem(KHOA_MAY_TINH) === '1'; } catch { return false; } };
/** Ghi / bỏ ghi nhớ dùng bản máy tính (trình duyệt chặn lưu thì thôi: chỉ mất phần nhớ). */
export function nhoBanMayTinh(co: boolean): void {
  // nuot-loi: trình duyệt chặn lưu (chế độ riêng tư) thì chỉ mất phần nhớ, vẫn dùng bình thường
  try { if (co) localStorage.setItem(KHOA_MAY_TINH, '1'); else localStorage.removeItem(KHOA_MAY_TINH); } catch { /* trình duyệt chặn lưu */ }
}

/** Đích chuyển cho trang đang mở trên trình duyệt này. */
export const dichChuyenNay = (duongDan: string) => dichChuyen(duongDan, thietBiNay(), doc());
