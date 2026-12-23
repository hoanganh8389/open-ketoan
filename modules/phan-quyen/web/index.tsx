/** Phân quyền — phần giao diện (Role Editor, HT12): một màn ba thẻ dưới /app/phan-quyen/. Biểu tượng / màu / thứ tự ở bizcity.module.json `ui`. */
import { defineWebModule } from '@bizcity/module-sdk/web';
import { PhanQuyenPage } from './screens/PhanQuyenPage';
import { QuyenCuaToi } from './screens/QuyenCuaToi';

export default defineWebModule({
  key: 'phan-quyen',
  label: 'Phân quyền',
  // [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: labelKey cho mục menu, chữ ở web/messages.ts (đóng góp)
  menu: [{ key: 'phan-quyen-editor', label: 'Quản lý người dùng', labelKey: 'phan-quyen:menu.editor', path: '/app/phan-quyen/vai-tro', code: 'HT12', permission: 'users:write' }],
  // [2026-12-22 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — Quyền của tôi: ai đăng nhập cũng mở được (mở từ menu tài khoản) (đóng góp)
  routes: [{ path: '/app/phan-quyen/vai-tro', component: PhanQuyenPage, permission: 'users:write' }, { path: '/app/phan-quyen/cua-toi', component: QuyenCuaToi }],
});
