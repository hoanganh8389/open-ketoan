/**
 * Màn hình của phân hệ Kho. Đường dẫn là duy nhất trong cả phần mềm: menu phân hệ khác trỏ tới cũng mở đúng màn này.
 * Thêm màn: import + một <Route> ở đây, mục menu ở menu.ts cùng thư mục.
 */
import { Navigate, Route } from 'react-router-dom';
import { ChuyenKhoPage } from './chuyen-kho/ChuyenKhoPage';
import { KiemKePage } from './kiem-ke/KiemKePage';
import { ChoNhapXuatPage } from './cho-nhap-xuat/ChoNhapXuatPage'; // [2026-12-07 Nguyễn Văn Thủy] KHO10 chờ nhập / chờ xuất (đóng góp)
// [2026-12-10 kiennt] NT-KHO-015 — KHO12 Kiểm soát nội bộ (đóng góp)
import { VanHanhKhoPage } from './van-hanh/VanHanhKhoPage';
import { PhieuKhoPage } from './phieu/PhieuKhoPage'; // [2026-12-07 Nguyễn Văn Thủy] KHO08 / KHO09 phiếu nhập / xuất kho chuẩn (đóng góp)
import { CostingPage, ItemLedgerPage, StockMovementPage } from './inventory/InventoryPages';
import { DoiChieuKhoSoCaiPage } from './inventory/DoiChieuKhoSoCaiPage';
import { CongThucGiaVonPage } from './inventory/CongThucGiaVonPage';
// [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: Hành trình mặt hàng (ACC95)
import { HanhTrinhMatHangPage } from './hanh-trinh/HanhTrinhMatHangPage';
import { GrossProfitPage, ProfitByDepartmentPage, StockTransfersPage } from './reports/GoodsReportPages';
// [2026-11-10 06:30 PM Nguyễn Văn Thủy] PHASE-026 — tồn theo lô (đóng góp)
import { TonTheoLoPage } from '@/features/lots/TonTheoLoPage';
import { TonTheoHoaDonPage } from './inventory/TonTheoHoaDonPage'; // [2026-12-12 12:00 PM Nguyễn Văn Thủy] HOADONZ — KHO11 (đóng góp)

export const khoRoutes = (
  <>
    <Route path="kho/phieu-nhap" element={<PhieuKhoPage key="nhap" huong="nhap" />} />
    <Route path="kho/phieu-xuat" element={<PhieuKhoPage key="xuat" huong="xuat" />} />
    <Route path="kho/chuyen-kho" element={<ChuyenKhoPage />} />
    <Route path="kho/kiem-ke" element={<KiemKePage />} />
    <Route path="kho/cho-nhap-xuat" element={<ChoNhapXuatPage />} />
    <Route path="kho/kiem-soat-noi-bo" element={<VanHanhKhoPage />} />
    <Route path="kho/ton-theo-lo" element={<TonTheoLoPage />} />
    <Route path="kho/ton-theo-hoa-don" element={<TonTheoHoaDonPage />} />
    <Route path="kho/bao-cao-lo-han" element={<Navigate to="/kho/ton-theo-lo?the=han-dung" replace />} />
    <Route path="nghiep-vu/tinh-gia-von" element={<CostingPage />} />
    <Route path="nghiep-vu/cong-thuc-gia-von" element={<CongThucGiaVonPage />} />
    <Route path="bao-cao/nhap-xuat-ton" element={<StockMovementPage />} />
    <Route path="bao-cao/so-chi-tiet-hang-hoa" element={<ItemLedgerPage key="acc82" />} />
    <Route path="kho/the-kho" element={<ItemLedgerPage key="kho06" theKho />} />
    <Route path="kho/doi-chieu-so-cai" element={<DoiChieuKhoSoCaiPage />} />
    <Route path="bao-cao/hanh-trinh-mat-hang" element={<HanhTrinhMatHangPage />} />
    <Route path="ban-hang/lai-gop" element={<GrossProfitPage />} />
    <Route path="bao-cao/chuyen-kho" element={<StockTransfersPage />} />
    <Route path="bao-cao/ket-qua-theo-cua-hang" element={<ProfitByDepartmentPage />} />
  </>
);
