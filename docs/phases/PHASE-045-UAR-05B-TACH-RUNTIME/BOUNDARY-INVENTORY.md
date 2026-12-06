# PHASE-045 · BOUNDARY-INVENTORY — kiểm kê ranh giới (B0, S045-3)
<!-- [2026-12-05 09:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B0: kiểm kê file:symbol của phần lắp ráp app, phân loại theo 5 nhãn của đặc tả §4 B0; đo trên dev db6b5218 -->

Đo trên `dev` `db6b5218abe98b282c5715e655a40262889282e6` (lõi `@bizcity/platform` 0.8.0-beta.2 cài thật trong `node_modules`). Số đo chỉ đọc mã, không chạy app. Nhãn: **KEEP_DOMAIN** giữ ở app · **USE_CORE** lõi đã có, dùng lại · **EXTRACT_GENERIC** chung, chưa có ở lõi, đưa lên lõi · **TEMP_ADAPTER** cầu nối có hạn · **REMOVE_AFTER_PARITY** gỡ khi UAR đạt parity (cổng G4).

Mọi nhãn dưới đây là **đề xuất của B0**, chờ lane R / T xác nhận từng dòng "EXTRACT_GENERIC" trước khi mở việc ở open-silk (không tự mở việc lõi từ đây).

## 1. `apps/api/src/main.ts` (63 dòng)

| Dòng | Symbol | Việc | Nhãn | Thay bằng / ghi chú |
|---|---|---|---|---|
| 2 | `import './ketoan-legacy-nap.js'` | nạp khu cách ly kế toán trước mọi import | KEEP_DOMAIN | điểm vào của app; giữ trong `extend` của UAR |
| 15–18 | `installProcessHandlers`, `logStartFailure` | bắt lỗi tiến trình, fatal đồng bộ | USE_CORE | lõi sẵn (`core/logger`); UAR bước "config trước import" thay |
| 20–25 | `start()` nạp động `env`, `buildApp`, `migrate`, `events` | thứ tự nạp để lỗi vào cùng dòng fatal | USE_CORE | UAR-01 bước 1 (`createServer`) |
| 31 | `initTracing()` | OTel | USE_CORE | UAR giữ tracing (đối chiếu B2.7) |
| 32–37 | `AUTO_MIGRATE`, `runMigrations`, `pendingMigrations` | dev tự migrate; production chỉ kiểm còn pending | USE_CORE | UAR: start không migrate ở production (ADR-0012); dev profile giữ |
| 38 | `withSite(DEFAULT_SITE_ID, buildApp)` | khởi động trong ngữ cảnh site | KEEP_DOMAIN | ngữ cảnh site là của app; kiểm B2.3 (site context qua public hook) |
| 40 | `startEventRuntime(app.log)` | dispatcher outbox + đồng hồ | USE_CORE sau G2 | B2.1 (UAR-01b). Không chạy hai dispatcher cùng lúc khi đối soát |
| **41–44** | **`suaSoDuDauKyCu`** | **sửa phiếu số dư đầu kỳ cũ MỖI LẦN KHỞI ĐỘNG, ghi sổ qua `voucherService.updateOpening`** | **KEEP_DOMAIN → chuyển thành thao tác bảo trì (S045-12)** | xem §4: đây là điểm duy nhất ghi sổ lúc boot; không được chạy ở production start theo đặc tả §4 B3 |
| 46–55 | `shutdown` SIGINT/SIGTERM | dừng êm | USE_CORE | UAR có shutdown theo thứ tự |
| 57 | `app.listen` | mở cổng | USE_CORE | `server.start()` |

## 2. `apps/api/src/app.ts` (278 dòng, `buildApp`)

| Dòng | Symbol | Việc | Nhãn | Ghi chú |
|---|---|---|---|---|
| 81–92 | `Fastify({ logger, genReqId, bodyLimit })` | tạo Fastify, mã yêu cầu | USE_CORE | cấu hình truyền qua UAR; `genReqId` quy tắc `X-Request-Id` cần có ở lõi (B2.7) |
| 94–98 | `setValidatorCompiler`, `registerErrorHandler`, `registerRequestContext`, `registerObservability` | zod, lỗi, ngữ cảnh, quan sát | USE_CORE | lõi đã có (`core/http`, `core/request-context`) |
| 100–103 | `cors` | CORS theo `CORS_ORIGINS` | USE_CORE | B2.7 |
| 105–123 | `swagger`, `swaggerUi` (`/api/docs`) | OpenAPI | USE_CORE | B2.7; giữ nội dung `info` / `securitySchemes` ở app |
| 125 | `authPlugin` | xác thực Bearer / X-Api-Key | USE_CORE | lõi (`core/auth`) |
| 126 | `quyenChiNhanh` | quyền theo chi nhánh (móc toàn app) | **KEEP_DOMAIN** | phân quyền chi nhánh là của kế toán (đặc tả §3) |
| 133 | `registerSubscribers([...7])` | subscriber miền: retention, catalogNotify, conformanceNightly, intakeRetention, contractSchedulePaid, evidenceSeal, diagnosticsNightly | KEEP_DOMAIN (cơ chế USE_CORE) | giữ danh sách; cơ chế chạy là của lõi |
| 135–139 | hook `onResponse` → `emitCatalogChanged` | phát sự kiện khi danh mục đổi | KEEP_DOMAIN | |
| 143–147 | `provideCorePorts`, `provideKeToanPorts`, `provideThuePorts`, `provideMuaHangPorts` | nối cổng giữa lõi ↔ Kernel ↔ phân hệ | KEEP_DOMAIN | cổng là ranh giới nghiệp vụ (R-BOUND) |
| 148–165 | `registerDiagnostics(...)`, `registerCloseConditions`, `registerCollector('ledger' / 'postings' / 'outbox' / 'tenants')` | chẩn đoán sổ, đo số liệu | KEEP_DOMAIN | đăng ký check kế toán vào Trust Engine (đặc tả §6) |
| 166–176 | `registerLedgerReader`, `registerDocumentNumberer`, `registerIncomingPreparer`, `registerItemsActivatedHook`, `registerLedgerSubmitter`, `registerLedgerCancelGate` | cầu nối sổ cái ↔ lõi (đường cũ) | **TEMP_ADAPTER** | song song với `provideLedgerPort`; gỡ khi lõi bỏ `ctx.ledger` (ghi ở dòng 177–178) |
| 179–185 | `provideLedgerPort({ read, submit, cancel, get, allocate })` | cổng LEDGER của kế toán (`@ketoan/ledger-port`) | KEEP_DOMAIN | đích cuối; single writer vẫn là Kernel |
| 187–188 | `discoverSdkModules`, `registerAppManifests` | tìm module SDK, đăng ký app | USE_CORE | registry / planner của lõi (B2.2) |
| 194–205 | `readRegistry`, `decideLoad`, `hashModuleDir`, `bundledModules` | quyết định nạp module theo registry + băm | USE_CORE | trùng `module-lifecycle` của lõi; hợp nhất ngữ nghĩa (B2.2: hash drift fail ở production, hook lỗi không ghi "installed") |
| 207, 241 | `registerModulePermissions` | quyền module | KEEP_DOMAIN | `permissions[]` của manifest |
| 208–218 | `app.decorate('enabledModules')`, `CORE_ROUTES`, `moduleGate` | gắn route phân hệ có cổng đơn vị | KEEP_DOMAIN cơ chế · USE_CORE cổng | cổng bật / tắt theo đơn vị là chính sách app |
| 221–232 | `BUILTIN_ADDINS`, `selectEnabled` | add-in | KEEP_DOMAIN | add-in là khái niệm riêng của repo |
| 237–254 | `importSdkModule`, `dangKyManHinhModule`, `registerModuleSettings`, `mountActions`, `registerHooks` | nạp module SDK, màn, cấu hình, action, hook | USE_CORE + KEEP_DOMAIN (`dangKyManHinhModule`) | UAR `defineModule` thay phần nạp |
| 256–260 | `app.decorate('moduleManifests')` | manifest module cho `GET /system/modules` | KEEP_DOMAIN | |
| 262–265 | `unknownActionPermissions`, `recordLoad` | action khai quyền lạ → dừng; ghi kết quả nạp vào registry | USE_CORE | B2.2 |

## 3. Các tệp lắp ráp khác

| Tệp | Dòng | Nội dung | Nhãn |
|---|---|---|---|
| `core/module-lifecycle.ts` | 129 | `REQUIRED_MODULES` (`ke-toan`, `he-thong`), `bundledModules`, `missingCapabilities`, `syncBundled`, `runModuleSeed`, `setStatus` | `REQUIRED_MODULES`, `SEED_ACTIONS`, `runModuleSeed` → KEEP_DOMAIN; `bundledModules`, `syncBundled`, `setStatus`, `missingCapabilities` → USE_CORE (B2.2: giữ bảo vệ module bắt buộc) |
| `core/sdk-modules.ts` | 72 | `discoverSdkModules`, `importSdkModule`, `sdkModuleSettings` | USE_CORE sau B2.2 |
| `core/module-manifest.ts` | 73 | kiểm manifest `bizcity_module@1` lúc chạy | USE_CORE (lõi có `core/apps`) |
| `core/addins.ts` | 60 | cơ chế add-in | KEEP_DOMAIN |
| `core/observability.ts` | 81 | span HTTP, `X-Request-Id`, log theo yêu cầu | USE_CORE (B2.7); ghi chú R-SEC-10 phải theo sang |
| `core/json-schema.ts` | 16 | | KEEP_DOMAIN |
| `ketoan-legacy-nap.ts` | 8 | `installKetoanLegacy()` (vai / quyền, `okti_`, cổng MASTERDATA, `BOOK_MODE`) | KEEP_DOMAIN → TEMP_ADAPTER có hạn (LOI-0.8 đợt B bước 2) |
| `db/setup.ts`, `db/site-create.ts`, `db/seed.ts`, `cli/site.ts`, `cli/module.ts` | 159 · 88 · 22 · 254 · 84 | cài đặt, tạo site, lệnh CLI | EXTRACT_GENERIC (site) / USE_CORE (`@bizcity/cli`) — cần lane R xác nhận |
| 13 tệp một dòng ở `core/` (`actions`, `audit`, `auth`, `date-rules`, `documents`, `errors`, `events`, `http`, `metrics`, `request-context`, `tracing`, `version`, `workflow`) | 4 mỗi tệp | `export * from '@bizcity/platform/core/…'` | **TEMP_ADAPTER** — ~ 350 tệp import qua đây (xem §5); gỡ khi import trực tiếp |
| `config/env.ts`, `db/client.ts`, `db/paths.ts`, `db/types.ts`, `db/migrate.ts` | 4 · 4 · 4 · 4 · 23 | cầu nối tới `@bizcity/platform/*` | TEMP_ADAPTER |

## 4. Điểm cần xử lý riêng — ghi sổ lúc khởi động

`suaSoDuDauKyCu` (`phan-he/ke-toan/sua-so-du-cu.ts`, 46 dòng, đóng góp 27/11 của @Thuy2k):
- chạy **mỗi lần API khởi động**, quét `accounting_events` loại `opening` đang `posted` có `balancingAccount` ≠ 9xx và Nợ ≠ Có;
- sửa bằng `voucherService.updateOpening` với người sửa là **chủ đơn vị** (hoặc `system:sua-so-du`); nghĩa là đảo bút toán cũ rồi ghi bút toán mới, qua Kernel;
- lỗi một phiếu chỉ ghi log, không chặn khởi động; lặp lại an toàn vì phiếu đã sửa mất `balancingAccount` trong payload.

Đặc tả §4 B3 cấm tự sửa dữ liệu khi start. B0 đề xuất **S045-12**: giữ đúng logic, chuyển thành thao tác bảo trì có `dry-run` (chỉ liệt kê phiếu và bút toán sẽ đảo), phê duyệt, audit và idempotency. Trước đó, bản UAR thử không gọi hàm này; bản cũ giữ nguyên hành vi để B4 có cơ sở so. Cần @Thuy2k xác nhận phạm vi phiếu còn lại trên dữ liệu thật (Q045-2).

## 5. Số đo import (chỉ đọc, 2.049 tệp quét)

Nguồn chi tiết: [`evidence/import-census-dev.json`](evidence/import-census-dev.json) (script tạm một lần, không chép vào repo; quy tắc đếm ở `baseline.json`). Số đo là **số chỗ import**, không phải số tệp.

| Gói | Số import | Ghi chú |
|---|---|---|
| `@bizcity/platform` | 805 | **59** đường con khác nhau (đặc tả ghi 62 ở 0.7.8; lệch vì LOI-0.8 gỡ một số đường) |
| `@bizcity/module-sdk` | 295 | 280 qua cổng gốc, 15 qua `/web`; dồn vào `modules/*` (pos 130, phieu-ban 43, loyalty 35) |
| `@ketoan/contracts` | 286 | gói kế toán của chính repo |
| `@bizcity/mua-hang-domain` | 124 | gói miền (tên `@bizcity/*` thuộc diện đổi tên, Q045-1) |
| `@bizcity/ui-kit` | 67 | |
| `@ketoan/legacy` | 43 | khu cách ly kế toán |
| `@bizcity/kernel` | 34 | tên cục bộ có nguy cơ xung đột `@bizcity/*` (LOI-0.8, Q045-1) |
| `@bizcity/contracts` | 11 | |
| `@ketoan/ledger-port` | 2 | |
| `@bizcity/vn-rulepacks` | 2 | |

`@bizcity/platform` trong `apps/api`: 504 import, `packages/kernel`: 259, `packages/ketoan-legacy`: 33, `packages/ledger-port`: 5, `scripts`: 3, `tests`: 1.

Gói cục bộ mang tên `@bizcity/*`: `@bizcity/kernel`, `@bizcity/mua-hang-domain`, `@bizcity/ui-kit`, `@bizcity/vn-rulepacks`, `@bizcity/contracts` (nhánh tên cũ). Đây là danh sách cần quyết ở Q045-1 khi đổi tên.

## 6. LOC lắp ráp nền (để so với "~1.100 LOC" của đặc tả)

| Nhóm | Dòng |
|---|---|
| `main.ts` + `app.ts` + `module-lifecycle.ts` + `observability.ts` + `module-manifest.ts` + `sdk-modules.ts` + `addins.ts` + `json-schema.ts` + `ketoan-legacy-nap.ts` | **780** |
| thêm `db/setup.ts` + `db/site-create.ts` + `db/seed.ts` + `cli/site.ts` + `cli/module.ts` | **1.387** |
| mục tiêu của đặc tả: entrypoint nền ≤ 30 dòng; phần miền đưa vào `extend` / `modules` không tính nhưng phải phân loại (bảng §1–3) | — |

Số này là baseline B0, chưa phải cam kết. Cách đếm: `wc -l` các tệp trên ở `db6b5218`.

## 7. Việc mở cho lane khác (chưa mở, chờ xác nhận)

| Mã | Mô tả | Lane đề xuất | Nằm ở |
|---|---|---|---|
| X1 | `genReqId` (nhận `X-Request-Id` hợp lệ, không thì sinh) | R | open-silk B2.7 |
| X2 | cấu hình `bodyLimit` 20 MB, danh sách subscriber miền, tên `info` Swagger | — | cấu hình truyền cho UAR, không phải việc lõi |
| X3 | tạo site / provisioner CLI (`db/site-create.ts`, `cli/site.ts`) có lên lõi hay không | T | open-silk |
| X4 | gỡ 13 tệp shim `core/*.ts` sau khi đổi import | open-ketoan | LOI-0.8 đợt B bước 2 |
