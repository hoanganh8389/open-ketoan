# PHASE-047 · 60 — Ma trận tuân thủ: Mua hàng (mẫu) và Bán hàng (100 %)
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: ma trận gốc Mua hàng / Bán hàng, đọc import từng màn trên origin/main 9b20a897 (đóng góp) -->

Trạng thái ô: **Reuse** (đã dùng bản chung đúng đích) · **Configure** (dùng bản chung của app, đích lõi đã có — chờ đổi nguồn cung) · **Extend** (cần VFER) · **Replace** (bản tự dựng ở màn, phải thay) · **Exception** (ngoại lệ đã duyệt). "Bản chung của app" = `apps/web/src/components/*` — tính là dùng chung *trong app*, chưa phải tuân thủ View Framework cho tới khi trỏ lõi.

## 1. Mua hàng — `apps/web/src/phan-he/mua-hang` (không có `modules/mua-hang/web`)

109 tệp `.tsx`; proxy: 107 màn, 32 màn không bản trùng; 74 tệp / 149 thẻ `<table>` thô; 4 tệp tự dựng hộp thoại.

### 1a. MH01 danh sách chứng từ — `chung-tu/ChungTuPage.tsx` (748 dòng)

| Khối (ảnh tham chiếu) | Đang dùng | Đích | Trạng thái |
|---|---|---|---|
| Bộ chọn chi nhánh (Cây / Danh sách / Kho) | `BranchSelect` (`components/filters.tsx`), `ChonNhomHang` (`CayNhomHang`) | VFER-002 | Extend |
| Ngày / khung lọc | `DateRange` (`filters.tsx`), `FilterLayout` (`ReportPanel.tsx`), `useBoLoc` (`khung/LocGon.tsx`) | `filter-kit` | Configure (9e) |
| Thanh công cụ / nút Thêm | `ThanhDanhSach`, `TheDanhSach` (`khung/ThanhDanhSach.tsx`), `NutTao`, `PrintButton` | VFER-003 | Extend |
| Lưới + lọc cột + dòng tổng | `DataGrid` (`components/DataGrid.tsx`) | `data-grid` + VFER-001 | Configure (9c) + Extend |
| Thao tác dòng | `ChucNangDong` (`khung/NutMenu.tsx`), `useNutBang` (`khung/HopThoaiChung.tsx`) | VFER-003 | Extend |
| Xác nhận / thông báo | `hoiXacNhan`, `thongBao` (`khung/HopXacNhan.tsx`) | VFER-007 → `Confirm` | Extend |
| Xem nhanh + chia khung | `KhungXemNhanh`, `useCaoBangKeo` (`BangXemNhanh.tsx`) | VFER-004 | Extend |
| Trạng thái tải / lỗi | `Loading`, `ErrorBox` (`components/ui.tsx` → lõi) | `ui-kit` | Reuse ✅ |
| Tiêu đề màn | `PageHeader` | `ui-kit` `PageHeader` | Configure (9b) |
| `<table>` thô | ~~2 thẻ~~ → `BangNho` (#1710, 14/12), dòng tổng giữ tổng của chứng từ | `BangNho` (`@/components/khung`) | Reuse (app) ✅ |

### 1b. Phiếu mua — `chung-tu/PhieuMuaForm.tsx` (3 280 dòng)

| Khối | Đang dùng | Đích | Trạng thái |
|---|---|---|---|
| Khung cửa sổ phiếu | tự dựng `role="dialog"` ở dòng 1626 + `useDockWindow` | `dock-kit` `WindowDock` / VFER-007 | Replace |
| Đầu phiếu / nhóm thông tin | `NhomThongTin` (`khung/DauPhieu.tsx`) | VFER-008 | Extend |
| NCC / hàng / tài khoản / kho | `PartnerPicker`, `ItemPicker`, `ListPicker`, `AccountPicker` (`pickers.tsx`), `ChonKho`, `ChonNhieuKho`, `ChonNhieuChiNhanh` (`phieu-hang/*`), `BranchPicker` | `picker-kit`; `AccountPicker` ở lại (C); chi nhánh / kho VFER-002 | Configure + Extend |
| Lưới dòng hàng / chi phí / hoá đơn | ~~22~~ **19** `<table>` thô (14/12, #1710: phân bổ, bỏ ghi sổ, điều chỉnh → `BangNho`); còn bảng hạch toán (rowSpan) và lưới có ô nhập | VFER-005 ([#704](https://github.com/hoanganh8389/open-silk/issues/704)) | Replace (một phần) |
| Ô số / hộp nhập | `Modal`, `NumInput` (`ui.tsx`) | `form-kit` | Configure (9d) |
| Ngăn trượt | `NganTruot` | `ui-kit` `Sheet` | Configure |
| Kiểm lỗi | `useKiemLoi` + bản đồ lỗi | VFER-008 (tóm tắt lỗi) | Extend |
| Thêm danh mục nhanh | `ThemDanhMucNhanh`, `ThemKhoNhanh`, `ThemBoPhanNhanh` | action của chủ danh mục (R-REV-17 §3) | Configure |
| Menu | `NutMenu` (`components/NutMenu.tsx` — bản thứ hai) | VFER-003 | Replace (CLEAN) |
| Tiêu đề màn | không dùng `PageHeader` | `ui-kit` `PageHeader` | Replace |

**Đã gỡ chặn (14/12):** Võ Hoàng quyết chuyển `ChungTuPage.tsx`, `PhieuMuaForm.tsx` từ dòng UXMH sang S047-4 (#1705). Ghi chú cũ: cả hai tệp từng trong phạm vi dòng giữ chỗ **UXMH** và **TACHZ** (Nguyễn Văn Thủy) ở `docs/phases/CLAIMS.md`. PHASE-047 không sửa hai tệp này cho tới khi dòng đó nhả; việc tách phiếu mua thành mẫu (S047-4) sẽ thoả thuận với người giữ.

## 2. Bán hàng

Phạm vi đề xuất (Q047-4): `apps/web/src/phan-he/ban-hang` + `modules/phieu-ban/web`. Máy bán (`modules/pos/web`, 32 tệp) là giao diện riêng cho quầy, đo riêng.

| Màn | Tệp (dòng) | Đang dùng | `<table>` thô | Trạng thái |
|---|---|---|---:|---|
| BH tổng hợp / chi tiết / thanh toán / thu tiền | `sales/SalesSummaryPage.tsx` (172), `SalesDetailPage.tsx` (122), `SalesPaymentsPage.tsx` (84), `SalesReceiptsPage.tsx` (75) | `PageHeader`, `FilterLayout`, `BranchSelect`, `DateRange`, `DataGrid`, `Loading`/`ErrorBox`/`Empty`/`Money`, `KindSelect`/`ScopeSelect` (`salesFilters.tsx`), `PrintButton` | 0 | Configure (9b, 9c, 9d, 9e) — không có bản tự dựng |
| Chứng từ bán BH10 / trả lại | `phieu-ban/PhieuBanPages.tsx` (45) → `components/phieu-hang/PhieuHangPage` | khung phiếu hàng dùng chung của app | (trong `phieu-hang/**`) | Extend (VFER-005, VFER-008); khung phiếu là nghiệp vụ chứng từ — phần ở lại app chốt khi làm VFER-008 |
| Biểu đồ bán hàng | `bieu-do/BieuDoBanHangPage.tsx` (137), `bieu-do/the.tsx` (276) | `components/bieu-do/**` | 2 | Configure (biểu đồ ở lại app); `the.tsx` Replace 2 bảng |
| Quy trình bán | `quy-trinh/QuyTrinhBanHang.tsx` (133) | `quy-trinh/LuongChiTiet` | 0 | DEFER (Tracking — chưa đủ hai app) |
| Đơn đặt hàng | `modules/phieu-ban/web/screens/DonDatHangPage.tsx` (217) | `@ketoan/ui-kit` | 1 | Replace 1 bảng |
| Soạn đơn | `modules/phieu-ban/web/screens/OrderEditor.tsx` (456) | `@ketoan/ui-kit` (`Modal`, `Field`, `DocSheet`, `ItemPicker`, `BranchPicker`, `NgayInput`) | 3 | Replace 3 bảng (VFER-005) |
| Lập chuyển kho | `modules/phieu-ban/web/screens/LapChuyenKhoDialog.tsx` (156) | `@ketoan/ui-kit` (`Modal`, `Field`) | 2 | Replace 2 bảng |

**Gốc Bán hàng:** 11 màn; 0 màn trỏ thẳng lõi (**tuân thủ đã kiểm 0 %**); 0 hộp thoại tự dựng; 8 thẻ `<table>` thô ở 4 tệp màn (thêm 1 thẻ trong chuỗi in của `modules/phieu-ban/web/lib.ts` — công cụ đo đếm, ma trận không tính); module `phieu-ban` đã đi đúng mặt tiền `@ketoan/ui-kit` ⇒ khi S046-9g trỏ `provideUiKit` sang lõi, ba màn module đổi nguồn cung mà không sửa tệp.

**Đường tới 100 %:** (1) 9b–9e đổi nguồn cung → bốn màn `sales/*` thành Reuse; (2) thay 8 bảng thô bằng `DataGrid` hoặc lưới dòng (VFER-005); (3) 9g → ba màn `phieu-ban` thành Reuse; (4) VFER-008 cho khung phiếu BH10; (5) sau đó mới đề xuất phép kiểm chặn cho thư mục Bán hàng (Q047-5).

<!-- [2026-12-14 02:19 PM Võ Hoàng] PHASE-047 — cập nhật ma trận sau S047-4 lát 1 và S047-5 (đóng góp) -->
**Cập nhật 14/12:** Bán hàng — `modules/phieu-ban/web` hết nợ `table` của SC-UI-4 (#1697; lưới dòng soạn đơn ghi `vf-ngoai-le:` chờ VFER-005). Mua hàng — MH01 hết bảng thô; phiếu mua còn 19 (#1710).

## 3. Đa ngôn ngữ
<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: ma trận i18n Mua / Bán -->

| Tiêu chí | Mua hàng | Bán hàng |
|---|---|---|
| Chữ qua `t()` | ☐ 0 / 6 584 | ☐ 0 / 501 |
| So bằng mã, không bằng chữ | ☐ còn 27 | ☐ còn 1 |
| Formatter chung | ☐ còn 297 | ☐ còn 14 |
| Bốn trạng thái hai ngôn ngữ | ☐ | ☐ |
| Cùng bút toán, quyền, nhật ký ở `vi` / `en` | ☐ chưa có phép thử | ☐ chưa có phép thử |
| Người có nghề soát bản `en` | ☐ | ☐ |

Bán hàng **không** được ghi "tuân thủ 100 %" khi bảng này còn ô ☐.
