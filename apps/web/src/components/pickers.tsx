/**
 * Ô chọn có gợi ý cho các mã hay phải nhớ: số tài khoản, mã đối tượng, mã hàng.
 *  - Bấm vào ô là hiện danh sách "mã — tên"; gõ số hoặc chữ (có dấu, không dấu đều được) để lọc.
 *  - ↑ ↓ chọn dòng, Enter lấy dòng đang chọn, Esc đóng. Rời ô thì lấy đúng chữ đang gõ (người quen vẫn gõ tay được).
 *  - Ô đã có mã thì hiện tên mờ bên cạnh để người mới biết mình đang chọn gì.
 *  - `multiple`: danh sách mã cách nhau dấu phẩy (ví dụ nhiều tài khoản tiền); chọn thêm là nối vào cuối.
 * `onChange` chỉ gọi khi người dùng chốt (chọn dòng, Enter, rời ô) — hợp với các bộ lọc báo cáo chạy lại khi đổi.
 * [2026-11-11 Nguyễn Văn Thủy] Thêm ngay tại chỗ (đóng góp): `onAdd` hiện nút + trong ô và dòng "+ Thêm mới (F9)" ở chân danh sách —
 * lập chứng từ thiếu khách / NCC / mặt hàng thì thêm luôn, ghi xong mã mới tự điền vào ô. `columns`: danh sách xổ dạng bảng có tiêu đề
 * (Mã · Tên · MST · Địa chỉ… / Mã · Tên · ĐVT · Tồn), mỗi dòng lấy ô thêm từ `PickOption.cells`.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { Modal } from './ui';
import { useAuth } from '@/lib/auth';
import { workBranch } from '@/lib/workBranch';
import { cotTon, rongBangChon } from './ton-chon-hang';
import { num as soTheoNgonNgu } from '@/lib/format';

// Form thêm nhanh mở từ nút + của ô chọn (tải khi cần, tránh vòng import với màn danh mục).
const PartnerEditor = lazy(() => import('@/features/catalog/PartnersPage').then((m) => ({ default: m.PartnerEditor })));
const ProductEditor = lazy(() => import('@/features/catalog/ProductsPage').then((m) => ({ default: m.ProductEditor })));
/** Chữ gõ trong ô chọn là mã số thuế (10 hoặc 13 số, có thể có gạch) → điền vào ô MST; còn lại điền vào tên. */
const looksTaxCode = (t: string) => /^\d{10}(-?\d{3})?$/.test(t.trim());

// [2026-12-22 11:04 PM Võ Hoàng] S047-54 — đưa con trỏ tới ô chọn bằng mã mà không bung gợi ý: "Chọn mặt hàng" mở ngăn Bộ lọc, Esc một lần đóng ngăn như MH11 (đóng góp)
/**
 * Đưa con trỏ tới một ô bằng mã (vd nút "Chọn mặt hàng" mở ngăn Bộ lọc của ACC82 / KHO06) mà không bung danh sách gợi ý của ô chọn.
 * Ô chọn bung gợi ý khi được focus, và gợi ý đang mở thì Esc đầu chỉ đóng gợi ý — nên nếu bung sẵn, Esc đầu không tới được ngăn / hộp thoại chứa ô
 * (MH11 mở ngăn không bung ô nào: Esc một lần là đóng). Gõ chữ, ↓ hay bấm vào ô thì vẫn bung như thường. Ô không phải ô chọn: chỉ focus.
 */
export function focusKhongBungGoiY(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.dataset.khongBungGoiY = '1';
  try { el.focus(); } finally { delete el.dataset.khongBungGoiY; }
}
/** onFocus của ô chọn: có bung danh sách gợi ý không (false khi con trỏ được đưa tới bằng `focusKhongBungGoiY`). */
export function bungGoiYKhiFocus(el: { dataset: DOMStringMap }): boolean {
  return el.dataset.khongBungGoiY !== '1';
}

export interface PickOption {
  code: string;
  name: string;
  /** Chữ nhỏ bên phải: "TK tổng hợp", ĐVT, mã số thuế… */
  hint?: string;
  /** Thụt lề theo cấp (tài khoản). */
  level?: number;
  /** In đậm (tài khoản tổng hợp). */
  strong?: boolean;
  /** Ô thêm sau Mã, Tên khi ô chọn có `columns` (MST, địa chỉ, tồn…). */
  cells?: (string | number | null | undefined)[];
}

/** Cột thêm của danh sách xổ dạng bảng: tiêu đề, bề rộng (px), căn phải cho số. */
export interface PickColumn { label: string; width: number; num?: boolean }

/** Bỏ dấu tiếng Việt để gõ "tien mat" vẫn ra "Tiền mặt". */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

interface BaseProps {
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — nút thêm ở chân danh sách (vd Bỏ ghép mã) (đóng góp) */
  footExtra?: { label: string; title?: string; onClick: () => void };
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
  /** [2026-12-21 09:28 AM Võ Hoàng] PHASE-047 — SC-UI-1: chú thích khi rê chuột; ô bị khoá thì ghi lý do và cách gỡ (R-BLOCK). Trống = mã — tên đang chọn (đóng góp) */
  title?: string;
  multiple?: boolean;
  autoFocus?: boolean;
  /** Không hiện tên mờ trong ô (màn đã hiện tên ở chỗ khác). */
  hideName?: boolean;
  /** Mã là số nội bộ (ID nhóm hàng…): khi không gõ, ô hiện tên, mã hiện mờ bên phải. */
  nameFirst?: boolean;
  /** [2026-11-21 Nguyễn Văn Thủy] Ô hẹp: khi không gõ chỉ hiện TÊN đầy đủ (mã ở chú thích rê chuột), không hiện "mã + tên bị cắt" (đóng góp) */
  nameOnly?: boolean;
  /** Chỉ nhận mã có trong danh sách: gõ chữ không khớp rồi rời ô / Enter thì giữ giá trị cũ (không nhận chữ lạ làm mã). */
  strict?: boolean;
  /** Thêm mới ngay tại chỗ (nút + trong ô, F9, dòng cuối danh sách); nhận chữ đang gõ để điền sẵn. */
  onAdd?: (typed: string) => void;
  /** Chữ của dòng thêm mới, mặc định "Thêm mới". */
  addLabel?: string;
}

interface CodePickerProps extends BaseProps {
  /** Danh sách gợi ý theo chữ đang gõ (đã lọc sẵn hoặc lọc phía máy chủ). */
  options: PickOption[];
  /** Tên của mã đang chọn (hiện mờ trong ô). */
  nameOf: (code: string) => string | undefined;
  /** Báo chữ đang gõ để nguồn dữ liệu lọc theo. */
  onSearch?: (q: string) => void;
  loading?: boolean;
  emptyText?: string;
  title?: string;
  /** Danh sách xổ dạng bảng: tiêu đề Mã, Tên + các cột này (ô lấy từ PickOption.cells). */
  columns?: PickColumn[];
  /** Bề rộng cột Tên khi có `columns` (mặc định 240). */
  nameWidth?: number;
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — nút "Tìm nhanh (F3)" ở chân danh sách: mở hộp tìm đầy đủ (đóng góp) */
  onQuick?: () => void;
}

const MAX_SHOWN = 300;
const fmtCell = (v: string | number | null | undefined) => (typeof v === 'number' ? soTheoNgonNgu(v, 2) : v ?? '');

// [2026-11-26 12:20 PM Nguyễn Văn Thủy] HT — #61 tab Test: chọn nhiều làm lại kiểu tích — danh sách có ô tích, bấm là thêm / bỏ (không đóng),
//   đã chọn hiện thành thẻ có ×; ô gõ chỉ để tìm; gõ / dán "1561;111" Enter là thêm cả loạt (trước: chọn xong gõ tiếp bị dính "1561111") (đóng góp)
export function CodePicker(p: CodePickerProps) {
  return p.multiple ? <MultiCodePicker {...p} /> : <SingleCodePicker {...p} />;
}

const tachMa = (v: string) => [...new Set(v.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean))];

function MultiCodePicker({ value, onChange, options, nameOf, onSearch, loading, emptyText, placeholder, className = 'input', style, disabled, title }: CodePickerProps) {
  const sel = tachMa(value);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const query = q.trim();
  useEffect(() => { onSearch?.(query); }, [query, onSearch]);
  useEffect(() => { setActive(0); }, [query]);
  const shown = options.slice(0, MAX_SHOWN);
  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const width = Math.min(Math.max(r.width, 380), window.innerWidth - 16);
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: below < 260 && r.top > below ? r.top : r.bottom, width, up: below < 260 && r.top > below });
  };
  useLayoutEffect(() => {
    if (!open) return;
    place();
    const h = () => place();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h, true); window.removeEventListener('resize', h); };
  }, [open, value]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const dat = (ds: string[]) => { const v = [...new Set(ds)].join(','); if (v !== value) onChange(v); };
  const tich = (code: string) => dat(sel.includes(code) ? sel.filter((x) => x !== code) : [...sel, code]);
  // Gõ / dán nhiều mã (phẩy, chấm phẩy, dấu cách): thêm cả loạt.
  const themGo = () => { const ds = tachMa(q); if (ds.length > 1 || (ds.length === 1 && (shown.some((o) => o.code === ds[0]) || nameOf(ds[0]!) !== undefined))) { dat([...sel, ...ds]); setQ(''); return true; } return false; };
  return (
    <span ref={box} className="picker" style={{ ...style, display: 'block' }} title={title ?? (sel.length ? sel.map((c) => `${c} — ${nameOf(c) ?? ''}`).join('\n') : undefined)}>
      {sel.length > 0 && (
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
          {sel.map((c) => (
            <span key={c} className="badge badge-info mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} title={nameOf(c) ?? c}>
              {c}{!disabled && <button type="button" className="btn-ghost" style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', lineHeight: 1 }} title={`Bỏ ${c}`} onClick={() => tich(c)}>×</button>}
            </span>
          ))}
          {!disabled && sel.length > 1 && <button type="button" className="btn btn-xs" title="Bỏ chọn tất cả" onClick={() => dat([])}>Bỏ hết</button>}
        </span>
      )}
      <input
        ref={input}
        className={className}
        value={q}
        disabled={disabled}
        placeholder={sel.length ? 'Gõ để tìm, chọn để thêm / bỏ…' : placeholder ?? 'Gõ mã hoặc tên để chọn (chọn được nhiều)'}
        type="search"
        autoComplete="off"
        data-lpignore="true"
        data-form-type="other"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        onFocus={(e) => { if (bungGoiYKhiFocus(e.currentTarget)) setOpen(true); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onBlur={() => { themGo(); setOpen(false); setQ(''); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (!themGo() && shown[active]) { tich(shown[active].code); setQ(''); } }
          else if (e.key === 'Backspace' && !q && sel.length) dat(sel.slice(0, -1));
          else if (e.key === 'Escape') { e.preventDefault(); if (open) e.stopPropagation(); setOpen(false); setQ(''); }
        }}
      />
      {open && pos && !disabled && createPortal(
        <div ref={list} className="picker-drop" role="listbox" aria-multiselectable="true"
          style={{ left: pos.left, width: pos.width, ...(pos.up ? { bottom: window.innerHeight - pos.top + 2 } : { top: pos.top + 2 }) }}
          onMouseDown={(e) => e.preventDefault()}>
          {shown.map((o, i) => (
            <div key={o.code} data-i={i} role="option" aria-selected={sel.includes(o.code)}
              className={`picker-opt ${i === active ? 'active' : ''} ${o.strong ? 'strong' : ''}`}
              style={o.level ? { paddingLeft: 8 + (o.level - 1) * 12 } : undefined}
              onMouseEnter={() => setActive(i)} onClick={() => tich(o.code)}>
              <input type="checkbox" readOnly tabIndex={-1} checked={sel.includes(o.code)} style={{ margin: 0, alignSelf: 'center' }} />
              <span className="mono picker-code">{o.code}</span>
              <span className="picker-label">{o.name}</span>
              {o.hint && <span className="picker-hint">{o.hint}</span>}
            </div>
          ))}
          {shown.length === 0 && <div className="picker-empty">{loading ? 'Đang tải…' : emptyText ?? 'Không tìm thấy'}</div>}
          {options.length > MAX_SHOWN && <div className="picker-empty">Còn {options.length - MAX_SHOWN} dòng nữa — gõ thêm để thu hẹp</div>}
          <div className="picker-foot"><span>Đã chọn {sel.length} · bấm dòng để tích / bỏ (chọn được nhiều) · gõ "1561;111" Enter để thêm nhanh · Esc đóng</span></div>
        </div>,
        document.body,
      )}
    </span>
  );
}

function SingleCodePicker({ value, onChange, options, nameOf, onSearch, loading, emptyText, placeholder, className = 'input', style, disabled, multiple, autoFocus, title, hideName, nameFirst, nameOnly, strict, onAdd, addLabel = 'Thêm mới', columns, nameWidth = 240, onQuick, footExtra }: CodePickerProps) {
  const [text, setTextState] = useState(value);
  // Giữ chữ mới nhất ngoài state: rời ô ngay sau khi chọn dòng vẫn đọc đúng mã vừa chọn.
  const textRef = useRef(value);
  const committed = useRef(value);
  const setText = (v: string) => { textRef.current = v; setTextState(v); };
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const [hasFocus, setHasFocus] = useState(false);

  // Giá trị đổi từ bên ngoài (dán từ Excel, tự điền) khi ô đang focus: hiện ngay, rời ô không ghi đè bằng chữ cũ.
  useEffect(() => { const tuNgoai = value !== committed.current; committed.current = value; if (!focused.current || tuNgoai) setText(value); }, [value]);

  // Chữ dùng để lọc: cả ô, hoặc phần sau dấu phẩy cuối khi chọn nhiều.
  // [2026-11-26 11:55 AM Nguyễn Văn Thủy] HT — #61 tab Test: chọn nhiều nhận cả dấu chấm phẩy / dấu cách (gõ '1561;111' trước đây thành một mã) (đóng góp)
  const query = multiple ? (text.split(/[,;]/).pop() ?? '').trim() : text.trim();
  useEffect(() => { onSearch?.(query); }, [query, onSearch]);
  const shown = options.slice(0, MAX_SHOWN);
  useEffect(() => { setActive(0); }, [query]);

  const place = () => {
    const r = input.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    // [2026-12-07 09:00 PM Võ Hoàng] Sửa BH10 — đủ rộng cho mọi cột + khe + lề dòng + viền + thanh cuộn dọc: thanh cuộn không che cột cuối (Tồn) (đóng góp)
    const tableW = columns ? rongBangChon(columns, nameWidth) : 380;
    const width = Math.min(Math.max(r.width, tableW), window.innerWidth - 16);
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: below < 260 && r.top > below ? r.top : r.bottom, width, up: below < 260 && r.top > below });
  };
  useLayoutEffect(() => {
    if (!open) return;
    place();
    const h = () => place();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h, true); window.removeEventListener('resize', h); };
  }, [open]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const commit = (v: string) => {
    const clean = multiple ? [...new Set(v.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean))].join(',') : v.trim();
    if (strict && !multiple && clean && nameOf(clean) === undefined) { setText(committed.current); return; }
    setText(clean);
    if (clean !== committed.current) { committed.current = clean; onChange(clean); }
  };
  const pick = (o: PickOption) => {
    if (multiple) {
      const parts = textRef.current.split(/[,;]/).map((s) => s.trim());
      parts[parts.length - 1] = o.code;
      const next = [...new Set(parts.filter(Boolean))].join(',');
      setText(next + ',');
      commit(next);
      input.current?.focus();
      return;
    }
    commit(o.code);
    setOpen(false);
    input.current?.blur();
  };

  // Thêm mới: đóng danh sách, trả ô về giá trị cũ, mở form thêm (điền sẵn chữ đang gõ).
  const add = () => { if (!onAdd) return; const q = query; setOpen(false); setText(committed.current); input.current?.blur(); onAdd(q); };
  const grid = columns ? ({ display: 'grid', gridTemplateColumns: `110px ${nameWidth}px ${columns.map((c) => `${c.width}px`).join(' ')}`, columnGap: 8 } as CSSProperties) : undefined;

  const name = value && !multiple ? nameOf(value) : undefined;
  const showName = name && !hideName && !hasFocus && !open;
  // [2026-11-25 Nguyễn Văn Thủy] ô chọn đã chọn xong chỉ hiện MÃ (không chữ tên mờ bên cạnh) — tên + thông tin ở chú thích rê chuột và danh sách khi bấm vào.
  //   Ngoại lệ nameFirst: mã là số nội bộ (ID) không có nghĩa với người dùng thì hiện tên (đóng góp)
  const asName = Boolean(nameFirst && showName);
  void nameOnly;

  return (
    <span className={`picker${onAdd && !disabled ? ' has-add' : ''}`} style={style} title={title ?? (name ? `${value} — ${name}` : undefined)}>
      <input
        ref={input}
        className={className}
        value={asName ? name : text}
        disabled={disabled}
        placeholder={placeholder}
        autoFocus={autoFocus}
        // Ô tìm-chọn: khai là ô tìm kiếm để trình duyệt không bật gợi ý tên đăng nhập / mật khẩu đã lưu.
        type="search"
        autoComplete="off"
        data-lpignore="true"
        data-form-type="other"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        // Bấm vào ô đã có giá trị: bôi đen sẵn để gõ là thay (không nối chữ mới vào sau mã cũ rồi tìm không ra).
        onFocus={(e) => { focused.current = true; setHasFocus(true); if (bungGoiYKhiFocus(e.currentTarget)) setOpen(true); if (!multiple) requestAnimationFrame(() => input.current?.select()); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onBlur={() => { focused.current = false; setHasFocus(false); setOpen(false); commit(textRef.current); }}
        onKeyDown={(e) => {
          if (e.key === 'F9' && onAdd) { e.preventDefault(); add(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter') {
            e.preventDefault();
            // Gõ đúng một mã có sẵn thì lấy luôn mã đó, không lấy dòng gợi ý đầu.
            // Gõ nhanh / quét mã: danh sách gợi ý có thể chưa kịp lọc — mã có tên trong danh mục cũng tính là khớp.
            const exact = shown.find((o) => o.code === query) ?? (!multiple && query && nameOf(query) !== undefined ? { code: query } : undefined);
            if (open && query && !exact && shown[active]) pick(shown[active]);
            else { commit(textRef.current); setOpen(false); }
          } else if (e.key === 'Escape') {
            // Danh sách gợi ý đang mở: Esc chỉ đóng danh sách (không thoát cả phiếu đang nhập); Esc lần nữa mới tới hộp thoại.
            // preventDefault: ô type="search" — Chrome tự xoá chữ khi Esc (làm mất mã đang chọn lúc rời ô).
            e.preventDefault();
            if (open) e.stopPropagation();
            setOpen(false); setText(committed.current);
          }
          else if (e.key === 'Tab' && open && query && shown[active] && !shown.some((o) => o.code === query)) { pick(shown[active]); }
        }}
      />
      {onAdd && !disabled && <button type="button" tabIndex={-1} className="picker-add" title={`${addLabel} (F9)`} onMouseDown={(e) => e.preventDefault()} onClick={add}>+</button>}
      {open && pos && !disabled && createPortal(
        <div
          ref={list}
          className="picker-drop"
          role="listbox"
          style={{ left: pos.left, width: pos.width, ...(pos.up ? { bottom: window.innerHeight - pos.top + 2 } : { top: pos.top + 2 }) }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {columns && (
            <div className="picker-opt picker-head" style={grid}>
              <span>Mã</span><span>Tên</span>
              {columns.map((c) => <span key={c.label} className={c.num ? 'num' : undefined}>{c.label}</span>)}
            </div>
          )}
          {shown.map((o, i) => (
            <div
              key={o.code}
              data-i={i}
              role="option"
              aria-selected={i === active}
              className={`picker-opt ${i === active ? 'active' : ''} ${o.strong ? 'strong' : ''}`}
              style={{ ...grid, ...(o.level ? { paddingLeft: 8 + (o.level - 1) * 12 } : {}) }}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o)}
            >
              <span className="mono picker-code">{o.code}</span>
              <span className="picker-label">{o.name}</span>
              {columns
                ? columns.map((c, k) => <span key={c.label} className={`picker-cell${c.num ? ' num' : ''}`} title={String(o.cells?.[k] ?? '')}>{fmtCell(o.cells?.[k])}</span>)
                : o.hint && <span className="picker-hint">{o.hint}</span>}
            </div>
          ))}
          {shown.length === 0 && <div className="picker-empty">{loading ? 'Đang tải…' : emptyText ?? 'Không tìm thấy'}</div>}
          {options.length > MAX_SHOWN && <div className="picker-empty">Còn {options.length - MAX_SHOWN} dòng nữa — gõ thêm để thu hẹp</div>}
          <div className="picker-foot">
            {onAdd && <button type="button" className="picker-foot-add" onClick={add}>+ {addLabel}{query && !shown.some((o) => o.code === query) ? ` "${query}"` : ''} (F9)</button>}
            {onQuick && <button type="button" className="picker-foot-add" onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); onQuick(); }}>⌕ Tìm nhanh (F3)</button>}
            {footExtra && <button type="button" className="picker-foot-add" title={footExtra.title} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); footExtra.onClick(); }}>{footExtra.label}</button>}
            <span>Gõ mã hoặc tên để lọc · ↑ ↓ chọn · Enter lấy · Esc đóng</span>
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ Tài khoản */

export interface AccountRow { code: string; name: string; level: number; isPosting: boolean; isActive?: boolean; trackPartner?: boolean; isDebt?: boolean }

export function useAccountList() {
  return useQuery({ queryKey: ['accounts', 'picker'], queryFn: () => api.get<AccountRow[]>('/api/v1/accounts', {}), staleTime: 5 * 60_000 });
}

/**
 * Chọn số tài khoản.
 *  - `postingOnly`: chỉ tài khoản chi tiết (ghi sổ được) — dùng khi nhập phiếu, khai báo.
 *  - Bộ lọc báo cáo để mặc định: chọn được cả tài khoản tổng hợp (111 = cộng 1111, 1112…).
 */
// [2026-11-13 Nguyễn Văn Thủy] prefixes: chỉ cho chọn tài khoản trong danh sách lọc của loại chứng từ (Tài khoản ngầm định) (đóng góp)
export function AccountPicker({ postingOnly, prefixes, ...p }: BaseProps & { postingOnly?: boolean; prefixes?: string[] }) {
  const { data = [], isLoading } = useAccountList();
  const [q, setQ] = useState('');
  const options = useMemo(() => {
    const s = plain(q);
    return data
      // [2026-11-11 Nguyễn Văn Thủy] ô chọn tài khoản ghi sổ bỏ tài khoản ngoài bảng (loại 0): máy chủ không nhận trên bút toán Nợ / Có (đóng góp)
      .filter((a) => (!postingOnly || (a.isPosting && !a.code.startsWith('0'))) && a.isActive !== false)
      .filter((a) => !prefixes?.length || prefixes.some((f) => a.code.startsWith(f)))
      .filter((a) => !s || a.code.startsWith(s) || plain(a.name).includes(s))
      .map<PickOption>((a) => ({ code: a.code, name: a.name, level: a.level, strong: !a.isPosting, hint: a.isPosting ? (a.trackPartner || a.isDebt ? 'theo đối tượng' : undefined) : 'TK tổng hợp' }));
  }, [data, q, postingOnly, prefixes?.join(';')]);
  const names = useMemo(() => new Map(data.map((a) => [a.code, a.name])), [data]);
  return <CodePicker {...p} options={options} nameOf={(c) => names.get(c)} onSearch={setQ} loading={isLoading} emptyText="Không có tài khoản khớp" />;
}

/* ------------------------------------------------------------------ Đối tượng */

interface PartnerRow { code: string; name: string; taxCode?: string | null; address?: string | null; phone?: string | null; mobile?: string | null; parentCode?: string | null; parentName?: string | null }

/**
 * Chọn khách hàng / nhà cung cấp — tìm theo mã, tên hoặc mã số thuế (tìm phía máy chủ).
 * `addKind`: cho thêm nhanh ngay tại chỗ (nút +, F9) — dùng trên form chứng từ; danh sách xổ dạng bảng Mã · Tên · MST · Địa chỉ · Điện thoại.
 */
// [2026-11-16 kiennt] groupCode: chỉ liệt kê đối tượng thuộc nhóm đó (ô Thuộc đơn vị cha) (đóng góp)
// [2026-11-18 Nguyễn Văn Thủy] kind: chỉ đối tượng có vai trò này (vd mua hàng chỉ chọn nhà cung cấp) (đóng góp)
export function PartnerPicker({ activeOnly, addKind, groupCode, kind, ...p }: BaseProps & { activeOnly?: boolean; addKind?: 'customer' | 'supplier'; groupCode?: string; kind?: 'customer' | 'supplier' }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const { can } = useAuth();
  const qc = useQueryClient();
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  // activeOnly: chỉ đối tượng đang theo dõi (dùng khi lập phiếu); báo cáo thì tra cả đối tượng đã khoá.
  const list = useQuery({ queryKey: ['partners', 'picker', debounced, activeOnly, groupCode, kind], queryFn: () => api.get<PartnerRow[]>('/api/v1/partners', { search: debounced, pageSize: 30, status: activeOnly ? 'active' : 'all', groupCode: groupCode || undefined, kind }), staleTime: 60_000 });
  const current = useQuery({
    queryKey: ['partners', 'picker-name', p.value],
    enabled: Boolean(p.value) && !p.multiple,
    queryFn: () => api.get<PartnerRow[]>('/api/v1/partners', { search: p.value, pageSize: 5 }),
    staleTime: 5 * 60_000,
  });
  const wide = Boolean(addKind);
  // [2026-11-13 Nguyễn Văn Thủy] đơn vị con hiện kèm "thuộc <đơn vị cha>" để biết là chi nhánh của bên nào (đóng góp)
  const options = useMemo(() => (list.data ?? []).map<PickOption>((x) => ({ code: x.code, name: x.name, hint: [x.taxCode, x.parentCode ? `thuộc ${x.parentName || x.parentCode}` : ''].filter(Boolean).join(' · ') || undefined, cells: [x.taxCode, x.address, x.mobile || x.phone] })), [list.data]);
  const canAdd = Boolean(addKind) && can('catalog:write');
  return (
    <>
      <CodePicker
        {...p}
        options={options}
        nameOf={(c) => current.data?.find((x) => x.code === c)?.name ?? list.data?.find((x) => x.code === c)?.name}
        onSearch={setQ}
        loading={list.isFetching}
        emptyText="Không có đối tượng khớp"
        columns={wide ? [{ label: 'Mã số thuế', width: 110 }, { label: 'Địa chỉ', width: 260 }, { label: 'Điện thoại', width: 100 }] : undefined}
        onAdd={canAdd ? (t) => setAdding(t) : undefined}
        addLabel={addKind === 'supplier' ? 'Thêm nhà cung cấp' : 'Thêm khách hàng'}
      />
      {adding !== null && addKind && (
        <Suspense fallback={null}>
          <PartnerEditor
            kind={addKind}
            initial={adding ? (looksTaxCode(adding) ? { taxCode: adding.trim() } : { name: adding.trim() }) : undefined}
            onSaved={(code) => { void qc.invalidateQueries({ queryKey: ['partners'] }); if (code) p.onChange(code); }}
            onClose={() => setAdding(null)}
          />
        </Suspense>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ Mặt hàng */

interface ItemRow { sku: string; name: string; unit: string; stock?: number | null }

/**
 * Chọn mã hàng — tìm theo mã hoặc tên trong danh mục hàng và các mã đã có phát sinh kho.
 * Danh sách xổ dạng bảng Mã · Tên · ĐVT · Tồn (dòng phiếu: tồn của chi nhánh đang chọn trên phiếu — `stockBranch`; ô khác: chi nhánh đang làm việc,
 * chưa chọn thì cộng mọi chi nhánh).
 * `canAdd`: thêm mặt hàng ngay tại chỗ (nút +, F9) — dùng trên dòng chứng từ.
 */
// [2026-11-19 Nguyễn Văn Thủy] đã chọn nhãn hàng (nhóm cấp 2) thì chỉ tìm / chọn được mặt hàng thuộc nhãn đó (đóng góp)
// [2026-11-19 Nguyễn Văn Thủy] khoanh vùng theo hàng hoá của hợp đồng + nút điền nhanh các mã đã khai (đóng góp)
// [2026-11-27 03:55 PM Nguyễn Văn Thủy] MH22 — thêm nhanh mặt hàng từ dòng hoá đơn NCC: điền sẵn tên, ĐVT, thuế suất, giá mua theo NCC (đóng góp)
/** Điền sẵn khi bấm + thêm mặt hàng (vd từ dòng hoá đơn NCC): tên, ĐVT, thuế suất, giá mua theo NCC. */
// [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — groupCode: thêm mặt hàng từ thẻ CCDC / TSCĐ / dòng hoá đơn theo mục đích mua thì NHÓM HÀNG (danh mục
//   hàng hoá, dịch vụ) điền sẵn, mã tự sinh theo nhóm; bỏ loại hàng (đóng góp)
export interface ThemHangGoiY { /** Khai sẵn loại khi thêm nhanh: 'HH' hàng hoá, 'DICH_VU' dịch vụ — bỏ bước "Khai báo gì?". */ khai?: string; name?: string; unit?: string; groupCode?: string; taxRate?: number | null; ncc?: { partnerCode: string; unit: string; price: number | null; validFrom: string; nccSku: string } }
// [2026-12-07 09:00 PM Võ Hoàng] Sửa BH10 — stockBranch: tồn theo chi nhánh đang chọn trên phiếu (đổi chi nhánh → nạp lại), phiếu chưa chọn chi nhánh → "–" (đóng góp)
// [2026-12-07 09:40 PM Võ Hoàng] Sửa BH10 (chốt Hoàng) — stockWarehouse: tồn theo phân kho đang chọn trên phiếu, nhãn "Tồn (CN02-K1)" (đóng góp)
export function ItemPicker({ canAdd, only, brands, skus, addInitial, themNgay, stockBranch, stockWarehouse, groupRole, giaGanNhat, onQuick, ...p }: BaseProps & { /** Đơn giá mua gần nhất của mã (cột thêm trong danh sách gợi ý). */ giaGanNhat?: (sku: string) => number | undefined; /** Nút Tìm nhanh (F3) ở chân danh sách. */ onQuick?: () => void;  /** Chỉ mặt hàng thuộc cây nhóm có vai trò này (vd 'service' = nhóm Dịch vụ). */ groupRole?: string; /** Chi nhánh của phiếu đang lập: cột Tồn theo chi nhánh này ('' = phiếu chưa chọn chi nhánh → không hiện tồn). Không truyền = chi nhánh đang làm việc. */ stockBranch?: string; /** Phân kho của phiếu (kho xuất / nhận / kiểm): tồn theo kho này ('' = chưa có kho → "–"). Không truyền = cả chi nhánh. */ stockWarehouse?: string; addInitial?: ThemHangGoiY; canAdd?: boolean; /** Đổi số này (khác 0) để mở ngay form thêm mặt hàng (nút "Tạo mã mới" bên ngoài ô). */ themNgay?: number; only?: (sku: string) => boolean; /** Chỉ mặt hàng thuộc các nhãn này (trống = mọi nhãn). */ brands?: string[]; /** Chỉ các mã này (vd hàng hoá của hợp đồng; trống = không khoanh). */ skus?: string[] }) {
  const brandKey = (brands ?? []).filter(Boolean).join(',');
  const skuKey = (skus ?? []).filter(Boolean).join(',');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const { can } = useAuth();
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — nút "Tạo mã mới" ngoài ô (dòng hoá đơn chưa có mã) mở form thêm mặt hàng điền sẵn (đóng góp)
  useEffect(() => { if (themNgay && canAdd) setAdding(''); }, [themNgay]); // eslint-disable-line react-hooks/exhaustive-deps
  const ton = cotTon(stockBranch, workBranch.get(), stockWarehouse);
  const branchCode = ton.branch;
  const warehouseCode = ton.warehouse;
  const list = useQuery({ queryKey: ['inventory-items', debounced, branchCode, warehouseCode, brandKey, skuKey, groupRole], queryFn: () => api.get<ItemRow[]>('/api/v1/inventory/items', { search: debounced, limit: 50, branchCode, warehouseCode, brands: brandKey || undefined, skus: skuKey || undefined, groupRole }), staleTime: 60_000 });
  const current = useQuery({ queryKey: ['inventory-items', 'name', p.value], enabled: Boolean(p.value), queryFn: () => api.get<ItemRow[]>('/api/v1/inventory/items', { search: p.value, limit: 5 }), staleTime: 5 * 60_000 });
  const options = useMemo(() => (list.data ?? []).filter((x) => !only || only(x.sku)).map<PickOption>((x) => ({ code: x.sku, name: x.name, hint: x.unit || undefined, cells: [x.unit, ton.show ? x.stock ?? null : '–', ...(giaGanNhat ? [giaGanNhat(x.sku) ?? null] : [])] })), [list.data, ton.show, giaGanNhat]);
  return (
    <>
      <CodePicker
        {...p}
        options={options}
        nameOf={(c) => current.data?.find((x) => x.sku === c)?.name ?? list.data?.find((x) => x.sku === c)?.name}
        onSearch={setQ}
        loading={list.isFetching}
        emptyText={skuKey ? 'Không có mã khớp trong hàng hoá của hợp đồng' : brandKey ? 'Không có mặt hàng khớp thuộc nhãn đã chọn' : 'Không có mặt hàng khớp'}
        columns={[{ label: 'ĐVT', width: 70 }, { label: ton.label, width: 90, num: true }, ...(giaGanNhat ? [{ label: 'Đơn giá mua gần nhất', width: 150, num: true }] : [])]}
        nameWidth={giaGanNhat ? 320 : 300}
        onQuick={onQuick}
        onAdd={canAdd && can('catalog:write') ? (t) => setAdding(t) : undefined}
        addLabel="Thêm mặt hàng"
      />
      {adding !== null && addInitial?.khai === 'DICH_VU' && (
        <ThemNhanhDichVu ten={adding.trim() || addInitial?.name || ''} onSaved={(sku) => { setAdding(null); p.onChange(sku); }} onClose={() => setAdding(null)} />
      )}
      {adding !== null && addInitial?.khai !== 'DICH_VU' && (
        <Suspense fallback={null}>
          <ProductEditor sku={null}
            initial={adding.trim() || addInitial?.name || addInitial?.unit || addInitial?.groupCode ? {
              ...(addInitial?.groupCode ? { groupCode: addInitial.groupCode } : {}),
              ...(adding.trim() || addInitial?.name ? { name: adding.trim() || addInitial?.name } : {}),
              ...(addInitial?.unit ? { units: [{ unit: addInitial.unit, ratio: 1, isDefault: true, isPurchaseDefault: true, weightKg: null, note: '' }] } : {}),
            } : undefined}
            goiY={addInitial ? { taxRate: addInitial.taxRate, ncc: addInitial.ncc?.partnerCode ? [{ ...addInitial.ncc, incVat: false }] : undefined } : undefined}
            {...(addInitial?.khai ? { khaiBanDau: addInitial.khai } : {})}
            onSaved={(sku) => { if (sku) p.onChange(sku); }} onClose={() => setAdding(null)} />
        </Suspense>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ Danh mục nhỏ (hình thức thanh toán, lý do, loại thuế…) */

/**
 * Chọn trong một danh sách có sẵn ở trình duyệt (vài chục tới vài nghìn dòng: lý do, thuế, nhãn, cây nhóm hàng…).
 * Tìm không dấu, nhiều từ theo thứ tự tuỳ ý ("etsuko sua tam" ra "… / ETSUKO / Sữa tắm, gội"); mặc định chỉ nhận giá
 * trị có trong danh sách (strict).
 */
// [2026-11-13 Nguyễn Văn Thủy] ListPicker nhận onAdd / addLabel: nút + thêm nhanh ngay tại ô (đóng góp)
export function ListPicker({ items, emptyText, strict = true, onAdd, addLabel, ...p }: BaseProps & { items: PickOption[]; emptyText?: string; onAdd?: (text: string) => void; addLabel?: string }) {
  const [q, setQ] = useState('');
  const options = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    // Vừa bấm vào ô đang có giá trị (chữ chưa đổi): hiện đủ danh sách để chọn dòng khác, không lọc theo chính giá trị đó.
    if (!words.length || (p.value && q.trim() === p.value)) return items;
    const s = words.join(' ');
    const hit = items.filter((x) => { const t = `${plain(x.code)} ${plain(x.name)} ${plain(x.hint ?? '')}`; return words.every((w) => t.includes(w)); });
    // Mã đúng / bắt đầu bằng chữ gõ lên đầu.
    return hit.sort((a, b) => Number(plain(b.code) === s) - Number(plain(a.code) === s) || Number(plain(b.code).startsWith(s)) - Number(plain(a.code).startsWith(s)));
  }, [items, q, p.value]);
  const names = useMemo(() => new Map(items.map((x) => [x.code, x.name])), [items]);
  return <CodePicker {...p} strict={strict} options={options} nameOf={(c) => names.get(c)} onSearch={setQ} emptyText={emptyText} onAdd={onAdd} addLabel={addLabel} />;
}

// [2026-12-09 09:00 AM Nguyễn Văn Thủy] DM — thêm nhanh MÃ DỊCH VỤ (vd Dịch vụ điện, nước) từ dòng chứng từ chi phí: chỉ cần tên, mã tự sinh theo nhóm Dịch vụ;
//   không ĐVT, giá bán, giá mua, không qua thẻ khai báo — tăng tốc khai báo (người dùng chốt 09/12). Khai thêm sau ở Danh mục nếu cần (đóng góp)
function ThemNhanhDichVu({ ten, onSaved, onClose }: { ten: string; onSaved: (sku: string) => void; onClose: () => void }) {
  // Tên mã dịch vụ dùng chung mọi kỳ: bỏ phần kỳ trên hoá đơn ("… tháng 10 năm 2026", "… kỳ 11/2026").
  const [name, setName] = useState(ten.replace(/\s*[-–,(]?\s*(tháng|kỳ|ky|thang)\s*\d{1,2}(\s*(năm|nam|\/|-)\s*\d{2,4})?\s*\)?\s*$/i, '').trim().slice(0, 500));
  const [err, setErr] = useState<string | null>(null);
  const [dang, setDang] = useState(false);
  const qc = useQueryClient();
  const ghi = async () => {
    if (!name.trim()) { setErr('Nhập tên dịch vụ'); return; }
    setDang(true); setErr(null);
    try {
      // Đã có mã dịch vụ cùng tên (khai ở phiếu trước) → dùng lại mã đó, không báo trùng.
      const sanCo = (await api.get<{ sku: string; name: string }[]>('/api/v1/inventory/items', { search: name.trim(), limit: 20, groupRole: 'service' }))
        .find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (sanCo) { onSaved(sanCo.sku); return; }
      const nhom = (await api.get<{ code: string; role?: string | null; isActive: boolean }[]>('/api/v1/item-classes/group')).find((c) => c.role === 'service' && c.isActive);
      if (!nhom) throw new Error('Chưa có nhóm Dịch vụ ở Danh mục hàng hoá, dịch vụ (DM11)');
      const { sku } = await api.get<{ sku: string }>('/api/v1/catalog/next-sku', { groupCode: nhom.code });
      await api.put(`/api/v1/catalog/products/${encodeURIComponent(sku)}?new=1`, { name: name.trim(), groupCode: nhom.code });
      void qc.invalidateQueries({ queryKey: ['inventory-items'] });
      onSaved(sku);
    } catch (e) { setErr(errorText(e)); setDang(false); }
  };
  return (
    <Modal small title="Thêm nhanh mã dịch vụ" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={dang} title={dang ? "Đang ghi mã dịch vụ — chờ xong" : "Ghi mã dịch vụ mới"} onClick={() => void ghi()}>Ghi</button></>}>
      <div className="full">
        <label>Tên dịch vụ (*)</label>
        <input className={`input${err ? ' input-error' : ''}`} style={{ width: '100%' }} autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ghi(); }} placeholder="vd Dịch vụ điện" />
        {err && <small className="text-bad">{err}</small>}
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Mã tự sinh theo nhóm Dịch vụ. Không cần khai ĐVT, giá mua, giá bán — bổ sung ở Danh mục hàng hoá, dịch vụ khi cần.</div>
      </div>
    </Modal>
  );
}
