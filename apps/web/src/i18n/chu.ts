// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: danh mục chữ của app; bộ dịch là của lõi (@bizcity/web-shell/i18n), ở đây chỉ có dữ liệu
import { SHELL_CATALOGS, type ShellCatalogState, type ShellLocale } from '@bizcity/web-shell/i18n';
import { CHU_KETOAN } from './ketoan';

export { CHU_KETOAN };

/** Bộ chữ đưa vào `I18nProvider`: chữ khung của lõi + vùng của app. */
export function boChu(locale: ShellLocale): ShellCatalogState {
  return {
    locale,
    catalogs: {
      ...SHELL_CATALOGS,
      vi: { ...SHELL_CATALOGS.vi, ketoan: CHU_KETOAN.vi },
      en: { ...SHELL_CATALOGS.en, ketoan: CHU_KETOAN.en },
    },
  };
}

/** Ngôn ngữ đang khoá tiếng Việt: chưa có nút đổi, không đọc ngôn ngữ trình duyệt (S047-18). */
export const BO_CHU_APP = boChu('vi');
