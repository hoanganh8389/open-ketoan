# PHASE-047 · 20 — Đối chiếu chuẩn v0.9 với mã đang có
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: 61 component (Phụ lục B v0.9) + 14 hợp đồng → lõi / app / thiếu → quyết định (đóng góp) -->

Nguồn: [v0.9 Phụ lục B](00-CHUAN-VIEW-FRAMEWORK-v0.9.md) (danh mục tối thiểu) và §11 (hợp đồng). Hiện trạng lấy từ [10](10-KIEM-TOAN-NGUON.md).

**Cột "Lõi":** E = có ở `@bizcity/web-shell` 0.8.0 · P = có một phần · — = chưa có. **Cột "App":** bản đang chạy ở open-ketoan.
**Quyết định:** REUSE (dùng thẳng lõi) · MIGRATE (app đổi nguồn cung sang lõi, xoá bản riêng — lượt S046-9x) · VFER (đề xuất lõi thêm / mở rộng; không viết ở app) · KEEP-APP (nghiệp vụ / keo, ở lại app) · DEFER (chưa đủ hai app cần — Core Admission) · CLEAN (xoá mã chết / gộp hai bản trong app).

## 1. Component

| Nhóm | Component v0.9 | Lõi | App | Quyết định |
|---|---|---|---|---|
| Action | Button | E `Btn` | lớp `.btn` | MIGRATE (dần, theo màn) |
| | IconButton | P (`Btn` có biểu tượng) | `.btn` + lucide | MIGRATE |
| | ButtonGroup | — | lớp CSS | DEFER |
| | DropdownMenu / RowActionMenu | — | `khung/NutMenu.tsx`, `components/NutMenu.tsx` (2 bản) | CLEAN + VFER-003 |
| | ActionBar / ListToolbar | — | `CatalogToolbar.tsx`, `khung/ThanhDanhSach.tsx` | VFER-003 |
| | BulkActionBar | — | — | VFER-003 (cùng gói) |
| | PermissionGate | P (`Locked`) | `useCan`, `useThaoTac`, `BlockedHint` (R-BLOCK) | KEEP-APP (quyền là máy chủ; gate chỉ là gợi ý) |
| Data | DataGrid | E `data-grid` | `DataGrid.tsx` (DUPLICATE) | MIGRATE 9c |
| | DataTable (bảng đơn giản) | P (`ListScreen`) | 215 tệp `<table>` thô | MIGRATE theo màn (sau 9c) |
| | GridView / CardView | — | — | DEFER |
| | ColumnHeader, GridCell | E (trong `DataGrid`) | trong `DataGrid.tsx` | MIGRATE 9c |
| | ColumnRenderer (registry) | P (`ColType`) | `Column.render` từng màn | VFER-006 |
| | Pagination | E `Pager` | `Pager` ở `ui.tsx` | MIGRATE 9d |
| | AggregateFooter | P (`columnSum`, không ghi phạm vi) | dòng tổng `DataGrid` | VFER-001 (phạm vi tổng) |
| | SelectionModel | P (`DataGrid`: dòng đang chọn + `selection` tích nhiều dòng; thiếu chọn tất cả, chọn dải, chọn bằng phím — [130 §4](130-DOI-CHIEU-LOI-DOD.md)) <!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3: chốt UNKNOWN (đóng góp) --> | chọn dòng từng màn | REUSE (`selection` + `BulkActionBar` 0.8.2); thiếu → ứng viên VFER-023 |
| Filter | GlobalSearch | E `Search` | ô tìm từng màn | MIGRATE |
| | DateRangeFilter | E `DateRange` | `filters.tsx` | MIGRATE 9e |
| | FilterBar | E `FilterLayout` | `ReportPanel.tsx` `FilterLayout` | MIGRATE 9e |
| | ColumnFilter | E (trong `DataGrid`, `ColumnFilterPop`) | trong `DataGrid.tsx`, `khung/LocCot.tsx` | MIGRATE 9c; CLEAN `LocCot` |
| | FilterChips | P `Chip` | `ChipLoc.tsx` | MIGRATE |
| | SavedFilters | E `SavedViews` | — (chỉ lưu cột) | REUSE khi app có action lưu xem (PHASE-046 đợt 2) |
| | BranchWarehouseSelector | — | ≥ 4 bản: `CayDonVi`, `ChonDonViCay`, `CayChiNhanhLoc`/`BranchCheckList`, `phieu-hang/ChonNhieuChiNhanh`+`ChonNhieuKho` | VFER-002 + CLEAN (Q047-2) |
| Dialog | DialogHost | P (`DockProvider`, `useSheetBehavior`) | mỗi `Modal` tự vẽ | VFER-007 |
| | Modal | E `form-kit` `Modal` | `ui.tsx` `Modal` | MIGRATE 9d |
| | ConfirmDialog | E `Confirm` | `khung/HopXacNhan.tsx` (hàm mệnh lệnh) | VFER-007 (hàm `confirm()` trên host) rồi MIGRATE |
| | AlertDialog | — | `thongBao()` | VFER-007 |
| | FormDialog | P (`Modal` + `FormSheet`) | `Modal` + `Field` | MIGRATE 9d |
| | SideSheet | E `Sheet` | `Drawer` (`ui.tsx`), `NganTruot.tsx` | MIGRATE + CLEAN (ba bản → một) |
| | BottomSheet | — | — | DEFER (máy bán có giao diện riêng) |
| | FullScreenSheet | P (`WindowDock` phóng to) | `PhieuMuaForm` tự dựng | MIGRATE 9f + S047-4 |
| Quick | QuickViewPanel | — | `BangXemNhanh.tsx` (`KhungXemNhanh`) | VFER-004 |
| | ResizableSplitPane | — | `useCaoBangKeo` | VFER-004 (cùng gói) |
| | InlineEditCell / QuickEditSheet | — | `khung/BangDong.tsx` (bảng sửa được) | VFER-005 |
| Form / chứng từ | FormLayout / FormSection | — | `FormBlocks.tsx` (`GroupBox`, `FormGrid`), ui-kit `form-page.tsx` | CLEAN (hai `FormGrid`) + VFER-008 |
| | FormField | E `Field` | `ui.tsx` `Field`, `FormBlocks` `Field` | MIGRATE 9d + CLEAN |
| | FieldRenderer | P (`field-kinds`, `EditForm`) | ô từng màn | REUSE khi màn chuyển `FormSheet` |
| | ValidationSummary | — | `useKiemLoi.tsx`, bản đồ lỗi R-REV-17 | KEEP-APP tạm; VFER-008 |
| | DocumentHeader | — | `khung/DauPhieu.tsx` | VFER-008 |
| | DocumentTabs | P `Tabs` | tab tự dựng | MIGRATE |
| | DocumentLineGrid | — | `phieu-hang/**`, 22 `<table>` ở `PhieuMuaForm` | VFER-005 + S047-4 |
| | DocumentSummary | P `VoucherFrame` | `VoucherFrame` (`ui.tsx`) | MIGRATE 9d |
| | AttachmentPanel | — | `components/dinh-kem/**` | VFER-008 (sau khi lõi có tệp đính kèm chung) |
| View | ListView | E `ListScreen` | màn danh sách tự ráp | REUSE khi API đổi sang action (PHASE-046 đợt 2) |
| | KanbanView | — | — | DEFER |
| | DashboardView | E `DashboardScreen` (gắn action) | `bieu-do/**`, `KpiCards` | MIGRATE `KpiCards` → `KpiStrip`; biểu đồ KEEP-APP |
| | TrackingView / TimelineView | P (`journey`, `ActivityFeed`) | `quy-trinh/LuongChiTiet` | DEFER |
| | ViewSwitcher | — | — | DEFER |
| Feedback | LoadingState, EmptyState, ErrorState | E `Loading`, `Empty`, `ErrorBox`, `State` | `ui.tsx` đã vẽ bằng lõi (9a) | REUSE ✅ |
| | Skeleton | E (`State`) | — | REUSE |
| | Toast | E `Toast` | thông báo riêng | MIGRATE |
| | ProgressIndicator | — | `TienDoTai.tsx` | DEFER |
| | ConflictState | — | — | VFER-007 (cùng máy trạng thái) |

**Đếm:** 61 mục (60 tên của Phụ lục B, `GridView` trùng tên nên tính một lần, cộng `CardView`; ô có nhiều tên đếm từng tên). Lõi có (E) **21** · một phần (P) **15** · chưa có **25** · UNKNOWN **0**. Quyết định theo nhãn đầu của ô: MIGRATE 21 · VFER 17 · DEFER 9 · REUSE 8 · CLEAN 4 · KEEP-APP 2. <!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3: SelectionModel UNKNOWN → P, kiểm thêm → REUSE (đóng góp) -->

## 2. Hợp đồng (v0.9 §11)

| Hợp đồng | Đang có | Quyết định |
|---|---|---|
| `ListQuery` / `ListResult` | `ListScreen` (lõi, theo action); app REST mỗi màn một kiểu | REUSE lõi khi API đổi (PHASE-046 đợt 2); không đặt hợp đồng REST mới ở app |
| `AggregateResult.scope` (`page` / `filtered` / `selected`) | — | VFER-001 |
| `ColumnDefinition` | `grid-model` `Column` | REUSE |
| `FilterCondition` | `CoreFilter` | REUSE |
| `ActionDefinition` (giao diện) | máy chủ `defineAction`; giao diện mỗi màn tự gắn nút | VFER-003 (khai thao tác giao diện từ `defineAction` + quyền) |
| `FormDefinition` | `FormSheet` / `EditForm` (theo `defineScreen`) | REUSE khi màn chuyển |
| `DialogDefinition` + máy trạng thái | P (`useSheetBehavior`) | VFER-007 |
| `QuickViewContract` | — | VFER-004 |
| `QuickEditContract` | — | VFER-005 |
| `OrganizationScope` | — | VFER-002 |
| `ViewDefinition`, `DataAdapter` | `defineScreen` + `Call` (lõi) | REUSE |
| `MutationResult` | phong bì `{ ok, data \| error }` (R-API) + `toUiError` | REUSE |
| `PermissionContext` | `useCan` / quyền máy chủ | KEEP-APP (mặt tiền), máy chủ là nguồn |

## 3. Điều v0.9 cần sửa cho khớp repo

1. v0.9 §1.2 ghi "source chưa kiểm" — nay đã kiểm: View Framework **đã có ở lõi**; gói đích là `@bizcity/web-shell`, không phải cây `view-framework/` của §12.1.
2. v0.9 §12.1 cây gói đề xuất — **không** tạo; giữ các đường con hiện có của web-shell (`ui-kit`, `form-kit`, `data-grid`…). Đúng tinh thần "không dời / đổi tên chỉ để khớp sơ đồ".
3. v0.9 §5.1 token `--vf-*` — **không** thêm họ token mới; token chuẩn là `bz-*` của lõi (`ui-kit-tokens`), app nối qua `apps/web/src/styles/bz-cau-noi.css`.
4. v0.9 §13.3 bước 6 "Implement trong View Framework" — ở hệ này nghĩa là PR vào open-silk theo Core Admission (≥ 2 app cần hoặc hạ tầng chung), không phải thư mục trong open-ketoan ([50](50-VFER.md)).
5. v0.9 §9.6 (xoá / huỷ) khớp CANON: chứng từ đã ghi sổ chỉ huỷ bằng bút toán đảo qua Kernel; giao diện chỉ gọi đúng lệnh nghiệp vụ, không có nút "Xoá" chung.

## 4. Đa ngôn ngữ
<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: đối chiếu hợp đồng i18n -->

| Hợp đồng | Đang có | Quyết định |
|---|---|---|
| Danh mục chữ | lõi `defineMessages` | REUSE |
| Ngữ cảnh ngôn ngữ ở web | lõi `I18nProvider`, `useT` | REUSE; module qua mặt tiền `@ketoan/ui-kit` (Q047-9) |
| Formatter | lõi; lấy ngôn ngữ từ ngữ cảnh thì chưa | REUSE, VFER-017 |
| Đọc số theo ngôn ngữ | chỉ kiểu Việt | VFER-013 |
| Nhãn khai báo (cột, menu, quy trình) | một chuỗi | VFER-014 |
| Nút đổi ngôn ngữ | — | VFER-015 |
| Khoá trợ giúp | sinh từ tiêu đề | VFER-021 |
