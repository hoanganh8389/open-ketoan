// [2026-12-22 10:40 AM kiennt] NT-KHO-020 — chữ menu của module kiem-ke-ksnb cho bộ dịch (labelKey), app gom vào bộ chữ, vùng = khoá module (đóng góp)
/**
 * Chữ của module `kiem-ke-ksnb`, khoá dùng ở `labelKey` của menu (`kiem-ke-ksnb:menu.<…>`).
 * `menu.group`: tên nhóm menu của module. `vi` phải đúng tên đang hiện (apps/web/src/i18n/man.test.ts so). Bản `en` là nháp, CHƯA soát.
 * Chỉ dữ liệu: module không import bộ dịch (SC-MOD-1). App gom ở apps/web/src/i18n/chu.ts.
 */
export const messages = {
  vi: {
    'menu.group': 'Kiểm kê & KSNB',
    'menu.ke_hoach': 'Kế hoạch kiểm kê',
    'menu.dem': 'Đếm kiểm kê', // [2026-12-23 09:08 AM kiennt] NT-KHO-020 — bỏ chữ điện thoại, màn dùng được cả trên máy tính (đóng góp)
    'menu.tong_quan': 'Tổng quan kiểm soát nội bộ',
    'menu.canh_bao': 'Xử lý cảnh báo kiểm soát',
    'menu.giai_trinh': 'Giải trình cảnh báo',
  },
  en: {
    'menu.group': 'Stock count & internal control',
    'menu.ke_hoach': 'Stock count plan',
    'menu.dem': 'Stock count',
    'menu.tong_quan': 'Internal control overview',
    'menu.canh_bao': 'Control alerts',
    'menu.giai_trinh': 'Alert explanations',
  },
};
