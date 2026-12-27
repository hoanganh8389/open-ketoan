// [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — thẻ Lịch sử điều chỉnh của chứng từ mua: phiếu gốc → các phiếu điều chỉnh → phiếu cuối (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { BangNho } from '@/components/khung';
import { purchaseApi, vnd, type DongLichSuDc, type StoredDoc } from '../du-lieu';
import { dateTime } from '@/lib/format';

const TEN: Record<DongLichSuDc['trangThai'], [string, string]> = {
  draft: ['Nháp', 'badge-gray'], pending_approval: ['Chờ duyệt', 'badge-warn'], approved: ['Đã ghi sổ', 'badge-ok'],
  adjusting: ['Đang điều chỉnh', 'badge-warn'], adjusted: ['Đã được điều chỉnh', 'badge-warn'], cancelled: ['Đã huỷ', 'badge-gray'],
};
const dmy = (s: string) => s.slice(0, 10).split('-').reverse().join('/');

/** Bảng chuỗi điều chỉnh; bấm số phiếu mở phiếu đó. */
export function LichSuDieuChinh({ id, onOpen }: { id: string; onOpen?: (d: StoredDoc) => void }) {
  const q = useQuery({ queryKey: ['mh-lich-su-dieu-chinh', id], queryFn: () => purchaseApi.lichSuDieuChinh(id) });
  if (q.isLoading) return <div className="muted">Đang tải…</div>;
  if (q.error) return <div className="mh-bad">{String((q.error as Error).message)}</div>;
  const rows = q.data?.rows ?? [];
  const goc = rows.find((r) => r.id === q.data?.rootId);
  const cuoi = [...rows].reverse().find((r) => r.trangThai !== 'cancelled') ?? rows[rows.length - 1];
  const mo = async (rid: string) => { if (onOpen && rid !== id) onOpen((await purchaseApi.get(rid)).doc); };
  return (
    <div>
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
        {rows.length <= 1 ? 'Chứng từ chưa điều chỉnh lần nào.' : <>Phiếu gốc <b>{goc?.docNo}</b> · {rows.length - 1} lần điều chỉnh · phiếu cuối <b>{cuoi?.docNo}</b>. Phiếu bị điều chỉnh đã đảo bút toán (số âm, xem ở Hạch toán / sổ chi tiết).</>}
      </div>
      <BangNho
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: 'stt', header: '#', value: (r) => rows.indexOf(r) + 1 },
          { key: 'docNo', header: 'Số chứng từ', className: 'mono', value: (r) => r.docNo,
            render: (r) => <>{r.id === id ? <b>{r.docNo}</b> : <button type="button" className="lk" title="Mở phiếu" onClick={() => void mo(r.id)}>{r.docNo}</button>}
              {r.id === q.data?.rootId && <span className="badge badge-gray" style={{ marginLeft: 4 }}>Gốc</span>}{r.id === cuoi?.id && rows.length > 1 && <span className="badge badge-info" style={{ marginLeft: 4 }}>Cuối</span>}{r.id === id && <span className="muted" style={{ marginLeft: 4 }}>(đang xem)</span>}</> },
          { key: 'truoc', header: 'Điều chỉnh cho', className: 'mono', value: (r) => r.truoc?.docNo ?? '', render: (r) => r.truoc?.docNo ?? <span className="muted">—</span> },
          { key: 'docDate', header: 'Ngày hạch toán', value: (r) => r.docDate, render: (r) => dmy(r.docDate) },
          { key: 'tt', header: 'Trạng thái', value: (r) => TEN[r.trangThai][0], render: (r) => <span className={`badge ${TEN[r.trangThai][1]}`} title={r.huy ? `${r.huy.reason} — ${r.huy.by}` : undefined}>{TEN[r.trangThai][0]}</span> },
          { key: 'total', header: 'Tổng tiền', type: 'money', value: (r) => r.total, render: (r) => vnd(r.total) },
          { key: 'reason', header: 'Lý do điều chỉnh', value: (r) => r.reason ?? '', render: (r) => r.reason ?? <span className="muted">—</span> },
          { key: 'by', header: 'Người lập', value: (r) => r.createdByName, render: (r) => <>{r.createdByName}<br /><small className="muted">{dateTime(r.createdAt)}</small></> },
          { key: 'post', header: 'Ghi sổ', value: (r) => r.approvedAt ?? '', render: (r) => (r.approvedAt ? <>{r.approvedBy}<br /><small className="muted">{dateTime(r.approvedAt)}</small></> : <span className="muted">—</span>) },
        ]}
      />
    </div>
  );
}

/** Số phiếu bấm được: tải phiếu rồi mở cạnh phiếu đang xem (không có onOpen thì chỉ hiện số). */
export function MoPhieuMua({ id, docNo, onOpen }: { id: string; docNo: string; onOpen?: (d: StoredDoc) => void }) {
  if (!onOpen || !id) return <b className="mono">{docNo}</b>;
  return <button type="button" className="lk mono" title={`Mở phiếu ${docNo}`} onClick={() => void purchaseApi.get(id).then((r) => onOpen(r.doc))}>{docNo}</button>;
}

/**
 * Luồng hoá đơn qua các lần điều chỉnh (thẻ Hoá đơn): mỗi phiếu trong chuỗi — hoá đơn, số tệp đính kèm, trạng thái; bấm mở phiếu (tham khảo).
 * Phiếu chưa điều chỉnh lần nào thì không hiện. Sửa hoá đơn của phiếu đã ghi sổ: Lập điều chỉnh rồi chọn / điền hoá đơn mới.
 */
export function LuongHoaDon({ id, onOpen }: { id: string; onOpen?: (d: StoredDoc) => void }) {
  const q = useQuery({ queryKey: ['mh-lich-su-dieu-chinh', id], queryFn: () => purchaseApi.lichSuDieuChinh(id) });
  const rows = q.data?.rows ?? [];
  if (rows.length <= 1) return null;
  const hd = (h: DongLichSuDc['hoaDon'][number]) => `${h.serial ? `${h.serial}-` : ''}${h.no}${h.date ? ` (${dmy(h.date)})` : ''}`;
  return (
    <div className="mh-panel" style={{ marginTop: 8 }}>
      <b>Hoá đơn qua các lần điều chỉnh</b> <span className="muted" style={{ fontSize: 12 }}>— tham khảo; sổ theo phiếu cuối đã ghi sổ</span>
      <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {rows.map((r) => <li key={r.id} style={{ marginBottom: 4 }}>
          {r.id === id ? <b className="mono">{r.docNo}</b> : <MoPhieuMua id={r.id} docNo={r.docNo} onOpen={onOpen} />}
          {r.id === q.data?.rootId && <span className="badge badge-gray" style={{ marginLeft: 4 }}>Gốc</span>}
          {' '}<span className={`badge ${TEN[r.trangThai][1]}`}>{TEN[r.trangThai][0]}</span>
          <span className="muted"> · hạch toán {dmy(r.docDate)}{r.truoc ? ` · điều chỉnh cho ${r.truoc.docNo}` : ''}{r.reason ? ` · ${r.reason}` : ''}</span>
          <div>Hoá đơn: {r.hoaDon.length ? r.hoaDon.map((h, i) => <span key={i} className="mono" title={h.note}>{i ? ', ' : ''}{hd(h)}{h.note ? <span className="muted"> ({h.note})</span> : null}</span>) : <span className="muted">chưa có</span>}
            <span className="muted"> · {r.soTep} tệp đính kèm</span></div>
        </li>)}
      </ol>
    </div>
  );
}
