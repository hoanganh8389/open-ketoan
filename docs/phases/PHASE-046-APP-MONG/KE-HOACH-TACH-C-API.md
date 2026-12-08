# PHASE-046 · Kế hoạch tách nhóm C phía API (4 666 dòng)
<!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — kế hoạch tách 13 khối C của API thành năm lượt A–E (S046-12…16); chủ dự án đồng ý đề xuất Q046-6…8 -->

> Thuộc đợt 3d ([README](README.md) §Thứ tự đợt). Việc: S046-12…S046-16 ở [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md). Nguồn số: [PHAN-LOAI-API](PHAN-LOAI-API.md), kiểm lại số dòng từng tệp trên `main` `3b33320c` ngày 08/12.

## Vì sao

Nhóm C của API là 4 666 dòng hạ tầng chung mà lõi open-silk chưa có. Mỗi app Bizcity Open (open-cake, open-kiot…) sẽ phải viết lại các khối này nếu chúng còn nằm trong open-ketoan. Kế hoạch chia 4 666 dòng thành 13 khối, mỗi khối có điểm cắt rõ: phần nào đi lõi, phần nào ở lại app làm keo hoặc làm sổ đăng ký.

## Quy trình cho mỗi khối

| Bước | Ở đâu | Việc | Chờ lõi? |
|---|---|---|---|
| 1 | open-ketoan | Kiểm lại trên `main`: số dòng, nơi import, tệp web và test gọi route, claim đang mở đụng tệp | không |
| 2 | open-ketoan | Tách trong app, không đổi hành vi: chữ kế toán thành sổ đăng ký app tự khai (bảng route, chế độ, phép kiểm) | không |
| 3 | open-silk | Claim + chữ chốt: mã action, đường route, móc đăng ký, chủ bảng | — |
| 4 | open-silk | Lõi làm, test, phát hành bản beta | — |
| 5 | open-ketoan | Nâng lõi, đổi chỗ gắn **một lần** (không gắn song song), xoá bản riêng, chỉ để lại keo | có |
| 6 | open-ketoan | Cổng (dưới đây), số dòng bỏ được vào nhật ký checklist | — |

Cổng chung của bước 6: selfcheck `--strict`, typecheck, toàn bộ test PostgreSQL, `api-surface.json` trước / sau lệch 0 (đường route và mã action), `node scripts/do-app-mong.mjs` báo dòng giảm.

Bước 1–2 làm được ngay. Bước 5 nên chờ PHASE-045 B6 (S046-3) để chỉ gắn trên một đường khởi động; khối nào cần gắn trước B6 thì gắn ở cả `app.ts` và `main-uar.ts` trong cùng PR.

## Mười ba khối

Cột "Web / test" là số tệp gọi route trong `apps/web/src` + `modules` / trong `apps/api/test` + `tests`, đo trên `main` 08/12. Cột "Lõi đã có" đo trên open-silk `main` `32305fbf`.

| # | Khối | Tệp ở app | Dòng | Web / test | Lõi đã có | Đi lõi | Ở lại app |
|---|---|---|---|---|---|---|---|
| 1 | Presence | `system/presence.ts` | 131 | 1 / 4 | chưa | cả khối, thành module tùy chọn | không |
| 2 | Lỗi trình duyệt | `system/client-errors.routes.ts` | 82 | 1 / 2 | bộ ghi trong `core/logger` | route `POST /api/v1/system/client-errors` | không |
| 3 | Sự kiện, bằng chứng, mã phát hiện | `system/events.routes.ts`, `evidence.routes.ts`, `findings.routes.ts` | 210 | 3 / 6 | engine, chưa có action | bề mặt action `core.events.*`, `core.evidence.*`, `core.findings.*` | không |
| 4 | Bảng mô tả lõi | `system/engines.routes.ts`, `dev-tools-board.routes.ts` | 128 | 4 / 4 | — | ~~không có mã chạy; chuyển nội dung sang tài liệu open-silk~~ không: hai route đọc tài liệu của chính open-ketoan <!-- [2026-12-08 08:02 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — khối 4 ở lại app --> | cả khối |
| 5 | Thư viện | `system/libraries.routes.ts` | 411 | 9 / 8 | engine + `core.library.attest` | 12 action `core.library.*` còn lại | khai thư viện kế toán (`library-bindings`) |
| 6 | Quản lý ứng dụng | `apps/apps.routes.ts`, `apps.service.ts` | 265 | 3 / 7 | bảng `app_installations` | 5 action `core.app.*`, đổi vé | đăng ký quyền qua `registerModulePermissions` thay `KETOAN_PERMISSIONS` |
| 7 | MCP | `system/mcp.routes.ts`, `core/json-schema.ts` | 220 | 0 / 16 | bảng `mcp_confirm_tokens`, `expose.mcp` | route `POST /mcp`, token xác nhận | `mode:'accounting'` thành chế độ app khai |
| 8 | Hướng dẫn | `help/help.routes.ts` | 249 | 2 / 3 | chưa | 6 action `core.help.*`, bảng `help_cards`, `help_places` | nội dung thẻ (dữ liệu app nạp) |
| 9 | Mẫu in | `print-templates/print-template.routes.ts`, `print-profile.routes.ts` | 266 | 6 / 4 | chưa | lưu và phân giải mẫu theo đơn vị → chi nhánh, bảng `print_profiles`, `print_template_settings` | danh mục mẫu chứng từ kế toán |
| 10 | Soi lược đồ | `system/schema.service.ts` | 148 | 1 / 2 | `db/schema-snapshot`, `db/lean-check` | phần đọc `pg_catalog` | `schema-catalog.ts` (mô tả bảng kế toán, nhóm N) đăng ký vào lõi |
| 11 | Tạo site | `sites/provisioning.routes.ts`, `provisioning.service.ts`, `cli/site.ts` | 923 | 0 / 5 | `site-provisioner`, `site-lifecycle`, `site-backup` | 14 route `/_sites/v1/*`, lệnh `site` | `db/site-create.ts` (nạp dữ liệu mẫu) thành móc "sau khi tạo site" |
| 12 | DevTools | `system/devtools.routes.ts`, `devtools.sources.ts`, `devtools.trace.ts`, `cong-cu.routes.ts` | 1 320 | 3 / 5 | hợp đồng `ban-dieu-tra` | 10 action `core.devtools.*`, proxy Tempo / Loki / Prometheus / Alertmanager | nguồn bảng điều khiển sổ cái, toàn vẹn sổ (app đăng ký) |
| 13 | Cài đặt POS | `connections/pos-installation.routes.ts`, `pos-installation.service.ts` | 313 | 0 / 2 | — | **không** (Q046-6) | cả khối, làm connector |

Cộng 4 666 dòng, khớp bảng W0.

## Năm lượt

| Lượt | Việc | Khối | Dòng | Vì sao xếp đây | Chặn |
|---|---|---|---|---|---|
| A | S046-12 | 1, 2, 3, 4 | 551 | không bảng, không chữ kế toán, mã action giữ nguyên ⇒ thử trọn quy trình sáu bước với rủi ro thấp nhất | claim open-silk |
| B | S046-13 | 5, 6, 7 | 896 | lõi đã có engine, chỉ thiếu bề mặt action | khối 6 chờ S046-4 (action api-keys, module bắt buộc) |
| C | S046-14 | 8, 9, 10 | 663 | có bảng do app tạo; lõi nhận chủ ngay ở lượt này (Q046-7) | claim open-silk |
| D | S046-15 | 11, 12 | 2 243 | lớn nhất; có khách thứ hai (open-cake cần DevTools); đụng Hub và máy chủ thật | PHASE-045 B6 nên xong trước |
| E | S046-16 | 13 | 313 | ở lại app (Q046-6); chỉ đổi mã action và nhóm phân loại | không |

## Cổng riêng từng khối

| Khối | Cổng thêm ngoài cổng chung |
|---|---|
| 3 | Đối chiếu `FINDINGS_LIBRARY` giữa `@ketoan/contracts` và contracts của lõi: bằng nhau hoặc app chỉ còn phần kế toán |
| 5 | Đối chiếu `library-bindings` hai phía; bỏ phụ thuộc `core/sdk-modules` của app trong route |
| 6 | Không còn import `@ketoan/legacy` trong phần đi lõi; quyền ứng dụng vẫn chặn đúng (test `apps.test.ts`) |
| 7 | Danh sách công cụ MCP trước / sau lệch 0; 16 tệp test gọi `/mcp` chạy lại |
| 8, 9 | Bốn bảng `help_cards`, `help_places` (0113), `print_profiles` (0103), `print_template_settings` (0028) chỉ trỏ `tenants`: lõi khai "đã có" theo cùng cơ chế `CORE_COVERED_BY_KETOAN`; diễn tập trên bản sao CSDL, số dòng mỗi bảng trước / sau bằng nhau |
| 10 | Bàn điều tra vẫn hiện mô tả bảng kế toán (đăng ký từ `schema-catalog.ts`) |
| 11 | `packages/platform/src/db/site-backup.ts` của lõi bỏ phép kiểm `ledger_entries`, thay bằng phép kiểm app đăng ký (điểm chặn 7); hợp đồng `/_sites/v1/*` với Hub lệch 0; vỏ gọi `cli/site` ở đường cũ giữ ít nhất một bản phát hành (điểm chặn 6) |
| 12 | Giữ `ai:'deny'`, `mcp:false` cho mọi action `core.devtools.*` (D019-3); `ban-dieu-tra.test.ts` chạy trên gói lõi; 8 gói `@opentelemetry/*` thành phụ thuộc tùy chọn của gói quan sát, không còn phụ thuộc cứng của `@bizcity/platform` |
| 13 | Mã `core.pos-installation.*` đổi sang tiền tố của app, có bí danh cho mã cũ (bằng chứng, idempotency); `phan-loai.json` đổi nhóm khối này từ C sang G |

## Không làm trong kế hoạch này

- Nhóm C phía web (DataGrid, ReportPanel, Form, Filter, khung app): đó là S046-9 qua gói UI lõi (Q046-1); cần bảng tương tự từ [PHAN-LOAI-WEB](PHAN-LOAI-WEB.md).
- Nhóm T (tách đôi): S046-10.
- Đổi tên gói sang `@ketoan/*` (Q046-2): việc riêng, làm trước đợt 3.
