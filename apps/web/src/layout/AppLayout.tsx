// [2026-11-06 01:30 AM Nguyễn Văn Thủy] MENU — thêm thanh mép phải, trợ lý và thông báo chuyển vào đó
// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — bỏ thanh phân hệ, menu trái gọn luôn hiện, thêm thẻ của nhóm
/**
 * Khung trang sau khi đăng nhập: thanh trên cùng (logo, màn đã ghim, tìm chức năng, người dùng),
 * thanh menu trái theo nhóm việc và vùng làm việc nhiều thẻ.
 */
import { useTenant } from '../features/system/TenantPage';
// [2026-11-17 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 (B5a): dải vàng Công ty Mẫu — tệp của Nguyễn Văn Thủy: chỉ thêm import + gắn sau dải môi trường
import { CongTyMau } from '../features/launcher/CongTyMau';
import { WindowDock } from './WindowDock';
import { Link, useLocation } from 'react-router-dom';
import { manThuGon } from './thuGonMenu';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BarChart3, Menu, Settings } from 'lucide-react';
import { groupHome, THIET_LAP } from './menu-gon';
import { ChangePasswordModal } from '@/features/access/ChangePasswordModal';
import { api } from '@/lib/api';
import { useAuth, inFrame } from '@/lib/auth';
import { SideNav, sideNavCollapsed, sideNavWidth } from './SideNav';
import { PinBar } from './PinBar';
import { MenuSearch } from './MenuSearch';
import { TabWorkspace } from './TabWorkspace';
import { useGon } from './useGon';
import { UserMenu } from './UserMenu';
import { useGhiHayDung } from './hay-dung';
import { TheNhom } from './TheNhom';
import { useFitTables } from './fitTables';
import { MobileNav } from './MobileNav';
import { RightRail } from './rail/RightRail';
import { useAddIns, useAppMenu } from './useAppMenu';
import { NutChiNhanh } from '@/components/ChiNhanhLamViec';
import { NutKhongGian } from './NutKhongGian'; // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — không gian làm việc (đóng góp)
import { khongGian } from '@/lib/khongGian';
import { DaiGhe } from './DaiGhe'; // [2026-12-21 02:59 PM Võ Hoàng] BL-23 — dải ghế + hộp Đổi nơi làm việc (đóng góp)
import { DangOnline } from './DangOnline';
import { workBranch } from '@/lib/workBranch';
import { MaTraCuu } from '@/components/MaTraCuu';
import { KhayMatKetNoi } from '@/components/KhayMatKetNoi'; // [2026-11-22 02:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4: một khay khi mất kết nối máy chủ
// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09: dòng nhắc sau khi lưu danh mục
import { SavedFlash } from '@/components/WhyPanel';
import { PhienBanLoi } from '@/components/PhienBanLoi';
// [2026-12-09 08:54 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — bước 3: thanh Bàn soi của lõi (một thanh cho cả app; tự ẩn khi Bàn soi tắt / thiếu devtools:read)
import { InspectorBar } from '@bizcity/web-shell/inspector-bar';
import { banSoiCall } from '@/features/system/banSoiCall';
import { ChuongThongBao } from './ThongBao';
// [2026-12-09 10:09 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — ánh xạ biến chủ đề của Bàn soi sang chủ đề open-ketoan; ghim đáy cửa sổ
const BAN_SOI_CSS = '.okt-ban-soi{position:fixed;left:0;right:var(--rail-w,0px);bottom:0;z-index:80;--card:var(--surface);--foreground:var(--ink-900);--border:var(--line);--border-strong:var(--ink-400);--muted:var(--line-soft);--muted-foreground:var(--ink-500);--primary:var(--brand-600);--primary-soft:var(--brand-50);--destructive:var(--bad);--destructive-soft:var(--bad-bg);--warning:var(--warn);--warning-soft:var(--warn-bg);--success:var(--ok);--success-soft:var(--ok-bg)}body.has-dock .okt-ban-soi{bottom:var(--dock-h)}@media print{.okt-ban-soi{display:none}}';

export function AppLayout() {
  const { user, reload, can } = useAuth();
  const logo = useTenant().data?.logo ?? null; // [2026-11-11 Nguyễn Văn Thủy] logo cài ở HT03 hiện ở đầu trang (đóng góp)
  // Chi nhánh đang làm việc lưu theo đơn vị × người dùng.
  workBranch.setScope(user ? `${user.tenant.id}:${user.id}` : '');
  khongGian.setScope(user ? `${user.tenant.id}:${user.id}` : ''); // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
  const [changingPassword, setChangingPassword] = useState(false);
  // Điện thoại / máy tính bảng dọc: menu trượt mở bằng nút ☰.
  const [mobileNav, setMobileNav] = useState(false);
  const [collapsed, setCollapsed] = useState(sideNavCollapsed.get());
  // [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — màn khai ở thuGonMenu.ts (báo cáo biểu đồ) tự thu gọn menu khi đang xem; người dùng vẫn bấm mở rộng được (đóng góp)
  const { pathname: duongXem } = useLocation();
  const [moRongTai, setMoRongTai] = useState<string | null>(null);
  const gonTam = manThuGon.co(duongXem) && moRongTai !== duongXem;
  const navGon = collapsed || gonTam;
  const collapse = (v: boolean) => { if (!v && gonTam) setMoRongTai(duongXem); sideNavCollapsed.set(v); setCollapsed(v); };
  // Ctrl + B: đóng / mở menu trái (như các phần mềm soạn thảo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setCollapsed((c) => { sideNavCollapsed.set(!c); return !c; }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Bề rộng menu trái: kéo mép phải menu để đổi, nhớ theo máy.
  const [navWidth, setNavWidth] = useState(sideNavWidth.get());
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = navWidth;
    let w = w0;
    const move = (ev: MouseEvent) => { w = Math.min(520, Math.max(200, w0 + ev.clientX - x0)); setNavWidth(w); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.style.cursor = ''; sideNavWidth.set(w); };
    document.body.style.cursor = 'col-resize';
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };
  // Bề rộng menu trái cho thanh cửa sổ dưới đáy, để thanh nằm đúng trong vùng làm việc.
  useEffect(() => { document.documentElement.style.setProperty('--nav-w', `${navGon ? 48 : navWidth}px`); }, [navGon, navWidth]);
  const addins = useAddIns();
  const menu = useAppMenu();
  const gon = useGon(menu);
  useGhiHayDung(menu);
  useFitTables();
  // Bản cài sổ thuế (BOOK_MODE=tax): nhãn đỏ cạnh tên để không nhầm với sổ nội bộ.
  // [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: đọc /api/v1/system/info (có trên cả đường cũ lẫn UAR; health của lõi không mang các trường này)
  const sysInfo = useQuery({ queryKey: ['book-mode'], queryFn: () => api.get<{ bookMode?: string; envLabel?: string }>('/api/v1/system/info'), staleTime: Infinity }).data;
  const bookMode = sysInfo?.bookMode;
  // Bản test (ENV_LABEL): dải màu trên đầu + tiền tố tiêu đề thẻ trình duyệt, để không nhầm nhập số thật vào.
  const envLabel = (sysInfo?.envLabel ?? '').trim();
  useEffect(() => {
    if (!envLabel) return;
    const t = document.title;
    if (!t.startsWith(`[${envLabel}]`)) document.title = `[${envLabel}] ${t}`;
  });
  // [2026-12-15 11:30 AM Nguyễn Văn Thủy] UX — nhãn bản test: nhãn vàng nhỏ ở góc trên phải, không chiếm dòng (bỏ dải ngang + --env-h)
  const envBanner = envLabel ? (
    <div title={`${envLabel} · dữ liệu thử`} style={{ position: 'fixed', top: 2, right: 2, zIndex: 3000, pointerEvents: 'none', padding: '0 5px', borderRadius: 4, fontSize: 9, lineHeight: '14px', fontWeight: 700, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', opacity: 0.9 }}>
      {envLabel}
    </div>
  ) : null;

  // Nhúng: Ctrl + K mở ô tìm màn của trang quản trị (menu nằm bên đó).
  useEffect(() => {
    if (!inFrame) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); window.parent.postMessage({ type: 'ketoan:search' }, '*'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Nhúng trong trang quản trị: menu nằm bên trang quản trị → bỏ logo, thanh trên, menu trái, dải thẻ; chỉ còn màn hình.
  if (inFrame) {
    return (
      <div className="shell no-nav embed">
        {envBanner}
        <CongTyMau />
        <main className="page">
          <TabWorkspace menu={menu} />
          <div className="print-sign">
            <div><b>Người lập biểu</b><span>(Ký, họ tên)</span></div>
            <div><b>Kế toán trưởng</b><span>(Ký, họ tên)</span></div>
            <div><b>Giám đốc</b><span>(Ký, họ tên, đóng dấu)</span></div>
          </div>
        </main>
        <MaTraCuu />
        <KhayMatKetNoi />
      </div>
    );
  }

  return (
    <>
      {envBanner}
      <CongTyMau />
      <header className="topbar">
        <button type="button" className="mnav-btn" onClick={() => setMobileNav(true)} aria-label="Mở menu"><Menu size={20} /></button>
        <Link to="/" className="brand">
          {/* [2026-11-11 Nguyễn Văn Thủy] có logo (HT03) thì hiện logo; chưa có thì ô chữ viết tắt mã đơn vị (đóng góp) */}
          {logo
            ? <img className="brand-anh" src={logo} alt={user?.tenant.name ?? 'Logo'} />
            : <span className="brand-logo brand-chu">{(user?.tenant.code ?? '').slice(0, 4) || <BarChart3 size={17} />}</span>}
          <span>
            ERP{bookMode === 'tax' && <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 4, background: '#d93025', color: '#fff', fontSize: 11, fontWeight: 700 }}>SỔ THUẾ</span>}
            <small>{user?.tenant.name}</small>
          </span>
        </Link>
        <PinBar menu={menu} />
        <div className="topbar-right">
          <SavedFlash />
          <DangOnline menu={menu} />
          <NutKhongGian />
          <NutChiNhanh />
          <MenuSearch items={menu} />
          {/* [2026-11-11 Nguyễn Văn Thủy] nút bánh răng mở Thiết lập (đơn vị, người dùng, mẫu in, cấu hình) — không nằm ở menu trái (đóng góp) */}
          {/* [2026-11-16 Nguyễn Văn Thủy] bấm lại nút Thiết lập khi đang mở thì đóng thẻ Thiết lập (đóng góp) */}
          <NutThietLap />
          {/* [2026-12-10 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-5e-1 — Q046-16 = a: chuông thông báo của lõi (trước: mục Thông báo ở thanh mép phải) */}
          <ChuongThongBao />
          <UserMenu onChangePassword={() => setChangingPassword(true)} />
        </div>
      </header>
      {/* Menu trái: nhóm theo việc, bấm mới bung danh sách màn. */}
      <div className={`shell ${navGon ? 'nav-collapsed' : ''}`} style={!navGon ? { gridTemplateColumns: `${navWidth}px minmax(0, 1fr)` } : undefined}>
      <SideNav menu={menu} groups={gon.groups} active={gon.active} onChoose={gon.choose} collapsed={navGon} onCollapse={collapse} onResizeStart={startResize} />
      <main className="page">
        <TabWorkspace menu={menu} strip={<><TheNhom group={gon.active} /><DaiGhe /></>} /* [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ dải ghế thường trực; DaiGhe chỉ còn báo khi ghế hết giờ (đóng góp) */ />
        {/* Thanh dưới đáy: hộp thoại đang mở / đã thu nhỏ, ô "Màn chính". */}
        <WindowDock />
        {/* Chỉ hiện khi in sổ, báo cáo: các ô chữ ký cuối trang. */}
        <div className="print-sign">
          <div><b>Người lập biểu</b><span>(Ký, họ tên)</span></div>
          <div><b>Kế toán trưởng</b><span>(Ký, họ tên)</span></div>
          <div><b>Giám đốc</b><span>(Ký, họ tên, đóng dấu)</span></div>
        </div>
      </main>
      </div>
      {/* Thanh mép phải: việc cần làm, trợ lý (thông báo: chuông trên thanh trên cùng). */}
      <RightRail menu={menu} groups={gon.groups} active={gon.active} assistant={addins.some((a) => a.id === 'tro-ly')} />
      {mobileNav && <MobileNav menu={menu} groups={gon.groups} active={gon.active} onChoose={gon.choose} onClose={() => setMobileNav(false)} />}
      {changingPassword && <ChangePasswordModal onClose={() => setChangingPassword(false)} />}
      {/* [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): mật khẩu tạm ⇒ hộp đổi mật khẩu bắt buộc, không đóng được */}
      {user?.mustChangePassword && <ChangePasswordModal batBuoc onClose={() => void reload()} />}
      {/* Mã tra cứu của lỗi API gần nhất (PHASE-019 W1): người dùng chép gửi dev. */}
      <MaTraCuu />
      {/* [2026-12-09 08:54 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — bước 3: auto = lượt lỗi thì thanh ẩn, không chồng khay Mã tra cứu; nút "Mở Bàn soi" mở thanh này (?soi=) */}
      {/* [2026-12-09 10:09 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — thanh của lõi tô theo biến chủ đề của khung Open Silk (--card, --foreground…) và nằm trong luồng trang (chân trang của khung lõi); open-ketoan dùng biến riêng (--surface, --ink-*…) nên bọc: ánh xạ biến + ghim đáy cửa sổ, trên thanh cửa sổ, dưới hộp thoại (90) */}
      <style>{BAN_SOI_CSS}</style>
      {/* [2026-12-30 05:23 AM Nguyễn Văn Thủy] VFER-D1 — chỉ dựng thanh Bàn soi khi có devtools:read (quyền máy chủ đòi): người khác không gọi lệnh chắc chắn bị chặn ở mọi màn (đóng góp) */}
      {can('devtools:read') && <div className="okt-ban-soi"><InspectorBar call={banSoiCall} auto /></div>}
      <KhayMatKetNoi />
      {/* [2026-12-01 09:08 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — K-10: lõi đang chạy: góc dưới phải vùng làm việc (trái thanh mép phải, trên thanh cửa sổ khi có) */}
      <PhienBanLoi className="o-trang" />
    </>
  );
}

/** Nút bánh răng: bấm mở Thiết lập; đang ở Thiết lập thì bấm lại để đóng thẻ đó (về thẻ trước). */
function NutThietLap() {
  const { pathname } = useLocation();
  const home = groupHome(THIET_LAP);
  const dangMo = pathname === home;
  // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#30 — nhóm nay tên Hệ thống: gợi ý nút bánh răng theo tên mới (đóng góp)
  return (
    <Link to={home} className={`nut-thiet-lap${dangMo ? ' on' : ''}`} aria-pressed={dangMo}
      title={dangMo ? 'Đóng Hệ thống' : 'Hệ thống: thông tin đơn vị, người dùng, mẫu in, cấu hình'} aria-label="Hệ thống"
      onClick={(e) => { if (dangMo) { e.preventDefault(); window.dispatchEvent(new CustomEvent('ws-close-tab', { detail: home })); } }}>
      <Settings size={18} />
    </Link>
  );
}
