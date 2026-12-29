// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — ô nhập ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ, lịch tiếng Việt — thay ô gốc type="date|time|datetime-local" toàn app (đóng góp)
/**
 * NgayInput · GioInput · NgayGioInput — thay ô gốc `<input type="date|time|datetime-local">`.
 *
 * Ô gốc hiện theo ngôn ngữ trình duyệt (trình duyệt tiếng Anh: mm/dd/yyyy, 12 giờ AM/PM) và mã không ép được. Các ô này luôn hiện
 * dd/mm/yyyy, HH:mm (24 giờ) — cùng kiểu với ngày trong bảng (NT-BH-098, `lib/format.ts`).
 *
 * Hợp đồng giữ đúng ô gốc để thay máy móc: `value` / `onChange` là chuỗi ISO ('yyyy-mm-dd', 'HH:mm', 'yyyy-mm-ddTHH:mm'; trống = ''),
 * `onChange` nhận sự kiện có `e.target.value` như ô gốc (hoặc dùng `onValueChange(v)`). Nhận các thuộc tính khác của `<input>`
 * (className, style, disabled, readOnly, required, min, max, title, placeholder, autoFocus, name, id, data-*…).
 *
 * Gõ: tự chèn dấu '/', ':' — gõ liền '01122026' → 01/12/2026; '1/12/2026', '1-12-2026' cũng được. Rời ô / Enter nhận cả dạng gọn
 * (1/12/26, 1/12 → năm nay; giờ 8, 830, 8h30). Sai ngày hoặc ngoài min / max → viền đỏ, không gửi giá trị (ô báo không hợp lệ với form).
 * Lịch: bấm biểu tượng lịch ở mép phải ô, hoặc ↓ / Alt+↓ / F4. Trong lịch: ← → ↑ ↓ đi ngày, PageUp / PageDown đổi tháng
 * (Shift: đổi năm), Enter chọn, Esc đóng; Tab đi tiếp như thường. Tuần bắt đầu thứ Hai (T2 … CN), hôm nay tô viền.
 * Ô giờ: ↑ / ↓ tăng giảm giờ (con trỏ ở phần giờ) hoặc phút.
 *
 * Không bọc thêm thẻ: vẫn là một `<input class="…">` duy nhất (lớp `o-tg`) nên bố cục, chiều cao, lớp `.input` giữ nguyên.
 */
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  THU_VN, congNgay, congThang, docTheoKieu, duHinh, goTuChen, homNayIso, kiemGioiHan, oLichThang, tachIso, trongKhoang, vietTheoKieu,
  type KieuO,
} from '@/lib/ngayNhap';
import './ngay-input.css';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — chủ chốt 29/12 "sửa lõi cả hai": lõi có chỗ cắm ô ngày (open-backend #1183) thì dùng DateInput của lõi, gate theo dist lõi đang ghim
import { DateInput, DateTimeInput, FILTER_KIT_CSS, TimeInput, type DateInputProps } from '@bizcity/web-shell/filter-kit';

/** Sự kiện đổi giá trị — cùng dạng phần ô gốc hay dùng (`e.target.value`). */
export interface OThoiGianChangeEvent {
  target: { value: string; name: string; id: string };
  currentTarget: { value: string; name: string; id: string };
}

export interface OThoiGianProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max'> {
  /** 'yyyy-mm-dd' (ngày) · 'HH:mm' (giờ) · 'yyyy-mm-ddTHH:mm' (ngày giờ); '' = trống. */
  value?: string;
  /** Gọi khi giá trị hợp lệ đổi — `e.target.value` như ô gốc. */
  onChange?: (e: OThoiGianChangeEvent) => void;
  /** Như onChange, nhận thẳng giá trị. */
  onValueChange?: (value: string) => void;
  min?: string | number;
  max?: string | number;
}

const ICON_W = 24; // vùng biểu tượng lịch ở mép phải (khớp padding-right trong ngay-input.css)
const GOI_Y: Record<KieuO, string> = { date: 'dd/mm/yyyy', time: 'hh:mm', 'datetime-local': 'dd/mm/yyyy hh:mm' };

function OThoiGian({ kieu, value, onChange, onValueChange, min, max, className, placeholder, title, readOnly, disabled,
  onBlur, onKeyDown, onClick, onMouseMove, ...rest }: OThoiGianProps & { kieu: KieuO }) {
  const giaTri = value ?? '';
  const [chu, setChu] = useState(() => vietTheoKieu(kieu, giaTri));
  const [loi, setLoi] = useState<string | null>(null);
  const daGui = useRef(giaTri);
  const ref = useRef<HTMLInputElement>(null);
  const coLich = kieu !== 'time';
  const [mo, setMo] = useState(false);
  const [dangXem, setDangXem] = useState('');
  const khoa = !!readOnly || !!disabled;

  // Giá trị đã gửi mà màn chưa trả về qua `value` (màn cập nhật chậm, vd qua URL): giá trị cũ về muộn không đè chữ đang gõ.
  const choVe = useRef<string[]>([]);

  // Giá trị đổi từ ngoài (chọn kỳ nhanh, nạp phiếu…) → hiện lại.
  useEffect(() => {
    if (giaTri === daGui.current) { choVe.current = []; return; }
    if (choVe.current.includes(giaTri)) return; // giá trị mình gửi trước đó, về muộn
    daGui.current = giaTri; choVe.current = []; setChu(vietTheoKieu(kieu, giaTri)); setLoi(null);
  }, [giaTri, kieu]);
  // Ô sai → báo không hợp lệ với form (form.checkValidity / reportValidity như ô gốc).
  useEffect(() => { ref.current?.setCustomValidity(loi ?? ''); }, [loi]);

  // So với giá trị gửi gần nhất (không so với `value` — `value` có thể chưa kịp đổi theo lần gửi trước).
  const gui = useCallback((v: string) => {
    if (v === daGui.current) return;
    choVe.current.push(v);
    daGui.current = v;
    const t = { value: v, name: rest.name ?? '', id: rest.id ?? '' };
    onChange?.({ target: t, currentTarget: t });
    onValueChange?.(v);
  }, [onChange, onValueChange, rest.name, rest.id]);

  /** Xét chữ: `chot` = rời ô / Enter (nhận dạng gọn, viết lại chữ chuẩn). */
  const xet = (s: string, chot: boolean) => {
    const r = docTheoKieu(kieu, s, { chot });
    if (!r.ok) { setLoi(chot || duHinh(kieu, s) ? r.loi : null); return; }
    const g = kiemGioiHan(kieu, r.value, min, max);
    if (g) { setLoi(g); return; }
    setLoi(null);
    if (chot) setChu(vietTheoKieu(kieu, r.value));
    gui(r.value);
  };

  const chon = (iso: string) => {
    let v = iso;
    if (kieu === 'datetime-local' && iso) {
      const r = docTheoKieu(kieu, chu, { chot: true });
      v = `${iso}T${r.ok && r.value ? r.value.slice(11, 16) : (giaTri.slice(11, 16) || '00:00')}`;
    }
    setChu(vietTheoKieu(kieu, v));
    setLoi(null);
    gui(v);
    setMo(false);
  };

  const moLich = () => {
    if (khoa || !coLich) return;
    const r = docTheoKieu(kieu, chu, { chot: true });
    const goc = (r.ok && r.value) || giaTri;
    setDangXem(tachIso(goc) ? goc.slice(0, 10) : homNayIso());
    setMo(true);
  };

  const trongIcon = (e: MouseEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    return coLich && e.nativeEvent.offsetX >= el.clientWidth - ICON_W;
  };

  const buocGio = (el: HTMLInputElement, len: number) => {
    const r = docTheoKieu('time', chu, { chot: true });
    const [h, m] = (r.ok && r.value ? r.value : '00:00').split(':').map(Number) as [number, number];
    const phanGio = (el.selectionStart ?? 0) <= 2;
    const tong = ((phanGio ? (h + len) * 60 + m : h * 60 + m + len) % 1440 + 1440) % 1440;
    const v = `${String(Math.floor(tong / 60)).padStart(2, '0')}:${String(tong % 60).padStart(2, '0')}`;
    if (kiemGioiHan('time', v, min, max)) return;
    setChu(v); setLoi(null); gui(v);
    requestAnimationFrame(() => el.setSelectionRange(phanGio ? 0 : 3, phanGio ? 2 : 5));
  };

  const phim = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || khoa) return;
    const k = e.key;
    if (mo) {
      const di: Record<string, () => string> = {
        ArrowLeft: () => congNgay(dangXem, -1), ArrowRight: () => congNgay(dangXem, 1),
        ArrowUp: () => congNgay(dangXem, -7), ArrowDown: () => congNgay(dangXem, 7),
        PageUp: () => congThang(dangXem, e.shiftKey ? -12 : -1), PageDown: () => congThang(dangXem, e.shiftKey ? 12 : 1),
      };
      if (di[k]) { e.preventDefault(); setDangXem(di[k]!()); return; }
      if (k === 'Enter') { e.preventDefault(); if (trongKhoang(dangXem, min, max)) chon(dangXem); return; }
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); setMo(false); return; }
      if (k === 'Tab') setMo(false);
      return;
    }
    if (coLich && (k === 'F4' || k === 'ArrowDown') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); moLich(); return; }
    if (kieu === 'time' && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); buocGio(e.currentTarget, k === 'ArrowUp' ? 1 : -1); return; }
    if (k === 'Enter') xet(chu, true);
    if (k === 'Escape' && loi) { e.preventDefault(); e.stopPropagation(); setChu(vietTheoKieu(kieu, giaTri)); setLoi(null); }
  };

  const lop = ['o-tg', className, loi ? 'o-tg-loi' : ''].filter(Boolean).join(' ');
  return (
    <>
      <input
        {...rest}
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-o-tg={kieu}
        className={lop}
        value={chu}
        placeholder={placeholder ?? (khoa ? undefined : GOI_Y[kieu])}
        title={loi ?? title}
        readOnly={readOnly}
        disabled={disabled}
        aria-invalid={loi ? true : undefined}
        aria-haspopup={coLich ? 'dialog' : undefined}
        aria-expanded={coLich ? mo : undefined}
        onChange={(e) => { const s = goTuChen(kieu, chu, e.target.value); setChu(s); xet(s, false); }}
        onBlur={(e) => { setMo(false); if (!khoa) xet(chu, true); onBlur?.(e); }}
        onKeyDown={phim}
        onClick={(e) => { onClick?.(e); if (!e.defaultPrevented && trongIcon(e)) { if (mo) setMo(false); else moLich(); } }}
        onMouseMove={(e) => { onMouseMove?.(e); if (coLich && !khoa) e.currentTarget.style.cursor = trongIcon(e) ? 'pointer' : ''; }}
      />
      {mo && ref.current && (
        <LichThang neo={ref.current} dangXem={dangXem} setDangXem={setDangXem} chon={chon} min={min} max={max}
          dangChon={(tachIso(giaTri) ? giaTri.slice(0, 10) : '')} xoaDuoc={!rest.required} />
      )}
    </>
  );
}

/** Lịch tháng bật ra dưới ô (vẽ ở body, không bị khung cuộn / bảng cắt). Bấm trong lịch không làm ô mất con trỏ. */
function LichThang({ neo, dangXem, setDangXem, chon, min, max, dangChon, xoaDuoc }: {
  neo: HTMLInputElement; dangXem: string; setDangXem: (v: string) => void; chon: (iso: string) => void;
  min?: string | number; max?: string | number; dangChon: string; xoaDuoc: boolean;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const [vt, setVt] = useState<CSSProperties>({ visibility: 'hidden' });
  const hop = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dat = () => {
      const r = neo.getBoundingClientRect();
      const h = hop.current?.offsetHeight ?? 260, w = hop.current?.offsetWidth ?? 240;
      const duoi = window.innerHeight - r.bottom >= h + 4 || r.top < h + 4;
      setVt({ top: duoi ? r.bottom + 2 : r.top - h - 2, left: Math.max(4, Math.min(r.left, window.innerWidth - w - 4)) });
    };
    dat();
    window.addEventListener('scroll', dat, true);
    window.addEventListener('resize', dat);
    return () => { window.removeEventListener('scroll', dat, true); window.removeEventListener('resize', dat); };
  }, [neo]);

  const p = tachIso(dangXem)!;
  const homNay = homNayIso();
  const o = oLichThang(p.y, p.m);
  return createPortal(
    <div ref={hop} className="o-tg-lich" role="dialog" aria-label="Chọn ngày" style={vt} onMouseDown={(e) => e.preventDefault()}>
      <div className="o-tg-dau">
        <button type="button" tabIndex={-1} title="Năm trước (Shift+PageUp)" onClick={() => setDangXem(congThang(dangXem, -12))}>«</button>
        <button type="button" tabIndex={-1} title="Tháng trước (PageUp)" onClick={() => setDangXem(congThang(dangXem, -1))}>‹</button>
        <span className="o-tg-thang">Tháng {String(p.m).padStart(2, '0')} / {p.y}</span>
        <button type="button" tabIndex={-1} title="Tháng sau (PageDown)" onClick={() => setDangXem(congThang(dangXem, 1))}>›</button>
        <button type="button" tabIndex={-1} title="Năm sau (Shift+PageDown)" onClick={() => setDangXem(congThang(dangXem, 12))}>»</button>
      </div>
      <table className="o-tg-bang" role="grid">
        <thead><tr>{THU_VN.map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead>
        <tbody>
          {[0, 1, 2, 3, 4, 5].map((tuan) => (
            <tr key={tuan}>
              {o.slice(tuan * 7, tuan * 7 + 7).map((x) => {
                const duoc = trongKhoang(x.iso, min, max);
                const lop = [x.trongThang ? '' : 'ngoai', x.iso === homNay ? 'hom-nay' : '', x.iso === dangChon ? 'dang-chon' : '', x.iso === dangXem ? 'dang-xem' : ''].filter(Boolean).join(' ');
                return (
                  <td key={x.iso} role="gridcell" aria-selected={x.iso === dangChon}>
                    <button type="button" tabIndex={-1} className={lop || undefined} disabled={!duoc} onClick={() => chon(x.iso)}
                      title={x.iso === homNay ? 'Hôm nay' : undefined}>{x.d}</button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="o-tg-chan">
        <button type="button" tabIndex={-1} disabled={!trongKhoang(homNay, min, max)} onClick={() => chon(homNay)}
          title={trongKhoang(homNay, min, max) ? undefined : 'Hôm nay ngoài khoảng ngày cho phép của ô — chọn ngày khác trong lịch'}>{t('period.today')}</button>
        {xoaDuoc && <button type="button" tabIndex={-1} onClick={() => chon('')}>Xoá</button>}
      </div>
    </div>,
    document.body,
  );
}

/** Ô ngày dd/mm/yyyy — thay `<input type="date">`; value / onChange 'yyyy-mm-dd'. */
// [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — ô của lõi khi lõi đang ghim có chỗ cắm; lớp, data-o-tg của app đặt lên chính ô nên luật CSS cũ (input.o-tg, .input…) vẫn ăn
/**
 * Lõi đang ghim có chỗ cắm ô ngày (open-backend #1183: `DateInputProps.inputClassName`, luật nhìn của ô trong `:where()`) ⇒ ba ô dưới dùng
 * `DateInput` / `TimeInput` / `DateTimeInput` của lõi. Lõi chưa có (0.9.17) ⇒ giữ `OThoiGian` của app. Ghim lõi mới là tự chuyển, không sửa màn.
 */
export const O_NGAY_LOI = FILTER_KIT_CSS.includes(':where(.bz-date input)');

/** `style` có độ rộng: lõi đặt `style` lên khung bọc ⇒ ô lấp đầy khung (lớp `o-tg-rong`, ngay-input.css). */
const DO_RONG = ['width', 'minWidth', 'maxWidth'];

/**
 * Ô ngày của lõi với hợp đồng của `OThoiGian`: `className` của màn (vd `input`, `input w-md`) đặt lên chính ô qua `inputClassName`,
 * thêm `o-tg` + `data-o-tg` như ô cũ (luật CSS, `gridNav` bỏ qua ô ngày); khung bọc mang lớp `o-tg-boc` để CSS bù giữ đúng độ rộng.
 */
function OLoi({ kieu, className, style, ...p }: OThoiGianProps & { kieu: KieuO }) {
  const rong = !!style && DO_RONG.some((k) => k in style);
  const props = {
    ...p, style, className: 'o-tg-boc',
    inputClassName: [className, 'o-tg', rong ? 'o-tg-rong' : ''].filter(Boolean).join(' '),
    'data-o-tg': kieu,
  } as DateInputProps;
  return kieu === 'date' ? <DateInput {...props} /> : kieu === 'time' ? <TimeInput {...props} /> : <DateTimeInput {...props} />;
}

export function NgayInput(p: OThoiGianProps) { return O_NGAY_LOI ? <OLoi {...p} kieu="date" /> : <OThoiGian {...p} kieu="date" />; }
/** Ô giờ HH:mm 24 giờ — thay `<input type="time">`; value / onChange 'HH:mm'. */
export function GioInput(p: OThoiGianProps) { return O_NGAY_LOI ? <OLoi {...p} kieu="time" /> : <OThoiGian {...p} kieu="time" />; }
/** Ô ngày giờ dd/mm/yyyy HH:mm — thay `<input type="datetime-local">`; value / onChange 'yyyy-mm-ddTHH:mm'. */
export function NgayGioInput(p: OThoiGianProps) { return O_NGAY_LOI ? <OLoi {...p} kieu="datetime-local" /> : <OThoiGian {...p} kieu="datetime-local" />; }
