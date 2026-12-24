// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước C — CHI PHÍ MUA HÀNG của phiếu nhập (cước vận chuyển, bốc xếp…), ba lối như mẫu, cùng một loại chứng từ
//   "Mua dịch vụ ☑ Là chi phí mua hàng" (không thêm loại mới):
//   - hoá đơn chi phí về cùng lúc / về sau: "+ Thêm chi phí mua hàng" → Mua dịch vụ điền sẵn phiếu nhập này (NCC dịch vụ đổi được, vd nhà xe);
//   - hoá đơn chi phí về trước (đã lập chứng từ chi phí, chưa chọn phiếu nhập): "Gắn" vào phiếu nhập này rồi mở chứng từ đó để duyệt (đóng góp)
import { useState } from 'react';
import { phieuDieuChinh } from '../du-lieu/nhan-ban';
import { computeDoc, type PDoc } from '@bizcity/mua-hang-domain';
import { NganTruot } from '@/components/NganTruot';
import { NgayInput } from '@/components/NgayInput';
import { errorText } from '@/lib/api';
import { ErrorBox } from '@/components/ui';
import { useQueryClient } from '@tanstack/react-query';
import { STATUS_LABEL, purchaseApi, useNames, vnd, type StoredDoc } from '../du-lieu';
import { dmy, statusBadge } from '../chung';
import { dongDichVuMoi } from './DongDichVu';
import { chiPhiMuaTheoPhieu, pbCua, tienChiPhi } from '../du-lieu/chi-phi-mua';
import { KhongDuLieu } from '@/components/KhongDuLieu';

export const chiPhiCuaPhieu = (docs: StoredDoc[], id: string) => docs.filter((d) => d.status !== 'cancelled' && pbCua(d).includes(id));

// [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu nhập chưa ghi vẫn thêm chi phí được: bấm là tự lưu nháp phiếu nhập (luuTruoc) rồi làm tiếp (đóng góp)
export function ChiPhiMuaHang({ phieu, docs, onOpen, luuTruoc, mdChiPhi = [] }: { phieu: PDoc; docs: StoredDoc[]; onOpen?: (d: PDoc) => void; luuTruoc?: () => Promise<PDoc | null>; /** Mã mục đích "Mua dịch vụ, chi phí" (không qua kho, không theo dõi thẻ). */ mdChiPhi?: string[] }) {
  const names = useNames();
  const qc = useQueryClient();
  const onDoi = () => void qc.invalidateQueries({ queryKey: ['mua-hang'] });
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState('');
  const moi = phieu.id.startsWith('new-');
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chỉ phân bổ chi phí vào phiếu nhập ĐÃ GHI SỔ (ghi sổ xong dòng Z đã tách bill riêng, biết đúng phiếu nhận chi phí) (đóng góp)
  const daGhi = phieu.status === 'approved';
  const chuaGhi = 'Ghi sổ phiếu nhập trước (dòng Z tách thành phiếu riêng) rồi mới chọn / lập chứng từ chi phí';
  const da = moi ? [] : chiPhiCuaPhieu(docs, phieu.id);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — từ phiếu nhập: chỉ chứng từ chi phí CHƯA phân bổ cho phiếu nào; chọn là tính trọn cho phiếu này. Chia nhiều phiếu thì làm ở chính chứng từ chi phí (đóng góp)
  const cho = docs.filter((d) => d.kind === 'receipt' && d.id !== phieu.id && Boolean(d.purposeCode) && mdChiPhi.includes(d.purposeCode!) && d.status !== 'cancelled' && !(d.phanBoVao ?? []).length);
  // [2026-12-14 11:40 AM Nguyễn Văn Thủy] UXMH — hộp chọn hiện cả chứng từ chi phí chưa ghi sổ (cột Tình trạng) nhưng chỉ tích được chứng từ đã ghi sổ (đóng góp)
  const choGhi = cho.filter((d) => d.status === 'approved');
  /** Phiếu nhập đã có id thật (chưa có thì lưu nháp trước). */
  const coPhieu = async (): Promise<PDoc | null> => (moi ? (luuTruoc ? luuTruoc() : null) : phieu);
  const them = async () => { const p = await coPhieu(); if (!p) return; onOpen?.({
    id: `new-${Date.now()}`, kind: 'receipt', status: 'draft', docNo: '', docDate: p.docDate, branchCode: p.branchCode, partnerCode: p.partnerCode,
    priceIncludesVat: false, purposeCode: mdChiPhi[0], phanBoVao: [p.id], lines: [{ ...dongDichVuMoi('dv1'), name: 'Cước vận chuyển' }],
  }); };
  const tong = da.reduce((s, d) => s + tienChiPhi(d), 0);
  const pb = moi ? new Map<string, number>() : chiPhiMuaTheoPhieu(docs).get(phieu.id)?.nguon ?? new Map<string, number>();
  const tongNay = da.reduce((s, d) => s + (pb.get(d.id) ?? 0), 0);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chọn chứng từ chi phí (lọc NCC, kỳ; tích nhiều) và xem phân bổ chi phí xuống dòng trong ngăn trượt (đóng góp)
  const [chon, setChon] = useState(false);
  const [xemPb, setXemPb] = useState(false);
  const [tich, setTich] = useState<string[]>([]);
  const [locNcc, setLocNcc] = useState('');
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const kq = locNcc.trim().toLowerCase();
  const locCho = cho.filter((d) => (!kq || d.partnerCode.toLowerCase().includes(kq) || names.partnerName(d.partnerCode).toLowerCase().includes(kq)) && (!tu || d.docDate >= tu) && (!den || d.docDate <= den));
  const cpDong = moi ? new Map<string, number>() : chiPhiMuaTheoPhieu(docs).get(phieu.id)?.dong ?? new Map<string, number>();
  const dongPb = (() => { try { return computeDoc(phieu, []).lines; } catch { /* nuot-loi: phiếu thiếu ĐVT làm bộ tính vỡ — tính thô SL × giá để vẫn phân bổ được */ return (phieu.lines ?? []).map((l) => ({ ...l, beforeTax: Math.round((Number(l.qty) || 0) * (Number(l.price) || 0)) })); } })().filter((l) => l.sku && l.lineType !== 'gift_consumer');
  const ganNhieu = async () => {
    setDang('*'); setLoi('');
    try {
      const p = await coPhieu(); if (!p) return;
      for (const id of tich) {
        const d = cho.find((x) => x.id === id); if (!d) continue;
        // Chứng từ chi phí đã ghi sổ (vào TK chi phí): không bỏ ghi sổ — lập phiếu điều chỉnh gắn phiếu nhập rồi ghi sổ (phiếu cũ đảo, Đã được điều chỉnh);
        // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — chi phí chuyển vào giá nhập theo phiếu điều chỉnh (đóng góp)
        if (d.status === 'approved') {
          if (p.status !== 'approved') throw new Error(`Chứng từ ${d.docNo} đã ghi sổ — ghi sổ phiếu nhập hàng này trước rồi chọn, để chi phí chuyển vào giá nhập`);
          const dc = phieuDieuChinh(d);
          const s = await purchaseApi.save({ ...dc, adjustOf: { ...dc.adjustOf, reason: `Phân bổ vào phiếu nhập ${p.docNo}` }, phanBoVao: [p.id], phanBoTay: undefined } as PDoc);
          await purchaseApi.approve(s.id);
        } else await purchaseApi.save({ ...d, phanBoVao: [p.id], phanBoTay: undefined });
      }
      onDoi(); setChon(false);
    }
    catch (e) { setLoi(errorText(e)); } finally { setDang(''); }
  };
  return (
    <div className="mh-panel">
      {loi && <ErrorBox error={loi} />}
      {<>
        {onOpen && <div className="row cp-nut" style={{ gap: 16, marginBottom: 8 }}>
          <button type="button" className="ct-link" data-view-ok disabled={!daGhi} title={daGhi ? 'Chọn chứng từ mua dịch vụ, chi phí đã ghi sổ, chưa phân bổ — tính trọn cho phiếu này' : chuaGhi} onClick={() => { setTich([]); setChon(true); }}>Chọn chứng từ chi phí{choGhi.length ? ` (${choGhi.length})` : ''}</button>
          <button type="button" className="ct-link" data-view-ok disabled={!da.length} title={da.length ? 'Xem chi phí đã chia xuống từng dòng hàng' : 'Chưa có chứng từ chi phí nào gắn vào phiếu — bấm Chọn chứng từ chi phí hoặc + Lập chứng từ chi phí'} onClick={() => setXemPb(true)}>Phân bổ chi phí mua hàng</button>
          <button type="button" className="ct-link" data-view-ok disabled={!daGhi} onClick={() => void them()} title={!daGhi ? chuaGhi : moi ? 'Lưu nháp phiếu nhập rồi lập chứng từ mua dịch vụ, chi phí phân bổ vào phiếu này' : 'Lập chứng từ mua dịch vụ, chi phí phân bổ vào phiếu này'}>+ Lập chứng từ chi phí</button>
        </div>}
        {onOpen && !daGhi && <div className="cp-canh" role="note">⚠ Phiếu nhập chưa ghi sổ — bấm <b>Ghi sổ</b> phiếu nhập này trước (dòng Z tách thành phiếu riêng), rồi quay lại thẻ Chi phí để chọn hoặc lập chứng từ chi phí.</div>}
        {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ Chi phí theo bố cục chuẩn: ngày hạch toán, ngày chứng từ, số, NCC, tổng chi phí, luỹ kế đã phân bổ, phân bổ lần này (đóng góp) */}
        <table className="mh-mini cp-bang">
          <thead><tr><th>Ngày hạch toán</th><th>Ngày chứng từ</th><th>Số chứng từ</th><th>Nhà cung cấp</th><th className="num">Tổng chi phí</th><th className="num" title="Phần chứng từ chi phí này đã phân bổ cho các phiếu nhập khác">Lũy kế đã phân bổ</th><th className="num" title="Phần phân bổ vào phiếu nhập này">Phân bổ lần này</th><th>Tình trạng</th></tr></thead>
          <tbody>
            {da.map((d) => { const nay = pb.get(d.id) ?? 0; return <tr key={d.id}>
              <td>{dmy(d.docDate)}</td><td>{dmy(d.ngayChungTu ?? d.docDate)}</td>
              <td>{onOpen ? <button type="button" className="ct-link mono" data-view-ok onClick={() => onOpen(d)}>{d.docNo || '(nháp)'}</button> : d.docNo}</td>
              <td>{names.partnerName(d.partnerCode)}</td><td className="num">{vnd(tienChiPhi(d))}</td>{/* [2026-12-23 02:10 PM Nguyễn Văn Thủy] LOI-HDSD-#9 — chứng từ chi phí nháp chưa phân bổ (chưa vào sổ) (đóng góp) */}
              <td className="num">{vnd(d.status === 'approved' ? Math.max(0, tienChiPhi(d) - nay) : 0)}</td><td className="num"><b>{vnd(nay)}</b></td>
              <td><span className={`badge ${statusBadge(d.status)}`}>{STATUS_LABEL[d.status]}</span>{pbCua(d).length > 1 && <span className="muted"> · chia {pbCua(d).length} phiếu</span>}</td>
            </tr>; })}
            {!da.length && <tr><td colSpan={8}><KhongDuLieu /></td></tr>}
          </tbody>
          {da.length > 0 && <tfoot><tr><td colSpan={4}>Tổng</td><td className="num"><b>{vnd(tong)}</b></td><td /><td className="num"><b>{vnd(tongNay)}</b></td><td /></tr></tfoot>}
        </table>
        {chon && <NganTruot title="Chọn chứng từ chi phí" onClose={() => setChon(false)} help="Chứng từ mua dịch vụ, chi phí chưa phân bổ vào phiếu nhập nào. Chỉ chọn được chứng từ đã ghi sổ (chứng từ nháp: mở ghi sổ trước). Tích rồi Đồng ý để phân bổ trọn vào giá nhập của phiếu này"
          footer={<><button type="button" className="btn" onClick={() => setChon(false)}>Hủy</button><button type="button" className="btn btn-primary" disabled={!tich.length || Boolean(dang)} title={dang ? 'Đang gắn chứng từ…' : !tich.length ? 'Tích ít nhất một chứng từ chi phí ở bảng trên' : 'Gắn các chứng từ đã tích vào phiếu nhập này'} onClick={() => void ganNhieu()}>Đồng ý</button></>}>
          <div className="row" style={{ gap: 12, alignItems: 'flex-end', marginBottom: 10 }}>
            <div className="field" style={{ width: 280 }}><label>Nhà cung cấp</label><input className="input" value={locNcc} placeholder="Mã / tên nhà cung cấp" onChange={(e) => setLocNcc(e.target.value)} /></div>
            <div className="field"><label>Từ ngày</label><NgayInput className="input" value={tu} onValueChange={setTu} /></div>
            <div className="field"><label>Đến ngày</label><NgayInput className="input" value={den} onValueChange={setDen} /></div>
          </div>
          <table className="mh-mini cp-bang">
            <thead><tr><th style={{ width: 32 }}><input type="checkbox" checked={locCho.some((d) => d.status === 'approved') && tich.length === locCho.filter((d) => d.status === 'approved').length} onChange={(e) => setTich(e.target.checked ? locCho.filter((d) => d.status === 'approved').map((d) => d.id) : [])} title="Tích mọi chứng từ đã ghi sổ" /></th><th>Ngày hạch toán</th><th>Số chứng từ</th><th>Nhà cung cấp</th><th>Diễn giải</th><th className="num">Tổng chi phí</th><th>Tình trạng</th></tr></thead>
            <tbody>
              {locCho.map((d) => <tr key={d.id}>
                <td><input type="checkbox" disabled={d.status !== 'approved'} title={d.status === 'approved' ? 'Chọn chứng từ này' : 'Chứng từ chưa ghi sổ — mở chứng từ, bấm Ghi sổ rồi mới chọn được'} checked={tich.includes(d.id)} onChange={() => setTich(tich.includes(d.id) ? tich.filter((x) => x !== d.id) : [...tich, d.id])} /></td>
                <td>{dmy(d.docDate)}</td><td className="mono">{d.docNo || '(nháp)'}</td><td>{names.partnerName(d.partnerCode)}</td><td>{d.note ?? ''}</td><td className="num">{vnd(tienChiPhi(d))}</td><td><span className={`badge ${statusBadge(d.status)}`}>{STATUS_LABEL[d.status]}</span></td>
              </tr>)}
              {!locCho.length && <tr><td colSpan={7}><KhongDuLieu /></td></tr>}
            </tbody>
          </table>
          {onOpen && <button type="button" className="ct-link" style={{ marginTop: 8 }} onClick={() => { setChon(false); void them(); }}>+ Lập chứng từ chi phí</button>}
        </NganTruot>}
        {xemPb && <NganTruot title="Phân bổ chi phí mua hàng" onClose={() => setXemPb(false)} help="Chi phí của từng chứng từ chi phí rải xuống dòng hàng theo tiêu thức của chứng từ đó (giá trị hoặc số lượng). Đổi tiêu thức ở chứng từ chi phí"
          footer={<button type="button" className="btn btn-primary" onClick={() => setXemPb(false)}>Đóng</button>}>
          <div className="muted" style={{ marginBottom: 8 }}>{da.map((d) => `${d.docNo || '(nháp)'}: ${d.basis === 'qty' ? 'theo số lượng' : 'theo giá trị'}`).join(' · ')}</div>
          <table className="mh-mini cp-bang">
            <thead><tr><th>Mã hàng</th><th>Tên hàng</th><th className="num">Số lượng</th><th className="num">Thành tiền</th><th className="num">Tỷ lệ phân bổ (%)</th><th className="num">Chi phí mua hàng</th><th className="num">Giá trị nhập kho</th></tr></thead>
            <tbody>{dongPb.map((l) => <tr key={l.lineKey}>
              <td className="mono">{l.sku}</td><td>{l.name}</td><td className="num">{l.qty.toLocaleString('vi-VN')}</td><td className="num">{vnd(l.beforeTax)}</td>
              <td className="num">{tongNay ? ((100 * (cpDong.get(l.lineKey) ?? 0)) / tongNay).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : ''}</td>
              <td className="num">{vnd(cpDong.get(l.lineKey) ?? 0)}</td><td className="num">{vnd(l.beforeTax + (cpDong.get(l.lineKey) ?? 0))}</td>
            </tr>)}</tbody>
            <tfoot><tr><td colSpan={3}>Tổng</td><td className="num">{vnd(dongPb.reduce((t, l) => t + l.beforeTax, 0))}</td><td /><td className="num"><b>{vnd(tongNay)}</b></td><td className="num"><b>{vnd(dongPb.reduce((t, l) => t + l.beforeTax, 0) + tongNay)}</b></td></tr></tfoot>
          </table>
        </NganTruot>}
      </>}
    </div>
  );
}
