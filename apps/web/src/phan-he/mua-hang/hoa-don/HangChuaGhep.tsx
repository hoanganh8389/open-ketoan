/**
 * [2026-12-04 11:55 PM Nguyễn Văn Thủy] HD — Hàng NCC chưa ghép mã (docs/nghiep-vu/39 GĐ3, 0207–0208) (đóng góp)
 *   Chờ ghép: hàng nhập theo mã tạm ~NNNNNN → Đề nghị ghép: chọn mã mình + ĐVT mình tương ứng 1 ĐVT NCC.
 *   Chờ duyệt: người KHÁC duyệt → hoá đơn sau tự nhận mã mình, tồn mã tạm chuyển sang mã mình × tỉ lệ, cùng giá trị (phiếu GM-…). Từ chối: ghi lý do.
 *   Đã ghép: mã mình, người duyệt, phiếu chuyển mã.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Loading, Modal } from '@/components/ui';
import { ItemPicker } from '@/components/pickers';
import { purchaseApi } from '../du-lieu';
import { dmy } from '../chung';

type TrangThai = 'cho_ghep' | 'cho_duyet' | 'da_ghep';
interface HangNcc {
  id: string; partnerCode: string; partnerName: string; nccSku: string; nccName: string; nccUnit: string; code: string; status: TrangThai; ton: number; kho: string[];
  proposedSku: string | null; proposedUnit: string | null; proposedRatio: number | null; proposedBy: string | null; proposedName: string | null; proposedAt: string | null;
  targetSku: string | null; targetUnit: string | null; ratio: number | null; mappedName: string | null; mappedAt: string | null; note: string;
  reclassDocs: { docNo: string; warehouseCode: string; qty: number; value: number }[];
}
const P = '/api/v1/purchase/provisional-items';
const THE: { k: TrangThai; t: string }[] = [{ k: 'cho_ghep', t: 'Chờ ghép' }, { k: 'cho_duyet', t: 'Chờ duyệt' }, { k: 'da_ghep', t: 'Đã ghép' }];
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });

export function HangChuaGhep({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['mua-hang', 'provisional-items'], queryFn: () => api.get<HangNcc[]>(P) });
  const [the, setThe] = useState<TrangThai>('cho_ghep');
  const [sua, setSua] = useState<{ id: string; sku: string; unit: string; units: string[] } | null>(null);
  const [tuChoi, setTuChoi] = useState<{ id: string; note: string } | null>(null);
  const [err, setErr] = useState('');
  const [dang, setDang] = useState(false);
  const all = q.data ?? [];
  const rows = all.filter((r) => r.status === the).sort((a, b) => Number(b.ton !== 0) - Number(a.ton !== 0));
  const toi = user ? `user:${user.id}` : '';

  const lam = async (f: () => Promise<unknown>) => {
    setErr(''); setDang(true);
    try { await f(); setSua(null); setTuChoi(null); await q.refetch(); } catch (e) { setErr(errorText(e)); } finally { setDang(false); }
  };
  const chonMa = async (sku: string) => {
    const us = sku ? (await purchaseApi.units([sku]))[sku] ?? [] : [];
    const r = rows.find((x) => x.id === sua?.id);
    const khop = us.find((u) => u.unit.toLowerCase() === (r?.nccUnit ?? '').toLowerCase());
    setSua((s) => s && { ...s, sku, units: us.map((u) => u.unit), unit: khop?.unit ?? us[0]?.unit ?? '' });
  };

  return (
    <Modal wide title="Hàng NCC chưa ghép mã" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="hd-loc" role="tablist" style={{ marginBottom: 6 }}>
          {THE.map((x) => (
            <button key={x.k} type="button" role="tab" aria-selected={the === x.k} className={`hd-loc-the${the === x.k ? ' dang' : ''}`} onClick={() => { setThe(x.k); setSua(null); setTuChoi(null); }}>
              {x.t} <b>{all.filter((r) => r.status === x.k).length}</b>
            </button>
          ))}
        </div>
        {err && <div className="alert alert-bad">{err}</div>}
        {q.isLoading ? <Loading /> : (
          <table className="mh-mini">
            <thead><tr>
              <th>NCC</th><th>Mã NCC</th><th>Tên hàng NCC</th><th>ĐVT NCC</th><th>Mã tạm</th><th className="num">Tồn</th><th>Kho</th>
              <th>{the === 'da_ghep' ? 'Mã mình' : 'Ghép vào'}</th>{the !== 'cho_ghep' && <th>{the === 'da_ghep' ? 'Người duyệt' : 'Người đề nghị'}</th>}<th>Chức năng</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const dangSua = sua?.id === r.id, dangTuChoi = tuChoi?.id === r.id, cuaToi = r.proposedBy === toi;
                return (
                  <tr key={r.id}>
                    <td title={r.partnerCode}>{r.partnerName}</td><td className="mono">{r.nccSku}</td><td>{r.nccName}</td><td>{r.nccUnit}</td>
                    <td className="mono">{r.code}</td><td className="num">{so(r.ton)}</td><td>{r.kho.join(', ')}</td>
                    <td>
                      {dangSua ? (
                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <span style={{ width: 220 }}><ItemPicker value={sua.sku} only={(s) => !s.startsWith('~')} onChange={(s) => void chonMa(s)} placeholder="Mã mình" /></span>
                          <select className="input" style={{ width: 90 }} value={sua.unit} onChange={(e) => setSua({ ...sua, unit: e.target.value })} title={`ĐVT mình tương ứng 1 ${r.nccUnit} của NCC`}>
                            {!sua.units.length && <option value="">ĐVT</option>}
                            {sua.units.map((u) => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </span>
                      ) : r.status === 'da_ghep' ? <><b className="mono">{r.targetSku}</b> · {r.targetUnit}{r.ratio && r.ratio !== 1 ? ` (×${so(r.ratio)})` : ''}</>
                        : r.proposedSku ? <><b className="mono">{r.proposedSku}</b> · {r.proposedUnit}{r.proposedRatio && r.proposedRatio !== 1 ? ` (×${so(r.proposedRatio)})` : ''}</> : ''}
                      {r.note && !dangSua && <div className="muted" style={{ fontSize: 11 }}>{r.status === 'cho_ghep' ? 'Từ chối: ' : ''}{r.note}</div>}
                      {r.status === 'da_ghep' && r.reclassDocs.length > 0 && <div className="muted" style={{ fontSize: 11 }}>{r.reclassDocs.map((d) => `${d.docNo} (${so(d.qty)} ${r.nccUnit})`).join(' · ')}</div>}
                    </td>
                    {the !== 'cho_ghep' && <td>{r.status === 'da_ghep' ? <>{r.mappedName}<div className="muted" style={{ fontSize: 11 }}>{r.mappedAt ? dmy(r.mappedAt.slice(0, 10)) : ''}</div></>
                      : r.status === 'cho_duyet' ? <>{r.proposedName}<div className="muted" style={{ fontSize: 11 }}>{r.proposedAt ? dmy(r.proposedAt.slice(0, 10)) : ''}</div></> : ''}</td>}
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {r.status === 'cho_ghep' && (dangSua
                        ? <><button className="btn btn-sm btn-primary" disabled={dang || !sua.sku || !sua.unit} title={!sua.sku || !sua.unit ? 'Chọn mã mình và ĐVT' : 'Gửi đề nghị — người khác duyệt'} onClick={() => void lam(() => api.post(`${P}/${r.id}/propose`, { sku: sua.sku, unit: sua.unit }))}>Gửi đề nghị</button>{' '}
                            <button className="btn btn-sm" onClick={() => setSua(null)}>Huỷ</button></>
                        : <button className="btn btn-sm" onClick={() => setSua({ id: r.id, sku: '', unit: '', units: [] })}>Đề nghị ghép</button>)}
                      {r.status === 'cho_duyet' && (dangTuChoi
                        ? <span style={{ display: 'inline-flex', gap: 4 }}>
                            <input className="input" style={{ width: 180 }} autoFocus placeholder="Lý do từ chối" value={tuChoi.note} onChange={(e) => setTuChoi({ ...tuChoi, note: e.target.value })} />
                            <button className="btn btn-sm" disabled={dang || tuChoi.note.trim().length < 3} title={tuChoi.note.trim().length < 3 ? 'Ghi lý do từ chối' : 'Trả về chờ ghép'} onClick={() => void lam(() => api.post(`${P}/${r.id}/reject`, { note: tuChoi.note }))}>Từ chối</button>
                            <button className="btn btn-sm" onClick={() => setTuChoi(null)}>Huỷ</button>
                          </span>
                        : <><button className="btn btn-sm btn-primary" disabled={dang || cuaToi} title={cuaToi ? 'Người đề nghị không tự duyệt — nhờ người khác duyệt' : 'Duyệt: hoá đơn sau tự nhận mã mình, tồn mã tạm chuyển sang mã mình'} onClick={() => void lam(() => api.post(`${P}/${r.id}/approve`, {}))}>Duyệt</button>{' '}
                            <button className="btn btn-sm" disabled={dang} title="Trả về chờ ghép, ghi lý do" onClick={() => setTuChoi({ id: r.id, note: '' })}>Từ chối</button></>)}
                    </td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={10} className="muted">{the === 'cho_ghep' ? 'Không có hàng NCC chờ ghép.' : the === 'cho_duyet' ? 'Không có đề nghị chờ duyệt.' : 'Chưa ghép hàng nào.'}</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}
