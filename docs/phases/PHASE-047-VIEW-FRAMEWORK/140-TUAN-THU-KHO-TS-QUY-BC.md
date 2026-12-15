# PHASE-047 · 140 — Ma trận tuân thủ: Kho, Tài sản, Quỹ, Báo cáo
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, việc S047-9 (nhân ma trận 60 ra Kho, Tài sản, Quỹ, Báo cáo) trong checklist; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:10 PM Võ Hoàng] PHASE-047 — S047-9 (P6): ma trận bốn phân hệ theo khuôn 60, đo bằng cong-cu/ma-tran-phan-he.mjs trên origin/main a6351f6f (đóng góp) -->

Khuôn và nghĩa trạng thái như [60](60-TUAN-THU-MUA-BAN.md):

| Trạng thái | Nghĩa |
|---|---|
| **Reuse** | đã trỏ lõi |
| **Configure** | dùng bản chung của app, đích lõi đã có; chờ lượt đổi nguồn cung S046-9b…9f |
| **Extend** | còn thành phần chờ VFER |
| **Replace** | màn còn bảng `<table>` thô hoặc hộp thoại tự dựng, phải thay |

Từ 14/12, mảnh của VFER-001…008 đã có trong lõi 0.8.2. "Extend" vì vậy nghĩa là đích đã có ở lõi. App đã ghim 0.8.2 từ 14/12 (PR #1764); việc còn lại là đổi nguồn ở từng màn. <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) -->

**Gộp bốn phân hệ:** 44 tệp màn khác nhau. Replace 7 · Extend 33 · Configure 4 · Reuse 0, tức **tuân thủ đã kiểm 0 %**, giống Bán hàng ở [60](60-TUAN-THU-MUA-BAN.md). Không màn nào tự dựng hộp thoại, trừ phiếu thu / chi.

## 0. Cách đo

```bash
node ../bizcity-platform/tools/i18n-check.mjs measure --repo . --out <measure.json>      # số chữ theo tệp (tuỳ chọn)
node docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/ma-tran-phan-he.mjs kho|tai-san|quy|bao-cao --i18n <measure.json>
```

- **Đường lần:** công cụ đọc mục menu của phân hệ, tìm `<Route>` ở `pages.tsx` và `phan-he/*/routes.tsx`, lần theo import tới tệp màn. Màn tính gồm tệp màn và các tệp con **một tầng** cùng thư mục tính năng (form, hộp thoại của màn).
- **Bảng thô / hộp thoại:** đếm bằng đúng biểu thức và luật `vf-ngoai-le:` của SC-UI-4.
- **Trạng thái:** xếp theo bảng đích ở [20 §1](20-DOI-CHIEU-v0.9.md).
- **Phạm vi Báo cáo:** mọi mục menu có đường `/bao-cao/*`, mỗi đường một lần. Một số màn báo cáo cũng nằm trong menu Kho / Tài sản / Quỹ (vd ACC83 nhập – xuất – tồn) nên xuất hiện ở hai bảng.
- **Số tổng:** tính theo tệp, mỗi tệp một lần.
- **Giới hạn:**
  - Đây là đo theo mẫu chữ, không phải người đã mở từng màn.
  - Không lần vào `components/`.
  - Không phân biệt bảng nhập với bảng chỉ đọc. Phần phân loại ở §5 đếm tay bằng số ô nhập trong từng `<table>`.

## 1. Kho — 22 mục menu → 18 màn

Menu Kho gồm cả màn danh mục hàng hoá (DM10, DM11, DM15, DM16, DM18) và lối vào MH19 của Mua hàng.

| Màn (mã) | Tệp (dòng) | Đang dùng (đích) | Bảng thô / ngoại lệ | Hộp thoại tự dựng | Chữ JSX | Trạng thái |
|---|---|---|---|---|---:|---|
| DM10 | `features/catalog/ProductsPage.tsx` + 5 tệp con (1480) | `CatalogToolbar`, `DataGrid`, `ErrorBox`, `Field`, `Loading`, `Modal`, `NumInput`, `NutNhapExcel`, `PageHeader`, `Pager` → 9b, 9c, 9d, import-sheet, VFER-003 | 2 (ProductFullForm.tsx 1, autoCreate.tsx 1) / 0 | 0 | 244 | Replace |
| ACC49, ACC83, ACC82, KHO06 | `phan-he/kho/inventory/InventoryPages.tsx` + 2 tệp con (1107) | `BangNho`, `BranchSelect`, `CayDonVi`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Modal`, `Money`, `NutNhapExcel`, `PageHeader` → 9b, 9c, 9d, 9e, import-sheet, VFER-002 | 0 / 0 | 0 | 395 | Extend |
| DM16 | `features/catalog/co-cau/CoCauToChucPage.tsx` + 5 tệp con (808) | `BangNho`, `ErrorBox`, `Field`, `Loading`, `Modal`, `NutNhapExcel`, `PageHeader` → 9b, 9d, import-sheet | 0 / 1 | 0 | 222 | Configure |
| DM11 | `features/catalog/NhomHangPage.tsx` + 1 tệp con (711) | `CatalogToolbar`, `DataGrid`, `ErrorBox`, `Field`, `Loading`, `Modal`, `NutNhapExcel`, `PageHeader`, `Pager` → 9b, 9c, 9d, import-sheet, VFER-003 | 0 / 0 | 0 | 120 | Extend |
| KHO01 | `phan-he/kho/chuyen-kho/ChuyenKhoPage.tsx` + 2 tệp con (667) | `BangDong`, `ChonKho`, `ChucNangDong`, `DataGrid`, `ErrorBox`, `Loading`, `NhomThongTin`, `NumInput`, `PageHeader`, `ThanhDanhSach`, `hoiXacNhan`, `thongBao`, `useNutBang` → 9b, 9c, 9d, VFER-002, VFER-003, VFER-005, VFER-007, VFER-008 | 0 / 0 | 0 | 224 | Extend |
| KHO08, KHO09 | `phan-he/kho/phieu/PhieuKhoPage.tsx` (438) | `BangDong`, `BangNho`, `ChonKho`, `ChucNangDong`, `DataGrid`, `ErrorBox`, `KhungXemNhanh`, `Loading`, `NhomThongTin`, `NumInput`, `PageHeader`, `ThanhDanhSach`, `thongBao`, `useCaoBangKeo`, `useNutBang` → 9b, 9c, 9d, VFER-002, VFER-003, VFER-004, VFER-005, VFER-007, VFER-008 | 0 / 0 | 0 | 126 | Extend |
| KHO02 | `phan-he/kho/kiem-ke/KiemKePage.tsx` + 1 tệp con (404) | `BangDong`, `ChonKho`, `ChucNangDong`, `DataGrid`, `ErrorBox`, `Loading`, `NhomThongTin`, `NumInput`, `PageHeader`, `ThanhDanhSach`, `hoiXacNhan`, `useNutBang` → 9b, 9c, 9d, VFER-002, VFER-003, VFER-005, VFER-007, VFER-008 | 1 (BienBanKiemKe.tsx 1) / 0 | 0 | 135 | Replace |
| ACC95 | `phan-he/kho/hanh-trinh/HanhTrinhMatHangPage.tsx` (371) | `BangDong`, `ChucNangDong`, `ErrorBox`, `Loading`, `Money`, `PageHeader` → 9b, VFER-003, VFER-005 | 0 / 0 | 0 | 131 | Extend |
| KHO05 | `features/lots/TonTheoLoPage.tsx` + 1 tệp con (370) | `BangDong`, `BranchSelect`, `DataGrid`, `DateRange`, `ErrorBox`, `FilterLayout`, `Loading`, `Modal`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002, VFER-005 | 0 / 0 | 0 | 148 | Extend |
| HH01 | `phan-he/kho/reports/GoodsReportPages.tsx` + 1 tệp con (330) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 88 | Extend |
| MH19 | `phan-he/mua-hang/ton-max/ChuyenShopPage.tsx` (276) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `ErrorBox`, `FilterLayout`, `Loading`, `Modal`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 62 | Extend |
| DM18 | `features/catalog/WarehouseTypesPage.tsx` (251) | `CatalogToolbar`, `DataGrid`, `ErrorBox`, `Field`, `Loading`, `Modal`, `NutNhapExcel`, `PageHeader` → 9b, 9c, 9d, import-sheet, VFER-003 | 3 / 0 | 0 | 72 | Replace |
| KHO12 | `phan-he/kho/van-hanh/VanHanhKhoPage.tsx` (164) | `ChucNangDong`, `DataGrid`, `ErrorBox`, `Loading`, `PageHeader`, `ThanhDanhSach`, `TheDanhSach`, `useNutBang` → 9b, 9c, VFER-003 | 0 / 0 | 0 | 27 | Extend |
| DM15 | `features/catalog/UnitNamesPage.tsx` (131) | `CatalogToolbar`, `DataGrid`, `ErrorBox`, `Field`, `Loading`, `Modal`, `NutNhapExcel`, `PageHeader` → 9b, 9c, 9d, import-sheet, VFER-003 | 0 / 0 | 0 | 29 | Extend |
| KHO10 | `phan-he/kho/cho-nhap-xuat/ChoNhapXuatPage.tsx` (130) | `ChucNangDong`, `DataGrid`, `ErrorBox`, `Loading`, `PageHeader`, `ThanhDanhSach`, `TheDanhSach`, `useNutBang` → 9b, 9c, VFER-003 | 0 / 0 | 0 | 14 | Extend |
| KHO07 | `phan-he/kho/inventory/DoiChieuKhoSoCaiPage.tsx` (113) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 14 | Extend |
| ACC49A | `phan-he/kho/inventory/CongThucGiaVonPage.tsx` (104) | `BangNho`, `ErrorBox`, `Loading`, `PageHeader` → 9b | 0 / 0 | 0 | 33 | Configure |
| KHO11 | `phan-he/kho/inventory/TonTheoHoaDonPage.tsx` (61) | `BranchSelect`, `DataGrid`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 11 | Extend |

**Gốc Kho:**
- Trạng thái màn: Replace 3 · Extend 13 · Configure 2 · Reuse 0.
- Đo trên 35 tệp: 6 bảng thô (`ProductFullForm` 1, `autoCreate` 1, `WarehouseTypesPage` 3, `BienBanKiemKe` 1), 1 ngoại lệ, 0 hộp thoại tự dựng.
- Chữ: 2 060 chữ JSX, 2 chỗ so bằng chữ, 51 định dạng riêng.

## 2. Tài sản — 16 mục menu → 3 màn

Mười hai màn tài sản dùng chung một tệp `AssetPages.tsx` (1 378 dòng).

| Màn (mã) | Tệp (dòng) | Đang dùng (đích) | Bảng thô / ngoại lệ | Hộp thoại tự dựng | Chữ JSX | Trạng thái |
|---|---|---|---|---|---:|---|
| ACC22, ACC23, ACC27, ACC28, ACC30, ACC31, ACC32, ACC33, ACC35, ACC29, ACC42, ACC85 | `phan-he/tai-san/assets/AssetPages.tsx` + 1 tệp con (1599) | `BranchSelect`, `CatalogToolbar`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Modal`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002, VFER-003 | 11 (AssetPages.tsx 9, AssetPosting.tsx 2) / 0 | 0 | 574 | Replace |
| ACC86 | `phan-he/ke-toan/reports/AccountLedgerPage.tsx` + 1 tệp con (545) | `BangNho`, `BranchCheckList`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader`, `SideKy` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 179 | Extend |
| TS01 | `phan-he/tai-san/assets/AssetPosting.tsx` (221) | `DataGrid`, `ErrorBox`, `Field`, `Loading`, `Modal`, `PageHeader` → 9b, 9c, 9d | 2 / 0 | 0 | 64 | Replace |

**Gốc Tài sản:**
- Trạng thái màn: Replace 2 · Extend 1 · Configure 0 · Reuse 0.
- Đo trên 4 tệp: 11 bảng thô (`AssetPages` 9, `AssetPosting` 2), 0 hộp thoại tự dựng.
- Chữ: 753 chữ JSX, 4 định dạng riêng.
- `AssetPages.tsx` và `AssetPosting.tsx` đang nằm trong phạm vi dòng giữ chỗ **UXMH** (Nguyễn Văn Thủy). PHASE-047 không sửa hai tệp này cho tới khi dòng đó nhả.

## 3. Quỹ — 16 mục menu → 9 màn

| Màn (mã) | Tệp (dòng) | Đang dùng (đích) | Bảng thô / ngoại lệ | Hộp thoại tự dựng | Chữ JSX | Trạng thái |
|---|---|---|---|---|---:|---|
| ACC51, ACC54 | `features/vouchers/CashVouchersPage.tsx` + 5 tệp con (2054) | `Field`, `KpiTien`, `Modal`, `NutMenu`, `NutNhapExcel`, `VoucherListPage`, `VoucherModal` → 9b, 9c, 9d, 9f, import-sheet, VFER-003 | 6 (VoucherForm.tsx 2, CashVoucherForm.tsx 2, ManualVoucherForm.tsx 2) / 0 | 2 (CashVoucherForm.tsx) | 284 | Replace |
| ACC72, ACC73 | `phan-he/ke-toan/reports/JournalsPages.tsx` + 2 tệp con (787) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 286 | Extend |
| ACC55, ACC56, ACC76 | `phan-he/ke-toan/reports/AccountLedgerPage.tsx` + 1 tệp con (545) | `BangNho`, `BranchCheckList`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader`, `SideKy` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 179 | Extend |
| Q2 | `features/documents/CashTransfersPage.tsx` + 2 tệp con (492) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 116 | Extend |
| ACC80 | `phan-he/ke-toan/reports/SummaryPages.tsx` + 1 tệp con (365) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 65 | Extend |
| ACC51, ACC52, ACC53, ACC54 | `features/vouchers/VouchersPage.tsx` + 1 tệp con (255) | `KpiTien`, `NutNhapExcel`, `VoucherListPage` → 9b, 9c, import-sheet | 0 / 0 | 0 | 11 | Configure |
| ACC96, ACC97 | `phan-he/quy/reports/TienGuiPages.tsx` (186) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 40 | Extend |
| ACC98 | `phan-he/quy/reports/DongTienPage.tsx` (117) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 4 | Extend |
| ACC51, ACC54, ACC52, ACC53 | `features/vouchers/TienTuChungTu.tsx` (78) | `BranchSelect`, `DataGrid`, `DateRange`, `ErrorBox`, `Loading` → 9c, 9e, VFER-002 | 0 / 0 | 0 | 11 | Extend |

**Gốc Quỹ:**
- Trạng thái màn: Replace 1 · Extend 7 · Configure 1 · Reuse 0.
- Đo trên 19 tệp: 6 bảng thô (`VoucherForm` 2, `CashVoucherForm` 2, `ManualVoucherForm` 2), 2 dòng hộp thoại tự dựng (`CashVoucherForm`, một trong 4 hộp thoại tự dựng còn lại của SC-UI-4).
- Chữ: 923 chữ JSX, 1 chỗ so bằng chữ, 3 định dạng riêng.
- **Bảy màn Extend chỉ còn chờ đúng VFER-002** (`BranchSelect` → `ScopeSelector`).

## 4. Báo cáo — 48 mục menu `/bao-cao/*` → 22 màn

| Màn (mã) | Tệp (dòng) | Đang dùng (đích) | Bảng thô / ngoại lệ | Hộp thoại tự dựng | Chữ JSX | Trạng thái |
|---|---|---|---|---|---:|---|
| ACC27, ACC29, ACC42, ACC85 | `phan-he/tai-san/assets/AssetPages.tsx` + 1 tệp con (1599) | `BranchSelect`, `CatalogToolbar`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Modal`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002, VFER-003 | 11 (AssetPages.tsx 9, AssetPosting.tsx 2) / 0 | 0 | 574 | Replace |
| ACC83, ACC82 | `phan-he/kho/inventory/InventoryPages.tsx` + 2 tệp con (1107) | `BangNho`, `BranchSelect`, `CayDonVi`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Modal`, `Money`, `NutNhapExcel`, `PageHeader` → 9b, 9c, 9d, 9e, import-sheet, VFER-002 | 0 / 0 | 0 | 395 | Extend |
| ACC13, ACC60, ACC77 | `phan-he/ke-toan/reports/JournalsPages.tsx` + 2 tệp con (787) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 286 | Extend |
| ACC93, ACC44, ACC70, ACC71 | `phan-he/ke-toan/reports/ControlPages.tsx` + 2 tệp con (724) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 1 | 0 | 239 | Extend |
| ACC47, ACC90, ACC69 | `phan-he/ke-toan/reports/DimensionReportPages.tsx` + 2 tệp con (616) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 161 | Extend |
| B09, B01D | `phan-he/thue/statements/StatementPages.tsx` + 1 tệp con (572) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Modal`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 6 (StatementPages.tsx 6) / 3 | 0 | 153 | Replace |
| ACC87, ACC86 | `phan-he/ke-toan/reports/AccountLedgerPage.tsx` + 1 tệp con (545) | `BangNho`, `BranchCheckList`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader`, `SideKy` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 179 | Extend |
| ACC40, ACC40A, ACC81, ACC62 | `phan-he/ke-toan/reports/ChiTietCongNoPage.tsx` + 2 tệp con (456) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 88 | Extend |
| ACC39 | `phan-he/ke-toan/reports/DebtByTermPage.tsx` + 2 tệp con (438) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 114 | Extend |
| ACC88, ACC12 | `phan-he/ke-toan/reports/SoChiTietTaiKhoanPage.tsx` + 1 tệp con (431) | `BangNho`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 98 | Extend |
| ACC89 | `phan-he/ke-toan/reports/JournalPage.tsx` + 2 tệp con (372) | `BangNho`, `BranchCheckList`, `BranchSelect`, `DataGrid`, `DateRange`, `Drawer`, `Empty`, `ErrorBox`, `Field`, `FilterLayout`, `Loading`, `Money`, `PageHeader`, `SideKy` → 9b, 9c, 9d, 9e, VFER-002 | 0 / 0 | 0 | 102 | Extend |
| ACC95 | `phan-he/kho/hanh-trinh/HanhTrinhMatHangPage.tsx` (371) | `BangDong`, `ChucNangDong`, `ErrorBox`, `Loading`, `Money`, `PageHeader` → 9b, VFER-003, VFER-005 | 0 / 0 | 0 | 131 | Extend |
| ACC63 | `phan-he/ke-toan/reports/SummaryPages.tsx` + 1 tệp con (365) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 65 | Extend |
| KQ01, HH01 | `phan-he/kho/reports/GoodsReportPages.tsx` + 1 tệp con (330) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 88 | Extend |
| ACC48, ACC68 | `phan-he/ke-toan/reports/DebtPages.tsx` + 1 tệp con (313) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 87 | Extend |
| ACC8 | `phan-he/ke-toan/reports/BalanceSheetPage.tsx` + 1 tệp con (232) | `BangNho`, `BranchSelect`, `DateRange`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9e, VFER-002 | 0 / 1 | 0 | 64 | Extend |
| ACC38, ACC38A, ACC38B, ACC61 | `phan-he/ke-toan/reports/PartnerBalancesPage.tsx` + 2 tệp con (231) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 39 | Extend |
| ACC9N, ACC10N, ACC83N | `phan-he/ke-toan/reports/NhieuChiNhanhPages.tsx` (207) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 22 | Extend |
| ACC10 | `phan-he/ke-toan/reports/TrialBalancePage.tsx` + 1 tệp con (196) | `BranchSelect`, `DataGrid`, `DateRange`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 61 | Extend |
| ACC9 | `phan-he/ke-toan/reports/IncomeStatementPage.tsx` + 1 tệp con (182) | `BranchSelect`, `DateRange`, `ErrorBox`, `FilterLayout`, `Loading`, `Money`, `PageHeader` → 9b, 9e, VFER-002 | 0 / 1 | 0 | 41 | Extend |
| HD01 | `features/catalog/ContractSchedulesPage.tsx` (159) | `DataGrid`, `Empty`, `ErrorBox`, `Field`, `Loading`, `Modal`, `Money`, `PageHeader` → 9b, 9c, 9d | 0 / 0 | 0 | 48 | Configure |
| ACC67, ACC67A, ACC67B | `phan-he/ke-toan/reports/AgingDuePage.tsx` + 1 tệp con (136) | `BranchSelect`, `DataGrid`, `Empty`, `ErrorBox`, `FilterLayout`, `Loading`, `PageHeader` → 9b, 9c, 9e, VFER-002 | 0 / 0 | 0 | 15 | Extend |

**Gốc Báo cáo:**
- Trạng thái màn: Replace 2 · Extend 19 · Configure 1 · Reuse 0.
- Đo trên 40 tệp: 17 bảng thô (`StatementPages` 6, phần còn lại ở `AssetPages` / `AssetPosting` của Tài sản), 6 ngoại lệ (mẫu báo cáo theo chế độ kế toán), 0 hộp thoại tự dựng.
- Chữ: 2 489 chữ JSX, 4 chỗ so bằng chữ, 31 định dạng riêng.
- **18 trên 19 màn Extend chỉ còn chờ VFER-002.** Báo cáo đã đi gần đủ khung chung: `PageHeader` + `FilterLayout` + `DataGrid` / `BangNho` + trạng thái tải / lỗi.

## 5. Bảng thô theo loại (đếm tay số ô nhập trong từng `<table>`)

| Tệp | Bảng thô | Bảng nhập | Bảng chỉ đọc | Chỗ giữ |
|---|---:|---:|---:|---|
| `features/vouchers/VoucherForm.tsx` | 2 | 2 | 0 | — |
| `features/vouchers/CashVoucherForm.tsx` | 2 | 2 | 0 | — |
| `features/vouchers/ManualVoucherForm.tsx` | 2 | 2 | 0 | — |
| `phan-he/kho/kiem-ke/BienBanKiemKe.tsx` | 1 | 1 | 0 | — |
| `features/catalog/autoCreate.tsx` | 1 | 1 | 0 | — |
| `features/catalog/ProductFullForm.tsx` | 1 | 1 | 0 | NT-DM-021, NT-DM-024 |
| `phan-he/tai-san/assets/AssetPosting.tsx` | 2 | 1 | 1 | UXMH |
| `phan-he/tai-san/assets/AssetPages.tsx` | 9 | 3 | 6 | UXMH |
| `features/catalog/WarehouseTypesPage.tsx` | 3 | 1 | 2 | — |
| `phan-he/thue/statements/StatementPages.tsx` | 6 | 1 | 5 | — |

**Cập nhật 14/12 (S047-29):** 7 bảng chỉ đọc của `WarehouseTypesPage` và `StatementPages` đã sang bảng chung; hai tệp còn mỗi tệp một bảng nhập. <!-- [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 (đóng góp) -->

Bảng nhập chờ lưới dòng `LineGrid` của lõi (VFER-005, đã có ở 0.8.2). Bảng chỉ đọc chưa nằm trong chỗ người khác giữ (`WarehouseTypesPage` 2, `StatementPages` 5) làm được ngay. Hai tệp này không thuộc S047-16, vì trong cùng tệp còn bảng nhập.

## 6. Đường tới 100 % (cả bốn phân hệ)

1. ~~Nâng ghim lõi 0.8.2~~ (xong, #1764). Thay `BranchSelect` / `BranchCheckList` / `ChonKho` bằng `ScopeSelector` (VFER-002). **Cập nhật S047-30:** `ScopeSelector` đã nối (`ChonPhamVi` ở cửa khung, làm thử ở `TienTuChungTu`), nhưng hộp bật của nó bị bảng lọc trái (`.rp-panel`) cắt. Phần lớn 25 tệp dưới đây đặt bộ lọc chi nhánh trong bảng lọc đó, nên chỉ thay được sau ứng viên VFER-025 ([130 §5](130-DOI-CHIEU-LOI-DOD.md)); chỗ đặt trên thanh công cụ thay được ngay. <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) -->
   Bước này một mình chuyển **25 tệp màn** Extend sang Configure (đếm theo phân hệ: Báo cáo 18, Quỹ 7, Kho 5, Tài sản 1; một số màn có mặt ở nhiều phân hệ). Đây là đòn bẩy lớn nhất.
2. **Lượt đổi nguồn cung S046-9b…9e** (`PageHeader`, `DataGrid`, `Modal` / `Field`, `FilterLayout`): Configure → Reuse.
3. **Kho:** thanh công cụ và thao tác dòng (`ThanhDanhSach`, `ChucNangDong`, `CatalogToolbar` → VFER-003, 10 màn); phiếu kho, chuyển kho, kiểm kê sang `LineGrid` (VFER-005), hộp hỏi (VFER-007), đầu phiếu (VFER-008).
4. **Bảng thô:** chỉ đọc (7 bảng không vướng chỗ giữ) làm ngay; bảng nhập sau bước 1; `AssetPages` / `AssetPosting` / `ProductFullForm` sau khi dòng giữ chỗ của người khác nhả.
5. **Quỹ:** phiếu thu / chi (`CashVoucherForm`) bỏ hộp thoại tự dựng, sang `DialogHost` (VFER-007, lượt 9f).

## 7. Đa ngôn ngữ

| Tiêu chí | Kho | Tài sản | Quỹ | Báo cáo |
|---|---|---|---|---|
| Chữ qua `t()` | ☐ 0 / 2 060 | ☐ 0 / 753 | ☐ 0 / 923 | ☐ 0 / 2 489 |
| So bằng mã, không bằng chữ | ☐ còn 2 | ✔ 0 | ☐ còn 1 | ☐ còn 4 |
| Formatter chung | ☐ còn 51 | ☐ còn 4 | ☐ còn 3 | ☐ còn 31 |
| Bốn trạng thái hai ngôn ngữ | ☐ | ☐ | ☐ | ☐ |
| Cùng bút toán, quyền, nhật ký ở `vi` / `en` | ☐ | ☐ | ☐ | ☐ |

Số đo theo tệp màn và tệp con một tầng, trên `a6351f6f`. Một tệp dùng chung (vd `AccountLedgerPage`) được tính ở mọi phân hệ có màn của nó, nên cộng bốn cột lại sẽ lớn hơn tổng thật.
