// @bizcity-layer D modules/ke-toan
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — báo cáo kế toán về phan-he/ke-toan/reports (PHASES 3.7, Q012-2)
/** Phân hệ KẾ TOÁN: chứng từ, sổ sách, công nợ, kết chuyển, báo cáo, kế hoạch tài chính — bật kèm các phân hệ nghiệp vụ khác (includes). */
import type { ApiModule } from '../types.js';
import { LEDGER } from '../loi.js';
import { voucherRoutes, closingRoutes } from '../../kernel/public.js';
import { debtConfirmationRoutes } from './reports/debt-confirmation.js';
import { dimensionReportRoutes } from './reports/dimension-reports.js';
import { planningRoutes } from './planning/planning.routes.js';
// [2026-11-09 04:50 PM kiennt] PHASE-028 — giai đoạn 3.2 (80 D-AUTH-19): phân hệ đăng ký quyền lập / sửa cho loại chứng từ của mình ở cửa nạp (khai ở permissions[] của manifest; documents:write kéo theo)
import { registerDocumentType } from '@bizcity/platform/core/auth';
// [2026-11-09 05:55 PM kiennt] PHASE-028 — giai đoạn 3.2b: đủ bộ thao tác xem / lập / huỷ (/ xuất) cho từng loại chứng từ của phân hệ
registerDocumentType('manual_journal', { read: 'ke-toan:journal-entry-read', create: 'ke-toan:journal-entry-create', cancel: 'ke-toan:journal-entry-cancel' });

// [2026-11-13 08:00 PM kiennt] NT-HT-003 — màn hình + thao tác phân hệ Kế toán (đóng góp)
// [2026-12-11 08:00 AM kiennt] NT-DM-023 — hạng shop và trọng số phân bổ chi phí chung (màn DM21) (đóng góp)
import { hangShopRoutes } from './hang-shop.js';
// [2026-12-15 05:00 PM kiennt] NT-DM-029 + NT-KT-001 — chi phí chưa gắn đơn vị, phân bổ chi phí chung xuống shop (màn ACC11) (đóng góp)
import { phanBoChiPhiRoutes } from './phan-bo-chi-phi.js';
// [2026-12-24 05:20 AM Nguyễn Văn Thủy] L3-01 BL-10 — bù trừ công nợ nội bộ có biên bản; bảng vốn, giá vốn, chi phí, nghĩa vụ nội bộ (đóng góp)
import { vonNoiBoRoutes } from './von-noi-bo.js';
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — API Store Day (đóng ngày, chuyển sổ); một dòng, xin nhường tạm (BL-30-CONG-GHI-SO §9)
import { storeDayRoutes } from './dong-ngay/routes.js';
// [2027-01-02 05:40 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — API nguồn bán không quầy (bật, tắt, hỏi phễu) và hàm đọc khoảng ngày cho cổng ghi sổ
import { retailSourceRoutes } from './nguon-ban/routes.js';

export const keToan: ApiModule = {
  key: 'ke-toan', label: 'Kế toán',
  routes: [...LEDGER, voucherRoutes, closingRoutes, debtConfirmationRoutes, dimensionReportRoutes, planningRoutes, hangShopRoutes, phanBoChiPhiRoutes, vonNoiBoRoutes, storeDayRoutes, retailSourceRoutes],
  includes: ['kho', 'ban-hang', 'tai-san', 'thue', 'quy'],
};
