/**
 * Module pos — phần giao diện quản trị bán lẻ (phiếu NT-BH-008): năm màn dưới /app/pos/, nằm ở mục "Bán lẻ máy POS" của nhóm
 * Phần riêng (apps/web/src/layout/menu-gon.ts). Quyền xem: pos:report (thu ngân không có). Máy bán (thu ngân) là ứng dụng riêng.
 */
import { defineWebModule } from '@bizcity/module-sdk/web';
import { CaiDatPage } from './screens/CaiDatPage';
import { DonBanPage } from './screens/DonBanPage';
// [2026-11-14 01:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-016: màn Khuyến mại BH18 (đóng góp)
import { KhuyenMaiPage } from './screens/KhuyenMaiPage';
import { SoCaPage } from './screens/SoCaPage';
import { ChotNgayPage } from './screens/ChotNgayPage'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — BH31 chốt ngày (đóng góp)
import { TongQuanPage } from './screens/TongQuanPage';
import { TraHangPage } from './screens/TraHangPage';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: màn Kênh bán hàng (danh mục kênh — xem bằng catalog:read; báo cáo bán theo kênh trong màn theo pos:report) (đóng góp)
import { KenhBanPage } from './screens/KenhBanPage';
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: màn Báo cáo khách hàng (quyền pos:report) (đóng góp)
import { KhachHangPage } from './screens/KhachHangPage';
// [2026-11-25 05:40 PM Võ Hoàng] NT-BH-034 — thẻ Lịch sử mua trong hồ sơ khách (partner.detail.tab) (đóng góp)
import { LichSuMuaTab } from './screens/lich-su-mua';
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: màn Chi phí khuyến mại (BH24), Quyết toán quà (BH25) — quyền pos:report, chỉ ở open-ketoan (đóng góp)
// [2026-11-30 03:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: màn Cảnh báo cửa hàng (BH26) — quyền pos:report, chỉ ở open-ketoan (đóng góp)
import { CanhBaoPage } from './screens/CanhBaoPage';
// [2026-12-11 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: màn Hoá đơn chờ phát hành (BH27) — quyền pos:einvoice-issue; API báo tắt khi công tắc BH17 tắt (đóng góp)
import { HoaDonChoPage } from './screens/HoaDonChoPage';
// [2026-12-11 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: màn Điều chuyển cho đơn tạm (BH28) — quyền pos:report; API báo tắt khi công tắc Đơn online tắt (đóng góp)
import { DieuChuyenDonTamPage } from './screens/DieuChuyenDonTamPage';
// [2026-12-21 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: màn Đơn online ở kế toán (BH30) — quyền pos:report, chỉ xem; API báo tắt khi công tắc Đơn online tắt (đóng góp)
import { DonOnlinePage } from './screens/DonOnlinePage';

const P = 'pos:report';
// [2026-11-15 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: Chương trình khuyến mại là chính sách bán chung (máy bán + phiếu bán nhập tay), không phải
// quản trị máy bán — xem theo quyền đọc danh mục như API chính sách của Core (catalog:read); thêm / sửa vẫn theo settings:write, catalog:write.
const KM = 'catalog:read';

export default defineWebModule({
  key: 'pos',
  label: 'Bán lẻ máy POS',
  // [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: labelKey cho mục menu, chữ ở web/messages.ts (đóng góp)
  menu: [
    { key: 'pos-don-ban', label: 'Đơn bán máy POS', labelKey: 'pos:menu.don_ban', path: '/app/pos/don-ban', code: 'BH13', permission: P },
    { key: 'pos-tra-hang', label: 'Phiếu trả hàng máy POS', labelKey: 'pos:menu.tra_hang', path: '/app/pos/tra-hang', code: 'BH14', permission: P },
    { key: 'pos-ca-ban', label: 'Sổ ca bán', labelKey: 'pos:menu.ca_ban', path: '/app/pos/ca-ban', code: 'BH15', permission: P },
    { key: 'pos-chot-ngay', label: 'Chốt ngày', path: '/app/pos/chot-ngay', code: 'BH31', permission: P },
    // [2026-12-14 09:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: BH16 không còn mục menu — mở ở BH29 thẻ "Bán lẻ tại quầy" (/ban-hang/bieu-do?the=ban-le);
    //   route /app/pos/tong-quan giữ (BH29 lấy thành phần qua route này; link / màn ghim cũ vẫn mở) (đóng góp)
    { key: 'pos-cai-dat', label: 'Cài đặt bán hàng', labelKey: 'pos:menu.cai_dat', path: '/app/pos/cai-dat', code: 'BH17', permission: P },
    // [2026-11-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: một màn Chương trình khuyến mại (gộp BH12) (đóng góp)
    { key: 'pos-khuyen-mai', label: 'Chương trình khuyến mại', labelKey: 'pos:menu.khuyen_mai', path: '/app/pos/khuyen-mai', code: 'BH18', permission: KM },
    { key: 'pos-kenh-ban', label: 'Kênh bán hàng', labelKey: 'pos:menu.kenh_ban', path: '/app/pos/kenh-ban', code: 'BH22', permission: KM },
    { key: 'pos-bao-cao-khach', label: 'Báo cáo khách hàng', labelKey: 'pos:menu.bao_cao_khach', path: '/app/pos/bao-cao-khach', code: 'BH23', permission: P },
    { key: 'pos-chi-phi-km', label: 'Chi phí khuyến mại', labelKey: 'pos:menu.chi_phi_km', path: '/app/pos/chi-phi-km', code: 'BH24', permission: P },
    { key: 'pos-quyet-toan-qua', label: 'Quyết toán quà', labelKey: 'pos:menu.quyet_toan_qua', path: '/app/pos/quyet-toan-qua', code: 'BH25', permission: P },
    { key: 'pos-canh-bao', label: 'Cảnh báo cửa hàng', labelKey: 'pos:menu.canh_bao', path: '/app/pos/canh-bao', code: 'BH26', permission: P },
    { key: 'pos-hoa-don-cho', label: 'Hoá đơn chờ phát hành', labelKey: 'pos:menu.hoa_don_cho', path: '/app/pos/hoa-don-cho', code: 'BH27', permission: 'pos:einvoice-issue' },
    { key: 'pos-dieu-chuyen-don-tam', label: 'Điều chuyển cho đơn tạm', labelKey: 'pos:menu.dieu_chuyen_don_tam', path: '/app/pos/dieu-chuyen-don-tam', code: 'BH28', permission: P },
    { key: 'pos-don-online', label: 'Đơn online', labelKey: 'pos:menu.don_online', path: '/app/pos/don-online', code: 'BH30', permission: P },
  ],
  routes: [
    { path: '/app/pos/don-ban', component: DonBanPage, permission: P },
    { path: '/app/pos/tra-hang', component: TraHangPage, permission: P },
    { path: '/app/pos/ca-ban', component: SoCaPage, permission: P },
    { path: '/app/pos/chot-ngay', component: ChotNgayPage, permission: P },
    { path: '/app/pos/tong-quan', component: TongQuanPage, permission: P },
    { path: '/app/pos/cai-dat', component: CaiDatPage, permission: P },
    { path: '/app/pos/khuyen-mai', component: KhuyenMaiPage, permission: KM },
    { path: '/app/pos/kenh-ban', component: KenhBanPage, permission: KM },
    { path: '/app/pos/bao-cao-khach', component: KhachHangPage, permission: P },
    // [2026-12-03 09:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: BH24 / BH25 thành thẻ của BH18 — đường cũ (menu, link đã lưu) mở BH18 đúng thẻ, giữ quyền
    // báo cáo máy bán như cũ: người chỉ có pos:report vẫn vào được và chỉ thấy hai thẻ này (đóng góp)
    { path: '/app/pos/chi-phi-km', component: KhuyenMaiPage, permission: P },
    { path: '/app/pos/quyet-toan-qua', component: KhuyenMaiPage, permission: P },
    { path: '/app/pos/canh-bao', component: CanhBaoPage, permission: P },
    { path: '/app/pos/hoa-don-cho', component: HoaDonChoPage, permission: 'pos:einvoice-issue' },
    { path: '/app/pos/dieu-chuyen-don-tam', component: DieuChuyenDonTamPage, permission: P },
    { path: '/app/pos/don-online', component: DonOnlinePage, permission: P },
  ],
  slots: [{ slot: 'partner.detail.tab', component: LichSuMuaTab, permission: P, label: 'Lịch sử mua' }],
});
