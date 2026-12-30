/**
 * Ảnh vị trí hàng (KK-05): một chỗ kiểm loại và dung lượng, máy chủ và màn Đếm cùng dùng (R-SEC-4).
 * Chỉ nhận JPEG / PNG, kiểm bằng byte đầu tệp sau khi giải mã — không tin phần khai `data:image/…` (SVG chứa được mã chạy).
 */
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — kiểm ảnh thật JPEG / PNG, một trần dung lượng (RS-02) (đóng góp)
/** Trần độ dài chuỗi data URL của một ảnh (≈ 450 KB ảnh). Màn Đếm nén ảnh tới dưới mức này trước khi gửi. */
export const MAX_PHOTO_CHARS = 600_000;

const HEAD = /^data:image\/(jpeg|png);base64,/;
const MAGIC = { jpeg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] } as const;

export function isPhoto(data: string): boolean {
  if (data.length > MAX_PHOTO_CHARS) return false;
  const m = HEAD.exec(data);
  if (!m) return false;
  const body = data.slice(m[0].length);
  if (body.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return false;
  const head = atob(body.slice(0, 16));
  return MAGIC[m[1] as keyof typeof MAGIC].every((b, i) => head.charCodeAt(i) === b);
}
