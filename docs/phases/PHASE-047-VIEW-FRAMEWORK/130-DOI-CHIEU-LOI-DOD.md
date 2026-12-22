# PHASE-047 · 130 — Thành phần lõi so với tiêu chí "xong" của v0.9 §16.2
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, việc S047-3 (đối chiếu thành phần lõi với v0.9 §16.2) trong checklist; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3 (P2): đối chiếu thành phần @bizcity/web-shell 0.8.0 (và mảnh mới của 0.8.2) với DoD v0.9 §16.2; chốt mục UNKNOWN SelectionModel (đóng góp) -->

**Câu hỏi:** những thành phần của lõi mà [20](20-DOI-CHIEU-v0.9.md) ghi "E — lõi có" đã đạt tiêu chí "xong" của [v0.9 §16.2](00-CHUAN-VIEW-FRAMEWORK-v0.9.md) chưa? Đây là điều kiện để app dùng thẳng thành phần đó (REUSE / MIGRATE) mà không phải tự vá.

**Trả lời ngắn:**
- Chưa có thành phần nào đạt đủ chín tiêu chí.
- Bốn tiêu chí lõi làm tốt cho cả gói:
  - kiểu TypeScript + TSDoc;
  - token CSS, có phép kiểm chặn;
  - chữ qua i18n, có test bản `en`;
  - CHANGELOG + phiên bản.
- Bốn tiêu chí không thành phần nào có:
  - test thao tác thật (bấm / gõ phím trên DOM);
  - kiểm trợ năng tự động;
  - so ảnh hồi quy;
  - người phụ trách (owner).
- Trợ năng có lỗ cụ thể ở 0.8.0:
  - hộp thoại không giữ con trỏ bên trong;
  - `DateRange` có nhãn nhưng nhãn không gắn vào ô;
  - `Field` không nối câu lỗi với ô nhập.
- 0.8.2 vá được một phần: `DialogHost` có giữ con trỏ, các mảnh mới có test mô hình cho đường phím.
- **SelectionModel: P (có một phần), không còn UNKNOWN.** Chi tiết ở §4.

## 1. Cách đo

- **Nguồn:** open-silk thẻ `v0.8.0` (`22463505`, bản app đang ghim ở `package.json`). Mảnh mới của thẻ `v0.8.2` (`ca8eebe5`) đo riêng ở §3, vì lúc đo app chưa nâng ghim (dòng NANG-LOI-082 đang làm).
- **Cập nhật 14/12 (S047-30):** app đã ghim 0.8.2 (PR #1764). Câu "chưa ghim" ở đây là lúc đo, không còn đúng. `LineGrid`, `ScopeSelector`, `DialogHost` đã nối vào cửa `@/components/khung`; `hoiXacNhan` / `thongBao` vẽ bằng `DialogHost`. <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) -->
- **Quét thô:** [`cong-cu/quet-dod-loi.mjs`](cong-cu/quet-dod-loi.mjs). Công cụ này chỉ chỉ chỗ cần đọc, không chấm điểm.

  ```bash
  git -C ../open-silk worktree add --detach <thư mục> v0.8.0
  node docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/quet-dod-loi.mjs <thư mục> --bo 080   # mảnh 0.8.2: thẻ v0.8.2, --bo 082
  ```

- **Đọc tay:** mọi ô ✔ / ◐ / ✘ ở §2 đều đã đọc mã. Chỗ dẫn chứng ghi theo tệp trong `packages/web-shell/src/` ở thẻ `v0.8.0`.
- **Ký hiệu:** ✔ đạt · ◐ một phần (ghi thiếu gì) · ✘ không có · — không áp dụng cho thành phần này.

## 2. Hai mươi thành phần "E" của 0.8.0

### 2.1. Tiêu chí đạt chung cho cả gói

| Tiêu chí §16.2 | Kết luận | Bằng chứng |
|---|---|---|
| Public API, kiểu, props có tài liệu | ◐ | Mọi export có kiểu TS, TSDoc và nhãn `@bizcity-role` (CHANGELOG 0.8.0-beta.22, mục META-2: 990 tên). **Thiếu:** ảnh bề mặt công khai `docs/trust/be-mat-cong-khai.json` của open-silk chưa có tên nào của web-shell (bộ quét chỉ theo `@bizcity/platform`, `@bizcity/contracts`), nên đổi chữ ký props không bị bắt ở đó. Đính chính: `docs/scoreboard/api-surface.json` đã có 20 đường con của web-shell (đo open-silk `9e1b9b61`, 22/12). Việc đưa web-shell vào ảnh bề mặt: VFER-024 đợt E. <!-- [2026-12-22 03:20 PM Võ Hoàng] PHASE-047 — VFER-024: sửa dòng bề mặt công khai (api-surface đã có web-shell, be-mat chưa) (đóng góp) --> Đợt E đã mở open-silk #912 (96 tên web-shell kèm chữ ký), chờ lane T duyệt; khi gộp thì đổi chữ ký props sẽ hiện "ĐỔI" ở `be-mat --check`. <!-- [2026-12-22 04:03 PM Võ Hoàng] PHASE-047 — VFER-024 đợt E chờ lane T (đóng góp) --> |
| Token, không style viết thẳng | ✔ | `test/kiem-css.test.mjs` chạy `--check` trên `dist` của gói: màu cứng và màu dự phòng (L-24), lớp không tiền tố `bz-` (L-26) đều đỏ. Bộ quét: 0 màu cứng trong thân 20 thành phần. |
| Changelog, phiên bản, ghi chú nâng cấp, owner | ◐ | Có `CHANGELOG.md` ở gốc, theo bản; gói `0.8.0`. Ghi chú nâng cấp theo bản, không theo thành phần. **Không có owner:** không có `CODEOWNERS`, không có trường người phụ trách. |
| Không chữ viết thẳng; vẽ đúng `vi` / `en`; không provider ra tiếng Việt | ✔ | Chữ đi qua `useText` / `useT`. `test/i18n-shell.test.mjs` có ba ca: bộ khoá `vi` và `en` trùng nhau; không có provider thì ra tiếng Việt; provider `en` vẽ `ListScreen`, `FormSheet`, `State`, `DashboardScreen`, chân trang bằng tiếng Anh. Bộ quét thấy 4 dòng chữ Việt ở `SavedViews`: đều là khoá nội bộ (`'đọc' \| 'lưu' \| 'xoá'`), `sharedViewsError` đổi qua `t()` trước khi hiện (`saved-views-model.ts:202`). |
| Test đơn vị · test thao tác · ví dụ | ◐ | 84 tệp test, tất cả dựng HTML tĩnh bằng `renderToStaticMarkup` (vd `test/bang-luoi.test.mjs`). Một phần logic tách thành hàm thuần có test: `modalKey`, mô hình lưới. **Không có test thao tác trên DOM** (không jsdom, không bấm / gõ phím thật). Ví dụ là kịch bản chụp `test/chup/*.mjs`: minh hoạ, chạy riêng ngoài bộ test. |
| Responsive, bằng chứng hồi quy hình | ◐ | CSS có `@media` cho `bz-btn`, `bz-grid` (≤ 640 px bảng thành thẻ theo nhãn cột), `bz-fl`, `bz-modal`, `bz-panel`, `bz-field`, `bz-list`. **Không có so ảnh hồi quy:** `test/chup/chup-ui-kit.mjs` chụp bằng Edge chế độ không giao diện (máy tính + điện thoại), không có mốc, không có phép so. |
| Kiểm trợ năng tự động | ✘ | Không có axe hay công cụ tương đương trong test của gói. |

### 2.2. Tiêu chí đọc theo từng thành phần

Cột **Phím / trợ năng** và **Trạng thái** đọc tay. Cột **Test** là số tệp test (không kể ảnh chụp) có gọi thành phần.

| Thành phần (tên v0.9) | Trạng thái (loading / empty / error / disabled / invalid / selected) | Phím / trợ năng | Quyền / bất đồng bộ / lỗi | Test | Ảnh chụp |
|---|---|---|---|---|---|
| `Btn` (Button) | ✔ `busy`, `disabled` | ✔ `<button>` gốc, `aria-busy` (`ui-kit.tsx:63`); `Locked` nói lý do khoá và cách mở | — | 3 | ✔ |
| `DataGrid` (DataGrid, ColumnHeader, GridCell) | ◐ trống (`emptyText`), dòng chọn, ô lọc sai (`aria-invalid`); **không có trạng thái đang tải** — màn tự vẽ | ◐ `aria-sort` ở tiêu đề, `aria-selected` ở dòng, ô lọc Enter / Esc (`data-grid.tsx:341`). **Không đi dòng bằng phím** (VFER-012, open-silk #711) | ◐ chế độ máy chủ báo lỗi lọc theo ô; không có quyền | 5 | ✔ (`thu-bang-luoi`) |
| `ColumnFilterPop` (ColumnFilter) | — | ◐ ô chọn phép lọc có `aria-label` (`components.tsx:940`); không xử lý phím riêng | — | 1 | ✘ |
| `Pager` (Pagination) | ✔ `disabled` ở hai đầu | ✔ `<nav aria-label>`, nút có nhãn (`ui-kit.tsx:128`) | — | 2 | ✔ |
| `Search` (GlobalSearch) | ◐ không có `disabled` | ✔ `aria-label` theo nhãn / chỗ gợi ý (`ui-kit.tsx:102`) | — | **0** | ✔ |
| `DateRange` (DateRangeFilter) | ◐ không báo từ > đến (chỉ đặt `min`) | ✘ có `<label>` nhưng không gắn vào ô (thiếu `htmlFor` / `id`): ô chọn kỳ và hai ô ngày không có tên trợ năng (`filter-kit.tsx:305-313`) | — | 1 | ✘ |
| `FilterLayout` (FilterBar) | — | ◐ | — | 1 | ✘ |
| `SavedViews` (SavedFilters) | ✔ tải / lỗi / bận / khoá | ◐ nhiều `aria` (20), không xử lý phím riêng | ✔ lỗi máy chủ theo mã (`FORBIDDEN`, `VALIDATION_ERROR`) kèm mã yêu cầu | 3 | ✘ |
| `Modal` | ◐ `disabled`, chế độ xem khoá sửa; không có `busy` | ◐ `role="dialog"` `aria-modal`, Esc / Ctrl+S, hộp lồng nhau chỉ hộp trên cùng nhận phím (`form-kit.tsx:259`). **Không giữ con trỏ trong hộp, không trả con trỏ về chỗ cũ khi đóng** | — | 1 | ✘ |
| `Confirm` (ConfirmDialog) | ✔ `busy`, gõ lại chữ để xác nhận | ◐ `role="alertdialog"`, Esc (`ui-kit.tsx:329`). Không giữ con trỏ | — | 2 | ✔ |
| `Sheet` (SideSheet) | ✔ lỗi trong sheet, `busy` | ◐ `role="dialog"`, Esc, khoá cuộn, con trỏ vào ô đầu (`useSheetBehavior`, `ui-kit.tsx:290`). Không giữ con trỏ, không trả về | — | 3 | ✔ |
| `Field` (FormField) | ✔ lỗi, bắt buộc | ◐ câu lỗi `role="alert"` nhưng không nối với ô (không `aria-describedby` / `aria-invalid` trên ô); nhãn chỉ gắn khi màn truyền `htmlFor` (`form-kit.tsx:44`) | — | 1 | ✘ |
| `ListScreen` (ListView) | ✔ đủ sáu | ◐ 20 `aria`; đi dòng bằng phím theo `DataGrid` (chưa có) | ✔ gọi action, lỗi theo phong bì lõi, nút không có quyền không hiện | 19 | ✘ |
| `DashboardScreen` (DashboardView) | ◐ khung tải (`bz-skeleton`) | ◐ không có `aria` riêng; nút gốc | ✔ gọi action | 5 | ✔ |
| `Loading` (LoadingState) | ✔ | ✔ `role="status"` `aria-busy` (qua `State`) | — | 1 | ✘ |
| `Empty` (EmptyState) | ✔ | ✔ hình `aria-hidden` | — | 1 | ✘ |
| `ErrorBox` (ErrorState) | ✔ | ✔ `role="alert"` (qua `State`) | ✔ gợi ý + mã + mã yêu cầu | 1 | ✘ |
| `State` (Skeleton) | ✔ tải / trống / lỗi / không quyền | ✔ | ✔ | 2 | ✔ |
| `Toast` | — | ✔ `role="status"` / `"alert"` theo loại | — | **0** | ✔ |
| `KpiStrip` (đích thay `KpiCards`) | ◐ | ◐ 5 `aria` | — | 1 | ✘ |

`ColumnHeader` và `GridCell` nằm trong `DataGrid`, nên 21 tên E của [20](20-DOI-CHIEU-v0.9.md) ứng với 19 thành phần đầu bảng. `KpiStrip` được thêm vì [20](20-DOI-CHIEU-v0.9.md) đã chọn nó làm đích thay `KpiCards`.

### 2.3. Ảnh hưởng tới quyết định REUSE / MIGRATE ở [20](20-DOI-CHIEU-v0.9.md)

- **Không đổi quyết định nào.** Các lỗ trên đều thuộc lõi; app không tự vá khi chuyển sang (R-VF, Core Admission).
- **Khi chuyển màn sang `Modal` / `Sheet` / `Confirm` của 0.8.0** (lượt 9d / 9f), màn mất cách giữ con trỏ mà màn tự có (nếu có). Nên chuyển thẳng sang `DialogHost` của 0.8.2 (§3) sau khi nâng ghim, không qua `Modal` 0.8.0.
- **`DateRange`** (lượt 9e): lỗi nhãn là lỗi lõi. Ghi ứng viên VFER-022 (§5); app không bọc thêm nhãn riêng.

## 3. Mảnh mới của 0.8.2 (VFER-001…008; app ghim từ 14/12, #1764)

| Thành phần | VFER | Điểm cộng so với 0.8.0 | Còn thiếu theo §16.2 |
|---|---|---|---|
| `DialogHost`, `confirmDialog` / `alertDialog` / `promptDialog` | 007 | **Giữ con trỏ** (`useDialogFocus`: Tab vòng trong hộp, trả con trỏ về chỗ cũ, `dialog-host.tsx:93`); máy trạng thái hộp thoại có test (`vfer-mo-hinh`: bẩn thì hỏi, gửi hai lần là một) | test thao tác DOM; `DialogHost` không có test vẽ riêng |
| `LineGrid` | 005 | Enter / Tab / Esc, lỗi theo ô từ `error.fields`, chỉ đọc; đường phím có test mô hình (`line-grid-model.ts`) | test thao tác DOM |
| `ListToolbar`, `RowActionMenu`, `BulkActionBar` | 003 | menu dòng có `role`, đi bằng phím; nút khoá nói lý do; quyền ẩn hoặc khoá | ba tên chưa có trong tài liệu (bộ quét: 0) |
| `QuickView`, `SplitPane` | 004 | phím đổi cỡ khung chia, nhớ theo máy; không chớp dữ liệu dòng cũ | `SplitPane` chưa có test vẽ |
| `ScopeSelector`, `ScopePanel` | 002 | cây có `role="tree"`, `aria-checked="mixed"` | — |
| `DocumentHeader`, `DocumentTabs`, `DocumentSummary`, `ValidationSummary`, `DocumentActionBar`, `AttachmentPanel` | 008 | thẻ có `aria` + phím; lỗi thành nút nhảy tới ô | `DocumentHeader`, `AttachmentPanel` chưa có test |
| `GridFooter` | 001 | tổng ghi phạm vi ("Trang này" khi máy chủ không có tổng theo bộ lọc, "Đã chọn" khi có dòng tích); test qua `DataGrid` (`vfer-ve` #700) | chưa có tài liệu (bộ quét: 0) |

Cả 17 tên vẫn thiếu ba thứ chung của gói: test thao tác DOM, kiểm trợ năng tự động, so ảnh hồi quy. Ảnh minh hoạ: `test/chup/thu-vfer.mjs`.

## 4. Chốt mục UNKNOWN: SelectionModel → **P**

Đọc `data-grid.tsx` ở `v0.8.0`:

- **Có — dòng đang chọn (một dòng):** bấm dòng ⇒ lớp `bz-selected` + `aria-selected`, gọi `onSelect(row)` (dòng nhóm trả `null`) (`data-grid.tsx:362-364`).
- **Có — tích nhiều dòng:** `selection?: { ids, onChange, label }` (`data-grid.tsx:77`). Có cột ô tích đầu bảng, `aria-label` theo từng dòng; ô trống ở tiêu đề, hàng lọc và dòng tổng. Test: `test/bang-luoi-may-chu.test.mjs` ("tích chọn hàng loạt").
- **Không có:**
  - ô "chọn tất cả" ở tiêu đề (`data-grid.tsx:318` vẽ `<th>` trống);
  - chọn một dải bằng Shift;
  - chọn bằng bàn phím (VFER-012, open-silk #711);
  - dòng nhóm vẫn có ô tích;
  - tổng theo dòng đã chọn: 0.8.0 chưa có; 0.8.2 có ở `GridFooter` (VFER-001, phạm vi `selected`).

[20 §1](20-DOI-CHIEU-v0.9.md) đổi dòng SelectionModel từ UNKNOWN sang **P**, quyết định **REUSE** (`selection` cho thao tác hàng loạt, cùng `BulkActionBar` của 0.8.2). Phần thiếu ghi ứng viên VFER-023.

## 5. Ứng viên VFER (chưa gửi)

Ghi để khỏi đo lại. Gửi khi một màn của app thật sự cần, theo [50 §2](50-VFER.md):

**Đổi mã 15/12:** bản đầu của mục này dùng VFER-013…017, trùng mã i18n đã công bố ở [50](50-VFER.md) (VFER-013 đọc số theo ngôn ngữ, đã vào lõi #719 …). Mã đã công bố giữ nguyên; ứng viên View đổi sang VFER-022…026 theo thứ tự cũ (013→022, 014→023, 015→024, 016→025, 017→026) và ghi vào sổ chung 50. <!-- [2026-12-15 01:20 AM Võ Hoàng] PHASE-047 — W0: đổi mã ứng viên View VFER-013…017 (trùng mã i18n đã công bố ở 50) sang VFER-022…026 (đóng góp) -->

| Ứng viên | Lỗ | Thành phần |
|---|---|---|
| VFER-022 | nhãn không gắn vào ô: `DateRange` không có `htmlFor` / `id`; `Field` không đặt `aria-describedby` / `aria-invalid` | `DateRange`, `Field` |
| VFER-023 | chọn tất cả ở tiêu đề, chọn dải bằng Shift, bỏ ô tích ở dòng nhóm | `DataGrid` `selection` |
| VFER-024 | hạ tầng kiểm cho gói: test thao tác DOM, kiểm trợ năng tự động, so ảnh với mốc, owner theo thành phần, đưa web-shell vào ảnh bề mặt công khai | cả gói |
| VFER-025 | hộp bật định vị tuyệt đối trong khung cha: bảng lọc trái của app (`.rp-panel`, `overflow: hidden`) cắt mất hộp. Cần vẽ ra ngoài khung (portal / `position: fixed` theo nút), hoặc chế độ `ScopePanel` nằm sẵn trong bảng lọc mà Áp dụng do nút Tìm kiếm của bảng gọi. Gặp khi nối ở S047-30 <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) --> | `ScopeSelector` |
| VFER-026 | `promptDialog` chỉ có `required`, chưa có số ký tự ít nhất (lý do huỷ / bỏ duyệt). App vẫn giữ `hoiNhap` riêng vì thiếu điều này <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) --> | `promptDialog` |

`Modal`, `Sheet` và `Confirm` không giữ con trỏ, nhưng không cần ứng viên riêng: 0.8.2 đã có `DialogHost` (§3).
