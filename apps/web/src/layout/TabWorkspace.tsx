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
 * Danh sách thẻ được nhớ trong phiên (tải lại trang vẫn còn). Tối đa MAX_TABS thẻ: mở thêm thì HỎI đóng thẻ nào, không tự đóng (BL-21).
 */
import { KhungBangChinh } from '@/components/khung/BangChinh';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoutesFromChildren, matchRoutes, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { pageRoutes } from '../pages';
import { LoiManHinh } from '../components/LoiManHinh'; // [2026-11-22 05:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4b: khung lỗi theo màn
import { inFrame, khoaTheoNguoi, useAuth } from '@/lib/auth';
// [2026-12-21 04:03 PM Võ Hoàng] BL-26 — thẻ nhớ mở từ ghế nào, xét lại quyền theo ghế đang ngồi; thẻ khoá không dựng màn, nêu lý do (UAT69) (đóng góp)
import { gheDangNgoi, nhanGhe, nhoGheDaChon, theBiKhoa, useGheCuaToi, useGheDaChon, xetTheTheoGhe, type DongTinhTrang, type MoTuGhe } from '@/lib/ghe';
import { useManHinh } from '@/lib/manHinh';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { CORE_MENU, MODULES } from './menu';
import { baoDongThe, coPhieuDo, DockScope } from './WindowDock';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { GON_DEFS, groupHome, OLD_HOME_ALIASES } from './menu-gon';
import { useT } from '@bizcity/web-shell/i18n';
import { dichMenu, tenMucDich } from './dichMenu';

interface Tab { pathname: string; search: string; key: number; /** BL-26: mở từ ghế nào (thẻ nhớ từ trước BL-26 không có). */ moTu?: MoTuGhe; /** Mở trong phiên lúc ghế chưa tải xong: tải xong thì ghi ghế đang ngồi. */ choGhe?: boolean }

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
    const v = JSON.parse(sessionStorage.getItem(k) ?? localStorage.getItem(k) ?? '[]') as { pathname: string; search: string; moTu?: MoTuGhe }[];
    const moTu = (m: MoTuGhe | undefined) => (m && typeof m.ghe === 'string' && typeof m.chiNhanh === 'string' ? { ghe: m.ghe, nhan: String(m.nhan ?? ''), chiNhanh: m.chiNhanh } : undefined);
    return Array.isArray(v) ? v.filter((t) => typeof t.pathname === 'string').map((t) => ({ pathname: ALIASES[t.pathname] ?? t.pathname, search: boLenhMo(t.search ?? ''), key: ++seq, moTu: moTu(t.moTu) })).filter((t, i, a) => coMan(t.pathname) && a.findIndex((x) => x.pathname === t.pathname) === i) : [];
  } catch {
    return [];
  }
}

// [2026-12-21 01:45 PM Võ Hoàng] BL-21 — quá 20 thẻ thì hỏi đóng thẻ nào, không tự đóng thẻ cũ nhất (trước đây bỏ thẻ mà không báo thanh phiếu dở ⇒ mất phiếu dở) (UAT72, FR72) (đóng góp)
/** Thêm thẻ mới vào cuối danh sách. Đã đủ `max` thẻ ⇒ null: phải hỏi người dùng đóng thẻ nào, danh sách giữ nguyên. */
export function moTheMoi<T extends { pathname: string }>(list: T[], moi: T, max = MAX_TABS): T[] | null {
  return list.length >= max ? null : [...list, moi];
}

/** Người dùng đã chọn thẻ để đóng: bỏ đúng thẻ đó (thẻ khác giữ thứ tự), mở thẻ mới ở cuối. */
export function dongDeMo<T extends { pathname: string }>(list: T[], dong: string, moi: T): T[] {
  return [...list.filter((t) => t.pathname !== dong), moi];
}

/** Nhớ danh sách thẻ (đường dẫn + tham số) để tải lại trang vẫn còn. */
export function luuThe(tabs: { pathname: string; search: string; moTu?: MoTuGhe }[]) {
  const k = khoaTheoNguoi(STORE_KEY);
  if (!k) return; // chưa đăng nhập: không nhớ thẻ không chủ
  try { const j = JSON.stringify(tabs.map(({ pathname, search, moTu }) => ({ pathname, search, moTu }))); sessionStorage.setItem(k, j); localStorage.setItem(k, j); } catch { /* nuot-loi: chế độ riêng tư chặn bộ nhớ — thẻ vẫn chạy, chỉ không nhớ */ }
}

// [2026-12-21 02:57 PM Võ Hoàng] BL-23 — danh sách thẻ đang mở (đường dẫn + tên) cho hộp Đổi nơi làm việc báo trước từng thẻ (UAT67) (đóng góp)
type TheMo = { pathname: string; label: string };
let theMo: TheMo[] = [];
const ngheTheMo = new Set<() => void>();
function datTheMo(ds: TheMo[]) {
  if (ds.length === theMo.length && ds.every((x, i) => x.pathname === theMo[i]!.pathname && x.label === theMo[i]!.label)) return;
  theMo = ds;
  ngheTheMo.forEach((f) => f());
}
/** Thẻ đang mở trong vùng làm việc, theo thứ tự trên thanh thẻ. */
export function useTheDangMo(): TheMo[] {
  return useSyncExternalStore((f) => { ngheTheMo.add(f); return () => { ngheTheMo.delete(f); }; }, () => theMo, () => theMo);
}

export function TabWorkspace({ menu, strip }: { menu: MenuItem[]; strip?: ReactNode }) {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState<Tab[]>(loadTabs);
  const tabsRef = useRef(tabs); tabsRef.current = tabs;
  // BL-21: màn đang chờ mở khi đã đủ MAX_TABS thẻ (hộp hỏi đóng thẻ nào); thẻ đang xem gần nhất để Huỷ quay về.
  const [hoiThe, setHoiThe] = useState<{ pathname: string; search: string } | null>(null);
  const [theDong, setTheDong] = useState('');
  const theGanNhat = useRef(location.pathname);
  if (tabs.some((t) => t.pathname === location.pathname)) theGanNhat.current = location.pathname;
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
  const dich = t; // trong các vòng map, `t` là thẻ
  const titles = useMemo(() => {
    const tenModule = (x: (typeof MODULES)[number]) => (locale === 'vi' ? undefined : tenMucDich({ key: `mod-${x.key}`, label: x.label }, t)) ?? x.label;
    const m = new Map<string, { label: string; code?: string }>([['/', { label: 'Tổng quan' }], ['/bao-cao', { label: 'Báo cáo' }], ['/dang-phat-trien', { label: 'Đang phát triển' }], ...GON_DEFS.map((g) => [groupHome(g.key), { label: g.label }] as [string, { label: string }]), ...MODULES.map((x) => [`/app/${x.key}`, { label: tenModule(x) }] as [string, { label: string }])]);
    for (const g of menu) for (const c of [g, ...(g.children ?? [])]) if (c.path && !m.has(c.path)) m.set(c.path, { label: c.label, code: c.code });
    // [2026-12-16 10:00 AM kiennt] NT-KT-001 — thẻ còn nhớ của màn người đang đăng nhập không có quyền (vd đổi tài khoản cùng máy): vẫn lấy tên từ menu gốc, không hiện đường dẫn (đóng góp)
    for (const g of dichMenu(CORE_MENU, t, locale)) for (const c of [g, ...(g.children ?? [])]) if (c.path && !m.has(c.path)) m.set(c.path, { label: c.label, code: c.code });
    return m;
  }, [menu, t, locale]);

  // BL-26: ghế đang ngồi → thẻ mới nhớ "mở từ ghế"; mỗi lần đổi ghế / chi nhánh, xét lại mọi thẻ. Thẻ khoá: thân không dựng màn.
  const { user } = useAuth();
  const gq = useGheCuaToi();
  const mh = useManHinh();
  const cnLam = useWorkBranch();
  const daChon = useGheDaChon();
  const dsGhe = gq.data?.ghe;
  const gheNgoi = dsGhe ? gheDangNgoi(dsGhe, cnLam, daChon) : undefined;
  const moTuRef = useRef<MoTuGhe | undefined>(undefined);
  moTuRef.current = gheNgoi ? { ghe: gheNgoi.id, nhan: nhanGhe(gheNgoi, t), chiNhanh: cnLam } : undefined;
  const khoa = useMemo(() => {
    if (!user || !dsGhe || !gheNgoi || !mh.data) return new Map<string, DongTinhTrang>();
    const ds = xetTheTheoGhe({
      the: tabs.map((x) => ({ pathname: x.pathname, label: x.pathname, moTu: x.moTu })), manHinh: mh.data,
      nguoi: { permissions: user.permissions, theoChiNhanh: user.theoChiNhanh, camTheoChiNhanh: user.camTheoChiNhanh },
      gheNgoi, nhanGheNgoi: nhanGhe(gheNgoi, t), chiNhanh: cnLam,
      gheKhac: dsGhe.filter((g) => g.id !== gheNgoi.id).map((g) => ({ ghe: g, nhan: nhanGhe(g, t) })),
    });
    return new Map(ds.filter(theBiKhoa).map((d) => [d.pathname, d]));
  }, [user, dsGhe, gheNgoi, mh.data, tabs, cnLam, t]);
  // Chưa có ghế / danh mục màn (lần đầu tải): thẻ nhớ ghế chưa dựng màn, chờ xét xong; lỗi tải thì không khoá (máy chủ vẫn chặn).
  const chuaXet = Boolean(user) && (gq.isLoading || mh.isLoading);
  // Thẻ vừa bị khoá: báo thanh dưới như đóng thẻ — phiếu dở trong thẻ gỡ ra nhưng vẫn giữ.
  const khoaTruoc = useRef(new Set<string>());
  const moiKhoa = [...khoa.keys()].filter((p) => !khoaTruoc.current.has(p));
  if (moiKhoa.length) baoDongThe(moiKhoa);
  khoaTruoc.current = new Set(khoa.keys());
  // Thẻ mở khi ghế chưa tải (vd thẻ đầu tiên sau đăng nhập): tải xong thì nhớ ghế đang ngồi — không để thẻ thoát xét theo ghế.
  useEffect(() => {
    const m = moTuRef.current;
    if (m && tabs.some((x) => x.choGhe)) setTabs((list) => list.map((x) => (x.choGhe ? { ...x, moTu: m, choGhe: undefined } : x)));
  }, [gheNgoi?.id, tabs]);
  const doiGheVaMo = (d: DongTinhTrang) => { if (!d.gheMo) return; nhoGheDaChon(d.gheMo.ghe.id); workBranch.set(d.gheMo.chiNhanh || cnLam); };

  // Đổi địa chỉ → mở / chọn thẻ tương ứng.
  useEffect(() => {
    const { pathname, search } = location;
    if (ALIASES[pathname]) { navigate(ALIASES[pathname] + search, { replace: true, state: { alias: true } }); return; }
    // Gõ / bấm tới đường dẫn không có màn: về Tổng quan, không mở thẻ (thẻ lạ nhớ lại sẽ kéo ứng dụng về "/" mỗi lần tải lại).
    if (!coMan(pathname)) { navigate('/', { replace: true }); return; }
    const aliased = Boolean((location.state as { alias?: boolean } | null)?.alias);
    if (tabsRef.current.some((t) => t.pathname === pathname)) setHoiThe(null);
    else if (tabsRef.current.length >= MAX_TABS) {
      // Đủ thẻ: hỏi đóng thẻ nào (gợi ý thẻ cũ nhất không có phiếu dở), chưa trả lời thì 20 thẻ và mọi phiếu dở còn nguyên.
      setHoiThe({ pathname, search });
      setTheDong(tabsRef.current.find((t) => t.pathname !== theGanNhat.current && !coPhieuDo(t.pathname))?.pathname ?? '');
      return;
    }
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
      return moTheMoi(list, { pathname, search, key: ++seq, moTu: moTuRef.current, choGhe: !moTuRef.current }) ?? list;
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

  /** Tên thẻ. Trang con (vd hồ sơ NCC /mua-hang/nha-cung-cap/NC100227): tên mục menu cha gần nhất + phần đuôi. */
  const tenThe = (pathname: string): { label: string; code?: string } | undefined => {
    const parent = titles.get(pathname) ? undefined : [...titles.keys()].filter((k) => k !== '/' && pathname.startsWith(`${k}/`)).sort((x, y) => y.length - x.length)[0];
    return titles.get(pathname) ?? (parent ? { label: `${titles.get(parent)!.label} · ${decodeURIComponent(pathname.slice(parent.length + 1))}`, code: titles.get(parent)!.code } : undefined);
  };

  useEffect(() => { datTheMo(tabs.map((x) => ({ pathname: x.pathname, label: tenThe(x.pathname)?.label ?? x.pathname }))); }); // so sánh trong datTheMo: không đổi thì không báo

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
  /** Hộp hỏi: đóng thẻ đã chọn như đóng tay (phiếu dở trong đó vẫn giữ ở thanh dưới) rồi mở màn đang chờ. */
  const dongVaMo = () => {
    if (!hoiThe || !theDong) return;
    baoDongThe([theDong]);
    setTabs((list) => dongDeMo(list, theDong, { ...hoiThe, key: ++seq, moTu: moTuRef.current, choGhe: !moTuRef.current }));
    setHoiThe(null);
  };
  /** Hộp hỏi: không đóng thẻ nào, quay về thẻ đang xem trước đó. */
  const huyMo = () => {
    setHoiThe(null);
    const ve = tabs.find((t) => t.pathname === theGanNhat.current) ?? tabs[tabs.length - 1];
    navigate(ve ? ve.pathname + ve.search : '/', { replace: true, state: { tab: true } });
  };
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
          const info = tenThe(t.pathname);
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
              {khoa.get(t.pathname) && <span className="badge badge-bad ws-tab-khoa" title={dich(khoa.get(t.pathname)!.viSao.key, khoa.get(t.pathname)!.viSao.args)}>{dich('bang:ghe.khoa_nhan')}</span>}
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
      {tabs.map((t) => {
        const k = khoa.get(t.pathname);
        return (
        <div key={t.key} className="ws-panel" hidden={t.pathname !== location.pathname}>
          {k ? (
            <div className="the-khoa" role="alert">
              <h3><Lock size={16} /> {dich('bang:ghe.khoa_title')}</h3>
              <p>{dich(k.viSao.key, k.viSao.args)}</p>
              {t.moTu && <p className="muted">{dich('bang:ghe.mo_tu', { ghe: t.moTu.nhan, cn: t.moTu.chiNhanh || '—' })}</p>}
              <p className="muted">{dich('bang:ghe.khoa_khong_tai')}</p>
              <div className="the-khoa-nut">
                {k.gheMo && <button type="button" className="btn btn-primary" onClick={() => doiGheVaMo(k)}>{dich('bang:ghe.doi_va_mo', { ghe: k.gheMo.nhan })}</button>}
                <button type="button" className="btn" onClick={() => close(t.pathname)}>{dich('bang:ghe.dong_the')}</button>
              </div>
            </div>
          ) : chuaXet && t.moTu ? <div className="the-khoa muted">{dich('bang:ghe.dang_xet')}</div> : (
          /* PHASE-038 B4b: một màn lỗi lập trình chỉ làm hỏng thẻ đó (khung báo lỗi có mã tra cứu), không trắng cả ứng dụng */
          <LoiManHinh man={t.pathname}>
            {/* Mỗi thẻ màn một khung lưới chính: lưới duy nhất của màn tự gọn, Xuất / Cột lên thanh nút của màn (khuôn MH11). */}
            <KhungBangChinh>
              <Routes location={{ pathname: t.pathname, search: t.search, hash: '', state: null, key: String(t.key) }}>{pageRoutes}</Routes>
            </KhungBangChinh>
          </LoiManHinh>
          )}
        </div>
        );
      })}
      {hoiThe && (
        <DockScope>
          <HopThoaiChung hep title={t('bang:the.full_title', { n: MAX_TABS })} onClose={huyMo}
            chanPhai={<>
              <button type="button" className="btn btn-primary" disabled={!theDong} title={!theDong ? t('bang:the.pick_first') : undefined} onClick={dongVaMo}>{t('bang:the.close_open')}</button>
              <button type="button" className="btn" onClick={huyMo}>{t('bang:the.stay')}</button>
            </>}>
            <p style={{ margin: '0 0 10px' }}>{t('bang:the.full_hint', { ten: tenThe(hoiThe.pathname)?.label ?? hoiThe.pathname })}</p>
            <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: '50vh', overflowY: 'auto' }} aria-label={t('bang:the.pick_label')}>
              {tabs.map((x) => {
                const info = tenThe(x.pathname), do_ = coPhieuDo(x.pathname);
                return (
                  <label key={x.pathname} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', borderRadius: 4, cursor: 'pointer', background: theDong === x.pathname ? 'var(--brand-50, #eef3fc)' : undefined }}>
                    <input type="radio" name="ws-day-the" checked={theDong === x.pathname} onChange={() => setTheDong(x.pathname)} />
                    <span>{info?.label ?? x.pathname}</span>
                    {info?.code && <span className="ws-tab-code">{info.code}</span>}
                    {x.pathname === theGanNhat.current && <span className="badge badge-gray">{t('bang:the.current')}</span>}
                    {do_ && <span className="badge badge-warn" title={t('bang:the.draft_kept')}>{t('bang:the.has_draft')}</span>}
                  </label>
                );
              })}
            </div>
          </HopThoaiChung>
        </DockScope>
      )}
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
