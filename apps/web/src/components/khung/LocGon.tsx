// [2026-12-02 11:06 AM kiennt] NT-MH-039 — bộ lọc gọn của MH11: kỳ là chữ bấm được, các lọc khác trong nút phễu; đổi là lọc ngay (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
/** Lọc gọn trên thanh nút: `OKyGon` (một nút, lịch chọn khoảng từ ngày – đến ngày + kỳ nhanh), `NutLocGon` (nút phễu mở ngăn Bộ lọc bên phải, áp khi bấm Lọc),
 *  `useBoLoc` (bản nháp của ngăn Bộ lọc: mở = chép giá trị đang áp, Bộ lọc mặc định = về mặc định, Lọc = áp; tự đếm số lọc đang bật). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './khung.css';
import { CalendarRange, ChevronDown, Filter, X } from 'lucide-react';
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
      if (t.closest?.('.picker-drop, .pbtn-menu, .o-tg-lich, [role="listbox"]')) return;
      setMo(false);
    };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', phim); };
  }, [mo]);
  return { mo, setMo, at, nut, hop, bat };
}

// [2026-12-30 08:42 AM Nguyễn Văn Thủy] VFER-D1 — ô kỳ = hai ô ngày Từ ngày / Đến ngày gõ hoặc chọn thẳng (đóng góp)
// [2026-12-30 10:59 AM Nguyễn Văn Thủy] VFER-D1 — thanh dài quá rớt hàng: kỳ thu về MỘT nút nhỏ "01/12/2026 – 30/12/2026 ▾"; bấm mới mở hộp:
//   trái là kỳ chọn nhanh (tháng này, quý này, năm nay…), phải là hai ô Từ ngày / Đến ngày gõ thẳng — đủ chức năng mà thanh vẫn một hàng (đóng góp)
const ngay = (iso: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '…');

// [2026-12-31 09:46 AM Nguyễn Văn Thủy] KY-GAN-DAY — nhớ 3 khoảng ngày chọn gần nhất của TỪNG màn (theo đường dẫn), hiện ở hộp kỳ để bấm đổi ngay;
//   tải lại trang vẫn về kỳ mặc định của màn, chỉ danh sách "Gần đây" được giữ (localStorage) (đóng góp)
type KyGan = { from: string; to: string };
const KHOA_GAN = () => `ketoan.ky-gan-day:${window.location.pathname}`;
const NGAY_HL = /^\d{4}-\d{2}-\d{2}$/;
function docGan(): KyGan[] {
  try {
    const v = JSON.parse(localStorage.getItem(KHOA_GAN()) ?? '[]') as KyGan[];
    return Array.isArray(v) ? v.filter((x) => x && NGAY_HL.test(x.from ?? '') && NGAY_HL.test(x.to ?? '')).slice(0, 3) : [];
  } catch { return []; } // nuot-loi: dữ liệu Gần đây hỏng / bị chặn thì coi như chưa có
}
function ghiGan(k: KyGan) {
  if (!NGAY_HL.test(k.from) || !NGAY_HL.test(k.to) || k.from > k.to) return;
  try { localStorage.setItem(KHOA_GAN(), JSON.stringify([k, ...docGan().filter((x) => x.from !== k.from || x.to !== k.to)].slice(0, 3))); } catch { /* nuot-loi: bộ nhớ trình duyệt đầy / bị chặn — chỉ mất danh sách Gần đây */ }
}
export function OKyGon({ from, to, onChange, chiDen }: { from: string; to: string; onChange: (from: string, to: string) => void; /** Báo cáo tại một ngày: chỉ chọn "đến ngày". */ chiDen?: boolean }) {
  const { t } = useT();
  const h = useHopNoi();
  const p = chiDen ? undefined : PERIOD_PRESETS.find((x) => x.key === presetOf(from, to));
  const nhan = chiDen ? `${t('period.to')} ${ngay(to)}` : `${ngay(from)} – ${ngay(to)}`;
  // Đóng hộp mà khoảng ngày khác lúc mở → ghi vào "Gần đây" của màn này.
  const lucMo = useRef<KyGan | null>(null);
  const [gan, setGan] = useState<KyGan[]>([]);
  useEffect(() => {
    if (chiDen) return;
    if (h.mo) { lucMo.current = { from, to }; setGan(docGan()); return; }
    const m = lucMo.current; lucMo.current = null;
    if (m && (m.from !== from || m.to !== to)) ghiGan({ from, to });
  }, [h.mo]); // eslint-disable-line react-hooks/exhaustive-deps
  const chonGan = (k: KyGan) => { onChange(k.from, k.to); h.setMo(false); };
  return (
    <>
      <button ref={h.nut} type="button" className="ct-ky-nut" onClick={() => h.bat()} aria-expanded={h.mo} aria-label={t('period.label')} title={p ? `${t('period.label')}: ${p.label}` : t('period.label')}>
        <CalendarRange size={15} /><span>{nhan}</span><ChevronDown size={14} />
      </button>
      {h.mo && createPortal(
        <div ref={h.hop} className="ct-hop ct-hop-ky" style={h.at}>
          {!chiDen && <div className="ct-ky-ds">
            {PERIOD_PRESETS.map((x) => <button key={x.key} type="button" className={x === p ? 'on' : undefined} onClick={() => { onChange(...x.range()); h.setMo(false); }}>{x.label}</button>)}
          </div>}
          <div className="ct-ky-ngay">
            {!chiDen && <label><span className="muted">{t('period.from')}</span><NgayInput className="input" value={from} onValueChange={(v) => onChange(v, to)} aria-label={t('period.from')} /></label>}
            <label><span className="muted">{t('period.to')}</span><NgayInput className="input" value={to} onValueChange={(v) => onChange(chiDen ? '' : from, v)} aria-label={t('period.to')} /></label>
            {gan.length > 0 && <div className="ct-ky-gan">
              <span className="muted">{t('ketoan:period.recent')}</span>
              {gan.map((k) => <button key={`${k.from}|${k.to}`} type="button" className={k.from === from && k.to === to ? 'on' : undefined} title={t('ketoan:period.recent_tip')} onClick={() => chonGan(k)}>{ngay(k.from)} – {ngay(k.to)}</button>)}
            </div>}
          </div>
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
