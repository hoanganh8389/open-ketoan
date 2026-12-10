// [2026-12-02 04:20 PM Nguyễn Văn Thủy] MH22 — xem lại chuỗi hoá đơn liên quan: gốc → thay thế / điều chỉnh (đóng góp)
/**
 * HOÁ ĐƠN LIÊN QUAN: từ một hoá đơn, cả chuỗi hoá đơn gốc, thay thế, điều chỉnh của cùng người bán (theo thông tin hoá đơn
 * liên quan ghi trong XML). Hoá đơn gốc chưa có trên phần mềm vẫn hiện để biết còn thiếu. Bấm Mở để xem từng hoá đơn.
 */
import { useQuery } from '@tanstack/react-query';
import { GDT_STATUS } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { Loading, Modal } from '@/components/ui';
import { dmy } from '../chung';

export interface Nut { id: string | null; label: string; date: string; total: number | null; tthai: number | null; status: string; choNut: string | null; quanHe: 'thay_the' | 'dieu_chinh' | null; thieu: boolean }

// [2026-12-04 04:20 PM Nguyễn Văn Thủy] MH22 — chuỗi hoá đơn liên quan dùng chung: hộp chi tiết, cảnh báo bị thay thế… bấm là mở được hoá đơn (đóng góp)
export function useHoaDonLienQuan(id: string | null) {
  return useQuery({ queryKey: ['mua-hang', 'invoice-related', id], enabled: Boolean(id), staleTime: 60_000, queryFn: () => api.get<{ invoiceId: string; nodes: Nut[] }>(`/api/v1/purchase/invoices/${encodeURIComponent(id!)}/related`) });
}
/** Quan hệ của hoá đơn `n` so với hoá đơn đang xem (theo chuỗi liên quan). */
export function quanHeVoi(nodes: Nut[], dangXem: string, n: Nut): string {
  const khoa = (x: Nut) => x.id ?? `thieu:${x.label}`;
  const cur = nodes.find((x) => x.id === dangXem);
  if (n.choNut === dangXem) return n.quanHe === 'dieu_chinh' ? 'Hoá đơn điều chỉnh' : 'Hoá đơn thay thế';
  if (cur?.choNut && cur.choNut === khoa(n)) return cur.quanHe === 'dieu_chinh' ? 'Hoá đơn bị điều chỉnh (gốc)' : 'Hoá đơn bị thay thế (gốc)';
  return 'Cùng chuỗi';
}

export function HoaDonLienQuan({ id, onOpen, onClose }: { id: string; onOpen: (id: string) => void; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice-related', id], queryFn: () => api.get<{ invoiceId: string; nodes: Nut[] }>(`/api/v1/purchase/invoices/${encodeURIComponent(id)}/related`) });
  const nodes = q.data?.nodes ?? [];
  const nhan = (k: string | null) => (k ? nodes.find((n) => (n.id ?? `thieu:${n.label}`) === k)?.label ?? '' : '');
  return (
    <Modal wide title="Hoá đơn liên quan (thay thế / điều chỉnh)" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
          Chuỗi hoá đơn của cùng người bán, xếp theo ngày: hoá đơn gốc trước, rồi hoá đơn thay thế / điều chỉnh cho nó. Lấy theo thông tin hoá đơn liên quan ghi trong XML.
        </div>
        {q.isLoading ? <Loading /> : q.isError ? <div className="alert alert-bad">{errorText(q.error)}</div> : (
          <table className="mh-mini">
            <thead><tr>
              <th>Hoá đơn</th><th>Ngày</th><th title="Tình trạng trên cổng thuế lúc nhận">Trên cổng thuế</th><th title="Hoá đơn này thay thế / điều chỉnh cho hoá đơn nào">Liên quan</th>
              <th className="num">Tổng thanh toán</th><th />
            </tr></thead>
            <tbody>
              {nodes.map((n) => {
                const s = n.tthai != null ? GDT_STATUS[n.tthai] : undefined;
                const dangXem = n.id === id;
                return (
                  <tr key={n.id ?? `thieu:${n.label}`} style={dangXem ? { background: 'var(--sel, #eef4ff)', fontWeight: 600 } : undefined}>
                    <td className="mono">{n.id && !dangXem ? <button type="button" className="hd-so-link mono" data-view-ok title="Mở hoá đơn này" onClick={() => onOpen(n.id!)}>{n.label}</button> : n.label}{dangXem && <span className="muted"> · đang xem</span>}</td>
                    <td>{n.date ? dmy(n.date) : ''}</td>
                    <td>{n.thieu ? <span className="badge badge-bad" title="Hoá đơn gốc ghi trong XML nhưng chưa có trên phần mềm: kiểm tra tool tải hoá đơn / cầu nối">Chưa có trên phần mềm</span>
                      : s ? <span className={`badge ${s.warn ? 'badge-warn' : 'badge-gray'}`}>{s.label}</span> : n.status === 'cancelled' ? <span className="badge badge-gray">Đã huỷ trên phần mềm</span> : ''}</td>
                    <td>{n.choNut ? `${n.quanHe === 'dieu_chinh' ? 'Điều chỉnh cho' : 'Thay thế cho'} ${nhan(n.choNut)}` : <span className="muted">Hoá đơn gốc</span>}</td>
                    <td className="num">{n.total != null ? n.total.toLocaleString('vi-VN') : ''}</td>
                    <td>{n.id && !dangXem && <button type="button" className="btn btn-xs" data-view-ok onClick={() => onOpen(n.id!)}>Mở</button>}</td>
                  </tr>
                );
              })}
              {!nodes.length && <tr><td colSpan={6} className="muted">Không có hoá đơn liên quan.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}
