// [2026-11-11 Nguyễn Văn Thủy] MENU — nút Thêm nhanh và mục Thường dùng ở đầu menu trái (đóng góp)
/**
 * Đầu menu trái:
 *  - Nút **Thêm nhanh**: bấm hiện bảng các chứng từ / danh mục hay lập, chia theo nhóm việc (lib/themNhanh.ts). Bấm một mục là
 *    mở màn đó với form thêm mới bật sẵn. Mục người dùng không có quyền mở màn thì không hiện.
 *  - Mục **Thường dùng**: màn đã ghim và màn mở nhiều (đếm trên máy), bấm để mở; nút "Ghim trang này" ghim / bỏ ghim màn đang xem.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronUp, Pin, PinOff, Plus, Star } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { THEM_NHANH } from '@/lib/themNhanh';
import { useHayDung } from './hay-dung';
import { usePins } from './pins';
import { useT } from '@bizcity/web-shell/i18n';

const allowedPaths = (menu: MenuItem[]) => new Set(menu.flatMap((g) => [g, ...(g.children ?? [])]).map((m) => m.path?.split('?')[0]).filter(Boolean) as string[]);

export function NutThemNhanh({ menu, collapsed }: { menu: MenuItem[]; collapsed: boolean }) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();
  const groups = useMemo(() => {
    const ok = allowedPaths(menu);
    return THEM_NHANH.map((g) => ({ ...g, items: g.items.filter((i) => ok.has(i.base)) })).filter((g) => g.items.length);
  }, [menu]);
  // [2026-11-17 Nguyễn Văn Thủy] mã màn cạnh tên trong bảng Thêm nhanh (đóng góp)
  const codeOf = useMemo(() => { const c = new Map<string, string>(); for (const m of menu.flatMap((g) => [g, ...(g.children ?? [])])) { const b = m.path?.split('?')[0]; if (b && m.code && !c.has(b)) c.set(b, m.code); } return c; }, [menu]);
  useEffect(() => { setAt(null); }, [pathname, search]);
  useEffect(() => {
    if (!at) return;
    const onDown = (e: MouseEvent) => { const t = e.target as Node; if (!btn.current?.contains(t) && !pop.current?.contains(t)) setAt(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAt(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [at]);
  if (!groups.length) return null;
  const toggle = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    setAt((x) => (x ? null : { top: r.bottom + 6, left: r.left }));
  };
  return (
    <>
      <button ref={btn} type="button" className={`gd-them${at ? ' open' : ''}`} title="Thêm nhanh chứng từ, danh mục" aria-expanded={Boolean(at)} onClick={toggle}>
        <Plus size={16} />{!collapsed && <span>Thêm nhanh</span>}
      </button>
      {at && createPortal(
        <div ref={pop} className="gd-them-pop" style={{ top: at.top, left: at.left }} role="menu">
          {groups.map((g) => (
            <div key={g.label} className="gd-them-nhom">
              <div className="gd-them-head">{g.label}</div>
              {g.items.map((i) => <Link key={i.path} role="menuitem" to={i.path}>{i.label}{codeOf.get(i.base) && <small className="gon-fly-code" style={{ marginLeft: 6 }}>{codeOf.get(i.base)}</small>}</Link>)}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

const OPEN_KEY = 'ketoan.hay-dung.mo';

// [2026-11-17 Nguyễn Văn Thủy] Thường dùng lên thanh trên: rê chuột vào "Thường dùng" là xổ danh sách (màn ghim + màn mở nhiều), ghim / bỏ ghim trang đang xem (đóng góp)
export function HayDungTop({ menu }: { menu: MenuItem[] }) {
  const list = useHayDung(menu).slice(0, 12);
  const { pathname } = useLocation();
  const { isPinned, toggle } = usePins();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = () => { window.clearTimeout(timer.current); const r = btnRef.current?.getBoundingClientRect(); if (r) setAt({ top: r.bottom + 4, left: r.left }); setOpen(true); };
  const hide = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(false), 200); };
  useEffect(() => { setOpen(false); }, [pathname]);
  const current = menu.flatMap((g) => g.children ?? []).find((m) => m.path?.split('?')[0] === pathname);
  return (
    <span className="hay-top" onMouseEnter={show} onMouseLeave={hide}>
      <button ref={btnRef} type="button" className={`pinbar-co-dinh hay-top-btn${open ? ' open' : ''}`} onClick={() => (open ? setOpen(false) : show())} aria-expanded={open} title="Màn đã ghim và màn mở nhiều">
        <Star size={15} /> Thường dùng <ChevronDown size={13} />
      </button>
      {open && createPortal(
        <div className="hay-top-pop" role="menu" style={{ top: at.top, left: at.left }} onMouseEnter={show} onMouseLeave={hide}>
          {list.map((h) => (
            <NavLink key={h.item.key} role="menuitem" to={h.item.path!} className="hay-top-item" title={h.item.code ? `${h.item.label} (${h.item.code})` : h.item.label}>
              {h.pinned ? <Pin size={13} /> : <Star size={13} />}<span>{h.item.label}</span>{h.item.code && <small>{h.item.code}</small>}
            </NavLink>
          ))}
          {!list.length && <div className="hay-top-trong">Màn mở nhiều sẽ hiện ở đây</div>}
          {current && (
            <button type="button" className="hay-top-ghim" onClick={() => toggle(current.key)} title={`${isPinned(current.key) ? 'Bỏ ghim' : 'Ghim'} ${current.label}`}>
              {isPinned(current.key) ? <><PinOff size={13} /> Bỏ ghim trang này</> : <><Pin size={13} /> Thường dùng trang này</>}
            </button>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}

/** Menu trái chỉ còn nhãn "Phân hệ" (Thường dùng đã lên thanh trên). */
export function NhanPhanHe({ collapsed }: { collapsed: boolean }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  return collapsed ? null : <div className="gd-hay"><div className="gd-nav-label">{t('ketoan:field.module')}</div></div>;
}

export function HayDungNav({ menu, collapsed }: { menu: MenuItem[]; collapsed: boolean }) {
  const { t } = useT();
  const list = useHayDung(menu).slice(0, 6);
  const { pathname } = useLocation();
  const { isPinned, toggle } = usePins();
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(OPEN_KEY) !== '0'; } catch { return true; } });
  const flip = () => setOpen((v) => { try { localStorage.setItem(OPEN_KEY, v ? '0' : '1'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } return !v; });
  const current = menu.flatMap((g) => g.children ?? []).find((m) => m.path?.split('?')[0] === pathname);
  if (collapsed) return null;
  return (
    <div className="gd-hay">
      <div className="gd-nav-label"><button type="button" onClick={flip} title={open ? 'Thu mục Thường dùng' : 'Mở mục Thường dùng'}>Thường dùng {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</button></div>
      {open && (
        <>
          {list.map((h) => (
            <NavLink key={h.item.key} to={h.item.path!} className="gd-hay-item" title={h.item.code ? `${h.item.label} (${h.item.code})` : h.item.label}>
              {h.pinned ? <Pin size={13} /> : <Star size={13} />}<span>{h.item.label}</span>
            </NavLink>
          ))}
          {!list.length && <div className="gd-hay-trong">Màn mở nhiều sẽ hiện ở đây</div>}
          {current && (
            <button type="button" className="gd-hay-ghim" onClick={() => toggle(current.key)} title={`${isPinned(current.key) ? 'Bỏ ghim' : 'Ghim'} ${current.label}`}>
              {isPinned(current.key) ? <><PinOff size={13} /> Bỏ ghim trang này</> : <><Pin size={13} /> Thường dùng trang này</>}
            </button>
          )}
        </>
      )}
      <div className="gd-nav-label">{t('ketoan:field.module')}</div>
    </div>
  );
}
