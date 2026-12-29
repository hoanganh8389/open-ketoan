// [2026-12-16 11:30 PM Nguyễn Văn Thủy] DIEUCHINH — lịch sử điều chỉnh phiếu bán BH10 / phiếu trả BH11: phiếu gốc → các phiếu điều chỉnh (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import type { TradeDoc } from '@/lib/tradeDocs';
import { num } from '@/lib/format';

export type DieuChinhBan = { id: string; docNo: string; rootId?: string; rootDocNo?: string; reason: string };
export type PhieuSauBan = { id: string; docNo: string; posted: boolean };
export type DocDc = TradeDoc & { adjustOf?: DieuChinhBan; adjustedBy?: PhieuSauBan; huy?: { reason: string; at: string; byName?: string } };
type Dong = { id: string; docNo: string; docDate: string; trangThai: 'draft' | 'approved' | 'adjusting' | 'adjusted' | 'cancelled'; total: number; goc: boolean; truoc: { id: string; docNo: string } | null; reason: string; huy: { reason: string } | null };

const TEN: Record<Dong['trangThai'], [string, string]> = {
  draft: ['Nháp', 'badge-gray'], approved: ['Đã ghi sổ', 'badge-ok'], adjusting: ['Đang điều chỉnh', 'badge-warn'], adjusted: ['Đã được điều chỉnh', 'badge-warn'], cancelled: ['Đã huỷ', 'badge-gray'],
};
const dmy = (s: string) => s.slice(0, 10).split('-').reverse().join('/');

/** Nhãn trạng thái một phiếu bán theo luật điều chỉnh. */
export function nhanPhieuBan(d: DocDc): string {
  if (d.status === 'cancelled') return d.adjustedBy ? (d.adjustedBy.posted ? 'Đã được điều chỉnh' : `Đã đảo — chờ ghi sổ ${d.adjustedBy.docNo}`) : 'Đã huỷ';
  if (d.status === 'approved') return d.adjustedBy ? 'Đang điều chỉnh' : 'Đã duyệt';
  return 'Nháp';
}

/** Bản sao để Lập điều chỉnh: bỏ khoá hệ thống, số mới tự cấp, tham chiếu phiếu trước. */
export function banSaoDieuChinhBan(d: DocDc): DocDc {
  const bo = ['id', 'status', 'docNo', 'approvedAt', 'approvedBy', 'createdAt', 'createdBy', 'updatedAt', 'ledgerStatus', 'adjustedBy', 'huy', 'xuatVatKhoa', 'vouchers', 'order'];
  const x = Object.fromEntries(Object.entries(d).filter(([k]) => !bo.includes(k))) as DocDc;
  return { ...x, id: '', status: 'draft', docNo: '', adjustOf: { id: d.id, docNo: d.docNo, rootId: d.adjustOf?.rootId ?? d.id, rootDocNo: d.adjustOf?.rootDocNo ?? d.docNo, reason: '' } };
}

/** Bảng chuỗi điều chỉnh của phiếu đang xem; bấm số phiếu khác để mở (tham khảo). */
export function LichSuDieuChinhBan({ id, onOpen }: { id: string; onOpen?: (id: string) => void }) {
  const q = useQuery({ queryKey: ['phieu-ban-ls-dc', id], queryFn: () => api.get<{ rootId: string; rows: Dong[] }>(`/api/v1/m/phieu-ban/docs/${id}/lich-su-dieu-chinh`) });
  if (q.isLoading) return <div className="muted">Đang tải…</div>;
  if (q.error) return <div className="mh-bad">{errorText(q.error)}</div>;
  const rows = q.data?.rows ?? [];
  if (rows.length <= 1) return <div className="muted" style={{ fontSize: 12 }}>Phiếu chưa điều chỉnh lần nào. Phiếu đã ghi sổ muốn sửa: bấm Lập điều chỉnh.</div>;
  return (
    <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
      {rows.map((r) => <li key={r.id} style={{ marginBottom: 4 }}>
        {r.id === id || !onOpen ? <b className="mono">{r.docNo}</b> : <button type="button" className="lk mono" title="Mở phiếu (tham khảo)" onClick={() => onOpen(r.id)}>{r.docNo}</button>}
        {r.goc && <span className="badge badge-gray" style={{ marginLeft: 4 }}>Gốc</span>}
        {' '}<span className={`badge ${TEN[r.trangThai][1]}`}>{TEN[r.trangThai][0]}</span>
        <span className="muted"> · {dmy(r.docDate)} · {num(r.total)}{r.truoc ? ` · điều chỉnh cho ${r.truoc.docNo}` : ''}{r.reason ? ` · ${r.reason}` : ''}{r.huy ? ` · huỷ: ${r.huy.reason}` : ''}</span>
      </li>)}
    </ol>
  );
}
