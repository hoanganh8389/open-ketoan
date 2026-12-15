// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước D — NHẬN HOÁ ĐƠN (hàng về trước, hoá đơn về sau) ngay ở hoá đơn đầu vào: chọn các phiếu nhập cùng NCC
//   chưa có hoá đơn → gắn hoá đơn. Phiếu đã ghi sổ thì phần mềm lập phiên bản điều chỉnh, thêm hoá đơn, duyệt lại (sổ chứng từ có phiên bản) (đóng góp)
/**
 * Một hoá đơn có thể của nhiều phiếu nhập (NCC giao nhiều lần, xuất một hoá đơn). Gợi ý: phiếu có tổng tiền gần tổng hoá đơn nhất lên đầu, khớp tiền thì tích sẵn.
 */
import { useMemo, useState } from 'react';
import { invoicesOf } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { P, STATUS_LABEL, useMuaHang, vnd, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';

/** Phiếu nhập của NCC còn chờ hoá đơn (không phải hàng không có hoá đơn). */
export const phieuChoHoaDon = (docs: StoredDoc[], ncc: string) =>
  docs.filter((d) => d.kind === 'receipt' && d.status !== 'cancelled' && d.partnerCode === ncc && !invoicesOf(d).length && d.invoicePlan?.mode !== 'none' && d.invoicePlan?.mode !== 'list');

export function NhanHoaDon({ inv, onClose, onSaved }: { inv: { id: string; no: string; series?: string; date: string; partnerCode: string; total: number }; onClose: () => void; onSaved: () => void }) {
  const mh = useMuaHang();
  const ds = useMemo(() => phieuChoHoaDon(mh.data?.docs ?? [], inv.partnerCode).sort((a, b) => Math.abs(a.totals.total - inv.total) - Math.abs(b.totals.total - inv.total)), [mh.data, inv]);
  const [chon, setChon] = useState<string[] | null>(null);
  const khop = (d: StoredDoc) => Math.abs(d.totals.total - inv.total) <= Math.max(1000, inv.total * 0.005);
  const daChon = chon ?? ds.filter(khop).slice(0, 1).map((d) => d.id);
  const tong = ds.filter((d) => daChon.includes(d.id)).reduce((s, d) => s + d.totals.total, 0);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const so = inv.no.replace(/^0+(?=\d)/, '');
  const ghi = async () => {
    const ghiSo = ds.filter((d) => daChon.includes(d.id) && d.status === 'approved');
    if (ghiSo.length && !window.confirm(`${ghiSo.map((d) => d.docNo).join(', ')} đã ghi sổ: phần mềm lập phiên bản điều chỉnh, thêm hoá đơn ${so} và ghi sổ lại. Tiếp tục?`)) return;
    setDang(true); setLoi('');
    try {
      for (const id of daChon) await api.post(`${P}/documents/${id}/attach-invoice`, { invoiceId: inv.id });
      await mh.refresh(); onSaved(); onClose();
    } catch (e) { setLoi(errorText(e)); await mh.refresh(); } finally { setDang(false); }
  };
  return (
    <Modal small title="Nhận hoá đơn" onClose={onClose} helpKey="mua-hang-hoa-don-ncc" footer={<>
      <button className="btn btn-primary" disabled={dang || !daChon.length} title={!daChon.length ? 'Chọn ít nhất một phiếu nhập' : dang ? 'Đang ghi…' : undefined} onClick={() => void ghi()}>{dang ? 'Đang ghi…' : 'Nhận hoá đơn'}</button>
      <button className="btn" onClick={onClose}>Huỷ</button>
    </>}>
      <div className="full tc-lap">
        <div className="muted">HĐ {inv.series ? `${inv.series}-` : ''}{so} · {dmy(inv.date)} · <b>{vnd(inv.total)}</b></div>
        {loi && <ErrorBox error={loi} />}
        {mh.isLoading ? <Loading /> : !ds.length ? <div className="muted">Nhà cung cấp không có phiếu nhập nào đang chờ hoá đơn.</div> : <>
          <table className="mh-mini">
            <thead><tr><th style={{ width: 28 }} /><th>Phiếu nhập</th><th>Ngày</th><th>Tình trạng</th><th className="num">Tổng tiền</th></tr></thead>
            <tbody>{ds.map((d) => (
              <tr key={d.id} className={khop(d) ? 'mh-row-ok' : ''}>
                <td><input type="checkbox" aria-label={`Chọn ${d.docNo}`} checked={daChon.includes(d.id)} onChange={(e) => setChon(e.target.checked ? [...daChon, d.id] : daChon.filter((x) => x !== d.id))} /></td>
                <td className="mono">{d.docNo || '(nháp)'}</td><td>{dmy(d.docDate)}</td><td>{STATUS_LABEL[d.status]}</td><td className="num">{vnd(d.totals.total)}</td>
              </tr>))}</tbody>
          </table>
          <div className={Math.abs(tong - inv.total) <= Math.max(1000, inv.total * 0.005) ? 'mh-ok' : 'muted'}>Đã chọn {vnd(tong)} / hoá đơn {vnd(inv.total)}</div>
        </>}
      </div>
    </Modal>
  );
}
