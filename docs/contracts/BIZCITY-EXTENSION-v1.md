# `bizcity_extension@1` — Extension Contract
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 1.1.0-draft: §3a khung nhúng app ngoài tiến trình (ADR-0011 mức 2) — iframe sandbox, vé ≤ 5 phút, giao thức postMessage đóng, kiểm origin hai chiều -->
<!-- [2026-11-02 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 1.2.0-draft: core.partner.upsert / core.product.upsert có; @bizcity/module-sdk/web (defineWebModule, WEB_SLOTS) -->

<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4: 1.3.0-draft — hook masterdata.referenceCheck có (trả câu báo); document.beforeTransition bỏ (kiểm trong action của module); ctx.notify; slot partner.detail.tab, dashboard.widget vẽ được -->

<!-- [2026-11-12 09:10 PM Võ Hoàng] POS-UIKIT — 1.4.0-draft: §3b thành phần @bizcity/ui-kit mở rộng (bảng lưới, thẻ chỉ số, bộ tham số kỳ / chi nhánh, ô chọn) cho màn module giống màn Core (đóng góp, chờ chủ dự án duyệt) -->

<!-- [2026-11-21 07:58 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft: §3c khung phiếu DocSheet / DocSheetPanel ở @bizcity/ui-kit cho form chứng từ của module, cùng mẫu phiếu mua (đóng góp, chờ chủ dự án duyệt) -->

<!-- [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft: §3d ô ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ (NgayInput · GioInput · NgayGioInput) ở @bizcity/ui-kit, thay ô gốc type="date|time|datetime-local" (đóng góp, chờ chủ dự án duyệt) -->
<!-- [2026-12-14 09:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: 1.7.0-draft §3e — useT ở @ketoan/ui-kit -->
<!-- [2026-12-15 07:37 AM Võ Hoàng] PHASE-047 — S047-37: 1.9.0-draft §3g — một khuôn MH11 cho mọi màn danh sách, không ngoại lệ (đóng góp) -->
<!-- [2026-12-15 03:55 AM Võ Hoàng] PHASE-047 — S047-34: 1.8.0-draft §3f — thanh danh sách chung ở @ketoan/ui-kit (đóng góp, chờ chủ dự án duyệt) -->
<!-- [2026-12-16 10:19 PM khanhtd] PHASE-044 — 1.10.0-draft: §3h trình nhập Excel 4 bước dùng chung cho màn module (NhapExcel ở @ketoan/ui-kit) (đóng góp, chờ chủ dự án duyệt) -->
<!-- [2026-12-20 10:21 AM Võ Hoàng] PHASE-047 — 1.11.0-draft: §3i bảng nhập dòng BangDong ở @ketoan/ui-kit cho bảng nhỏ trong form của module (SC-UI-4 lượt C) (đóng góp, chờ chủ dự án duyệt) -->
<!-- [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019 — 1.12.0-draft: §3j mã vạch Barcode ở @ketoan/ui-kit cho tem in của module (đóng góp, chờ chủ dự án duyệt) -->
> **Phiên bản:** 1.12.0-draft · 2026-12-27 · **Trạng thái:** Đề xuất · **Thuộc:** [Standard v1](../standard/README.md) (hợp đồng 7/7)
> **Luật nền:** [R-BOUND](../rules/RULE-MODULE-BOUNDARY.md) · **Năng lực:** `ui.menu`, `ui.kit`, `ui.slots`, `permissions.module`, `settings.registry`, `ai.cell`

## 1. Mục đích

Liệt kê **đóng** các chỗ module được cắm vào Core: giao diện, API, hook, quyền, cấu hình, mẫu in. Chỗ nào không có trong danh sách thì module không cắm được; cần thì đề xuất năng lực mới ([VERSIONING §5](../standard/VERSIONING.md#5-thiếu-năng-lực-thì-đề-xuất-thay-đổi-core)). Kèm theo là bộ kiểm tương thích để Core nâng cấp mà không làm gãy module.

## 2. Hiện trạng

| Đã có | Thiếu |
|---|---|
| Phân hệ khai nhóm menu (`WebModule.groups`), màn (`routes.tsx`), biểu tượng | Chèn vào màn của Core (tab ở hồ sơ khách hàng, panel ở chứng từ) |
| Add-in: route `/api/v1/addins/<id>`, menu dưới "Tiện ích" | Hook đồng bộ có kiểm soát |
| Mẫu in theo cấu hình (`print-templates`) | Quyền và cấu hình do module khai |
| Thành phần chung ở `apps/web/src/components` | Gói `@bizcity/ui-kit` có phiên bản; module hiện import thẳng đường dẫn nội bộ |

## 3. Điểm mở rộng giao diện

| Điểm | Khai ở | Nhận gì | Ví dụ |
|---|---|---|---|
| `menu` | manifest `extensions.menu` | mục menu + màn (`path` dưới `/app/<key>/…`) | "Hợp đồng", "Lịch thu tiền" |
| `screens` <!-- [2026-11-17 05:30 PM khanhtd] NT-HT-003 — GĐ4 --> | manifest `extensions.screens[]` (bizcity_module@1 1.6.0) | màn × thao tác (Xem · Thêm · Sửa · Xoá · Duyệt · Xuất), mỗi thao tác một quyền `<key>:…` — Core đăng ký vào sổ màn, HT12 phân quyền theo màn; nút ẩn bằng `useCan()` của `@bizcity/ui-kit` | "Đợt phát voucher": xem / lap / sua / xoa / duyet |
| `launcher` | manifest `ui` | ô trên lưới ứng dụng | biểu tượng, màu |
| Slot `partner.detail.tab` | `extensions.slots` | `{ partnerCode }` | tab "Hợp đồng" trong hồ sơ khách hàng |
| Slot `product.detail.tab` | | `{ sku }` | |
| Slot `document.detail.panel` | | `{ docKey, docType }` của sự việc kế toán | panel "Nguồn: hợp đồng HD-…" trên phiếu thu |
| Slot `dashboard.widget` | | `{ branchCode? }` | "Kỳ thu đến hạn tuần này" |
| Slot `ledger.drilldown.source` | | `{ docKey }` | mở chứng từ gốc của module từ sổ chi tiết |
| `print` | `extensions.print` | mẫu in cho loại chứng từ của module | mẫu in hợp đồng |

Khai báo phía giao diện: `defineWebModule` ở `@bizcity/module-sdk/web` (ADR-0015 Q5) — kiểm đường dẫn dưới `/app/<key>/`, slot trong danh sách đóng `WEB_SLOTS` (đúng bảng trên), quyền đúng khuôn, ngay lúc nạp.

Luật slot: thành phần chỉ dùng `@bizcity/ui-kit` và client action; lỗi trong slot bị bắt (error boundary) và **không** làm hỏng màn của Core; slot không đọc state của màn chủ ngoài props được truyền.

## 3b. Thành phần `@bizcity/ui-kit` (1.4.0-draft)

**Vấn đề.** Màn của module chỉ được import `@bizcity/ui-kit` (STD-EXT-3). Gói này mới có khung trang, hộp thoại, ô nhập, số tiền, nhãn trạng thái — **không có** bảng lưới, thẻ chỉ số, bộ tham số kỳ / chi nhánh, ô chọn mặt hàng / chi nhánh. Màn danh sách / báo cáo của module (vd màn quản trị bán lẻ của module `pos`, phiếu [NT-BH-008](../nghiem-thu/ban-hang/NT-BH-008-pos-quan-tri-ban-le.md)) vì thế không làm được như màn Core (Mua hàng, Phiếu thu…): thiếu lọc / sắp xếp / tổng cột / xuất Excel chuẩn, thiếu bộ tham số đã lưu, mỗi module tự vẽ bảng một kiểu.

**Lựa chọn.** Mở rộng **mặt tiền** ui-kit theo đúng cách đang có (`provideUiKit`): ui-kit khai chữ ký + hàm chuyển; `apps/web/src/lib/uiKitHost.ts` trỏ tới **chính** thành phần Core đang dùng. Module có giao diện giống hệt màn Core, không nhân đôi mã, đổi giao diện Core không vỡ module (chữ ký là hợp đồng). Đã loại: (a) cho module import `apps/web/src/components` (phá STD-EXT-3, module dính chặt nội bộ web); (b) mỗi module tự viết bảng (lệch giao diện, lặp mã); (c) chép DataGrid vào ui-kit (hai bản, lệch dần). Chuyển hẳn mã thành phần sang gói ui-kit (TARGET-LAYOUT) là việc sau, không đổi chữ ký dưới đây.

**Hình dạng** — thêm, không đổi phần cũ (minor, VER-1); props là **tập con** của thành phần Core, khoá ổn định:

| Thành phần ui-kit | Bản thật (`apps/web`) | Props hợp đồng |
|---|---|---|
| `DataGrid<T>` | `components/DataGrid` | `rows`, `columns: GridColumn<T>[]`, `rowKey`, `storageKey?`, `onRowClick?`, `onRowDoubleClick?`, `rowClassName?`, `emptyText?`, `maxHeight?`, `exportName?`, `exportTitle?`, `footerLabel?`, `note?`, `rowKind?: (row) => 'data'·'group'·'subtotal'`, `groupLabel?: (row) => ReactNode` (dòng nhóm — xem "Dòng nhóm" dưới bảng) <!-- [2026-12-14 09:55 PM Võ Hoàng] PHASE-047 — S047-28 (Q047-8): thêm `rowKind`, `groupLabel` tuỳ chọn (đóng góp) -->. `GridColumn<T>` = `key`, `header`, `type?` (`text`·`code`·`number`·`money`·`price`·`qty`·`date`·`datetime`·`check` — đúng ColType của DataGrid; `date` hiện dd/mm/yyyy, `datetime` dd/mm/yyyy HH:mm giờ Việt Nam, sắp / lọc theo giá trị gốc, Excel ô ngày thật — NT-BH-098) <!-- [2026-12-07 11:32 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H1: GridColType thêm datetime (đóng góp) -->, `value?`, `render?`, `sum?`, `width?`, `hidden?`, `noFilter?`, `noSort?`, `bold?` |
| `KpiCards` | `components/KpiCards` | `items: { key, label, value, tone?: 'ok'·'warn'·'bad'·'info', onClick? }[]`, `at?` |
| `FilterLayout` | `components/ReportPanel` | `filters`, `children`, `onSearch?`, `boThamSo?: { value, onApply, id? }` — bảng tham số bên trái + bộ tham số đã lưu (`docs/cap-nhat-ux/07-bo-tham-so-bao-cao.md`); `ghim?: boolean` — màn luôn ghim bảng tham số bên trái (không theo lựa chọn ghim / ngăn kéo chung của máy, không có nút Bỏ ghim); `side?: ReactNode` — khối dưới nút Tìm kiếm (vd số liệu tổng xếp dọc), chỉ hiện khi có `ghim`. Không truyền hai tham số → như cũ <!-- [2026-12-07 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G2: thêm `ghim`, `side` tuỳ chọn (đóng góp) -->; `cotTrai?: ReactNode` — cột trái cố định của màn (ô chọn, số tổng dạng chữ), bộ lọc chỉ ở thanh lọc ngang có Tìm kiếm · In · Tất cả bộ lọc (ngăn kéo: ô lọc riêng + bộ tham số), bỏ qua `ghim` / `side` <!-- [2026-12-07 01:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7 (đóng góp) -->; cột trái là thẻ riêng như khung Nhóm hàng DM10 (nút « thu gọn ở đầu thẻ, nút dọc » mở lại, kéo mép giãn / co, nhớ theo máy), `tenCotTrai?: string` — tên đầu thẻ cột trái (mặc định "Chọn xem") <!-- [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (đóng góp) -->; `locTrai?: ReactNode` — ô lọc chính (kỳ, chi nhánh) ở đầu cột trái cùng `cotTrai`: có thì bỏ thanh lọc ngang, dưới ô lọc là Tìm kiếm · In, "Bộ lọc khác" (ngăn kéo ô lọc riêng + bộ lọc đã lưu), Nhóm hàng nếu màn có <!-- [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (8) (đóng góp) --> |
| `PeriodField` | `ReportPanel.SideKy` | `from`, `to`, `onChange(from, to)` — kỳ chọn nhanh (tháng này, quý này…) |
| `BranchCheckList` | `ReportPanel.BranchCheckList` | `value` (mã cách nhau dấu phẩy), `onChange` — tích nhiều chi nhánh, nhớ theo người dùng |
| `ItemPicker` · `BranchPicker` | `components/pickers` · `components/filters` | `value`, `onChange`, `placeholder?`, `disabled?` |
| `CatalogToolbar` | `components/CatalogToolbar` | `onAdd?`, `onCopy?`, `onRefresh?`, `onExport?`, `canWrite`, `hasSelection`, `busy?`, `extra?` (nút riêng sau nút chung), `left?` (dồn lề phải), `phai?` (bố cục danh mục); nút In (in màn đang xem) luôn có sau Xuất (NT-BH-099 B8 (16)) — thanh nút cùng cỡ DM08 / DM10; khung chưa có → thanh đơn giản cùng lớp CSS <!-- [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (11) (đóng góp) --> |
| `BranchTreeCheck` | `components/ReportPanel` (`CayChiNhanhLoc`) | như `BranchCheckList` (`value`, `onChange`) — chi nhánh dạng cây theo sơ đồ tổ chức, chỉ chi nhánh trong phạm vi người dùng (chi nhánh đang làm việc ∩ phạm vi quyền), tích cha = cả nhánh, ô tìm, Chọn tất cả trong phạm vi / Bỏ chọn; khung chưa có → `BranchCheckList` <!-- [2026-12-07 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (12) (đóng góp) --> |
| `PageHeader` (thêm `helpKey?`) <!-- [2026-12-07 08:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (17) (đóng góp) --> | `components/PageHeader` | như cũ + `helpKey?` — nút **Hướng dẫn** mở `docs/huong-dan/<helpKey>.md` như màn Core; tiêu đề tự ẩn Làm mới / In khi màn đã có nút đó trên thanh (lớp `btn-nap`, `nut-in-thanh`) |
| `Steps` <!-- [2026-11-14 07:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-5 (00 §12): thanh chỉ báo bước --> | thành phần thuần trong ui-kit (`packages/ui-kit/src/steps.tsx`), lớp CSS `.nx-steps` của thanh bước nhập Excel | `steps: string[]`, `current: number` — bước trước `current` là xong; chỉ hiển thị |
| `useApi().getPage(path, query)` | `lib/api.getPage` | trả `{ data, meta }` — `meta` = `ctx.meta` của action (trang, tổng dòng, tổng tiền của cả kết quả lọc); `get` giữ nguyên chỉ trả `data` |

**Dòng nhóm của `DataGrid` (S047-28, chốt 2026-12-14).** <!-- [2026-12-14 09:55 PM Võ Hoàng] PHASE-047 — S047-28: chữ chốt R-FLOW-2 cho Q047-8 (Võ Hoàng chọn A, toàn quyền View Framework D047-1) (đóng góp) -->

- *Vấn đề.* `DataGrid` của app (`apps/web/src/components/DataGrid.tsx`) và `BangNho` đã có dòng tiêu đề nhóm / dòng cộng nhóm (`rowKind`, `groupLabel`), nhưng mặt tiền ui-kit chưa khai hai props này. Màn module có nhóm phải tách thành nhiều bảng (vd `modules/phan-quyen/web/screens/RolesTab.tsx`, PHASE-047 S047-16) hoặc tự vẽ `<table>` (nợ SC-UI-4).
- *Lựa chọn.* Thêm hai props **tuỳ chọn** vào `DataGridProps<T>`, cùng tên, cùng kiểu với `DataGrid` của app. Hàm chuyển của ui-kit vốn chuyển nguyên props, nên `uiKitHost.ts` và `DataGrid` của app không đổi. Đã loại: (a) để module tự tách bảng (lệch giao diện, mất lọc / xuất chung một bảng); (b) thêm thành phần `GroupedGrid` riêng (hai chữ ký cho một bảng); (c) chờ `DataGrid` của web-shell lõi (đã có `rowKind`, nhưng module chưa đi qua web-shell — S046-9).
- *Hình dạng.*

  ```ts
  export type GridRowKind = 'data' | 'group' | 'subtotal';
  export interface DataGridProps<T> {
    // … như cũ
    /** Loại dòng; bỏ trống = mọi dòng là 'data'. */
    rowKind?: (row: T) => GridRowKind;
    /** Dòng 'group' hiện một ô kéo dài cả bảng với nội dung này; bỏ trống = hiện theo từng cột. */
    groupLabel?: (row: T) => ReactNode;
  }
  ```

  Hành vi (giữ đúng `DataGrid` của app, không định nghĩa thêm): khi người dùng lọc, sắp xếp, chọn giá trị cột hoặc nhóm theo cột, dòng `group` / `subtotal` ẩn để bảng thành danh sách phẳng; số dòng và dòng tổng (`sum`) chỉ tính dòng `data`; dòng `subtotal` in đậm, cộng của nó do màn tự tính.
- *Ảnh hưởng.* Thêm trường tuỳ chọn ở `packages/ui-kit/src/grid.tsx` (minor, VER-1; phiên bản hợp đồng giữ 1.6.0-draft như các lần thêm props trước), tái xuất kiểu `GridRowKind` ở `packages/ui-kit/src/index.tsx`. Module cũ không đổi. Màn đầu tiên dùng: `RolesTab` gộp lại một bảng.
- *Kiểm bằng.* typecheck `apps/web` (`uiKitHost.ts` gán `DataGrid` của app vào mặt tiền: lệch kiểu `rowKind` là không biên dịch được) và `tsc` của `modules/phan-quyen/web`; `vite build`; selfcheck `--strict` (SC-MOD-1, SC-UI-4 không tăng). Thử trên giao diện: màn Phân quyền → Vai trò hiện dòng nhóm, lọc thì dòng nhóm ẩn.

**Ảnh hưởng.** Chỉ thêm vào `packages/ui-kit` và `apps/web/src/lib/uiKitHost.ts`; màn Core không đổi; module cũ không đổi. Kiểu `UiKitImpl` thêm trường → bản thật phải cung cấp (một chỗ duy nhất: `uiKitHost.ts`).

**Kiểm bằng.** typecheck (`UiKitImpl` kế thừa `UiKitGridImpl`: `uiKitHost.ts` thiếu trường nào là không biên dịch được); màn đầu tiên dùng là màn quản trị bán lẻ của module `pos` (NT-BH-008) — chạy thật trên giao diện. <!-- [2026-11-12 10:20 PM Võ Hoàng] POS-UIKIT — bỏ ý test riêng gói ui-kit: npm test gốc chỉ chạy test API, ui-kit chưa có bộ chạy test (đóng góp) -->

## 3c. Khung phiếu `DocSheet` ở `@bizcity/ui-kit` (1.5.0-draft)
<!-- [2026-11-21 07:58 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft: §3c khung phiếu DocSheet / DocSheetPanel ở @bizcity/ui-kit cho form chứng từ của module, cùng mẫu phiếu mua (đóng góp, chờ chủ dự án duyệt) -->

**Vấn đề.** Form chứng từ của module (đơn đặt hàng BH20, form khuyến mại, đợt voucher) chỉ có `Modal` của ui-kit: khung hộp thoại chung tự thêm nút Hướng dẫn ở tiêu đề, thân một cột — khác mẫu phiếu Core ("Nhập mua (mới)", BH10 / BH11 sau [NT-BH-036](../nghiem-thu/ban-hang/NT-BH-036-phieu-ban-cung-mau-phieu-mua.md)): một nút Hướng dẫn, tổng tiền chữ lớn ở tiêu đề, cột **Trợ lý** bên phải, chân "chưa ghi được" + nút. Phiếu: [NT-BH-037](../nghiem-thu/ban-hang/NT-BH-037-mau-phieu-mua-cho-module-ban.md).

**Lựa chọn.** Cùng cách §3b: ui-kit khai chữ ký + hàm chuyển, bản thật là khung Core `components/phieu-hang/KhungPhieu` (trỏ ở `apps/web/src/lib/uiKitHost.ts`). Đã loại: module tự dựng khung bằng `Modal` + CSS riêng (vẫn hai nút Hướng dẫn, lệch mẫu); import thẳng `apps/web/src/components` (phá STD-EXT-3).

**Hình dạng** — chỉ thêm (minor, VER-1):

| Thành phần ui-kit | Bản thật (`apps/web`) | Props hợp đồng |
|---|---|---|
| `DocSheet` | `components/phieu-hang/KhungPhieu` | `title: string`, `badges?`, `total?: { label, value }`, `helpKey?` (bỏ trống = theo màn + tiêu đề), `viewing?` (đang xem: F2 / Enter / bấm đúp = `onEdit`), `readOnly?`, `onEdit?`, `onClose`, `sideTitle?`, `side?` (không có = thân một cột), `footNote?`, `footer`, `keys?`, `children`. Một nút "? Hướng dẫn"; Ctrl + S bấm nút chính; Esc đóng; thu nhỏ xuống thanh dưới |
| `DocSheetPanel` | khối `.mh-panel` của cột Trợ lý | `title`, `badge?`, `children` |

<!-- [2026-11-22 10:50 PM Võ Hoàng] NT-BH-037 — chữ ký đặt ở packages/ui-kit/src/doc-sheet.tsx; DocSheet nạp lười ở uiKitHost; lớp CSS dùng trong thân (đóng góp) -->
Chữ ký ở `packages/ui-kit/src/doc-sheet.tsx` (`total.value: number`, `title` của khối là `ReactNode`). Bản thật nạp lười (khung phiếu chỉ tải khi module mở form). Trong thân `DocSheet` module dùng lớp CSS cùng phiếu mua: `mh-head` (khối đầu phiếu, lưới 6 cột; `span2`, `span4` = cả dòng), `tabs kp-tabs` + `tab active`, `lines-bar`, `kp-lines-box`; trong khối Trợ lý `mh-check ok|warn`, `mh-kv` (+ `total`), `mh-guide` (+ `done`).

**Ảnh hưởng.** Thêm vào `packages/ui-kit`, `uiKitHost.ts`; `KhungPhieu` nới `total`, `side` thành không bắt buộc (BH10 / BH11 không đổi). Module cũ dùng `Modal` không đổi.

**Kiểm bằng.** typecheck (`UiKitImpl` thiếu `DocSheet` / `DocSheetPanel` → không biên dịch); màn đầu tiên dùng: BH20, form khuyến mại, đợt voucher — chạy thật trên giao diện (NT-BH-037 §5).

## 3d. Ô ngày / giờ / ngày giờ ở `@bizcity/ui-kit` (1.6.0-draft)
<!-- [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft §3d (đóng góp, chờ chủ dự án duyệt) -->

**Vấn đề.** Ô gốc `<input type="date|time|datetime-local">` hiện theo ngôn ngữ trình duyệt: trình duyệt tiếng Anh ra mm/dd/yyyy và giờ 12 tiếng AM/PM (bộ lọc BH11 "12/01/2026 – 12/31/2026", form CTKM "Từ giờ --:-- --"); mã không ép được định dạng. Bảng đã hiện dd/mm/yyyy (NT-BH-098) nên ô nhập phải cùng kiểu. Màn của module chỉ import được `@bizcity/ui-kit`.

**Lựa chọn.** Ba thành phần cùng cách §3b: chữ ký ở `packages/ui-kit/src/o-ngay.tsx`, bản thật `apps/web/src/components/NgayInput.tsx` đăng ký ở `uiKitHost.ts`. Hợp đồng `value` / `onChange` **giữ đúng ô gốc** để thay máy móc, API không đổi. Đã loại: (a) đặt `lang="vi"` cho ô gốc (Chrome / Edge theo ngôn ngữ máy, không theo `lang`); (b) thư viện lịch ngoài (thêm phụ thuộc, khác giao diện); (c) mỗi màn tự xử lý (lệch nhau).

| Thành phần ui-kit | Bản thật (`apps/web`) | Props hợp đồng |
|---|---|---|
| `NgayInput` | `components/NgayInput` | `value` `'yyyy-mm-dd'` (trống `''`), `onChange(e)` với `e.target.value` như ô gốc, hoặc `onValueChange(v)`; `min?`, `max?` (`'yyyy-mm-dd'`), cùng mọi thuộc tính `<input>` khác (`className`, `style`, `disabled`, `readOnly`, `required`, `title`, `placeholder`, `autoFocus`, `id`, `name`, `data-*`…) |
| `GioInput` | `components/NgayInput` | như trên, `value` `'HH:mm'` 24 giờ |
| `NgayGioInput` | `components/NgayInput` | như trên, `value` `'yyyy-mm-ddTHH:mm'` |

Hành vi: hiện / gõ dd/mm/yyyy, HH:mm; tự chèn `/`, `:` (gõ liền `01122026` → 01/12/2026; `1/12/2026`, `1-12-2026` cũng được); rời ô / Enter nhận dạng gọn (năm 2 chữ số, thiếu năm = năm nay; giờ `8`, `830`, `8h30`). Ngày không có thật hoặc ngoài `min` / `max` → viền đỏ, **không gửi giá trị**, ô báo không hợp lệ với form. Lịch bật ra (biểu tượng ở mép phải ô, hoặc ↓ / Alt+↓ / F4): tuần bắt đầu thứ Hai, đầu cột T2 … CN, hôm nay tô viền, « ‹ › » đổi năm / tháng, ← → ↑ ↓ đi ngày, PageUp / PageDown đổi tháng (Shift: năm), Enter chọn, Esc đóng, Tab đi tiếp. Vẫn là **một** thẻ `<input class="…">` (lớp thêm `o-tg`, thuộc tính `data-o-tg`) nên chiều cao, lớp `.input`, bố cục giữ nguyên; khi in ẩn biểu tượng và lịch.

**Ảnh hưởng.** Thêm vào `packages/ui-kit`, `uiKitHost.ts`; `UiKitImpl` thêm ba trường. Mọi ô gốc ngày / giờ ở `apps/web/src` và `modules/*/web` đã thay (giá trị gửi API không đổi). Màn mới không dùng ô gốc nữa.

**Kiểm bằng.** typecheck (`UiKitImpl` thiếu trường → không biên dịch); `apps/web/src/lib/ngayNhap.test.ts` (đọc / viết / kiểm, năm nhuận, min / max, giờ 24, lịch tuần bắt đầu thứ Hai); rào `apps/web/src/components/o-ngay-goc.test.ts` đỏ khi có ô gốc `type="date|time|datetime-local"` mới ở `apps/web/src`, `modules/*/web`.

## 3e. Chữ đa ngôn ngữ: `useT` ở `@ketoan/ui-kit` (1.7.0-draft)
<!-- [2026-12-14 09:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: §3e, Q047-9 = qua mặt tiền -->

**Vấn đề.** Màn của module chỉ được import `@ketoan/ui-kit` nên chưa gọi được bộ dịch của lõi (`@bizcity/web-shell/i18n`). Không có lối này thì mỗi module sẽ tự viết bộ dịch.

**Lựa chọn.** Thêm một hàm chuyển tiếp ở mặt tiền; bản thật là `useT` của lõi. Đã loại: (a) cho module import thẳng `@bizcity/web-shell` (nới R-BOUND vì một hàm); (b) bộ dịch riêng ở ui-kit (hai bộ dịch).

```ts
export type UiKitT = (key: string, params?: Record<string, string | number>) => string;
export function useT(): { t: UiKitT; locale: 'vi' | 'en' };   // UiKitImpl.useT là tuỳ chọn
```

| Điều | Quy ước |
|---|---|
| Khoá | `<vùng>:<khoá>`; không ghi vùng là `shell` (chữ khung của lõi) |
| Danh mục của app | `apps/web/src/i18n/chu.ts`: hằng `CHU_KETOAN` có `vi` và `en`, vùng `ketoan`. Phân hệ thêm vùng của mình ở đây cho tới khi SDK có chỗ khai (VFER-019) |
| Provider | gắn một lần ở `apps/web/src/App.tsx`, ngôn ngữ **khoá `vi`** |
| Khung chưa cấp `useT` | trả chính khoá, không làm vỡ màn |

**Ảnh hưởng.** Chỉ thêm. Màn và module đang có không đổi. Chưa có nút đổi ngôn ngữ.

**Kiểm bằng.** typecheck; test: không chọn gì thì ra tiếng Việt, `vi` / `en` cùng khoá và cùng tham số, module lấy được chữ qua mặt tiền, thành phần lõi vẽ giống hệt khi có và không có provider.

## 3f. Thanh danh sách chung ở `@ketoan/ui-kit` (1.8.0-draft)
<!-- [2026-12-15 03:55 AM Võ Hoàng] PHASE-047 — S047-34, chữ chốt trước PR code (R-FLOW-2) (đóng góp) -->

**Vấn đề.** Màn danh sách của app (MH11 và 26 màn khác) dùng một thanh chung `ThanhDanhSach` (khuôn NT-MH-039): ô Chi nhánh dạng cây, ô kỳ, nút chính, Thêm ▾, Làm mới, Excel, In, Bộ lọc (ngăn phải), Thiết lập cột, Hướng dẫn. Màn của module (Bán hàng: POS, voucher, tích điểm…) chỉ import `@ketoan/ui-kit` nên không dùng được thanh này: mỗi màn tự xếp nút, mỗi màn một kiểu (v0.9 §13 "Sales as conformance module").

**Lựa chọn.** Thêm hàm chuyển ở mặt tiền; bản thật là chính `ThanhDanhSach` của app (`apps/web/src/components/khung`). Đã loại: (a) cho module import `@/components/khung` (nới R-BOUND); (b) chép thanh vào ui-kit (hai bản).

```ts
export interface ListToolbarProps {            // tập con props của ThanhDanhSach
  chiNhanh?: { value: string; onChange: (v: string) => void; kho?: { value: string; onChange: (v: string) => void } };
  ky?: { from: string; to: string; onChange: (from: string, to: string) => void };
  trai?: ReactNode; nutChinh?: ReactNode; nutRieng?: ReactNode;
  them?: { chinh?: { key: string; label: string; onClick: () => void }; luaChon: { key: string; label: string; onClick: () => void }[] };
  lamMoi?: () => void; nhapExcel?: () => void; bang?: NutBang; inDs?: boolean; boLoc?: BoLocDanhSach; huongDan?: string; thayDauTrang?: boolean;
}
export const ThanhDanhSach: (p: ListToolbarProps) => ReactElement;
export const TheDanhSach: <K extends string>(p: { ds: readonly (readonly [K, ReactNode])[]; chon: K; onChon: (k: K) => void }) => ReactElement | null;
export function useNutBang(): NutBang;            // nối Xuất Excel / Thiết lập cột với DataGrid
export function useBoLoc<T>(dangAp: T, apDung: (v: T) => void, macDinh: T): { nhap: T; dat; soLoc: number; boLoc: (children: ReactNode) => BoLocDanhSach };
// DataGridProps thêm (tuỳ chọn): gon?: boolean; exportRef?, columnsRef? (= NutBang.xuat / .cot)
```

| Điều | Quy ước |
|---|---|
| Bố cục | `<div className="card">` ⟶ `TheDanhSach` (nếu chia nhóm) ⟶ `ThanhDanhSach` ⟶ `DataGrid gon`; như MH11 |
| Báo cáo | giữ `FilterLayout` (§3b); danh mục giữ `CatalogToolbar` |
| Tệp mẫu | dòng ví dụ lấy từ `example`; loại có `mau` (vd ngày công của một bảng công) thì tệp mẫu điền sẵn dữ liệu đang có để sửa luôn <!-- [2026-12-16 10:55 PM khanhtd] PHASE-044 — thêm `mau` vào ImportKind (đóng góp, chờ chủ dự án duyệt) --> |
| Khung chưa cấp | `ThanhDanhSach` vẽ hàng nút tối thiểu cùng lớp CSS; `useNutBang` / `useBoLoc` là hook thuần ở mặt tiền, không cần khung |
| Vùng chữ | route Bán hàng, Kho, Danh mục, module bọc `VungChuan` (`.uxc`) như Mua hàng (S047-31) |

**Ảnh hưởng.** Chỉ thêm (minor, VER-1). Module cũ không đổi tới khi tự chuyển. Màn đầu tiên dùng: đơn bán POS (S047-35).

**Kiểm bằng.** typecheck; test: hàm chuyển vẽ đúng thành phần app khi có khung, vẽ hàng nút tối thiểu khi không có; `useBoLoc` đếm số lọc khác mặc định.

## 3a. Khung nhúng app ngoài tiến trình (ADR-0011 mức 2)

App `kind: "app"` có `ui.origin` ([Module §3a](BIZCITY-MODULE-v1.md)) hiện ở nhóm **Tiện ích** (một mục mỗi app đang kết nối, màn `/ung-dung/<key>`), nhúng `ui.origin + ui.entry` trong iframe. Slot iframe (`extensions.slots` của app) chờ năng lực `ui.slots` (PHASES 3.8); cùng giao thức dưới đây.

- iframe `sandbox="allow-scripts allow-forms allow-same-origin"`: **không** `allow-top-navigation`, không `allow-popups`; `referrerpolicy="no-referrer"`, `allow=""`. Không gửi phiên đăng nhập của Core vào iframe.
- **Vé** (≤ 5 phút): giao diện xin `POST /api/v1/apps/<key>/ticket` (chỉ người dùng đăng nhập, kết nối đang bật), trao cho iframe qua `postMessage`. Vé ký bằng khoá dẫn xuất riêng nên **không** dùng được làm `Authorization: Bearer`. App gửi vé + khoá API của chính nó tới `POST /api/v1/apps/ticket/exchange` → `{ app, tenant, user, permissions }`; khoá của app khác / khoá thường → `FORBIDDEN`.
- Giao thức `postMessage` **đóng**: Core chỉ nhận tin có `event.origin === ui.origin` **và** `event.source` là chính iframe đó; gửi với `targetOrigin = ui.origin` (không bao giờ `"*"`). Loại tin khác bị bỏ qua.

| Chiều | `type` | Dữ liệu |
|---|---|---|
| app → Core | `bizcity.ready` | app sẵn sàng; Core gửi `bizcity.context` (và gửi lại mỗi 4 phút, khi đổi chi nhánh làm việc) |
| app → Core | `bizcity.navigate` | `{ path }`: đường dẫn trong Core, bắt đầu `/` (không `//`) |
| app → Core | `bizcity.toast` | `{ kind: 'info' \| 'ok' \| 'bad', text }` (≤ 300 ký tự) |
| app → Core | `bizcity.resize` | `{ height }` px, kẹp 200…10000 |
| Core → app | `bizcity.context` | `{ version: 1, ticket, expiresAt, tenant: { code, name }, branch, locale: 'vi-VN', theme }` |

## 3g. Một khuôn MH11 cho mọi màn danh sách — không ngoại lệ (1.9.0-draft)
<!-- [2026-12-15 07:37 AM Võ Hoàng] PHASE-047 — S047-37, chữ chốt trước PR code (R-FLOW-2); chỉ đạo Võ Hoàng 15/12: "đồng bộ 100% không có vùng ngoại lệ", yêu cầu của lãnh đạo (đóng góp) -->

**Vấn đề.** Sau §3f các màn đã dùng chung `ThanhDanhSach` nhưng vẫn mỗi màn một kiểu: BH10 có ô Trạng thái, ô Tìm, nút Sửa / In phiếu trên thanh; danh mục (DM14…) dùng `CatalogToolbar` (Nhân bản, Xoá, Thùng rác, Xoá hết…); tiêu đề trang lúc ẩn lúc hiện (luật ẩn ở `khung.css` trỏ lớp `man-dang-mo` đã không còn). Lãnh đạo yêu cầu một khuôn duy nhất, không giữ gì vì "người dùng quen".

**Quyết định — khuôn MH11 (Chứng từ mua hàng) là khuôn duy nhất:**

| Phần | Luật |
|---|---|
| Tiêu đề | Màn có `ThanhDanhSach` không hiện dòng tiêu đề trang (tên + mã đã có ở thẻ màn). |
| Thẻ | Nhóm / kiểu xem = `TheDanhSach` ngay trên thanh. |
| Thanh — trái | Chỉ `chiNhanh` · `ky`. `trai` chỉ cho cảnh báo động (như MH11 "+N hạch toán ngoài kỳ"), **không** đặt ô lọc, ô tìm. |
| Thanh — phải | Thứ tự cố định: Thêm ▾ · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc · Cột · Hướng dẫn. Việc lập khác (nhân bản, lập theo mẫu, cập nhật giá tự động…) vào mũi tên Thêm (`them.luaChon`). `nutChinh` / `nutRieng` không dùng (để lại cho mã cũ, sẽ bỏ). |
| Lọc | Trạng thái, đối tượng, ô tìm chữ, "hiện cả bản đã xoá" (thay Thùng rác) vào ngăn Bộ lọc (`useBoLoc`); lọc từng cột ở đầu cột của `DataGrid`. |
| Việc trên dòng | Bấm đúp = mở (xem; Sửa / In trong phiếu). Tích chọn dòng (cột ô tích từ `useChonDong`) thì thanh đổi thành **"Đã chọn N · Bỏ chọn · việc"** (prop `chon` của `ThanhDanhSach`): Ghi sổ, Bỏ ghi, Xoá, In, Sửa (khi chọn 1)… |
| Tải dữ liệu | Kỳ mặc định = tháng hiện tại (danh mục: không kỳ). Báo cáo: kỳ tháng này + chi nhánh làm việc; nặng thì bảng trống tới khi người dùng lọc. |
| Danh mục, báo cáo | Cùng khuôn: `CatalogToolbar`, `FilterLayout` bỏ dần theo đợt (Bán + Kho + Danh mục trước, báo cáo sau). |

**Thêm vào mặt tiền** (tương thích ngược, thêm trường tuỳ chọn):

```ts
interface ListToolbarProps { /* …§3f… */ chon?: { so: number; boChon: () => void; thaoTac: ReactNode } }
function useChonDong<T>(rows: T[], key: (r: T) => string): { cot: Column<T>; daChon: T[]; so: number; boChon: () => void };
```

**Báo cáo** <!-- [2026-12-15 10:17 AM Võ Hoàng] PHASE-047 — S047-39 (đóng góp) -->: không còn chế độ ghim bảng tham số bên trái. Thanh trên đầu cùng dáng MH11: trái Chi nhánh · Kỳ (ô chuẩn tự đăng ký); phải Làm mới (= Tìm kiếm cũ: áp bản nháp rồi tải lại) · In · Bộ lọc (mọi ô khác, kể cả `locTrai`; luôn dựng sẵn để giữ giá trị nhớ) · Hướng dẫn. `cotTrai` là nội dung (danh sách chọn xem), không phải ô lọc, vẫn ở cột trái. Đổi một lần ở `FilterLayout` / `ReportSideLayout` và `RangeLayout` của module, không sửa từng màn.

**Thi hành.** Test `khung.test.tsx` quét `phan-he/ban-hang`, `phan-he/kho`, `features/catalog`, `components/phieu-hang`, module Bán hàng: có `CatalogToolbar`, `nutRieng=`, `nutChinh=` là đỏ; `FilterLayout` chỉ còn ở danh sách báo cáo chờ đợt sau (danh sách chỉ được bớt).

**Ảnh hưởng.** Mất nút / ô riêng trên thanh của từng màn (đã chuyển vào Bộ lọc, mũi tên Thêm hoặc thanh "Đã chọn"); phím tắt riêng của `CatalogToolbar` không còn. Không đổi API, dữ liệu, quyền (nút vẫn ẩn theo quyền như cũ).

## 3h. Trình nhập Excel 4 bước ở `@ketoan/ui-kit` (1.10.0-draft)
<!-- [2026-12-16 10:19 PM khanhtd] PHASE-044 — chữ chốt trước PR code (R-FLOW-2) (đóng góp) -->

**Vấn đề.** Danh mục của Core (DM04, mặt hàng, đối tượng…) nhập Excel bằng trình 4 bước `NhapExcelWizard` (`apps/web/src/components/NhapExcelWizard.tsx`): tệp mẫu có sheet Hướng dẫn, ghép cột, kiểm tra không ghi, tệp lỗi, kết quả. Màn của module chỉ import `@ketoan/ui-kit`; `ThanhDanhSach` (§3f) đã có nút `nhapExcel` nhưng không có trình nhập, nên module phải tự dán bảng (loyalty, phiếu bán) — mỗi nơi một kiểu, thiếu tệp mẫu và tệp lỗi. Màn đầu tiên cần: nhân sự (hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động, chấm công).

**Lựa chọn.** Thêm hàm chuyển ở mặt tiền; bản thật là chính `NhapExcelWizard` của app (nạp lười). Đã loại: (a) cho module import thẳng trình nhập của app (nới R-BOUND); (b) chép trình nhập vào ui-kit hoặc vào module (hai bản, module phải kéo thư viện xlsx).

```ts
export interface ImportField {                 // = NhapTruong của app
  key: string; header: string; required?: boolean | 'moi'; aliases?: string[]; note?: string; example?: string; defaultValue?: string;
}
export type ImportMode = 'create' | 'update' | 'both';
export interface ImportRowResult { row: number; key: string; action: 'create' | 'update' | 'error'; errors: string[]; values: Record<string, string | undefined> }
export interface ImportResult { created: number; updated: number; failed: number; rows: ImportRowResult[] }
export interface ImportKind {                  // tập con NhapLoai của app
  id: string; title: string; desc: string; keyField: string; fields: ImportField[];
  modes?: boolean; cheDoMacDinh?: ImportMode; ghiChuNhap?: string; dich?: string;
  mau?: () => Promise<string[][]>;            // tệp mẫu điền sẵn dữ liệu đang có (mỗi dòng theo thứ tự fields), thay dòng ví dụ
  listPath?: string;                           // trống = không hiện nút "Mở danh sách"
  invalidate: string[];                        // khoá query tải lại sau khi ghi (vd 'nhan-su')
  run(rows: Record<string, string>[], opt: { dryRun: boolean; mode: ImportMode }): Promise<ImportResult>;
}
export const NhapExcel: (p: { loai: ImportKind; onClose: () => void }) => ReactElement;
```

| Điều | Quy ước |
|---|---|
| Kiểm và ghi | `run` gọi action của module: `dryRun = true` chỉ kiểm từng dòng, không ghi; `false` ghi các dòng hợp lệ. Máy chủ kiểm lại như khi lưu tay (quyền, chi nhánh, luật nghiệp vụ) — trình nhập không thay chặn ở máy chủ |
| Số dòng (`row`) | dòng Excel thật (trình nhập gửi `_row`), để tệp lỗi khớp tệp gốc |
| Nút | `ThanhDanhSach` nhận `nhapExcel` mở trình nhập; chỉ hiện khi người dùng có quyền ghi của loại đó |
| Khung chưa cấp | `NhapExcel` vẽ `Modal` báo "Khung giao diện chưa hỗ trợ nhập Excel" |

**Ảnh hưởng (đề xuất, tệp mới `packages/ui-kit/src/nhap-excel.ts`).** Chỉ thêm (minor, VER-1): kiểu + hàm chuyển ở tệp mới, tái xuất ở `packages/ui-kit/src/index.tsx`, ô tuỳ chọn `NhapExcel?` ở `UiKitImpl`; `apps/web/src/lib/uiKitHost.ts` cấp bản thật. `NhapExcelWizard` và `apps/web/src/lib/nhapExcel.ts` không đổi. Module cũ không đổi.

**Kiểm bằng.** typecheck; test: hàm chuyển vẽ trình nhập của app khi có khung, vẽ Modal báo chưa hỗ trợ khi không có.

## 3i. Bảng nhập dòng `BangDong` ở `@ketoan/ui-kit` (1.11.0-draft)
<!-- [2026-12-20 10:21 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt C: chữ chốt trước PR code (R-FLOW-2) (đóng góp) -->

**Vấn đề.** Bảng nhỏ trong form của Core (dòng hàng của phiếu, điều khoản, lịch kỳ) đã dùng `BangDong` (`apps/web/src/components/khung/BangDong.tsx`) qua SC-UI-4 lượt A, B. Bảng đó có dòng 27px, tiêu đề dính, cột số căn phải, dòng cộng, ô trống có câu, chiều ngang tối thiểu có cuộn ngang. Màn của module chỉ import `@ketoan/ui-kit`; ở đó chỉ có `DataGrid`. `DataGrid` là lưới danh sách: có lọc, sắp xếp, thiết lập cột, Xuất Excel. Dùng nó cho bảng nhập dòng thì sai: lọc / sắp xếp làm lệch chỉ số dòng mà ô nhập dùng để sửa. Vì vậy module vẫn tự viết `<table>` thô cho dòng hàng của phiếu. SC-UI-4 còn nợ 7 bảng nhập dòng ở 5 màn module chưa có người giữ chỗ (đề nghị điều chuyển, xuất điều chỉnh, hai màn POS, cấu hình thư viện).

**Lựa chọn.** Thêm hàm chuyển ở mặt tiền; bản thật là chính `BangDong` của app. Props là tập con của `BangDongProps` app. Đã loại ba cách:
- (a) cho module import thẳng `@/components/khung`: nới R-BOUND;
- (b) chép bảng vào ui-kit: hai bản, lệch CSS khung;
- (c) dùng `DataGrid` với ô nhập trong `render`: lý do ở trên.

```ts
export interface CotDong<T> {                 // = CotDong của app
  key: string;
  ten: ReactNode;                             // tiêu đề cột
  title?: string;                             // chú thích tiêu đề (bắt buộc khi ten không phải chữ)
  so?: boolean;                               // cột số: căn phải
  rong?: number | string;                     // độ rộng tối thiểu
  o: (dong: T, i: number) => ReactNode;       // ô; i = chỉ số dòng trong rows (không đổi vì không lọc / sắp xếp)
  oTitle?: (dong: T) => string | undefined;
  oClass?: (dong: T) => string | undefined;
  cong?: ReactNode;                           // ô ở dòng cộng; không cột nào có = không có dòng cộng
  an?: boolean;
}
export interface BangDongProps<T> {           // tập con BangDongProps của app
  rows: T[]; cot: CotDong<T>[]; rowKey: (dong: T, i: number) => string;
  rowClass?: (dong: T, i: number) => string | undefined; rowTitle?: (dong: T) => string | undefined;
  onRowClick?: (dong: T, i: number) => void; onRowDoubleClick?: (dong: T, i: number) => void;
  trong?: ReactNode;                          // câu khi không có dòng
  nhanCong?: ReactNode; dongThem?: ReactNode; // nhãn dòng cộng; một dòng cuối (vd nút "+ Thêm dòng")
  khoa?: boolean | string;                    // khoá cả bảng (chuỗi = lý do)
  rongToiThieu?: number | string; className?: string;
}
export function BangDong<T>(p: BangDongProps<T>): ReactElement;
```

| Điều | Quy ước |
|---|---|
| Dùng khi | bảng nhỏ nằm trong form / hộp thoại, có ô nhập hoặc thao tác theo dòng. Danh sách để xem, lọc, xuất thì dùng `DataGrid` (§3b) |
| Không có | lọc, sắp xếp, nhóm, thiết lập cột, Xuất Excel, định cột cuối. Cần thì đề xuất thêm vào hợp đồng, không tự dựng ở module |
| Chữ | tiêu đề, `title`, `trong` qua `useT` (§3e) |
| Khung chưa cấp | vẽ `<table className="grid">` tối giản cùng chữ ký (`rows` × `cot`), không vỡ màn |

**Ảnh hưởng (đề xuất, tệp mới `packages/ui-kit/src/bang-dong.ts`).** Chỉ thêm (minor, VER-1):
- kiểu + hàm chuyển ở tệp mới, tái xuất ở `packages/ui-kit/src/index.tsx`;
- ô tuỳ chọn `BangDong?` ở `UiKitImpl`; `apps/web/src/lib/uiKitHost.ts` cấp bản thật.

`BangDong` của app và module cũ không đổi. Màn đổi trong cùng PR code: `modules/de-nghi-dieu-chuyen/web/screens/DeNghiForm.tsx`, `modules/xuat-dieu-chinh/web/screens/PhieuXuatForm.tsx`, `modules/pos/web/screens/DieuChuyenDonTamPage.tsx`, `modules/pos/web/screens/HoaDonChoPage.tsx`, `modules/thu-vien/web/screens/CauHinhPanel.tsx` (bảng Lịch sử chỉ xem nên dùng `DataGrid`). Hai màn có người giữ chỗ (`modules/nhan-su/**`, `modules/thiet-lap/**`) và `modules/loyalty/web/screens/diem/ChuongTrinhModal.tsx` để người giữ chỗ đổi sau.

**Kiểm bằng.**
- typecheck.
- Test hàm chuyển: có khung thì vẽ `BangDong` của app; không có khung thì vẽ bảng tối giản.
- SC-UI-4 giảm, không thêm nợ SC-UI-1 / SC-UI-5.
- Ảnh chụp các màn đã đổi.

## 3j. Mã vạch `Barcode` ở `@ketoan/ui-kit` (1.12.0-draft)
<!-- [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: chữ đề xuất, chờ chủ dự án duyệt (đóng góp) -->

**Vấn đề.** Module cần in tem có mã vạch (Trace 3: tem VnUid). Khung đã có `Barcode` (`apps/web/src/components/print/barcode.tsx`) nhưng module không import được `apps/web/src/*` (R-BOUND). Chép bộ mã hoá Code 128 vào module thì có hai bản.

**Lựa chọn.** Thêm hàm chuyển ở mặt tiền, bản thật là `Barcode` của khung. Props: `value`, `height` (mm), `width` (CSS), `showText`. Khung chưa cấp: chỉ hiện mã bằng chữ.

**Ảnh hưởng.** Chỉ thêm (minor, VER-1): `packages/ui-kit/src/barcode.ts`, tái xuất ở `index.tsx`, ô tuỳ chọn `Barcode?` ở `UiKitImpl`, `apps/web/src/lib/uiKitHost.ts` cấp bản thật. Module cũ không đổi.

**Kiểm bằng.** typecheck; test hàm chuyển: có khung thì vẽ SVG, khung cũ thì hiện mã bằng chữ.

## 4. Hook

Hook là lời gọi **đồng bộ** trong giao dịch của Core, nên bị giới hạn chặt. Muốn phản ứng sau khi việc đã xong thì dùng [sự kiện](BIZCITY-EVENT-v1.md), không dùng hook.

| Hook | Khi nào | Module được làm | Thời gian tối đa |
|---|---|---|---|
| `masterdata.referenceCheck` | trước khi Core xoá một đối tượng (**có** 1.3.0: `defineHook`, `packages/platform/src/core/hooks.ts`; mặt hàng, chi nhánh: chưa gọi) | trả câu "đang dùng ở …" (vd `"2 hợp đồng"`) hoặc `null`; có câu thì Core từ chối xoá (`CONFLICT`). Chạy bằng vai trò `mod_<key>_rw`, chỉ đọc; module tắt ở đơn vị thì không hỏi | 200 ms |
| `ledger.previewSource` | Kernel dựng mô tả chứng từ gốc cho màn sổ (**chưa có**) | trả nhãn, đường dẫn | 100 ms |

Kiểm trước khi chứng từ **của chính module** chuyển trạng thái (vd tổng kỳ = giá trị hợp đồng) **không phải hook**: chứng từ của module do action của module chuyển (`loadWorkflow` + `plan`), nên kiểm ngay trong action đó và ném `Errors.validation` (1.3.0 bỏ `document.beforeTransition`).

Không có hook nào cho phép module: đổi bút toán, đổi tài khoản, chặn ghi sổ của module khác, sửa dữ liệu trong giao dịch của Core.

## 5. API

- **Thông báo trong ứng dụng** (năng lực `notify.inapp`, 1.3.0): `ctx.notify.send({ to: { permission } | { userId }, title, body?, link?, dedupeKey? })` trong action và subscriber; nguồn = module. Người dùng xem ở chuông trên thanh trên cùng (`GET /api/v1/notifications`, `POST /api/v1/notifications/read`). Không có cửa HTTP cho module gửi thông báo.

- Mọi route của module sinh từ action, nằm dưới `/api/v1/m/<key>/…` (phân hệ hiện có giữ đường dẫn cũ trong major 1).
- Module gọi action của module khác hoặc của Core bằng `ctx.actions.call(id, input)`: vẫn qua quyền, idempotency, bằng chứng như gọi từ ngoài, với `actor` là người dùng gốc và `via: 'module:<id>'`.
- Action công khai của Core cho module (v1): `core.partner.upsert`, `core.product.upsert` (**có** 2026-11-02 — `POST /api/v1/partners/upsert`, `/products/upsert`, quyền `catalog:write`, dùng cho `seed[]`; `core.partner.upsert` nhận thêm `createdBy` tuỳ chọn — tên người tạo ở hệ thống gửi sang, chỉ ghi khi tạo mới, 2026-11-25 <!-- [2026-11-25 04:45 PM Võ Hoàng] NT-BH-035 — createdBy của core.partner.upsert (đóng góp) -->), `core.partner.get`, `core.product.get`, `core.branch.list`, `core.payment-method.list`, `core.notify.send` (thông báo trong ứng dụng; qua Cell nếu có).

## 6. Quyền và cấu hình

- Quyền: khai ở `permissions[]` của manifest, tiền tố `<key>:`; Core gộp vào registry khi bật module; vai trò mặc định gán theo `roles`. Màn "Phân quyền" hiện quyền theo nhóm module.
- Cấu hình: khoá `bizcity.<key_>.<tên>` khai trong registry ([BIZCITY-SETTINGS-MATRIX-v1.md](BIZCITY-SETTINGS-MATRIX-v1.md)) với kiểu, mặc định, phạm vi (đơn vị / chi nhánh / người dùng). Đọc bằng `ctx.settings.get()`; không đọc / ghi `tenants.settings` trực tiếp.

## 7. Luật

| Mã | Cấp | Luật | Kiểm bằng |
|---|---|---|---|
| STD-EXT-1 | 0 | Module chỉ cắm vào điểm có trong §3–§6 (app ngoài tiến trình: §3a). Không vá, không ghi đè thành phần Core, không monkey-patch | CONF-STATIC-1, CONF-MAN-7 |
| STD-EXT-2 | 0 | Hook không ghi dữ liệu, không gọi mạng, chạy trong thời gian tối đa; quá giờ = coi như không có ý kiến (`referenceCheck` quá giờ = **chặn xoá**, an toàn) | CONF-RUN-15 |
| STD-EXT-3 | 1 | Màn và slot chỉ import `@bizcity/ui-kit`, `@bizcity/module-sdk/web` và thư viện ngoài | CONF-STATIC-1 |
| STD-EXT-4 | 1 | Module có tham chiếu mã danh mục chuẩn (STD-DATA-6) phải khai `masterdata.referenceCheck` | CONF-MAN-8 |
| STD-EXT-5 | 1 | Chức năng dùng AI (`ai.cell`) phải có đường lui khi không có Cell: ẩn nút hoặc báo "Cần kết nối Bizcity Cell", không lỗi | CONF-RUN-16 (chạy không có Cell) |
| STD-EXT-6 | 2 | Văn bản giao diện tiếng Việt có dấu; mã màn (vd `HD01`) theo quy ước đặt tên | review |

## 8. Kiểm tương thích

Bộ tương thích (`tests/conformance/`, chạy bằng `bizcity ketoan module check`) là **hợp đồng ngược**: Core hứa mọi bản phát hành trong major 1 đều qua bộ này với mọi module đã qua nó trước đó.

| Nhóm | Kiểm |
|---|---|
| Khởi động | bật module trên Core sạch; tắt; bật lại; không lỗi, không cảnh báo năng lực |
| Migration | chạy trên CSDL rỗng và trên CSDL mẫu có dữ liệu của bản module trước |
| Quyền | mỗi action: không quyền → 403; khác đơn vị → không thấy dữ liệu |
| Idempotency | mỗi action ghi: gửi 2 lần cùng khoá → 1 kết quả, 1 bằng chứng |
| Sự kiện | mỗi subscriber: giao 2 lần → 1 hiệu ứng |
| Sổ cái | sau toàn bộ kịch bản: `assertLedgerInvariants` (Nợ = Có, số dư khớp, đảo một lần) |
| Slot | dựng từng slot với props mẫu, không ném lỗi |
| Không Cell | toàn bộ kịch bản trên chạy khi không có biến Cell |

Danh sách đầy đủ có mã: [../standard/CONFORMANCE.md](../standard/CONFORMANCE.md).

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
