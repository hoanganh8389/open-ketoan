// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước C — CHI PHÍ MUA HÀNG của phiếu nhập (cước vận chuyển, bốc xếp…), ba lối như mẫu, cùng một loại chứng từ
//   "Mua dịch vụ ☑ Là chi phí mua hàng" (không thêm loại mới):
//   - hoá đơn chi phí về cùng lúc / về sau: "+ Thêm chi phí mua hàng" → Mua dịch vụ điền sẵn phiếu nhập này (NCC dịch vụ đổi được, vd nhà xe);
//   - hoá đơn chi phí về trước (đã lập chứng từ chi phí, chưa chọn phiếu nhập): "Gắn" vào phiếu nhập này rồi mở chứng từ đó để duyệt (đóng góp)
import { useState } from 'react';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { errorText } from '@/lib/api';
import { ErrorBox } from '@/components/ui';
import { useQueryClient } from '@tanstack/react-query';
import { STATUS_LABEL, purchaseApi, useNames, vnd, type StoredDoc } from '../du-lieu';
import { dmy, statusBadge } from '../chung';
import { dongDichVuMoi } from './DongDichVu';

export const chiPhiCuaPhieu = (docs: StoredDoc[], id: string) => docs.filter((d) => d.kind === 'cost' && d.purchaseCost && d.status !== 'cancelled' && (d.refIds ?? []).includes(id));

export function ChiPhiMuaHang({ phieu, docs, onOpen }: { phieu: PDoc; docs: StoredDoc[]; onOpen?: (d: PDoc) => void }) {
  const names = useNames();
  const qc = useQueryClient();
  const onDoi = () => void qc.invalidateQueries({ queryKey: ['mua-hang'] });
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState('');
  const moi = phieu.id.startsWith('new-');
  const da = moi ? [] : chiPhiCuaPhieu(docs, phieu.id);
  const cho = docs.filter((d) => d.kind === 'cost' && d.purchaseCost && d.status !== 'cancelled' && d.status !== 'approved' && !(d.refIds ?? []).length);
  const them = () => onOpen?.({
    id: `new-${Date.now()}`, kind: 'cost', status: 'draft', docNo: '', docDate: phieu.docDate, branchCode: phieu.branchCode, partnerCode: phieu.partnerCode,
    priceIncludesVat: false, purchaseCost: true, refIds: [phieu.id], lines: [{ ...dongDichVuMoi('dv1'), name: 'Cước vận chuyển' }],
  });
  const gan = async (d: StoredDoc) => {
    setDang(d.id); setLoi('');
    try { const luu = await purchaseApi.save({ ...d, refIds: [phieu.id] }); onDoi(); onOpen?.(luu); } catch (e) { setLoi(errorText(e)); } finally { setDang(''); }
  };
  const tong = da.reduce((s, d) => s + (d.amount ?? 0), 0);
  return (
    <div className="mh-panel">
      {loi && <ErrorBox error={loi} />}
      {moi ? <div className="muted">Ghi phiếu nhập trước, rồi thêm chi phí mua hàng.</div> : <>
        <table className="mh-mini">
          <thead><tr><th>Chứng từ</th><th>Ngày</th><th>Nhà cung cấp dịch vụ</th><th className="num">Tiền chưa thuế</th><th>Tình trạng</th></tr></thead>
          <tbody>
            {da.map((d) => <tr key={d.id}>
              <td>{onOpen ? <button type="button" className="ct-link mono" data-view-ok onClick={() => onOpen(d)}>{d.docNo || '(nháp)'}</button> : d.docNo}</td>
              <td>{dmy(d.docDate)}</td><td>{names.partnerName(d.partnerCode)}</td><td className="num">{vnd(d.amount ?? 0)}</td>
              <td><span className={`badge ${statusBadge(d.status)}`}>{STATUS_LABEL[d.status]}</span>{(d.refIds ?? []).length > 1 && <span className="muted"> · chia {(d.refIds ?? []).length} phiếu</span>}</td>
            </tr>)}
            {!da.length && <tr><td colSpan={5} className="muted">Chưa có chi phí mua hàng.</td></tr>}
          </tbody>
          {da.length > 0 && <tfoot><tr><td colSpan={3}>Cộng</td><td className="num"><b>{vnd(tong)}</b></td><td /></tr></tfoot>}
        </table>
        {onOpen && <button type="button" className="btn btn-sm" data-view-ok style={{ marginTop: 6 }} onClick={them} title="Lập Mua dịch vụ ☑ Là chi phí mua hàng, phân bổ vào phiếu nhập này">+ Thêm chi phí mua hàng</button>}
        {cho.length > 0 && onOpen && <>
          <h4 style={{ marginTop: 12 }}>Chứng từ chi phí chưa chọn phiếu nhập</h4>
          <table className="mh-mini">
            <thead><tr><th>Chứng từ</th><th>Ngày</th><th>Nhà cung cấp dịch vụ</th><th className="num">Tiền chưa thuế</th><th /></tr></thead>
            <tbody>{cho.map((d) => <tr key={d.id}>
              <td className="mono">{d.docNo || '(nháp)'}</td><td>{dmy(d.docDate)}</td><td>{names.partnerName(d.partnerCode)}</td><td className="num">{vnd(d.amount ?? 0)}</td>
              <td><button type="button" className="btn btn-xs" data-view-ok disabled={Boolean(dang)} title={dang ? 'Đang gắn…' : 'Phân bổ chi phí này vào phiếu nhập — mở chứng từ để duyệt'} onClick={() => void gan(d)}>Gắn vào phiếu này</button></td>
            </tr>)}</tbody>
          </table>
        </>}
      </>}
    </div>
  );
}
