// [2026-12-02 04:20 PM Nguyễn Văn Thủy] MH22 — xem lại chuỗi hoá đơn liên quan: gốc → thay thế / điều chỉnh (đóng góp)
/**
 * HOÁ ĐƠN LIÊN QUAN: từ một hoá đơn, cả chuỗi hoá đơn gốc, thay thế, điều chỉnh của cùng người bán (theo thông tin hoá đơn
 * liên quan ghi trong XML). Hoá đơn gốc chưa có trên phần mềm vẫn hiện để biết còn thiếu. Bấm Mở để xem từng hoá đơn.
 */
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GDT_STATUS } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { Loading, Modal } from '@/components/ui';
import { dmy } from '../chung';
import { BangNho } from '@/components/khung';
import { num } from '@/lib/format';

export interface Nut { id: string | null; label: string; date: string; total: number | null; tthai: number | null; status: string; choNut: string | null; quanHe: 'thay_the' | 'dieu_chinh' | null; thieu: boolean;
  /** Phiếu nhập mua mang hoá đơn này (DIEUCHINH 17/12). */
  phieu?: { id: string; docNo: string; docDate: string; trangThai: string }[] }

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

const TT_PHIEU: Record<string, { ten: string; cls: string }> = {
  draft: { ten: 'Nháp', cls: 'badge-info' }, approved: { ten: 'Đã ghi sổ', cls: 'badge-ok' }, adjusting: { ten: 'Đang điều chỉnh', cls: 'badge-warn' },
  adjusted: { ten: 'Đã được điều chỉnh', cls: 'badge-gray' }, cancelled: { ten: 'Đã huỷ', cls: 'badge-gray' },
};

export function HoaDonLienQuan({ id, onOpen, onClose }: { id: string; onOpen: (id: string) => void; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice-related', id], queryFn: () => api.get<{ invoiceId: string; nodes: Nut[] }>(`/api/v1/purchase/invoices/${encodeURIComponent(id)}/related`) });
  const nodes = q.data?.nodes ?? [];
  const nav = useNavigate();
  const nhan = (k: string | null) => (k ? nodes.find((n) => (n.id ?? `thieu:${n.label}`) === k)?.label ?? '' : '');
  return (
    <Modal wide title="Hoá đơn liên quan (thay thế / điều chỉnh)" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
          Chuỗi hoá đơn của cùng người bán, xếp theo ngày: hoá đơn gốc trước, rồi hoá đơn thay thế / điều chỉnh cho nó. Lấy theo thông tin hoá đơn liên quan ghi trong XML.
        </div>
        {q.isLoading ? <Loading /> : q.isError ? <div className="alert alert-bad">{errorText(q.error)}</div> : (
          <>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={nodes} rowKey={(n) => n.id ?? `thieu:${n.label}`} rowClassName={(n) => (n.id === id ? 'selected' : '')} emptyText="Không có hoá đơn liên quan." columns={[
            { key: 'label', header: 'Hoá đơn', className: 'mono', render: (n) => { const dangXem = n.id === id; return <>{n.id && !dangXem ? <button type="button" className="hd-so-link mono" data-view-ok title="Mở hoá đơn này" onClick={() => onOpen(n.id!)}>{n.label}</button> : n.label}{dangXem && <span className="muted"> · đang xem</span>}</>; } },
            { key: 'date', header: 'Ngày', value: (n) => (n.date ? dmy(n.date) : '') },
            { key: 'tthai', header: <span title="Tình trạng trên cổng thuế lúc nhận">Trên cổng thuế</span>, title: 'Trên cổng thuế', noSort: true, render: (n) => { const s = n.tthai != null ? GDT_STATUS[n.tthai] : undefined; return n.thieu ? <span className="badge badge-bad" title="Hoá đơn gốc ghi trong XML nhưng chưa có trên phần mềm: kiểm tra tool tải hoá đơn / cầu nối">Chưa có trên phần mềm</span>
              : s ? <span className={`badge ${s.warn ? 'badge-warn' : 'badge-gray'}`}>{s.label}</span> : n.status === 'cancelled' ? <span className="badge badge-gray">Đã huỷ trên phần mềm</span> : ''; } },
            { key: 'choNut', header: <span title="Hoá đơn này thay thế / điều chỉnh cho hoá đơn nào">Liên quan</span>, title: 'Liên quan', value: (n) => (n.choNut ? `${n.quanHe === 'dieu_chinh' ? 'Điều chỉnh cho' : 'Thay thế cho'} ${nhan(n.choNut)}` : 'Hoá đơn gốc'), render: (n) => (n.choNut ? `${n.quanHe === 'dieu_chinh' ? 'Điều chỉnh cho' : 'Thay thế cho'} ${nhan(n.choNut)}` : <span className="muted">Hoá đơn gốc</span>) },
            // [2026-12-17 01:40 AM Nguyễn Văn Thủy] DIEUCHINH — cột Phiếu nhập mua: hoá đơn nào đã vào phiếu nào, phiếu đang / đã được điều chỉnh (đóng góp)
            { key: 'phieu', header: <span title="Phiếu nhập mua mang hoá đơn này. Hoá đơn thay thế mà hoá đơn gốc đã có phiếu: lập điều chỉnh phiếu đó (nút Lập chứng từ ở chi tiết hoá đơn)">Phiếu nhập mua</span>, title: 'Phiếu nhập mua',
              value: (n) => (n.phieu ?? []).map((x) => x.docNo).join(', '),
              render: (n) => (n.phieu?.length ? <>{n.phieu.map((x) => <div key={x.id}><button type="button" className="hd-so-link mono" data-view-ok title="Mở phiếu nhập mua" onClick={() => nav(`/mua-hang/tong-hop?loai=receipt&mo=${x.id}`)}>{x.docNo || '(nháp)'}</button>{' '}<span className={`badge ${TT_PHIEU[x.trangThai]?.cls ?? 'badge-gray'}`}>{TT_PHIEU[x.trangThai]?.ten ?? x.trangThai}</span></div>)}</>
                : n.thieu ? '' : <span className="muted">Chưa có phiếu</span>) },
            { key: 'total', header: 'Tổng thanh toán', className: 'num', value: (n) => n.total ?? 0, render: (n) => (n.total != null ? num(n.total) : '') },
            { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (n) => n.id && n.id !== id && <button type="button" className="btn btn-xs" data-view-ok onClick={() => onOpen(n.id!)}>Mở</button> },
          ]} />
          </>
        )}
      </div>
    </Modal>
  );
}
