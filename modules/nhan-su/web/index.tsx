/** Nhân sự (PHASE-044) — phần giao diện: NSU02 Hồ sơ nhân viên (/app/nhan-su), NSU03 Hợp đồng lao động (/app/nhan-su/hop-dong), NSU04 Bảng lương (/app/nhan-su/bang-luong). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): menu, route màn nhân sự (đóng góp)
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): menu, route NSU04 bảng lương tính thử (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { BangLuongPage } from './screens/BangLuongPage';
import { HopDongPage } from './screens/HopDongPage';
import { NhanVienPage } from './screens/NhanVienPage';
import { P } from './lib';

export default defineWebModule({
  key: 'nhan-su',
  label: 'Nhân sự',
  menu: [
    { key: 'nhan-su-nhan-vien', label: 'Hồ sơ nhân viên', path: '/app/nhan-su', code: 'NSU02', permission: P.nvXem },
    { key: 'nhan-su-hop-dong', label: 'Hợp đồng lao động', path: '/app/nhan-su/hop-dong', code: 'NSU03', permission: P.hdXem },
    { key: 'nhan-su-bang-luong', label: 'Bảng lương (tính thử)', path: '/app/nhan-su/bang-luong', code: 'NSU04', permission: P.blXem },
  ],
  routes: [
    { path: '/app/nhan-su', component: NhanVienPage, permission: P.nvXem },
    { path: '/app/nhan-su/hop-dong', component: HopDongPage, permission: P.hdXem },
    { path: '/app/nhan-su/bang-luong', component: BangLuongPage, permission: P.blXem },
  ],
});
