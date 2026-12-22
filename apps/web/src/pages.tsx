/**
 * Danh sách màn hình sau khi đăng nhập (đường dẫn → màn). Mỗi thẻ làm việc dựng các route này
 * với đường dẫn riêng của thẻ (xem layout/TabWorkspace.tsx), nên nhiều màn mở cùng lúc được.
 */
import { ChiNhanhLamViecPage } from './features/system/ChiNhanhLamViecPage';
// [2026-11-02 03:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-20: màn Kiểm chuẩn (HT06) và Hồ sơ kế toán (HT07)
import { ConformancePage } from './features/system/ConformancePage';
import { AccountingProfilePage } from './features/system/AccountingProfilePage';
// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09 Quy định dữ liệu danh mục
import { CatalogRulesPage } from './features/system/CatalogRulesPage';
import { NhatKyKiemPage } from './features/system/NhatKyKiemPage';
import { LoiHeThongPage } from './features/system/LoiHeThongPage'; // [2026-11-25 12:00 AM Nguyễn Văn Thủy] HT20 (đóng góp)
import { CauHinhAiPage } from './features/system/CauHinhAiPage'; // [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — HT21 Cấu hình AI (đóng góp)
// [2026-11-04 02:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — HT10 Trụ cột & mức đạt
import { PillarsPage } from './features/system/PillarsPage';
import { PolicyPage } from './features/policy/PolicyPage'; // PHASE-031 W4b
// [2026-11-06 02:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-39: HT13 Cấu hình hệ thống (bản chỉ đọc)
import { ConfigCenterPage } from './features/system/ConfigCenterPage';
// [2026-11-02 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W4: Bàn đánh giá (HT08)
import { ReviewBoardPage } from './features/system/ReviewBoardPage';
import { PrintTemplatesPage } from './features/system/PrintTemplatesPage';
// [2026-11-11 12:00 AM Nguyễn Văn Thủy] HT16 Báo cáo, chứng từ (đóng góp)
import { PrintProfilePage } from './features/system/PrintProfilePage';
import { DefaultDataPage } from './features/flow/DefaultDataPages';
import { NhapExcelPage } from './features/system/NhapExcelPage';
import { Navigate, Route } from 'react-router-dom';
import { ModuleHomePage, GroupHomePage } from './features/launcher/LauncherPage';
import { TongQuanPage } from './features/launcher/TongQuanPage';
// [2026-12-23 03:40 AM Nguyễn Văn Thủy] BL-25 — Sơ đồ ERP (đóng góp)
import { SoDoErpPage } from './features/so-do-erp/SoDoErpPage';
import { BanLamViecPage } from './features/ban-lam-viec/BanLamViecPage'; // [2026-12-22 11:50 PM Nguyễn Văn Thủy] KHUNG-ERP — Bàn làm việc là trang mở đầu (đóng góp)
import { ImageBlocksPage } from './features/system/ImageBlocksPage';
import { DocumentsPage } from './features/documents/DocumentsPage';
import { IntakeScorePage } from './features/documents/IntakeScorePage';
import { CashTransfersPage } from './features/documents/CashTransfersPage';
import { SoChungTuPage } from './features/documents/SoChungTuPage'; // [2026-11-18 12:00 AM Nguyễn Văn Thủy] HT18 sổ chứng từ chung (đóng góp)
import { EntriesPage } from './features/ledger/EntriesPage';
import { SuaDauButToanPage } from './phan-he/ke-toan/ledger/SuaDauButToanPage'; // [2026-11-10 12:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-16
import { AccountingVouchersPage } from './features/ledger/AccountingVouchersPage';
import { AccountsPage } from './features/catalog/AccountsPage';
import { BranchesPage } from './features/catalog/BranchesPage';
import { WarehousesPage } from './features/catalog/WarehousesPage';
import { WarehouseTypesPage } from './features/catalog/WarehouseTypesPage';
// [2026-11-03 10:39 AM Nguyễn Văn Thủy] SDTC — màn Sơ đồ tổ chức (DM16)
// [2026-11-13 12:00 AM Nguyễn Văn Thủy] DM16 thành màn Cơ cấu tổ chức hợp nhất (công ty, cơ cấu, cửa hàng, kho, phòng ban) (đóng góp)
import { CoCauToChucPage } from './features/catalog/co-cau/CoCauToChucPage';
import { UnitNamesPage } from './features/catalog/UnitNamesPage';
import { PartnerGroupsPage, PartnersPage } from './features/catalog/PartnersPage';
import { BankAccountsPage } from './features/catalog/BankAccountsPage';
import { ContractSchedulesPage } from './features/catalog/ContractSchedulesPage';
import { ProductsPage } from './features/catalog/ProductsPage';
import { NhomHangPage } from './features/catalog/NhomHangPage';
import { PriceListsPage } from './features/catalog/PriceListsPage';
import { VoucherRecurrencesPage, VoucherTemplatesPage } from './features/vouchers/TemplatesPage';
import { OffsetPage } from './features/vouchers/OffsetPage';
import { TenantPage } from './features/system/TenantPage';
import { TaxCodesPage } from './features/catalog/TaxCodesPage';
import { PaymentMethodsPage } from './features/posting/PaymentMethodsPage';
import { QuyTacHachToanPage } from './features/posting/QuyTacHachToanPage';
import { HuongDanPage } from './features/help/HuongDanPage';
import { VouchersPage } from './features/vouchers/VouchersPage';
import { CashVouchersPage } from './features/vouchers/CashVouchersPage';
// [2026-11-28 Võ Hoàng] NGHIEM-THU — NT-BH-052: khung tiền từ chứng từ bán / trả dưới ACC51 / ACC54 (đóng góp)
import { TienTuChungTu } from './features/vouchers/TienTuChungTu';
import { DimensionsPage } from './features/catalog/DimensionsPage';
import { HangShopPage } from './features/catalog/hang-shop/HangShopPage'; // [2026-12-11 08:00 AM kiennt] NT-DM-023 — DM21 Hạng shop (đóng góp)
import { PhanBoChiPhiPage } from './phan-he/ke-toan/phan-bo-chi-phi/PhanBoChiPhiPage'; // [2026-12-15 06:00 PM kiennt] NT-KT-001 — ACC11 Phân bổ chi phí chung (đóng góp)
import { LoaiHopDongPage } from './features/catalog/hop-dong/LoaiHopDongPage';
import { HopDongChiTietPage, HopDongMuaPage } from './phan-he/mua-hang/hop-dong/HopDongPage';
import { ApiKeysPage } from './features/access/ApiKeysPage';
import { AddInsPage } from './features/system/AddInsPage';
import { GuidesPage } from './features/system/GuidesPage';
import { LegalDocsPage } from './features/system/LegalDocsPage';
import { ArchitecturePage } from './features/system/ArchitecturePage';
import { keToanRoutes } from './phan-he/ke-toan/routes';
import { quyRoutes } from './phan-he/quy/routes';
import { banHangRoutes } from './phan-he/ban-hang/routes';
import { khoRoutes } from './phan-he/kho/routes';
import { taiSanRoutes } from './phan-he/tai-san/routes';
import { thueRoutes } from './phan-he/thue/routes';
import { muaHangRoutes } from './phan-he/mua-hang/routes';
import { apiRoutes } from './phan-he/api/routes';
// [2026-11-01 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W3: màn Bàn điều tra (/dev/…)
import { devRoutes } from './phan-he/dev/routes';
import { ADDIN_ROUTES } from './addins/registry';
import { BaoCaoChungPage } from './features/launcher/BaoCaoChungPage';
import { DangPhatTrienPage } from './features/launcher/DangPhatTrienPage';
import { UngDungPage } from './features/ung-dung/UngDungPage';
import { AppFramePage } from './features/ung-dung/AppFramePage';
// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2: route của module SDK (/app/<key>/…)
import { VungChuan } from '@/components/khung/VungChuan';
import { sdkRoutes } from './phan-he/sdk-routes';

export const pageRoutes = (
  <>
    <Route path="/" element={<BanLamViecPage />} />
    <Route path="/tong-quan" element={<TongQuanPage />} />
    <Route path="/so-do-erp" element={<SoDoErpPage />} />
    <Route path="/app/:key" element={<ModuleHomePage />} />
    <Route path="/bao-cao" element={<BaoCaoChungPage />} />
    <Route path="/dang-phat-trien" element={<DangPhatTrienPage />} />
    <Route path="/nhom/:key" element={<GroupHomePage />} />
    <Route path="chung-tu" element={<DocumentsPage />} />
    <Route path="chung-tu/bang-diem" element={<IntakeScorePage />} />
    <Route path="quy/phieu-chuyen-tien" element={<CashTransfersPage />} />
    <Route path="so-cai/but-toan" element={<EntriesPage />} />
    <Route path="so-cai/sua-dau-but-toan" element={<SuaDauButToanPage />} />
    <Route path="tien-ich/chung-tu-ke-toan" element={<Navigate to="/bao-cao/nhat-ky-chung" replace />} />
    <Route path="tien-ich/ct-mat-lien-ket" element={<AccountingVouchersPage key="unlinked" mode="unlinked" />} />
    <Route path="tien-ich/ct-lech-than-chi-tiet" element={<AccountingVouchersPage key="unbalanced" mode="unbalanced" />} />
    <Route path="tien-ich/ct-lech-phieu-goc" element={<AccountingVouchersPage key="source-diff" mode="source-diff" />} />
    {/* key khác nhau để chuyển giữa các màn dùng chung thành phần thì dựng lại, không giữ ô lọc cũ */}
    {/* [2026-11-30 04:40 PM khanhtd] NGHIEM-THU — NT-QUY-002: bốn màn phiếu tiền có khung tiền từ chứng từ khác theo đúng chiều (đóng góp) */}
    <Route path="nghiep-vu/phieu-thu" element={<><VouchersPage key="receipt" type="receipt" /><TienTuChungTu kind="cash" direction="in" /></>} />
    <Route path="quy/thu-chi" element={<CashVouchersPage key="thu-chi" type="receipt" pair="payment" />} />
    <Route path="quy/thu-chi-tien-gui" element={<CashVouchersPage key="thu-chi-tg" type="bank_receipt" pair="bank_payment" />} />
    <Route path="nghiep-vu/phieu-chi" element={<><VouchersPage key="payment" type="payment" /><TienTuChungTu kind="cash" direction="out" /></>} />
    <Route path="nghiep-vu/phieu-bao-no" element={<><VouchersPage key="bank_payment" type="bank_payment" /><TienTuChungTu kind="bank" direction="out" /></>} />
    <Route path="nghiep-vu/phieu-bao-co" element={<><VouchersPage key="bank_receipt" type="bank_receipt" /><TienTuChungTu kind="bank" direction="in" /></>} />
    <Route path="nghiep-vu/phieu-ke-toan" element={<VouchersPage key="manual" type="manual" />} />
    {/* [2026-12-15 04:15 AM Võ Hoàng] PHASE-047 S047-34 — màn Danh mục trong vùng .uxc (đóng góp) */}
    <Route element={<VungChuan />}>
      <Route path="danh-muc/khoan-muc" element={<DimensionsPage key="cost_item" kind="cost_item" />} />
      {/* [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: Danh mục › Hợp đồng = màn hợp đồng chung mọi loại (đóng góp) */}
      <Route path="danh-muc/hop-dong" element={<HopDongMuaPage allTypes />} />
      <Route path="danh-muc/hop-dong/chi-tiet" element={<HopDongChiTietPage />} />
      <Route path="danh-muc/loai-hop-dong" element={<LoaiHopDongPage />} />
      <Route path="danh-muc/bo-phan" element={<DimensionsPage key="department" kind="department" />} />
      <Route path="danh-muc/nhan-vien" element={<DimensionsPage key="employee" kind="employee" />} />
      <Route path="danh-muc/vu-viec" element={<DimensionsPage key="case" kind="case" />} />
      <Route path="danh-muc/du-an" element={<DimensionsPage key="project" kind="project" />} />
      <Route path="danh-muc/nguon-von" element={<DimensionsPage key="capital_source" kind="capital_source" />} />
      <Route path="danh-muc/muc-thu-chi" element={<DimensionsPage key="cash_item" kind="cash_item" />} />
      <Route path="danh-muc/tai-khoan" element={<AccountsPage />} />
      <Route path="danh-muc/chi-nhanh" element={<BranchesPage />} />
      <Route path="danh-muc/kho" element={<WarehousesPage />} />
      <Route path="danh-muc/loai-kho" element={<WarehouseTypesPage />} />
      <Route path="danh-muc/so-do-to-chuc" element={<CoCauToChucPage />} />
      <Route path="danh-muc/hang-shop" element={<HangShopPage />} />
      <Route path="nghiep-vu/phan-bo-chi-phi-chung" element={<PhanBoChiPhiPage />} />
      <Route path="danh-muc/don-vi-tinh" element={<UnitNamesPage />} />
      <Route path="danh-muc/doi-tuong" element={<Navigate to="/danh-muc/khach-hang" replace />} />
      <Route path="danh-muc/khach-hang" element={<PartnersPage key="customer" fixedKind="customer" />} />
      <Route path="danh-muc/nha-cung-cap" element={<PartnersPage key="supplier" fixedKind="supplier" />} />
      <Route path="danh-muc/nhom-doi-tuong" element={<PartnerGroupsPage />} />
      <Route path="danh-muc/ngan-hang" element={<BankAccountsPage />} />
      <Route path="danh-muc/mat-hang" element={<ProductsPage />} />
      <Route path="danh-muc/nhom-ccdc" element={<DimensionsPage key="tool_group" kind="tool_group" />} />
      <Route path="danh-muc/muc-dich-su-dung" element={<DimensionsPage key="usage_purpose" kind="usage_purpose" />} />
    </Route>
    <Route path="nghiep-vu/but-toan-mau" element={<VoucherTemplatesPage />} />
    <Route path="nghiep-vu/but-toan-lap" element={<VoucherRecurrencesPage />} />
    <Route path="nghiep-vu/can-tru-cong-no" element={<OffsetPage />} />
    {/* [2026-11-26 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-044: BH06 chuyển sang màn của module xuat-dieu-chinh — đường cũ chuyển hướng (đóng góp) */}
    <Route path="ban-hang/xuat-dieu-chinh" element={<Navigate to="/app/xuat-dieu-chinh" replace />} />
    <Route path="tien-ich/du-lieu-goc" element={<DefaultDataPage />} />
    <Route path="tien-ich/nhap-excel" element={<NhapExcelPage />} />
    <Route path="cau-hinh/don-vi" element={<TenantPage />} />
    <Route path="cau-hinh/khoi-anh" element={<ImageBlocksPage />} />
    <Route path="cau-hinh/mau-in" element={<PrintTemplatesPage />} />
    <Route path="cau-hinh/bao-cao-chung-tu" element={<PrintProfilePage />} />
    <Route path="he-thong/chi-nhanh-lam-viec" element={<ChiNhanhLamViecPage />} />
    <Route path="he-thong/kiem-chuan" element={<ConformancePage />} />
    <Route path="he-thong/ho-so-ke-toan" element={<AccountingProfilePage />} />
    <Route path="he-thong/quy-dinh-danh-muc" element={<CatalogRulesPage />} />
    {/* [2026-11-19 12:00 AM Nguyễn Văn Thủy] HT19 nhật ký kiểm khai báo (đóng góp) */}
    <Route path="he-thong/nhat-ky-kiem" element={<NhatKyKiemPage />} />
    <Route path="he-thong/loi" element={<LoiHeThongPage />} />
    <Route path="he-thong/ai" element={<CauHinhAiPage />} />
    <Route path="he-thong/huong-dan" element={<HuongDanPage />} />
    <Route path="he-thong/tru-cot" element={<PillarsPage />} />
    <Route path="he-thong/chinh-sach" element={<PolicyPage />} />
    <Route path="he-thong/so-chung-tu" element={<SoChungTuPage />} />
    <Route path="he-thong/cau-hinh" element={<ConfigCenterPage />} />
    <Route path="he-thong/ban-danh-gia" element={<ReviewBoardPage />} />
    <Route element={<VungChuan />}>
      <Route path="danh-muc/phan-loai-hang" element={<NhomHangPage />} />
      {/* [2026-12-04 Nguyễn Văn Thủy] HD — A2: Loại hàng DM20 (đóng góp) */}
      <Route path="danh-muc/bang-gia" element={<PriceListsPage />} />
      <Route path="bao-cao/lich-thanh-toan-hop-dong" element={<ContractSchedulesPage />} />
      <Route path="danh-muc/loai-thue" element={<TaxCodesPage />} />
    </Route>
    {/* [2026-11-15 12:00 AM Nguyễn Văn Thủy] Lý do, Mặt hàng – Tài khoản, Tài khoản ngầm định đã bỏ: về Quy tắc hạch toán (đóng góp) */}
    <Route path="cau-hinh/ly-do" element={<Navigate to="/cau-hinh/quy-tac-hach-toan" replace />} />
    <Route path="cau-hinh/nhom-hach-toan" element={<Navigate to="/cau-hinh/quy-tac-hach-toan" replace />} />
    <Route path="cau-hinh/tai-khoan-ngam-dinh" element={<Navigate to="/cau-hinh/quy-tac-hach-toan" replace />} />
    <Route path="cau-hinh/hinh-thuc-thanh-toan" element={<PaymentMethodsPage />} />
    <Route path="cau-hinh/quy-tac-hach-toan" element={<QuyTacHachToanPage />} />
    <Route path="cau-hinh/khoa-api" element={<ApiKeysPage />} />
    <Route path="tien-ich/add-in" element={<AddInsPage />} />
    <Route path="tien-ich/ung-dung" element={<UngDungPage />} />
    <Route path="ung-dung/:key" element={<AppFramePage />} />
    <Route path="tien-ich/huong-dan" element={<GuidesPage />} />
    <Route path="tien-ich/can-cu" element={<LegalDocsPage />} />
    <Route path="tien-ich/kien-truc" element={<ArchitecturePage />} />
    {ADDIN_ROUTES.map((r) => (
      <Route key={r.path} path={r.path.replace(/^\//, '')} element={r.element} />
    ))}
    {keToanRoutes}
    {quyRoutes}
    {/* [2026-12-15 04:15 AM Võ Hoàng] PHASE-047 S047-34 — Bán hàng, Kho, module cùng vùng giao diện chuẩn .uxc như Mua hàng (S047-31) (đóng góp) */}
    <Route element={<VungChuan />}>
      {banHangRoutes}
      {khoRoutes}
      {sdkRoutes}
    </Route>
    {taiSanRoutes}
    {thueRoutes}
    {muaHangRoutes}
    {apiRoutes}
    {devRoutes}
    <Route path="*" element={<Navigate to="/" replace />} />
  </>
);
