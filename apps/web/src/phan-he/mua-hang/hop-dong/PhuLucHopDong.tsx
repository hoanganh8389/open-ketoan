// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: bước Phụ lục, điều chỉnh của hợp đồng — danh sách phụ lục, lập phụ lục (trường cũ → mới,
// ngày hiệu lực, lý do), Gửi duyệt · Duyệt (áp vào hợp đồng) · Từ chối · Huỷ (đóng góp)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Field, Loading, Modal, NumInput } from '@/components/ui';
import { P, today, vnd, type ContractRow } from '../du-lieu';
import { ghiLoiForm } from '@/lib/kiemForm';
import { useHoiLyDo } from '@/components/HopLyDo';
import { NgayInput } from '@/components/NgayInput';

interface Truong { label: string; kieu: 'date' | 'number' | 'int' | 'pct' | 'text' | 'bool' | 'enum' | 'pctMap'; max?: number; options?: Record<string, string> }
interface PhuLuc {
  id: string; appendixNo: string; kind: string; effectiveDate: string; reason: string; status: string;
  changes: { field: string; label: string; old: unknown; new: unknown }[];
  createdBy: string; createdAt: string; submittedBy: string; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
}
interface DuLieu { rows: PhuLuc[]; fields: Record<string, Truong>; kinds: Record<string, string> }
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-warn'], approved: ['Đã duyệt', 'badge-ok'], cancelled: ['Đã huỷ', 'badge-bad'] };
const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

function hien(t: Truong | undefined, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return !v.length ? '—' : typeof v[0] === 'object' ? (v as { title: string; content: string }[]).map((x) => `${x.title}: ${x.content}`).join('; ') : v.length > 12 ? `${v.length} mã` : v.join(', ');
  // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % theo nhãn: "nhãn x%" (đóng góp)
  if (typeof v === 'object') { const e = Object.entries(v as Record<string, number>); return e.length ? e.map(([k, n]) => `${k} ${n}%`).join(', ') : '—'; }
  if (!t) return String(v);
  if (t.kieu === 'date') return dmy(String(v));
  if (t.kieu === 'bool') return v ? 'Có' : 'Không';
  if (t.kieu === 'enum') return t.options?.[String(v)] ?? String(v);
  if (t.kieu === 'number') return vnd(Number(v));
  if (t.kieu === 'pct') return `${v}%`;
  return String(v);
}

export function PhuLucHopDong({ contract, coSua, coDuyet, gon }: { contract: ContractRow; coSua: boolean; coDuyet: boolean; /** Hiện ở trang Thông tin hợp đồng: chỉ danh sách (điều chỉnh tự lập phụ lục qua nút Điều chỉnh), không nút Lập phụ lục, không đoạn giải thích. */ gon?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-appendices', contract.code], queryFn: () => api.get<DuLieu>(`${P}/contracts/appendices`, { code: contract.code }) });
  const [mo, setMo] = useState<PhuLuc | 'moi' | null>(null);
  const [err, setErr] = useState('');
  const lam = useMutation({
    mutationFn: ({ id, act, reason }: { id: string; act: 'submit' | 'approve' | 'reject' | 'cancel'; reason?: string }) => api.post(`${P}/contracts/appendices/${act}`, { id, reason: reason ?? '' }),
    onSuccess: () => { setErr(''); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-appendices'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); },
    onError: (e) => setErr(errorText(e)),
  });
  const lyDo = useHoiLyDo();
  const chuyen = async (p: PhuLuc, act: 'submit' | 'approve' | 'reject' | 'cancel') => {
    if (act === 'reject' || act === 'cancel') { const r = await lyDo.hoi(act === 'reject' ? { title: `Từ chối phụ lục ${p.appendixNo}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa' } : { title: `Huỷ phụ lục ${p.appendixNo}`, label: 'Lý do huỷ' }); if (r === null) return; lam.mutate({ id: p.id, act, reason: r }); return; }
    if (act === 'approve' && !window.confirm(`Duyệt phụ lục ${p.appendixNo}? Thay đổi áp vào hợp đồng ngay.`)) return;
    lam.mutate({ id: p.id, act });
  };
  if (!q.data) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const d = q.data;
  const choLap = contract.status === 'active';
  return (
    <div>
      {lyDo.hop}
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
        {coSua && !gon && <button className="btn btn-primary btn-sm" disabled={!choLap} title={choLap ? 'Điều chỉnh thời hạn, giá trị, thanh toán, điều khoản — có duyệt' : 'Chỉ lập phụ lục cho hợp đồng Đang hiệu lực (hợp đồng nháp thì sửa thẳng)'} onClick={() => setMo('moi')}><Plus size={13} /> Lập phụ lục</button>}
        {!gon && <span className="muted" style={{ fontSize: 12 }}>Hợp đồng đã duyệt: thời hạn, giá trị, thanh toán, đổi trả, phạt, giao nhận chỉ điều chỉnh bằng phụ lục. Phụ lục được duyệt thì áp vào hợp đồng; chứng từ đã lập giữ nguyên.</span>}
      </div>
      <ErrorBox error={err || null} />
      {/* [2026-11-30 08:30 AM Nguyễn Văn Thủy] bảng phụ lục gọn 5 cột, không tràn khung (lý do dưới nội dung, người lập / duyệt dưới tình trạng, nút xuống dòng) (đóng góp) */}
      <div style={{ overflowX: 'auto' }}>
      <table className="mh-mini" style={{ width: '100%', tableLayout: 'fixed' }}>
        <thead><tr><th style={{ width: 70 }}>Số</th><th style={{ width: 100 }}>Hiệu lực từ</th><th>Nội dung thay đổi</th><th style={{ width: 200 }}>Tình trạng</th><th style={{ width: 170 }} /></tr></thead>
        <tbody>
          {d.rows.map((p) => (
            <tr key={p.id}>
              <td className="mono">{p.appendixNo}</td>
              <td>{dmy(p.effectiveDate)}</td>
              <td style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>{p.changes.map((c) => <div key={c.field}><b>{c.label}</b>: {hien(d.fields[c.field], c.old)} → <b>{hien(d.fields[c.field], c.new)}</b></div>)}
                <div className="muted" style={{ marginTop: 2 }}>Lý do: {p.reason}</div>{p.rejectReason && <div className="mh-bad">Từ chối: {p.rejectReason}</div>}{p.cancelReason && <div className="muted">Huỷ: {p.cancelReason}</div>}</td>
              <td><span className={`badge ${TT[p.status]?.[1] ?? ''}`}>{TT[p.status]?.[0] ?? p.status}</span>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Lập: {p.createdBy}{p.submittedBy ? ` · gửi: ${p.submittedBy}` : ''}{p.approvedBy ? ` · duyệt: ${p.approvedBy} ${dmy(p.approvedAt)}` : ''}</div></td>
              <td><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {p.status === 'draft' && coSua && <><button className="btn btn-xs btn-primary" disabled={lam.isPending} onClick={() => void chuyen(p, 'submit')}>Gửi duyệt</button><button className="btn btn-xs" onClick={() => setMo(p)}>Sửa</button><button className="btn btn-xs" onClick={() => void chuyen(p, 'cancel')}>Huỷ</button></>}
                {p.status === 'pending' && coDuyet && <><button className="btn btn-xs btn-primary" disabled={lam.isPending} onClick={() => void chuyen(p, 'approve')}>Phê duyệt</button><button className="btn btn-xs" onClick={() => void chuyen(p, 'reject')}>Từ chối</button></>}
                {p.status === 'pending' && coSua && !coDuyet && <button className="btn btn-xs" onClick={() => void chuyen(p, 'cancel')}>Huỷ</button>}
              </div></td>
            </tr>
          ))}
          {!d.rows.length && <tr><td colSpan={5} className="muted">Chưa có phụ lục.</td></tr>}
        </tbody>
      </table>
      </div>
      {mo && <PhuLucForm contract={contract} fields={d.fields} kinds={d.kinds} value={mo === 'moi' ? null : mo} onClose={() => setMo(null)} />}
    </div>
  );
}

function PhuLucForm({ contract, fields, kinds, value, onClose }: { contract: ContractRow; fields: Record<string, Truong>; kinds: Record<string, string>; value: PhuLuc | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState(value?.kind ?? 'thoi-han');
  const [hieuLuc, setHieuLuc] = useState(value?.effectiveDate ?? today());
  const [lyDo, setLyDo] = useState(value?.reason ?? '');
  const [dong, setDong] = useState<{ field: string; value: unknown }[]>(value ? value.changes.map((c) => ({ field: c.field, value: c.new })) : [{ field: 'endDate', value: contract.endDate ?? '' }]);
  const cu = (f: string) => (contract as unknown as Record<string, unknown>)[f];
  const ghi = useMutation({
    mutationFn: () => api.put(`${P}/contracts/appendices`, { ...(value ? { id: value.id } : {}), contractCode: contract.code, kind, effectiveDate: hieuLuc, reason: lyDo, changes: dong }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-appendices'] }); onClose(); },
    onError: (e) => ghiLoiForm('purchase/contracts/appendices', [errorText(e)], { key: contract.code, code: 'HD-PL-GHI' }),
  });
  const set = (i: number, p: Partial<{ field: string; value: unknown }>) => setDong(dong.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const oNhap = (i: number) => {
    const f = fields[dong[i]!.field];
    const v = dong[i]!.value;
    if (!f) return null;
    if (f.kieu === 'date') return <NgayInput className="input" value={String(v ?? '')} onChange={(e) => set(i, { value: e.target.value })} />;
    if (f.kieu === 'bool') return <label className="checkbox"><input type="checkbox" checked={Boolean(v)} onChange={(e) => set(i, { value: e.target.checked })} /> Có</label>;
    if (f.kieu === 'enum') return <select className="select input" value={String(v ?? '')} onChange={(e) => set(i, { value: e.target.value })}>{Object.entries(f.options ?? {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
    if (f.kieu === 'pctMap') {
      const m = v && typeof v === 'object' ? (v as Record<string, number>) : {};
      const ds = [...new Set([...contract.brandCodes, ...Object.keys(m)])];
      if (!ds.length) return <span className="muted">Hợp đồng chưa có nhãn — khai nhãn trước</span>;
      return <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{ds.map((b) => <span key={b} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span className="mono">{b}</span><span style={{ width: 64 }}><NumInput value={m[b] ?? null} decimals={2} onChange={(n) => { const x = { ...m }; if (n) x[b] = n; else delete x[b]; set(i, { value: x }); }} /></span>%</span>)}</span>;
    }
    if (f.kieu === 'text') return <input className="input" value={String(v ?? '')} onChange={(e) => set(i, { value: e.target.value })} />;
    return <NumInput value={v === null || v === '' || v === undefined ? null : Number(v)} decimals={f.kieu === 'pct' ? 2 : 0} onChange={(n) => set(i, { value: n })} />;
  };
  const thieu = !lyDo.trim() ? 'Nhập lý do điều chỉnh' : !dong.length ? 'Thêm ít nhất một thay đổi' : !hieuLuc ? 'Nhập ngày hiệu lực' : '';
  return (
    <Modal wide title={value ? `Phụ lục ${value.appendixNo} — hợp đồng ${contract.code}` : `Lập phụ lục — hợp đồng ${contract.code}`} onClose={onClose} helpKey="hop-dong-phu-luc"
      footer={<>{thieu && <span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>{thieu}</span>}<button className="btn btn-primary" disabled={Boolean(thieu) || ghi.isPending} title={thieu || undefined} onClick={() => ghi.mutate()}>Lưu nháp</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
      <Field label="Loại điều chỉnh"><select className="select input" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <Field label="Hiệu lực từ (*)" tip="Ngày phụ lục bắt đầu áp dụng; chứng từ đã lập trước giữ nguyên"><NgayInput className="input" value={hieuLuc} onChange={(e) => setHieuLuc(e.target.value)} /></Field>
      <Field label="Lý do điều chỉnh (*)" full><input className="input" value={lyDo} placeholder="vd Theo thoả thuận bổ sung với nhà cung cấp ngày …" onChange={(e) => setLyDo(e.target.value)} /></Field>
      <div className="field full">
        <label>Thay đổi</label>
        <table className="mh-mini" style={{ width: '100%' }}>
          <thead><tr><th style={{ width: 240 }}>Điều khoản</th><th>Đang là</th><th style={{ width: 280 }}>Thành</th><th /></tr></thead>
          <tbody>{dong.map((x, i) => (
            <tr key={i}>
              <td><select className="select input" value={x.field} onChange={(e) => set(i, { field: e.target.value, value: cu(e.target.value) ?? '' })}>
                {Object.entries(fields).filter(([k]) => k === x.field || !dong.some((y) => y.field === k)).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</select></td>
              <td className="muted">{hien(fields[x.field], cu(x.field))}</td>
              <td>{oNhap(i)}</td>
              <td><button type="button" className="btn btn-xs btn-ghost" title="Bỏ dòng" onClick={() => setDong(dong.filter((_, k) => k !== i))}><X size={11} /></button></td>
            </tr>))}</tbody>
        </table>
        <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} disabled={dong.length >= Object.keys(fields).length} onClick={() => { const f = Object.keys(fields).find((k) => !dong.some((y) => y.field === k))!; setDong([...dong, { field: f, value: cu(f) ?? '' }]); }}><Plus size={13} /> Thêm thay đổi</button>
      </div>
    </Modal>
  );
}
