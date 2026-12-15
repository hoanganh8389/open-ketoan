/**
 * HOÁ ĐƠN THAY THẾ / ĐIỀU CHỈNH — băng cảnh báo ở MH22, hộp xử lý (chuỗi HĐ gốc → phiếu nhập → HĐ mới) và màn báo cáo MH40.
 * Xử lý = bỏ ghi sổ phiếu nhập đang giữ HĐ gốc (đảo bút toán + kho, phiếu về nháp), thay HĐ trong tab Hoá đơn của phiếu,
 * rồi mở phiếu để kế toán sửa dòng theo gợi ý — phần mềm KHÔNG tự sửa dòng. Ngày hạch toán giữ ngày cũ.
 */
// [2026-12-12 Nguyễn Văn Thủy] HDTT — hoá đơn thay thế / điều chỉnh: cảnh báo chưa xử lý, hộp chuỗi, một bấm mở phiếu cũ, màn MH40 (đóng góp)
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RECONCILE_LABEL, type ReconcileResult } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { vnd, STATUS_LABEL } from '../du-lieu';
import { dmy } from '../chung';
import { BangNho } from '@/components/khung';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: MH40 theo bố cục chung như MH11 (ThanhDanhSach: ô kỳ, ô Trạng thái) (đóng góp)
import { ThanhDanhSach, useBoLoc, type MucTrangThai } from '@/components/khung';

const P = '/api/v1/purchase';
type Phieu = { id: string; docNo: string; docDate: string; status: string };
export interface DongThayThe {
  id: string; label: string; date: string; total: number; partnerCode: string; quanHe: 'thay_the' | 'dieu_chinh';
  goc: { id: string | null; label: string; series: string; no: string; date: string; total: number | null };
  phieuGoc: Phieu[]; phieuMoi: Phieu[];
  trangThai: 'chua_xu_ly' | 'da_xu_ly' | 'chua_co_phieu' | 'chua_ro_goc';
}
const thayTheApi = {
  list: (q: { from?: string; to?: string } = {}) => api.get<DongThayThe[]>(`${P}/invoices/thay-the`, q),
  goiY: (id: string, receiptId: string) => api.get<ReconcileResult>(`${P}/invoices/${id}/goi-y-thay-doi`, { receiptId }),
  xuLy: (id: string, receiptId: string) => api.post<{ doc: { id: string } }>(`${P}/invoices/${id}/xu-ly-thay-the`, { receiptId }),
};

export const QUAN_HE: Record<DongThayThe['quanHe'], { ten: string; mau: string; goi: string }> = {
  thay_the: { ten: 'Thay thế', mau: '#7c3aed', goi: 'Hoá đơn mới thay toàn bộ hoá đơn gốc: hoá đơn gốc bị bỏ khỏi phiếu, ghi hoá đơn mới' },
  dieu_chinh: { ten: 'Điều chỉnh', mau: '#ea580c', goi: 'Hoá đơn mới chỉ ghi phần tăng / giảm: phiếu giữ hoá đơn gốc và thêm hoá đơn điều chỉnh' },
};
export const TRANG_THAI_TT: Record<DongThayThe['trangThai'], { ten: string; cls: string; goi: string }> = {
  chua_xu_ly: { ten: 'Chưa xử lý', cls: 'badge-bad', goi: 'Hoá đơn gốc đã vào phiếu nhập, hoá đơn mới chưa vào phiếu nào' },
  da_xu_ly: { ten: 'Đã xử lý', cls: 'badge-ok', goi: 'Hoá đơn mới đã có trong phiếu nhập' },
  chua_co_phieu: { ten: 'HĐ gốc chưa lập phiếu', cls: 'badge-gray', goi: 'Hoá đơn gốc chưa vào phiếu nhập nào: lập chứng từ thẳng từ hoá đơn mới' },
  chua_ro_goc: { ten: 'Không thấy HĐ gốc', cls: 'badge-warn', goi: 'Chưa có hoá đơn gốc trong phần mềm: lấy hoá đơn gốc về trước' },
};

export function NhanQuanHe({ q }: { q: DongThayThe['quanHe'] }) {
  const x = QUAN_HE[q];
  return <span className="badge" title={x.goi} style={{ background: x.mau, color: '#fff' }}>{x.ten}</span>;
}

export function useHoaDonThayThe(ky?: { from?: string; to?: string }) {
  return useQuery({ queryKey: ['mua-hang', 'hd-thay-the', ky?.from ?? '', ky?.to ?? ''], queryFn: () => thayTheApi.list(ky ?? {}), staleTime: 30_000 });
}

/** Băng cảnh báo đầu MH22: còn N hoá đơn thay thế / điều chỉnh chưa xử lý. */
export function CanhBaoThayThe() {
  const q = useHoaDonThayThe();
  const [mo, setMo] = useState<DongThayThe | null>(null);
  const [xemHet, setXemHet] = useState(false);
  const chua = (q.data ?? []).filter((r) => r.trangThai === 'chua_xu_ly');
  if (!chua.length) return null;
  return (
    <div className="alert alert-warn" style={{ margin: '6px 0', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <b>{chua.length} hoá đơn thay thế / điều chỉnh chưa xử lý</b>
      {chua.slice(0, xemHet ? chua.length : 3).map((r) => (
        <button key={r.id} type="button" className="btn btn-xs" onClick={() => setMo(r)} title={`Hoá đơn gốc ${r.goc.label} — bấm để xem phiếu cần sửa`}>
          <NhanQuanHe q={r.quanHe} /> {r.label}
        </button>
      ))}
      {chua.length > 3 && !xemHet && <button type="button" className="btn-link" onClick={() => setXemHet(true)}>+{chua.length - 3} nữa</button>}
      <Link className="btn-link" to="/mua-hang/hoa-don-thay-the" style={{ marginLeft: 'auto' }}>Báo cáo MH40</Link>
      {mo && <XuLyThayThe dong={mo} onClose={() => setMo(null)} />}
    </div>
  );
}

const PhieuNho = ({ p }: { p: Phieu }) => (
  <span>{p.docNo} · <span title="Ngày hạch toán">{dmy(p.docDate)}</span> · <span className={`badge ${p.status === 'approved' ? 'badge-ok' : p.status === 'cancelled' ? 'badge-gray' : 'badge-info'}`}>{STATUS_LABEL[p.status as keyof typeof STATUS_LABEL] ?? p.status}</span></span>
);

/** Hộp xử lý: chuỗi hoá đơn, chọn phiếu, gợi ý thay đổi, nút Xử lý. */
export function XuLyThayThe({ dong, onClose }: { dong: DongThayThe; onClose: () => void }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [phieu, setPhieu] = useState(dong.phieuGoc[0]?.id ?? '');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const goiY = useQuery({ queryKey: ['mua-hang', 'goi-y-thay-doi', dong.id, phieu], enabled: Boolean(phieu), queryFn: () => thayTheApi.goiY(dong.id, phieu) });
  const chon = dong.phieuGoc.find((p) => p.id === phieu);
  const xuLy = async () => {
    if (!phieu) return;
    setDang(true); setLoi(null);
    try {
      await thayTheApi.xuLy(dong.id, phieu);
      await qc.invalidateQueries({ queryKey: ['mua-hang'] });
      nav(`/mua-hang/tong-hop?loai=receipt&mo=${phieu}`);
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };
  const lech = (goiY.data?.rows ?? []).filter((r) => !r.states.every((s) => s === 'khop'));
  const qh = QUAN_HE[dong.quanHe];
  return (
    <Modal title={<>Xử lý hoá đơn {qh.ten.toLowerCase()} <NhanQuanHe q={dong.quanHe} /></>} onClose={onClose} wide
      footer={<>
        {dong.trangThai === 'chua_xu_ly' && <button type="button" className="btn btn-primary" disabled={!phieu || dang} onClick={xuLy}
          title="Bỏ ghi sổ phiếu (đảo bút toán và kho), thay hoá đơn trong tab Hoá đơn, mở phiếu để sửa rồi Ghi sổ lại">{dang ? 'Đang xử lý…' : 'Xử lý và mở phiếu'}</button>}
        {dong.phieuMoi[0] && <button type="button" className="btn" onClick={() => nav(`/mua-hang/tong-hop?loai=receipt&mo=${dong.phieuMoi[0]!.id}`)}>Mở phiếu {dong.phieuMoi[0]!.docNo}</button>}
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </>}>
      <div className="full" style={{ minWidth: 0 }}>
      <ErrorBox error={loi} />
      {/* vf-ngoai-le: so sánh cố định hai dòng hoá đơn gốc / hoá đơn mới (không phải danh sách) — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */}
      <table className="table" style={{ marginBottom: 10, width: '100%' }}>
        <thead><tr><th style={{ width: 130 }}></th><th style={{ whiteSpace: 'nowrap' }}>Số hoá đơn</th><th>Ngày hoá đơn</th><th className="num">Tổng tiền</th><th>Phiếu nhập</th></tr></thead>
        <tbody>
          <tr><td><span className="badge badge-gray">Hoá đơn gốc</span></td><td>{dong.goc.label}</td><td>{dong.goc.date ? dmy(dong.goc.date) : ''}</td>
            <td className="num">{dong.goc.total == null ? '' : vnd(dong.goc.total)}</td>
            <td>{dong.phieuGoc.length ? dong.phieuGoc.map((p) => <div key={p.id}><PhieuNho p={p} /></div>) : <span className="muted">Chưa có phiếu</span>}</td></tr>
          <tr><td><NhanQuanHe q={dong.quanHe} /></td><td><b>{dong.label}</b></td><td>{dmy(dong.date)}</td><td className="num">{vnd(dong.total)}</td>
            <td>{dong.phieuMoi.length ? dong.phieuMoi.map((p) => <div key={p.id}><PhieuNho p={p} /></div>) : <span className={`badge ${TRANG_THAI_TT[dong.trangThai].cls}`} style={{ whiteSpace: 'nowrap' }}>{TRANG_THAI_TT[dong.trangThai].ten}</span>}</td></tr>
        </tbody>
      </table>
      {dong.trangThai === 'chua_xu_ly' && <>
        {dong.phieuGoc.length > 1 && <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>Phiếu cần sửa:
          {dong.phieuGoc.map((p) => <label key={p.id}><input type="radio" checked={phieu === p.id} onChange={() => setPhieu(p.id)} /> {p.docNo}</label>)}</div>}
        <div className="muted" style={{ marginBottom: 8 }}>
          Bấm <b>Xử lý</b>: phiếu {chon?.docNo} {chon?.status === 'approved' ? 'được bỏ ghi sổ (đảo bút toán, kho), ' : ''}
          {dong.quanHe === 'thay_the' ? `hoá đơn ${dong.goc.label} đổi thành ${dong.label}` : `thêm hoá đơn ${dong.label}`} trong tab Hoá đơn.
          Ngày hạch toán giữ {chon ? dmy(chon.docDate) : ''}. Sửa dòng theo gợi ý rồi Ghi sổ.
        </div>
        <b>Gợi ý thay đổi trên phiếu</b>
        {goiY.isLoading ? <Loading /> : goiY.error ? <ErrorBox error={errorText(goiY.error)} /> : (
          !lech.length && !(goiY.data?.unmatchedLines.length) ? <div className="muted">Dòng hàng khớp hoá đơn mới — chỉ cần thay hoá đơn.</div> : (
            <div>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={[
              ...lech.map((r) => ({ key: r.sku, hang: `${r.sku} ${r.name}`, slHd: r.invQty as number | null, slPhieu: r.rcptQty as number | null, giaHd: r.invPrice == null ? '' : vnd(r.invPrice), giaPhieu: r.rcptPrice == null ? '' : vnd(r.rcptPrice), chenh: r.invAmount - r.rcptAmount, goiY: r.states.filter((s) => s !== 'khop').map((s) => RECONCILE_LABEL[s]).join(', ') })),
              ...(goiY.data?.unmatchedLines ?? []).map((l) => ({ key: `u${l.lineNo}`, hang: `${l.nccSku} ${l.nccName}`, slHd: l.qty as number | null, slPhieu: null, giaHd: '', giaPhieu: '', chenh: l.amount, goiY: RECONCILE_LABEL.chua_nhan_dien })),
            ]} rowKey={(x) => x.key} columns={[
              { key: 'hang', header: 'Mặt hàng' },
              { key: 'slHd', header: <span title="Số lượng trên hoá đơn mới (ĐVT nhỏ nhất)">SL hoá đơn</span>, title: 'SL hoá đơn', className: 'num', render: (x) => x.slHd ?? '' },
              { key: 'slPhieu', header: <span title="Số lượng đang có trên phiếu">SL phiếu</span>, title: 'SL phiếu', className: 'num', render: (x) => x.slPhieu ?? '' },
              { key: 'giaHd', header: <span title="Đơn giá chưa thuế sau chiết khấu trên hoá đơn mới">Giá hoá đơn</span>, title: 'Giá hoá đơn', className: 'num' },
              { key: 'giaPhieu', header: 'Giá phiếu', className: 'num' },
              { key: 'chenh', header: <span title="Thành tiền hoá đơn − phiếu">Chênh</span>, title: 'Chênh', className: 'num', render: (x) => <span style={{ color: x.chenh < 0 ? '#c0392b' : undefined }}>{vnd(x.chenh)}</span> },
              { key: 'goiY', header: 'Gợi ý' },
            ]} />
            </div>
          ))}
        {goiY.data && <div className="muted" style={{ marginTop: 6 }}>Tổng hoá đơn {vnd(goiY.data.invTotal.total)} · tổng phiếu {vnd(goiY.data.rcptTotal.total)}</div>}
      </>}
      {dong.trangThai === 'chua_co_phieu' && <div className="muted">Hoá đơn gốc chưa vào phiếu nhập nào: lập chứng từ thẳng từ hoá đơn mới ở MH22.</div>}
      {dong.trangThai === 'chua_ro_goc' && <div className="muted">Chưa có hoá đơn gốc {dong.goc.label} trong phần mềm: lấy hoá đơn gốc về trước.</div>}
      </div>
    </Modal>
  );
}

const dauThang = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };

/** MH40 — báo cáo hoá đơn thay thế / điều chỉnh. */
export function HoaDonThayThePage() {
  // [2026-12-15 11:03 AM Võ Hoàng] PHASE-047 — S047-40: §3g — kỳ mặc định tháng hiện tại (trước: từ đầu năm); ô Trạng thái từ `trai` vào ngăn Bộ lọc (đóng góp)
  const [ky, setKy] = useState({ from: dauThang(), to: '' });
  const [loc, setLoc] = useState<'' | DongThayThe['trangThai']>('');
  const bl = useBoLoc({ loc }, (v) => setLoc(v.loc), { loc: '' as '' | DongThayThe['trangThai'] });
  const q = useHoaDonThayThe(ky);
  const [mo, setMo] = useState<DongThayThe | null>(null);
  const rows = (q.data ?? []).filter((r) => !loc || r.trangThai === loc);
  const dem = (t: DongThayThe['trangThai']) => (q.data ?? []).filter((r) => r.trangThai === t).length;
  const tatCa = { key: '' as const, ten: 'Tất cả', so: q.data?.length ?? 0, title: 'Mọi hoá đơn' };
  const dsLoc: MucTrangThai<'' | DongThayThe['trangThai']>[] = [tatCa, ...(['chua_xu_ly', 'da_xu_ly', 'chua_co_phieu', 'chua_ro_goc'] as const).map((t) => ({ key: t, ten: TRANG_THAI_TT[t].ten, so: dem(t), title: TRANG_THAI_TT[t].goi }))];
  return (
    <>
      <PageHeader title="Hoá đơn thay thế, điều chỉnh" code="MH40" helpKey="mua-hang-hoa-don-thay-the"
        subtitle="Hoá đơn gốc → phiếu nhập → hoá đơn mới. Bấm một dòng để xử lý" />
      <div className="card">
        {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: hai ô ngày + nút chọn trạng thái → thanh nút chung (ô kỳ · ô Trạng thái) (đóng góp) */}
        <ThanhDanhSach huongDan="mua-hang-hoa-don-thay-the" inDs={false} lamMoi={() => void q.refetch()}
          ky={{ from: ky.from, to: ky.to, onChange: (from, to) => setKy({ from, to }) }}
          boLoc={bl.boLoc(<select className="select input" value={bl.nhap.loc} onChange={(e) => bl.dat('loc', e.target.value as '' | DongThayThe['trangThai'])}>{dsLoc.map((m) => <option key={m.key} value={m.key} title={m.title}>{m.ten} ({m.so})</option>)}</select>)} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <div className="table-wrap">
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={rows} rowKey={(r) => String(r.id)} onRowClick={setMo} emptyText="Không có hoá đơn thay thế / điều chỉnh trong kỳ." columns={[
              { key: 'quanHe', header: 'Loại', render: (r) => <NhanQuanHe q={r.quanHe} /> },
              { key: 'label', header: 'Hoá đơn mới' },
              { key: 'date', header: 'Ngày HĐ', value: (r) => r.date, render: (r) => dmy(r.date) },
              { key: 'total', header: 'Tổng tiền', className: 'num', render: (r) => vnd(r.total) },
              { key: 'partnerCode', header: 'Nhà cung cấp' },
              { key: 'goc', header: 'Hoá đơn gốc', value: (r) => `${r.goc.label}${r.goc.date ? ` · ${dmy(r.goc.date)}` : ''}` },
              { key: 'phieu', header: 'Phiếu nhập', value: (r) => [...r.phieuMoi, ...r.phieuGoc.filter((p) => !r.phieuMoi.some((m) => m.id === p.id))].map((p) => p.docNo).join(', ') },
              { key: 'trangThai', header: 'Trạng thái', value: (r) => TRANG_THAI_TT[r.trangThai].ten, render: (r) => <span className={`badge ${TRANG_THAI_TT[r.trangThai].cls}`} title={TRANG_THAI_TT[r.trangThai].goi}>{TRANG_THAI_TT[r.trangThai].ten}</span> },
            ]} />
          </div>
        )}
      </div>
      {mo && <XuLyThayThe dong={mo} onClose={() => setMo(null)} />}
    </>
  );
}
