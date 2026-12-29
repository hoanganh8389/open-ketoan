// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: danh mục chữ của app; bộ dịch là của lõi (@bizcity/web-shell/i18n), ở đây chỉ có dữ liệu
import { SHELL_CATALOGS, type ShellCatalogState, type ShellLocale } from '@bizcity/web-shell/i18n';
import { CHU_KETOAN } from './ketoan';
// [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: thêm vùng `man` (tên màn / menu) và chữ của module (modules/<key>/web/messages.ts, vùng = khoá module) (đóng góp)
import { CHU_MAN } from './man';
// [2026-12-20 01:42 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: thêm vùng `bang` (chữ của bảng BangDong: lý do khoá ô, nhãn ô) (đóng góp)
import { CHU_BANG } from './bang';
// [2026-12-22 11:34 AM Võ Hoàng] BL-24 — thêm vùng `phieudo` (thanh phiếu dở, bàn giao, nhận hàng lưu dở) (đóng góp)
import { CHU_PHIEU_DO } from '../layout/bl-24-messages';
// [2026-12-22 02:17 PM Võ Hoàng] S047-50 — thêm vùng `khung` (ô tìm chức năng, thanh thẻ, thanh cửa sổ) (đóng góp)
import { CHU_KHUNG } from '../layout/khung-messages';
// [2026-12-22 07:39 PM Võ Hoàng] S047-49 — thêm vùng `chungtu` (khung chứng từ chung theo bố cục MH11) (đóng góp)
import { CHU_CHUNG_TU } from '../components/chung-tu/khung-chung-tu-messages';
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — thêm vùng `banhang` (chữ của phân hệ Bán hàng: biểu đồ, báo cáo, phiếu bán, luồng, mẫu in) (đóng góp)
import { CHU_BAN_HANG } from '../phan-he/ban-hang/ban-hang-messages';

export { CHU_BANG, CHU_KETOAN, CHU_MAN };

type BoChuVung = { vi: Record<string, string>; en: Record<string, string> };
const tepModule = import.meta.glob<BoChuVung>('../../../../modules/*/web/messages.ts', { eager: true, import: 'messages' });

/** Chữ của module, khoá = khoá module (lấy từ thư mục `modules/<key>/`). */
export const CHU_MODULE: Record<string, BoChuVung> = Object.fromEntries(
  Object.entries(tepModule).map(([tep, m]) => [tep.split('/').at(-3)!, m]),
);
const vungModule = (locale: ShellLocale) => Object.fromEntries(Object.entries(CHU_MODULE).map(([k, m]) => [k, m[locale]]));

/** Bộ chữ đưa vào `I18nProvider`: chữ khung của lõi + vùng của app. */
export function boChu(locale: ShellLocale): ShellCatalogState {
  return {
    locale,
    catalogs: {
      ...SHELL_CATALOGS,
      vi: { ...vungModule('vi'), ...SHELL_CATALOGS.vi, ketoan: CHU_KETOAN.vi, man: CHU_MAN.vi, bang: CHU_BANG.vi, phieudo: CHU_PHIEU_DO.vi, khung: CHU_KHUNG.vi, chungtu: CHU_CHUNG_TU.vi, banhang: CHU_BAN_HANG.vi },
      en: { ...vungModule('en'), ...SHELL_CATALOGS.en, ketoan: CHU_KETOAN.en, man: CHU_MAN.en, bang: CHU_BANG.en, phieudo: CHU_PHIEU_DO.en, khung: CHU_KHUNG.en, chungtu: CHU_CHUNG_TU.en, banhang: CHU_BAN_HANG.en },
    },
  };
}

// [2026-12-19 11:30 PM Võ Hoàng] PHASE-047 — I18N đợt 1: có nút đổi ngôn ngữ; App dựng bộ chữ theo ngôn ngữ đã chọn trên máy (i18n/ngonNgu.tsx) (đóng góp)
/** Bộ chữ tiếng Việt (mặc định, dùng cho test). App dựng theo ngôn ngữ đã chọn: `boChu(ngonNguDaChon())`; không đọc ngôn ngữ trình duyệt. */
export const BO_CHU_APP = boChu('vi');
