// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — MH35 › TIẾN ĐỘ: tổng giá trị năm → kế hoạch đến nay → thực hiện, đánh giá Chậm / Đúng / Vượt;
// bấm một hợp đồng xem kế hoạch – thực hiện từng kỳ (tháng / quý) và từng đơn vị (theo tỷ lệ phân bổ ở đăng ký áp dụng) (đóng góp)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { P, useNames, vnd } from '../du-lieu';
import { dmy } from '../chung';

type Muc = 'chua-den' | 'cham' | 'dung' | 'vuot';
interface Ky { ky: string; nhan: string; keHoach: number; thucHien: number; suaTay: boolean; daQua: boolean }
interface DonVi { branchCode: string; dangKy: boolean; phanBo: number | null; tyLe: number | null; keHoachNam: number | null; keHoachDen: number | null; thucHien: number; pct: number | null; muc: Muc }
interface Dong { code: string; name: string; partnerCode: string; startDate: string; endDate: string; status: string; value: number; planMode: '' | 'month' | 'quarter';
  keHoachNam: number; keHoachDen: number; thucHien: number; thucHienLuyKe: number; pct: number | null; muc: Muc; conLai: number; ky: Ky[]; donVi: DonVi[] }

const MUC: Record<Muc, [string, string, string]> = {
  cham: ['Chậm', 'badge-bad', 'Thực hiện dưới 90% kế hoạch đến nay'],
  dung: ['Đúng tiến độ', 'badge-ok', 'Thực hiện 90–110% kế hoạch đến nay'],
  vuot: ['Vượt', 'badge-info', 'Thực hiện trên 110% kế hoạch đến nay'],
  'chua-den': ['Chưa đến kỳ', 'badge-gray', 'Chưa có kế hoạch đến ngày xem'],
};
const pctText = (p: number | null) => (p === null ? '' : `${p.toLocaleString('vi-VN')}%`);
const Thanh = ({ pct }: { pct: number | null }) => (pct === null ? null : (
  <span className="td-thanh" title={pctText(pct)}><i style={{ width: `${Math.min(100, pct)}%` }} className={pct < 90 ? 'cham' : pct > 110 ? 'vuot' : ''} /><b>{pctText(pct)}</b></span>));
const Muc = ({ m }: { m: Muc }) => <span className={`badge ${MUC[m][1]}`} title={MUC[m][2]}>{MUC[m][0]}</span>;

export function TienDoHopDong({ thamSo }: { thamSo: Record<string, string | undefined> }) {
  const navigate = useNavigate();
  const names = useNames();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-progress', thamSo], queryFn: () => api.get<Dong[]>(`${P}/contract-progress`, thamSo) });
  const [chon, setChon] = useState('');
  const rows = q.data ?? [];
  const nam = (thamSo.to ?? '').slice(0, 4);
  const sum = (k: 'value' | 'keHoachNam' | 'keHoachDen' | 'thucHien') => rows.reduce((s, r) => s + r[k], 0);
  const khDen = sum('keHoachDen'), th = sum('thucHien');
  const pct = khDen > 0 ? Math.round((th / khDen) * 1000) / 10 : null;
  const cham = rows.filter((r) => r.muc === 'cham').length;
  const r0 = rows.find((r) => r.code === chon);
  const cols: Column<Dong>[] = [
    { key: 'code', header: 'Hợp đồng', width: 140, render: (r) => <a href="#" className="mono" title="Mở hợp đồng" onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(r.code)}`); }}>{r.code}</a> },
    { key: 'partnerCode', header: 'Nhà cung cấp', width: 200, value: (r) => names.partnerName(r.partnerCode) },
    { key: 'term', header: 'Hiệu lực', width: 170, value: (r) => `${dmy(r.startDate)} → ${dmy(r.endDate)}`, hidden: true },
    { key: 'value', header: 'Giá trị HĐ', type: 'money', width: 125, sum: true, title: 'Giá trị hợp đồng chưa thuế (cả hiệu lực)' },
    { key: 'keHoachNam', header: `Kế hoạch ${nam}`, type: 'money', width: 125, sum: true, title: `Phần giá trị hợp đồng rơi vào năm ${nam} theo kế hoạch tháng / quý` },
    { key: 'keHoachDen', header: 'KH đến nay', type: 'money', width: 120, sum: true, title: 'Kế hoạch lũy kế từ đầu năm đến ngày xem (kỳ đang chạy tính theo số ngày đã qua)' },
    { key: 'thucHien', header: 'Thực hiện', type: 'money', width: 120, sum: true, title: 'Phiếu nhập + đổi − trả hàng đã duyệt từ đầu năm đến ngày xem, chưa thuế' },
    { key: 'pct', header: '% KH', width: 120, title: 'Thực hiện / kế hoạch đến nay', value: (r) => pctText(r.pct), render: (r) => <Thanh pct={r.pct} /> },
    { key: 'muc', header: 'Đánh giá', width: 105, value: (r) => MUC[r.muc][0], render: (r) => <Muc m={r.muc} /> },
    { key: 'conLai', header: 'Còn lại', type: 'money', width: 120, sum: true, title: 'Giá trị hợp đồng − thực hiện lũy kế từ đầu hiệu lực' },
  ];
  if (q.isLoading) return <Loading />;
  return (<>
    <ErrorBox error={q.error ? errorText(q.error) : null} />
    <div className="kpi-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
      <div className="card kpi"><div className="label">Kế hoạch năm {nam}</div><div className="value">{vnd(sum('keHoachNam'))}</div></div>
      <div className="card kpi"><div className="label">Kế hoạch đến nay</div><div className="value">{vnd(khDen)}</div></div>
      <div className="card kpi"><div className="label">Thực hiện</div><div className="value">{vnd(th)}</div></div>
      <div className="card kpi"><div className="label">Đạt kế hoạch</div><div className={`value ${pct !== null && pct < 90 ? 'mh-bad' : 'mh-ok'}`}>{pctText(pct) || '—'}</div></div>
      <div className="card kpi"><div className="label">Hợp đồng chậm</div><div className={`value ${cham ? 'mh-bad' : 'mh-ok'}`}>{cham} / {rows.length}</div></div>
    </div>
    <DataGrid storageKey="mh35-tien-do" rows={rows} rowKey={(r) => r.code} columns={cols} footerLabel="Cộng" onRowClick={(r) => setChon(r.code)}
      exportName="tien-do-hop-dong-mua" exportTitle={`TIẾN ĐỘ HỢP ĐỒNG MUA HÀNG NĂM ${nam}`}
      emptyText="Không có hợp đồng mua có giá trị và hiệu lực trong năm — khai Giá trị và Hiệu lực ở hợp đồng để theo dõi tiến độ" />
    {r0 ? <ChiTiet r={r0} /> : rows.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Bấm một hợp đồng để xem kế hoạch – thực hiện từng kỳ và từng đơn vị.</div>}
  </>);
}

function ChiTiet({ r }: { r: Dong }) {
  const max = Math.max(1, ...r.ky.map((k) => Math.max(k.keHoach, k.thucHien)));
  return (
    <div className="td-chi-tiet">
      <div className="td-tieu-de"><b className="mono">{r.code}</b> · {r.name} · kế hoạch {r.planMode === 'quarter' ? 'theo quý' : 'theo tháng'}{r.ky.some((k) => k.suaTay) ? ' (có kỳ sửa tay)' : ''}</div>
      <div className="td-ky">
        {r.ky.map((k) => {
          const p = k.keHoach > 0 ? Math.round((k.thucHien / k.keHoach) * 1000) / 10 : null;
          return (
            <div key={k.ky} className={`td-ky-o${k.daQua ? '' : ' chua'}`} title={`${k.nhan}: kế hoạch ${vnd(k.keHoach)} · thực hiện ${vnd(k.thucHien)}${p !== null ? ` (${pctText(p)})` : ''}${k.daQua ? '' : ' · kỳ chưa hết'}`}>
              <div className="td-cot"><i className="kh" style={{ height: `${(k.keHoach / max) * 100}%` }} /><i className={`th${k.daQua && p !== null && p < 90 ? ' cham' : ''}`} style={{ height: `${(k.thucHien / max) * 100}%` }} /></div>
              <span>{k.nhan}</span>
            </div>);
        })}
      </div>
      <div className="td-chu-giai"><i className="kh" /> Kế hoạch <i className="th" /> Thực hiện <i className="th cham" /> Kỳ đã qua đạt dưới 90%</div>
      <table className="mh-mini" style={{ width: '100%', marginTop: 8 }}>
        <thead><tr><th>Đơn vị</th><th className="num" title="Giá trị phân bổ ở đăng ký áp dụng">Phân bổ</th><th className="num" title="Phân bổ / giá trị hợp đồng">Tỷ lệ</th><th className="num">KH năm</th><th className="num">KH đến nay</th><th className="num">Thực hiện</th><th>% KH</th><th>Đánh giá</th></tr></thead>
        <tbody>
          {r.donVi.map((d) => (
            <tr key={d.branchCode}>
              <td>{d.branchCode}{!d.dangKy && <span className="muted" title="Có phiếu theo hợp đồng nhưng chưa đăng ký áp dụng"> · chưa đăng ký</span>}</td>
              <td className="num">{d.phanBo === null ? <span className="muted" title="Đăng ký chưa ghi giá trị phân bổ — không chia được kế hoạch">—</span> : vnd(d.phanBo)}</td>
              <td className="num">{d.tyLe === null ? '' : `${d.tyLe.toLocaleString('vi-VN')}%`}</td>
              <td className="num">{d.keHoachNam === null ? '' : vnd(d.keHoachNam)}</td>
              <td className="num">{d.keHoachDen === null ? '' : vnd(d.keHoachDen)}</td>
              <td className="num">{vnd(d.thucHien)}</td>
              <td><Thanh pct={d.pct} /></td>
              <td>{d.keHoachDen === null ? <span className="muted">—</span> : <Muc m={d.muc} />}</td>
            </tr>))}
          {!r.donVi.length && <tr><td colSpan={8} className="muted">Chưa có đơn vị đăng ký hoặc phát sinh phiếu theo hợp đồng.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
