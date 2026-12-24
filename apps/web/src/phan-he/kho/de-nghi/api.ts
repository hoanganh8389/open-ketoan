// [2026-12-10 kiennt] NT-KHO-012 — KHO04 Đề nghị điều chuyển dựng lại trong phân hệ Kho bằng khung giao diện chung; máy chủ vẫn là module de-nghi-dieu-chuyen (đóng góp)
// [2026-12-10 kiennt] NT-KHO-013 — Duyệt tách khỏi lập phiếu (duyet / taoPhieu), phiếu KHO01 lập nháp, kho nhập của đề nghị (đóng góp)
/**
 * Kiểu + lời gọi API của màn KHO04 Đề nghị điều chuyển. Máy chủ: module `de-nghi-dieu-chuyen` (/api/v1/m/de-nghi-dieu-chuyen), không đổi.
 * Duyệt (approve): Chờ duyệt → Đã duyệt, chưa lập phiếu.
 * Tạo phiếu chuyển kho = 3 bước: prepare (module giữ chỗ, đề nghị Chờ duyệt thì duyệt luôn, trả khuôn KHO01 NHÁP) → POST /api/v1/kho/transfers
 * bằng phiên người bấm → record; bước 2 lỗi → abort (đề nghị vẫn Đã duyệt). Xong mở phiếu nháp ở KHO01 để sửa rồi Duyệt xuất.
 */
import { api } from '@/lib/api';
import { num } from '@/lib/format';

const M = '/api/v1/m/de-nghi-dieu-chuyen';

export type DnStatus = 'pending' | 'approved' | 'converted' | 'rejected' | 'cancelled';
export const DN_STATUS: Record<DnStatus, string> = {
  pending: 'Chờ duyệt', approved: 'Đã duyệt', converted: 'Đã lập chuyển kho', rejected: 'Từ chối', cancelled: 'Đã huỷ',
};
export const DN_BADGE: Record<DnStatus, string> = {
  pending: 'badge-warn', approved: 'badge-info', converted: 'badge-ok', rejected: 'badge-bad', cancelled: 'badge-gray',
};

export interface DnLine { lineKey: string; sku: string; name: string; unit: string; qty: number; stock: number; unitPrice: number | null; note: string; lotNo: string; expDate: string | null }
export interface DeNghi {
  id: string; docNo: string; docDate: string; branchCode: string; warehouseCode: string; toBranchCode: string; toBranchName: string; toWarehouseCode: string;
  partner: { code: string; name: string } | null; reasonCode: string | null; staffName: string; note: string; lines: DnLine[]; totalItems: number;
  totalQty: number; status: DnStatus; statusLabel: string; version: number; source: 'ketoan' | 'pos'; transfer: { id: string; docNo: string; status?: string } | null;
  rejectReason: string | null; cancelReason: string | null; decidedByName: string | null; decidedAt: string | null; createdByName: string; createdAt: string;
}
export interface DnDanhMuc {
  branchCode: string; branchName: string; warehouseCode: string; receiveBranches: { code: string; name: string; isParent: boolean }[];
  receiveWarehouses: { branchCode: string; code: string; name: string; isDefault: boolean }[]; canApprove: boolean; canCreateTransfer: boolean;
}
export interface DnHang { sku: string; name: string; unit: string; active: boolean; stock: number }
export interface DnInput {
  id?: string; version?: number; branchCode: string; toBranchCode: string; toWarehouseCode?: string; partnerCode?: string; reasonCode?: string; staffName?: string; note?: string; source: 'ketoan';
  lines: { sku: string; name?: string; unit?: string; qty: number; note?: string; lotNo?: string; expDate?: string }[];
}
type KhoDoc = { id: string | number; docNo: string; status: string };

export const dnApi = {
  list: (q: { from: string; to: string; branchCodes?: string }) => api.get<{ items: DeNghi[] }>(`${M}/phieu`, q).then((r) => r.items),
  danhMuc: (branchCode: string) => api.get<DnDanhMuc>(`${M}/danh-muc`, { branchCode }),
  hang: (branchCode: string, skus: string[]) => api.get<{ items: DnHang[] }>(`${M}/hang`, { branchCode, skus: skus.join(',') }).then((r) => r.items),
  save: (b: DnInput) => api.post<DeNghi>(`${M}/phieu`, b),
  cancel: (p: DeNghi) => api.post<DeNghi>(`${M}/phieu/${p.id}/cancel`, { branchCode: p.branchCode }),
  reject: (p: DeNghi, reason: string) => api.post<DeNghi>(`${M}/phieu/${p.id}/reject`, { reason, branchCode: p.branchCode }),
  /** Duyệt: Chờ duyệt → Đã duyệt, chưa lập phiếu chuyển kho. */
  duyet: (p: DeNghi) => api.post<DeNghi>(`${M}/phieu/${p.id}/approve`, { step: 'approve', branchCode: p.branchCode }),
  /** Tạo phiếu chuyển kho KHO01 NHÁP từ đề nghị (Chờ duyệt thì duyệt luôn) rồi ghi số phiếu vào đề nghị. */
  async taoPhieu(p: DeNghi): Promise<{ phieu: DeNghi; transfer: KhoDoc }> {
    const prep = await api.post<{ payload: Record<string, unknown> }>(`${M}/phieu/${p.id}/approve`, { step: 'prepare', branchCode: p.branchCode });
    let t: KhoDoc;
    try {
      t = await api.post<KhoDoc>('/api/v1/kho/transfers', prep.payload);
    } catch (e) {
      // nuot-loi: bỏ chỗ "đang lập" chỉ là dọn dẹp — lỗi thật (của KHO01) ném tiếp bên dưới; chỗ tự hết hạn sau 2 phút
      await api.post(`${M}/phieu/${p.id}/approve`, { step: 'abort', branchCode: p.branchCode }).catch(() => undefined);
      throw e;
    }
    const phieu = await api.post<DeNghi>(`${M}/phieu/${p.id}/approve`, { step: 'record', branchCode: p.branchCode, transfer: { id: String(t.id), docNo: t.docNo, status: t.status } });
    return { phieu, transfer: t };
  },
};

export const qtyText = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? '' : Number.isInteger(n) ? num(n) : num(n, 4));

/** Mở phiếu chuyển kho ở KHO01; phiếu còn nháp thì mở ở chế độ sửa (`sua=1`). */
export const chuyenKhoUrl = (transferId: string) => `/kho/chuyen-kho?mo=${encodeURIComponent(transferId)}&sua=1`;

/** Câu hỏi xác nhận khi tạo phiếu chuyển kho từ đề nghị (`duyetLuon` = Duyệt kiêm tạo phiếu). */
export const hoiTaoPhieu = (p: DeNghi, duyetLuon: boolean) => ({
  tieuDe: `${duyetLuon ? 'Duyệt kiêm tạo' : 'Tạo'} phiếu chuyển kho từ đề nghị ${p.docNo}`,
  noiDung: `${duyetLuon ? 'Duyệt đề nghị và lập' : 'Lập'} phiếu chuyển kho KHO01 NHÁP ${p.branchCode} → ${p.toBranchCode}${p.toWarehouseCode ? ` (kho nhập ${p.toWarehouseCode})` : ''}, ${p.totalItems} mã, ${qtyText(p.totalQty)}. `
    // [2026-12-23 04:00 PM Nguyễn Văn Thủy] LOI-HDSD-#51 — đúng tên nút trên phiếu KHO01: "Ghi và duyệt xuất" (đóng góp)
    + 'Nháp chưa trừ tồn, chưa vào sổ: phiếu mở ở Chuyển kho để sửa, rồi bấm Ghi và duyệt xuất.',
  dongY: duyetLuon ? 'Duyệt kiêm tạo phiếu' : 'Tạo phiếu chuyển kho',
});
