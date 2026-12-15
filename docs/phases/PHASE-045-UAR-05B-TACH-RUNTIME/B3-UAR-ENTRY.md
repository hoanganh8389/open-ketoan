# PHASE-045 · B3 — entrypoint Universal App Runner (bản thử song song)
<!-- [2026-12-06 12:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3: thiết kế hai bước B3a / B3b và kết quả chạy thử đường createServer trên dev ab3f1440 -->

B3 chạy **trước G0 / G1** theo chỉ đạo chủ dự án (2026-12-05): đây là bản thử song song, `main.ts` vẫn là entrypoint mặc định, không RC, không production.

## 1. Hai bước

| Bước | Việc | Tệp | Trạng thái |
|---|---|---|---|
| **B3a** | Tách `buildApp` thành Fastify + mảnh lõi + `assembleApp(app, { modulesDir, withAuth })`. Đường cũ gọi y như trước. Đường UAR gọi `assembleApp(app, { withAuth: false })` trong `extend` vì lõi đã gắn `authPlugin` | `apps/api/src/app.ts`, `apps/api/test/uar-assemble.test.ts` | mã xong ở nhánh `feat/phase-045-b3a-assemble` (từ `dev`), chờ giữ chỗ vào `main` rồi mới đẩy |
| **B3b** | Thêm `@bizcity/server` 0.8.0-beta.3 vào `apps/api`, `src/main-uar.ts` gọi `createServer({ profile: 'dev', migrations, events: true, extend })` | `apps/api/package.json`, `package-lock.json`, `apps/api/src/main-uar.ts` | chờ dòng LOI-0.8 đợt B bước 2 trả `package-lock.json`; chờ hai việc lõi ở §3 |

## 2. Bằng chứng B3a (chạy máy, LOCAL / NOT CI)

- Bề mặt trước / sau khi tách, trên `dev` `ab3f1440` (lõi 0.8.0-beta.3), CSDL vừa migrate: cây route 854 dòng, 606 action, 20 phân hệ, 23 manifest. Băm sha256 của cả bề mặt **giống hệt**: `024e3081b16564c5` (trước) = `024e3081b16564c5` (sau).
- `uar-assemble.test.ts`: dựng Fastify bên ngoài, gắn mảnh lõi + `authPlugin` ở ngoài, gọi `assembleApp(withAuth:false)` ⇒ cây route, phân hệ, manifest, add-in **bằng đúng** `buildApp()`. ĐẠT.
- Chạy lại 12 tệp test quanh `buildApp` (authz, diagnostics, module-permissions, module-manifests, observability…): 92 xanh, 4 đỏ. Bốn ca đỏ đúng là bốn ca có sẵn ở [test-baseline](test-baseline.md) (authz-manifest 2, diagnostics 1, module-manifests 1); không ca mới.
- `tsc --noEmit` của `apps/api`: không lỗi mới (vẫn chỉ lỗi có sẵn ở test NT-BH-093).

## 3. Chạy thử B3b — hai chỗ vướng thật

Cài `@bizcity/server` 0.8.0-beta.3 bằng `npm install --no-save` (không đổi `package.json`, lock), một bản `@bizcity/platform` duy nhất (0.8.0-beta.3) và `fastify` 5.12.8 — không nhân đôi lõi (B-AT-01). Chạy `main-uar.ts` (bản nháp, chưa commit) trên CSDL đã migrate, hồ sơ `dev`:

| # | Lỗi khi khởi động | Nguyên nhân | Việc cần, ở đâu |
|---|---|---|---|
| V1 | `Method 'GET' already declared for route '/api/v1/system/health'` | lõi tự gắn `/api/v1/system/health` và `/health/ready`; open-ketoan cũng có hai route này ở `modules/system/system.routes.ts`, với kiểm L1 kế toán (migration đủ, trigger bảo vệ sổ còn, CSDL ghi được) | **Lõi (lane R, B2.6 / B2.7):** cửa để app góp kiểm vào readiness của lõi, ví dụ `createServer({ readinessChecks })`. Có cửa đó thì app bỏ hai route của mình ở đường UAR, giữ nguyên kiểm L1 kế toán. Không tự viết readiness thứ hai ở app |
| V2 | `Trùng mã action: core.module.enable` (và `core.module.disable`) | lõi gắn `MODULE_ACTIONS` (`core.module.list / enable / disable`); open-ketoan có bản riêng ở `modules/system/module.actions.ts`, kèm bảo vệ module bắt buộc (`REQUIRED_MODULES` = `ke-toan`, `he-thong` không tắt được) | **Lõi (B2.2):** action module của lõi nhận chính sách "module bắt buộc" do app khai (đặc tả §4 B2.2: "giữ required module protection"). Xong thì app bỏ hai action riêng |

Thử vượt V1 bằng cách bỏ hai route health của app trong bản nháp thì gặp ngay V2. Chưa đi xa hơn V2; còn có thể có trùng khác sau đó (swagger đăng ký sau action của lõi, add-in, module SDK).

Hệ quả khác đã thấy khi đọc mã `createServer` (chưa chạy tới):
- **Nguồn migration:** lõi đặt tên nguồn `core`, trong khi `schema_migrations` của open-ketoan ghi 6 dòng nguồn `platform`. Readiness của UAR có thể báo `UAR_SCHEMA_PENDING` cho 6 migration lõi đã áp. Thuộc S045-8 (bản đồ nguồn migration), cần ánh xạ có test, không chạy lại migration.
- **Vòng nền (`loops`, `leased`) không có ở 0.8.0-beta.3** (UAR-01c vào sau thẻ). Đường UAR chạy sự kiện bằng `events: true`; vòng riêng của app chờ bản lõi kế.
- **Swagger** của app đăng ký sau action của lõi nên không ghi các action `core.meta.*`; chấp nhận ở bản thử.

## 4. Thứ tự đề xuất

1. Merge giữ chỗ (#933) ⇒ đẩy B3a lên `dev` (PR riêng, chỉ `app.ts` + test).
2. Nhờ lõi (lane R ở open-silk): V1 cửa readiness của app, V2 chính sách module bắt buộc — mở việc ở `CLAIMS` của open-silk, không vá ở app.
3. Khi đợt B bước 2 trả `package-lock.json` và lõi có V1 / V2: giữ chỗ B3b, thêm gói, `main-uar.ts`, test khởi động hai đường.

## 5. Chạy thử lại sau V1, V2 (2026-12-06): open-ketoan khởi động được qua `createServer`
<!-- [2026-12-06 12:54 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3: chạy thử đường UAR với open-silk #364 (V1 readinessChecks, V2 moduleActions:false) -->

V1 và V2 đã vào lõi ở open-silk #364 (`3b488aa`). Chạy lại bản nháp `main-uar.ts` trên nhánh B3a, CSDL vừa migrate, hồ sơ `dev`. Gói lõi trong `node_modules` là **bản dựng tại chỗ từ open-silk `main`** (`server` và `platform`), vì bản phát hành 0.8.0-beta.3 chưa có V1, V2, `registerMigrationSources`, registry. Đây là bản thử, không phải bằng chứng phát hành.

Cấu hình của bản nháp: `moduleActions: false` (V2), `readinessChecks: [ketoan.l1]` (V1: chạy chẩn đoán L1 của app, mã `error` ⇒ không đạt), `observability: { metricsRoute: false }`, `events: true`; trong `extend` gọi `assembleApp(app, { withAuth: false })`.

| # | Kết quả |
|---|---|
| V3 (mới) | `Method 'GET' already declared for route '/metrics'`: lõi (UAR-01b) và app cùng có `/metrics`. **Không cần sửa lõi**: tuỳ chọn có sẵn `observability: { metricsRoute: false }` để app giữ bộ thu riêng (ledger, postings, outbox, tenants) |
| Khởi động | **ĐẠT**: trạng thái `DEGRADED`, `registry` có digest; `database: pass`, `schema: pass` (6 migration lõi nguồn `platform` không bị báo thiếu), `modules: pass`, `role: warn UAR_ROLE_PRIVILEGED` (máy thử chạy vai superuser; dev chỉ cảnh báo) |
| V1 | `app:ketoan.l1: fail: TENANT_ISOLATION` ⇒ `health/ready` **503**. Đúng: đây là lỗi RLS `supplier_items` đã biết trên `dev` (test-baseline, chưa có bản sửa trên nhánh này). Kiểm của app đi qua readiness của lõi như thiết kế |
| Endpoint | `/api/v1/system/health` 200 (của lõi) · `/metrics` 200 (của app) · `/api/docs/json` 200, 844 đường OpenAPI · `/api/v1/modules`, `/api/v1/ledger/entries`, `/api/v1/tenant`, `/api/v1/m/pos/catalog/search` đều **401** khi chưa đăng nhập (xác thực của lõi gác cả route của app) |

Còn lại để B3b thành mã thật (không phải bản nháp):
1. Bỏ hai route health / ready của app ở đường UAR bằng một cờ trong `modules/system/system.routes.ts` (bản nháp đang chặn `app.get`), và đưa kiểm L1 sang `readinessChecks`.
2. Thêm gói `@bizcity/server` (cần `package-lock.json`, đang thuộc dòng đợt B bước 2) — và chỉ khi lõi **phát hành** bản có V1, V2 (sau 0.8.0-beta.3). Phát hành là việc của lane R, cần chủ dự án duyệt.
3. Test khởi động hai đường trên cùng CSDL test; so bề mặt route / action giữa đường cũ và đường UAR.
4. Chưa thử: đăng nhập thật và gọi action ghi sổ qua đường UAR; worker / sự kiện chạy thật; hồ sơ `production` (lock, module đã cài).

## 6. Trạng thái sau #946 (2026-12-06)
<!-- [2026-12-06 10:18 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3: trạng thái sau #946 (B3a + B3b phần 1), lõi 0.8.0-beta.4 đã phát hành, khoảng trống trường health -->

| Phần | Việc | Trạng thái |
|---|---|---|
| B3a | `assembleApp(app, { modulesDir, withAuth })`, test `uar-assemble.test.ts` | PR #946 vào `dev` |
| B3b phần 1 | `assembleApp({ coreHealth: true })` bỏ `/api/v1/system/health` và `/health/ready` của app khi lõi đã gắn (decorator theo từng Fastify, không biến toàn tiến trình); kiểm L1 thành `ketoanReadinessL1()`, route ready của đường cũ gọi chính hàm này; test `uar-readiness.test.ts` | cùng PR #946. Kiểm máy: 2/2 test mới qua; 5 tệp có gọi route health 24/25, ca đỏ `diagnostics › health/ready` (TENANT_ISOLATION) có sẵn, giống hệt trước khi sửa |
| Lõi | `readinessChecks`, `moduleActions: false` | có trong **0.8.0-beta.4** (đã phát hành 2026-12-06, pre-release); không còn cần bản dựng tại chỗ |
| B3b phần 2 | thêm `@bizcity/server` 0.8.0-beta.4, `main-uar.ts` thật (`readinessChecks: [ketoan.l1 → ketoanReadinessL1]`, `moduleActions: false`, `observability: { metricsRoute: false }`, nạp `ketoan-legacy-nap` trước `createServer` — M2 ở [MIGRATION-SOURCE-MAP](MIGRATION-SOURCE-MAP.md) §4), test khởi động hai đường | chờ `package-lock.json` (dòng LOI-0.8 đợt B bước 3a) |

**Khoảng trống mới thấy (chưa có hướng, cần quyết ở B3b):** route `/api/v1/system/health` của app trả thêm `bookMode`, `envLabel`, `bugReportUrl` và số phiên bản bản dựng; giao diện web đọc các trường này (dải nhãn môi trường, nút báo lỗi ở khay Mã tra cứu). Route health của lõi không có các trường đó, nên trên đường UAR giao diện sẽ mất chúng. Hai hướng: (a) app thêm một route công khai riêng cho thông tin bản cài (không trùng đường của lõi) và web đọc route đó; (b) lõi cho app góp trường vào thân health. Đề xuất (a): không cần đổi lõi, không trộn dữ liệu app vào hợp đồng health chung.

**Ghi chú về `registerLedger*`:** dòng đợt B bước 3a đề nghị bỏ ba lời gọi `registerLedger*` trong `app.ts`. Lõi 0.8.0-beta.4 vẫn còn các hàm này, `ctx.ledger` và kiểu `LedgerQuery` / `ledgerQuerySchema` trong `@bizcity/contracts`; chưa bản lõi phát hành nào bỏ chúng. Vì vậy B3a không bỏ; bỏ ở bước 3b khi lõi phát hành bản không còn `ctx.ledger`.

## 7. B3b phần 2 xong (2026-12-06): `main-uar.ts` trên lõi 0.8.0-beta.7
<!-- [2026-12-06 07:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3b phần 2: #974 vào dev (0ee06d5); V4 CORS preflight; registerLedger* đã bỏ ở đợt B bước 3b -->

| Phần | Kết quả |
|---|---|
| Mã | `apps/api/src/main-uar.ts` (`createKetoanServer()` + `start()`), script `start:uar`, test `uar-main.test.ts` — #974 vào `dev` (`0ee06d5`). Gói `@bizcity/server` đã có trong `apps/api/package.json` từ lõi beta.5 (đợt B bước 3), nên PR này không chạm `package-lock.json` |
| Test | `uar-main` + `uar-assemble` + `uar-readiness`: 7/7. Đường UAR giữ mọi (method, url) của đường cũ; hai route ký tự đại diện `/api/docs/*`, `OPTIONS *` kiểm bằng gọi thật (`hasRoute` không khớp `*`, sai cả trên đường cũ) |
| Chạy thật | `node dist/main-uar.js` trên CSDL tạm vừa migrate: `health/ready` **200** (`database`, `schema`, `modules`, `app:ketoan.l1` pass; `DEGRADED` chỉ vì vai superuser của máy thử); seed đơn vị demo ⇒ đăng nhập **200**, `GET /api/v1/ledger/entries` có token **200**; `/metrics` của app 200 |
| `registerLedger*` | đã bỏ ở `app.ts` (đợt B bước 3b, #967); lõi 0.8.0-beta.7 xoá ba hàm — ghi chú §6 hết hiệu lực |

**V4 (mới):** CORS preflight `OPTIONS` trả **401** trên đường UAR (đường cũ 204): xác thực của lõi chạy trước `@fastify/cors` mà app gắn trong `extend`. Giao diện khác origin (dev Vite) bị trình duyệt chặn; bản Docker cùng origin qua nginx không bị. **Gỡ ở lõi** (app không đổi được thứ tự hook): ví dụ `createServer({ cors })` hoặc xác thực bỏ qua preflight. Test `uar-main.test.ts` giữ `it.fails` — lõi sửa xong thì đỏ, nhắc gỡ.

**Còn trước khi đổi mặc định (B6):** V4; trường `bookMode` / `envLabel` / `bugReportUrl` của `/api/v1/system/health` (§6, đề xuất (a)); khối `runner` trong `bizcity.app.json` và `bizcity.lock.json` sinh ra (S045-11, chưa làm); hồ sơ `production` (lock, module đã cài); worker / sự kiện chạy thật; B4 đối soát P01–P12.

## 8. S045-11 phần 3 — khối `runner` và `bizcity.lock.json` (thiết kế, R-FLOW-2)
<!-- [2026-12-07 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: giữ chỗ + thiết kế trước khi code (chủ dự án cho phép lane R sửa open-ketoan 2026-12-07) -->

**Đích:** bước còn lại của S045-11 trên đường tới B6. Không đổi runtime mặc định: `npm start` vẫn là `main.ts`, `start:uar` vẫn là bản thử.

**Sự thật về lõi hôm nay (open-silk `main` 1384ae7):**
- Lõi **chưa đọc** khối `runner`: hợp đồng chỉ có trong tài liệu open-silk `docs/uar/20-HOP-DONG.md` §1. Khối `runner` ở bước này là **khai báo**.
- Lõi chưa có lệnh `opensilk plan`. Lock sinh bằng hàm `computeLock` của `@bizcity/server`; `verifyLock` so lock đã khoá với lock tính lại và trả danh sách lệch có mã (`UAR_LOCK_DRIFT`).
- Hai việc lõi còn thiếu (Runner đọc `runner`, lệnh `plan`) ghi sang lane R open-silk; không chặn bước này.

**Làm gì:**

| # | Việc | Tệp |
|---|---|---|
| 1 | Một hàm chung `ketoanUarInputs()` trả **đúng** tham số mà `createKetoanServer()` đưa cho lõi: app id / version, nguồn migration (`app`, `MIGRATIONS_DIR`), danh sách module SDK (manifest + thư mục, từ `discoverSdkModules`). `createKetoanServer()` và bộ sinh lock cùng gọi hàm này, nên lock không thể lệch tham số chạy | `apps/api/src/main-uar.ts` |
| 2 | Bộ sinh lock: `node scripts/uar-lock.mjs` ghi `bizcity.lock.json` (`bizcity_app_lock@1`) bằng `computeLock`; `--check` tính lại, so bằng `verifyLock`, lệch ⇒ in từng mục lệch + lệnh sửa, thoát 1. Không thêm script npm (`apps/api/package.json` đang thuộc dòng S045-19) | `scripts/uar-lock.mjs` (mới) |
| 3 | ~~`bizcity.lock.json` sinh ra và commit~~ **Sửa theo số đo (xem dưới): lock là sản phẩm của bước build / phát hành, KHÔNG commit.** Lock khoá lõi đã cài, 11 module với băm thư mục (`hashModuleDir`, gồm `dist/` đã build), tệp migration với `sha256`, bản Node, `digest`. Lõi 0.8.0-beta.7 chưa có `coreDigest` | (không có tệp commit) |
| 4 | Khối `runner` trong `bizcity.app.json`: `core` (khoảng lõi), `distribution: null`, `migrations: [{ name: "app", dir, legacy: true }]`, `profile: "standard"`, `web.dist`. **Chưa** khai `runner.modules`: module vẫn nạp qua đường cũ trong `assembleApp`; khai khi UAR nạp module bằng danh sách tĩnh (sau B4) | `bizcity.app.json` |
| 5 | Test: ① tham số lock = tham số chạy (`ketoanUarInputs`, khối `runner` khớp); ② cơ chế khoá trên bản sao module / migration tạm: sửa mã, thêm tệp, đổi migration, mất module, sửa tay lock ⇒ `verifyLock` nêu đúng mục lệch | `apps/api/test/uar-lock.test.ts` (mới) |

**Thứ tự với S045-19 (lên lõi beta.11, đang làm):** không còn ràng buộc, vì lock không commit; lock sinh ở bước build theo lõi đang cài.

**Sửa theo số đo (2026-12-07, worktree từ `dev` 3376acc8):** <!-- [2026-12-07 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: sửa §8 theo số đo thật trước khi đẩy mã -->
- **Băm module phụ thuộc trạng thái build.** `hashModuleDir` của lõi băm mọi tệp trong thư mục module trừ `node_modules`, kể cả `dist/`. Với 11 module, băm nguồn sạch khác hẳn băm sau `npm run build -w ./modules/<key>`. Hai lần build liên tiếp ra cùng băm; `dist` dùng LF, sourcemap đường dẫn tương đối ⇒ ổn định giữa các máy.
- **Hệ quả:** lock commit từ nguồn sạch lệch bản chạy thật (có `dist`). Lock commit sau build buộc mọi PR sửa module của nhóm khác phải build lại và sinh lại lock, trong khi CI không build module (gốc `npm run build` bỏ qua module — L-196).
- **Hợp đồng UAR** (open-silk `docs/uar/20-HOP-DONG.md` §2: lock có `app.sourceCommit`, `opensilk start` đọc ở production) cũng đặt lock ở bước build / phát hành.
- **Vì vậy:** `scripts/uar-lock.mjs` từ chối (thoát 2) khi còn module chưa build; `--check` so trong cùng trạng thái. Đưa bước sinh lock vào `docker/api.Dockerfile` / gói phát hành (NT-UAR-5) và cho `createServer` đọc lock ở hồ sơ `production` là việc tiếp theo, trước B6.

**Ngoài phạm vi:** đưa `lock` vào `createServer` ở hồ sơ `production` (chặn khởi động khi lệch) — làm cùng "hồ sơ production" trước B6; B4 / B5 của lane I; chuyển mặc định (S045-15).

**Nghiệm thu bước này:** sau khi build `apps/api` và 11 module, `node scripts/uar-lock.mjs` rồi `--check` thoát 0; phá thật (sửa mã module, sửa tay lock, bỏ `dist` một module) ⇒ thoát 1 / 1 / 2; test bước 5 xanh, mọi đột biến đỏ; `npm run build`, `typecheck` và `selfcheck --strict` (mã thoát) không đỏ thêm so với `baseline`.

## 9. S045-20 — lock ở bước build / chạy (thiết kế, R-FLOW-2)
<!-- [2026-12-08 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20: điều kiện thứ nhất của G5 (Q045-13) -->

**Đích:** ảnh Docker mang `bizcity.lock.json` sinh từ đúng mã trong ảnh; khi chạy bằng đường UAR ở hồ sơ `production`, mã lệch lock thì **không khởi động**. Đường cũ (`main.ts`, `npm start`) chưa đổi — đổi mặc định là S045-15.

**Sự thật đo được trước khi thiết kế:**
- `createServer({ lock })` của lõi beta.7 tính lock "thật" chỉ từ module **truyền vào** `createServer`; open-ketoan chưa truyền (module nạp qua `assembleApp`). Đưa lock cho lõi ⇒ lõi thấy "11 module locked but not present" và từ chối khởi động production. Vì vậy **kiểm phía app**, cùng phép của lõi (`computeLock` + `verifyLock`), cùng tham số (`ketoanUarInputs()`). Ghi sang lane R open-silk: lõi cần so lock với module do app tự nạp (hoặc app chuyển sang `createServer({ modules })`).
- Ảnh chạy **không chép `bizcity.app.json`**, nên `ketoanUarInputs()` (đọc id app) sẽ hỏng khi chạy `start:uar` trong Docker. Sửa trong việc này.
- Build stage chưa có `bizcity.app.json`, `db/migrations`, `scripts/uar-lock.mjs` — bộ sinh lock cần cả ba.

**Làm gì:**

| # | Việc | Tệp |
|---|---|---|
| 1 | `checkKetoanLock({ profile, file })`: đọc lock (mặc định `<gốc>/bizcity.lock.json`, đổi bằng `BIZCITY_LOCK_FILE`), tính lại bằng `computeLock(await ketoanUarInputs())`, so `verifyLock`. `production`: thiếu ⇒ lỗi `UAR_LOCK_MISSING`, lệch ⇒ `UAR_LOCK_DRIFT` kèm từng mục, dừng trước khi lắp server. `dev`: thiếu thì bỏ qua, lệch thì cảnh báo | `apps/api/src/uar-lock-check.ts` (mới) |
| 2 | `createKetoanServer()` gọi `checkKetoanLock` trước `createServer`; readiness thêm mục `ketoan.lock` (`pass` / `warn: …` / `skip: không có lock`) | `apps/api/src/main-uar.ts` |
| 3 | Dockerfile, build stage: chép `bizcity.app.json`, `db/migrations`, `scripts/uar-lock.mjs`; sau vòng build module chạy `node scripts/uar-lock.mjs`. Ảnh chạy: chép `bizcity.app.json` và `bizcity.lock.json` từ build stage | `docker/api.Dockerfile` |
| 4 | Test: `production` + thiếu lock ⇒ `UAR_LOCK_MISSING`; + lock bị sửa (mã module / migration / sửa tay) ⇒ `UAR_LOCK_DRIFT` nêu đúng mục; + lock đúng ⇒ qua; `dev` + lệch ⇒ chỉ cảnh báo | `apps/api/test/uar-lock-check.test.ts` (mới) |

**Nghiệm thu:** test bước 4 xanh, đột biến (bỏ chặn production, bỏ so lock, đổi sang chỉ cảnh báo) đỏ; `docker build -f docker/api.Dockerfile` thật ra ảnh có `/app/bizcity.lock.json`; trong ảnh `NODE_ENV=production node dist/main-uar.js` kiểm lock đạt, sửa một byte mã module trong container ⇒ không khởi động, nêu `UAR_LOCK_DRIFT`; `selfcheck --strict` không đỏ thêm.

**Kết quả (2026-12-08):** <!-- [2026-12-08 05:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20 xong: ghi chỗ mã khác thiết kế -->#1078 vào `dev` (cf4e1f93). Khác bảng trên, có chủ ý: kiểm lock nằm trong `main-uar.ts` (`checkKetoanLock`, `KetoanLockError`, `resolveKetoanProfile`), không tách tệp mới (SC-LAYER-1); đường lock đổi bằng tuỳ chọn `lockFile` của `createKetoanServer`, không thêm biến môi trường `BIZCITY_LOCK_FILE` (SC-CON-7); thêm mã `UAR_LOCK_UNREADABLE` cho lock hỏng. Test `uar-lock-check.test.ts` 4/4. Ảnh thật `docker build -f docker/api.Dockerfile`: `/app/bizcity.lock.json` có; `NODE_ENV=production` khớp ⇒ chạy, sửa `modules/tra-cuu/dist/api/index.js` trong container ⇒ `UAR_LOCK_DRIFT`, xoá lock ⇒ `UAR_LOCK_MISSING`.

## 10. S045-21 — thông tin bản cài trên đường UAR (thiết kế, R-FLOW-2)
<!-- [2026-12-08 05:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: điều kiện thứ hai của G5 (Q045-13); chốt hướng (a) của §6 -->

**Đích:** trên đường UAR, giao diện vẫn có dải nhãn môi trường (`envLabel`), nhãn sổ thuế (`bookMode`), nút báo lỗi (`bugReportUrl`) và dòng "Open Silk phiên bản x" (`kernel`) như đường cũ. Không đổi runtime mặc định.

**Sự thật đo được:**
- Route health của lõi (`@bizcity/server`, open-silk `main`) trả `{ ok: true, state, core }` — không có vỏ `data`. `api.get` của web trả `json.data` ⇒ `undefined` ⇒ ba chỗ đọc health mất hết: `AppLayout.tsx` (`envLabel`, `bookMode`), `MaTraCuu.tsx` (`bugReportUrl`, phiên bản), `PhienBanLoi.tsx` (`kernel`).
- `lib/ketNoi.ts` chỉ xem `ok === true` ở thân health ⇒ đúng trên cả hai đường; không đổi.

**Hướng:** (a) của §6 — app gắn một route công khai riêng cho thông tin bản cài, không trộn dữ liệu app vào hợp đồng health của lõi, không cần bản lõi mới.

| # | Việc | Tệp |
|---|---|---|
| 1 | `GET /api/v1/system/info` (`config: { public: true }`, schema, không chạm CSDL) trả `ok({ bookMode, envLabel, bugReportUrl, ...BUILD_VERSION })`; gắn **ngoài** nhánh `ketoanCoreHealth` ⇒ có trên cả hai đường. Thân health của đường cũ giữ nguyên các trường này một bản (đường lùi), bỏ cùng `main.ts` ở S045-15 | `apps/api/src/modules/system/system.routes.ts` |
| 2 | Ba chỗ đọc đổi sang `/api/v1/system/info`, giữ khoá `['book-mode']` ⇒ vẫn một lần gọi cho cả trang | `AppLayout.tsx`, `MaTraCuu.tsx`, `PhienBanLoi.tsx` |
| 3 | Bỏ dòng "Chưa có: `bookMode`…" ở chú thích đầu tệp | `apps/api/src/main-uar.ts` |
| 4 | Test: cả đường cũ (`assembleApp`) lẫn `createKetoanServer` trả 200 **không cần đăng nhập** cho `/api/v1/system/info`, đủ trường, `envLabel` / `bugReportUrl` theo môi trường; health của lõi vẫn 200 | `apps/api/test/uar-info.test.ts` (mới) |

**Nghiệm thu:** test bước 4 xanh; đột biến (bỏ route; gắn route vào trong nhánh `ketoanCoreHealth`; bỏ `public`) đỏ; chạy thật `start:uar` với `ENV_LABEL` đặt ⇒ `curl /api/v1/system/info` trả nhãn, web hiện dải nhãn; `selfcheck --strict` không đỏ thêm.

**Ngoài phạm vi:** đổi hợp đồng health của lõi (hướng (b)); S045-22 worker / sự kiện; chuyển mặc định (S045-15).

**Kết quả (2026-12-08):** <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21 xong -->#1095 vào `dev` (2ca9e3f9), đúng bảng trên. Test `uar-info.test.ts` 3/3 (cùng `uar-main`, `uar-readiness`, `uar-lock-check`: 13/13); đột biến bỏ `public` / chỉ gắn ở đường cũ / bỏ `envLabel` đều đỏ. Chạy thật `main-uar` với `ENV_LABEL=THU-S045-21`: `/api/v1/system/info` trả `envLabel`, `bugReportUrl`, `kernel` 0.8.0-beta.11; health của lõi trả `{ ok, state, core }`. Chưa mở trình duyệt nhìn dải nhãn (phía web chỉ đổi đường gọi, cùng kiểu).

## 11. S045-22 — worker / sự kiện chạy thật trên đường UAR (thiết kế, R-FLOW-2)
<!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-22: điều kiện thứ ba của G5 (Q045-13) -->

**Đích:** chứng minh bằng test chạy thật rằng trên đường UAR, việc nền của open-ketoan (dispatcher outbox, đồng hồ, subscriber miền) chạy như đường cũ; và để B4 (đối soát) chạy được đường UAR **không** kèm dispatcher thứ hai.

**Sự thật đo được (lõi 0.8.0-beta.11):**
- Đường cũ: `main.ts` gọi `startEventRuntime(app.log)` của `@bizcity/platform/core/events` sau `listen`; khi dừng: `stopEvents` ⇒ `app.close` ⇒ `shutdownTracing` ⇒ `closeDb`.
- Đường UAR: `createServer({ events: true })` gọi **cùng hàm đó** trong `handle.start()` sau `listen`; `handle.close()` đóng theo đúng thứ tự trên. Cây gói chỉ có một bản `@bizcity/platform` (không có bản lồng trong `@bizcity/server`), nên bộ đăng ký subscriber là một.
- open-ketoan không đăng ký vòng nền riêng (`registerEventLoop`): chỉ có dispatcher 1 giây + đồng hồ 60 giây của Platform.
- Bản thử cục bộ: phát một sự kiện vào outbox ⇒ dispatcher của tiến trình UAR giao cho subscriber thử sau ~0,5 giây; đổi `events: false` ⇒ test đỏ.

| # | Việc | Tệp |
|---|---|---|
| 1 | `KetoanServerOptions.events?: boolean` (mặc định `true`) truyền vào `createServer`; `false` = không dispatcher / đồng hồ trong tiến trình — dùng cho bộ đối soát B4 chạy song song với đường cũ trên cùng CSDL. Không thêm biến môi trường (SC-CON-7) | `apps/api/src/main-uar.ts` |
| 2 | Test mở cổng thật (`port: 0`): subscriber trên đường UAR trùng danh sách đường cũ; phát vào outbox ⇒ giao xong (`event_deliveries.status = done`, 1 lượt) không gọi `dispatchOnce` tay; `events: false` ⇒ sự kiện vẫn `pending` sau 3 giây; `close()` xong, trạng thái `STOPPED` | `apps/api/test/uar-events.test.ts` (mới) |

**Nghiệm thu:** test bước 2 xanh; đột biến (bỏ `events: true` mặc định; bỏ truyền tuỳ chọn) đỏ; `selfcheck --strict` không đỏ thêm.

**Ngoài phạm vi:** đổi `docker/api-entrypoint.sh` / `npm start` sang `main-uar` (S045-15); đồng hồ 60 giây không đo trong test (cùng hàm `tickClock`, đã có `events.test.ts`); B4.

**Kết quả (2026-12-08):** <!-- [2026-12-08 06:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-22 xong -->#1103 vào `dev` (910d7268), đúng bảng trên. `uar-events.test.ts` 4/4: `events: false` ⇒ sau 3 giây sự kiện còn `pending`, 0 lượt; subscriber trùng đường cũ; mặc định ⇒ giao cả sự kiện mới lẫn sự kiện đang chờ (`done`, 1 lượt) trong vài giây; `close()` ⇒ `STOPPED`. Đột biến (mặc định `false`; bỏ truyền tuỳ chọn) đều đỏ. Cùng 6 tệp UAR + `events.test.ts`: 29/29.

## 12. S045-15 — chuyển runtime mặc định sang UAR (chủ dự án 10/12)
<!-- [2026-12-11 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15: chia bước B6-1…B6-4; B6-1 xong -->

Chủ dự án 2026-12-10: "chuyển runtime mặc định sang UAR, canary và loại bỏ runtime riêng luôn". Chia bốn bước, mỗi bước một PR dùng được:

| Bước | Việc | Trạng thái |
|---|---|---|
| B6-1 | Lấp chỗ đường UAR còn thiếu so với `main.ts` / `app.ts`, chưa đổi lối khởi động nào | xong (dưới) |
| B6-2 | Canary trên `dev`: `docker/api-entrypoint.sh`, `npm start`, `npm run dev` gọi `main-uar`; `main.ts` giữ làm đường lùi một bản (`KETOAN_RUNTIME=cu`, `start:cu`, `dev:cu`) <!-- [2026-12-11 01:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-2: canary trên dev; đổi bộ test mặc định sang B6-3 --> | xong (dưới) |
| B6-3 | `buildApp()` của test và job `db-migrate` (`db/setup.ts`) dựng qua `createKetoanServer`; 93 tệp test gọi `buildApp` trực tiếp chạy trên UAR; bộ test mặc định chạy đường UAR (chuyển từ B6-2: `helpers.ts` thuộc S046-17, và đổi mặc định trước khi 93 tệp chạy được trên UAR chỉ đổi một phần bộ test); cả bộ test đạt | ✅ 2026-12-13 — B4a lần 6 trên `dev` 6174fca1 (ghép mẻ) hồi quy 0 ([B4-PARITY §7](B4-PARITY.md)); mã xong (S045-15, `feat/s045-15-b6-3-test-uar`): `vitest.config.ts` mặc định UAR, plugin `ketoan-test-uar` trỏ `'../src/app.js'` của tệp test về `test/app-uar.ts` (buildApp() ⇒ createKetoanServer); trừ `uar-assemble` (so chính đường cũ, gỡ cùng B6-4) và 3 tệp `buildApp(<tham số>)` (`modulesDir`); đường cũ `vitest.cu.config.ts`; job `db-migrate` (Công ty mẫu) dựng qua createKetoanServer. 96 tệp gọi buildApp trực tiếp chạy UAR: 667 đạt / 689, 3 đỏ — `authz-manifest`, `nt-bh-005` đỏ cả đường cũ (có sẵn trên dev), `uar-assemble` đã sửa. Ca đỏ còn lại là đỏ sẵn ở cả hai đường. <!-- [2026-12-12 12:27 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3 --> |
| B6-4 | Gỡ `main.ts`, `buildApp` đường cũ, cờ `withAuth` / `coreHealth`, nhánh health cũ; `kiem-nang-cap.sh` khởi động bản này bằng `main-uar` (bản trước vẫn `main.ts`) | ✅ 2026-12-13 — #1567 vào `dev`; đường lùi = cài lại bản phát hành trước (v0.5.0) + khôi phục sao lưu |

**B6-2 — canary (runtime mặc định là UAR, runtime cũ còn một bản làm đường lùi):** <!-- [2026-12-11 01:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-2: canary trên dev; đổi bộ test mặc định sang B6-3 -->

| Lối khởi động | Trước | Sau B6-2 | Đường lùi |
|---|---|---|---|
| Docker (`docker/api-entrypoint.sh`) | `node dist/main.js` | `KETOAN_RUNTIME` trống / `uar` ⇒ `dist/main-uar.js`; dòng đầu log ghi runtime đang chạy | `KETOAN_RUNTIME=cu` trong `.env` rồi `docker compose up -d api` (không dựng lại ảnh); giá trị khác ⇒ dừng mã 64, nêu hai giá trị hợp lệ |
| `npm start` (apps/api) | `dist/main.js` | `dist/main-uar.js` | `npm run start:cu` |
| `npm run dev` (apps/api) | `tsx watch src/main.ts` | `tsx watch src/main-uar.ts` | `npm run dev:cu` |

Chưa đổi: bộ test (B6-3), job `db-migrate` (B6-3), `scripts/kiem-nang-cap.sh` (khởi động bản trước bằng `main.ts` — đúng, vì bản trước chưa có canary; B6-4).

Kiểm: test `apps/api/test/b6-uar-mac-dinh.test.ts` 10 / 10 — chạy đúng tệp entrypoint bằng `sh` với một lệnh `node` giả in ra tệp được khởi động; đột biến đổi mặc định về `cu` ⇒ đỏ đúng ca "không đặt KETOAN_RUNTIME". Khởi động thật qua entrypoint trên CSDL test (lõi beta.17, `AUTO_MIGRATE=1`): cả `uar` lẫn `cu` trả readiness 200; `npm run dev` (tsx `main-uar.ts`) trả 200. Trên máy dev, UAR báo `DEGRADED` vì API chạy bằng vai sở hữu CSDL (`role: warn`), như đã biết; trong Docker API chạy bằng `ketoan_app`. Chạy từ mã nguồn phải dựng module SDK trước (B-15 ở [PHAT-HANH-0.3.0](../../ops/PHAT-HANH-0.3.0.md)) — lỗi như nhau trên cả hai runtime.

<!-- [2026-12-12 03:26 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: chủ quyết gỡ runtime cũ ngay sau bản phát hành, không chờ chạy thử -->
**Quyết định của chủ (2026-12-12), thay cho điều kiện theo dõi canary:** B4 đạt G4 ⇒ phát hành open-ketoan có canary B6-2 ⇒ làm B6-4 ngay, **không chờ** chạy thật. Hệ quả: sau B6-4 công tắc `KETOAN_RUNTIME` không còn; đường lùi là **cài lại bản phát hành có canary** (giữ artifact và sao lưu), không giữ hai bản cài đặt trong mã. Điều này thay dòng "sau cửa sổ lùi" ở 74 và 75 cho riêng B6-4. B4 chưa đạt G4 thì không phát hành, không gỡ.

**Caller runtime cũ phải gỡ ở B6-4** (đo trên `dev` 2026-12-12): `apps/api/src/main.ts` và `buildApp` đường cũ; `apps/api/package.json` (`main`, `dev:cu`, `start:cu`); `docker/api-entrypoint.sh` và `KETOAN_RUNTIME` trong `docker-compose.yml`; `apps/api/vitest.cu.config.ts`; `test/b6-uar-mac-dinh.test.ts`; `test/so-du-dau-ky-bao-tri.test.ts` (đọc `src/main.ts`); `scripts/kiem-nang-cap.sh` (khởi động bản trước bằng `main.ts`); `scripts/b4-parity.mjs` (lượt đường cũ).

**B6-1 — ba chỗ thiếu (tìm khi đối chiếu `main.ts` với `main-uar.ts`):**

| # | `main.ts` / `app.ts` | Đường UAR trước B6-1 | Sửa (`main-uar.ts`) |
|---|---|---|---|
| 1 | `bodyLimit` 20 MiB | lõi tạo Fastify mặc định 1 MiB ⇒ thân 2 MiB bị 413 `FST_ERR_CTP_BODY_TOO_LARGE` (tệp nhập, ảnh chứng từ) | hook `onRoute` đặt `bodyLimit` 20 MiB cho route của app (`KETOAN_BODY_LIMIT`); route khai riêng thì giữ |
| 2 | `AUTO_MIGRATE=1` tự áp migration; còn lại thiếu migration thì dừng, báo "chạy job db-migrate trước" | không áp; thiếu migration vẫn khởi động, chỉ readiness đỏ `UAR_SCHEMA_PENDING` | `prepareKetoanSchema()` chạy trong `start()` trước khi lắp server, cùng hành vi và câu báo như `main.ts` |
| 3 | log: stdout + dòng ≥ `LOG_FILE_LEVEL` chép ra tệp, tắt khi test | `logger: true` của lõi: không có phần tệp | truyền `loggerOptions({ …, fileLevel })` như `app.ts` |

Test `apps/api/test/b6-uar-ngang-main.test.ts`: 4 / 4 trên cả hai đường; đột biến bỏ hook `onRoute` ⇒ đường UAR đỏ đúng ca 2 MiB (413). Bảy tệp UAR liên quan (uar-main, uar-events, uar-info, uar-readiness, b4-duong-chay, b4c-khoi-dong, nhat-ky-loi): 63 / 63. Giới hạn thân chỉ áp cho route đăng ký trong `extend` (route của app); route do lõi tự gắn giữ mặc định của lõi.
