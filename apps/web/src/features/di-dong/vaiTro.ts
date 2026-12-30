// [2026-12-24 05:02 PM kiennt] NT-HT-007 — chọn hồ sơ trước khi đăng nhập, "Lưu đăng nhập" (đóng góp)
/**
 * ============================================================================================================================
 * HỒ SƠ VÀ LƯU ĐĂNG NHẬP — nhớ trên máy
 * ----------------------------------------------------------------------------------------------------------------------------
 * Hồ sơ (Kế toán / Nhân viên cửa hàng / Kiểm soát nội bộ) chỉ để người dùng vào đúng lối và hiện tên ở màn đăng nhập.
 * KHÔNG cấp quyền: làm được gì vẫn theo tài khoản (HT12), máy chủ kiểm từng lệnh.
 * Lưu đăng nhập: tích ⇒ nhớ email, mở lại app vẫn đang đăng nhập. Bỏ tích ⇒ không nhớ email, đóng app rồi mở lại phải đăng nhập.
 * ============================================================================================================================
 */
import type { TenHinh } from './HinhVe';

export type VaiTro = 'ke-toan' | 'cua-hang' | 'ksnb';
export const VAI_TRO: readonly { ma: VaiTro; ten: string; moTa: string; hinh: TenHinh }[] = [
  { ma: 'ke-toan', ten: 'hs.ke_toan', moTa: 'hs.ke_toan_mo_ta', hinh: 'may-tinh' },
  { ma: 'cua-hang', ten: 'hs.cua_hang', moTa: 'hs.cua_hang_mo_ta', hinh: 'quay-hang' },
  { ma: 'ksnb', ten: 'hs.ksnb', moTa: 'hs.ksnb_mo_ta', hinh: 'khien' },
];

const KHOA_HS = 'dd-ho-so';
const KHOA_EMAIL = 'dd-email';
const KHOA_TAM = 'dd-dang-nhap-tam';

interface Kho { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const doc = (kho: () => Kho, k: string): string => { try { return kho().getItem(k) ?? ''; } catch { return ''; } };
const ghi = (kho: () => Kho, k: string, v: string): void => {
  // nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư) — chỉ mất phần ghi nhớ, vẫn đăng nhập được
  try { if (v) kho().setItem(k, v); else kho().removeItem(k); } catch { /* trình duyệt chặn lưu */ }
};
const may = () => localStorage;
const phien = () => sessionStorage;

export const docVaiTro = () => VAI_TRO.find((x) => x.ma === doc(may, KHOA_HS));
export const luuVaiTro = (v: VaiTro) => ghi(may, KHOA_HS, v);
export const docEmail = () => doc(may, KHOA_EMAIL);

/** Gọi trước khi gửi đăng nhập: bỏ dấu "đăng nhập tạm" của lần trước. */
export const truocDangNhap = () => ghi(may, KHOA_TAM, '');
/** Gọi khi đăng nhập xong. */
export function sauDangNhap(email: string, luu: boolean): void {
  ghi(may, KHOA_EMAIL, luu ? email : '');
  ghi(may, KHOA_TAM, luu ? '' : '1');
  ghi(phien, KHOA_TAM, luu ? '' : '1');
}
/** Đăng nhập tạm của lần mở app trước (app đã đóng) ⇒ phải đăng xuất. */
export const hetDangNhapTam = () => doc(may, KHOA_TAM) === '1' && doc(phien, KHOA_TAM) !== '1';
