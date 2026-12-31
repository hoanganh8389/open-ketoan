// [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: chữ của module phan-quyen (VFER-019), app gom vào bộ chữ, vùng = khoá module (đóng góp)
/**
 * Chữ của module `phan-quyen`, khoá dùng ở `labelKey` của menu (`phan-quyen:menu.<…>`) và `useT()` của `@ketoan/ui-kit`.
 * `menu.group`: tên nhóm menu của module. `vi` phải đúng tên đang hiện (apps/web/src/i18n/man.test.ts so). Bản `en` là nháp, CHƯA soát.
 * Chỉ dữ liệu: module không import bộ dịch (SC-MOD-1). App gom ở apps/web/src/i18n/chu.ts.
 */
export const messages = {
  vi: {
    'menu.group': 'Phân quyền',
    // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — công tắc cho người lập tự duyệt
    'tu_duyet.nhan': 'Người lập được tự duyệt',
    'tu_duyet.goi_y': 'Tắt: người lập và người sửa cuối phải nhờ người khác duyệt. Chỉ bật khi đơn vị có một người vừa lập vừa duyệt',
    'tu_duyet.bat': 'Cho người lập tự duyệt: {loai}',
    'tu_duyet.tat': 'Chặn người lập tự duyệt: {loai}',
    'menu.editor': 'Quản lý người dùng',
  },
  en: {
    'menu.group': 'Permissions',
    'tu_duyet.nhan': 'Creator may approve',
    'tu_duyet.goi_y': 'Off: the creator and the last editor need someone else to approve. Turn on only when one person both creates and approves',
    'tu_duyet.bat': 'Let creators approve their own: {loai}',
    'tu_duyet.tat': 'Stop creators approving their own: {loai}',
    'menu.editor': 'User management',
  },
} as const;
