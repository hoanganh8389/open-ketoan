// [2026-12-02 11:06 AM kiennt] NT-MH-039 — bộ lọc gọn của MH11: kỳ là chữ bấm được, các lọc khác trong nút phễu; đổi là lọc ngay (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
/** Lọc gọn trên thanh nút: `OKyGon` (một nút, lịch chọn khoảng từ ngày – đến ngày + kỳ nhanh), `NutLocGon` (nút phễu mở ngăn Bộ lọc bên phải, áp khi bấm Lọc),
 *  `useBoLoc` (bản nháp của ngăn Bộ lọc: mở = chép giá trị đang áp, Bộ lọc mặc định = về mặc định, Lọc = áp; tự đếm số lọc đang bật). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './khung.css';
import { Filter, X } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { NgayInput } from '@/components/NgayInput';
import { PERIOD_PRESETS, presetOf } from '@/lib/format';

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

// [2026-12-30 08:42 AM Nguyễn Văn Thủy] VFER-D1 — ô kỳ = hai ô ngày Từ ngày / Đến ngày gõ hoặc chọn thẳng (không hộp lịch nổi, không danh sách kỳ mẫu): gọn, nhìn là biết (đóng góp)
export function OKyGon({ from, to, onChange, chiDen }: { from: string; to: string; onChange: (from: string, to: string) => void; /** Báo cáo tại một ngày: chỉ chọn "đến ngày". */ chiDen?: boolean }) {
  const { t } = useT();
  return (
    <span className="ct-ky-hai">
      {/* [2026-12-30 09:32 AM Nguyễn Văn Thủy] VFER-D1 — thêm ô Kỳ chọn nhanh (tháng này, quý này, năm nay…) cạnh hai ô ngày; hai ô ngày vẫn là chính (đóng góp) */}
      {!chiDen && <select className="select input ct-ky-nhanh" aria-label={t('period.label')} value={presetOf(from, to) ?? ''} onChange={(e) => { const p = PERIOD_PRESETS.find((x) => x.key === e.target.value); if (p) onChange(...p.range()); }}>
        <option value="">{t('period.custom')}</option>
        {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
      </select>}
      {!chiDen && <><span className="muted">{t('period.from')}</span><NgayInput className="input" value={from} onValueChange={(v) => onChange(v, to)} aria-label={t('period.from')} /></>}
      <span className="muted">{t('period.to')}</span><NgayInput className="input" value={to} onValueChange={(v) => onChange(chiDen ? '' : from, v)} aria-label={t('period.to')} />
    </span>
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
      <button ref={h.nut} type="button" className={`btn btn-sm btn-icon nut-co-chu ct-pheu${soLoc ? ' on' : ''}`} onClick={mo} aria-expanded={h.mo} aria-label={t('filter.show')}>
        <Filter size={16} /><span className="nut-chu">{t('grid.filter')}</span>{soLoc > 0 && <span className="ct-pheu-so">{soLoc}</span>}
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
