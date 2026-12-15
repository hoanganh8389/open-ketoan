// [2026-12-07 05:30 PM Võ Hoàng] NGHIEM-THU — phiếu bán kế toán lập hiện ở Đơn hàng máy bán: cột Nguồn = nguồn thật của phiếu (đóng góp)
/**
 * Nguồn thật của một phiếu bán (BH10) — hàm thuần, chốt 07/12/2026:
 *   - phiếu theo kênh online (Website, Shopee… — danh mục Kênh bán hàng của module pos, loại `online`) → tên kênh;
 *   - kênh lạ không có trong danh mục (đã xoá, mã cũ) mà khác kênh mặc định → tên kênh lưu trên phiếu;
 *   - còn lại (không chọn kênh, Gần shop, kênh offline) → "Kế toán" (lập tay ở kế toán).
 * Đơn máy bán (BH13) dùng cùng luật ở module pos (`modules/pos/web/nguon.ts`), chỉ khác chữ mặc định "POS · <tên shop>".
 */

/** Kênh mặc định của phiếu không mang kênh (trùng DEFAULT_CHANNEL của module phieu-ban / pos). */
export const KENH_MAC_DINH = 'GAN_SHOP';
export const NGUON_KE_TOAN = 'Kế toán';

export type KenhBan = { code: string; name: string; kind?: 'online' | 'offline' };

/** Nguồn của phiếu theo kênh lưu trên phiếu (`saleChannel`, `saleChannelName`) và danh mục kênh (có thể chưa tải → rỗng). */
export function nguonPhieuBan(doc: { saleChannel?: string | null; saleChannelName?: string | null }, kenh: readonly KenhBan[] = [], macDinh = NGUON_KE_TOAN): string {
  const code = (doc.saleChannel ?? '').trim().toUpperCase();
  if (!code || code === KENH_MAC_DINH) return macDinh;
  const k = kenh.find((x) => x.code.toUpperCase() === code);
  if (k) return k.kind === 'online' ? k.name : macDinh;
  return (doc.saleChannelName ?? '').trim() || code;
}
