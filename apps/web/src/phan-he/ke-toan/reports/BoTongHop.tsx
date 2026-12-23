// [2026-12-22 09:05 AM kiennt] BL-12 — tab Bộ tổng hợp của ACC99: cột từng đơn vị / cộng / loại trừ / tổng hợp, bút toán loại trừ ngoài sổ, bảng kiểm, các lần lập và duyệt (đóng góp)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useScreenActions } from '@/lib/screenActions';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import {
  NHAN_LICH_SU, NHAN_TRANG_THAI, TEN_MAU, dongHien, thaoTacDuoc,
  type BanTongHop, type BoTongHop as Bo, type ChiTietBan, type DongLoaiTru, type MauBao, type XemTongHop,
} from './bo-tong-hop';

const MAU: MauBao[] = ['B01', 'B02', 'B03'];
const so = (v: number) => money(v, { blankZero: true });

export function BoTongHop() {
  const { user, can } = useAuth();
  const tt = useScreenActions('ke-toan.lap-bctc');
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | ''>(now.getMonth() + 1);
  const ky = `year=${year}${month ? `&month=${month}` : ''}`;
  const q = useQuery({ queryKey: ['bctc', 'tong-hop', ky], queryFn: () => api.get<XemTongHop>(`/api/v1/combined-reports?${ky}`) });
  const [xemBan, setXemBan] = useState<number | null>(null);
  const [traLai, setTraLai] = useState<BanTongHop | null>(null);
  const lamMoi = () => qc.invalidateQueries({ queryKey: ['bctc', 'tong-hop'] });
  const lap = useMutation({ mutationFn: () => api.post('/api/v1/combined-reports', { year, ...(month ? { month } : {}) }), onSuccess: lamMoi });
  const buoc = useMutation({ mutationFn: ({ id, b }: { id: number; b: 'submit' | 'approve' }) => api.post(`/api/v1/combined-reports/${id}/${b}`, {}), onSuccess: lamMoi });
  const ai = { actor: user ? `user:${user.id}` : '', lap: Boolean(tt.consolidate), duyet: can('periods:lock') && Boolean(tt.consolidateApprove) };

  const cotBan: Column<BanTongHop>[] = [
    { key: 'lan', header: 'Lần', width: 60, type: 'number' },
    { key: 'status', header: 'Trạng thái', width: 110, value: (r) => NHAN_TRANG_THAI[r.status] },
    { key: 'ok', header: 'Bảng kiểm', width: 100, value: (r) => (r.ok ? 'Đạt' : 'Chưa đạt') },
    { key: 'totalElimination', header: 'Tổng loại trừ', width: 150, type: 'money' },
    { key: 'sourceChanged', header: 'Sổ sau khi lập', width: 130, value: (r) => (r.sourceChanged ? 'Đã đổi' : 'Chưa đổi'), title: 'Đã đổi: số của lần này giữ nguyên, muốn số mới thì lập lần mới' },
    { key: 'preparer', header: 'Người lập', width: 150 },
    { key: 'approver', header: 'Người duyệt', width: 150 },
    {
      key: 'tt', header: '', width: 260, value: () => '', render: (r) => {
        const d = thaoTacDuoc(r, ai);
        return (
          <span style={{ display: 'inline-flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={() => setXemBan(r.id)}>Xem</button>
            {d.gui && <button type="button" className="btn btn-sm" disabled={buoc.isPending} onClick={() => buoc.mutate({ id: r.id, b: 'submit' })}>Gửi duyệt</button>}
            {d.duyet && <button type="button" className="btn btn-sm btn-primary" disabled={buoc.isPending} onClick={() => buoc.mutate({ id: r.id, b: 'approve' })}>Duyệt</button>}
            {d.traLai && <button type="button" className="btn btn-sm" onClick={() => setTraLai(r)}>Trả lại</button>}
          </span>
        );
      },
    },
  ];

  return (
    <div className="card">
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>
        <Field label="Năm"><input className="input" type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())} style={{ width: 90 }} /></Field>
        <Field label="Tháng">
          <select className="input" value={month} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Cả năm</option>
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
          </select>
        </Field>
        {ai.lap && <button type="button" className="btn btn-primary" disabled={lap.isPending} onClick={() => lap.mutate()}>Lập bộ tổng hợp</button>}
        <button type="button" className="btn" onClick={() => void q.refetch()}>Tính lại theo sổ</button>
        <span className="muted">Bút toán loại trừ chỉ nằm trên bộ báo cáo, không ghi vào sổ của đơn vị nào.</span>
      </div>
      {lap.error && <ErrorBox error={errorText(lap.error)} />}
      {buoc.error && <ErrorBox error={errorText(buoc.error)} />}
      {q.error ? <ErrorBox error={errorText(q.error)} /> : q.isLoading || !q.data ? <Loading /> : (
        <>
          <h4 style={{ margin: '8px 0' }}>Các lần lập — {q.data.period.label}</h4>
          <DataGrid gon rows={q.data.versions} columns={cotBan} rowKey={(r) => String(r.id)} storageKey="bctc-tong-hop-lan-v1"
            emptyText="Chưa lập lần nào. Bấm Lập bộ tổng hợp để chụp số hiện tại thành một lần lập." />
          <h4 style={{ margin: '12px 0 8px' }}>Theo sổ hiện tại (chưa lưu)</h4>
          <XemBo bo={q.data.live} />
        </>
      )}
      {xemBan !== null && <ChiTiet id={xemBan} onClose={() => setXemBan(null)} />}
      {traLai && <TraLai ban={traLai} onClose={() => setTraLai(null)} onDone={() => { setTraLai(null); void lamMoi(); }} />}
    </div>
  );
}

/** Bảng kiểm + bút toán loại trừ + ba mẫu báo cáo của một bộ. */
export function XemBo({ bo }: { bo: Bo }) {
  const [mau, setMau] = useState<MauBao>('B01');
  const [an0, setAn0] = useState(true);
  const cotLt: Column<DongLoaiTru>[] = [
    { key: 'code', header: 'Mã', width: 60, type: 'code' },
    { key: 'label', header: 'Nội dung', width: 260 },
    { key: 'debit', header: 'Nợ chỉ tiêu', width: 110, value: (r) => `${r.debit.report} ${r.debit.code}` },
    { key: 'credit', header: 'Có chỉ tiêu', width: 110, value: (r) => `${r.credit.report} ${r.credit.code}` },
    { key: 'amount', header: 'Số tiền', width: 150, type: 'money' },
    { key: 'cap', header: 'Cặp đơn vị', width: 160, value: (r) => (r.unit ? `${r.unit} – ${r.counter}` : '') },
    { key: 'docNo', header: 'Căn cứ', width: 140 },
  ];
  const rows = dongHien(bo.reports[mau], an0);
  return (
    <>
      <div className={`alert ${bo.ok ? 'alert-ok' : 'alert-warn'}`} style={{ marginBottom: 8 }}>
        <b>{bo.ok ? 'Bảng kiểm đạt' : 'Bảng kiểm chưa đạt — bộ không tự cân, không gửi duyệt được'}</b>
        <ul style={{ margin: '4px 0 0 18px' }}>
          {bo.checks.map((c) => <li key={c.key} className={c.ok ? 'text-ok' : 'text-bad'}>{c.ok ? '✓' : '✗'} {c.label}{c.detail ? ` — ${c.detail}` : ''}</li>)}
        </ul>
      </div>
      <h4 style={{ margin: '8px 0' }}>Bút toán loại trừ (ngoài sổ) — tổng {money(bo.totalElimination)}</h4>
      <DataGrid gon rows={bo.eliminations} columns={cotLt} rowKey={(_r, i) => String(i)} storageKey="bctc-tong-hop-loai-tru-v1" emptyText="Không có số nội bộ cần loại trừ" />
      <div className="tabs" style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '12px 0 8px' }}>
        {MAU.map((m) => <button key={m} type="button" className={`tab ${m === mau ? 'active' : ''}`} onClick={() => setMau(m)}>{TEN_MAU[m]}</button>)}
        <label style={{ marginLeft: 'auto' }}><input type="checkbox" checked={an0} onChange={(e) => setAn0(e.target.checked)} /> Ẩn dòng không có số</label>
      </div>
      <div style={{ overflowX: 'auto' }}>
        {/* vf-ngoai-le: mẫu báo cáo nhà nước B01/B02/B03, số cột đổi theo số đơn vị — in giống bảng của bộ đơn lẻ (bctc-bang) (đóng góp) */}
        <table className="table bctc-bang">
          <thead>
            <tr>
              <th>Mã số</th><th>Chỉ tiêu</th>
              {bo.units.map((u) => <th key={u.code} className="num" title={u.name}>{u.code}</th>)}
              <th className="num">Cộng</th><th className="num">Loại trừ</th><th className="num">Tổng hợp</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}>
                <td className="mono">{r.code}</td><td>{r.name}</td>
                {bo.units.map((u) => <td key={u.code} className="num">{so(r.units[u.code] ?? 0)}</td>)}
                <td className="num">{so(r.cong)}</td><td className="num">{so(r.loaiTru)}</td><td className="num"><b>{so(r.tongHop)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ChiTiet({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useQuery({ queryKey: ['bctc', 'tong-hop', 'lan', id], queryFn: () => api.get<ChiTietBan>(`/api/v1/combined-reports/${id}`) });
  const d = q.data;
  return (
    <Modal wide title={d ? `Bộ tổng hợp ${d.period.label} — lần ${d.lan} (${NHAN_TRANG_THAI[d.status]})` : 'Bộ tổng hợp'} onClose={onClose}
      footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      {q.error ? <ErrorBox error={errorText(q.error)} /> : !d ? <Loading /> : (
        <>
          {d.sourceChanged && <div className="alert alert-warn" style={{ marginBottom: 8 }}>Sổ đã đổi sau lần lập này: số dưới đây giữ đúng như lúc lập. Muốn số mới thì lập lần mới.</div>}
          <h4 style={{ margin: '0 0 6px' }}>Lịch sử</h4>
          <ul style={{ margin: '0 0 8px 18px' }}>
            {d.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString('vi-VN')} — {NHAN_LICH_SU[h.action]} — {h.name}{h.reason ? `: ${h.reason}` : ''}</li>)}
          </ul>
          <XemBo bo={d.bo} />
        </>
      )}
    </Modal>
  );
}

function TraLai({ ban, onClose, onDone }: { ban: BanTongHop; onClose: () => void; onDone: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const m = useMutation({ mutationFn: () => api.post(`/api/v1/combined-reports/${ban.id}/return`, { reason: lyDo.trim() }), onSuccess: onDone });
  return (
    <Modal small title={`Trả lại bộ tổng hợp lần ${ban.lan}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-primary" disabled={!lyDo.trim() || m.isPending} title={lyDo.trim() ? undefined : 'Ghi lý do trả lại để bật nút'} onClick={() => m.mutate()}>Trả lại</button>
        <button type="button" className="btn" onClick={onClose}>Huỷ</button>
      </>}>
      <Field label="Lý do trả lại" full error={m.error ? errorText(m.error) : null}>
        <textarea className="input" rows={3} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Bắt buộc ghi lý do" />
      </Field>
    </Modal>
  );
}
