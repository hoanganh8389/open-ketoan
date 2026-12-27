import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/theme.css';
import './styles/form-kit-bz.css'; // [2026-12-27 06:18 PM Võ Hoàng] PHASE-047 — S047-48 đợt 3: luật hộp thoại / ô nhập của theme.css trên lớp bz-* (đóng góp)
import './styles/giao-dien-xanh.css';
import './styles/chuan.css'; // [2026-12-13 Nguyễn Văn Thủy] UXMH — giao diện chuẩn (vùng .uxc) (đóng góp)
// [2026-11-29 Nguyễn Văn Thủy] UI — chuẩn chữ một font Inter (nạp sau cùng) (đóng góp)
import './styles/font-chu.css';
// [2026-12-10 01:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-9a — lát 0: token bz-* của @bizcity/web-shell nối vào biến màu / chữ của app (nạp sau ba tệp trên); CSS thành phần lõi nạp không kèm bảng màu lõi
import './styles/bz-cau-noi.css';
import { UiKitStyles } from '@bizcity/web-shell/ui-kit';
// [2026-12-10 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-5e-1 — kiểu bz-* của màn lõi (chuông thông báo; chỉ lớp bz-*, không đụng khung app)
import { ScreenStyles } from '@bizcity/web-shell/screen-css';
import { giaoDien } from './lib/giaoDien';
import { setAdminUrl } from './lib/sourceDoc';
import { installColumnResize } from './lib/colResize';
import { installTableNav } from './lib/tableNav';
import { ganNutNapKiemBanMoi } from './lib/banMoi';
import { installPrintCatalog } from './printCatalog';
// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2: bản thật cho @bizcity/ui-kit (màn của module SDK)
import { installUiKit } from './lib/uiKitHost';
// [2026-11-22 05:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4b (S038-13): lỗi không bắt của trang về máy chủ; khung lỗi gốc cho phần ngoài màn (đăng nhập, khung)
import { caiBatLoiTrinhDuyet } from './lib/baoLoiTrinhDuyet';
import { LoiManHinh } from './components/LoiManHinh';

// [2026-12-09 12:00 PM Nguyễn Văn Thủy] VD — vừa cập nhật bản mới mà trang đang mở còn giữ bản cũ: mở màn nạp tệp đã bị thay → màn vỡ.
//   Gặp lỗi nạp tệp này thì tự tải lại trang một lần (đánh dấu trong phiên, không lặp vô hạn) (đóng góp)
window.addEventListener('vite:preloadError', (e) => {
  try {
    const moc = Number(sessionStorage.getItem('ketoan.tai-lai-ban-moi') ?? 0);
    if (Date.now() - moc < 60_000) return;
    sessionStorage.setItem('ketoan.tai-lai-ban-moi', String(Date.now()));
  } catch { /* nuot-loi: trình duyệt chặn bộ nhớ phiên — vẫn tải lại một lần */ }
  e.preventDefault();
  window.location.reload();
});

function render() {
  caiBatLoiTrinhDuyet();
  giaoDien.apply();
  installUiKit();
  installColumnResize();
  installTableNav();
  ganNutNapKiemBanMoi();
  installPrintCatalog();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <UiKitStyles tokens={false} />
      <ScreenStyles />
      <LoiManHinh man="(khung ứng dụng)">
        <App />
      </LoiManHinh>
    </StrictMode>,
  );
}

/**
 * Phần mềm kế toán chạy ĐỘC LẬP (23/10/2026 bỏ nhúng vào trang quản trị). Lúc mở chỉ hỏi máy chủ địa chỉ trang quản trị
 * bán hàng (để mở phiếu gốc ở tab mới — lib/sourceDoc.ts); không trả lời thì vẫn chạy bình thường.
 */
async function boot() {
  try {
    const res = await fetch('/api/v1/auth/wp-sso');
    const json = (await res.json()) as { ok: boolean; data?: { adminUrl?: string | null } };
    setAdminUrl(json.ok ? json.data?.adminUrl ?? null : null);
  } catch { /* nuot-loi: máy chủ không trả lời — chạy như cũ */ }
  render();
}

void boot();
