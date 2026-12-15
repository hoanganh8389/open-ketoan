// @bizcity-layer D modules/thue
// [2026-12-14 11:58 PM Võ Hoàng] NGHIEM-THU — NT-BH-124: luật chung của trường "Xuất VAT" trên dòng mặt hàng (đặc tả kế toán 11/12, BR-01…07) —
// dùng cho phân hệ Mua (đơn mua, chính sách mua) và Bán (module phieu-ban, BH18 chép cùng luật). Một trường duy nhất `xuatVat` trên dòng:
// thiếu / true = có hoá đơn, kê khai GTGT; false = không hoá đơn (phiếu tách số + "Z" khi ghi sổ, sổ kho cờ không hoá đơn) (đóng góp)

export const XUAT_VAT_PERMISSION = 'thue:bo-tich-xuat-vat';
export const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
export const MSG_XUAT_VAT_DA_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';
export const MSG_KHONG_CO_HANG_XUAT_HD = 'Đơn hàng không có mặt hàng cần xuất hóa đơn.';

/** Dòng có xuất VAT không: thiếu trường = có (BR-02). */
export const coXuatVat = (l: { xuatVat?: boolean | null }) => l.xuatVat !== false;

/**
 * Dòng nào đổi ô Xuất VAT so với giá trị "đáng lẽ" (dòng cũ: giá trị đã lưu; dòng mới: kế thừa chính sách, không có thì true) — người không
 * có quyền chỉ được để như vậy (BR-06, US-HANG0-04 AC3–AC5). `macDinh(line)` trả giá trị kế thừa của dòng mới.
 */
export function dongDoiXuatVat<L extends { lineKey: string; xuatVat?: boolean | null }>(
  sau: readonly L[], truoc: readonly L[] | null, macDinh: (l: L) => boolean = () => true,
): L[] {
  const cu = new Map((truoc ?? []).map((l) => [l.lineKey, coXuatVat(l)]));
  return sau.filter((l) => coXuatVat(l) !== (cu.has(l.lineKey) ? cu.get(l.lineKey) : macDinh(l)));
}
