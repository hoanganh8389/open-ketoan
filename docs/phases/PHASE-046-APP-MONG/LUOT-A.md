# PHASE-046 · S046-12 — Lượt A: presence, lỗi trình duyệt, sự kiện / bằng chứng / mã phát hiện, bảng mô tả lõi (551 dòng)
<!-- [2026-12-08 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-12: bước 1 (kiểm lại trên main) + chia bước; lane R nhận (chủ dự án "giữ 0.46 và tiếp tục", 2026-12-08) -->

Kế hoạch gốc: [KE-HOACH-TACH-C-API](KE-HOACH-TACH-C-API.md) §Mười ba khối, khối 1–4; quy trình sáu bước.

## 1. Bước 1 — kiểm lại trên `main` (2026-12-08, open-ketoan `main` sau #1105; open-silk `main` `c2d78b95`)

| Khối | Tệp | Dòng | Gắn ở | Route / action | Phụ thuộc ngoài lõi | Gọi từ web / test |
|---|---|---|---|---|---|---|
| 1 Presence | `system/presence.ts` | 131 | `phan-he/loi.ts` (`CORE_ROUTES`) | `POST /api/v1/presence/ping`, `GET /api/v1/presence` | không (`todayVN`, `siteScopedKey`, `authOf` đều đã ở `@bizcity/platform`); `agentLabel` riêng của khối | `presence.test.ts`, `site-cache.test.ts` (import `readPresence` / `touchPresence`) |
| 2 Lỗi trình duyệt | `system/client-errors.routes.ts` | 82 | như trên | `POST /api/v1/system/client-errors` | không: `cheThongBao`, `GIOI_HAN_LOI_TRINH_DUYET`, `khungCuaWeb`, `lamSachDuongDan` đã ở `@bizcity/contracts`; `ghiLoiTrinhDuyet` ở `core/logger` của lõi | `loi-trinh-duyet.test.ts` |
| 3 Sự kiện | `system/events.routes.ts` | 53 | như trên | `core.events.status` (GET `/api/v1/system/events`), `core.events.replay` (POST `…/events/replay`) | không | — |
| 3 Bằng chứng | `system/evidence.routes.ts` | 97 | như trên | `core.evidence.get` (GET `/api/v1/evidence/:id`), `core.evidence.verify` (GET `/api/v1/evidence/verify`) | không (`verifySeals` … ở `core/evidence-export`) | — |
| 3 Mã phát hiện | `system/findings.routes.ts` | 60 | như trên | `core.findings.list` (GET `/api/v1/findings`), `core.findings.explain` (GET `/api/v1/findings/:code`) | không: `FINDINGS_LIBRARY` của app **là** mảng của lõi — app khai phần kế toán bằng `registerFindingsData` (`packages/accounting-contracts/src/dang-ky.ts`) ⇒ cổng riêng khối 3 đạt từ thiết kế | — |
| 4 Bảng mô tả lõi | `system/engines.routes.ts`, `dev-tools-board.routes.ts` | 128 | như trên | GET `/api/v1/system/engines`, GET `/api/v1/system/dev-tools` | đọc tệp tài liệu trong repo | web: `EnginesBoard.tsx`, `DevToolsBoard.tsx`, `Ht10Summary.tsx`, `PillarsPage.tsx`; test: `engines.test.ts`, `dev-tools-board.test.ts` |

Cộng 551 dòng, khớp kế hoạch. Mọi tệp chuyển tiếp mà các khối dùng (`core/actions`, `errors`, `http`, `auth`) đã là `export *` từ `@bizcity/platform` ⇒ khối 1–3 chuyển lên lõi **gần như nguyên văn**, giữ mã action, đường route, quyền (`reports:read`, `settings:write`, `documents:read`, `conformance:run`, `catalog:read` — cùng bộ quyền lõi đang dùng cho `core.jobs.*`).

**Bước 2 (tách trong app):** khối 1–3 không có chữ kế toán cần đổi thành sổ đăng ký (đo ở bảng trên) ⇒ không có PR bước 2. Khối 4 có màn web.

**Một chỗ gắn cho hai đường:** cả 7 tệp gắn qua `CORE_ROUTES` của `phan-he/loi.ts`, mà `assembleApp` dùng cho cả `app.ts` (đường cũ) lẫn `main-uar.ts` ⇒ bước 5 đổi một chỗ là đủ hai đường (yêu cầu "gắn ở cả hai" của kế hoạch tự đạt).

## 2. Chia bước

| Bước | Repo | Việc | Cổng |
|---|---|---|---|
| A1 | open-silk | Lõi nhận khối 1–3: `EVENTS_ACTIONS`, `EVIDENCE_ACTIONS`, `FINDINGS_ACTIONS` (theo khuôn `JOBS_ACTIONS`: lõi xuất, app gắn bằng `mountActions`), `clientErrorsRoutes`, `presenceRoutes` (module tuỳ chọn: app gắn thì có); test chuyển theo; CHANGELOG | test lõi; mã action / route / quyền như bảng §1 |
| A2 | open-silk | Phát hành bản beta mang A1 | chủ dự án duyệt phát hành |
| A3 | open-ketoan | Nâng lõi; `CORE_ROUTES` gắn bản của lõi; xoá 5 tệp của app; test của app trỏ sang lõi hoặc giữ làm test hợp đồng | cổng chung bước 6: selfcheck `--strict`, typecheck, cả bộ test, `api-surface.json` trước / sau lệch 0 (route + mã action), `do-app-mong.mjs` báo giảm; B4a (`scripts/b4-parity.mjs`) 0 hồi quy |
| ~~A4~~ | — | **Bỏ** <!-- [2026-12-08 08:02 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — A4 bỏ -->: khối 4 đọc `bo-may.json`, `bang-viec.json` của open-ketoan ⇒ ở lại app. Bản cũ: Khối 4: nội dung hai bảng sang tài liệu open-silk; app xoá route và đổi bốn màn web sang liên kết tài liệu | màn không vỡ (test web), route hết khỏi `api-surface.json` có ghi lý do |

A1–A3 là một chuỗi nhỏ, mỗi bước một PR; A4 tách riêng vì đổi giao diện.

## 3. Tình trạng (2026-12-08 tối)
<!-- [2026-12-08 08:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-12: A1 do phiên lane R khác làm (open-silk #513), A2 phát hành beta.12, A3 giữ chỗ -->

- **A1 xong ở open-silk #513** (phiên lane R khác, chủ dự án duyệt "làm lần lượt xong và tự merge"): `EVENTS_ACTIONS`, `EVIDENCE_ACTIONS` (sửa khuôn ngày `core.evidence.verify`: bản ở app `/^d{4}-d{2}-d{2}$/` mất dấu \ nên từ chối mọi ngày thật), `findingsActions(quyền)` (lõi không ghi cứng quyền danh mục — luật ranh giới lõi của open-silk), `mountPresenceRoutes`, `mountClientErrorRoutes`; cùng PR làm luôn lượt B phía lõi (S046-13). Bản A1 song song của phiên này bỏ, không đẩy.
- **A2:** chủ dự án duyệt phát hành (2026-12-08); `release/0.8.0-beta.12` ở open-silk.
- **A3:** giữ chỗ ở PR này. Mã đổi `loi.ts` + xoá năm tệp + sửa ba test + bỏ bốn dòng `layers.mjs`; **ghim lõi beta.12 chờ S045-17** (dòng đó giữ mọi `package.json` / `package-lock.json`, đổi cách ghim: chỉ `package.json` gốc). Thứ tự: S045-17 merge ⇒ nâng ghim gốc lên beta.12 trong PR A3 (mở rộng phạm vi khi đó) hoặc nhờ S045-17 ghim thẳng beta.12.
- **2026-12-08 21:42** <!-- [2026-12-08 09:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — A3 mở rộng --> open-silk `v0.8.0-beta.12` đã phát hành (#522, `db21101e`). Chủ dự án "mở rộng A3": A3 nhận các tệp ghim lõi (18 `package.json` + `package-lock.json`) từ S045-17 để nâng beta.11 → beta.12 cùng lúc (hai bản lõi trong một app là lỗi); trả lại S045-17 khi A3 merge. Thử trước trên gói beta.12 thật: 10 tệp test chạm lượt A, 89/89; bắt được "Trùng mã action" khi `findingsActions` được gọi mỗi lần dựng app ⇒ tạo một lần ở mức module.

## 4. A3 xong, lượt B phía app (2026-12-08 22:48)
<!-- [2026-12-08 10:48 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — A3 xong; S046-13 bước 5 -->

- **A3:** #1122 vào `dev` (7c920bf5). Thử trên gói đóng từ commit phát hành beta.12: 18 tệp test, 108 / 108 ca qua (4 bỏ qua; `uar-events` hết giờ khi máy quá tải, chạy lại 4/4); thăm dò bề mặt: 6 action và 3 route khớp năm tệp cũ; selfcheck ĐỎ MỚI 0. Lỗi bắt được: `findingsActions()` tạo action mới mỗi lần gọi ⇒ dựng app lần hai "Trùng mã action" ⇒ app tạo một lần ở mức module (nên đưa memo vào lõi — dòng của phiên open-silk đang mở).
- **Lượt B bước 5 (S046-13):** lõi có trong beta.12. Phần theo app (giá trị open-ketoan, lõi đã ghi trong chú thích): thư viện `read: 'catalog:read'`, `write: 'catalog:write'`, `basisLibrary: 'vn.can-cu-phap-ly'`, `modules` từ `discoverSdkModules()`; MCP `bizcity-core-ketoan`, chế độ `accounting` / `accounting_entry`, bí danh `kt_`, lời dẫn kế toán; ứng dụng `reportedPermissions: KETOAN_PERMISSIONS`. Cổng riêng (kế hoạch §Cổng riêng): khối 5 đối chiếu `library-bindings`; khối 6 `apps.test.ts`; khối 7 danh sách công cụ MCP trước / sau lệch 0, 16 tệp test gọi `/mcp`.

## 5. Lượt B xong (2026-12-09 01:41)
<!-- [2026-12-09 01:41 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-13 xong, trả chỗ -->

- **Lượt B bước 5:** #1134 vào `dev` (`f3201e01`). MCP trước / sau lệch 0 (71 / 71 công cụ giống từng byte); action thư viện / ứng dụng (mã, method, đường, quyền) và số route khớp. Test trên CSDL mới: 29 / 31 tệp; `secrets.test` 13 / 13 trên CSDL riêng; tệp còn đỏ `nt-bh-005` (`permission denied for view branch_prices`) đỏ y hệt trên `dev` không có lượt B.
- **Lỗi có sẵn trên `dev` (ngoài phạm vi):** `secrets.test.ts` để lại 12 dòng `module_registry` ⇒ tệp chạy sau trên cùng CSDL bỏ qua module SDK, báo nhầm thiếu quyền `pos:sell`; `nt-bh-005` thiếu quyền trên view `branch_prices` ở CSDL mới.
- **Còn lại:** lượt C phía app (trợ giúp, mẫu in, danh mục lược đồ) chờ bản lõi có open-silk #532 (`mountHelpRoutes` / `mountPrintRoutes` nhận bộ action tạo sẵn) — chờ chủ dự án duyệt phát hành beta.13.

## 6. Lượt C xong (2026-12-09 10:29 PM)
<!-- [2026-12-09 10:29 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-14 bước 5 xong, trả chỗ -->

- **Lượt C bước 5:** #1183 vào `dev` (`7d70ed47`), trên lõi 0.8.0-beta.13 (open-silk #541, có #532). Trợ giúp (`helpActions` + `mountHelpRoutes`), hồ sơ in + cấu hình mẫu in (`printProfileActions` + `mountPrintRoutes`, `KETOAN_PRINT`), soi lược đồ (`readSchema` + `registerSchemaCatalog` với danh mục của app) dùng bản của lõi; xoá 4 tệp của app (−663 dòng).
- **Đối chiếu:** trước / sau trên cả hai đường: 8 action cùng mã, cùng quyền; 11 route cùng đường dẫn. 7 tệp test 52 / 52 cả hai đường, hồi quy 0. `db-rules` › S004-12 `allow_ledger_purge` đỏ có sẵn trên `dev` (ngoài phạm vi).
- **Kèm:** chữ chốt bảng lớp (#1177, RULE-MODULE-BOUNDARY), `11-ho-so-in.md` trỏ vị trí mới (#1166).
