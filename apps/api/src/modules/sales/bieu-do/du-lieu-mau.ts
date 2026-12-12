// @bizcity-layer D modules/ban-hang
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — số TẠM cho phần phần mềm chưa có nguồn: kế hoạch / mục tiêu bán, kênh online (website,
//   sàn TMĐT, B2B), giao hàng đúng hạn, NPS, chu kỳ bán. Mọi số ở đây đánh dấu `mau: true` để màn hiện nhãn "mẫu".
//   Khi có nguồn thật: thay hàm tương ứng, khối và giao diện giữ nguyên (đóng góp)

/** Số giả cố định theo chuỗi (cùng phạm vi → cùng số, không nhảy mỗi lần tải). */
export function hatGiong(s: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

/** Hệ số kế hoạch tạm: mục tiêu = kỳ trước × 1,08 (chưa có màn khai kế hoạch bán). */
export const HE_SO_KE_HOACH = 1.08;

/** Mục tiêu tạm của một chỉ số: theo kỳ trước; kỳ trước trống thì theo kỳ này × 1,05. */
export function mucTieuTam(nay: number, truoc: number): number {
  const goc = truoc > 0 ? truoc * HE_SO_KE_HOACH : nay * 1.05;
  return Math.round(goc);
}

/** Kênh online chưa nối dữ liệu — tỉ lệ so với kênh cửa hàng và tỉ lệ chuyển đổi mẫu. */
export const KENH_MAU = [
  { ma: 'website', ten: 'Website', phu: 'D2C', tiLe: 0.44, cr: 3.8 },
  { ma: 'san-tmdt', ten: 'Shopee + TikTok', phu: '', tiLe: 0.25, cr: 2.1 },
  { ma: 'b2b', ten: 'B2B / Dự án', phu: '', tiLe: 0.09, cr: 42 },
] as const;

/** Chỉ số giao nhận / trải nghiệm khách chưa có nguồn. */
export function giaoNhanMau(hat: string) {
  const r = hatGiong(hat);
  return {
    otd: { giaTri: Math.round(86 + r() * 8), mucTieu: 95, chenh: -Math.round(1 + r() * 3) },
    chuKy: { giaTri: Math.round((3 + r() * 2) * 10) / 10, chenh: -Math.round(r() * 10) / 10 },
    nps: { giaTri: Math.round(40 + r() * 20), chenh: Math.round(r() * 6) },
  };
}
