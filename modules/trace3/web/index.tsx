/** Trace 3 (NT-KHO-019) — phần giao diện: tạo VnUid / in tem, quét theo phiếu, tra cứu nguồn gốc. Chỗ trên menu ở apps/web/src/screens/kho.ts. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: ba màn của module (đóng góp)
import { defineWebModule } from '@bizcity/module-sdk/web';
import { P_CREATE, P_READ, P_SCAN } from './lib';
import { QuetUidPage } from './screens/QuetUidPage';
import { TaoUidPage } from './screens/TaoUidPage';
import { TraCuuPage } from './screens/TraCuuPage';

export default defineWebModule({
  key: 'trace3',
  label: 'Trace 3',
  menu: [
    { key: 'trace3-tao', label: 'Tạo VnUid và in tem', labelKey: 'trace3:menu.create', path: '/app/trace3/tao-uid', code: 'KHO17', permission: P_CREATE },
    { key: 'trace3-quet', label: 'Quét VnUid theo phiếu', labelKey: 'trace3:menu.scan', path: '/app/trace3/quet', code: 'KHO18', permission: P_SCAN },
    { key: 'trace3-tra-cuu', label: 'Tra cứu nguồn gốc', labelKey: 'trace3:menu.lookup', path: '/app/trace3/tra-cuu', code: 'KHO19', permission: P_READ },
  ],
  routes: [
    { path: '/app/trace3/tao-uid', component: TaoUidPage, permission: P_CREATE },
    { path: '/app/trace3/quet', component: QuetUidPage, permission: P_SCAN },
    { path: '/app/trace3/tra-cuu', component: TraCuuPage, permission: P_READ },
  ],
});
