// [2026-12-07 05:30 PM Võ Hoàng] NGHIEM-THU — cột Nguồn của BH13 = nguồn thật của đơn (đóng góp)
/**
 * Nguồn thật của một đơn máy bán (BH13) — hàm thuần, cùng luật với cột Nguồn của BH10 (`apps/web/src/lib/nguonChungTu.ts`; module
 * không import apps/web), chốt 07/12/2026:
 *   - đơn theo kênh online (Website, Shopee… — danh mục Kênh bán hàng, loại `online`) → tên kênh;
 *   - kênh lạ không có trong danh mục mà khác kênh mặc định → tên kênh lúc bán;
 *   - còn lại (Gần shop, kênh offline, đơn cũ không mang kênh) → "POS · <tên shop>" (tên chưa tải được thì mã chi nhánh).
 */

export const KENH_MAC_DINH = 'GAN_SHOP';
/** Mã nguồn bán cũ coi là kênh mặc định (như `LEGACY_DEFAULT` ở api/domain/channels.ts). */
const MAC_DINH_CU = new Set(['', 'TAI_QUAY']);

export type KenhBan = { code: string; name: string; kind?: 'online' | 'offline' };

export function nguonDonPos(
  o: { saleSource?: string | null; saleSourceName?: string | null; branchCode: string },
  kenh: readonly KenhBan[] = [],
  tenShop?: string | null,
): string {
  const fallback = `POS · ${(tenShop ?? '').trim() || o.branchCode}`;
  const code = (o.saleSource ?? '').trim().toUpperCase();
  if (MAC_DINH_CU.has(code) || code === KENH_MAC_DINH) return fallback;
  const k = kenh.find((x) => x.code.toUpperCase() === code);
  if (k) return k.kind === 'online' ? k.name : fallback;
  return (o.saleSourceName ?? '').trim() || code;
}
