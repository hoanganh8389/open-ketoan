/**
 * Màn hình của phân hệ Bán hàng. Đường dẫn là duy nhất trong cả phần mềm: menu phân hệ khác trỏ tới cũng mở đúng màn này.
 * Thêm màn: import + một <Route> ở đây, mục menu ở menu.ts cùng thư mục.
 */
import { Route } from 'react-router-dom';
import { HangBanTraLaiPage, PhieuBanPage } from './phieu-ban/PhieuBanPages';
import { SalesDetailPage } from './sales/SalesDetailPage';
import { SalesPaymentsPage } from './sales/SalesPaymentsPage';
import { SalesReceiptsPage } from './sales/SalesReceiptsPage';
import { SalesSummaryPage } from './sales/SalesSummaryPage';
// [2026-11-10 04:30 PM Nguyễn Văn Thủy] PHASE-026 — chương trình bán có hạn mức (đóng góp)
import { ChuongTrinhBanPage } from '@/features/sale-programs/ChuongTrinhBanPage';
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — BH29 báo cáo biểu đồ bán hàng (đóng góp)
// [2026-12-14 09:35 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: BH29 hai thẻ, thẻ "Bán lẻ tại quầy" = BH16 (đóng góp)
import { BieuDoBanHangTabs } from './bieu-do/BieuDoBanHangTabs';
// [2026-12-24 10:05 PM Nguyễn Văn Thủy] BAN-BUON — BH32 chứng từ bán buôn (đóng góp)
import { BanBuonPage } from './ban-buon/BanBuonPage';

export const banHangRoutes = (
  <>
    <Route path="ban-hang/phieu-ban" element={<PhieuBanPage />} />
    <Route path="ban-hang/tra-lai" element={<HangBanTraLaiPage />} />
    <Route path="ban-hang/ban-buon" element={<BanBuonPage />} />
    <Route path="ban-hang/bao-cao" element={<SalesDetailPage />} />
    <Route path="ban-hang/tong-hop" element={<SalesSummaryPage />} />
    <Route path="ban-hang/thu-tien" element={<SalesPaymentsPage />} />
    <Route path="ban-hang/thu-tien-ban-hang" element={<SalesReceiptsPage />} />
    <Route path="ban-hang/chuong-trinh" element={<ChuongTrinhBanPage />} />
    <Route path="ban-hang/bieu-do" element={<BieuDoBanHangTabs />} />
  </>
);
