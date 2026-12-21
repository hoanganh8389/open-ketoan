/**
 * Nhân sự (PHASE-044) — phần giao diện: NSU02 Hồ sơ nhân viên (/app/nhan-su), NSU03 Hợp đồng lao động (/app/nhan-su/hop-dong),
 * NSU04 Bảng lương (/app/nhan-su/bang-luong), NSU05 Chi lương, nộp BH / thuế (/app/nhan-su/chi-luong), NSU06 Bảng công, ca (/app/nhan-su/cham-cong),
 * NSU07 Đơn từ (/app/nhan-su/don-tu), NSU08 Phép năm (/app/nhan-su/phep-nam), NSU09 Cài đặt (/app/nhan-su/cai-dat), NSU10 Thưởng (/app/nhan-su/thuong),
 * NSU11 Thuế TNCN, quyết toán năm (/app/nhan-su/thue-tncn), NSU12 Nghỉ việc, quyết toán nghỉ việc (/app/nhan-su/nghi-viec),
 * NSU13 Lương năng suất cửa hàng (/app/nhan-su/nang-suat), NSU14 Đổi số tài khoản nhận lương (/app/nhan-su/so-tai-khoan),
 * NSU15 Tạm ứng lương (/app/nhan-su/tam-ung), NSU16 Duyệt lệnh chi lương (/app/nhan-su/lenh-chi),
 * NSU17 Nộp BH theo đơn vị BHXH, D02-LT (/app/nhan-su/nop-bh), NSU18 Báo cáo nhân sự – lương (/app/nhan-su/bao-cao),
 * NSU19 Chi cộng tác viên, thuê ngoài (/app/nhan-su/chi-ctv).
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
// [2026-12-16 09:59 AM khanhtd] PHASE-044 — G03 / G07: menu, route NSU14 đổi số tài khoản (sau hồ sơ nhân viên), NSU15 tạm ứng lương (trước chi lương) (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { BangLuongPage } from './screens/BangLuongPage';
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: menu, route NSU18 báo cáo — bảng trích bảo hiểm, người phụ thuộc (sau thuế TNCN) (đóng góp)
import { BaoCaoPage } from './screens/BaoCaoPage';
import { CaiDatForm } from './screens/CaiDatForm';
import { ChamCongPage } from './screens/ChamCongPage';
import { ChiLuongPage } from './screens/ChiLuongPage';
import { DoiStkPage } from './screens/DoiStkPage';
import { LenhChiPage } from './screens/LenhChiPage';
// [2026-12-16 02:02 PM khanhtd] PHASE-044 — G02: menu, route NSU16 duyệt lệnh chi lương (sau chi lương) (đóng góp)
import { DonTuPage } from './screens/DonTuPage';
import { HopDongPage } from './screens/HopDongPage';
import { NangSuatPage } from './screens/NangSuatPage';
import { NghiViecPage } from './screens/NghiViecPage';
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G04 / G05: menu, route NSU17 nộp BH theo đơn vị BHXH, D02-LT (sau duyệt lệnh chi) (đóng góp)
import { NopBhPage } from './screens/NopBhPage';
import { NhanVienPage } from './screens/NhanVienPage';
import { PhepNamPage } from './screens/PhepNamPage';
import { TamUngPage } from './screens/TamUngPage';
import { ThueTncnPage } from './screens/ThueTncnPage';
import { ThuongPage } from './screens/ThuongPage';
// [2026-12-18 12:12 PM khanhtd] PHASE-044 — G21 / NT-NS-011: menu, route NSU19 chi cộng tác viên (đóng góp)
import { ChiCtvPage } from './screens/ChiCtvPage';
import { P } from './lib';

export default defineWebModule({
  key: 'nhan-su',
  label: 'Nhân sự',
  // [2026-12-21 02:13 PM khanhtd] PHASE-044 — labelKey cho mục menu, chữ ở web/messages.ts (đóng góp)
  menu: [
    // [2026-12-16 02:19 PM khanhtd] PHASE-044 — NSU02 ở /app/nhan-su/nhan-vien: đường /app/nhan-su là tiền tố của mọi màn nhân sự nên thẻ nhóm tô nhầm "Hồ sơ nhân viên"; /app/nhan-su giữ làm đường cũ (đóng góp)
    { key: 'nhan-su-nhan-vien', label: 'Hồ sơ nhân viên', labelKey: 'nhan-su:menu.nhan_vien', path: '/app/nhan-su/nhan-vien', code: 'NSU02', permission: P.nvXem },
    { key: 'nhan-su-so-tai-khoan', label: 'Đổi số tài khoản nhận lương', labelKey: 'nhan-su:menu.so_tai_khoan', path: '/app/nhan-su/so-tai-khoan', code: 'NSU14', permission: P.nvXem },
    { key: 'nhan-su-hop-dong', label: 'Hợp đồng lao động', labelKey: 'nhan-su:menu.hop_dong', path: '/app/nhan-su/hop-dong', code: 'NSU03', permission: P.hdXem },
    { key: 'nhan-su-bang-luong', label: 'Bảng lương', labelKey: 'nhan-su:menu.bang_luong', path: '/app/nhan-su/bang-luong', code: 'NSU04', permission: P.blXem },
    { key: 'nhan-su-tam-ung', label: 'Tạm ứng lương', labelKey: 'nhan-su:menu.tam_ung', path: '/app/nhan-su/tam-ung', code: 'NSU15', permission: P.chiXem },
    { key: 'nhan-su-chi-luong', label: 'Chi lương, nộp BH / thuế', labelKey: 'nhan-su:menu.chi_luong', path: '/app/nhan-su/chi-luong', code: 'NSU05', permission: P.chiXem },
    { key: 'nhan-su-lenh-chi', label: 'Duyệt lệnh chi lương', labelKey: 'nhan-su:menu.lenh_chi', path: '/app/nhan-su/lenh-chi', code: 'NSU16', permission: P.chiXem },
    { key: 'nhan-su-nop-bh', label: 'Nộp BH theo đơn vị BHXH, D02-LT', labelKey: 'nhan-su:menu.nop_bh', path: '/app/nhan-su/nop-bh', code: 'NSU17', permission: P.chiXem },
    { key: 'nhan-su-cham-cong', label: 'Bảng công, ca làm việc', labelKey: 'nhan-su:menu.cham_cong', path: '/app/nhan-su/cham-cong', code: 'NSU06', permission: P.ccXem },
    { key: 'nhan-su-don-tu', label: 'Đơn từ (nghỉ, làm thêm)', labelKey: 'nhan-su:menu.don_tu', path: '/app/nhan-su/don-tu', code: 'NSU07', permission: P.ccXem },
    { key: 'nhan-su-phep-nam', label: 'Phép năm', labelKey: 'nhan-su:menu.phep_nam', path: '/app/nhan-su/phep-nam', code: 'NSU08', permission: P.pnXem },
    { key: 'nhan-su-thuong', label: 'Thưởng, lương tháng 13', labelKey: 'nhan-su:menu.thuong', path: '/app/nhan-su/thuong', code: 'NSU10', permission: P.thXem },
    { key: 'nhan-su-chi-ctv', label: 'Chi cộng tác viên, thuê ngoài', labelKey: 'nhan-su:menu.chi_ctv', path: '/app/nhan-su/chi-ctv', code: 'NSU19', permission: P.blXem },
    // [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08: NSU11 thêm tờ khai 05/KK-TNCN (đóng góp)
    { key: 'nhan-su-thue-tncn', label: 'Thuế TNCN, tờ khai, quyết toán năm', labelKey: 'nhan-su:menu.thue_tncn', path: '/app/nhan-su/thue-tncn', code: 'NSU11', permission: P.tncnXem },
    { key: 'nhan-su-bao-cao', label: 'Báo cáo nhân sự – lương', labelKey: 'nhan-su:menu.bao_cao', path: '/app/nhan-su/bao-cao', code: 'NSU18', permission: P.blXem },
    { key: 'nhan-su-nghi-viec', label: 'Nghỉ việc, quyết toán nghỉ việc', labelKey: 'nhan-su:menu.nghi_viec', path: '/app/nhan-su/nghi-viec', code: 'NSU12', permission: P.nvViecXem },
    { key: 'nhan-su-nang-suat', label: 'Lương năng suất cửa hàng', labelKey: 'nhan-su:menu.nang_suat', path: '/app/nhan-su/nang-suat', code: 'NSU13', permission: P.nsXem },
    { key: 'nhan-su-cai-dat', label: 'Cài đặt nhân sự – lương', labelKey: 'nhan-su:menu.cai_dat', path: '/app/nhan-su/cai-dat', code: 'NSU09', permission: P.blXem },
  ],
  routes: [
    { path: '/app/nhan-su/nhan-vien', component: NhanVienPage, permission: P.nvXem },
    { path: '/app/nhan-su', component: NhanVienPage, permission: P.nvXem },
    { path: '/app/nhan-su/so-tai-khoan', component: DoiStkPage, permission: P.nvXem },
    { path: '/app/nhan-su/hop-dong', component: HopDongPage, permission: P.hdXem },
    { path: '/app/nhan-su/bang-luong', component: BangLuongPage, permission: P.blXem },
    { path: '/app/nhan-su/tam-ung', component: TamUngPage, permission: P.chiXem },
    { path: '/app/nhan-su/chi-luong', component: ChiLuongPage, permission: P.chiXem },
    { path: '/app/nhan-su/lenh-chi', component: LenhChiPage, permission: P.chiXem },
    { path: '/app/nhan-su/nop-bh', component: NopBhPage, permission: P.chiXem },
    { path: '/app/nhan-su/cham-cong', component: ChamCongPage, permission: P.ccXem },
    { path: '/app/nhan-su/don-tu', component: DonTuPage, permission: P.ccXem },
    { path: '/app/nhan-su/phep-nam', component: PhepNamPage, permission: P.pnXem },
    { path: '/app/nhan-su/thuong', component: ThuongPage, permission: P.thXem },
    { path: '/app/nhan-su/chi-ctv', component: ChiCtvPage, permission: P.blXem },
    { path: '/app/nhan-su/thue-tncn', component: ThueTncnPage, permission: P.tncnXem },
    { path: '/app/nhan-su/bao-cao', component: BaoCaoPage, permission: P.blXem },
    { path: '/app/nhan-su/nghi-viec', component: NghiViecPage, permission: P.nvViecXem },
    { path: '/app/nhan-su/nang-suat', component: NangSuatPage, permission: P.nsXem },
    { path: '/app/nhan-su/cai-dat', component: CaiDatForm, permission: P.blXem },
  ],
});
