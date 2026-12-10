// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — nút có menu con dùng chung: bấm phần chữ = việc chính, bấm ▾ = danh sách việc (có chữ, không menu ⋯) (đóng góp)
/**
 * NÚT KÈM MENU: [Việc chính | ▾]. Không có việc chính (onClick trống) thì cả nút mở menu.
 * Menu vẽ ra document.body (không bị khung cuộn của bảng cắt), tự lật lên trên khi sát đáy màn hình, Esc / bấm ra ngoài là đóng.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import './nut-menu.css';

export interface MucMenu { key: string; label: ReactNode; onClick: () => void; disabled?: boolean; title?: string; /** Kẻ vạch trên mục (tách nhóm). */ tach?: boolean; nguyHiem?: boolean }

export function NutMenu({ label, onClick, items, className = 'btn btn-sm', title, disabled, align = 'right' }: {
  label: ReactNode; onClick?: () => void; items: MucMenu[]; className?: string; title?: string; disabled?: boolean; align?: 'left' | 'right';
}) {
  const [mo, setMo] = useState(false);
  const [vt, setVt] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  const goc = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const datViTri = () => {
    if (!goc.current) return;
    const r = goc.current.getBoundingClientRect();
    const h = menu.current?.offsetHeight ?? 200;
    const w = menu.current?.offsetWidth ?? 220;
    const top = r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4;
    const left = align === 'right' ? Math.max(8, r.right - w) : Math.min(r.left, window.innerWidth - w - 8);
    setVt({ top, left, minWidth: r.width });
  };
  useLayoutEffect(() => { if (mo) datViTri(); }, [mo, align]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !goc.current?.contains(e.target as Node)) setMo(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    // Bảng cuộn (kể cả bảng tự cuộn tới dòng vừa bấm): menu đi theo nút; nút ra khỏi màn hình thì đóng.
    const cuon = (e: Event) => {
      if (menu.current?.contains(e.target as Node)) return;
      const r = goc.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) setMo(false); else datViTri();
    };
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', cuon, true);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', cuon, true); };
  }, [mo]);
  return (
    <span ref={goc} className="nut-menu" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {onClick ? <>
        <button type="button" className={`${className} nut-menu-chinh`} disabled={disabled} title={title} onClick={onClick}>{label}</button>
        <button type="button" className={`${className} nut-menu-mui`} disabled={disabled} aria-label="Các lựa chọn khác" title="Các lựa chọn khác" onClick={() => setMo(!mo)}><ChevronDown size={13} /></button>
      </> : <button type="button" className={className} disabled={disabled} title={title} onClick={() => setMo(!mo)}>{label} <ChevronDown size={13} /></button>}
      {mo && createPortal(
        <div ref={menu} className="nut-menu-ds" role="menu" style={{ position: 'fixed', top: vt?.top ?? -9999, left: vt?.left ?? -9999, minWidth: vt?.minWidth }}>
          {items.map((m) => (
            <button key={m.key} type="button" role="menuitem" className={`nut-menu-muc${m.tach ? ' tach' : ''}${m.nguyHiem ? ' nguy-hiem' : ''}`} disabled={m.disabled} title={m.title}
              onClick={() => { setMo(false); m.onClick(); }}>{m.label}</button>
          ))}
        </div>, document.body)}
    </span>
  );
}
