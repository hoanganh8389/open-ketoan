// [2026-12-24 02:12 PM kiennt] NT-HT-007 — bổ sung: luật trang chủ theo bản vẽ — việc cần làm hôm nay, hàng sắp hết hạn, "Bạn sẽ dùng được" (đóng góp)
/**
 * ============================================================================================================================
 * TRANG CHỦ APP CỬA HÀNG — luật (hàm thuần)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Hàng sắp hết hạn: GET /api/v1/lots?branchCode=<shop>&stock=1&expWithin=30 (cùng API màn Báo cáo lô theo hạn); chỉ lô còn tồn > 0
 * (stock=1 của máy chủ giữ cả tồn âm), hạn sớm trước.
 * Chờ bạn xử lý: phiếu nhập chờ ghi sổ, phiếu nhập đã ghi sổ còn thiếu hoá đơn, phiếu chuyển nhận lệch / chờ nhận, khuyến mại chờ duyệt.
 * ============================================================================================================================
 */
import { conCho, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import type { StoredDoc } from '@/phan-he/mua-hang/du-lieu';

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

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — "Chờ bạn xử lý": phiếu nhập thiếu hoá đơn, số nhận thiếu của phiếu chuyển (đóng góp)
/** Phiếu nhập đã ghi sổ chưa có hoá đơn (phiếu khai "không hoá đơn" thì không tính là thiếu). */
export const thieuHoaDon = (d: Pick<StoredDoc, 'status' | 'invoice' | 'invoices' | 'invoicePlan'>): boolean =>
  d.status === 'approved' && !d.invoice?.no && !d.invoices?.some((h) => h.no) && d.invoicePlan?.mode !== 'none';

/** Số còn thiếu của phiếu chuyển đã nhận một phần, kèm ĐVT khi mọi dòng thiếu cùng một đơn vị. */
export function soThieu(d: Pick<CkDoc, 'lines' | 'receipts'>): { n: number; dvt: string } {
  const cho = conCho(d);
  const thieu = d.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0);
  const dvt = new Set(thieu.map((l) => l.unit));
  return { n: Math.round(thieu.reduce((a, l) => a + (cho[l.lineKey] ?? 0), 0) * 10000) / 10000, dvt: dvt.size === 1 ? [...dvt][0]! : '' };
}
