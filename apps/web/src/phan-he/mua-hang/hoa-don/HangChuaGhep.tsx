/**
 * [2026-12-04 11:55 PM Nguyễn Văn Thủy] HD — Hàng NCC chưa ghép mã (docs/nghiep-vu/39 GĐ3, 0207–0208) (đóng góp)
 * [2026-12-05 01:10 AM Nguyễn Văn Thủy] HD — nhận diện mã chuyển hẳn về đây (hoá đơn NCC thôi chọn mã): mỗi dòng có ô mã bên mình,
 *   gợi ý giống tên (%), + Tạo mã mới điền sẵn tên / ĐVT / thuế / giá NCC; ĐVT bên mình kèm tỉ lệ. Nhiều mã NCC ghép về cùng một mã mình.
 *   Cột phụ (mã tạm, kho, giá gần nhất) ẩn sẵn, bật ở Cột. Tạm chưa phân quyền: người đề nghị tự duyệt được (đóng góp)
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { unitFor, type MatchCandidate, type ProductUnit } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ItemPicker } from '@/components/pickers';
import { purchaseApi, vnd } from '../du-lieu';
import { dmy } from '../chung';
import { num } from '@/lib/format';

type TrangThai = 'cho_ghep' | 'cho_duyet' | 'da_ghep';
interface HangNcc {
  id: string; partnerCode: string; partnerName: string; nccSku: string; nccName: string; nccUnit: string; code: string; status: TrangThai; ton: number; kho: string[];
  proposedSku: string | null; proposedUnit: string | null; proposedRatio: number | null; proposedName: string | null; proposedAt: string | null;
  targetSku: string | null; targetUnit: string | null; ratio: number | null; mappedName: string | null; mappedAt: string | null; note: string;
  reclassDocs: { docNo: string; qty: number }[]; candidates?: MatchCandidate[]; lastPrice?: number | null; taxRate?: number | null;
}
const P = '/api/v1/purchase/provisional-items';
const THE: { k: TrangThai; t: string }[] = [{ k: 'cho_ghep', t: 'Chờ ghép' }, { k: 'cho_duyet', t: 'Chờ duyệt' }, { k: 'da_ghep', t: 'Đã ghép' }];
const so = (n: number) => num(n, 3);
const tenGoiY = (s: string) => { const t = s.trim(); if (t.length <= 50) return t; const sau = t.includes(':') ? t.slice(t.indexOf(':') + 1).trim() : ''; return sau || t; };
const ma = (sku: string | null, unit: string | null, ratio: number | null) => (sku ? <><b className="mono">{sku}</b> · {unit}{ratio && ratio !== 1 ? ` (×${so(ratio)})` : ''}</> : '');

/** `chiMa`: chỉ hiện các mã tạm này (mở từ một hoá đơn). */
export function HangChuaGhep({ onClose, chiMa }: { onClose: () => void; chiMa?: string[] }) {
  // [2026-12-29 06:02 PM Nguyễn Văn Thủy] VFER-G4 — đề nghị / duyệt / từ chối ghép mã: máy chủ gác cả ba bằng supplier-invoice-update (MH22 update) (đóng góp)
  const khoa = useQuyenMan('mua-hang.hoa-don-ncc').lyDo('update');
  const q = useQuery({ queryKey: ['mua-hang', 'provisional-items'], queryFn: () => api.get<HangNcc[]>(P) });
  const [the, setThe] = useState<TrangThai>('cho_ghep');
  const [chon, setChon] = useState<Record<string, { sku: string; unit: string }>>({});
  const [dvt, setDvt] = useState<Record<string, ProductUnit[]>>({});
  const [themMa, setThemMa] = useState<{ id: string; n: number } | null>(null);
  const [tuChoi, setTuChoi] = useState<{ id: string; note: string } | null>(null);
  const [err, setErr] = useState('');
  const [dang, setDang] = useState(false);
  const all = (q.data ?? []).filter((r) => !chiMa?.length || chiMa.includes(r.code));
  const rows = all.filter((r) => r.status === the).sort((a, b) => Number(b.ton !== 0) - Number(a.ton !== 0));
  const daChon = rows.filter((r) => r.status === 'cho_ghep' && chon[r.id]?.sku && chon[r.id]?.unit);

  const lam = async (f: () => Promise<unknown>) => {
    setErr(''); setDang(true);
    try { await f(); setTuChoi(null); await q.refetch(); } catch (e) { setErr(errorText(e)); } finally { setDang(false); }
  };
  const chonMa = async (r: HangNcc, sku: string, unit?: string) => {
    if (!sku) { setChon((c) => { const n = { ...c }; delete n[r.id]; return n; }); return; }
    const us = dvt[sku] ?? (await purchaseApi.units([sku]))[sku] ?? [];
    setDvt((d) => ({ ...d, [sku]: us }));
    setChon((c) => ({ ...c, [r.id]: { sku, unit: unit && us.some((u) => u.unit === unit) ? unit : unitFor(us, r.nccUnit) ?? (us.length === 1 ? us[0]!.unit : '') } }));
  };
  const deNghi = (ds: HangNcc[]) => lam(async () => { for (const r of ds) await api.post(`${P}/${r.id}/propose`, chon[r.id]); setChon({}); });

  const oMa = (r: HangNcc) => {
    const c = chon[r.id];
    const goiY = (r.candidates ?? []).filter((x) => x.sku !== c?.sku).slice(0, 3);
    return (
      <div style={{ width: 290 }}>
        <ItemPicker canAdd only={(s) => !s.startsWith('~')} themNgay={themMa?.id === r.id ? themMa.n : 0} value={c?.sku ?? ''} onChange={(s) => void chonMa(r, s)} placeholder="Mã hàng bên mình…"
          addInitial={{ name: tenGoiY(r.nccName), unit: r.nccUnit || undefined, taxRate: r.taxRate ?? 8, ncc: { partnerCode: r.partnerCode, unit: r.nccUnit, price: r.lastPrice ?? null, validFrom: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), nccSku: r.nccSku } }} />
        {!c?.sku && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            {goiY.map((x) => (
              <button key={x.sku} type="button" className="btn btn-xs" title={`${x.sku} · ${x.name} — ${x.why}. Bấm để chọn`} onClick={() => void chonMa(r, x.sku, x.unit)}>
                {x.sku} · {x.name.length > 26 ? `${x.name.slice(0, 26)}…` : x.name} <span className={x.score >= 0.75 ? 'mh-ok' : 'muted'}>{Math.round(x.score * 100)}%</span>
              </button>
            ))}
            <button type="button" className="btn btn-xs btn-primary" title="Thêm mặt hàng mới: điền sẵn tên, ĐVT, thuế suất, giá mua theo NCC" onClick={() => setThemMa({ id: r.id, n: Date.now() })}>+ Tạo mã mới</button>
          </div>
        )}
      </div>
    );
  };
  const oDvt = (r: HangNcc) => {
    const c = chon[r.id];
    if (!c?.sku) return null;
    const us = dvt[c.sku] ?? [];
    return (
      <select className="input" style={{ height: 28, width: 100, ...(c.unit ? {} : { borderColor: 'var(--bad, #d33)' }) }} value={c.unit} title={`ĐVT bên mình tương ứng 1 ${r.nccUnit} của NCC`} onChange={(e) => setChon({ ...chon, [r.id]: { ...c, unit: e.target.value } })}>
        {!c.unit && <option value="">— ứng với "{r.nccUnit}" —</option>}
        {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (= ${u.ratio})` : ''}</option>)}
      </select>
    );
  };
  const chucNang = (r: HangNcc) => {
    if (r.status === 'cho_ghep') {
      const c = chon[r.id];
      return <button className="btn btn-sm btn-primary" disabled={!!khoa || dang || !c?.sku || !c?.unit} title={khoa ?? (!c?.sku || !c?.unit ? 'Chọn mã và ĐVT bên mình' : 'Lập phiếu đề nghị ghép')} onClick={() => void deNghi([r])}>Đề nghị</button>;
    }
    if (r.status !== 'cho_duyet') return null;
    if (tuChoi?.id === r.id) return (
      <span style={{ display: 'inline-flex', gap: 4 }}>
        <input className="input" style={{ width: 160 }} autoFocus placeholder="Lý do từ chối" value={tuChoi.note} onChange={(e) => setTuChoi({ ...tuChoi, note: e.target.value })} />
        <button className="btn btn-sm" disabled={dang || tuChoi.note.trim().length < 3} title={tuChoi.note.trim().length < 3 ? 'Ghi lý do từ chối' : 'Trả về chờ ghép'} onClick={() => void lam(() => api.post(`${P}/${r.id}/reject`, { note: tuChoi.note }))}>Từ chối</button>
        <button className="btn btn-sm" onClick={() => setTuChoi(null)}>Huỷ</button>
      </span>
    );
    return <><button className="btn btn-sm btn-primary" disabled={!!khoa || dang} title={khoa ?? 'Duyệt: hoá đơn sau tự nhận mã mình, tồn mã tạm chuyển sang mã mình'} onClick={() => void lam(() => api.post(`${P}/${r.id}/approve`, {}))}>Duyệt</button>{' '}
      <button className="btn btn-sm" disabled={!!khoa || dang} title={khoa ?? 'Trả về chờ ghép, ghi lý do'} onClick={() => setTuChoi({ id: r.id, note: '' })}>Từ chối</button></>;
  };

  const cols: Column<HangNcc>[] = [
    { key: 'partnerName', header: 'NCC', width: 140, hidden: true },
    { key: 'nccSku', header: 'Mã nhà cung cấp', type: 'code', width: 90 },
    { key: 'nccName', header: 'Tên hàng NCC', width: 260, render: (r) => <>{r.nccName}<div className="muted" style={{ fontSize: 11 }}>{r.partnerName}</div></> },
    { key: 'nccUnit', header: 'ĐVT NCC', width: 60 },
    { key: 'ton', header: 'Tồn', type: 'qty', width: 60, title: 'Số lượng còn trong kho dưới mã tạm (ĐVT NCC)' },
    ...(the === 'cho_ghep'
      ? [{ key: 'ma', header: 'Mã hàng bên mình', width: 300, noFilter: true, noSort: true, render: oMa }, { key: 'dvt', header: 'ĐVT bên mình', width: 110, noFilter: true, noSort: true, render: oDvt }] as Column<HangNcc>[]
      : [{ key: 'ghep', header: the === 'da_ghep' ? 'Mã bên mình' : 'Đề nghị ghép vào', width: 200, value: (r) => r.targetSku ?? r.proposedSku ?? '',
          render: (r) => <>{r.status === 'da_ghep' ? ma(r.targetSku, r.targetUnit, r.ratio) : ma(r.proposedSku, r.proposedUnit, r.proposedRatio)}
            {r.status === 'da_ghep' && r.reclassDocs.length > 0 && <div className="muted" style={{ fontSize: 11 }}>{r.reclassDocs.map((d) => d.docNo).join(' · ')}</div>}</> },
        { key: 'nguoi', header: the === 'da_ghep' ? 'Người duyệt' : 'Người đề nghị', width: 130, value: (r) => (the === 'da_ghep' ? r.mappedName : r.proposedName) ?? '',
          render: (r) => { const t = the === 'da_ghep' ? r.mappedAt : r.proposedAt; return <>{the === 'da_ghep' ? r.mappedName : r.proposedName}<div className="muted" style={{ fontSize: 11 }}>{t ? dmy(t.slice(0, 10)) : ''}</div></>; } }] as Column<HangNcc>[]),
    { key: 'note', header: 'Ghi chú', width: 160, hidden: true, title: 'Lý do từ chối / ghi chú đề nghị' },
    { key: 'code', header: 'Mã tạm', type: 'code', width: 90, hidden: true, title: 'Mã tạm phần mềm cấp khi nhập kho hàng chưa ghép' },
    { key: 'kho', header: 'Kho', width: 90, hidden: true, value: (r) => r.kho.join(', ') },
    { key: 'lastPrice', header: 'Giá mua gần nhất', type: 'money', width: 120, hidden: true, value: (r) => r.lastPrice ?? null, render: (r) => (r.lastPrice ? vnd(r.lastPrice) : '') },
    { key: 'cn', header: 'Chức năng', width: the === 'cho_duyet' ? 170 : 100, noFilter: true, noSort: true, render: chucNang },
  ];

  return (
    <Modal wide title="Hàng NCC chưa ghép mã" onClose={onClose} footer={<>
      {the === 'cho_ghep' && <button className="btn btn-primary" disabled={!!khoa || dang || !daChon.length} title={khoa ?? (daChon.length ? 'Lập phiếu đề nghị ghép cho các dòng đã chọn mã' : 'Chọn mã và ĐVT bên mình ở các dòng')} onClick={() => void deNghi(daChon)}>Đề nghị {daChon.length || ''} dòng đã chọn</button>}
      <button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full">
        <div className="hd-loc" role="tablist" style={{ marginBottom: 6 }}>
          {THE.map((x) => (
            <button key={x.k} type="button" role="tab" aria-selected={the === x.k} className={`hd-loc-the${the === x.k ? ' dang' : ''}`} onClick={() => { setThe(x.k); setTuChoi(null); }}>
              {x.t} <b>{all.filter((r) => r.status === x.k).length}</b>
            </button>
          ))}
        </div>
        {err && <div className="alert alert-bad">{err}</div>}
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey={`mh22-chua-ghep-${the}`} rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight="60vh"
            emptyText={the === 'cho_ghep' ? 'Không có hàng NCC chờ ghép.' : the === 'cho_duyet' ? 'Không có đề nghị chờ duyệt.' : 'Chưa ghép hàng nào.'} />
        )}
      </div>
    </Modal>
  );
}
