// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — menu trái gọn: nhóm theo việc, bấm mới bung danh sách màn (đóng góp)
/**
 * Thanh menu bên trái: mỗi nhóm một dòng có biểu tượng. [2026-11-20 Nguyễn Văn Thủy] Bấm tên nhóm là vào thẳng màn làm việc chính
 * của nhóm (trang chủ nhóm: Bàn làm việc / Quy trình); rê chuột vào nhóm (hoặc bấm mũi tên ›) thì bung danh sách mọi màn sang phải (đóng góp).
 *  - [2026-11-21 kiennt] NT-MH-005: báo cáo của nhóm bung ra như các mục khác. Nhóm có mục báo cáo trùng tên nhóm (Mua hàng, Bán hàng)
 *    chỉ hiện mục đó, tiêu đề "Báo cáo" (công nợ xem ở Tổng hợp / trang Báo cáo); không có dòng Tất cả báo cáo (đóng góp).
 *  - Rê vào một màn có nút ghim; mã màn hiện ở chú thích, vẫn gõ mã tìm được bằng Ctrl + K.
 *  - Thu gọn (Ctrl + B) chỉ còn biểu tượng, bấm biểu tượng vẫn bung danh sách.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Banknote, BarChart3, BookOpen, Building2, ChartLine, ChevronRight, Hammer, IdCard, Landmark, List, ListEnd, Network, PanelLeftClose, PanelLeftOpen, Percent, PiggyBank, Pin, PinOff, Puzzle, Search, Settings, ShieldCheck, ShoppingBag, ShoppingCart, Store, Target, Users, Wallet, Warehouse, Workflow, type LucideIcon } from 'lucide-react';
import { usePins } from './pins';
import { DANG_PHAT_TRIEN, DANG_PHAT_TRIEN_PAGE, matchHere, nhomHien, REPORT_PAGE, type GonGroup } from './menu-gon';
import { useAuth } from '@/lib/auth';
import type { MenuItem } from '@ketoan/contracts';
import { NhanPhanHe, NutThemNhanh } from './ThemNhanh';
import { useT } from '@bizcity/web-shell/i18n';

const COLLAPSED_KEY = 'ketoan.sidenav.collapsed';
const read = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; }
};
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } };

// [2026-12-16 10:29 AM khanhtd] PHASE-044 — biểu tượng Users cho nhóm Nhân sự (đóng góp)
// [2026-11-20 khanhtd] TRA-CUU — biểu tượng kính lúp cho nhóm Tra cứu (đóng góp)
const ICONS: Record<string, LucideIcon> = { Banknote, BookOpen, Building2, ChartLine, Hammer, IdCard, Landmark, List, ListEnd, Network, Percent, PiggyBank, Puzzle, Search, Settings, ShieldCheck, ShoppingBag, ShoppingCart, Store, Target, Users, Wallet, Warehouse };

/** Biểu tượng của nhóm, dùng chung cho menu trái và trang Tổng quan. */
export function GonIcon({ name, size, color }: { name: string; size?: number; color?: string }) {
  const Icon = ICONS[name] ?? List;
  return <Icon size={size} color={color} />;
}

/** Báo cáo hiện trong danh sách bung: mục trùng tên nhóm thì chỉ mục đó, không thì mọi mục (NT-MH-005). */
// [2026-12-25 10:30 AM Nguyễn Văn Thủy] DANH-MUC — menu Danh mục theo quy trình khai báo 1 → 8: đầu bung có Quy trình khai báo + ô tìm danh mục / mã, nhóm đánh số (đóng góp)
/** Bỏ dấu, chữ thường — để tìm danh mục gõ không dấu vẫn ra. */
const boDau = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
/** Nhóm có menu theo quy trình khai báo (đầu tìm + nhóm đánh số). */
const NHOM_QUY_TRINH = 'danh-muc';
const baoCaoBung = (g: GonGroup) => { const rieng = g.reports.filter((s) => s.label === g.label); return rieng.length ? rieng : g.reports; };

/** Số cột của danh sách bung theo số dòng, để danh mục dài không phải cuộn. */
const columnsOf = (g: GonGroup) => {
  const rows = [...g.sections, ...baoCaoBung(g)].reduce((n, s) => n + s.items.length + (s.label ? 1 : 0), 0);
  return rows > 26 ? 3 : rows > 14 ? 2 : 1;
};

export function SideNav({ menu, groups, active, onChoose, collapsed, onCollapse, onResizeStart }: { menu: MenuItem[]; groups: GonGroup[]; active?: GonGroup; onChoose: (key: string) => void; collapsed: boolean; onCollapse: (v: boolean) => void; onResizeStart?: (e: React.MouseEvent) => void }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const { pathname, search } = useLocation();
  // [2026-12-26 03:42 PM Nguyễn Văn Thủy] PHAN-QUYEN — mục "Đang phát triển" (lộ trình màn) chỉ cho người cài đặt hệ thống, nhân viên nghiệp vụ không thấy (đóng góp)
  const xemLoTrinh = useAuth().can('settings:write');
  const navigate = useNavigate();
  const { isPinned, toggle: togglePin } = usePins();
  const [open, setOpen] = useState<{ key: string; top: number; left: number } | null>(null);
  const root = useRef<HTMLElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const [timDm, setTimDm] = useState('');
  // [2026-11-21 kiennt] NT-MH-005 — tính cả báo cáo (báo cáo đã bung trong danh sách) (đóng góp)
  const best = active ? Math.max(0, ...[...active.sections, ...baoCaoBung(active)].flatMap((s) => s.items.map((m) => matchHere(m.path, pathname, search)))) : 0;

  useEffect(() => { setOpen(null); }, [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { const t = e.target as Node; if (!root.current?.contains(t) && !fly.current?.contains(t)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  // Danh sách dài thì đẩy lên cho vừa đáy màn.
  useEffect(() => {
    if (!open || !fly.current) return;
    // [2026-11-13 Nguyễn Văn Thủy] chừa chỗ thanh cửa sổ dưới đáy (win-dock); dài hơn màn thì cuộn trong khung (đóng góp)
    const dock = document.querySelector('.win-dock')?.getBoundingClientRect();
    const floor = (dock && dock.height > 0 ? dock.top : window.innerHeight) - 8;
    fly.current.style.maxHeight = `${floor - 8}px`;
    fly.current.style.overflowY = 'auto';
    const over = fly.current.getBoundingClientRect().bottom - floor;
    if (over > 0) setOpen((o) => (o ? { ...o, top: Math.max(8, o.top - over) } : o));
  }, [open?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // [2026-11-20 Nguyễn Văn Thủy] rê chuột vào nhóm là bung danh sách màn (chờ 150ms cho khỏi bung khi lướt qua), rời khỏi nhóm và
  // danh sách 250ms thì đóng; bấm tên nhóm vẫn vào thẳng màn làm việc chính (đóng góp)
  const hen = useRef<number>();
  const huyHen = () => { if (hen.current) window.clearTimeout(hen.current); };
  useEffect(() => huyHen, []);
  const reVao = (g: GonGroup, el: HTMLElement) => {
    huyHen();
    hen.current = window.setTimeout(() => {
      const r = el.getBoundingClientRect();
      setOpen((o) => (o?.key === g.key ? o : { key: g.key, top: r.top, left: r.right + 4 }));
    }, open ? 60 : 150);
  };
  const reRa = () => { huyHen(); hen.current = window.setTimeout(() => setOpen(null), 250); };
  const toggle = (g: GonGroup, e: React.MouseEvent<HTMLElement>) => {
    const r = (e.currentTarget.closest('.gon-row') ?? e.currentTarget).getBoundingClientRect();
    setOpen((o) => (o?.key === g.key ? null : { key: g.key, top: r.top, left: r.right + 4 }));
  };
  const openGroup = groups.find((g) => g.key === open?.key);
  const laDm = openGroup?.key === NHOM_QUY_TRINH;
  useEffect(() => { setTimDm(''); }, [open?.key]);
  const locDm = (items: MenuItem[]) => (laDm && timDm.trim() ? items.filter((m) => boDau(`${m.label} ${m.code ?? ''}`).includes(boDau(timDm.trim()))) : items);

  return (
    <aside className={`sidenav gon${collapsed ? ' collapsed' : ''}`} aria-label="Menu chức năng" ref={root}>
      <nav className="sidenav-body">
        <NutThemNhanh menu={menu} collapsed={collapsed} />
        <NhanPhanHe collapsed={collapsed} />
        {nhomHien(groups).filter((g) => g.key !== 'tra-cuu').map((g) => {
          const isActive = active?.key === g.key && pathname !== REPORT_PAGE;
          return (
            <button key={g.key} type="button" className={`gon-row${isActive ? ' active' : ''}${open?.key === g.key ? ' open' : ''}`} title={`${g.label} — bấm để vào ${g.homeLabel ?? 'Tổng quan'}, rê chuột để xem mọi màn`} onClick={() => { huyHen(); setOpen(null); onChoose(g.key); navigate(g.home); }} onMouseEnter={(e) => reVao(g, e.currentTarget)} onMouseLeave={reRa}>
              <GonIcon name={g.icon} size={17} /><span>{g.label}</span>
              <span role="button" tabIndex={-1} className="gon-arrow" title="Xem mọi màn của nhóm" aria-expanded={open?.key === g.key} onClick={(e) => { e.stopPropagation(); huyHen(); toggle(g, e); }}><ChevronRight size={14} /></span>
            </button>
          );
        })}
        <NavLink to={REPORT_PAGE} end className={() => `gon-row${pathname === REPORT_PAGE && !new URLSearchParams(search).get('nhom') ? ' active' : ''}`} title="Tất cả báo cáo, sổ sách"><BarChart3 size={17} /><span>{t('ketoan:field.report')}</span></NavLink>
        {/* [2026-11-25 Nguyễn Văn Thủy] một mục gom mọi việc đang phát triển (đóng góp) */}
        {xemLoTrinh && <NavLink to={DANG_PHAT_TRIEN_PAGE} className={() => `gon-row${pathname === DANG_PHAT_TRIEN_PAGE ? ' active' : ''}`} title="Các việc đang phát triển, xếp theo nhóm menu"><Hammer size={17} /><span>Đang phát triển</span></NavLink>}
        {/* [2026-11-27 01:30 PM Nguyễn Văn Thủy] HT — Tra cứu xuống cuối menu trái (đóng góp) */}
        {nhomHien(groups).filter((g) => g.key === 'tra-cuu').map((g) => {
          const isActive = active?.key === g.key && pathname !== REPORT_PAGE;
          return (
            <button key={g.key} type="button" className={`gon-row${isActive ? ' active' : ''}${open?.key === g.key ? ' open' : ''}`} title={`${g.label} — bấm để vào ${g.homeLabel ?? 'Tổng quan'}, rê chuột để xem mọi màn`} onClick={() => { huyHen(); setOpen(null); onChoose(g.key); navigate(g.home); }} onMouseEnter={(e) => reVao(g, e.currentTarget)} onMouseLeave={reRa}>
              <GonIcon name={g.icon} size={17} /><span>{g.label}</span>
              <span role="button" tabIndex={-1} className="gon-arrow" title="Xem mọi màn của nhóm" aria-expanded={open?.key === g.key} onClick={(e) => { e.stopPropagation(); huyHen(); toggle(g, e); }}><ChevronRight size={14} /></span>
            </button>
          );
        })}
      </nav>
      <button className="sidenav-toggle" title={collapsed ? 'Mở rộng menu (Ctrl + B)' : 'Thu gọn menu (Ctrl + B)'} onClick={() => onCollapse(!collapsed)}>
        {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /> Thu gọn</>}
      </button>
      {!collapsed && onResizeStart && <div className="sidenav-resize" onMouseDown={onResizeStart} title="Kéo để đổi bề rộng menu" />}
      {/* Gắn thẳng vào body để không bị bảng, cột lọc của màn bên dưới đè lên. */}
      {open && openGroup && createPortal(
        <div ref={fly} className={`gon-fly cot-${laDm ? 3 : columnsOf(openGroup)}${laDm ? ' gon-fly-qt' : ''}`} style={{ top: open.top, left: open.left }} onMouseEnter={huyHen} onMouseLeave={reRa}>
          {laDm && (
            <div className="gon-fly-qt-dau">
              <div className="gon-fly-qt-hang">
                <Link className="gon-fly-qt-link" to={openGroup.home} onClick={() => onChoose(openGroup.key)}><Workflow size={16} /> Quy trình khai báo</Link>
                <input className="input" value={timDm} onChange={(e) => setTimDm(e.target.value)} placeholder="Tìm danh mục hoặc mã, ví dụ DM12" aria-label="Tìm danh mục" />
              </div>
              <div className="gon-fly-qt-chu">Khai báo theo thứ tự 1 đến {openGroup.sections.length}. Trong mỗi bước, danh mục phía trên cần có trước.</div>
            </div>
          )}
          <div className="gon-fly-body">
            {!laDm && <Link className="gon-fly-item" to={openGroup.home} onClick={() => onChoose(openGroup.key)}><span>{openGroup.homeLabel ?? 'Tổng quan'}</span></Link>}
            {openGroup.sections.map((s, i) => locDm(s.items).length > 0 && (
              <div key={s.label ?? i} className="gon-fly-sec">
                {s.label && <div className="gon-fly-head">{laDm && <span className="gon-fly-so">{i + 1}</span>}{s.label}</div>}
                {locDm(s.items).map((m) => (
                  <Link key={m.key} to={m.path!} onClick={() => onChoose(openGroup.key)} title={m.code ? `${m.label} (${m.code})` : m.label} className={`gon-fly-item${active?.key === openGroup.key && best > 0 && matchHere(m.path, pathname, search) === best ? ' active' : ''}${isPinned(m.key) ? ' pinned' : ''}`}>
                    <span>{m.label}</span>
                    {/* [2026-11-17 kiennt] hiện lại mã màn cạnh tên (DM05, ACC41…) (đóng góp) */}
                    {m.code && <small className="gon-fly-code">{m.code}</small>}
                    <button type="button" className="pin-btn" title={isPinned(m.key) ? 'Bỏ ghim khỏi thanh trên cùng' : 'Ghim lên thanh trên cùng (màn hay dùng)'} onClick={(e) => { e.preventDefault(); e.stopPropagation(); togglePin(m.key); }}>
                      {isPinned(m.key) ? <PinOff size={13} /> : <Pin size={13} />}
                    </button>
                  </Link>
                ))}
                {s.soon?.map((label) => <span key={label} className="gon-fly-item disabled" title="Chức năng đang phát triển, sẽ có ở bản sau"><span>{label}</span><small>{DANG_PHAT_TRIEN}</small></span>)}
              </div>
            ))}
            {/* [2026-11-21 kiennt] NT-MH-005 — báo cáo bung như các mục khác; chỉ một mục thì tiêu đề "Báo cáo" (đóng góp) */}
            {!laDm && baoCaoBung(openGroup).map((s, i, ds) => (
              <div key={`bc-${s.label ?? i}`} className="gon-fly-sec">
                <div className="gon-fly-head">{ds.length === 1 || !s.label ? 'Báo cáo' : `Báo cáo · ${s.label}`}</div>
                {s.items.map((m) => (
                  <Link key={m.key} to={m.path!} onClick={() => onChoose(openGroup.key)} title={m.code ? `${m.label} (${m.code})` : m.label} className={`gon-fly-item${active?.key === openGroup.key && best > 0 && matchHere(m.path, pathname, search) === best ? ' active' : ''}${isPinned(m.key) ? ' pinned' : ''}`}>
                    <span>{m.label}</span>
                    {m.code && <small className="gon-fly-code">{m.code}</small>}
                    <button type="button" className="pin-btn" title={isPinned(m.key) ? 'Bỏ ghim khỏi thanh trên cùng' : 'Ghim lên thanh trên cùng (màn hay dùng)'} onClick={(e) => { e.preventDefault(); e.stopPropagation(); togglePin(m.key); }}>
                      {isPinned(m.key) ? <PinOff size={13} /> : <Pin size={13} />}
                    </button>
                  </Link>
                ))}
              </div>
            ))}
            {/* [2026-12-11 Nguyễn Văn Thủy] MENU — mục Báo cáo cuối menu mỗi phân hệ: mở trang báo cáo lọc sẵn đúng phân hệ (mọi nhóm báo cáo của nó) (đóng góp) */}
            {!laDm && openGroup.reports.length > 0 && (
              <div className="gon-fly-sec">
                <Link className={`gon-fly-item${pathname === REPORT_PAGE && new URLSearchParams(search).get('nhom') === openGroup.key ? ' active' : ''}`} to={`${REPORT_PAGE}?nhom=${openGroup.key}`} onClick={() => onChoose(openGroup.key)}
                  title={`Mọi báo cáo của ${openGroup.label}`}>
                  <span className="row" style={{ gap: 6, alignItems: 'center' }}><BarChart3 size={14} /> <b>Báo cáo {openGroup.label}</b></span>
                </Link>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </aside>
  );
}

const WIDTH_KEY = 'ketoan.sidenav.width';
export const sideNavWidth = {
  get: () => { const w = read<number>(WIDTH_KEY, 224); return w >= 200 && w <= 520 ? w : 224; },
  set: (v: number) => write(WIDTH_KEY, v),
};

export const sideNavCollapsed = {
  get: () => read<boolean>(COLLAPSED_KEY, false),
  set: (v: boolean) => write(COLLAPSED_KEY, v),
};
