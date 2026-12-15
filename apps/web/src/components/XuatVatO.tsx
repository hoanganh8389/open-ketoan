// [2026-12-14 11:58 PM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô "Xuất VAT" trên dòng mặt hàng — dùng chung cho đơn mua, chính sách mua, đơn bán,
// chính sách bán (BR-01). Tích (mặc định) = có hoá đơn, kê khai GTGT; bỏ tích = không hoá đơn (BR-02, BR-03). Đổi ô cần quyền
// thue:bo-tich-xuat-vat (BR-06); chứng từ đã xuất hoá đơn / kê khai thì khoá (BR-07). Máy chủ kiểm lại cả hai (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { useAuth } from '@/lib/auth';

export const XUAT_VAT_PERMISSION = 'thue:bo-tich-xuat-vat';
export const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
export const MSG_XUAT_VAT_DA_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';
export const TIP_XUAT_VAT = 'Xuất VAT — tích (mặc định): mặt hàng có hoá đơn, kê khai thuế GTGT. Bỏ tích: không xuất hoá đơn, không kê khai GTGT; vẫn ghi doanh thu, giá vốn, tồn kho.';

/** Dòng có xuất VAT không: thiếu trường (dữ liệu cũ, dòng mới) = có. */
export const coXuatVat = (l: { xuatVat?: boolean | null }) => l.xuatVat !== false;

/** Quyền đổi ô Xuất VAT của người đang đăng nhập. */
export function useQuyenXuatVat(): boolean {
  return useAuth().can(XUAT_VAT_PERMISSION);
}

/**
 * Ô tích Xuất VAT của một dòng. `khoa` = chứng từ đã xuất hoá đơn / kê khai (BR-07) hoặc đang chỉ xem. Không quyền: bấm thì giữ nguyên ô
 * và báo câu của đặc tả (US-HANG0-04 AC3, AC5).
 */
export function XuatVatO({ value, onChange, khoa, lyDoKhoa }: { value: boolean; onChange: (v: boolean) => void; khoa?: boolean; lyDoKhoa?: string }) {
  const quyen = useQuyenXuatVat();
  const { t } = useT();
  return (
    <input type="checkbox" style={{ display: 'block', margin: '0 auto' }} checked={value} disabled={Boolean(khoa)}
      title={khoa ? (lyDoKhoa ?? MSG_XUAT_VAT_DA_KHOA) : quyen ? TIP_XUAT_VAT : `${TIP_XUAT_VAT} ${MSG_XUAT_VAT_KHONG_QUYEN}`}
      aria-label={t('ketoan:vat.export')}
      onChange={(e) => {
        if (!quyen) { e.preventDefault(); window.alert(MSG_XUAT_VAT_KHONG_QUYEN); return; }
        onChange(e.target.checked);
      }} />
  );
}
