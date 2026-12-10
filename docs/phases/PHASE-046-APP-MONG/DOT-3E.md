# PHASE-046 · S046-9 — web lên gói UI của lõi (đợt 3e, phía app)
<!-- [2026-12-10 01:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9 chốt thiết kế phía app: lát 0 nối token, chia lượt 9a…9h theo §3b của lõi -->

**Người đọc:** đội open-ketoan (làm, rà), lane R (S046-17), người đóng góp đang giữ tệp web dùng chung.
**Đo trên:** open-ketoan `origin/dev` (lõi `0.8.0-beta.15`); open-silk `origin/main` `58f5795b`.
**Nguồn chuẩn:** kế hoạch của lõi [docs/ui/CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN.md](https://github.com/hoanganh8389/open-silk/blob/main/docs/ui/CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN.md) (Q-UI-1…5 đã chốt). Tài liệu này chỉ ghi phần **app** làm.

## 1. Hiện trạng

- Lõi đã làm xong sáu lát §3b (open-silk #490…#500), có trong `@bizcity/web-shell` beta.15: `ui-kit` (`Loading` / `ErrorBox` / `Empty` / `PageHeader`), `data-grid` + `grid-model` + `format`, `form-kit`, `date-model` + `filter-kit`, `picker-kit`, `nav-kit`, `dock-kit`.
- App đã có `@bizcity/web-shell` ở `package.json` gốc (đã dùng `inspector-bar`). `apps/web/package.json` chưa khai, nhưng tệp này thuộc S046-17 nên lượt 9a không sửa. Gói vẫn nạp được vì đã kéo lên gốc `node_modules`.
- **Lát 0 chưa làm:** CSS của lõi chưa nạp, và token `bz-*` chưa nối vào màu của app.

## 2. Lát 0: nối token (chốt cách làm)

- Nạp CSS thành phần của lõi bằng `UiKitStyles({ tokens: false })`. **Không** nạp `TOKENS_CSS`, vì bảng màu của lõi sẽ đè `:root` của app.
- Tệp `apps/web/src/styles/bz-cau-noi.css` đặt token lõi bằng biến của app. Ví dụ: `--foreground: var(--ink-900)`, `--primary: var(--brand-600)`, `--border: var(--line)`, `--destructive: var(--bad)`. Nhờ vậy, đổi tông `gd-xanh` / màu gốc `giaoDien` là thành phần lõi đổi theo.
- **Ba tên trùng** giữa hai bên:
  - `--radius`, `--shadow`: giữ giá trị của app. Thành phần lõi sẽ vẽ theo bo góc / bóng của app; đây là ý muốn "giữ nguyên giao diện đang thấy".
  - `--accent`: app dùng làm màu nhấn đậm, lõi dùng làm nền nhạt. Chỉ ghi đè trong phần tử lõi: `[class^="bz-"], [class*=" bz-"] { --accent: … }`. Lát 1 chỉ có phần tử lá nên không ảnh hưởng. Tới lát 4–6 (hộp, khung chứa nội dung của app), lượt đó phải kiểm lại.

## 3. Chia lượt (mỗi lượt một claim, một PR vào `dev`)

Cách đổi rẻ nhất: **giữ tên và tham số cũ, chỉ đổi nguồn cung** trong tệp gốc của app (`components/ui.tsx`…). Không sửa 246 tệp nơi dùng ở lần đổi đầu.

| Lượt | Lát lõi | Phạm vi app | Chờ |
|---|---|---|---|
| **9a** | 0 + 1 | `styles/bz-cau-noi.css` (mới), `main.tsx` (nạp CSS), `components/ui.tsx`: `Loading` / `ErrorBox` / `Empty` vẽ bằng lõi (`ErrorBox` đưa `SuaNhanhLoi` vào chỗ cắm `fix`; `Empty` giữ câu mặc định của app), test | — |
| 9b | 2 | `components/PageHeader.tsx` bọc `PageHeader` lõi; tra tên màn / dữ liệu mặc định ở lại app | 9a |
| 9c | 3 | `components/DataGrid.tsx` → `data-grid` (chế độ trên máy); xuất Excel qua `onExport` = `excelChuan`; `lib/format.ts` gộp phần chung | 9a; claim đang chạm `DataGrid` nhả |
| 9d | 4 | `Modal` / `Field` / `NumInput` / `Money` / `useViewAgain` → `form-kit`; `VoucherFrame` ở lại app; kiểm lại `--accent` | 9a |
| 9e | 5 | `filters` / `DateRange` / `ListPicker` → `filter-kit`, `picker-kit`; `AccountPicker`, `BranchSelect` ở lại app | 9d; NT-DM-021 (`nhapExcel`), NT-BH-045 (`tradeDocs`) nhả |
| 9f | 6 | `SideNav` / `TabWorkspace` / `WindowDock` / `MenuSearch` → `nav-kit`, `dock-kit`; `AppLayout` là keo, ở lại | 9d |
| 9g | — | `uiKitHost` (`provideUiKit`) trỏ bản lõi cho 66 tệp module | S046-17 đổi tên `@ketoan/ui-kit` xong |
| 9h | — | 3f: công cụ quy trình (CLAIMS, bảng việc, R-SIG) → open-hub (Q046-4); công cụ đo tiết kiệm → opensilk-benchmarks | claim ở repo đích |

Sau 9a, lượt **S046-5e** (ThongBao, ConfigCenter, TraMa, NhapExcelWizard, KpiCards → màn lõi) hết chặn phía web: màn lõi đã có CSS và token.

## 4. Cổng mỗi lượt

- Typecheck, selfcheck, kiem-chuan.
- Test đơn vị cho tệp đổi nguồn: vẽ bằng `react-dom/server`, kiểm tên lớp và câu chữ, không cần trình duyệt.
- Chụp màn trước / sau trên một màn danh sách và một màn phiếu (chủ duyệt màu).
- Xoá bản riêng của app ngay trong lượt đổi nguồn, không để hai bản song song (§4 của lõi).
- Sửa lỗi / tính năng của thành phần đã chuyển làm ở open-silk, không làm ở app.

## 5. Đo khi làm (2026-12-10) <!-- [2026-12-10 05:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9a xong -->

- **9a xong:** #1257 vào `dev`. Lát 0 (`styles/bz-cau-noi.css`, `UiKitStyles tokens={false}`) và lát 1 (`Loading` / `ErrorBox` / `Empty`). Đổi giao diện: báo lỗi từ dải đỏ `alert-bad` thành khối lỗi của lõi (mã lỗi · mã yêu cầu).
- **9b chờ lõi:** open-silk #593. Khoảng 20 luật CSS của app (ẩn Làm mới / In / Hướng dẫn khi màn có nút riêng, `khung.css` thay đầu trang) bám tên lớp nút của `PageHeader` app; nút của lõi chưa có lớp riêng. Bố cục in và tên tệp xuất của `DataGrid` chuyển được ngay sang `bz-page-*`.
- **9c, 9d chờ lõi:** open-silk #594. Sau khi lõi chép (08/12), người đóng góp thêm vào bản app: `DataGrid` `defaultGroups`, `gon`, `khongChan`, `columnsRef` (13 tệp dùng); `Modal` `wide`, `small`. Từ 08/12 có 5 commit của người đóng góp sửa các tệp này.
- **Chặn lệch tiếp:** theo §4 bước 4 của lõi, tính năng mới cho thành phần đã chép (`DataGrid`, `Modal`, `Field`, `NumInput`, `PageHeader`, bộ lọc, bộ chọn, khung app) gửi vào open-silk, không thêm vào bản app. Cần chủ dự án báo người đóng góp.
