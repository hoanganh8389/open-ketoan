// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — hộp Khâu duyệt của một chứng từ mua (QT.KS.02): đang chờ khâu nào, quyền gì, nút đúng khâu,
//   và vết từng khâu (ai, lúc nào, từ → sang). Khâu kế tiếp do máy chủ tính theo HT12 · Trình duyệt chứng từ (đóng góp)
// [2026-12-30 10:45 AM Nguyễn Văn Thủy] VFER-D1 — hộp Trình duyệt: toàn bộ quy trình từng bước, gợi ý người đủ quyền, không Trả lại (đóng góp)
// [2026-12-30 01:45 PM Nguyễn Văn Thủy] VONG-DOI — giao diện chuyển lên bộ dùng chung components/khung/TrinhDuyet.tsx; ở đây chỉ còn nguồn của chứng từ mua (đóng góp)
import { api } from '@/lib/api';
import { HopTrinhDuyet, NutTrinhDuyet, type NguonTrinhDuyet, type QuyTrinhPhieu } from '@/components/khung/TrinhDuyet';

const TRANG_THAI: Record<string, string> = {
  draft: 'Nháp', pending_approval: 'Chờ duyệt', checked: 'Đã kiểm – chờ duyệt', pending_final: 'Chờ GĐCN duyệt',
  received: 'Đã nhận hàng', invoice_checked: 'Đã kiểm hoá đơn', approved: 'Đã duyệt', cancelled: 'Đã huỷ',
};

/** Trạng thái đang trong các khâu duyệt (giữa Trình duyệt và Đã duyệt). */
export const DANG_DUYET = new Set(['checked', 'pending_final', 'received', 'invoice_checked']);
export const nhanTrangThaiKhau = (s: string): string => TRANG_THAI[s] ?? s;

/** Nguồn trình duyệt của một chứng từ mua. */
export const nguonMua = (id: string): NguonTrinhDuyet => ({
  key: ['mua-hang', 'trinh-duyet', id],
  xem: () => api.get<QuyTrinhPhieu>(`/api/v1/purchase/documents/${id}/trinh-duyet`),
  lam: (b) => (b.hanhDong === 'approve' ? api.post(`/api/v1/purchase/documents/${id}/approve`) : api.post(`/api/v1/purchase/documents/${id}/step`, { action: b.hanhDong })),
  nhanTrangThai: nhanTrangThaiKhau,
});

export function KhauDuyet({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  return <HopTrinhDuyet nguon={nguonMua(id)} onClose={onClose} onDone={onDone} />;
}

// [2026-12-30 11:27 AM Nguyễn Văn Thủy] VFER-D1 — một nút "Trình duyệt · x/y"; phiếu nháp đã ghi: "Trình duyệt" gửi vào quy trình rồi mở hộp (form lo phần gửi) (đóng góp)
export function NutTheoKhau({ id, status, onDone, onTrinh }: { id: string; status: string; onDone: () => void; /** Phiếu nháp: gửi vào quy trình (trả true khi gửi được). */ onTrinh?: () => Promise<boolean> }) {
  return <NutTrinhDuyet nguon={nguonMua(id)} moi={id.startsWith('new-')} dangTrinh={status === 'pending_approval' || DANG_DUYET.has(status)} nhap={status === 'draft'}
    onTrinh={onTrinh ?? (async () => false)} onDone={onDone} />;
}
