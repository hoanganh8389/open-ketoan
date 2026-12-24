/** Đối soát bill QR (PHASE-048 S048-23) — phần giao diện: màn /app/doi-soat-qr. Quyền xem: doi-soat-qr:reconcile-read. */
// [2026-12-20 09:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: màn QUY20 của module
import { defineWebModule } from '@bizcity/module-sdk/web';
import { DoiSoatPage } from './screens/DoiSoatPage';

const P = 'doi-soat-qr:reconcile-read';

export default defineWebModule({
  key: 'doi-soat-qr',
  label: 'Đối soát bill QR',
  menu: [{ key: 'doi-soat-qr-bill', label: 'Đối soát bill QR', labelKey: 'doi-soat-qr:menu.bill', path: '/app/doi-soat-qr', code: 'QUY20', permission: P }],
  routes: [{ path: '/app/doi-soat-qr', component: DoiSoatPage, permission: P }],
});
