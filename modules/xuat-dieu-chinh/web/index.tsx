/** Phiếu xuất điều chỉnh BH06 (NT-BH-044) — phần giao diện: màn /app/xuat-dieu-chinh (danh sách + form lập + in 02-VT). Quyền xem: xuat-dieu-chinh:voucher-read. */
// [2026-11-26 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-044: màn BH06 của module (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { XuatDieuChinhPage } from './screens/XuatDieuChinhPage';

const P = 'xuat-dieu-chinh:voucher-read';

export default defineWebModule({
  key: 'xuat-dieu-chinh',
  label: 'Phiếu xuất điều chỉnh',
  // [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: labelKey cho mục menu, chữ ở web/messages.ts (đóng góp)
  menu: [{ key: 'xuat-dieu-chinh-phieu', label: 'Phiếu xuất điều chỉnh', labelKey: 'xuat-dieu-chinh:menu.phieu', path: '/app/xuat-dieu-chinh', code: 'BH06', permission: P }],
  routes: [{ path: '/app/xuat-dieu-chinh', component: XuatDieuChinhPage, permission: P }],
});
