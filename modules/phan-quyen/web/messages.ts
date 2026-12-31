// [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: chữ của module phan-quyen (VFER-019), app gom vào bộ chữ, vùng = khoá module (đóng góp)
/**
 * Chữ của module `phan-quyen`, khoá dùng ở `labelKey` của menu (`phan-quyen:menu.<…>`) và `useT()` của `@ketoan/ui-kit`.
 * `menu.group`: tên nhóm menu của module. `vi` phải đúng tên đang hiện (apps/web/src/i18n/man.test.ts so). Bản `en` là nháp, CHƯA soát.
 * Chỉ dữ liệu: module không import bộ dịch (SC-MOD-1). App gom ở apps/web/src/i18n/chu.ts.
 */
export const messages = {
  vi: {
    // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — chữ của phần cập nhật vai trò nền
    'nen.co_ban_moi': 'Có bản cập nhật vai trò nền: {so} vai trò sẽ đổi. Quyền hiện tại giữ nguyên cho tới khi áp dụng.',
    'nen.xem': 'Xem và áp dụng',
    'nen.tieu_de': 'Cập nhật vai trò nền',
    'nen.ap_dung': 'Áp dụng',
    'nen.vai_moi': 'vai trò mới',
    'nen.nguoi_giu': '{so} người đang giữ',
    'nen.doi_ten': 'Đổi tên từ {cu}',
    'nen.them': 'Thêm {so} quyền',
    'nen.bot': 'Bớt {so} quyền',
    'nen.rui_ro': 'rủi ro cao',
    'nen.ghi_chu': 'Người đang giữ vai trò được thêm hoặc mất quyền ngay khi áp dụng. Vai trò biến thể và luật Cấm không đổi.',
    'menu.group': 'Phân quyền',
    'menu.editor': 'Quản lý người dùng',
  },
  en: {
    'nen.co_ban_moi': 'Base role update available: {so} roles will change. Current permissions stay as they are until it is applied.',
    'nen.xem': 'Review and apply',
    'nen.tieu_de': 'Update base roles',
    'nen.ap_dung': 'Apply',
    'nen.vai_moi': 'new role',
    'nen.nguoi_giu': '{so} holders',
    'nen.doi_ten': 'Renamed from {cu}',
    'nen.them': 'Adds {so} permissions',
    'nen.bot': 'Removes {so} permissions',
    'nen.rui_ro': 'high risk',
    'nen.ghi_chu': 'Holders gain or lose these permissions as soon as you apply. Custom roles and Deny rules do not change.',
    'menu.group': 'Permissions',
    'menu.editor': 'User management',
  },
} as const;
