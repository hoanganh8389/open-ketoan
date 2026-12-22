// [2026-12-02 11:06 AM kiennt] NT-MH-039 — bộ lọc gọn của MH11: kỳ là chữ bấm được, các lọc khác trong nút phễu; đổi là lọc ngay (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
/** Lọc gọn trên thanh nút: `OKyGon` (một nút, lịch chọn khoảng từ ngày – đến ngày + kỳ nhanh), `NutLocGon` (nút phễu mở ngăn Bộ lọc bên phải, áp khi bấm Lọc),
 *  `useBoLoc` (bản nháp của ngăn Bộ lọc: mở = chép giá trị đang áp, Bộ lọc mặc định = về mặc định, Lọc = áp; tự đếm số lọc đang bật). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './khung.css';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Filter, X } from 'lucide-react';
import { PERIOD_PRESETS, presetOf } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';

/** Hộp nổi dưới một nút: bấm ra ngoài / Esc thì đóng (bỏ qua hộp chọn nổi của các ô bên trong). */
function useHopNoi() {
  const [mo, setMo] = useState(false);
  const [at, setAt] = useState<{ top: number; left?: number; right?: number }>({ top: 0 });
  const nut = useRef<HTMLButtonElement>(null);
  const hop = useRef<HTMLDivElement>(null);
  const bat = (canhPhai = false) => {
    const r = nut.current?.getBoundingClientRect();
    if (r) setAt(canhPhai ? { top: r.bottom + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, left: r.left });
    setMo((v) => !v);
  };
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (nut.current?.contains(t) || hop.current?.contains(t)) return;
      // Ô chọn bên trong hộp mở danh sách nổi riêng (gắn vào body): bấm trong đó không đóng hộp.
      if (t.closest?.('.picker-drop, .pbtn-menu, [role="listbox"]')) return;
      setMo(false);
    };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', phim); };
  }, [mo]);
  return { mo, setMo, at, nut, hop, bat };
}

// [2026-12-02 11:31 AM kiennt] NT-MH-039 — kỳ gọn: một nút "01/12/2026 – 02/12/2026", mở MỘT lịch chọn cả khoảng (bấm ngày đầu rồi ngày cuối) kèm kỳ nhanh (đóng góp)
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dmy = (v: string) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '…');
const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Lịch một tháng: bấm lần 1 = từ ngày, lần 2 = đến ngày (bấm ngày trước từ ngày thì đổi chỗ). Rê chuột xem trước khoảng. */
// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — `motNgay`: báo cáo số dư tại ngày (MH25, ACC38…) chọn một ngày, bấm một lần là xong (đóng góp)
function LichKhoang({ from, to, onPick, motNgay }: { from: string; to: string; onPick: (from: string, to: string) => void; motNgay?: boolean }) {
  const [dau, setDau] = useState<string | null>(null);
  const [re, setRe] = useState<string | null>(null);
  const goc = new Date(`${(to || from || iso(new Date())).slice(0, 7)}-01T00:00:00`);
  const [thang, setThang] = useState(goc);
  const y = thang.getFullYear(), m = thang.getMonth();
  const dau1 = new Date(y, m, 1);
  const lech = (dau1.getDay() + 6) % 7; // thứ Hai đầu tuần
  const ngay = Array.from({ length: 42 }, (_, k) => new Date(y, m, 1 - lech + k));
  const a = dau ?? from, b = dau ? (re ?? dau) : to;
  const [lo, hi] = a && b && a > b ? [b, a] : [a, b];
  const bam = (d: string) => {
    if (motNgay) { onPick('', d); return; }
    if (!dau) { setDau(d); return; }
    onPick(d < dau ? d : dau, d < dau ? dau : d);
    setDau(null); setRe(null);
  };
  const homNay = iso(new Date());
  return (
    <div className="ct-lich" onMouseLeave={() => setRe(null)}>
      <div className="ct-lich-dau">
        <button type="button" onClick={() => setThang(new Date(y, m - 1, 1))} aria-label="Tháng trước"><ChevronLeft size={16} /></button>
        <b>Tháng {m + 1}/{y}</b>
        <button type="button" onClick={() => setThang(new Date(y, m + 1, 1))} aria-label="Tháng sau"><ChevronRight size={16} /></button>
      </div>
      <div className="ct-lich-luoi">
        {THU.map((t) => <span key={t} className="ct-lich-thu">{t}</span>)}
        {ngay.map((d) => {
          const v = iso(d);
          const cls = ['ct-lich-ngay', d.getMonth() !== m && 'ngoai', v === homNay && 'nay', lo && hi && v >= lo && v <= hi && 'trong', (v === lo || v === hi) && 'mut'].filter(Boolean).join(' ');
          return <button key={v} type="button" className={cls} onClick={() => bam(v)} onMouseEnter={() => dau && setRe(v)}>{d.getDate()}</button>;
        })}
      </div>
      {!motNgay && <div className="ct-lich-chan muted">{dau ? `Từ ${dmy(dau)} — bấm ngày kết thúc` : 'Bấm ngày bắt đầu rồi ngày kết thúc'}</div>}
    </div>
  );
}

/** Nút kỳ gọn: "01/12/2026 – 02/12/2026 ▾"; mở hộp kỳ nhanh (trái) + lịch chọn khoảng (phải). */
// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — `chiDen`: một ngày "Đến dd/mm/yyyy" cho báo cáo số dư tại ngày; cùng nút ct-ky-nut như MH11 (đóng góp)
export function OKyGon({ from, to, onChange, chiDen }: { from: string; to: string; onChange: (from: string, to: string) => void; /** Báo cáo tại một ngày: chỉ chọn "đến ngày". */ chiDen?: boolean }) {
  const h = useHopNoi();
  const { t } = useT();
  if (chiDen) return (
    <>
      <button ref={h.nut} type="button" className="ct-ky-nut" onClick={() => h.bat()} aria-expanded={h.mo} data-tip={t('period.to')} aria-label={t('period.to')}>
        <CalendarRange size={15} /><span>{t('period.to')} {dmy(to)}</span><ChevronDown size={14} />
      </button>
      {h.mo && createPortal(
        <div ref={h.hop} className="ct-hop ct-hop-ky" style={h.at}>
          <LichKhoang from={to} to={to} motNgay onPick={(_a, b) => { onChange('', b); h.setMo(false); }} />
        </div>,
        document.body,
      )}
    </>
  );
  const p = PERIOD_PRESETS.find((x) => x.key === presetOf(from, to));
  const nhan = from || to ? `${dmy(from)} – ${dmy(to)}` : 'Mọi ngày';
  return (
    <>
      <button ref={h.nut} type="button" className="ct-ky-nut" onClick={() => h.bat()} aria-expanded={h.mo} data-tip={p ? `Kỳ: ${p.label}` : 'Chọn kỳ'} aria-label="Chọn kỳ">
        <CalendarRange size={15} /><span>{nhan}</span><ChevronDown size={14} />
      </button>
      {h.mo && createPortal(
        <div ref={h.hop} className="ct-hop ct-hop-ky" style={h.at}>
          <div className="ct-ky-ds">
            {PERIOD_PRESETS.map((x) => <button key={x.key} type="button" className={x === p ? 'on' : undefined} onClick={() => { onChange(...x.range()); h.setMo(false); }}>{x.label}</button>)}
            <button type="button" className={!from && !to ? 'on' : undefined} onClick={() => { onChange('', ''); h.setMo(false); }}>Mọi ngày</button>
          </div>
          <LichKhoang from={from} to={to} onPick={(a, b) => { onChange(a, b); h.setMo(false); }} />
        </div>,
        document.body,
      )}
    </>
  );
}

// [2026-12-02 09:05 PM kiennt] NT-MH-039 — gom cặp "bản nháp ↔ giá trị đang áp" của ngăn Bộ lọc (MH11, hợp đồng, MH16, MH02 đều chép lặp) vào một hook (đóng góp)
/** Cấu hình ngăn Bộ lọc của `ThanhDanhSach` (`boLoc`). */
export interface BoLocDanhSach { soLoc: number; onMo: () => void; onLoc: () => void; onMacDinh: () => void; children: ReactNode }

/**
 * Bản nháp của ngăn Bộ lọc.
 *   const bl = useBoLoc({ ncc, loai }, (v) => { setNcc(v.ncc); setLoai(v.loai); }, { ncc: '', loai: '' });
 *   ô trong ngăn: value={bl.nhap.ncc} onChange={(v) => bl.dat('ncc', v)};  thanh: boLoc={bl.boLoc(<>…ô…</>)}
 * Số trên nút phễu = số trường đang khác mặc định.
 */
export function useBoLoc<T extends Record<string, unknown>>(dangAp: T, apDung: (v: T) => void, macDinh: T) {
  const [nhap, setNhap] = useState<T>(dangAp);
  const dat = <K extends keyof T>(k: K, v: T[K]) => setNhap((x) => ({ ...x, [k]: v }));
  const soLoc = (Object.keys(macDinh) as (keyof T)[]).filter((k) => dangAp[k] !== macDinh[k]).length;
  const boLoc = (children: ReactNode): BoLocDanhSach => ({ soLoc, onMo: () => setNhap(dangAp), onMacDinh: () => setNhap(macDinh), onLoc: () => apDung(nhap), children });
  return { nhap, dat, soLoc, boLoc };
}

// [2026-12-02 11:40 AM kiennt] NT-MH-039 — Bộ lọc là ngăn bên phải: tiêu đề + nút đóng, ô xếp dọc, chân "Bộ lọc mặc định" và nút xanh "Lọc" (đóng góp)
/** Nút phễu (số trên nút = số lọc đang bật) mở ngăn Bộ lọc bên phải. Ô trong ngăn là bản nháp: chỉ áp khi bấm Lọc. */
export function NutLocGon({ soLoc, onMo, onLoc, onMacDinh, children }: { soLoc: number; onMo: () => void; onLoc: () => void; onMacDinh: () => void; children: ReactNode }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const h = useHopNoi();
  const mo = () => { if (!h.mo) onMo(); h.setMo((v) => !v); };
  return (
    <>
      <button ref={h.nut} type="button" className={`btn btn-sm btn-icon ct-pheu${soLoc ? ' on' : ''}`} onClick={mo} aria-expanded={h.mo} data-tip={soLoc ? `Bộ lọc (đang bật ${soLoc})` : 'Bộ lọc'} aria-label={t('filter.show')}>
        <Filter size={16} />{soLoc > 0 && <span className="ct-pheu-so">{soLoc}</span>}
      </button>
      {h.mo && createPortal(
        <aside ref={h.hop as React.RefObject<HTMLElement>} className="ct-ngan-loc" aria-label={t('filter.show')}>
          <div className="ct-ngan-dau"><b>{t('filter.show')}</b><button type="button" onClick={() => h.setMo(false)} aria-label={t('ui.close')}><X size={18} /></button></div>
          <div className="ct-ngan-than">{children}</div>
          <div className="ct-ngan-chan">
            <button type="button" className="btn" onClick={onMacDinh}>Bộ lọc mặc định</button>
            <button type="button" className="btn ct-nut-loc" onClick={() => { onLoc(); h.setMo(false); }}>Lọc</button>
          </div>
        </aside>,
        document.body,
      )}
    </>
  );
}
