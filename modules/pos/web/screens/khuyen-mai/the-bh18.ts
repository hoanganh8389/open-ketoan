/** BH18 các thẻ (NT-BH-084): mọi màn chính sách khuyến mại ở một chỗ — khai báo trước, báo cáo sau; thẻ hiện theo quyền; thẻ ghi trên địa chỉ. */
// [2026-12-03 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: danh sách thẻ BH18 theo quyền, thẻ mở từ địa chỉ (?the= hoặc đường cũ BH24 / BH25) (đóng góp)

export type TheBh18 = 'km' | 'han-muc' | 'nhap' | 'kiem-soat' | 'bao-cao-km' | 'bao-cao' | 'chi-phi-km' | 'quyet-toan-qua';
/** Quyền của BH18 cũ (đọc danh mục) và của BH24 / BH25 cũ (báo cáo máy bán) — không đổi (C5). */
export const QUYEN_KM = 'catalog:read';
export const QUYEN_BAO_CAO = 'pos:report';
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085 K1 / K10: thẻ Kiểm soát theo quyền riêng (đóng góp)
/** Quyền thẻ Kiểm soát (NT-BH-085 K10). */
export const QUYEN_KIEM_SOAT = 'pos:promo-control';

export type TheInfo = { key: TheBh18; label: string; title: string; quyen: string; khaiBao: boolean; path: string };
const BH18 = '/app/pos/khuyen-mai';

/** Thứ tự C2: khai báo trước, báo cáo sau. */
export const THE_BH18: readonly TheInfo[] = [
  { key: 'km', label: 'Khuyến mại', title: 'Giảm theo bậc, tổng đơn / mã giảm giá, quà theo tổng đơn, combo, món rẻ nhất, mua X tặng Y — đã phát hành', quyen: QUYEN_KM, khaiBao: true, path: BH18 },
  { key: 'han-muc', label: 'Có hạn mức', title: 'Tặng hàng / giảm giá trên một mặt hàng, mỗi cửa hàng một số suất (trước là màn Chương trình bán BH12)', quyen: QUYEN_KM, khaiBao: true, path: BH18 },
  { key: 'nhap', label: 'Nháp / chờ duyệt', title: 'Khuyến mại mới / sửa chờ người có quyền Duyệt khuyến mại duyệt rồi mới phát hành (NT-BH-025)', quyen: QUYEN_KM, khaiBao: true, path: BH18 },
  { key: 'kiem-soat', label: 'Kiểm soát', title: 'Chương trình sắp hết hạn, hạn mức lượt sắp hết, đơn lệch phạm vi chương trình, chiết khấu tay, tặng thiếu quà — chỉ xem (NT-BH-085)', quyen: QUYEN_KIEM_SOAT, khaiBao: false, path: BH18 },
  { key: 'bao-cao-km', label: 'Báo cáo khuyến mại', title: 'Khuyến mại đã dùng theo chương trình × cửa hàng × kỳ: số đơn, tiền giảm, số quà, lượt / hạn mức; bấm xem đơn; Excel', quyen: QUYEN_KM, khaiBao: false, path: BH18 },
  { key: 'bao-cao', label: 'Báo cáo hạn mức', title: 'Hạn mức, đã dùng, còn lại theo cửa hàng — tính từ các dòng đã bán', quyen: QUYEN_KM, khaiBao: false, path: BH18 },
  { key: 'chi-phi-km', label: 'Chi phí KM', title: 'Chi phí từng chương trình khuyến mại / đợt voucher / đổi điểm: tiền giảm, quà theo giá vốn, % chi phí / doanh thu (trước là màn BH24)', quyen: QUYEN_BAO_CAO, khaiBao: false, path: '/app/pos/chi-phi-km' },
  { key: 'quyet-toan-qua', label: 'Quyết toán quà', title: 'Quà khách đã nhận theo từng lần nhận, trừ quà trả lại; tổng hợp theo khách / chương trình / mã quà / cửa hàng (trước là màn BH25)', quyen: QUYEN_BAO_CAO, khaiBao: false, path: '/app/pos/quyet-toan-qua' },
];

/** Thẻ người dùng được xem (C5): người chỉ có một trong hai quyền chỉ thấy thẻ của quyền đó. */
export const theDuocXem = (can: (p: string) => boolean): TheInfo[] => THE_BH18.filter((t) => can(t.quyen));

/**
 * Thẻ mở khi vào màn: đường cũ BH24 / BH25 → thẻ tương ứng; không thì `?the=`; thẻ không có / không được xem → thẻ đầu tiên được xem.
 * Không thẻ nào được xem → null.
 */
export function theTuDiaChi(pathname: string, search: string, xem: readonly TheInfo[]): TheBh18 | null {
  if (!xem.length) return null;
  const theoDuong = xem.find((t) => t.path !== BH18 && pathname.replace(/\/+$/, '').endsWith(t.path));
  if (theoDuong) return theoDuong.key;
  const q = new URLSearchParams(search).get('the');
  return xem.find((t) => t.key === q)?.key ?? xem[0]!.key;
}

/**
 * Địa chỉ của một thẻ (C6): BH24 / BH25 giữ đường cũ (để tải lại vẫn qua đúng quyền báo cáo), thẻ khác /app/pos/khuyen-mai?the=…
 * (thẻ đầu không ghi ?the=). Giữ các tham số khác của địa chỉ (vd ?ct= của form).
 */
export function diaChiThe(key: TheBh18, search = ''): string {
  const t = THE_BH18.find((x) => x.key === key)!;
  const q = new URLSearchParams(search);
  q.delete('the');
  if (t.path === BH18 && key !== 'km') q.set('the', key);
  const s = q.toString();
  return s ? `${t.path}?${s}` : t.path;
}
