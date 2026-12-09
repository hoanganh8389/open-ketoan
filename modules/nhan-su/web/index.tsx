/** Nhân sự (PHASE-044 B1) — phần giao diện: NSU02 Hồ sơ nhân viên (/app/nhan-su), NSU03 Hợp đồng lao động (/app/nhan-su/hop-dong). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): menu, route màn nhân sự (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { HopDongPage } from './screens/HopDongPage';
import { NhanVienPage } from './screens/NhanVienPage';
import { P } from './lib';

export default defineWebModule({
  key: 'nhan-su',
  label: 'Nhân sự',
  menu: [
    { key: 'nhan-su-nhan-vien', label: 'Hồ sơ nhân viên', path: '/app/nhan-su', code: 'NSU02', permission: P.nvXem },
    { key: 'nhan-su-hop-dong', label: 'Hợp đồng lao động', path: '/app/nhan-su/hop-dong', code: 'NSU03', permission: P.hdXem },
  ],
  routes: [
    { path: '/app/nhan-su', component: NhanVienPage, permission: P.nvXem },
    { path: '/app/nhan-su/hop-dong', component: HopDongPage, permission: P.hdXem },
  ],
});
