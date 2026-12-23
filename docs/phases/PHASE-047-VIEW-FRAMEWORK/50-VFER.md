# PHASE-047 · 50 — VFER: đề xuất năng lực View Framework
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: quy trình VFER gắn vào Core Admission / Lõi trước của lõi; sổ VFER-001…008 (nháp); sổ component (đóng góp) -->

VFER (View Framework Enhancement Request) **không** phải quy trình thứ hai bên cạnh "Lõi trước" (AGENTS.md, `bizcity_core_first@1`). Nó là mẫu điền sẵn cho đường **A — đề xuất vào lõi** khi năng lực là giao diện. Chỗ làm mã luôn là open-silk `packages/web-shell`; open-ketoan chỉ đổi nguồn cung sau khi lõi phát hành.

## 1. Khi nào mở VFER

1. Đã tra lõi đúng bản ghim (`node ../bizcity-platform/tools/library-agent.mjs search "<ý định>" --release <bản ghim> --receipt`, đọc `node_modules/@bizcity/web-shell/src`), không có hoặc chỉ có một phần.
2. Không làm được bằng ghép / props / chỗ cắm (slot) / `render` hiện có.
3. ≥ 2 app cần (open-ketoan + open-cake / open-kiot / máy bán…) **hoặc** là hạ tầng chung. Một app cần mà rõ phổ thông ⇒ đường **B** (`src/core-candidate/`, dấu `@bizcity-core-candidate`), không viết bản riêng trong `components/`.
4. Chỉ một nghiệp vụ kế toán cần ⇒ đường **C**, ở lại app (vd `AccountPicker`, `VoucherFrame`).

## 2. Mẫu VFER

```text
VFER-<số> — <tên>
Trạng thái: nháp | đã gửi (link open-silk) | lõi nhận | lõi từ chối | đã phát hành (<bản>) | app đã đổi nguồn
Năng lực: <một câu>
Ca dùng: <màn / app, có ví dụ số liệu nếu liên quan>
Đã xem ở lõi: <đường con web-shell + export> — vì sao chưa đủ
API đề xuất: <props / hợp đồng, tương thích ngược thế nào>
A11y: <phím, tiêu điểm, nhãn>
Test: <ca bắt buộc>
Ảnh hưởng chuyển: <tệp app sẽ xoá / đổi nguồn>
Người đề xuất · người nhận ở lõi · tiêu chí nghiệm thu
```

## 3. Sổ VFER
<!-- [2026-12-14 12:04 PM Võ Hoàng] PHASE-047 — S047-2: gửi VFER-001, 002, 007 (đóng góp) -->
<!-- [2026-12-14 09:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — VFER-001…008: lõi nhận (open-silk #712) và phát hành ở 0.8.2; app chưa đổi nguồn màn nào; VFER-009…012 còn chờ -->
<!-- [2026-12-15 05:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — VFER-009…012 (open-silk #721) và VFER-013 (open-silk #719) phát hành ở 0.9.0; open-ketoan ghim 0.9.0 (#1863); app chưa đổi nguồn màn nào -->

| Mã | Năng lực | Lõi đang có | Ca dùng ở open-ketoan | Trạng thái |
|---|---|---|---|---|
| VFER-001 | Dòng tổng có **phạm vi** (`page` / `filtered` / `selected`) + nhãn rõ "Trang này" / "Toàn bộ kết quả" | `columnSum` trên dòng đang có | danh sách chứng từ mua / bán: tổng tiền khi máy chủ phân trang (rủi ro §6 của kế hoạch lõi) | đã phát hành (0.8.2) — [open-silk #700](https://github.com/hoanganh8389/open-silk/issues/700), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-002 | Bộ chọn phạm vi tổ chức: chi nhánh + kho, Cây / Danh sách / Kho, ba trạng thái tích, nháp ⇄ áp dụng, tìm giữ cây, chỉ đang dùng không xoá lựa chọn, nạp lười; dữ liệu qua adapter do app cấp (quyền ở máy chủ) | — | ≥ 4 bản trong app ([10 §3](10-KIEM-TOAN-NGUON.md)); mọi app nhiều cửa hàng | đã phát hành (0.8.2) — [open-silk #699](https://github.com/hoanganh8389/open-silk/issues/699), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-003 | Thanh công cụ danh sách + menu thao tác dòng + thao tác hàng loạt, khai từ `defineAction` (nhãn, biến thể, quyền, xác nhận) | — | `CatalogToolbar`, `ThanhDanhSach`, hai `NutMenu` | đã phát hành (0.8.2) — [open-silk #702](https://github.com/hoanganh8389/open-silk/issues/702), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-004 | Xem nhanh (chỉ đọc) gắn dòng đang chọn + chia khung kéo được | — | `BangXemNhanh` (`KhungXemNhanh`, `useCaoBangKeo`) ở MH01 | đã phát hành (0.8.2) — [open-silk #703](https://github.com/hoanganh8389/open-silk/issues/703), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-005 | Lưới dòng sửa tại chỗ (dòng chứng từ, sửa nhanh một ô): Enter / Esc, kiểm từng ô, thêm / bớt dòng, tổng | — | `khung/BangDong`, `phieu-hang/**`, 22 `<table>` ở `PhieuMuaForm` | đã phát hành (0.8.2) — [open-silk #704](https://github.com/hoanganh8389/open-silk/issues/704), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-006 | Registry bộ vẽ ô theo `ColType` / `rendererKey` (tiền, trạng thái, mã tham chiếu) | `ColType` cố định | `render` viết lại từng màn | đã phát hành (0.8.2) — [open-silk #705](https://github.com/hoanganh8389/open-silk/issues/705), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-007 | Host hộp thoại: `confirm()` / `alert()` / `prompt()` mệnh lệnh trên host, máy trạng thái (bẩn → hỏi bỏ, gửi chống bấm đúp, lỗi giữ dữ liệu, **xung đột** phiên bản), trả tiêu điểm | `Sheet`, `Confirm`, `useSheetBehavior`, `dirtyOf` | `khung/HopXacNhan` (9 tệp), 11 tệp tự dựng hộp thoại | đã phát hành (0.8.2) — [open-silk #701](https://github.com/hoanganh8389/open-silk/issues/701), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-008 | Khung chứng từ: đầu phiếu, nhóm trường, tóm tắt, đính kèm, thanh lệnh nghiệp vụ (lệnh do Document / Workflow cấp) | `VoucherFrame`, `DocumentDetail` | `khung/DauPhieu`, `FormBlocks`, `dinh-kem/**` | đã phát hành (0.8.2) — [open-silk #706](https://github.com/hoanganh8389/open-silk/issues/706), [PR #712](https://github.com/hoanganh8389/open-silk/pull/712) (14/12) |
| VFER-009 | Dòng chi tiết mở rộng tại chỗ (`renderDetail`, `expandedKeys`), không tính vào tổng / lọc / xuất <!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — VFER-009…012 từ khoảng trống gặp khi trả nợ SC-UI-4 S047-15/16 (đóng góp) --> | `groupRows` (gập nhóm), không có vùng chi tiết từng dòng | 5 bảng ghi `vf-ngoai-le`: `ConformancePage`, `KetQuaTuan`, `ClosingPage`, `RequirementsPage`, `NhatKyMuaPage` | đã phát hành (0.9.0) — [open-silk #708](https://github.com/hoanganh8389/open-silk/issues/708), [PR #721](https://github.com/hoanganh8389/open-silk/pull/721) (14/12) |
| VFER-010 | Dòng cây cha / con nhiều cấp (`treegrid`, mở / đóng từng nút, lọc giữ đường tới dòng khớp) | `groupRows` một cấp theo giá trị cột | `DoiTuongChaCon`, `HanhTrinhChungTu` | đã phát hành (0.9.0) — [open-silk #709](https://github.com/hoanganh8389/open-silk/issues/709), [PR #721](https://github.com/hoanganh8389/open-silk/pull/721) (14/12) |
| VFER-011 | Gộp ô dọc theo giá trị liền nhau (`mergeSame`) + nhiều dòng tổng | `band` chỉ gộp tiêu đề theo chiều ngang | `HanMucTab` (rowSpan), bảng hạch toán phiếu mua (S047-4), đối chiếu `ChiPhiKmPage` | đã phát hành (0.9.0) — [open-silk #710](https://github.com/hoanganh8389/open-silk/issues/710), [PR #721](https://github.com/hoanganh8389/open-silk/pull/721) (14/12) |
| VFER-012 | Chọn dòng bằng bàn phím (`activeKey`, ↑ / ↓ / Enter, ô tìm giữ tiêu điểm) | `aria-selected` khi bấm chuột, chưa có phím | `ChonMatHang`, `ConfigCenterPage` | đã phát hành (0.9.0) — [open-silk #711](https://github.com/hoanganh8389/open-silk/issues/711), [PR #721](https://github.com/hoanganh8389/open-silk/pull/721) (14/12) |
| VFER-013 | Đọc số theo ngôn ngữ, cùng quy ước với số đang hiện | `parseNum` chỉ hiểu kiểu Việt: `1,234` ra 1.234 | mọi ô tiền, ô lọc số; chặn việc hiện số kiểu Anh | đã phát hành (0.9.0) — [open-silk PR #719](https://github.com/hoanganh8389/open-silk/pull/719) (14/12) |
| VFER-014 | Nhãn khai báo dịch được (`labelKey` cạnh `label`) | `label` một chuỗi | cột, menu, quy trình: 7 435 nhãn | **đã gửi** open-silk #818 (`FieldDef.labelKey`, `translateLabel`, `callerLocale`; meta màn / menu dịch theo người gọi) <!-- [2026-12-19 01:14 AM Võ Hoàng] PHASE-047 — VFER-014 đã gửi open-silk #818, VFER-019 đang gửi (đóng góp) --> |
| VFER-015 | Đổi ngôn ngữ ngay trên màn, lưu theo người | đọc cài đặt lúc nạp | thanh trên cùng của app | **đã gửi** open-silk #821 (`useLocale` / `setLocale` lưu `bizcity.ui.locale` của người, `LocaleSwitch`, `<html lang>`) |
| VFER-016 | Danh mục công khai cho màn trước đăng nhập | `core.i18n.catalog` đòi `documents:read` | đăng nhập; người ít quyền | nháp — **chưa gửi** |
| VFER-017 | Formatter lấy ngôn ngữ từ ngữ cảnh | formatter nhận ngôn ngữ bằng tham số | 654 chỗ tự định dạng | **đã gửi** open-silk (`useFormat`, `FormatProvider`, `intlLocale`) <!-- [2026-12-19 12:10 AM Võ Hoàng] PHASE-047 — Q-I18N-1…6 đã chốt (người phụ trách i18n được chủ giao, 18/12); VFER-017 gửi open-silk (đóng góp) --> |
| VFER-018 | Thông báo lỗi hai ngôn ngữ theo mã | `message_vi` | lỗi ghi sổ, lỗi quyền | **đã gửi** open-silk #820 (`message_en` / `hint_en` cho mọi mã lõi, `errorText(code, lang)`; phản hồi API giữ câu tiếng Việt; câu kế toán tiếng Anh chờ người có chuyên môn duyệt — Q-I18N-5) |
| VFER-019 | Module SDK khai danh mục chữ | `defineMessages` gọi rời | `modules/*` | **đã gửi** open-silk #819 (`defineModule({ messages })`, `messageErrors`, `WebMenuItem.labelKey`) <!-- [2026-12-19 02:36 AM Võ Hoàng] PHASE-047 — VFER-019 / 018 / 015 đã gửi open-silk #819 / #820 / #821 (đóng góp) --> |
| VFER-020 | Ngôn ngữ của mẫu in | `lang="vi"` ghi cứng | báo cáo in cho đối tác nước ngoài | nháp — **chưa gửi** |
| VFER-021 | Khoá trợ giúp không sinh từ tiêu đề | `modalHelpKey` lấy chữ tiêu đề | trợ giúp trong `Modal` | nháp — **chưa gửi** |
| VFER-022 | Nhãn gắn vào ô: `DateRange` có `htmlFor` / `id`; `Field` đặt `aria-describedby` / `aria-invalid` | nhãn không gắn ô | mọi form, bộ lọc ngày | ứng viên — chưa gửi; tên cũ ở 130 bản đầu: VFER-013 <!-- [2026-12-15 01:20 AM Võ Hoàng] PHASE-047 — W0: đổi mã ứng viên View VFER-013…017 (trùng mã i18n đã công bố ở 50) sang VFER-022…026 (đóng góp) --> |
| VFER-023 | Chọn dòng đủ: chọn tất cả ở tiêu đề, chọn dải bằng Shift, bỏ ô tích ở dòng nhóm | `selection` chỉ tích từng dòng | thao tác hàng loạt MH11, danh mục | ứng viên — chưa gửi; tên cũ ở 130 bản đầu: VFER-014  |
| VFER-024 | Hạ tầng kiểm của gói: test thao tác DOM, kiểm trợ năng tự động, so ảnh, chủ từng thành phần, web-shell vào ảnh bề mặt công khai | test vẽ tĩnh | DoD §16.2 mọi thành phần | **đang làm** — open-silk [ADR-0025](https://github.com/hoanganh8389/open-silk/blob/main/docs/adr/ADR-0025-kiem-web-shell-tren-trinh-duyet.md) (Đề xuất, #908): bộ điều khiển trình duyệt qua CDP không thêm phụ thuộc, chủ thành phần, bề mặt công khai, so ảnh; `axe-core` chờ chủ duyệt; tên cũ ở 130 bản đầu: VFER-015 <!-- [2026-12-22 03:20 PM Võ Hoàng] PHASE-047 — VFER-024 đang làm, ADR-0025 open-silk (đóng góp) --> **Tiến độ 22/12:** đã gộp ở open-silk — test thao tác thật qua CDP cho `DialogHost`, `SplitPane`, `DocumentHeader`, `AttachmentPanel` và kịch bản `thu-vfer` / `thu-luoi-dong` (#909), chủ từng thành phần + `CODEOWNERS` (#910), so ảnh với mốc chỉ cảnh báo (#913); lượt Sổ bằng chứng `20261222T085918632Z-1f9f8d422dcdc9da` 54/56 đạt, 2 todo (LOCAL_ONLY). Còn: web-shell vào `be-mat-cong-khai.json` (#912, chờ lane T duyệt), kiểm trợ năng `axe-core` (chờ chủ duyệt ADR-0025). Chưa có trong bản lõi phát hành. <!-- [2026-12-22 04:03 PM Võ Hoàng] PHASE-047 — VFER-024 tiến độ (đóng góp) --> |
| VFER-025 | Hộp bật của `ScopeSelector` vẽ ra ngoài khung cha (portal / fixed theo nút) hoặc chế độ nằm sẵn trong bảng lọc | định vị tuyệt đối, bị `overflow: hidden` cắt | bảng lọc trái (`.rp-panel`) của ~25 màn Kho / Quỹ / Báo cáo | ứng viên — chưa gửi; tên cũ ở 130 bản đầu: VFER-016  |
| VFER-026 | `promptDialog` có số ký tự ít nhất (+ `danger` như `confirmDialog`) | chỉ `required` | lý do huỷ / bỏ duyệt (`hoiNhap`) | **đã gửi** [open-silk #882](https://github.com/hoanganh8389/open-silk/issues/882); tên cũ ở 130 bản đầu: VFER-017 <!-- [2026-12-21 05:16 PM Võ Hoàng] PHASE-047 — S047-48 đợt 1: gửi VFER-026 (open-silk #882), ghi và gửi VFER-027 (#883), VFER-028 (#884) — khoảng trống của Modal lõi 0.9.7 so với Modal app (đóng góp) --> |
| VFER-027 | `Modal` dùng `closeDecision`: form đang sửa dở thì Esc / bấm nền không đóng (câu nhắc ở chân), ✕ / Thoát hỏi bỏ thay đổi; nhận `dirty` hoặc tự dò ô nhập (bỏ ô tìm / ô lọc / hộp con) | `closeDecision` có ở `dialog-model` nhưng `Modal` không gọi, Esc / nền gọi thẳng `onClose()` | Q008-7: app đã sửa ở `components/ui.tsx` (S047-48 đợt 1) bằng chính `closeDecision` của lõi | **đã gửi** [open-silk #883](https://github.com/hoanganh8389/open-silk/issues/883) |
| VFER-028 | Chỗ gắn cho app khi chuyển `Modal` sang lõi: `bodyProps` / `bodyRef`, `footProps`; `buttonClass` cho nút Sửa / Thoát / Ghi và thoát; `className` / `maskClassName` giữ lớp cũ; tiêu đề không cắt một dòng; một hàm "hộp trên cùng" dùng chung cho hộp của app và lõi | chỉ `footBanner`, `onBlockedSave`, `primarySelector`; lớp `bz-modal*` / `bz-btn` cố định; ngăn xếp dò `.bz-modal-mask` | `Modal` app 118 chỗ dùng, `useKiemLoi` (báo lỗi tại ô), 13 tệp CSS bám `.modal*`, `ProductFullForm` / `KhungPhieu` / `RightRail` dò `.modal-mask` | **đã gửi** [open-silk #884](https://github.com/hoanganh8389/open-silk/issues/884) |

<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: VFER-013…021 là bản nháp i18n -->
VFER-013 đã phát hành ở 0.9.0 (open-silk PR #719): `parseNum` / `numTyped` nhận `format` tuỳ chọn; không truyền thì đọc số kiểu Việt như cũ. VFER-014…021 chưa gửi: chờ chủ trả lời Q-I18N-1…6 ở chuẩn `bizcity_i18n@1`. API đề xuất ở mục 5 của chuẩn đó.

**Q-I18N-1…6 đã chốt (18/12/2026)** <!-- [2026-12-19 12:10 AM Võ Hoàng] PHASE-047 — Q-I18N-1…6 đã chốt (người phụ trách i18n được chủ giao, 18/12); VFER-017 gửi open-silk (đóng góp) -->: chủ giao Võ Hoàng toàn quyền i18n, VFER và chuyển DataGrid về lõi; Võ Hoàng chốt theo đề xuất.

| Câu | Quyết định |
|---|---|
| Q-I18N-1 | Nhãn khai báo dùng `labelKey` cạnh `label` (`label` là chữ tiếng Việt dự phòng) |
| Q-I18N-2 | Ngày luôn dd/MM/yyyy ở cả hai ngôn ngữ |
| Q-I18N-3 | Số và tiền theo ngôn ngữ: `vi` 1.234.567,5 · `en` 1,234,567.5 |
| Q-I18N-4 | Chữ vùng `shell` / `core` / `auth` nạp trước đăng nhập |
| Q-I18N-5 | Thuật ngữ kế toán tiếng Anh do người có chuyên môn duyệt trước khi phát hành |
| Q-I18N-6 | Cổng i18n chỉ chặn nợ mới; nợ cũ chỉ được giảm |

Thứ tự làm: VFER-017 → 014 → 019 → 018 → 015, song song VFER-024. Năm mục i18n P0 đã gửi và merge vào open-silk (#817, #818, #819, #820, #821); open-ketoan dùng khi nâng bản lõi kế tiếp. VFER-024 cần thêm phụ thuộc kiểm vào lõi ⇒ chốt thiết kế trước khi viết mã (R-KER-8). <!-- [2026-12-19 02:36 AM Võ Hoàng] PHASE-047 — VFER-019 / 018 / 015 đã gửi open-silk #819 / #820 / #821 (đóng góp) --> Rút gọn chữ trên màn làm **sau** khi chuẩn ngôn ngữ xong, để không phải sửa hai lần.

Gửi VFER = mở issue / PR ở open-silk với nhãn `rut-len-loi`, ghi link vào cột Trạng thái. (21/12: open-silk chưa có nhãn `rut-len-loi` — VFER-026…028 gửi không nhãn.) Agent **không** tự duyệt, không tự sửa lõi trước khi ca được nhận.

## 4. Sổ component (danh mục chuẩn)

Nguồn sự thật là export của `@bizcity/web-shell` đúng bản ghim; bảng dưới chỉ là chỉ mục, cập nhật khi đổi bản ghim.

| Mã | Tên | Nhóm | Gói · export | Trạng thái | open-ketoan dùng ở |
|---|---|---|---|---|---|
| VF-FB-01 | `Loading` / `ErrorBox` / `Empty` / `State` | Feedback | `@bizcity/web-shell/ui-kit` | ổn định | `apps/web/src/components/ui.tsx` (9a) |
| VF-DT-01 | `DataGrid` | Data | `@bizcity/web-shell/data-grid` | ổn định ở lõi | chưa (bản app 145 tệp) — 9c |
| VF-FM-01 | `Modal`, `Field`, `NumInput`, `VoucherFrame` | Form / Dialog | `@bizcity/web-shell/form-kit` | ổn định ở lõi | chưa — 9d |
| VF-FL-01 | `FilterLayout`, `DateRange`, `DateInput` | Filter | `@bizcity/web-shell/filter-kit` | ổn định ở lõi | chưa — 9e |
| VF-PK-01 | `CodePicker`, `ListPicker` | Filter / Form | `@bizcity/web-shell/picker-kit` | ổn định ở lõi | chưa — 9e |
| VF-NV-01 | `AppFrame`, `SideNav`, `MenuSearch` | Shell | `@bizcity/web-shell/nav-kit` | ổn định ở lõi | chưa — 9f |
| VF-DK-01 | `TabWorkspace`, `WindowDock` | Shell | `@bizcity/web-shell/dock-kit` | ổn định ở lõi | chưa — 9f |
| VF-AC-01 | `Btn`, `Sheet`, `Confirm`, `Toast`, `Tabs`, `Pager` | Action / Dialog | `@bizcity/web-shell/ui-kit` | ổn định ở lõi | chưa |
| VF-VW-01 | `ListScreen`, `FormSheet`, `DetailScreen`, `SavedViews` | View | `@bizcity/web-shell` (components) | ổn định ở lõi | chưa — sau PHASE-046 đợt 2 |
| VF-VW-02 | `KpiStrip`, `DashboardScreen` | View | `@bizcity/web-shell/kpi-strip`, `dashboard` | ổn định ở lõi | chưa |

"Ổn định ở lõi" = có trong bản phát hành đã ghim; mức test từng thành phần chưa đối chiếu (S047-3).

## 5. Ngoại lệ

Ngoại lệ (giữ bản riêng ở app khi lõi chưa đáp ứng) ghi ở bảng này, có chủ, lý do, phạm vi, rủi ro, test, ngày hết hạn và kế hoạch đưa lên lõi. Ngoại lệ không phải tiền lệ chép component.

| Mã | Tệp | Lý do | Chủ | Hết hạn | Kế hoạch |
|---|---|---|---|---|---|
| — | — | chưa có | — | — | — |
