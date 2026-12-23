// [2026-12-22 10:15 AM kiennt] NT-KHO-018 — tên màn bằng tiếng Việt: KSNB01 Tổng quan kiểm soát nội bộ, KSNB05 Xử lý cảnh báo kiểm soát (đóng góp)
// [2026-12-22 10:40 AM kiennt] NT-KHO-018 — labelKey cho mục menu, chữ ở web/messages.ts (bộ dịch) (đóng góp)
/**
 * Kiểm kê bằng điện thoại + Dashboard kiểm soát nội bộ (NT-KHO-018) — phần giao diện.
 *   /app/kiem-ke-ksnb/ke-hoach  KK01 kế hoạch (KK02 tạo / giao, KK06 chốt và đối chiếu, KK07 biên bản mở từ đây)
 *   /app/kiem-ke-ksnb/dem       KK03–05 đếm trên điện thoại
 *   /app/kiem-ke-ksnb/ksnb      KSNB01 Tổng quan kiểm soát nội bộ (KSNB02–04 mở từ đây)
 *   /app/kiem-ke-ksnb/canh-bao  KSNB05 xử lý cảnh báo
 *   /app/kiem-ke-ksnb/giai-trinh KSNB06 cửa hàng giải trình cảnh báo
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-018 — màn kiểm kê / KSNB của module (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-018 — KK01 có đường dẫn riêng để thẻ hiện đúng tên màn (trang chủ module lấy tên module) (đóng góp)
// [2026-12-22 03:45 PM kiennt] NT-KHO-018 — KSNB05 cùng quyền control-read với menu (RS-03) (đóng góp)
// [2026-12-22 04:29 PM kiennt] NT-KHO-018 — KSNB06 Giải trình cảnh báo, lối vào cho cửa hàng (quyền giai-trinh) (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { CanhBaoPage } from './screens/CanhBaoPage';
import { DemPage } from './screens/DemPage';
import { GiaiTrinhPage } from './screens/GiaiTrinhPage';
import { KeHoachPage } from './screens/KeHoachPage';
import { TongQuanPage } from './screens/TongQuanPage';
import { P } from './lib';

export default defineWebModule({
  key: 'kiem-ke-ksnb',
  label: 'Kiểm kê & KSNB',
  menu: [
    { key: 'kiem-ke-ksnb-ke-hoach', label: 'Kế hoạch kiểm kê', labelKey: 'kiem-ke-ksnb:menu.ke_hoach', path: '/app/kiem-ke-ksnb/ke-hoach', code: 'KK01', permission: P.kkXem },
    { key: 'kiem-ke-ksnb-dem', label: 'Đếm kiểm kê', labelKey: 'kiem-ke-ksnb:menu.dem', path: '/app/kiem-ke-ksnb/dem', code: 'KK03', permission: P.kkDem },
    { key: 'kiem-ke-ksnb-ksnb', label: 'Tổng quan kiểm soát nội bộ', labelKey: 'kiem-ke-ksnb:menu.tong_quan', path: '/app/kiem-ke-ksnb/ksnb', code: 'KSNB01', permission: P.ksnbXem },
    { key: 'kiem-ke-ksnb-canh-bao', label: 'Xử lý cảnh báo kiểm soát', labelKey: 'kiem-ke-ksnb:menu.canh_bao', path: '/app/kiem-ke-ksnb/canh-bao', code: 'KSNB05', permission: P.ksnbXem },
    { key: 'kiem-ke-ksnb-giai-trinh', label: 'Giải trình cảnh báo', labelKey: 'kiem-ke-ksnb:menu.giai_trinh', path: '/app/kiem-ke-ksnb/giai-trinh', code: 'KSNB06', permission: P.giaiTrinh },
  ],
  routes: [
    { path: '/app/kiem-ke-ksnb', component: KeHoachPage, permission: P.kkXem }, // trang chủ module, giữ cho liên kết cũ
    { path: '/app/kiem-ke-ksnb/ke-hoach', component: KeHoachPage, permission: P.kkXem },
    { path: '/app/kiem-ke-ksnb/dem', component: DemPage, permission: P.kkDem },
    { path: '/app/kiem-ke-ksnb/ksnb', component: TongQuanPage, permission: P.ksnbXem },
    { path: '/app/kiem-ke-ksnb/canh-bao', component: CanhBaoPage, permission: P.ksnbXem },
    { path: '/app/kiem-ke-ksnb/giai-trinh', component: GiaiTrinhPage, permission: P.giaiTrinh },
  ],
});
