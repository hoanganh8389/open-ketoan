// [2026-12-01 11:09 AM kiennt] NT-MH-036 — trạng thái "Đã lập nhập mua" của đơn đặt hàng: tính từ phiếu nhập gắn đơn (đóng góp)
/**
 * ĐƠN ĐẶT → PHIẾU NHẬP MUA đã lập.
 *   - Tính từ các phiếu nhập có `refIds` chứa đơn (lập từ đơn / chọn "Theo đơn đặt hàng"), phiếu đã huỷ không tính.
 *   - Phiếu nhập còn nháp / chờ duyệt cũng tính là "đã lập" (như hoá đơn đầu vào — NT-MH-034).
 *   - Không đổi trạng thái lưu của đơn (Nháp / Chờ duyệt / Đã duyệt) — chỉ là trạng thái suy ra để xem / lọc.
 */
import { receiptsOfOrder, type PDoc } from '@bizcity/mua-hang-domain';

export type NhapMuaCuaDon = { state: 'chua' | 'nhap' | 'duyet'; text: string; cls: string; docNos: string[] };

export function nhapMuaCuaDon(order: PDoc, docs: PDoc[]): NhapMuaCuaDon | null {
  if (order.kind !== 'order') return null;
  const recs = receiptsOfOrder(order, docs);
  if (!recs.length) return { state: 'chua', text: 'Chưa lập nhập mua', cls: 'badge-gray', docNos: [] };
  const docNos = recs.map((d) => d.docNo || '(nháp)');
  const daDuyet = recs.some((d) => d.status === 'approved');
  return daDuyet
    ? { state: 'duyet', text: `Đã lập nhập mua (${recs.length})`, cls: 'badge-ok', docNos }
    : { state: 'nhap', text: `Đã lập nhập mua — chưa duyệt (${recs.length})`, cls: 'badge-warn', docNos };
}
