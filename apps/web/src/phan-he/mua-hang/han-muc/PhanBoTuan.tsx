// [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — mục 8: PHÂN BỔ HẠN MỨC NHÃN THEO TUẦN (MH05): chọn tuần (‹ tuần trước · tuần này · tuần sau ›), sửa số từng chi nhánh,
// thấy tổng / chưa phân bổ, đang nợ + chờ duyệt (tuần đang xem), so với tuần trước; Chép tuần trước, Bỏ phân bổ riêng. Tuần đã qua chỉ xem. Quyền riêng "Điều chỉnh hạn mức" (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { kiemPhanBoTuan, maTuan, ngayCuaTuan, nhanTuan, layHanMucTuan, tuanKe, type CreditStatus } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { BranchPicker } from '@/components/filters';
import { api, errorText } from '@/lib/api';
import { P, today, useNames, vnd } from '../du-lieu';

export interface NhanHanMuc { id: string; brandCode: string; limit: number; week: string; weekSource: 'tuan' | 'tuan-truoc' | 'mac-dinh'; weekFrom: string;
  defaultBranches: Record<string, number>; weeks: Record<string, Record<string, number>>; branches: (CreditStatus & { branchCode: string })[] }

const NGUON: Record<string, string> = { tuan: 'phân bổ riêng của tuần', 'tuan-truoc': 'giữ phân bổ', 'mac-dinh': 'phân bổ mặc định' };

export function PhanBoTuan({ b, coQuyen, onChanged }: { b: NhanHanMuc; coQuyen: boolean; onChanged: () => void }) {
  const names = useNames();
  const nay = maTuan(today());
  const [tuan, setTuan] = useState(b.week);
  const rule = useMemo(() => ({ limit: b.limit, branches: b.defaultBranches, weeks: b.weeks }), [b]);
  const pb = layHanMucTuan(rule, ngayCuaTuan(tuan).tu);
  const pbTruoc = layHanMucTuan(rule, ngayCuaTuan(tuanKe(tuan, -1)).tu);
  const [so, setSo] = useState<Record<string, number>>(pb.branches);
  const [them, setThem] = useState('');
  const [loi, setLoi] = useState(''); const [bao, setBao] = useState<string[]>([]); const [dang, setDang] = useState(false);
  useEffect(() => { setSo(layHanMucTuan(rule, ngayCuaTuan(tuan).tu).branches); setLoi(''); }, [tuan, rule]);
  const sua = coQuyen && tuan >= nay;
  const doi = JSON.stringify(so) !== JSON.stringify(pb.branches);
  const tong = Object.values(so).reduce((s, v) => s + v, 0);
  const loiKiem = kiemPhanBoTuan(b.limit, so);
  const dungTuan = (cn: string) => (tuan === b.week ? b.branches.find((x) => x.branchCode === cn) : undefined);
  const cns = [...new Set([...Object.keys(so), ...Object.keys(pbTruoc.branches)])].sort();
  const ghi = async (branches: Record<string, number> | null) => {
    setDang(true); setLoi(''); setBao([]);
    try {
      const r = await api.put<{ warnings: string[] }>(`${P}/policies/${b.id}/week-limit`, { week: tuan, branches });
      setBao([branches === null ? `Đã bỏ phân bổ riêng ${nhanTuan(tuan)} — tuần này giữ phân bổ tuần trước` : `Đã ghi phân bổ ${nhanTuan(tuan)} (ghi nhật ký)`, ...(r.warnings ?? [])]);
      onChanged();
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };
  return (
    <div className="hmt">
      <div className="hmt-dau">
        <b>Phân bổ theo tuần</b>
        <button type="button" className="btn btn-xs" title="Tuần trước" onClick={() => setTuan(tuanKe(tuan, -1))}><ChevronLeft size={13} /></button>
        <span className="hmt-tuan">{nhanTuan(tuan)}{tuan === nay ? ' · tuần này' : tuan < nay ? ' · đã qua' : ''}</span>
        <button type="button" className="btn btn-xs" title="Tuần sau" onClick={() => setTuan(tuanKe(tuan, 1))}><ChevronRight size={13} /></button>
        {tuan !== nay && <button type="button" className="btn btn-xs btn-link" onClick={() => setTuan(nay)}>Về tuần này</button>}
        <span className={`badge ${pb.nguon === 'tuan' ? 'badge-info' : 'badge-gray'}`} title="Tuần chưa chỉnh thì giữ phân bổ của tuần gần nhất trước đó; chưa từng chỉnh thì dùng phân bổ mặc định">
          {NGUON[pb.nguon]}{pb.nguon === 'tuan-truoc' ? ` tuần ${Number(pb.tuanGoc!.slice(6))}` : ''}</span>
      </div>
      <table className="mh-mini hmt-bang">
        <thead><tr><th>Chi nhánh</th><th className="num">Tuần trước</th><th className="num">Phân bổ tuần</th>{tuan === b.week && <><th className="num" title="Nợ nhãn đã ghi + phiếu chờ duyệt của chi nhánh">Đang nợ + chờ</th><th className="num">Còn trống</th></>}{sua && <th />}</tr></thead>
        <tbody>
          {cns.map((cn) => {
            const v = so[cn] ?? 0, t = pbTruoc.branches[cn] ?? 0, u = dungTuan(cn), chiem = u ? u.current + u.openOrders : null;
            return (
              <tr key={cn}>
                <td>{names.branchName(cn) || cn}</td>
                <td className="num muted">{t ? vnd(t) : '—'}</td>
                <td className="num">{sua ? <NumInput value={v} decimals={0} onChange={(n) => setSo({ ...so, [cn]: Math.max(0, n ?? 0) })} /> : vnd(v)}
                  {v !== t && <span className={`hmt-lech ${v > t ? 'tang' : 'giam'}`}>{v > t ? '+' : '−'}{vnd(Math.abs(v - t))}</span>}</td>
                {tuan === b.week && <><td className="num">{chiem === null ? '' : vnd(chiem)}</td>
                  <td className={`num ${chiem !== null && v - chiem < 0 ? 'mh-bad' : ''}`}>{chiem === null ? '' : vnd(v - chiem)}</td></>}
                {sua && <td>{v > 0 && <button type="button" className="btn btn-xs btn-ghost" title="Bỏ chi nhánh khỏi phân bổ tuần" onClick={() => { const x = { ...so }; delete x[cn]; setSo(x); }}><X size={11} /></button>}</td>}
              </tr>);
          })}
        </tbody>
        <tfoot><tr><td>Cộng</td><td className="num muted">{vnd(Object.values(pbTruoc.branches).reduce((s, v) => s + v, 0))}</td><td className="num"><b>{vnd(tong)}</b></td>
          {tuan === b.week && <><td /><td /></>}{sua && <td />}</tr></tfoot>
      </table>
      <div className={`hmt-tong ${tong > b.limit ? 'mh-bad' : 'muted'}`}>Hạn mức nhãn {vnd(b.limit)} · {tong > b.limit ? `vượt ${vnd(tong - b.limit)}` : `chưa phân bổ ${vnd(b.limit - tong)}`}</div>
      {sua && <div className="row hmt-nut">
        <BranchPicker value={them} onChange={(c) => { setThem(''); if (c && so[c] === undefined) setSo({ ...so, [c]: 0 }); }} placeholder="+ Thêm chi nhánh" style={{ width: 220 }} />
        <button type="button" className="btn btn-sm" disabled={JSON.stringify(so) === JSON.stringify(pbTruoc.branches)} title={JSON.stringify(so) === JSON.stringify(pbTruoc.branches) ? 'Số đang giống hệt tuần trước — không cần chép' : 'Điền lại bảng bằng phân bổ của tuần trước'} onClick={() => setSo({ ...pbTruoc.branches })}><Plus size={12} /> Chép tuần trước</button>
        <span style={{ flex: 1 }} />
        {pb.nguon === 'tuan' && <button type="button" className="btn btn-sm" disabled={dang} title="Tuần này quay về giữ phân bổ tuần trước" onClick={() => void ghi(null)}>Bỏ phân bổ riêng</button>}
        <button type="button" className="btn btn-sm btn-primary" disabled={dang || loiKiem.length > 0 || !doi} title={loiKiem.join('; ') || undefined} onClick={() => void ghi(so)}>Ghi phân bổ tuần</button>
      </div>}
      {!sua && <div className="muted hmt-ghi-chu">{tuan < nay ? 'Tuần đã qua — giữ làm lịch sử, không điều chỉnh.' : 'Cần quyền "Điều chỉnh hạn mức" để phân bổ theo tuần.'}</div>}
      {loi && <div className="alert alert-bad" style={{ marginTop: 6 }}>{loi}</div>}
      {bao.map((x, i) => <div key={i} className={`alert ${i ? 'alert-warn' : 'alert-ok'}`} style={{ marginTop: 6 }}>{x}</div>)}
    </div>
  );
}
