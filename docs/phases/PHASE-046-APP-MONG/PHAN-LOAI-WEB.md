# PHASE-046 — phân loại web (`apps/web/src` + `packages/ui-kit`)
<!-- [2026-12-06 10:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — bảng đo của agent chỉ đọc, lane R kiểm tận nơi phần ghi ở README §Đã kiểm -->

> Ký hiệu nhóm: N nghiệp vụ · L lõi đã có · C chung, chuyển lên open-silk · T trộn, tách đôi · G keo. `?` = chưa chắc, kiểm lại khi làm. [README](README.md)


Phạm vi apps/web/src 39 777 dòng + packages/ui-kit 1 014 = 40 791.
| Nhóm | Dòng | % |
|---|---|---|
| N | 15 809 | 38,8 |
| T | 6 939 | 17,0 |
| L (thay ngay) | 246 | 0,6 |
| L? (chờ API server) | 2 664 | 6,5 |
| C | 13 540 | 33,2 |
| G | 1 593 | 3,9 |
Mã chết 314 dòng: components/BlockedHint.tsx (56), ExcelImport.tsx (175), ChonNhieuTaiKhoan.tsx (83) — 0 nơi import.

Hai sự thật nền: app CHƯA phụ thuộc @bizcity/web-shell (apps/web/package.json chỉ có module-sdk). @ketoan/contracts = packages/accounting-contracts, `export * from '@bizcity/contracts'`.

N lớn: features/vouchers 2814, features/documents (trừ T) 2099, catalog kế toán 2406 (Accounts, BankAccounts, TaxCodes, Dimensions, hop-dong, PriceLists…), features/system kế toán 1399 (AccountingProfile HT07, ViecHomNay…), components/phieu-hang 1665 (claim NT-BH-079 Võ Hoàng), lib/nhapExcelDanhMuc 802, features/posting 931, features/ledger 564, lib/tradeDocs 278 (claim NT-BH-045/046/047), PostingGate 138, print/forms 320, voucher/ 419, ConformancePage+conformance 332 (claim S020-25 nghi treo).

T (tách đôi) 6 939: components/ui.tsx 295 (232 nơi dùng; giữ VoucherFrame ở app), pickers.tsx 518 (83; AccountPicker ở app), useKiemLoi 84, print/blocks 166, lib/nhapExcel 801 (claim NT-DM-021), layout/AppLayout 198, UserMenu 60, access/UsersPage 85 (ROLE_LABELS app cấp), catalog Partners+DoiTuongChaCon 959 (↔ catalog PartnerScreen), Products+ProductFullForm+DvtGiaBan+… 1609 (↔ ItemScreen, uom), WarehousesPage 213, BranchesPage 223 (?), SoChungTuPage 229 (↔ core.document.list), HanhTrinhChungTu 156, CatalogRules/CongCuGiamSat/PrintProfile 433, launcher/TongQuanPage 256 (↔ DashboardScreen), flow/DefaultDataPages 212, features/policy 442.

L thay ngay 246: PhienBanLoi 15 → web-shell footer.tsx OpenSilkFooter; BlockedHint (chết) → ui-kit.tsx Locked; ExcelImport (chết) → import-sheet ImportSheet.
L? 2 664 (cần đổi API server trước): NhapExcelWizard 304 → ImportSheet; KpiCards 40 → dashboard KpiCard; layout/ThongBao 42 → notify-bell NotificationBell (core.notify.mine); ConfigCenter+ConfigChangeForm 352 → settings-screen SettingsScreen (core.settings.values); phan-he/dev/tra-ma 264 → inspector-bar InspectorBar (core.inspect.trace); catalog/co-cau 991 → organization OrgUnitScreen (mô hình khác); NhomHang+GroupTree+nhomChaCon 495 → category CategoryScreen; UnitNames 176 → uom.

C 13 540 (đích WS = @bizcity/web-shell; UI = gói UI mới / hợp nhất @bizcity/ui-kit):
DataGrid 673 (107 nơi), ReportPanel 581 (57), filters+… 467 (92), BoThamSo 128, PageHeader 65 (154), HelpDrawer 77, print hạ tầng 547 (index 76), MaTraCuu/KhayMatKetNoi/LoiManHinh/ChiTietLoi/RemedyView 351, WhyPanel/KetQuaKiem/kiemLoi/SuaNhanhLoi/QuyTacDanhMuc/ThungRac/CatalogToolbar 776, cây đơn vị 686, FormBlocks… 234, dinh-kem 157, quy-trinh 132, lib/api.ts 158 (302 nơi; lõi có action-client createHttpCall), lib/auth.tsx 129 (93), lib/format.ts 133 (129), docso 44, maTraCuu… 120, excelChuan/danExcel 218, colResize/gridNav/tableNav 218, banMoi/giaoDien/… 336 (manHinh 29), workBranch/orgUnits/cayDonVi 250, layout khung (TabWorkspace, WindowDock, SideNav, MenuSearch, …) 1235, rail 243, LoginPage 92, ApiKeys+ChangePassword 126, launcher (trừ TongQuan) 594, ung-dung 287, HuongDanPage 240, system quản trị chung 1048, HT10 boards 851 (nên bỏ hoặc sang công cụ dev open-silk), phan-he/dev bàn điều tra 957, phan-he/api 313, addins/spreadsheet-ai 60, packages/ui-kit 1014 (64 tệp module dùng provideUiKit).

G 1 593: layout menu/menu-gon/ten-man… 649, useViec 59, App/main/pages/printCatalog 393, phan-he index/manifest 128, dev+api menu/routes 166, uiKitHost/sourceDoc/phanRieng 113, addins/registry + help 82, DocumentSectionLayout 3.

5 bước giá trị nhất: (1) gói UI lên open-silk (ui.tsx chung, PageHeader, DataGrid, filters, ReportPanel, BoThamSo, locChuan ≈2,5k; provideUiKit đã có, 64 tệp module chỉ đổi nguồn cung; tách VoucherFrame trước); (2) lớp client lên web-shell (api.ts, auth.tsx, format.ts, maTraCuu/ketNoi/…; hợp nhất createHttpCall); (3) thay thay vì dời (xoá 314 mã chết, PhienBanLoi→OpenSilkFooter, sau đổi API: ThongBao, ConfigCenter, TraMa, NhapExcelWizard) ≈1,6k; (4) khung app lên web-shell (AppLayout sau tách, TabWorkspace, WindowDock, SideNav, MenuSearch, rail, LoginPage, launcher ≈2,4k); (5) trang danh mục T theo @bizcity/catalog (Partners, Products, Warehouses, Branches ≈3k) qua khe partner.detail.tab / product.detail.tab.

Điểm chặn: app chưa dùng web-shell; khác cách làm (web-shell gọi action-id `Call`/`defineScreen`, peer chỉ React, không bundler — ADR-0005; app REST + react-query + react-router + lucide + marked + xlsx/exceljs) ⇒ gói UI mới cho phép các peer này hoặc viết lại; giao diện (.btn/.modal, styles 3 037 + CSS cạnh component 2 112 vs token bz-*, cổng kiem-css; lõi bắt t() vi/en, app viết cứng tiếng Việt); hợp đồng ở app (ROLES/ROLE_LABELS chief_accountant, print-profile, print-templates trong accounting-contracts); phụ thuộc ngược phải gỡ (PageHeader→features/flow+ten-man; PrintHost→TenantPage+phieu-hang/ChonKho; useKiemLoi→QuyTacHachToanPage; PostingGate→system/conformance; AppLayout→TenantPage, CongTyMau, ChiNhanhLamViec; ReportPanel↔filters vòng); mô hình dữ liệu lệch (co-cau/org-units/unit-names vs catalog/organization); trùng tên gói @bizcity/ui-kit (app) vs web-shell ui-kit.tsx tự nhận kế nhiệm — chủ dự án chốt; claim đang làm: NT-BH-079, NT-BH-045/046/047, NT-DM-021, S020-25; đổi nhiều từ 22/11 (pickers 7, nhapExcel 7, ui.tsx 5, DataGrid/PageHeader/NhapExcelWizard 4); lõi lẫn từ vựng kế toán: web-shell trust-model.ts `AccountingApplicability`, module-sdk WEB_SLOTS `'ledger.drilldown.source'`. Chưa kiểm: BranchesPage; backend đã gắn core.settings/notify/inspect/catalog actions chưa (quyết định L? → L).
