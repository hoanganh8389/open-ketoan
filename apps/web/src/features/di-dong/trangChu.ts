// [2026-12-24 02:12 PM kiennt] NT-HT-007 — bổ sung: luật trang chủ theo bản vẽ — việc cần làm hôm nay, hàng sắp hết hạn, "Bạn sẽ dùng được" (đóng góp)
/**
 * ============================================================================================================================
 * TRANG CHỦ APP CỬA HÀNG — luật (hàm thuần)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Việc cần làm hôm nay: phiếu chuyển kho đã xuất tới shop còn chờ nhận (phieuChoNhan) + số lô sắp hết hạn tại shop.
 * Hàng sắp hết hạn: GET /api/v1/lots?branchCode=<shop>&stock=1&expWithin=30 (cùng API màn Báo cáo lô theo hạn); chỉ lô còn tồn > 0
 * (stock=1 của máy chủ giữ cả tồn âm), hạn sớm trước.
 * "Bạn sẽ dùng được" ở chọn chi nhánh: mỗi ô của trang chủ được giao hay chưa, theo cùng `can()` đang dùng (đã tính chi nhánh).
 * ============================================================================================================================
 */
import { O_TRANG_CHU, oDuocThay, type MaO, type ODiDong } from './khung';

/** Số ngày coi là "sắp hết hạn" (như KHO11 / bản vẽ). */
export const NGAY_SAP_HET_HAN = 30;

/** Một dòng của /api/v1/lots (chỉ các trường màn dùng). */
export interface LoTon { id: string; sku: string; name: string; lotNo: string; expDate: string | null; daysLeft: number | null; stock: number }

/** Lô còn tồn tại shop, hết hạn trong `ngay` ngày (kể cả đã quá hạn); hạn sớm trước, cùng hạn theo mã. */
export function loSapHetHan<T extends LoTon>(ds: readonly T[], ngay = NGAY_SAP_HET_HAN): T[] {
  return ds
    .filter((l) => l.stock > 0 && l.daysLeft !== null && l.daysLeft <= ngay)
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0) || a.sku.localeCompare(b.sku) || a.lotNo.localeCompare(b.lotNo));
}

/** Nhãn hạn của một lô: quá hạn / hết hạn hôm nay / còn N ngày. */
export function nhanHan(daysLeft: number): { khoa: 'shh.qua' | 'shh.hom_nay' | 'shh.con'; n: number } {
  if (daysLeft < 0) return { khoa: 'shh.qua', n: -daysLeft };
  if (daysLeft === 0) return { khoa: 'shh.hom_nay', n: 0 };
  return { khoa: 'shh.con', n: daysLeft };
}

/** Từng ô của trang chủ: được giao (thấy được) hay chưa, giữ thứ tự trang chủ. */
export function dungDuoc(can: (p: string) => boolean, ds: readonly ODiDong[] = O_TRANG_CHU): { ma: MaO; ten: string; duoc: boolean }[] {
  const thay = new Set(oDuocThay(can, ds).map((o) => o.ma));
  return ds.map((o) => ({ ma: o.ma, ten: o.ten, duoc: thay.has(o.ma) }));
}
