<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — W0: lưu bản định hướng View Framework v0.9 (Draft for Architecture Review) làm đầu vào; chưa phải luật — đối chiếu với mã ở 20-DOI-CHIEU-v0.9.md (đóng góp) -->
> **Ghi chú PHASE-047:** bản nháp đầu vào, giữ nguyên chữ. Chỗ khác mã thật (View Framework đã có ở `@bizcity/web-shell`, không tạo cây gói / token mới) ghi ở [20 §3](20-DOI-CHIEU-v0.9.md). Khác `main` thì `main` thắng (R-FLOW-7).

# VIEW FRAMEWORK

## TÀI LIỆU ĐỊNH HƯỚNG KIẾN TRÚC, COMPONENT STANDARD VÀ QUY CHẾ KẾ THỪA MODULE

Lấy module Mua hàng làm baseline; áp dụng bắt buộc cho module Bán hàng và các module tiếp theo.

Phiên bản: 0.9  |  Trạng thái: Draft for Architecture Review  |  Ngày: 14/12/2026

Đối tượng: Product Owner, BA, Tech Lead, Frontend Developer, QA và AI Coding Agent

> **MỤC TIÊU CỐT LÕI** Xây một View Framework dùng chung cho toàn hệ thống. Module nghiệp vụ chỉ cấu hình, kết hợp và mở rộng qua extension point đã được duyệt; không tự tạo lại component hoặc pattern đã có trong framework.



---


# 0. Tóm tắt điều hành

Mục đích là hợp nhất hai nhóm giao diện đã quan sát trong module Mua hàng: (1) danh sách chứng từ với selector cây chi nhánh/kho, toolbar, filter, data grid, row actions, aggregate và quick view; (2) form chứng từ với header, tabs, thông tin đối tác/hóa đơn, điều khoản thanh toán, detail grid, attachments và document summary. Tài liệu mở rộng baseline đó thành một bộ chuẩn có thể tái sử dụng cho List, Grid, Kanban, Dashboard, Tracking, Form, Document, Dialog, Sheet và Quick Edit.

Quyết định kiến trúc quan trọng nhất: View Framework là lớp trình bày và tương tác dùng chung; module sở hữu cấu hình view, schema dữ liệu và hành vi nghiệp vụ; Web Shell sở hữu khung ứng dụng; Workflow/Document/Accounting services sở hữu quy tắc trạng thái và tác động nghiệp vụ. Không đẩy nghiệp vụ kế toán hoặc quyền bảo mật vào component UI.


|Quyết định|Chuẩn bắt buộc|
|---|---|

|Reuse-first|Trước khi viết component mới phải tra catalog, tìm component tương đương và thử composition/slot/renderer.|

|No duplicate UI|Module không được tự dựng lại Button, Dialog, Sheet, DataGrid, Field, Filter, Toolbar hoặc view container đã có.|

|Framework-first extension|Năng lực dùng chung còn thiếu phải được đề xuất và bổ sung vào View Framework trước; sau đó module sử dụng lại.|

|Sales as conformance module|Module Bán hàng phải sử dụng 100% chuẩn đã duyệt từ View Framework cho toàn bộ UI surface trong phạm vi tài liệu.|

|Business logic stays in module/services|Module vẫn định nghĩa nghiệp vụ riêng; framework không trở thành nơi chứa logic mua/bán/kho/kế toán.|

|Document safety|Chứng từ đã ghi sổ không được xử lý như bản ghi CRUD có thể xóa vật lý; thao tác hủy/điều chỉnh tuân thủ Document/Accounting contract.|



> **CÁCH ĐỌC** Các từ MUST/PHẢI, MUST NOT/CẤM, SHOULD/NÊN và MAY/CÓ THỂ có ý nghĩa quy phạm. Nếu chưa có component hoặc contract tương ứng trong code, xem đây là yêu cầu cần xây dựng, không phải mô tả hiện trạng.



# 1. Cơ sở, phạm vi và mức độ xác minh


## 1.1. Cơ sở từ giao diện Mua hàng

Ảnh danh sách Mua hàng (ảnh người dùng cung cấp) cho thấy: bộ chọn “Chi nhánh Tất cả trong VPT” với các tab Cây/Danh sách/Kho; tìm kiếm; toggle Đang dùng; Chọn tất/Bỏ chọn/Mở hết/Thu gọn; toolbar Thêm, refresh, nhóm icon thao tác, print, filter, settings, help; Data Grid có filter row; cột tiền, trạng thái, loại chứng từ, action; dòng tổng cộng và tổng số; vùng Quick View có detail grid và tổng tiền.

Ảnh form Mua hàng (ảnh người dùng cung cấp) cho thấy: thông tin mã chứng từ và trạng thái; tabs nghiệp vụ/chứng từ; thông tin nhà cung cấp; thông tin hóa đơn; điều khoản thanh toán; hàng hóa/chi phí; detail grid có kho, tài khoản, số lượng, đơn giá, thuế, chi phí mua hàng, giá trị nhập kho, lô/hạn dùng; tra cứu hóa đơn; attachments; và Document Summary.


## 1.2. Nguồn kiến trúc công khai và giới hạn

Tài liệu công khai của Bizcity/OpenSilk liệt kê View Framework là năng lực “Giao diện CRUD”, cùng Universal Document Framework, Workflow Framework, Module SDK và Reporting & Search. Tài liệu cũng phân biệt phần ghi nhận kế toán ở Open-Kế Toán với các hợp đồng/nền móng kỹ thuật của OpenSilk. Đây là căn cứ để giữ ranh giới framework - document - workflow - accounting trong tài liệu này. [S1]

Trang công khai ghi nhận trạng thái View Framework là “Đã có”; Reporting & Search được mô tả là “Một phần” với báo cáo, tìm kiếm và dashboard nhưng còn thiếu một số năng lực. Vì vậy tài liệu này không giả định mọi pattern đề xuất (đặc biệt Kanban, Tracking, Dialog/Sheet nâng cao) đã có sẵn trong source. [S1]

Repository GitHub và source nội bộ của các component chưa được kiểm tra trực tiếp trong phiên soạn tài liệu. Do đó component name, TypeScript interface, package tree và các acceptance rule dưới đây là chuẩn mục tiêu đề xuất. Trước khi implement phải thực hiện source audit, mapping existing-to-target và giữ lại API/implementation phù hợp nếu đã có.


|Phân loại thông tin|Cách dùng trong tài liệu|
|---|---|

|Quan sát từ ảnh|Dùng làm baseline UX/behavior của Mua hàng; không suy diễn tên component nội bộ.|

|Thông tin công khai|Chỉ dùng để xác định các framework boundary và trạng thái được công bố; không thay thế source audit.|

|Đề xuất kiến trúc|Component, contract, dialog behavior, view type, quy trình và gate được đặt ra làm chuẩn tương lai.|

|Cần xác minh|Tên file, package path, API hiện hữu, state machine thật, test coverage, khả năng theme và responsive.|




# 2. Mục tiêu và nguyên tắc kiến trúc


## 2.1. Mục tiêu

- Có một thư viện component và pattern UI thống nhất cho toàn bộ module nghiệp vụ.

- Tách style, layout, interaction, data binding và business command thành các lớp rõ ràng.

- Đảm bảo form/list/dialog/sheet/view có state, accessibility, loading, error, empty và permission behavior nhất quán.

- Tái sử dụng tối đa qua configuration, schema, slots, renderers và extension points được kiểm soát.

- Dùng Mua hàng làm baseline, Bán hàng làm module kiểm chứng tuân thủ đầu tiên, sau đó mở rộng sang Tài sản, Kho, Thu chi và các module khác.


## 2.2. Nguyên tắc


|Nguyên tắc|Ý nghĩa thực thi|
|---|---|

|Single source of UI truth|Một nguồn chuẩn cho token, Button, Field, Grid, Dialog, Sheet và view containers.|

|Composition over duplication|Tạo màn hình từ component chuẩn; không copy/paste component sang module.|

|Configuration over custom code|Khác biệt thông thường biểu diễn bằng config, schema, column definition, action definition.|

|Extension only through public API|Custom renderer/slot/adapter phải được framework công bố và version hóa.|

|Business/domain separation|Framework điều khiển presentation; module/service quyết định business rules.|

|Server is authoritative|UI có thể ẩn/disable action; backend vẫn phải kiểm tra permission, status và data integrity.|

|Predictable state|Mọi interaction phải có state transition, feedback và error recovery rõ ràng.|

|Accessible by default|Keyboard navigation, focus management, labels, contrast và screen-reader semantics thuộc trách nhiệm component.|

|Responsive and dense ERP UX|Desktop ưu tiên mật độ dữ liệu; mobile/tablet chuyển layout có kiểm soát, không thu nhỏ vô hạn.|




# 3. Phân lớp nền tảng và ranh giới trách nhiệm


|Lớp|Sở hữu|Không sở hữu|
|---|---|---|

|Web Shell|App frame, navigation, routing host, tenant/user context, theme provider, notification host, global dialog host.|Business form, module-specific filters, nghiệp vụ chứng từ.|

|View Framework|Design tokens, primitives, form/list/grid/kanban/dashboard/tracking surfaces, filter, action, dialog/sheet, field renderer, state patterns.|Quy tắc hạch toán, trạng thái nghiệp vụ cụ thể, quyết định phê duyệt.|

|Module nghiệp vụ|View config, field schema, columns, module-specific action definitions, domain adapters, domain validation và business composition.|Bản sao của shared components, token riêng, dialog/grid implementation song song.|

|Document Framework / Workflow|Document lifecycle, approval workflow, document references, transitions, audit context theo hợp đồng nền tảng.|Visual styling của dialog/button/grid.|

|API / Services|Query, mutation, authorization, validation nghiệp vụ, transaction, conflict, audit và side effects.|Presentation state hoặc DOM logic.|

|Accounting core|Posting, reversal, accounting policy và dữ liệu sổ theo hợp đồng kế toán.|UI button appearance hoặc local client-side posting rule.|



> **RANH GIỚI QUAN TRỌNG** Web Shell cung cấp host; View Framework cung cấp view; Module cung cấp cấu hình và nghiệp vụ; Document/Workflow/Accounting xử lý vòng đời và tác động nghiệp vụ. Không để một lớp lấn sang trách nhiệm lớp khác.



## 3.1. Sơ đồ kế thừa


```ts
Web Shell
  └── View Framework
       ├── Design System & UI Primitives
       ├── Form / Document Views
       ├── List / Grid / Kanban / Dashboard / Tracking Views
       ├── Data / Filter / Action Components
       ├── Dialog / Sheet / Quick Edit
       └── View Contracts & Adapters
            ├── Module Mua hàng (baseline)
            ├── Module Bán hàng (conformance target)
            ├── Module Kho
            ├── Module Tài sản
            └── Module Thu chi
```


# 4. Phân loại component chuẩn


|Nhóm|Component family|Ví dụ chuẩn mục tiêu|
|---|---|---|

|Foundation|Tokens, typography, icons, theme, spacing, responsive utilities|DesignTokens, ThemeProvider, Icon, Typography|

|Action Components|Button, menu, toolbar, action resolver, bulk actions|Button, IconButton, ButtonGroup, ActionMenu, ActionBar|

|Data Components|Data table, grid, cards, cell renderers, pagination, aggregates|DataGrid, DataTable, GridCell, ColumnRenderer, AggregateFooter|

|Filter Components|Global search, date range, column filters, hierarchical selector|SearchField, DateRangeFilter, ColumnFilter, BranchWarehouseSelector|

|Form Components|Field, section, layout, validation, form actions|FormField, FormSection, MoneyField, AutocompleteField|

|Dialog Components|Modal, confirm, alert, picker dialog, right sheet, bottom sheet|DialogHost, ConfirmDialog, FormDialog, SideSheet, BottomSheet|

|Document Components|Document header, status, tabs, detail lines, summary, attachment|DocumentHeader, DocumentTabs, DocumentLineGrid, DocumentSummary|

|View Components|List, Grid/Card, Kanban, Dashboard, Tracking/Timeline|ListView, GridView, KanbanView, DashboardView, TrackingView|

|Feedback Components|Loading, empty, error, toast, skeleton, progress|LoadingState, EmptyState, ErrorState, Toast, ProgressIndicator|

|Navigation Components|Breadcrumb, tabs, segmented control, view switcher|Breadcrumbs, Tabs, ViewSwitcher|




# 5. Design System và quy chuẩn visual


## 5.1. Token hóa toàn bộ style

Mọi màu, typography, spacing, border, radius, shadow, sizing và z-index phải xuất phát từ token trung tâm. Module chỉ được chọn theme/variant được công bố; không hardcode giá trị tương đương trong CSS module.


```ts
:root {
  --vf-font-family: system-ui, sans-serif;
  --vf-font-size-body: 13px;
  --vf-font-size-label: 12px;
  --vf-control-height: 36px;
  --vf-button-height: 34px;
  --vf-radius-control: 5px;
  --vf-border-color: var(--color-border);
  --vf-surface: var(--color-surface);
  --vf-space-field: 12px;
  --vf-space-section: 20px;
  --vf-grid-row-height: 36px;
  --vf-z-popover: 1000;
  --vf-z-dialog: 1100;
  --vf-z-toast: 1200;
}
```

Các con số là baseline đề xuất theo kiểu ERP dense UI trong ảnh, cần đối chiếu token hiện tại và test với font, độ phân giải, locale trước khi chốt. Không coi các giá trị này là pixel contract cố định cho mọi thiết bị.


## 5.2. Quy tắc hiển thị

- Label đặt nhất quán; trạng thái read-only phải khác input editable nhưng vẫn đủ contrast.

- Tiền và số lượng căn phải, dùng tabular numbers; ngày/giờ/decimal theo locale và currency policy.

- Table header/body/footer phải đồng bộ độ rộng cột; overflow dài dùng ellipsis có tooltip hoặc cell detail.

- Icon-only button phải có tooltip và accessible label; không dùng icon không rõ nghĩa.

- Badge chỉ dùng cho trạng thái/nhãn có ý nghĩa; không dùng màu như trang trí.

- Focus ring, hover, active, disabled, loading, invalid và selected phải có token/state chuẩn.


## 5.3. Responsive


|Breakpoint/context|Quy tắc|
|---|---|

|Desktop wide|Ưu tiên bảng nhiều cột, sticky header, quick view split pane, side sheet.|

|Laptop / tablet ngang|Giữ các cột quan trọng, horizontal scroll; toolbar được nhóm; quick view có thể thu gọn.|

|Mobile|Ưu tiên card/grid hoặc compact row; filter mở thành sheet; side sheet chuyển bottom/full-screen sheet; form một cột.|

|Print|Không in toolbar/dialog controls; dùng print view contract riêng hoặc template in chuẩn.|




## 5.4. Đa ngôn ngữ
<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: tiêu chuẩn i18n cho component và màn; chi tiết ở 100-I18N -->

- Component chung lấy chữ từ danh mục của lõi; màn lấy chữ từ danh mục phân hệ. Không viết chữ thẳng trong JSX.

- Prop nhận chữ (`title`, `label`, `placeholder`, `emptyText`) nhận chuỗi đã dịch; giá trị mặc định của prop cũng đi qua `t()`.

- Trạng thái, loại, quyền và khoá trợ giúp so bằng mã, không so bằng chữ đang hiển thị.

- Số, tiền, ngày dùng formatter của lõi. Số giữ kiểu Việt ở mọi ngôn ngữ cho tới khi VFER-013 xong.

- Chữ dài hơn khoảng 30 % không được làm vỡ bố cục; không cố định bề rộng nút theo chữ tiếng Việt.

- Đổi ngôn ngữ không đổi dữ liệu, tiền, bút toán, quyền, nhật ký.

- Cách đặt khoá, kiểu của prop chữ và luật cho màn mới: [120-CHUAN-HOA-CHU](120-CHUAN-HOA-CHU.md). <!-- [2026-12-14 09:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: chuẩn hoá chữ -->


# 6. Chuẩn List View dựa trên Mua hàng


## 6.1. Cấu trúc List View


```ts
ListView
  ├── ScopeBar
  │    ├── BranchWarehouseSelector
  │    └── GlobalDateFilter
  ├── ListToolbar
  ├── GlobalFilterBar / SavedFilterBar
  ├── DataGrid
  │    ├── ColumnHeaderRow
  │    ├── ColumnFilterRow
  │    ├── DataRows
  │    ├── RowActionCell
  │    └── AggregateFooter
  ├── PaginationBar
  └── QuickViewPanel (optional)
```


## 6.2. Branch / Warehouse Selector

Selector trong ảnh là một composite control đa chế độ: Cây, Danh sách, Kho; hỗ trợ tìm kiếm, filter đối tượng đang dùng, check/uncheck, expand/collapse, chọn hàng loạt và nút áp dụng. Không được triển khai lại bằng dropdown checkbox đơn giản trong module khác.


|Behavior|Quy tắc chuẩn|
|---|---|

|Draft vs applied|Thay đổi trong popup là draft; chỉ Apply/Xong mới commit scope và refresh query.|

|Hierarchy checkbox|Hỗ trợ checked/unchecked/indeterminate; quy tắc cha-con phải được định nghĩa rõ.|

|Expand/collapse|Chỉ thay đổi visibility của node; không thay đổi selection.|

|Select all|Phải nêu rõ phạm vi: tất cả đang hiển thị, tất cả trong filter, hoặc toàn bộ phạm vi tổ chức.|

|Search|Search theo mã/tên; giữ hierarchy context; xóa search không tự thay đổi lựa chọn.|

|Active-only|Filter trạng thái hoạt động không được ngầm xóa các selection đã commit.|

|Large tree|Có lazy loading/virtualization khi dataset lớn; không tải toàn bộ cây nếu không cần.|

|Scope security|Danh sách chi nhánh/kho trả về phải được giới hạn theo tenant và quyền; UI không tự mở rộng quyền.|




```ts
interface OrganizationScope {
  branchIds: string[];
  warehouseIds: string[];
  includeInactive: boolean;
}

interface HierarchySelectorContract {
  loadTree(query?: string): Promise<OrganizationNode[]>;
  loadWarehouses(branchIds: string[]): Promise<OrganizationNode[]>;
  onApply(scope: OrganizationScope): void;
}
```


---


## 6.3. List Toolbar

Toolbar tách Primary Actions, Secondary/System Actions, View Actions và Utilities. “Thêm” là primary action; refresh/print/export/import là secondary; filter/column settings là view action; help là utility. Icon chưa rõ tác dụng phải có tooltip và không được gán chức năng bằng suy đoán.


|Action|Behavior bắt buộc|
|---|---|

|Create|Mở create flow theo Form Presentation Policy; giữ context scope có liên quan.|

|Refresh|Refetch list và aggregate; giữ filters/sort/page nếu còn hợp lệ.|

|Import / Export|Có progress, kết quả, quyền, định dạng và lỗi từng dòng; xác minh action nào thực sự hỗ trợ.|

|Print|Dùng print contract/template; không in icon toolbar và filter controls.|

|Filter toggle|Hiện/ẩn filter UI nhưng không xóa filter đã áp dụng.|

|Column settings|Show/hide/reorder/resize/restore; lưu theo user + view key.|

|Help|Mở trợ giúp theo context module/view.|




## 6.4. Data Grid / Grid View

- Column definition phải có stable id, data field/accessor, header, type, width constraints, alignment, sortable/filterable/visible/resizable/frozen và renderer key.

- Sorting và filtering phải được serialize thành query contract, ưu tiên server-side khi dataset lớn.

- Row selection state độc lập với active row/quick-view selection.

- Row key bắt buộc ổn định; không dùng array index làm identity.

- Support sticky header, column resize, horizontal scroll, keyboard focus, empty/loading/error và row action menu.

- Virtualization là capability của DataGrid khi dataset lớn; không biến virtualization thành yêu cầu bắt buộc cho bảng nhỏ.

- Không nhúng module-specific calculations vào renderer; renderer chỉ format hoặc hiển thị dữ liệu đã được domain layer chuẩn bị.


## 6.5. Column Filters và Global Filters


|Filter type|Operator / behavior|
|---|---|

|Text|contains, equals, startsWith; debounce; clear.|

|Number / Currency|eq, ne, gt, gte, lt, lte, between.|

|Date|on, before, after, between; timezone/date-only semantics rõ ràng.|

|Select / Status|single/multi-select; label/value stable.|

|Reference / Autocomplete|remote search, permission-limited results, selected item label.|

|Boolean|true/false/any.|

|Hierarchy|branch/warehouse scope; áp dụng theo selector contract.|



Filter conditions cần hỗ trợ kết hợp AND/OR theo khả năng được công bố; bản đầu có thể chuẩn hóa AND giữa các field và OR trong nhóm multi-value. UI phải thể hiện filter đang áp dụng bằng chips/summary, có clear single và clear all. Debounce text khoảng 250–400 ms là gợi ý kỹ thuật, không thay thế yêu cầu rate-limit/query policy.


## 6.6. Pagination, summary và aggregate

List response phải trả total count và aggregate summary có phạm vi rõ ràng. Tổng số và dòng “Cộng” trong ảnh cần nhất quán với toàn bộ kết quả đã lọc, không nhầm với số bản ghi trên trang hiện tại. Nếu backend chỉ aggregate theo page, UI phải ghi nhãn minh bạch.


|Phạm vi aggregate|Quy tắc|
|---|---|

|Current page|Chỉ cộng các dòng đang hiển thị; nhãn phải ghi rõ “Trang này”.|

|Filtered result|Tổng của tất cả kết quả sau filter, không bị giới hạn bởi page; ưu tiên cho báo cáo/chứng từ.|

|Selected rows|Chỉ cộng dòng được chọn; hiển thị trạng thái và phạm vi riêng.|




## 6.7. Quick View và Row Selection

Quick View là vùng preview read-only gắn với selected/active row. Trong ảnh, vùng này có tiêu đề chứng từ, ngày, trạng thái, số dòng, detail grid và tổng tiền. Quick View phải tải chi tiết theo ID, có loading/error/empty state, cache theo key nếu an toàn, và thao tác mở toàn bộ detail. Quick View không phải Quick Edit.


# 7. Các View Surface mở rộng

Mọi view surface dùng chung Foundation, Filter, Action, Data Renderer, Feedback, Permission và Query Contract. Khác nhau ở cách biểu diễn data và interaction, không phải một bộ UI độc lập cho mỗi view type.


|View type|Use case|Shared capabilities|Quy tắc đặc thù|
|---|---|---|---|

|List View|Chứng từ, danh mục, giao dịch|Toolbar, filter, sorting, pagination, selection, row action, aggregate|Ưu tiên density, columns, server query và quick view.|

|Grid / Card View|Hàng hóa, tài sản, nội dung có hình|Search/filter, selection, action menu, pagination|Card dùng cùng field renderer, status, action; không tự tạo card styles.|

|Kanban View|Pipeline, trạng thái xử lý, cơ hội bán|Filter, search, actions, permission, empty/loading|Column = workflow state; drag/drop chỉ bật khi backend cho phép transition và trả kết quả.|

|Dashboard View|KPI, số liệu tổng quan, chart|Date/scope filter, cards, chart tokens, drilldown|Widget dùng query contract; hiển thị thời điểm cập nhật, định nghĩa metric và trạng thái stale.|

|Tracking / Timeline View|Theo dõi đơn, giao hàng, phê duyệt, lịch sử|Status badge, event renderer, filters, detail link|Event timeline read-only; audit trail không bị sửa bởi presentation.|

|Calendar View (optional)|Lịch hẹn, hạn xử lý, lịch giao|Date navigation, filters, actions|Timezone, all-day, overlap và permission phải chuẩn hóa.|



> **KHÔNG TẠO FRAMEWORK RIÊNG** List, Grid, Kanban, Dashboard và Tracking phải dùng chung tokens, controls, action system, dialog host, filters, permission gate và empty/loading/error states. Chỉ view renderer/layout khác nhau.



# 8. Form View và Document View


## 8.1. Form cơ bản

Form Framework cung cấp FormLayout, FormSection, FormField, field renderers, validation summary, dirty tracking, submit state và FormActionBar. Module định nghĩa schema/field config, async option loaders và domain validation adapter.


## 8.2. Document Form

Đối với chứng từ phức tạp như màn hình Mua hàng tham chiếu, sử dụng Document Workspace thay vì ép toàn bộ nội dung vào modal nhỏ: DocumentHeader; status and workflow action bar; tabs; master data fields; payment/terms groups; editable detail grid; attachments; references; summary/totals; audit/context panel khi cần.


|Khu vực|Component family|Rule|
|---|---|---|

|Header|DocumentHeader, DocumentCode, StatusStack|Mã, trạng thái, chi nhánh, loại chứng từ và context luôn nhất quán.|

|Navigation|DocumentTabs, SectionTabs|Tabs không làm mất dirty state; chuyển tab giữ form state.|

|Master fields|FormSection, FormField|Label, required, read-only, validation và responsive theo chuẩn.|

|Line items|DocumentLineGrid / EditableDataGrid|Keyboard edit, row add/remove, async item lookup, totals và validation theo dòng.|

|Attachments|AttachmentPanel|Upload progress, file validation, download/open, remove permission.|

|Summary|DocumentSummary|Hiển thị subtotal, discount, tax, grand total và currency/rounding rules.|

|Workflow|DocumentActionBar / WorkflowActions|Action được cung cấp bởi workflow/document service; UI không tự giả lập transition.|




## 8.3. Form modes


|Mode|Behavior|
|---|---|

|Create|Default values; field validation; create command; success state; prevent duplicate submit.|

|Edit|Load authoritative detail; dirty tracking; optimistic concurrency; preserve read-only fields.|

|View|Read-only renderer; không dùng disabled input cho mọi dữ liệu nếu cần semantics đọc.|

|Copy / Duplicate|Tạo draft mới từ dữ liệu cho phép copy; bỏ ID/audit/status/posting references không được copy.|

|Quick Edit|Chỉ sửa một phần field; scope, permission và update command riêng; không mở khóa toàn bộ form.|




# 9. Dialog, Modal, Sheet và Quick Edit Standard

Đây là phần mở rộng trọng tâm. Dialog Framework là hệ thống trình bày một task ngắn/ngữ cảnh phụ, không phải cơ chế để chứa mọi màn hình. Dialog, Sheet, Popover và Quick View có vai trò khác nhau, phải dùng đúng loại.


## 9.1. Phân loại overlay


|Pattern|Dùng khi|Không dùng khi|
|---|---|---|

|Popover|Menu nhỏ, tooltip, picker đơn giản, contextual filter.|Form dài, nhiều bước, nội dung cần scroll lớn.|

|Alert / Confirm Dialog|Thông báo, xác nhận hành động, quyết định rủi ro thấp-vừa.|Nhập nhiều field hoặc chỉnh sửa nghiệp vụ phức tạp.|

|Form Modal|Tạo/sửa một entity nhỏ, ít field, task ngắn, không cần grid phức tạp.|Chứng từ nhiều section, nhiều dòng hàng, attachments hoặc workflow phức tạp.|

|Side Sheet|Quick create/edit, detail phụ, filter panel, tác vụ trung bình; giữ context list.|Document form dài chiếm toàn bộ chiều rộng hoặc yêu cầu thao tác bảng lớn.|

|Bottom Sheet|Mobile action/filter/quick edit ngắn.|Desktop primary form; nhiều nội dung dài không có full-screen mode.|

|Full-screen Sheet / Page|Form dài nhưng cần giữ context; hoặc document workspace trên viewport hẹp.|Confirm đơn giản.|

|Quick View Panel|Preview read-only một row/record trong master-detail view.|Chỉnh sửa record.|




## 9.2. Quy tắc chọn Create/Edit presentation


|Độ phức tạp|Presentation mặc định|Ví dụ|
|---|---|---|

|Rất nhỏ|Confirm/Modal|Tạo nhanh một danh mục có vài field; xác nhận thay đổi đơn giản.|

|Nhỏ - trung bình|Side Sheet|Quick create khách hàng/đối tác; sửa nhanh một nhóm thuộc tính.|

|Trung bình, cần giữ list context|Wide Side Sheet|Tạo/sửa entity có 2-3 section, lookup, validation và tab phụ nhỏ.|

|Phức tạp / chứng từ|Full Page hoặc Full-screen Sheet|Chứng từ bán/mua có nhiều section, line-item grid, thuế, attachments, payment, workflow.|

|Mobile|Bottom Sheet hoặc Full-screen Sheet|Filter, quick edit, mini form; form phức tạp chuyển toàn màn hình.|



Không dùng số field như một ngưỡng cứng duy nhất. Quyết định còn phụ thuộc quan hệ field, số bước, grid, async lookup, độ dài validation, attachment, workflow và mức độ mất context nếu rời list.


## 9.3. Cấu trúc chuẩn của Dialog / Sheet


```ts
DialogHost
  └── DialogSurface (Modal | SideSheet | BottomSheet | FullScreen)
       ├── DialogHeader
       │    ├── Title + Description
       │    ├── Context / Status (optional)
       │    └── CloseButton
       ├── DialogBody
       │    └── Form / Detail / Picker / Custom approved slot
       └── DialogFooter
            ├── SecondaryActions (Cancel / Back)
            └── PrimaryAction (Save / Apply / Confirm)
```


|Element|Required behavior|
|---|---|

|Header|Title diễn đạt task; description/context khi cần; close button có accessible label.|

|Body|Scroll độc lập khi nội dung dài; giữ header/footer ổn định; có loading/error state.|

|Footer|Primary action rõ ràng; Cancel/Back secondary; nút có loading/disabled; tránh nhiều primary cạnh tranh.|

|Close behavior|Xử lý dirty state; không mất dữ liệu âm thầm.|

|Focus|Focus vào title/field hợp lý khi mở; focus trap; trả focus về trigger khi đóng.|

|Stacking|Một dialog host quản lý z-index và nested dialogs; popover/menu không bị che sai.|




## 9.4. Create Dialog / Sheet

- Khi mở, nhận context từ list: chi nhánh, kho, khách hàng đang chọn, loại chứng từ hoặc parent record nếu có.

- Khởi tạo default values từ form contract; không hardcode default trong từng nút mở dialog.

- Hiển thị required marker, field hints, validation summary và lỗi theo field.

- Không gọi create API khi form chưa valid; disable primary action khi submit hoặc đang chờ lookup bắt buộc.

- Chống double-submit; xử lý timeout/retry/idempotency theo mutation contract.

- Sau thành công: close hoặc chuyển success state theo policy; invalidate list/detail/query; chọn row mới nếu flow yêu cầu.

- Lỗi server giữ input người dùng; hiển thị lỗi tổng thể và lỗi field có thể mapping.


## 9.5. Edit Dialog / Sheet

- Load bản ghi theo ID và permission; render skeleton/loading không flash dữ liệu record cũ.

- Chỉ bật field được sửa theo quyền và state nghiệp vụ; read-only phải thể hiện rõ.

- Có dirty tracking; Cancel/Close khi dirty phải hỏi xác nhận bỏ thay đổi.

- Sử dụng version/updatedAt/ETag hoặc concurrency token nếu API hỗ trợ; khi conflict không ghi đè im lặng.

- Sau khi lưu, cập nhật list row, aggregate, Quick View và các cache liên quan.

- Không dùng cùng một form unrestricted cho draft, posted, cancelled; mode/state phải xác định field/actions khả dụng.


## 9.6. Delete / Remove / Cancel Dialog

> **QUY TẮC AN TOÀN** Delete danh mục/bản nháp, remove line item và cancel/void chứng từ là ba command khác nhau. Không dùng một nút “Xóa” chung cho tất cả trường hợp.



|Đối tượng|Pattern|Rule bắt buộc|
|---|---|---|

|Master data chưa được tham chiếu|ConfirmDialog|Nêu tên đối tượng; kiểm tra dependency; yêu cầu permission; soft-delete nếu policy yêu cầu.|

|Master data đã được tham chiếu|Block hoặc Archive/Deactivate dialog|Thông báo dependency; ưu tiên deactivate/archive; không phá vỡ lịch sử.|

|Draft chứng từ chưa ghi sổ|DeleteDraft confirmation|Kiểm tra quyền và dependency; ghi audit event nếu xóa được.|

|Chứng từ đã ghi sổ|Cancel/Void/Reversal workflow|Không hard-delete; dùng workflow/action và bút toán đảo theo accounting/document rules.|

|Dòng hàng trong form chưa lưu|RemoveLine confirmation tùy rủi ro|Chỉ xóa khỏi draft UI state; recalculate totals; không phải xóa chứng từ.|

|Bulk delete|BulkConfirm + result report|Preview số lượng, lỗi từng record, permission và partial-success semantics.|



Dialog xác nhận phải hiển thị record identity, lý do/ảnh hưởng, hậu quả có thể đảo ngược hay không, và action button đặt tên đúng nghiệp vụ: Xóa bản nháp, Ngừng sử dụng, Hủy chứng từ, Từ chối, Hoàn tác... Không đặt tất cả dưới nhãn Xóa.


## 9.7. Quick Edit

Quick Edit là chỉnh sửa có phạm vi hẹp mà không mở full detail page. Nó khác Quick View (read-only) và khác Edit Form (toàn bộ entity/document).


|Kiểu Quick Edit|Dùng khi|Chuẩn tương tác|
|---|---|---|

|Inline Cell Edit|Một field độc lập, ít rủi ro, không cần context field khác.|Click/double click hoặc action rõ; Enter/Save; Esc/Cancel; validate cell; show saving/error.|

|Row Quick Edit|Một nhóm field liên quan trong một row.|Mở Side Sheet hoặc compact form; chỉ khai báo editable fields; Save/Cancel rõ.|

|Quick Edit Sheet|Cần giữ list context nhưng có lookup/validation phụ thuộc.|Load record; field dependency; dirty confirm; optimistic concurrency.|

|Bulk Quick Edit|Sửa cùng thuộc tính trên nhiều row.|Chọn records; hiển thị scope; xác nhận áp dụng; report success/failure per row.|



Không dùng inline edit cho field ảnh hưởng posting, tồn kho, công nợ, tổng tiền, trạng thái workflow hoặc nhiều field phụ thuộc nếu backend yêu cầu một business command toàn vẹn. Các trường hợp đó phải gọi domain action hoặc mở document form/action flow.


## 9.8. Quick View vs Quick Edit vs Detail Page


|Mode|Mục tiêu|Mutation?|Surface|
|---|---|---|---|

|Quick View|Xem nhanh thông tin record và line items.|Không.|Inline panel/split pane.|

|Quick Edit|Sửa trường được phép với scope hạn chế.|Có.|Inline cell hoặc Side Sheet.|

|Detail Page|Xem/chỉnh sửa đầy đủ record/document và workflow.|Tùy mode/quyền.|Full page / Document Workspace.|




## 9.9. Dialog state machine


```ts
closed → opening → loading → ready
                         ├── dirty
                         ├── validating → ready | invalid
                         ├── submitting → success → closing → closed
                         │                 ├── error → ready
                         │                 └── conflict → conflict-resolution
                         └── close-request → (clean ? closed : discard-confirmation)
```

State machine trên là mô hình logic đề xuất; tên state cụ thể có thể map theo state library hiện hữu. Bắt buộc phân biệt loading dữ liệu, validation, submit, server error, conflict và unsaved changes.


## 9.10. Keyboard, focus và responsive

- Focus trap trong modal/sheet; Tab và Shift+Tab không thoát ra background.

- Escape đóng nếu không dirty và policy cho phép; nếu dirty phải xác nhận discard.

- Click backdrop không được tự đóng destructive confirm hoặc form dirty.

- Khi đóng trả focus về trigger; khi mở focus vào heading hoặc field đầu tiên phù hợp.

- Side Sheet desktop trượt từ cạnh phải; trên mobile chuyển bottom/full-screen theo breakpoint và mức phức tạp.

- Nested dialog phải hiếm; nếu cần, dialog con đóng trước và trả focus về dialog cha.


# 10. Action Components và Business Action


## 10.1. Phân lớp Action


|Action layer|Vai trò|Ví dụ|
|---|---|---|

|UI Action|Điều khiển component/view.|Open filter, toggle column settings, expand tree.|

|CRUD Action|Tạo/sửa/xóa bản ghi theo CRUD contract.|Create record, update entity, delete draft.|

|Business Action|Thực thi nghiệp vụ domain/workflow.|Post, approve, reject, pay, ship, cancel, reverse.|

|Navigation Action|Điều hướng hoặc mở context.|Open detail, open attachment, switch view.|




## 10.2. Action Contract


```ts
interface ActionDefinition<TContext = unknown> {
  id: string;
  label: string;
  icon?: string;
  variant: "primary" | "secondary" | "outline" | "ghost" | "danger";
  permission?: string;
  visibleWhen?: (context: TContext) => boolean;
  disabledWhen?: (context: TContext) => boolean;
  confirm?: ConfirmDefinition;
  execute: (context: TContext) => Promise<ActionResult>;
}
```

Visibility/disabled conditions là UX hints. Quyền và trạng thái phải được xác nhận lại ở backend/domain service. UI không được tự suy luận rằng hidden action đồng nghĩa secure action.


## 10.3. Action feedback

- Có loading state theo action/record để không khóa toàn màn hình không cần thiết.

- Có success/error feedback có thể hành động; tránh toast chỉ nói “Có lỗi”.

- Với bulk actions, trả kết quả theo từng bản ghi và hỗ trợ tải báo cáo lỗi nếu nhiều dòng.

- Sau mutation phải invalidate đúng query keys: list, aggregate, quick view, detail và dashboard liên quan.


# 11. Data Components, Contracts và Query Model


## 11.1. Data contract tiêu chuẩn


```ts
type SortDirection = "asc" | "desc";

interface ListQuery {
  search?: string;
  scope?: Record<string, string[]>;
  filters?: FilterCondition[];
  sort?: { field: string; direction: SortDirection }[];
  page?: number;
  pageSize?: number;
}

interface ListResult<T> {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
  aggregates?: AggregateResult[];
}

interface FilterCondition {
  field: string;
  operator: string;
  value: unknown;
}

interface AggregateResult {
  field: string;
  operation: "sum" | "count" | "avg" | "min" | "max";
  value: number | string;
  scope: "page" | "filtered" | "selected";
}
```


## 11.2. Column contract


```ts
interface ColumnDefinition<T> {
  id: string;
  accessor: keyof T | ((row: T) => unknown);
  header: string;
  dataType: "text" | "number" | "currency" | "date" | "status" | "reference" | "actions";
  width?: number;
  minWidth?: number;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  filter?: FilterDefinition;
  resizable?: boolean;
  pin?: "left" | "right";
  rendererKey?: string;
}
```


## 11.3. Form contract


```ts
interface FormDefinition<TValues> {
  id: string;
  title: string;
  mode: "create" | "edit" | "view" | "quick-edit";
  sections: FormSectionDefinition[];
  initialValues?: Partial<TValues>;
  validate: (values: TValues) => ValidationResult;
  submit: (values: TValues, context: FormContext) => Promise<MutationResult>;
  presentation: "page" | "modal" | "side-sheet" | "full-screen-sheet";
}
```


## 11.4. Dialog contract


```ts
type DialogSurface = "modal" | "side-sheet" | "bottom-sheet" | "full-screen-sheet";

interface DialogDefinition<TInput = unknown, TResult = unknown> {
  id: string;
  surface: DialogSurface;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl" | "full";
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  confirmDiscardWhenDirty?: boolean;
  input?: TInput;
  onConfirm?: (input: TInput) => Promise<TResult>;
  onClose?: (reason: "cancel" | "success" | "escape" | "backdrop") => void;
}
```

Các interface là pseudo-contract để thống nhất design discussion. Trước khi implement cần map với TypeScript type/schema validation, query library, form library và state management đang được dự án sử dụng; tránh tạo abstraction mới nếu repository đã có contract tương đương.


# 12. View Framework package và API governance


## 12.1. Package boundaries mục tiêu


```ts
view-framework/
  foundation/       # tokens, theme, typography, icons
  primitives/       # button, input, badge, popover
  actions/          # toolbar, menus, action resolver
  data/             # grid, table, renderer, pagination, aggregate
  filters/          # search, date, column, hierarchy selectors
  forms/            # form layout, field registry, validation UI
  dialogs/          # host, modal, confirm, sheet, bottom sheet
  documents/        # document header, tabs, summary, line grid
  views/            # list, grid/card, kanban, dashboard, tracking
  feedback/         # loading, empty, error, toast, skeleton
  contracts/        # public types and schemas
  testing/          # test utilities, fixtures, accessibility helpers
  docs/             # usage, patterns, migration and examples
```

Đây là logical package map, không mặc định physical folder names hiện tại. Sau source audit cần chọn mapping phù hợp với monorepo/package layout; không di chuyển/đổi tên chỉ để khớp sơ đồ nếu làm tăng rủi ro không cần thiết.


## 12.2. API stability

- Public exports phải được tập trung qua entry point được công bố; module không import internal file path.

- Component props/contracts có versioning và changelog; breaking changes có migration path.

- Internal implementation không được module truy cập trực tiếp.

- Story/demo/examples là một phần của component acceptance, không phải tài liệu tùy chọn.

- Deprecation có thời hạn và warning; không xóa API âm thầm giữa các module.


# 13. Chính sách bắt buộc cho module Bán hàng: 100% dùng chuẩn chung

> **POLICY S-001** Module Bán hàng MUST sử dụng 100% component, style, interaction pattern, contracts và view containers thuộc phạm vi View Framework đã được chuẩn hóa. CẤM tạo bản sao hoặc implementation song song cho năng lực đã tồn tại.



## 13.1. Phạm vi 100%


|Phạm vi|Mức tuân thủ|Điều được phép|
|---|---|---|

|Theme / Design tokens|100%|Chọn theme/variant/token đã công bố; không local hardcode.|

|Action Components|100%|Khai báo action config; không tự code Button/menu/toolbar thay thế.|

|Data Components|100%|Khai báo column/renderer config; không tự tạo table/grid.|

|Dialog / Sheet|100%|Đăng ký DialogDefinition/Sheet config; không tự dựng modal/drawer.|

|List / Grid / Kanban / Dashboard / Tracking|100%|Dùng view container chuẩn; module cung cấp data adapter và configuration.|

|Form / Document UI|100%|Dùng form fields, form layout, document layout, validation shell; module cung cấp schema và business behavior.|

|Domain logic|Theo module|Được viết mới nếu là logic bán hàng thực sự; phải tách khỏi shared presentation.|

|Custom renderer/extension|Có điều kiện|Chỉ qua extension point công khai, test và review; nếu tái sử dụng ở module khác phải promote vào framework.|




## 13.2. Những điều CẤM

- Cấm tạo component Button, Input, Select, Modal, Drawer, Sheet, Table, DataGrid, FilterBar, Toolbar, StatusBadge hoặc PageLayout riêng trong module nếu framework đã có năng lực tương đương.

- Cấm copy source component từ View Framework sang module rồi sửa trực tiếp.

- Cấm tạo CSS override để thay đổi behavior/appearance chuẩn; thay đổi dùng token/variant/extension point.

- Cấm import internal path hoặc phụ thuộc vào private implementation của framework.

- Cấm tạo dialog CRUD riêng nếu có FormDialog/SideSheet/ConfirmDialog chuẩn.

- Cấm tự quản lý state dialog/list/form song song với state controller chuẩn nếu làm lệch lifecycle và behavior.

- Cấm bỏ qua Permission/Action/Document contracts bằng cách chỉ ẩn nút phía client.


## 13.3. Quy trình khi thiếu capability


```ts
1. Search Component Catalog và docs của View Framework.
2. Kiểm tra composition/props/slots/renderers/adapters hiện có.
3. Nếu thiếu: tạo View Framework Enhancement Request (VFER).
4. Mô tả use case ở ít nhất 2 module hoặc chứng minh là platform capability.
5. Thiết kế API + acceptance + accessibility + test + migration.
6. Implement trong View Framework, không implement local trong Sales.
7. Release/version component; cập nhật docs/catalog.
8. Module Sales consume public API và bổ sung integration test.
```


## 13.4. Exception policy

Ngoại lệ chỉ được chấp nhận khi có giới hạn kỹ thuật hoặc yêu cầu pháp lý/nghiệp vụ không thể giải quyết bằng extension point hiện có. Mỗi exception phải có owner, lý do, phạm vi, risk, test, ngày hết hạn và kế hoạch đưa năng lực vào framework. Exception không được trở thành tiền lệ copy component.


# 14. Áp dụng View Framework vào module Bán hàng

Module Bán hàng là conformance module đầu tiên sau khi chuẩn hóa Mua hàng. Những mục dưới đây là cấu trúc UI mục tiêu để kiểm tra reuse; trường nghiệp vụ cụ thể phải được BA/PO xác nhận với nghiệp vụ bán hàng thực tế.


## 14.1. Sales List


|Khối|Tái sử dụng từ framework|Cấu hình riêng của Sales|
|---|---|---|

|Scope bar|BranchWarehouseSelector, GlobalDateFilter|Phạm vi chi nhánh/kho/kênh bán phù hợp nghiệp vụ.|

|Toolbar|ListToolbar, ActionButton, ColumnSettings|Create sales document, import/export/print theo chức năng có thật.|

|Filter|GlobalSearch, DateRange, ColumnFilter, SavedFilters|Khách hàng, loại bán, trạng thái thanh toán/giao hàng/hóa đơn nếu có.|

|Grid|DataGrid, ColumnRenderer, AggregateFooter|Columns: mã phiếu, khách hàng, ngày, tổng tiền, trạng thái, actions.|

|Row actions|RowActionResolver, DropdownMenu, PermissionGate|View/edit/confirm/ship/collect/cancel theo state machine thật.|

|Quick view|QuickViewPanel, DetailGrid, DocumentSummary|Preview dòng hàng, số lượng, đơn giá, chiết khấu, thuế, tổng.|




## 14.2. Sales Document Form


|Khu vực|Component chuẩn|Sales-specific config|
|---|---|---|

|Document header|DocumentHeader, DocumentStatus|Mã chứng từ, ngày, chi nhánh, loại bán, trạng thái.|

|Customer section|FormSection, AutocompleteField|Khách hàng, địa chỉ, thông tin liên hệ và dữ liệu giá liên quan.|

|Line items|DocumentLineGrid, MoneyField, NumberField|Sản phẩm/dịch vụ, đơn vị, số lượng, đơn giá, discount, tax.|

|Payment/shipping|FormSection, SelectField, DateField|Điều khoản thanh toán, giao hàng, phương thức thanh toán nếu có.|

|Attachments|AttachmentPanel|Chứng từ liên quan, file đính kèm.|

|Summary|DocumentSummary|Tổng hàng, discount, tax, phí, tổng phải thu.|

|Workflow|DocumentActionBar|Lưu nháp, xác nhận, hoàn tất, giao hàng, thu tiền hoặc hủy theo domain rules.|




## 14.3. Sales Dialog / Sheet


|Use case|Presentation chuẩn|Ghi chú|
|---|---|---|

|Tạo khách hàng nhanh từ Sales Form|Side Sheet|Sau khi tạo thành công trả selected customer về field gốc.|

|Sửa nhanh thông tin khách hàng|Side Sheet|Chỉ field cho phép sửa; invalidate customer/list references.|

|Thay đổi một thuộc tính đơn giản trên row|Inline Quick Edit|Chỉ khi không tác động tới posting/stock/finance/workflow.|

|Xác nhận nghiệp vụ|ConfirmDialog|Tên action phải mô tả command cụ thể.|

|Hủy chứng từ đã xác nhận/ghi sổ|Workflow/Cancel Dialog|Không dùng hard delete; backend/document service quyết định reversal.|

|Tạo/sửa chứng từ bán hàng phức tạp|Document Workspace|Không nhồi line grid/attachments/workflow vào modal nhỏ.|




## 14.4. Sales conformance mapping

Trước khi bắt đầu refactor, tạo mapping từng màn hình/form/action hiện tại của Sales với component chuẩn. Mỗi item phải có status: Reuse As-Is, Configure, Extend Framework, Replace Legacy, hoặc Exception Approved. Không chấp nhận trạng thái “custom” mà không có lý do và owner.


# 15. Mở rộng sang Kho, Tài sản, Thu chi và module khác

Sau Sales, các module tiếp theo không được tự khởi tạo UI standards khác. Chúng sử dụng cùng View Framework và có thể đề xuất capability mới theo VFER. Chỉ khác data schema, column configuration, forms, actions và domain adapter.


|Module|View patterns dự kiến|Các khác biệt được phép|
|---|---|---|

|Kho|List, Grid, Tracking, Document Form, Quick View|Tồn kho, lô/hạn dùng, vị trí kho, điều chuyển, nhập/xuất; renderer qua registry.|

|Tài sản|List, Grid, Dashboard, Tracking, Form/Sheet|Nhóm tài sản, nguyên giá, khấu hao, vị trí, tình trạng; business validation riêng.|

|Thu chi|List, Document Form, Dashboard, Tracking|Thu/chi, tài khoản, đối tượng, payment status; command và permission riêng.|

|CRM / Khách hàng|List, Grid, Kanban, Dashboard, Timeline|Pipeline/interaction/customer profile; cùng filter/action/form contracts.|




# 16. Lộ trình triển khai và cổng nghiệm thu


|Phase|Đầu việc|Deliverable / Gate|
|---|---|---|

|P0 - Source audit|Đọc source mua hàng, web-shell, view framework, contracts; inventory components và dependency.|Existing component catalog; source map; duplication report; test baseline.|

|P1 - Design system|Tokens, typography, spacing, controls, states, responsive.|Design token spec; visual regression baseline.|

|P2 - Core components|Action, Data, Filter, Form, Dialog/Sheet, feedback.|Component catalog + stories + unit/accessibility tests.|

|P3 - View containers|List, Grid, Kanban, Dashboard, Tracking; Quick View/Quick Edit.|View contracts + example screen + interaction tests.|

|P4 - Mua hàng baseline|Refactor/mapping Mua hàng sang shared framework; không đổi business behavior ngoài scope.|Purchase parity checklist; regression suite; approval.|

|P5 - Sales conformance|Triển khai Sales bằng framework; mọi deviation qua VFER/exception.|100% conformance report; sales UAT; no duplicated UI.|

|P6 - Rollout|Kho, Tài sản, Thu chi và module khác.|Reuse report theo module; framework release cadence.|




## 16.1. Source audit bắt buộc trước implementation

- Inventory source: component names, exports, folders, dependencies, styles, providers, state management.

- Xác định component nào đã reusable, component nào chỉ local ở Mua hàng, component nào duplicate trong modules.

- Inspect create/edit/delete/quick edit/dialog interactions thực tế bằng code và runtime, không chỉ screenshot.

- Inspect APIs/contracts cho list query, filters, pagination, sorting, aggregates, actions, permissions, document lifecycle.

- Chạy test hiện tại và lưu baseline để refactor không làm hỏng nghiệp vụ.


## 16.2. Definition of Done cho shared component

- Có public API và TypeScript types/schema; props/variants documented.

- Có design tokens; không có hardcoded styles trái chuẩn.

- Có loading/empty/error/disabled/invalid/selected states phù hợp.

- Có keyboard/focus/accessibility checks.

- Có unit tests, interaction tests và story/example tối thiểu.

- Có responsive behavior và visual regression evidence.

- Có permission/async/error contract nếu component liên quan data/action.

- Có changelog, version, migration note và owner.

- Không có chữ viết thẳng, so sánh bằng chữ hay định dạng riêng; vẽ đúng ở `vi` và `en`; không có provider thì ra tiếng Việt. <!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: DoD component -->


## 16.3. Definition of Done cho module Sales

- Tất cả màn hình CRUD, form, documents, lists, grids, dialog/sheets, quick view/edit map tới shared components.

- Không có component UI duplicate trong Sales; exception có approval và expiry.

- Tất cả style đến từ tokens/variants; không có local visual fork.

- Tất cả action có permission mapping và server-side enforcement.

- Các create/edit/delete/cancel/quick edit flows có tests và state/error coverage.

- List, grid, quick view, aggregate và filter được kiểm thử đồng bộ.

- Pass accessibility, responsive, regression và Sales UAT.

- Mọi màn Bán hàng chạy được `vi` và `en` theo tiêu chí ở 100-I18N mục 6; thao tác ghi sổ cho cùng kết quả ở hai ngôn ngữ. <!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: DoD Bán hàng -->


# 17. Quality, testing và observability


|Test layer|Phạm vi tối thiểu|
|---|---|

|Unit|Formatters, filter serializers, state reducers, action resolver, dialog lifecycle, hierarchy selection.|

|Component interaction|Keyboard, focus, disabled, loading, validation, close guards, sheet resize, grid selection.|

|Contract tests|List query/response, pagination, aggregate scope, permission/action contract, dialog result.|

|Integration|Create/edit/delete/quick edit; row action → API → list/summary refresh; dialog error recovery.|

|E2E|Purchase baseline and Sales conformance journeys; desktop and mobile/tablet critical flows.|

|Visual regression|Token/variant baseline for list, form, modal, sheet, grid, Kanban, dashboard and tracking.|

|Accessibility|Focus order, accessible names, labels, contrast, keyboard-only flow, screen reader semantics.|

|Performance|Large list, hierarchy tree, virtualized grid, rapid filter changes, dialog open/close and data fetch.|

|i18n|Danh mục vi/en đủ khoá và cùng tham số; vẽ hai ngôn ngữ; bốn trạng thái; bất biến dữ liệu, tiền, quyền, nhật ký.|



Observability nên ghi nhận event/error context đủ để debug nhưng không log dữ liệu nhạy cảm: view key, component key, action id, request correlation id, entity type/id đã mask theo policy, duration, result/error code. Không ghi raw form payload hoặc thông tin khách hàng nếu không có cơ sở/policy.


# 18. Rủi ro và biện pháp kiểm soát


|Rủi ro|Hậu quả|Biện pháp|
|---|---|---|

|Tạo framework thứ hai song song|UI phân mảnh, khó nâng cấp.|Source audit, catalog, import rules, reuse gate, code review.|

|Ép mọi form vào modal|Màn hình chật, khó dùng, lỗi thao tác.|Presentation decision matrix; document workspace cho chứng từ phức tạp.|

|Quick View bị dùng để sửa|State/permission/refresh không rõ.|Tách Quick View read-only khỏi Quick Edit mutation.|

|Delete chứng từ đã ghi sổ|Mất audit và sai sổ.|Dùng cancel/reversal workflow, backend enforcement.|

|Tổng aggregate theo page nhưng nhãn toàn bộ|Người dùng hiểu sai số liệu.|Aggregate scope trong API/response và UI label.|

|UI tự quyết quyền|Lỗ hổng bảo mật.|Server-side authorization là nguồn quyết định.|

|Sales custom vì tiến độ|Phá vỡ reuse policy.|Không merge nếu chưa có shared API hoặc exception approval.|

|Abstraction quá sớm|Framework phức tạp, khó dùng.|Mua hàng baseline + Sales conformance test trước khi mở rộng quá nhiều.|




# 19. Decision log và câu hỏi cần chốt ở source audit


|Chủ đề|Quyết định định hướng|Cần xác minh/chốt|
|---|---|---|

|Existing View Framework|Tái sử dụng framework hiện có nếu tương đương.|Package path, exports, props, version, test status.|

|Dialog manager|Một host quản lý modal/sheet và lifecycle.|Project hiện có portal/dialog provider hay không.|

|Form library|Giữ library hiện tại; wrap bằng chuẩn visual/API.|Form state, schema validator, async validation.|

|Grid library|Ưu tiên reuse grid hiện có.|Capabilities: tree, virtual, pin, filter row, edit, aggregate.|

|State/query|Dùng state/query system hiện hành.|Cache invalidation, optimistic update, request cancellation.|

|Permissions|Backend authoritative; UI PermissionGate là affordance.|Policy API và row-level/field-level permissions.|

|Delete lifecycle|Tách delete master, delete draft, cancel/reversal.|Document status transitions và accounting posting rules thực tế.|

|View types|Một contract family cho nhiều view renderer.|Kanban/dashboard/tracking hiện đã có phần nào, phần nào thiếu.|




# 20. Checklist triển khai tổng hợp

- [ ] Đã source-audit module Mua hàng và lập inventory component hiện hữu.

- [ ] Đã mapping Web Shell, View Framework, Document/Workflow, API và Accounting boundaries.

- [ ] Đã chốt Design Tokens và visual baselines.

- [ ] Đã chuẩn hóa Action Components và action resolver.

- [ ] Đã chuẩn hóa Data Components, DataGrid, ColumnRenderer và AggregateFooter.

- [ ] Đã chuẩn hóa Filter components và Branch/Warehouse Selector.

- [ ] Đã chuẩn hóa Form/Document view và line-item grid.

- [ ] Đã chuẩn hóa DialogHost, Modal, ConfirmDialog, SideSheet, BottomSheet.

- [ ] Đã chuẩn hóa Create, Edit, Delete/Cancel và Quick Edit flows.

- [ ] Đã tách rõ Quick View read-only và Quick Edit mutation.

- [ ] Đã chuẩn hóa List, Grid, Kanban, Dashboard và Tracking views.

- [ ] Đã có public contracts, docs, stories và test coverage.

- [ ] Đã refactor Mua hàng và pass regression/parity.

- [ ] Đã áp dụng Sales với 100% reuse và không có duplicate UI.

- [ ] Đã có VFER/exception governance và CI/code review gate.

- [ ] Component chung và Bán hàng chạy được VI/EN, không phát sinh nợ i18n mới. <!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: checklist tổng -->

- [ ] Đã có kế hoạch reuse cho Kho, Tài sản, Thu chi và module khác.


# Phụ lục A. Mapping từ hai ảnh Mua hàng sang View Framework


|Màn hình tham chiếu|Quan sát|Shared component / pattern mục tiêu|
|---|---|---|

|Mua hàng - List|Selector Chi nhánh Tất cả trong VPT; tabs Cây/Danh sách/Kho; search; active toggle; chọn tất; expand/collapse.|BranchWarehouseSelector + HierarchyTree + SelectionToolbar.|

|Mua hàng - List|Thêm, refresh, icon actions, print, filter, settings, help.|ListToolbar + ActionRegistry + ColumnSettings.|

|Mua hàng - List|Header/filter row/data rows/status/action/aggregate.|DataGrid + ColumnFilterRow + ColumnRenderer + RowActionMenu + AggregateFooter.|

|Mua hàng - List|Tổng số và Quick View bên dưới, detail grid, tổng tiền.|ListSummary + ResizableSplitPane + QuickViewPanel + DetailGrid.|

|Mua hàng - Form|Document header, trạng thái, tabs và thông tin supplier/invoice.|DocumentHeader + DocumentTabs + FormSection + FormField.|

|Mua hàng - Form|Điều khoản thanh toán và action trả tiền.|FieldGroup + MoneyField + BusinessAction.|

|Mua hàng - Form|Detail grid hàng hóa, kho, tài khoản, số lượng, thuế, lot/expiry.|DocumentLineGrid + ColumnRenderer + Inline Validation.|

|Mua hàng - Form|Tra cứu hóa đơn, attachment và totals.|ReferencePanel + AttachmentPanel + DocumentSummary.|




# Phụ lục B. Component catalog - yêu cầu tối thiểu


|Category|Must-have components|
|---|---|

|Action|Button, IconButton, ButtonGroup, DropdownMenu, ActionBar, ListToolbar, RowActionMenu, BulkActionBar, PermissionGate.|

|Data|DataGrid, DataTable, GridView, ColumnHeader, GridCell, ColumnRenderer, Pagination, AggregateFooter, SelectionModel.|

|Filter|GlobalSearch, DateRangeFilter, FilterBar, ColumnFilter, FilterChips, SavedFilters, BranchWarehouseSelector.|

|Dialog|DialogHost, Modal, ConfirmDialog, AlertDialog, FormDialog, SideSheet, BottomSheet, FullScreenSheet.|

|Quick interaction|QuickViewPanel, InlineEditCell, QuickEditSheet, ResizableSplitPane.|

|Form/document|FormLayout, FormSection, FormField, FieldRenderer, ValidationSummary, DocumentHeader, DocumentTabs, DocumentLineGrid, DocumentSummary, AttachmentPanel.|

|Views|ListView, GridView, KanbanView, DashboardView, TrackingView, TimelineView, ViewSwitcher.|

|Feedback|LoadingState, Skeleton, EmptyState, ErrorState, Toast, ProgressIndicator, ConflictState.|




# Phụ lục C. Thuật ngữ


|Thuật ngữ|Định nghĩa trong tài liệu|
|---|---|

|View Framework|Lớp component, pattern, contracts và renderers dùng chung để xây UI nghiệp vụ.|

|Web Shell|Khung host cấp ứng dụng, nơi module/view được render.|

|Dialog|Overlay task ngắn; gồm modal/confirm và các surface tương ứng.|

|Sheet|Panel trượt (side/bottom/full-screen) giữ context của màn hình trước.|

|Quick View|Preview read-only của một record trong list/master-detail.|

|Quick Edit|Mutation có phạm vi nhỏ, inline hoặc sheet, không mở full detail.|

|Business Action|Command nghiệp vụ như approve, post, pay, cancel, ship.|

|VFER|View Framework Enhancement Request - đề xuất bổ sung capability vào framework.|

|Conformance|Mức độ module tuân thủ các public contracts và component chuẩn.|




# Nguồn tham khảo và ghi chú
