# PHASE-047 · 10 — Kiểm toán nguồn giao diện (P0)
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: kiểm kê component, hợp đồng, bản trùng, ranh giới module, test; đo trên origin/main 9b20a897 + web-shell 0.8.0 đã cài (đóng góp) -->

**Đo trên:** open-ketoan `origin/main` `9b20a897`; `node_modules/@bizcity/web-shell` **0.8.0** (bản ghim ở `package.json` gốc); open-silk `origin/main` (web-shell 0.8.1) chỉ để tham chiếu.
**Cách đo:** `git ls-files` + `grep` (đếm tệp import, số dòng `wc -l`), đọc tay các tệp chính; công cụ [`do-view-framework.mjs`](../../../scripts/view-framework/do-view-framework.mjs) cho số proxy. Số nào không đo được ghi UNKNOWN.

Ký hiệu trạng thái (theo đề bài): EXISTING · PARTIAL · DUPLICATE · LOCAL · MISSING · DEPRECATED · NEEDS_REFACTOR · VERIFIED (đã đọc tận nơi).

## 1. Ba lớp giao diện đang có

| Lớp | Ở đâu | Vai trò | Ghi chú |
|---|---|---|---|
| Lõi — `@bizcity/web-shell` 0.8.0 | open-silk `packages/web-shell`; cài ở `node_modules/@bizcity/web-shell/src` | View Framework chuẩn của hệ sinh thái: React là peer duy nhất, chữ qua `t()`, CSS token `bz-*` (ADR-0005 của lõi) | 54 tệp test (`node --test`), 32 tệp có kiểm aria |
| Mặt tiền module — `@ketoan/ui-kit` | `packages/ui-kit/src/index.tsx` (157 dòng) | hợp đồng chữ ký cho `modules/*/web`; bản thật do app cấp lúc khởi động qua `provideUiKit` | nhà cung: `apps/web/src/lib/uiKitHost.ts` (`installUiKit`, gọi ở `apps/web/src/main.tsx`) |
| Bản của app | `apps/web/src/components/**` (96 tệp), `apps/web/src/layout/**` (29 tệp) | bản đang chạy thật cho 401 màn | phần lớn đã có bản sao ở lõi (Q-UI-1…5) |

## 2. Thành phần lõi đã có (web-shell 0.8.0, VERIFIED bằng danh sách export)

| Đường con | Dòng | Export chính |
|---|---|---|
| `ui-kit` | 439 | `Btn`, `Badge`, `Chip`, `Search`, `Tabs`, `Card`, `Pager`, `State`, `Loading`, `ErrorBox`, `Empty`, `PageHeader`, `Toast`, `Sheet`, `Confirm`, `useSheetBehavior`, `focusFirstField`, `lockScroll`, `UiKitStyles` |
| `form-kit` | 366 | `Modal`, `Field`, `NumInput`, `VoucherFrame`, `useViewAgain`, `openNextInEdit`, `HelpMark`, `WarnMark` |
| `data-grid` + `grid-model` | 530 + 561 | `DataGrid`, `ValuePicker`, `Money`; `Column`, `ColType`, `applyView`, `groupRows`, `columnSum`, `loadPrefs`/`savePrefs`, `exportSheet`, `cellToCoreFilters`/`coreFiltersToCell` |
| `filter-kit` | 372 | `FilterLayout`, `CollapsibleFilter`, `DateRange`, `DateInput`, `TimeInput`, `DateTimeInput`, `useFilterPanel`, `applyDrafts` |
| `picker-kit` | 324 | `CodePicker`, `ListPicker` |
| `nav-kit` | 440 | `AppFrame`, `SideNav`, `MenuSearch`, `MobileNav`, `menuFromMeta` |
| `dock-kit` | 415 | `TabWorkspace`, `WindowDock`, `DockProvider`, `useDockWindow`, `dirtyOf` |
| `components` | 1 180 | `ListScreen`, `FormSheet`, `DetailScreen`, `EditForm`, `ScreenRenderer`, `DocumentDetail`, `FilterSheet`, `ColumnFilterPop`, `SavedViews`, `ActivityFeed`, `MyTasks`, `ExtensionSection` |
| `dashboard`, `kpi-strip` | 231 + 155 | `DashboardScreen`, `KpiCard`, `ListCard`, `BarsCard`; `KpiStrip` |
| mô hình | — | `saved-views-model`, `column-prefs-model`, `filter-pin-model`, `field-kinds`, `format`, `date-model` |

## 3. Thành phần của app và trạng thái so với lõi

Nơi dùng = số tệp trong `apps/web/src` + `modules/*/web` + `packages/ui-kit/src` có dòng `import { … X … } from` (14/12).

| App (tệp · dòng) | Nơi dùng | Bản lõi | Trạng thái | Lượt chuyển |
|---|---|---|---|---|
| `components/DataGrid.tsx` · 714 | 145 | `data-grid` | DUPLICATE (lõi là bản chuyển lên, cùng props) | S046-9c |
| `components/ui.tsx` · 285 (`Modal`, `Drawer`, `Field`, `NumInput`, `Money`, `Pager`, `VoucherFrame`, `useViewAgain`; `Loading`/`ErrorBox`/`Empty` đã vẽ bằng lõi) | `Modal` 138 · `Field` 91 · `NumInput` 32 · `Drawer` 6 | `form-kit`, `ui-kit` | DUPLICATE (một phần đã chuyển — 9a) | 9a ✅, 9d |
| `components/PageHeader.tsx` · 65 | 185 | `ui-kit` `PageHeader` | DUPLICATE | 9b (chờ open-silk #593) |
| `components/ReportPanel.tsx` · 701 (`FilterLayout`, `BranchCheckList`, `CayChiNhanhLoc`…) | `FilterLayout` 56 | `filter-kit` | DUPLICATE + LOCAL (phần chi nhánh) | 9e |
| `components/filters.tsx` · 199 (`DateRange`, `BranchSelect`, `SearchFilter`) | `DateRange` 44 · `BranchSelect` 44 | `filter-kit` `DateRange`; chi nhánh: MISSING | DUPLICATE (ngày) · LOCAL (chi nhánh) | 9e |
| `components/pickers.tsx` · 575 | `ListPicker` 34 · `PartnerPicker` 44 · `ItemPicker` 29 | `picker-kit` (`CodePicker`, `ListPicker`) | DUPLICATE (phần chung) · LOCAL (`AccountPicker` — kế toán, ở lại) | 9e |
| `layout/SideNav`, `TabWorkspace`, `WindowDock`, `MenuSearch` | khung mọi màn | `nav-kit`, `dock-kit` | DUPLICATE | 9f |
| `components/KpiCards.tsx` | 11 | `kpi-strip` (Q046-17 = b) | DUPLICATE | S046-17 sau |
| `components/NganTruot.tsx` · 55 (ngăn trượt) | 5 | `ui-kit` `Sheet` | DUPLICATE (thứ ba: còn `Drawer` ở `ui.tsx`) | — chưa có lượt |
| `components/khung/HopXacNhan.tsx` · 68 (`hoiXacNhan`, `hoiNhap`, `thongBao`) | 9 | `ui-kit` `Confirm` | DUPLICATE (hàm mệnh lệnh; lõi là component) | — chưa có lượt |
| `components/khung/NutMenu.tsx` và `components/NutMenu.tsx` | 8 · 4 | — | DUPLICATE trong app (hai bản cùng tên) · lõi MISSING (menu thao tác dòng) | VFER-003 |
| `components/BangXemNhanh.tsx` · 36 (`KhungXemNhanh`, `useCaoBangKeo`) | 3 | — | LOCAL · lõi MISSING (xem nhanh / chia khung kéo) | VFER-004 |
| `components/CayDonVi.tsx` · 237, `ChonDonViCay.tsx` · 82, `ReportPanel` `CayChiNhanhLoc`, `phieu-hang/ChonNhieuChiNhanh`, `ChonNhieuKho` | 7 · 1 · … | — | DUPLICATE trong app (≥ 4 bộ chọn chi nhánh / kho) · lõi MISSING | VFER-002, Q047-2 |
| `components/CatalogToolbar.tsx` · 86, `khung/ThanhDanhSach.tsx` · 84 | 17 · 7 | — | LOCAL (hai thanh công cụ danh sách) | VFER-003 |
| `components/FormBlocks.tsx` · 54 (`GroupBox`, `Field`, `FormGrid`, `FormTabs`) và `packages/ui-kit/src/form-page.tsx` (`FormGrid`, `FormPage`) | 6 · — | `form-kit` `Field` | DUPLICATE (tên `Field`, `FormGrid` có ở hai nơi) | 9d + dọn |
| `components/khung/BangDong.tsx` · 93 (bảng sửa được) | 7 | — | LOCAL · lõi MISSING (lưới dòng chứng từ sửa tại chỗ) | VFER-005 |
| `components/phieu-hang/**`, `components/voucher/**` (khung phiếu hàng dùng chung cho BH10, phiếu mua cũ) | — | `form-kit` `VoucherFrame` (một phần) | LOCAL (nghiệp vụ chứng từ — ở lại app theo kế hoạch lõi §3) | — |
| `components/khung/BangNho.tsx`, `BangO.tsx`, `TheDem.tsx` | 0 | — | LOCAL — khung chung mới (kiennt, NT-KHO-009, 08/12), **chưa có màn dùng**; không phải mã chết. Không xoá; hỏi người viết đích dùng, gom vào VFER-003 / VFER-005 nếu là bảng / thẻ chung | hỏi kiennt |
<!-- [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — sửa nhận định: khung/BangNho, BangO, TheDem không phải mã chết mà là khung chung mới của kiennt (NT-KHO-009, 2026-12-08) chưa có màn dùng; không xoá, hỏi người viết (đóng góp) -->

## 4. Bản trùng ở màn (proxy, `do-view-framework.mjs`)

| Chỉ số | Toàn app | Ghi chú |
|---|---|---|
| Màn (tệp `.tsx` trả JSX ở `phan-he` / `features` / `modules/*/web`) | 401 | mẫu số của tỷ lệ |
| Màn không có bản trùng (không hộp thoại tự dựng, không `<table>` thô, không import nội bộ) | 200 (49,9 %) | proxy, không phải tỷ lệ tuân thủ |
| Tệp có `<table>` thô / số thẻ | 215 / 427 | `phan-he/mua-hang` 74 tệp / 149 thẻ — nhiều nhất |
| Tệp tự dựng hộp thoại (lớp `modal`, `modal-mask`, `overlay`, `role="dialog"`) ngoài tệp canon | 11 | 4 ở Mua hàng: `hoa-don/ChiTietHoaDon.tsx`, `hoa-don/HoaDonModal.tsx`, `hoa-don/BoLocHoaDon.tsx`, `chung-tu/PhieuMuaForm.tsx:1626` |
| `style={{…}}` nội tuyến / màu hex cứng trong `.tsx` | 4 798 / 567 | luật CSS của lõi chỉ nhận token |
| Tệp import `@bizcity/web-shell` | 9 | 4 đường con: `ui-kit`, `screen-css`, `inspector-bar`, `notify-bell` |

Mười tệp nhiều `<table>` thô nhất: `phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx` 22 · `features/system/ArchitecturePage.tsx` 11 · `phan-he/mua-hang/csdl/CsdlPage.tsx` 9 · `features/posting/QuyTacHachToanPage.tsx` 9 · `phan-he/thue/statements/KhaiThuePage.tsx` 7 · `phan-he/tai-san/assets/AssetPages.tsx` 7 · `phan-he/thue/statements/StatementPages.tsx` 6 · `features/system/FoundationsBoard.tsx` 6 · `modules/pos/web/screens/CaiDatPage.tsx` 5 · `phan-he/mua-hang/hop-dong/HopDongPage.tsx` 5. Không phải mọi `<table>` là sai: bảng in, bảng khai thuế theo mẫu nhà nước là ngoại lệ hợp lệ — phân loại khi làm từng màn.

## 5. Hợp đồng đang có

| Hợp đồng | Ở đâu | Trạng thái |
|---|---|---|
| Cột lưới | `grid-model` `Column`, `ColType`; app `DataGrid` `Column` (cùng hình) | EXISTING (lõi) · DUPLICATE (app) |
| Bộ lọc gửi máy chủ | `grid-model` `CoreFilter`, `cellToCoreFilters` | EXISTING — app chưa dùng (lọc trên máy) |
| Xem đã lưu / cột ẩn | `saved-views-model`, `column-prefs-model`, `SavedViews` | EXISTING — app lưu `localStorage` riêng trong `DataGrid` |
| Màn theo khai báo | `components` `ListScreen` / `FormSheet` / `DetailScreen` (`defineScreen`, gọi theo mã action) | EXISTING — app gọi REST, chưa dùng (chờ PHASE-046 đợt 2) |
| Mặt tiền module | `packages/ui-kit/src/index.tsx` `UiKitImpl` | EXISTING (app) |
| Thao tác / quyền | `defineAction` (máy chủ), `useCan` / `useThaoTac` (giao diện), DANG-KY-QUYEN | EXISTING phía máy chủ · giao diện chỉ ẩn nút |
| Phạm vi dòng tổng (`page` / `filtered` / `selected`) | — | MISSING (dòng tổng của `DataGrid` là tổng các dòng đang có trên máy, không ghi phạm vi) |
| Phạm vi tổ chức (`OrganizationScope`: chi nhánh + kho, nháp / đã áp) | — | MISSING ở lõi; app có nhiều bản cục bộ |
| Vòng đời hộp thoại (bẩn, gửi, xung đột, trả tiêu điểm) | `useSheetBehavior`, `focusFirstField`, `dirtyOf` (dock) | PARTIAL — chưa có máy trạng thái chung, chưa có trạng thái xung đột |
| Sửa nhanh (Quick Edit) | — | MISSING |

## 6. Ranh giới module

- `modules/*/web`: 0 import `@/` hay `apps/web` — mọi module đi qua `@ketoan/ui-kit` (pos 30 tệp, loyalty 9, thu-vien 8, nhan-su 7, phan-quyen 7, phieu-ban 3). VERIFIED.
- Phép kiểm: SC-MOD-1 (`tests/conformance/checks/module/module.check.mjs`). **Lỗi đã tái hiện:** biểu thức `MODULE_ALLOWED_IMPORTS` (dòng 20) còn cho `@bizcity/ui-kit` (tên trước S046-17), không cho `@ketoan/ui-kit` dù câu báo ở dòng 38 ghi `@ketoan/ui-kit`. Chạy `node tests/conformance/selfcheck.mjs --module modules/phieu-ban` ⇒ SC-MOD-1 ✘ 5 phát hiện, gồm `web/screens/DonDatHangPage.tsx:16` và `web/screens/LapChuyenKhoDialog.tsx:14` import `@ketoan/ui-kit` — dương tính giả (cùng lần còn báo `@ketoan/ledger-port` ở API). Chế độ repo không chạy nhánh này nên selfcheck toàn repo vẫn đạt. Không sửa trong PR này (bộ kiểm là tệp framework, ngoài phạm vi giữ chỗ) — việc S047-11.
- Không có phép kiểm nào về dùng `DataGrid` / hộp thoại / `<table>` / token (SC-UI-1 là R-BLOCK, SC-UI-2/3 là bản đồ lỗi).

## 7. Test

| Nơi | Số | Chạy bằng |
|---|---|---|
| `apps/web/src` | 6 tệp (`components/ui-loi.test.tsx`, `components/o-ngay-goc.test.ts`, `components/ton-chon-hang.test.ts`, `layout/ThongBao.test.tsx`, `layout/tai-lai-the.test.ts`, `lib/ngayNhap.test.ts`) | **không có** script `test` ở `apps/web/package.json`, không có cấu hình vitest cho web — `npm test` gốc chỉ chạy API |
| `packages/ui-kit` | 0 | — |
| web-shell (lõi) | 54 tệp | `node --test`; ảnh chụp `test/chup/*` không thuộc lượt chạy |
| Ảnh / a11y / E2E ở app | 0 | UNKNOWN cách đo hồi quy hình — đề xuất ở §10 (S047-6) |

## 8. Tài liệu giao diện đang có (không làm bản thứ hai)

`docs/cap-nhat-ux/16-thuat-ngu-va-giao-dien-chuan.md`, `docs/cap-nhat-ux/17-mua-hang-chuan.md` (lớp `.uxc`, `apps/web/src/styles/chuan.css`), `docs/standard/REUSE-MAP.md`, `docs/rules/RULE-MODULE-BOUNDARY.md`, `docs/rules/RULE-BLOCKED.md`, [PHASE-046 · DOT-3E](../PHASE-046-APP-MONG/DOT-3E.md), [PHASE-046 · PHAN-LOAI-WEB](../PHASE-046-APP-MONG/PHAN-LOAI-WEB.md); ở lõi: [CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN](https://github.com/hoanganh8389/open-silk/blob/main/docs/ui/CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN.md). Chưa có mã luật R-UI-*.

CSS: `apps/web/src/styles/theme.css` (2 417 dòng), `giao-dien-xanh.css` (602), `chuan.css` (336), `font-chu.css` (86), `bz-cau-noi.css` (57 — nối biến của app sang token `bz-*`; **không** nạp `TOKENS_CSS` của lõi để khỏi đè màu). 102 biến CSS khác nhau trên 35 tệp `.css`.

## 9. Đa ngôn ngữ
<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: kiểm toán i18n -->

Đo trên `f92a8966a`, số đầy đủ ở [100 §2](100-I18N.md).

| Mục | Ở đâu | Trạng thái |
|---|---|---|
| Bộ dịch, formatter, danh mục `core` | `@bizcity/platform` `core/i18n` (KHUNG-I18N-1, 2) | EXISTING ở lõi · app chưa gọi |
| `I18nProvider`, `useT`, danh mục `shell` 1 352 khoá vi/en | `@bizcity/web-shell/i18n` (KHUNG-I18N-3) | EXISTING ở lõi · app chưa gắn |
| Danh mục chữ của phân hệ | — | MISSING (0 lời gọi `t()`) |
| Mặt tiền `useT` cho module | `@ketoan/ui-kit` | MISSING |
| So sánh bằng chữ hiển thị | 52 chỗ, Mua hàng 27 | NEEDS_REFACTOR trước khi dịch |
| Định dạng số / ngày riêng | 654 chỗ | DUPLICATE với formatter lõi |

## 10. Chạy test web và đo ảnh / a11y (S047-6)
<!-- [2026-12-15 02:01 PM Võ Hoàng] PHASE-047 — S047-6: lượt chạy test web, đề xuất đo ảnh / a11y; đưa vào CI là bước chốt riêng (đóng góp) -->
### 10.1 Hiện trạng (đo trên `main` 2026-12-15)

- `apps/web` có 13 tệp `*.test.ts(x)` nhưng **không có script `test`**. Gốc `npm test` chỉ chạy `@ketoan/api`; CI (`.github/workflows/ci.yml`) cũng vậy. Test web chỉ chạy khi ai đó gõ tay `npx vitest run src`.
- Không có `jsdom`, `happy-dom`, `playwright`, `axe-core` trong `node_modules`. Test giao diện hiện có vẽ tĩnh bằng `renderToStaticMarkup` (`ui-loi.test.tsx`, `khung.test.tsx`, `ReportPanel.test.tsx`), đủ cho cấu trúc và thuộc tính ARIA, không đủ cho tương tác và hình.
- Một rào đang đỏ sẵn: `o-ngay-goc.test.ts` bắt 4 ô ngày gốc ở `modules/nhan-su/web` (dòng PHASE-044 đang làm, nhánh của họ còn thêm ô mới). Rào khuôn `khung.test.tsx` đỏ ở `features/catalog/hang-shop/HangShopPage.tsx` (`nutRieng=` ở thẻ đổi hạng, vào `main` qua #1841; dòng NT-DM-023 của kiennt) — để người làm tự đổi sang `them` / `chon` theo §3g, rào không miễn.

### 10.2 Làm ở S047-6 (PR code vào `dev`)

1. `apps/web/package.json`: script `test` = `vitest run src --testTimeout=30000`. Gốc thêm `test:web` gọi script đó. `npm test` gốc **không đổi**.
2. `o-ngay-goc.test.ts`: miễn `modules/nhan-su/` như rào khuôn S047-42 (`khung.test.tsx`); PHASE-044 tự theo §3d (`NgayInput` của `@ketoan/ui-kit`) rồi bỏ miễn.
3. Kết quả mong đợi: `npm run test:web` xanh hết.

### 10.3 Đề xuất đo a11y (chưa làm)

- **Mức 1, không thêm phụ thuộc:** mỗi thành phần khung có một ca vẽ tĩnh kiểm: nút chỉ có biểu tượng phải có `aria-label` hoặc `title`; `role="tab"` có `aria-selected`; ô nhập có nhãn; bảng có `role="grid"` / tiêu đề cột. Cách viết như S047-14 (3 lỗi đã bắt được, xem [30](30-BANG-DIEM.md)).
- **Mức 2:** `axe-core` chạy trên chuỗi HTML vẽ tĩnh. Thêm phụ thuộc dev ⇒ hỏi Nhóm Lõi trước (R-KER-8); lõi web-shell đã có kiểm aria riêng thì dùng lại của lõi.

### 10.4 Đề xuất đo hồi quy hình (chưa làm)

- Lõi web-shell đã có bộ chụp `test/chup/*` (ngoài lượt chạy). Không dựng bộ chụp thứ hai ở app: đề xuất lõi mở bộ chụp thành công cụ dùng được cho app (một VFER), app khai danh sách màn mẫu (MH11, một báo cáo, một phiếu) để chụp.
- Tới khi có, hồi quy hình đo bằng rào cấu trúc (`khung.test.tsx`: một khuôn, không thanh cũ) — đã chặn được các lệch khuôn hay gặp.

### 10.5 Đưa test web vào CI (bước chốt riêng)

Thêm bước `npm run test:web` vào `ci.yml` là **phép kiểm mức chặn mới** ⇒ theo [RULE-FLOW §3](../../rules/RULE-FLOW.md) cần chữ chốt ở [RULE-QUALITY-GATE](../../rules/RULE-QUALITY-GATE.md) trước. Điều kiện đề xuất: `test:web` xanh trên `main` một tuần liền; khi đó mở PR tài liệu chốt, rồi PR sửa `ci.yml`.

### 10.6 Đề xuất chốt thiết kế: test tương tác và job CI (chờ chữ chốt)
<!-- [2026-12-16 11:49 AM Võ Hoàng] PHASE-047 — §10.6: đề xuất lớp A jsdom + testing-library (devDependencies apps/web), lớp B dùng lại chụp Edge headless của lõi, job test-web; Q047-T1..T3 chờ chủ dự án (đóng góp) -->

**Trạng thái: Đề xuất — chờ chữ chốt.** Đây là phần chốt thiết kế theo RULE-FLOW §3 cho hai thứ dùng chung: phụ thuộc mới cho test web và phép kiểm chặn mới trong CI (nối tiếp §10.3–10.5). Chưa có mã.
**Trạng thái: Đề xuất — chờ chữ chốt.** Tài liệu này là PR chốt thiết kế theo [RULE-FLOW §3](../../rules/RULE-FLOW.md) cho hai thứ dùng chung: phụ thuộc mới cho test web và một phép kiểm chặn mới trong CI. Chưa có mã nào theo đề xuất này.

#### 10.6.1 Vì sao cần

- Bảng chấm 18 tiêu chí Mua hàng ([30 §4.8–4.10](30-BANG-DIEM.md)) chỉ cho 5 điểm khi có **test tương tác đã chạy** (bấm, gõ, bàn phím, tiêu điểm, mở / đóng). Hiện đạt **0 / 18 PASS**.
- Test web hiện có (`npm run test:web`, S047-6) chạy vitest **không có DOM**: chỉ hàm thuần và `renderToStaticMarkup`. Không bấm được nút, không kiểm được tiêu điểm hay trạng thái sau thao tác.
- MH-18 (màn nhỏ) cần trình duyệt thật để đo bố cục; jsdom không tính bố cục.
- `test:web` chưa có trong `.github/workflows/ci.yml`: test đỏ không chặn được PR.

#### 10.6.2 Đề xuất

| Lớp | Công cụ | Dùng cho | Đặt ở đâu |
|---|---|---|---|
| A. Tương tác thành phần | `jsdom` + `@testing-library/react` + `@testing-library/user-event` (devDependencies của `apps/web`) | bấm, gõ, Esc / Enter / Tab, tiêu điểm, chọn dòng, mở xem nhanh, trạng thái tải / trống / lỗi, ẩn nút theo quyền | tệp `*.ui.test.tsx` cạnh màn, đầu tệp `// @vitest-environment jsdom`; tệp khác giữ môi trường node như cũ |
| B. Trình duyệt thật | dùng lại cách của lõi trước: Edge headless có sẵn trên máy, không thêm phụ thuộc (`open-silk/packages/web-shell/test/chup/*`, §10.4); Playwright chỉ khi lõi chọn Playwright | MH-18 bố cục ≤ 640px, luồng đủ MH11 → phiếu → ghi sổ, chụp màn so mockup (SC-UX-3 của `BIZCITY-UX-v1`) | PR chốt riêng; cần máy chủ API + CSDL test |
| C. CI | job `test-web` trong `ci.yml`: `npm ci` → build `@ketoan/contracts`, `@bizcity/mua-hang-domain` → `npm run test:web` | chặn PR làm đỏ test web | bật chặn sau khi CI hết khoá billing |

Luật cho lớp A:

1. Không gọi mạng: thay `@/lib/api` bằng bản giả trong test; dữ liệu giả, không dữ liệu khách (R-SEC-10).
2. Tìm phần tử theo vai và tên truy cập (`getByRole('button', { name })`) — test được luôn a11y tối thiểu.
3. Không so ảnh / chuỗi HTML lớn; so hành vi (sau khi bấm thì thấy gì, gọi gì).
4. Màn dùng thành phần lõi (`SavedViews`, `ScopeSelector`, `LineGrid`…): test hành vi của màn, không test lại lõi.

#### 10.6.3 Phụ thuộc (R-KER-8)

- Chỉ **devDependencies** của `apps/web`; không vào bản dựng chạy thật, không vào `packages/*`, Kernel, module.
- jsdom, testing-library, user-event: giấy phép MIT. Phiên bản ghim khi làm, ghi vào PR mã.
- Lõi open-silk hiện không có thư viện test DOM nào trong mã; nếu lõi chọn khác sau này thì app đổi theo lõi.

#### 10.6.4 Mở khoá được gì (ước tính, người kiểm độc lập chấm)

| Tiêu chí | Điểm hiện tại → có lớp A |
|---|---|
| MH-01, 03–09, 11, 13, 14, 16, 17 (13 tiêu chí) | tối đa 4 → 5 khi có test tương tác tương ứng |
| MH-12 | 4 → 5 (test ẩn nút theo quyền trên màn thật) |
| MH-18 | cần lớp B |
| MH-02, 10, 15 | còn chờ lõi (lọc chi nhánh phía máy chủ, đổi thứ tự cột, phân trang) |

#### 10.6.5 Câu hỏi cần chủ dự án quyết

| Mã | Câu hỏi | Đề xuất |
|---|---|---|
| Q047-T1 | Duyệt lớp A (jsdom + testing-library + user-event, devDependencies của `apps/web`)? | Duyệt |
| Q047-T2 | Job `test-web` thành kiểm bắt buộc của PR khi CI hết khoá? | Bắt buộc, như `typecheck` |
| Q047-T3 | Lớp B làm ở PR chốt riêng, sau lớp A, dùng lại cách chụp Edge headless của lõi? | Sau lớp A; dùng cách của lõi, không thêm Playwright trừ khi lõi chọn |

Sau khi có chữ chốt: một dòng giữ chỗ, một PR mã thêm phụ thuộc + `vitest` cho `*.ui.test.tsx` + 3 tệp test đầu tiên (MH11: lọc, chọn dòng mở xem nhanh, ẩn nút theo quyền), một PR thêm job CI.
