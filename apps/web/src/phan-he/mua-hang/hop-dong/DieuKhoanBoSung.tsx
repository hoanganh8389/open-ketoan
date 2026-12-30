/**
 * Điều khoản bổ sung hợp đồng — yêu cầu 11 "Mở rộng điều khoản hợp đồng".
 * [2026-12-16 Nguyễn Văn Thủy] HD-DK — nhập tự do (tiêu đề + nội dung nhiều dòng) hoặc chèn từ danh mục mẫu (chép nội dung, sửa riêng);
 *   lỗi báo ngay cạnh ô, cùng quy tắc với máy chủ (dòng mới / đã sửa đủ tiêu đề + nội dung; 50 dòng, 200 / 2.000 ký tự; dòng trống bỏ qua);
 *   danh mục mẫu theo bộ sổ: người quản trị thêm / sửa / ngừng — ngừng hoặc sửa mẫu không đổi hợp đồng đã lưu (đóng góp)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Modal } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { useScreenActions } from '@/lib/screenActions';
import { P } from '../du-lieu';
import './dieu-khoan.css';
import { num } from '@/lib/format';

export interface DieuKhoan { title: string; content: string }
export interface MauDk { code: string; title: string; content: string; isActive: boolean; updatedAt?: string; updatedBy?: string }
export const DK_MAX = { dong: 50, tieuDe: 200, noiDung: 2000 } as const;
const GOI_Y = ['Địa điểm giao hàng', 'Chi phí vận chuyển', 'Lãi chậm thanh toán', 'Phạt vi phạm', 'Hợp tác truyền thông', 'Livestream', 'Trưng bày'];
/** Tiêu đề trùng mục đã có ô riêng → chỉ chỗ khai đúng (để phần mềm còn tính). */
const O_CHUAN: [RegExp, string][] = [
  [/thanh to[aá]n|c[oô]ng n[ợo]|h[aạ]n tr[aả]/i, 'Đã có ô riêng: Điều khoản thanh toán (Giá và chính sách)'],
  [/h[aạ]n m[ứu]c/i, 'Đã có ô riêng: Hạn mức công nợ (Giá và chính sách)'],
  [/đ[oổ]i tr[aả]|tr[aả] h[aà]ng/i, 'Đã có ô riêng: Đổi trả (Điều khoản chuẩn)'],
  [/đ[aặ]t c[oọ]c|k[yý] qu[yỹ]/i, 'Đã có ô riêng: Tiền đặt cọc (Điều khoản chuẩn)'],
];
export const goiYOChuan = (title: string) => O_CHUAN.find(([re]) => re.test(title))?.[1] ?? '';
const khoa = (t: DieuKhoan) => `${t.title.trim()}\u0000${t.content.trim()}`;

/** Lỗi từng dòng (cùng quy tắc máy chủ). `goc` = danh sách đang lưu: dòng cũ giữ nguyên không bắt lỗi. */
export function loiDieuKhoan(ds: DieuKhoan[], goc: DieuKhoan[]) {
  const cu = new Set(goc.map(khoa)); const dong: Record<number, { title?: string; content?: string }> = {}; const list: string[] = [];
  let n = 0;
  ds.forEach((t, i) => {
    const tieu = t.title.trim(); const nd = t.content.trim();
    if (!tieu && !nd) return; n++;
    const e: { title?: string; content?: string } = {};
    if (tieu.length > DK_MAX.tieuDe) e.title = `Tối đa ${DK_MAX.tieuDe} ký tự`;
    if (nd.length > DK_MAX.noiDung) e.content = `Tối đa ${num(DK_MAX.noiDung)} ký tự (đang ${num(nd.length)})`;
    if (!cu.has(khoa(t))) { if (!tieu) e.title = 'Nhập tiêu đề'; if (!nd) e.content = 'Nhập nội dung'; }
    if (e.title || e.content) { dong[i] = e; list.push(`Điều khoản bổ sung dòng ${i + 1}: ${[e.title, e.content].filter(Boolean).join(', ').toLowerCase()}`); }
  });
  if (n > DK_MAX.dong) list.unshift(`Tối đa ${DK_MAX.dong} điều khoản bổ sung (đang ${n})`);
  return { dong, list };
}

export const useMauDk = () => useQuery({ queryKey: ['mua-hang', 'mau-dieu-khoan'], queryFn: () => api.get<MauDk[]>(`${P}/contract-term-templates`), staleTime: 60_000 });

/** Ô nội dung tự giãn theo số dòng. */
function ONoiDung({ value, onChange, loi, placeholder }: { value: string; onChange: (s: string) => void; loi?: string; placeholder?: string }) {
  const r = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = r.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + 2, 320)}px`; } }, [value]);
  return <textarea ref={r} className="input dk-nd" rows={2} value={value} placeholder={placeholder} aria-invalid={Boolean(loi)} onChange={(e) => onChange(e.target.value)} />;
}

/** Vùng nhập trên form hợp đồng (M01). */
export function DieuKhoanBoSung({ ds, onChange, goc, daKiem }: { ds: DieuKhoan[]; onChange: (ds: DieuKhoan[]) => void; goc: DieuKhoan[]; daKiem: boolean }) {
  const [chonMau, setChonMau] = useState(false);
  const [moi, setMoi] = useState<Set<number>>(new Set()); // dòng đã chạm: báo lỗi ngay khi rời ô, không đợi bấm Ghi
  const { dong } = loiDieuKhoan(ds, goc);
  const gocKhoa = useMemo(() => new Set(goc.map(khoa)), [goc]);
  const sua = (i: number, p: Partial<DieuKhoan>) => onChange(ds.map((t, k) => (k === i ? { ...t, ...p } : t)));
  const day = ds.filter((t) => t.title.trim() || t.content.trim()).length >= DK_MAX.dong;
  const them = (rows: DieuKhoan[]) => onChange([...ds.filter((t) => t.title.trim() || t.content.trim()), ...rows].slice(0, Math.max(DK_MAX.dong, ds.length)));
  return (
    <div className="field full dk-vung">
      <div className="dk-dau">
        <button type="button" className="btn btn-sm" disabled={day} title={day ? `Tối đa ${DK_MAX.dong} điều khoản` : 'Thêm một điều khoản nhập tay'} onClick={() => onChange([...ds, { title: '', content: '' }])}><Plus size={13} /> Thêm điều khoản</button>
        <button type="button" className="btn btn-sm btn-primary" disabled={day} title={day ? "Đã đủ số điều khoản tối đa" : undefined} onClick={() => setChonMau(true)}>Chọn từ danh mục</button>
        <span className="dk-goi">{GOI_Y.filter((t) => !ds.some((o) => o.title === t)).map((t) => <button key={t} type="button" className="dk-chip" disabled={day} title={`Thêm dòng "${t}"`} onClick={() => onChange([...ds, { title: t, content: '' }])}>+ {t}</button>)}</span>
      </div>
      {ds.map((t, i) => {
        const e = daKiem || moi.has(i) ? dong[i] : undefined; const goiY = gocKhoa.has(khoa(t)) ? '' : goiYOChuan(t.title);
        return <div key={i} className="dk-dong">
          <span className="dk-so">{i + 1}</span>
          <div className={`dk-o dk-tieu${e?.title ? ' o-loi' : ''}`}><label>Tiêu đề</label>
            <input className="input" value={t.title} maxLength={DK_MAX.tieuDe + 50} placeholder="Vd: Bảo trì phát sinh" aria-invalid={Boolean(e?.title)} onBlur={() => setMoi(new Set(moi).add(i))} onChange={(ev) => sua(i, { title: ev.target.value })} />
            {e?.title && <small className="dk-loi">{e.title}</small>}
            {!e?.title && goiY && <small className="dk-goi-y">{goiY}</small>}
          </div>
          <div className={`dk-o dk-noi${e?.content ? ' o-loi' : ''}`} onBlur={() => setMoi(new Set(moi).add(i))}><label>Nội dung {t.content.length > DK_MAX.noiDung * 0.9 && <span className={t.content.trim().length > DK_MAX.noiDung ? 'dk-loi' : 'muted'}>{num(t.content.trim().length)}/{num(DK_MAX.noiDung)}</span>}</label>
            <ONoiDung value={t.content} placeholder="Nội dung thoả thuận (xuống dòng được)" loi={e?.content} onChange={(s) => sua(i, { content: s })} />
            {e?.content && <small className="dk-loi">{e.content}</small>}
          </div>
          <button type="button" className="btn btn-xs dk-bo" title="Bỏ điều khoản này" onClick={() => onChange(ds.filter((_, k) => k !== i))}><X size={12} /> Bỏ</button>
        </div>;
      })}
      {!ds.length && <div className="dk-trong">Chưa có điều khoản bổ sung. Hợp đồng vẫn ghi được khi để trống.</div>}
      <div className="dk-chan muted">Nội dung để ghi nhận, tra cứu thoả thuận — tiền phạt, lãi, hạn trả vẫn tính theo các ô chuẩn.</div>
      {chonMau && <ChonMauDk daCo={ds} onClose={() => setChonMau(false)} onChen={(rows) => { them(rows); setChonMau(false); }} toiDa={DK_MAX.dong - ds.filter((t) => t.title.trim() || t.content.trim()).length} />}
    </div>
  );
}

const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Chọn mẫu đang dùng, xem nội dung, chèn (M03). */
function ChonMauDk({ daCo, onClose, onChen, toiDa }: { daCo: DieuKhoan[]; onClose: () => void; onChen: (rows: DieuKhoan[]) => void; toiDa: number }) {
  const q = useMauDk(); const tt = useScreenActions('mua-hang.hop-dong');
  const [tim, setTim] = useState(''); const [chon, setChon] = useState<string[]>([]); const [xem, setXem] = useState<string | null>(null); const [quanLy, setQuanLy] = useState(false);
  const ds = (q.data ?? []).filter((m) => m.isActive && (!tim || bo(`${m.code} ${m.title} ${m.content}`).includes(bo(tim))));
  const mau = (q.data ?? []).find((m) => m.code === (xem ?? chon[chon.length - 1] ?? ds[0]?.code));
  const vuot = chon.length > toiDa;
  return <Modal wide title="Chọn mẫu điều khoản bổ sung" onClose={onClose}
    footer={<>{tt.termTemplate && <button type="button" className="btn btn-link" style={{ marginRight: 'auto' }} onClick={() => setQuanLy(true)}>Quản lý mẫu</button>}
      {vuot && <span className="dk-loi" style={{ marginRight: 8 }}>Chỉ còn chèn được {toiDa} điều khoản</span>}
      <button type="button" className="btn btn-primary" disabled={!chon.length || vuot} title={!chon.length ? "Tích ít nhất một mẫu để chèn" : vuot ? "Chèn thêm sẽ vượt số điều khoản tối đa — bỏ bớt" : undefined} onClick={() => onChen(chon.map((c) => (q.data ?? []).find((m) => m.code === c)!).filter(Boolean).map((m) => ({ title: m.title, content: m.content })))}>Chèn vào hợp đồng{chon.length ? ` (${chon.length})` : ''}</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button></>}>
    <div className="full dk-mau">
      <input type="search" className="input" autoFocus value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm theo mã, tiêu đề, nội dung" />
      <div className="dk-mau-2">
        <div className="dk-mau-ds">
          {q.isLoading ? <div className="muted" style={{ padding: 12 }}>Đang tải…</div> : !ds.length ? <div className="dk-trong">{(q.data ?? []).some((m) => m.isActive) ? 'Không thấy mẫu phù hợp.' : 'Chưa có mẫu đang dùng.'}{tt.termTemplate && <> <button type="button" className="btn btn-link" onClick={() => setQuanLy(true)}>Thêm mẫu</button></>}</div>
            : ds.map((m) => { const co = chon.includes(m.code); const trung = daCo.some((t) => t.title.trim() === m.title.trim());
              return <label key={m.code} className={`dk-mau-dong${co ? ' on' : ''}`} onMouseEnter={() => setXem(m.code)} onMouseLeave={() => setXem(null)}>
                <input type="checkbox" checked={co} onChange={() => setChon(co ? chon.filter((c) => c !== m.code) : [...chon, m.code])} />
                <span><b>{m.title}</b><small className="mono">{m.code}{trung ? ' · đã có trên hợp đồng' : ''}</small></span>
              </label>; })}
        </div>
        <div className="dk-mau-xem">{mau ? <><small className="muted">Nội dung sẽ chèn · {mau.code}</small><b>{mau.title}</b><p>{mau.content}</p><small className="muted">Chèn xong sửa riêng được cho hợp đồng này.</small></> : <span className="muted">Chọn mẫu để xem nội dung.</span>}</div>
      </div>
    </div>
    {quanLy && <DanhMucMauDk onClose={() => setQuanLy(false)} />}
  </Modal>;
}

/** Danh mục mẫu điều khoản bổ sung (M02): tìm, lọc trạng thái, thêm / sửa / ngừng. */
export function DanhMucMauDk({ onClose }: { onClose: () => void }) {
  const q = useMauDk(); const qc = useQueryClient(); const manHd = useScreenActions('mua-hang.hop-dong'); const duocSua = manHd.termTemplate;
  const [tim, setTim] = useState(''); const [tt, setTt] = useState<'' | 'on' | 'off'>('');
  const [sua, setSua] = useState<(MauDk & { goc?: string }) | null>(null);
  const [loi, setLoi] = useState<Record<string, string>>({}); const [loiChung, setLoiChung] = useState(''); const [busy, setBusy] = useState(false); const [bao, setBao] = useState('');
  const ds = useMemo(() => (q.data ?? []).filter((m) => (!tt || (tt === 'on') === m.isActive) && (!tim || bo(`${m.code} ${m.title}`).includes(bo(tim)))), [q.data, tim, tt]);
  const kiem = (m: MauDk & { goc?: string }) => {
    const l: Record<string, string> = {};
    if (!m.code.trim()) l.code = 'Nhập mã mẫu'; else if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(m.code.trim())) l.code = 'Chữ không dấu, số, . _ -';
    else if ((q.data ?? []).some((x) => x.code === m.code.trim().toUpperCase() && x.code !== m.goc)) l.code = 'Mã đã có';
    if (!m.title.trim()) l.title = 'Nhập tiêu đề'; else if (m.title.trim().length > DK_MAX.tieuDe) l.title = `Tối đa ${DK_MAX.tieuDe} ký tự`;
    if (!m.content.trim()) l.content = 'Nhập nội dung mặc định'; else if (m.content.trim().length > DK_MAX.noiDung) l.content = `Tối đa ${num(DK_MAX.noiDung)} ký tự`;
    return l;
  };
  const luu = async (m: MauDk & { goc?: string }) => {
    const l = kiem(m); setLoi(l); setLoiChung(''); if (Object.keys(l).length) return;
    setBusy(true);
    try { await api.put(`${P}/contract-term-templates`, { goc: m.goc, code: m.code, title: m.title, content: m.content, isActive: m.isActive }); await qc.invalidateQueries({ queryKey: ['mua-hang', 'mau-dieu-khoan'] }); setBao(`Đã lưu mẫu ${m.code.trim().toUpperCase()}`); setSua(null); }
    catch (e) { setLoiChung(errorText(e)); } finally { setBusy(false); }
  };
  const doiTt = (m: MauDk) => void luu({ ...m, goc: m.code, isActive: !m.isActive });
  return <Modal wide title="Danh mục mẫu điều khoản bổ sung" onClose={onClose}
    footer={<><span className="muted" style={{ marginRight: 'auto', fontSize: 12.5 }}>Ngừng hoặc sửa mẫu không đổi hợp đồng đã lưu.</span><button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
    <div className="full dk-dm">
      <div className="dk-dm-loc">
        <input type="search" className="input" value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm theo mã hoặc tiêu đề" />
        <div className="dk-seg">{([['', 'Tất cả'], ['on', 'Đang dùng'], ['off', 'Ngừng dùng']] as const).map(([k, l]) => <button key={k} type="button" className={tt === k ? 'on' : ''} onClick={() => setTt(k)}>{l}</button>)}</div>
        {duocSua && <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={() => { setLoi({}); setLoiChung(''); setSua({ code: '', title: '', content: '', isActive: true }); }}><Plus size={13} /> Thêm mẫu</button>}
      </div>
      {bao && <div className="alert alert-ok">{bao}</div>}
      <table /* vf-ngoai-le: bảng chọn mẫu điều khoản có tích chọn */ className="dk-bang"><thead><tr><th style={{ width: 150 }}>Mã mẫu</th><th style={{ width: 220 }}>Tiêu đề</th><th>Nội dung mặc định</th><th style={{ width: 120 }}>Trạng thái</th>{duocSua && <th style={{ width: 150 }} />}</tr></thead>
        <tbody>{ds.map((m) => <tr key={m.code} className={sua?.goc === m.code ? 'on' : ''}>
          <td className="mono">{m.code}</td><td><b>{m.title}</b></td><td className="dk-cat" title={m.content}>{m.content}</td>
          <td><span className={`dk-tt ${m.isActive ? 'on' : 'off'}`}>{m.isActive ? 'Đang dùng' : 'Ngừng dùng'}</span></td>
          {duocSua && <td className="r"><button type="button" className="cstm-link" onClick={() => { setLoi({}); setLoiChung(''); setSua({ ...m, goc: m.code }); }}>Sửa</button> · <button type="button" className="cstm-link" disabled={busy} onClick={() => doiTt(m)}>{m.isActive ? 'Ngừng' : 'Dùng lại'}</button></td>}
        </tr>)}
          {!ds.length && <tr><td colSpan={duocSua ? 5 : 4} className="dk-trong">{q.isLoading ? 'Đang tải…' : (q.data ?? []).length ? 'Không thấy mẫu phù hợp.' : 'Chưa có mẫu. Bấm "+ Thêm mẫu" để khai điều khoản hay dùng.'}</td></tr>}
        </tbody></table>
      {sua && <div className="dk-sua">
        <b>{sua.goc ? `Sửa mẫu ${sua.goc}` : 'Thêm mẫu'}</b>
        {loiChung && <div className="alert alert-bad">{loiChung}</div>}
        <div className="dk-sua-o">
          <div className={`dk-o${loi.code ? ' o-loi' : ''}`} style={{ width: 140 }}><label>Mã mẫu (*)</label><input className="input mono" value={sua.code} disabled={Boolean(sua.goc)} title={sua.goc ? "Mã đã dùng, không đổi được" : undefined} placeholder="BT-01" onChange={(e) => setSua({ ...sua, code: e.target.value.toUpperCase() })} />{loi.code && <small className="dk-loi">{loi.code}</small>}</div>
          <div className={`dk-o${loi.title ? ' o-loi' : ''}`} style={{ flex: '0 0 260px' }}><label>Tiêu đề (*)</label><input className="input" value={sua.title} placeholder="Bảo trì phát sinh" onChange={(e) => setSua({ ...sua, title: e.target.value })} />{loi.title && <small className="dk-loi">{loi.title}</small>}</div>
          <div className={`dk-o${loi.content ? ' o-loi' : ''}`} style={{ flex: 1 }}><label>Nội dung mặc định (*)</label><ONoiDung value={sua.content} placeholder="Nội dung chèn vào hợp đồng" onChange={(s) => setSua({ ...sua, content: s })} />{loi.content && <small className="dk-loi">{loi.content}</small>}</div>
        </div>
        <div className="dk-sua-nut"><label className="checkbox"><input type="checkbox" checked={sua.isActive} onChange={(e) => setSua({ ...sua, isActive: e.target.checked })} /> Đang dùng</label>
          <button type="button" className="btn" onClick={() => setSua(null)}>Huỷ</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void luu(sua)}>{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button></div>
      </div>}
    </div>
  </Modal>;
}
