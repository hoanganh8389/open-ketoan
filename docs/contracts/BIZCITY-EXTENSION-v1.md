# `bizcity_extension@1` — Extension Contract
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 1.1.0-draft: §3a khung nhúng app ngoài tiến trình (ADR-0011 mức 2) — iframe sandbox, vé ≤ 5 phút, giao thức postMessage đóng, kiểm origin hai chiều -->
<!-- [2026-11-02 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 1.2.0-draft: core.partner.upsert / core.product.upsert có; @bizcity/module-sdk/web (defineWebModule, WEB_SLOTS) -->

<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4: 1.3.0-draft — hook masterdata.referenceCheck có (trả câu báo); document.beforeTransition bỏ (kiểm trong action của module); ctx.notify; slot partner.detail.tab, dashboard.widget vẽ được -->

<!-- [2026-11-12 09:10 PM Võ Hoàng] POS-UIKIT — 1.4.0-draft: §3b thành phần @bizcity/ui-kit mở rộng (bảng lưới, thẻ chỉ số, bộ tham số kỳ / chi nhánh, ô chọn) cho màn module giống màn Core (đóng góp, chờ chủ dự án duyệt) -->

<!-- [2026-11-21 07:58 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft: §3c khung phiếu DocSheet / DocSheetPanel ở @bizcity/ui-kit cho form chứng từ của module, cùng mẫu phiếu mua (đóng góp, chờ chủ dự án duyệt) -->

<!-- [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft: §3d ô ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ (NgayInput · GioInput · NgayGioInput) ở @bizcity/ui-kit, thay ô gốc type="date|time|datetime-local" (đóng góp, chờ chủ dự án duyệt) -->
> **Phiên bản:** 1.6.0-draft · 2026-12-07 · **Trạng thái:** Đề xuất · **Thuộc:** [Standard v1](../standard/README.md) (hợp đồng 7/7)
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
| `DataGrid<T>` | `components/DataGrid` | `rows`, `columns: GridColumn<T>[]`, `rowKey`, `storageKey?`, `onRowClick?`, `onRowDoubleClick?`, `rowClassName?`, `emptyText?`, `maxHeight?`, `exportName?`, `exportTitle?`, `footerLabel?`, `note?`. `GridColumn<T>` = `key`, `header`, `type?` (`text`·`code`·`number`·`money`·`price`·`qty`·`date`·`datetime`·`check` — đúng ColType của DataGrid; `date` hiện dd/mm/yyyy, `datetime` dd/mm/yyyy HH:mm giờ Việt Nam, sắp / lọc theo giá trị gốc, Excel ô ngày thật — NT-BH-098) <!-- [2026-12-07 11:32 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H1: GridColType thêm datetime (đóng góp) -->, `value?`, `render?`, `sum?`, `width?`, `hidden?`, `noFilter?`, `noSort?`, `bold?` |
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
