// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: mỗi thẻ màn bọc `KhungBangChinh` (lưới chính của màn tự gọn, Xuất / Cột lên thanh nút) (đóng góp)
/**
 * Vùng làm việc nhiều thẻ: mỗi màn mở thành một thẻ, chuyển qua lại vẫn giữ nguyên ô lọc, số liệu đang xem.
 *
 * Cách chạy: thẻ là một đường dẫn (pathname). Mở menu / bấm liên kết → đổi địa chỉ trên trình duyệt →
 * thẻ của đường dẫn đó được mở (chưa có thì thêm). Mọi thẻ đã mở cùng được dựng, thẻ không xem thì ẩn đi
 * (không dựng lại khi quay lại). Mỗi thẻ dựng bảng route với đường dẫn riêng của nó (<Routes location>),
 * nên các màn trong thẻ đọc đúng tham số của mình.
 *
 * Thao tác: bấm thẻ để chuyển; × hoặc bấm chuột giữa để đóng; chuột phải để đóng thẻ khác / đóng tất cả;
 * kéo thả thẻ sang vị trí khác để sắp xếp (vạch xanh báo chỗ thả; màn trong thẻ không dựng lại).
 * Danh sách thẻ được nhớ trong phiên (tải lại trang vẫn còn). Tối đa MAX_TABS thẻ: quá thì đóng thẻ cũ nhất.
 */
import { KhungBangChinh } from '@/components/khung/BangChinh';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoutesFromChildren, matchRoutes, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { X } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { pageRoutes } from '../pages';
import { LoiManHinh } from '../components/LoiManHinh'; // [2026-11-22 05:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4b: khung lỗi theo màn
import { inFrame, khoaTheoNguoi } from '@/lib/auth';
import { CORE_MENU, MODULES } from './menu';
import { baoDongThe } from './WindowDock';
import { GON_DEFS, groupHome, OLD_HOME_ALIASES } from './menu-gon';
import { useT } from '@bizcity/web-shell/i18n';
import { dichMenu, tenMucDich } from './dichMenu';

interface Tab { pathname: string; search: string; key: number }

const STORE_KEY = 'ketoan.tabs';
const MAX_TABS = 20;
let seq = 0;
/** Đường dẫn cũ đã gộp vào màn khác: không mở thẻ riêng, chuyển thẳng sang màn mới (giữ tham số ?mo, ?loai…). */
const ALIASES: Record<string, string> = { ...OLD_HOME_ALIASES, '/mua-hang/chung-tu': '/mua-hang/tong-hop', '/mua-hang/phieu-mua': '/mua-hang/tong-hop', '/mua-hang/tra-ncc': '/mua-hang/tong-hop', '/kho/van-hanh': '/kho/kiem-soat-noi-bo' };

// [2026-12-12 11:00 AM kiennt] TAI-LAI — tải lại trang không nhảy về Tổng quan: thẻ nhớ đường dẫn không còn màn (màn đã đổi tên / xoá, nhánh khác)
// dựng route bắt-mọi-đường của pageRoutes, <Navigate to="/"> trong thẻ ẩn kéo cả ứng dụng về "/". Thẻ như vậy bỏ đi, không mở (đóng góp)
const ROUTES = createRoutesFromChildren(pageRoutes);
/** Đường dẫn có màn thật (không rơi vào route bắt-mọi-đường "*"). */
export function coMan(pathname: string): boolean {
  const m = matchRoutes(ROUTES, pathname);
  return Boolean(m && m[m.length - 1]?.route.path !== '*');
}

/** Thẻ khôi phục sau tải lại: bỏ lệnh "mở / lập phiếu" trong địa chỉ (?mo, ?moi…) — phiếu đang dở đã được giữ riêng, không mở thêm phiếu trắng. */
function boLenhMo(search: string) {
  const q = new URLSearchParams(search);
  for (const k of ['mo', 'moi', 'nhan-tu', 'tu-hoa-don', 'nhap-excel']) q.delete(k);
  const r = q.toString();
  return r ? `?${r}` : '';
}
export function loadTabs(): Tab[] {
  // Nhúng trong trang quản trị: mỗi khung một màn, không khôi phục thẻ (các khung dùng chung bộ nhớ phiên).
  if (inFrame) return [];
  try {
    // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — thẻ nhớ cả ở bộ nhớ máy (localStorage): mất điện / đóng trình duyệt mở lại vẫn còn thẻ và phiếu dở (đóng góp)
    // [2026-12-21 11:48 AM Võ Hoàng] BL-20 — thẻ nhớ theo bộ sổ và người dùng (`ketoan.tabs:<id đơn vị>:<id người dùng>`); chưa đăng nhập thì không có thẻ nhớ (UAT81) (đóng góp)
    const k = khoaTheoNguoi(STORE_KEY);
    if (!k) return [];
    const v = JSON.parse(sessionStorage.getItem(k) ?? localStorage.getItem(k) ?? '[]') as { pathname: string; search: string }[];
    return Array.isArray(v) ? v.filter((t) => typeof t.pathname === 'string').map((t) => ({ pathname: ALIASES[t.pathname] ?? t.pathname, search: boLenhMo(t.search ?? ''), key: ++seq })).filter((t, i, a) => coMan(t.pathname) && a.findIndex((x) => x.pathname === t.pathname) === i) : [];
  } catch {
    return [];
  }
}

/** Nhớ danh sách thẻ (đường dẫn + tham số) để tải lại trang vẫn còn. */
export function luuThe(tabs: { pathname: string; search: string }[]) {
  const k = khoaTheoNguoi(STORE_KEY);
  if (!k) return; // chưa đăng nhập: không nhớ thẻ không chủ
  try { const j = JSON.stringify(tabs.map(({ pathname, search }) => ({ pathname, search }))); sessionStorage.setItem(k, j); localStorage.setItem(k, j); } catch { /* nuot-loi: chế độ riêng tư chặn bộ nhớ — thẻ vẫn chạy, chỉ không nhớ */ }
}

export function TabWorkspace({ menu, strip }: { menu: MenuItem[]; strip?: ReactNode }) {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState<Tab[]>(loadTabs);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; pathname: string } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // Kéo thả sắp xếp thẻ: thẻ đang kéo và chỗ thả (trước / sau thẻ nào).
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ pathname: string; after: boolean } | null>(null);
  const moveTab = (from: string, to: string, after: boolean) => {
    if (from === to) return;
    setTabs((list) => {
      const moving = list.find((t) => t.pathname === from);
      if (!moving) return list;
      const rest = list.filter((t) => t.pathname !== from);
      const idx = rest.findIndex((t) => t.pathname === to);
      if (idx < 0) return list;
      rest.splice(after ? idx + 1 : idx, 0, moving);
      return rest;
    });
  };
  const endDrag = () => { setDragging(null); setDropAt(null); };

  // Tên thẻ: tên chức năng trên menu, kèm mã.
  // [2026-12-20 12:42 AM Võ Hoàng] PHASE-047 — I18N đợt 3: tên thẻ theo ngôn ngữ — menu gốc dự phòng và trang chủ module cũng dịch (layout/dichMenu.ts) (đóng góp)
  const { t, locale } = useT();
  const titles = useMemo(() => {
    const tenModule = (x: (typeof MODULES)[number]) => (locale === 'vi' ? undefined : tenMucDich({ key: `mod-${x.key}`, label: x.label }, t)) ?? x.label;
    const m = new Map<string, { label: string; code?: string }>([['/', { label: 'Tổng quan' }], ['/bao-cao', { label: 'Báo cáo' }], ['/dang-phat-trien', { label: 'Đang phát triển' }], ...GON_DEFS.map((g) => [groupHome(g.key), { label: g.label }] as [string, { label: string }]), ...MODULES.map((x) => [`/app/${x.key}`, { label: tenModule(x) }] as [string, { label: string }])]);
    for (const g of menu) for (const c of [g, ...(g.children ?? [])]) if (c.path && !m.has(c.path)) m.set(c.path, { label: c.label, code: c.code });
    // [2026-12-16 10:00 AM kiennt] NT-KT-001 — thẻ còn nhớ của màn người đang đăng nhập không có quyền (vd đổi tài khoản cùng máy): vẫn lấy tên từ menu gốc, không hiện đường dẫn (đóng góp)
    for (const g of dichMenu(CORE_MENU, t, locale)) for (const c of [g, ...(g.children ?? [])]) if (c.path && !m.has(c.path)) m.set(c.path, { label: c.label, code: c.code });
    return m;
  }, [menu, t, locale]);

  // Đổi địa chỉ → mở / chọn thẻ tương ứng.
  useEffect(() => {
    const { pathname, search } = location;
    if (ALIASES[pathname]) { navigate(ALIASES[pathname] + search, { replace: true, state: { alias: true } }); return; }
    // Gõ / bấm tới đường dẫn không có màn: về Tổng quan, không mở thẻ (thẻ lạ nhớ lại sẽ kéo ứng dụng về "/" mỗi lần tải lại).
    if (!coMan(pathname)) { navigate('/', { replace: true }); return; }
    const aliased = Boolean((location.state as { alias?: boolean } | null)?.alias);
    setTabs((list) => {
      const found = list.find((t) => t.pathname === pathname);
      if (found) {
        // Cùng màn nhưng tham số khác (ví dụ bấm từ tổng hợp công nợ sang sổ chi tiết của một khách): dựng lại thẻ.
        // Cùng tham số nhưng là BẤM LIÊN KẾT (không phải bấm chuyển thẻ) — vd lần 2 bấm "Đơn đặt hàng" ở hồ sơ NCC (?moi=order&ncc=…):
        // cũng dựng lại để màn chạy lại lệnh trong liên kết (mở phiếu mới…). Chuyển thẻ (state.tab) thì giữ nguyên màn.
        const relink = navType !== 'REPLACE' && found.search === search && Boolean(search) && !(location.state as { tab?: boolean } | null)?.tab;
        // Trang tự ghi trạng thái lên địa chỉ (navigate replace, vd thẻ con ?the=…): chỉ nhớ đường dẫn, KHÔNG dựng lại trang.
        // [2026-11-25 Nguyễn Văn Thủy] chuyển sang thẻ đã mở (bấm thẻ, bấm ô hộp thoại ở thanh dưới): KHÔNG dựng lại màn dù địa chỉ còn tham số
        // cũ (vd ?moi=order) — dựng lại làm mất phiếu đang nhập dở trong hộp thoại thu nhỏ (đóng góp)
        if ((location.state as { tab?: boolean } | null)?.tab) return list;
        if (aliased) return list.map((t) => (t === found ? { ...t, search, key: ++seq } : t)); // đến từ liên kết cũ: chạy lại lệnh trong liên kết
        if (navType === 'REPLACE' && found.search !== search) return list.map((t) => (t === found ? { ...t, search } : t));
        return found.search === search && !relink ? list : list.map((t) => (t === found ? { ...t, search, key: ++seq } : t));
      }
      let next = [...list, { pathname, search, key: ++seq }];
      if (next.length > MAX_TABS) next = next.filter((t, i) => i !== next.findIndex((x) => x.pathname !== pathname));
      return next;
    });
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (inFrame) return;
    luuThe(tabs);
  }, [tabs]);

  // Cuộn thẻ đang xem vào tầm nhìn.
  useEffect(() => {
    barRef.current?.querySelector('.ws-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [location.pathname, tabs.length]);

  useEffect(() => {
    if (!menuAt) return;
    const close = () => setMenuAt(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('click', close); window.removeEventListener('scroll', close, true); };
  }, [menuAt]);

  const open = (t: Tab) => navigate(t.pathname + t.search, { state: { tab: true } });
  const closeTabs = (keep: (t: Tab) => boolean) => {
    const rest = tabs.filter(keep);
    baoDongThe(tabs.filter((t) => !keep(t)).map((t) => t.pathname)); // hộp thoại trong thẻ đóng vẫn giữ (ô mờ ở thanh dưới)
    setTabs(rest);
    if (!rest.some((t) => t.pathname === location.pathname)) {
      // Đóng thẻ đang xem: chuyển sang thẻ bên phải, không có thì bên trái, không còn thẻ nào thì về Tổng quan.
      const idx = tabs.findIndex((t) => t.pathname === location.pathname);
      const target = rest[Math.min(idx, rest.length - 1)];
      navigate(target ? target.pathname + target.search : '/', { state: { tab: true } });
    }
  };
  const close = (pathname: string) => closeTabs((t) => t.pathname !== pathname);
  // [2026-11-16 Nguyễn Văn Thủy] nơi khác (vd nút Thiết lập ở thanh trên) xin đóng một thẻ (đóng góp)
  const closeRef = useRef(close); closeRef.current = close;
  useEffect(() => {
    const on = (e: Event) => closeRef.current(String((e as CustomEvent<string>).detail));
    window.addEventListener('ws-close-tab', on);
    return () => window.removeEventListener('ws-close-tab', on);
  }, []);

  return (
    <div className="workspace">
      <div className="ws-tabs" ref={barRef} role="tablist">
        {tabs.map((t) => {
          // Trang con (vd hồ sơ NCC /mua-hang/nha-cung-cap/NC100227): tên mục menu cha gần nhất + phần đuôi.
          const parent = titles.get(t.pathname) ? undefined : [...titles.keys()].filter((k) => k !== '/' && t.pathname.startsWith(`${k}/`)).sort((x, y) => y.length - x.length)[0];
          const info = titles.get(t.pathname) ?? (parent ? { label: `${titles.get(parent)!.label} · ${decodeURIComponent(t.pathname.slice(parent.length + 1))}`, code: titles.get(parent)!.code } : undefined);
          const active = t.pathname === location.pathname;
          return (
            <div
              key={t.pathname}
              role="tab"
              aria-selected={active}
              className={`ws-tab ${active ? 'active' : ''}${dragging === t.pathname ? ' dragging' : ''}${dropAt?.pathname === t.pathname && dragging !== t.pathname ? (dropAt.after ? ' drop-after' : ' drop-before') : ''}`}
              draggable
              onDragStart={(e) => { setDragging(t.pathname); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.pathname); }}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
                const after = e.clientX > b.left + b.width / 2;
                if (dropAt?.pathname !== t.pathname || dropAt.after !== after) setDropAt({ pathname: t.pathname, after });
              }}
              onDrop={(e) => { e.preventDefault(); if (dragging && dropAt) moveTab(dragging, dropAt.pathname, dropAt.after); endDrag(); }}
              onDragEnd={endDrag}
              title={info?.code ? `${info.label} (${info.code})` : info?.label ?? t.pathname}
              onClick={() => open(t)}
              onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); close(t.pathname); } }}
              onContextMenu={(e) => { e.preventDefault(); setMenuAt({ x: e.clientX, y: e.clientY, pathname: t.pathname }); }}
            >
              <span className="ws-tab-label">{info?.label ?? t.pathname}</span>
              {info?.code && <span className="ws-tab-code">{info.code}</span>}
              <button className="ws-tab-close" title="Đóng thẻ" onClick={(e) => { e.stopPropagation(); close(t.pathname); }}><X size={13} /></button>
            </div>
          );
        })}
        {/* Đóng nhanh: giữ lại thẻ đang xem, đóng mọi thẻ khác — luôn nằm ở cuối dải thẻ (dính bên phải khi dải dài), không hỏi lại. */}
        {tabs.length > 1 && (
          <button type="button" className="ws-close-others" title="Đóng tất cả thẻ khác, chỉ giữ thẻ đang xem"
            onClick={() => closeTabs((t) => t.pathname === location.pathname)}><X size={13} /> Đóng thẻ khác</button>
        )}
      </div>
      {strip}
      {tabs.map((t) => (
        <div key={t.key} className="ws-panel" hidden={t.pathname !== location.pathname}>
          {/* PHASE-038 B4b: một màn lỗi lập trình chỉ làm hỏng thẻ đó (khung báo lỗi có mã tra cứu), không trắng cả ứng dụng */}
          <LoiManHinh man={t.pathname}>
            {/* Mỗi thẻ màn một khung lưới chính: lưới duy nhất của màn tự gọn, Xuất / Cột lên thanh nút của màn (khuôn MH11). */}
            <KhungBangChinh>
              <Routes location={{ pathname: t.pathname, search: t.search, hash: '', state: null, key: String(t.key) }}>{pageRoutes}</Routes>
            </KhungBangChinh>
          </LoiManHinh>
        </div>
      ))}
      {menuAt && (
        <div className="ws-menu" style={{ left: menuAt.x, top: menuAt.y }} onClick={(e) => e.stopPropagation()}>
          <button onClick={() => { close(menuAt.pathname); setMenuAt(null); }}>Đóng thẻ này</button>
          <button onClick={() => { const p = menuAt.pathname; closeTabs((t) => t.pathname === p); setMenuAt(null); }}>Đóng các thẻ khác</button>
          <button onClick={() => { closeTabs(() => false); setMenuAt(null); }}>Đóng tất cả</button>
        </div>
      )}
    </div>
  );
}
