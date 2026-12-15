/**
 * Nhân sự (PHASE-044) — phần giao diện: NSU02 Hồ sơ nhân viên (/app/nhan-su), NSU03 Hợp đồng lao động (/app/nhan-su/hop-dong),
 * NSU04 Bảng lương (/app/nhan-su/bang-luong), NSU05 Chi lương, nộp BH / thuế (/app/nhan-su/chi-luong), NSU06 Bảng công, ca (/app/nhan-su/cham-cong),
 * NSU07 Đơn từ (/app/nhan-su/don-tu), NSU08 Phép năm (/app/nhan-su/phep-nam), NSU09 Cài đặt (/app/nhan-su/cai-dat), NSU10 Thưởng (/app/nhan-su/thuong),
 * NSU11 Thuế TNCN, quyết toán năm (/app/nhan-su/thue-tncn), NSU12 Nghỉ việc, quyết toán nghỉ việc (/app/nhan-su/nghi-viec),
 * NSU13 Lương năng suất cửa hàng (/app/nhan-su/nang-suat).
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): menu, route màn nhân sự (đóng góp)
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): menu, route NSU04 bảng lương tính thử (đóng góp)
// [2026-12-11 05:10 PM khanhtd] PHASE-044 — B4–B5: menu, route NSU05 chi lương, NSU09 cài đặt (đóng góp)
// [2026-12-12 02:45 PM khanhtd] PHASE-044 — B6: menu, route NSU06 bảng công, NSU07 đơn từ (đóng góp)
// [2026-12-12 06:50 PM khanhtd] PHASE-044 — B7: menu, route NSU08 phép năm (đóng góp)
// [2026-12-11 04:30 PM khanhtd] PHASE-044 — B8: menu, route NSU10 thưởng, lương tháng 13 (đóng góp)
// [2026-12-13 07:05 PM khanhtd] PHASE-044 — B9: menu, route NSU11 thuế TNCN, quyết toán năm (đóng góp)
// [2026-12-14 04:00 PM khanhtd] PHASE-044 — B10: menu, route NSU12 nghỉ việc, quyết toán nghỉ việc (đóng góp)
// [2026-12-14 06:50 PM khanhtd] PHASE-044 — B11: menu, route NSU13 lương năng suất cửa hàng (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { BangLuongPage } from './screens/BangLuongPage';
import { CaiDatForm } from './screens/CaiDatForm';
import { ChamCongPage } from './screens/ChamCongPage';
import { ChiLuongPage } from './screens/ChiLuongPage';
import { DonTuPage } from './screens/DonTuPage';
import { HopDongPage } from './screens/HopDongPage';
import { NangSuatPage } from './screens/NangSuatPage';
import { NghiViecPage } from './screens/NghiViecPage';
import { NhanVienPage } from './screens/NhanVienPage';
import { PhepNamPage } from './screens/PhepNamPage';
import { ThueTncnPage } from './screens/ThueTncnPage';
import { ThuongPage } from './screens/ThuongPage';
import { P } from './lib';

export default defineWebModule({
  key: 'nhan-su',
  label: 'Nhân sự',
  menu: [
    { key: 'nhan-su-nhan-vien', label: 'Hồ sơ nhân viên', path: '/app/nhan-su', code: 'NSU02', permission: P.nvXem },
    { key: 'nhan-su-hop-dong', label: 'Hợp đồng lao động', path: '/app/nhan-su/hop-dong', code: 'NSU03', permission: P.hdXem },
    { key: 'nhan-su-bang-luong', label: 'Bảng lương', path: '/app/nhan-su/bang-luong', code: 'NSU04', permission: P.blXem },
    { key: 'nhan-su-chi-luong', label: 'Chi lương, nộp BH / thuế', path: '/app/nhan-su/chi-luong', code: 'NSU05', permission: P.chiXem },
    { key: 'nhan-su-cham-cong', label: 'Bảng công, ca làm việc', path: '/app/nhan-su/cham-cong', code: 'NSU06', permission: P.ccXem },
    { key: 'nhan-su-don-tu', label: 'Đơn từ (nghỉ, làm thêm)', path: '/app/nhan-su/don-tu', code: 'NSU07', permission: P.ccXem },
    { key: 'nhan-su-phep-nam', label: 'Phép năm', path: '/app/nhan-su/phep-nam', code: 'NSU08', permission: P.pnXem },
    { key: 'nhan-su-thuong', label: 'Thưởng, lương tháng 13', path: '/app/nhan-su/thuong', code: 'NSU10', permission: P.thXem },
    { key: 'nhan-su-thue-tncn', label: 'Thuế TNCN, quyết toán năm', path: '/app/nhan-su/thue-tncn', code: 'NSU11', permission: P.tncnXem },
    { key: 'nhan-su-nghi-viec', label: 'Nghỉ việc, quyết toán nghỉ việc', path: '/app/nhan-su/nghi-viec', code: 'NSU12', permission: P.nvViecXem },
    { key: 'nhan-su-nang-suat', label: 'Lương năng suất cửa hàng', path: '/app/nhan-su/nang-suat', code: 'NSU13', permission: P.nsXem },
    { key: 'nhan-su-cai-dat', label: 'Cài đặt nhân sự – lương', path: '/app/nhan-su/cai-dat', code: 'NSU09', permission: P.blXem },
  ],
  routes: [
    { path: '/app/nhan-su', component: NhanVienPage, permission: P.nvXem },
    { path: '/app/nhan-su/hop-dong', component: HopDongPage, permission: P.hdXem },
    { path: '/app/nhan-su/bang-luong', component: BangLuongPage, permission: P.blXem },
    { path: '/app/nhan-su/chi-luong', component: ChiLuongPage, permission: P.chiXem },
    { path: '/app/nhan-su/cham-cong', component: ChamCongPage, permission: P.ccXem },
    { path: '/app/nhan-su/don-tu', component: DonTuPage, permission: P.ccXem },
    { path: '/app/nhan-su/phep-nam', component: PhepNamPage, permission: P.pnXem },
    { path: '/app/nhan-su/thuong', component: ThuongPage, permission: P.thXem },
    { path: '/app/nhan-su/thue-tncn', component: ThueTncnPage, permission: P.tncnXem },
    { path: '/app/nhan-su/nghi-viec', component: NghiViecPage, permission: P.nvViecXem },
    { path: '/app/nhan-su/nang-suat', component: NangSuatPage, permission: P.nsXem },
    { path: '/app/nhan-su/cai-dat', component: CaiDatForm, permission: P.blXem },
  ],
});
