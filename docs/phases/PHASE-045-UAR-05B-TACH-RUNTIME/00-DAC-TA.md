# PHASE-045 · 00 — Đặc tả UAR-05B (chủ dự án, 05/12/2026)
<!-- [2026-12-05 07:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — W0: đặc tả UAR-05B của chủ dự án, nguyên văn; khung đối chiếu ở README -->

> **Đọc trước:** bản dưới là nguyên văn đặc tả chủ dự án gửi ngày 05/12/2026. Những chỗ đã lệch so với repo lúc mở phase (B1a đã xong trên `dev`, `bizcity.app.json` đã có, `tools/ma-tran-app.mjs` ở open-silk) được ghi ở [README §Đối chiếu](README.md#đối-chiếu-ngày-0512-tối-trước-khi-mở-phase). Mã B0…B6 ứng với việc `S045-*` ở [40](40-MASTER-CHECKLIST.md). Đường dẫn bằng chứng đề xuất trong §10 được đặt vào thư mục phase này. Một sửa chữ duy nhất so với bản gốc: ở §8, mã luật số 2 họ R-CORE của open-silk được viết thành tên luật kèm liên kết (bộ kiểm SC-CON-5 của repo này coi mọi mã `R-*` là mã cục bộ).

---

# UAR-05B — OPEN-KETOAN RUNTIME DECOUPLING

> **One Core. One Runner. Infinite Applications.**
> **Small Core. Unlimited Business.**

| Thuộc tính | Giá trị |
|---|---|
| Loại tài liệu | Đặc tả yêu cầu kỹ thuật + kế hoạch thực thi + cổng nghiệm thu |
| Ngày | 05/12/2026 |
| Trạng thái | PROPOSED — yêu cầu triển khai, chưa phải biên bản nghiệm thu |
| Phạm vi | open-ketoan, open-silk; bizcity-platform điều phối hợp đồng; Open-Setup nhận bàn giao |
| Phase gốc | UAR-05B = S004-W3-4, S004-W1-7, W2-7, LOI-0.8 |
| Phụ thuộc | PHASE-004, PHASE-005, ADR-0012, UAR-01…04, UAR-05A, Trust Engine |
| Đích phát hành | UAR R3 / v0.9.0-rc.1 theo release plan hiện có; không tự đặt tag |
| Đối tượng thực thi | Maintainer Open-Kế Toán, lane R/T/I OpenSilk, chuyên gia kế toán, AI coding agent |

## 0. Chỉ thị thực thi

Bắt đầu ngay phần chuẩn bị UAR-05B có thể làm độc lập, không đợi UAR hoàn thiện toàn bộ. Tuy nhiên, việc thay runtime mặc định và triển khai production phải tuân thủ critical path và các gate trong tài liệu UAR của OpenSilk. Không diễn giải việc "bắt đầu" thành quyền cắt bỏ runtime cũ.

Open-Kế Toán không được tiếp tục xây thêm nền tảng vận hành trùng chức năng OpenSilk. Năng lực nền tảng còn thiếu phải được đặc tả, sửa và kiểm chứng ở đúng repo chủ quản, sau đó phát hành và tiêu thụ như dependency. Không copy code lõi, không fork lõi trong repo ứng dụng, không tạo thêm tầng abstraction chỉ để che phần trùng lặp.

Mục tiêu là đưa Open-Kế Toán thành **Reference Application** có độ phức tạp thực tế cao, qua đó kiểm chứng rằng UAR đủ sức vận hành ứng dụng nghiệp vụ nghiêm ngặt về dữ liệu, phân quyền, lịch sử, sổ cái và giao dịch.

**Không viết lại Open-Kế Toán. Không thay database vì lý do tách runtime. Không chuyển Accounting Kernel vào OpenSilk. Không nhân dịp này mở rộng nghiệp vụ kế toán.**

## 1. Hiện trạng và căn cứ

### 1.1. Snapshot đã đối chiếu

| Repo | Nhánh / tree SHA quan sát | Bằng chứng |
|---|---|---|
| open-silk | main / `a5dcc9bf827210f9c16c7779df47f7fa2210e6e9` | `packages/server` có mã `createServer`, preflight, module plan, readiness, migration riêng, shutdown, lockfile |
| open-ketoan | main / `ea7daad21cd9c9dad8919c1c00c50e127376480b` | `apps/api/package.json` và `packages/kernel/package.json` ghim OpenSilk v0.7.8; không còn workspace platform và module-sdk nội bộ |

Các SHA trên là tree SHA từ GitHub, không phải commit SHA để checkout. Khi triển khai phải ghi lại commit SHA, tag, digest artifact và branch head thật. Không giả định các tài liệu trạng thái đồng bộ tuyệt đối với mã nguồn.

| Hạng mục | Hiện trạng quan sát | Hành động |
|---|---|---|
| Platform Core | dependency từ release v0.7.8 | giữ nguyên cho baseline; nâng riêng lên dòng tương thích 0.8 |
| `@bizcity/server` | package thử nghiệm trên main, khai version 0.8.0-beta.3; chưa xác minh artifact production | tiêu thụ release chính thức theo R1/R2, không ghim main |
| `apps/api/src/main.ts` | tự khởi tạo tracing, migrate dev, site context, event runtime, shutdown, sửa số dư cũ nền | phân loại generic/domain, thay dần; đưa sửa dữ liệu ra operation có kiểm soát |
| `apps/api/src/app.ts` | tự lắp Fastify, auth, Swagger, branch guard, routes, add-ins, module loader | lập inventory; dùng UAR và extension points có kiểm |
| `apps/api/src/core/module-lifecycle.ts` | lifecycle riêng, còn trùng lõi | hợp nhất semantics, giữ required modules và policy nghiệp vụ |
| `packages/ketoan-legacy` | vùng cách ly kế toán, dùng platform 0.7.8 | hoàn tất LOI-0.8; adapter chuyển tiếp có owner và exit criteria |
| `bizcity.app.json` | có app manifest và axes; chưa thấy khối runner | mở rộng theo contract canonical, không tạo manifest song song |
| Zod/Kysely | app Zod 3.25.76, Kysely 0.27.4; runner dùng Kysely 0.28.20, type-provider-zod 7 | nâng tương thích trong PR riêng, test semantics |
| Event workers / CLI | README server ghi chưa đủ | blocker cutover, không tự xây runner thứ hai ở app |

Các tài liệu UAR mô tả 62 đường con platform được Open-Kế Toán sử dụng và khoảng 1.100 LOC bootstrap/hạ tầng (baseline tài liệu ngày 05/12). Phải đo lại bằng tool hiện có trước khi sửa. Không dùng số cũ như chứng cứ nghiệm thu.

### 1.2. Những điểm đã đạt và những điểm chưa được chứng minh

- Core as Dependency đã hiện diện trong mã nguồn; không đồng nghĩa tất cả production instances đang chạy artifact đó.
- UAR đã có implementation thử nghiệm; không đồng nghĩa đủ độ trưởng thành để thay accounting runtime.
- UAR acceptance AT-27 là cổng hồi quy Open-Kế Toán; AT-28 là diễn tập nâng cấp. Không có bằng chứng trong lần rà soát này rằng hai cổng đã pass.
- Chưa trực tiếp chạy build/test/CI, chưa có bản sao DB production và chưa xác nhận tình trạng release artifacts. Bước B0 phải xác minh lại.

## 2. Mục tiêu và giới hạn

### 2.1. Mục tiêu bắt buộc

1. Open-Kế Toán chạy bằng UAR phát hành độc lập, ghim version/digest rõ ràng; runtime mặc định không còn bootstrap nền riêng.
2. Mọi năng lực generic dùng OpenSilk qua public API, SDK, contract hoặc extension point có kiểm; không truy cập internal path mới tùy tiện.
3. Giữ Accounting Kernel là **single writer của sổ cái**; bảo toàn nghiệp vụ kế toán, idempotency, kỳ, chứng từ, tồn kho, giá vốn, audit và legal entity/tenant/book/site semantics.
4. Cài mới và nâng cấp DB lịch sử đều chạy được; runtime không có quyền DDL, start production không migrate, cài module hoặc âm thầm sửa dữ liệu.
5. Các ứng dụng có thể ghim phiên bản lõi độc lập, nâng lõi mà không cần viết lại business modules khi contract vẫn tương thích.
6. Mỗi lỗi phát hiện trong quá trình chuyển đổi trở thành tài sản dùng lại của Trust Engine: incident record, test hồi quy, rule hoặc runbook có owner.
7. Có evidence có thể tái tạo, kết quả Trust Gate rõ ràng và runbook rollback/roll-forward đã thử trên môi trường cô lập.

### 2.2. Không thuộc phạm vi (non-goals)

- Tách Ledger thành microservice, đổi engine định khoản, thay hệ quản trị DB, viết lại UI, chuyển tất cả module sang cấu trúc thư mục mới.
- Thiết kế lại Item Master, đổi item_id, đơn vị tính, mã chứng từ hoặc hợp nhất master data; Universal Item Framework đi theo lane/phase riêng (UAR-05C và catalog), không trở thành blocker giả của UAR-05B nếu parity hiện hữu đạt.
- Xây lại Trust Engine, Open-Setup, Module SDK, registry, migration engine hoặc một CLI riêng mới.
- Bắt buộc người dùng sử dụng UI Open-Kế Toán: API/MCP headless phải duy trì.
- Xóa package `ketoan-legacy` chỉ vì tên chứa legacy; chỉ xóa từng adapter khi đã loại dependency và có bằng chứng thay thế. Phần nghiệp vụ chính đáng được chuyển về domain, không ép chuyển lên lõi.

## 3. Canonical architecture và ownership

```mermaid
flowchart TB
    A[Open-Kế Toán: manifest, module, policies, kernel, migration, tests]
    U[OpenSilk UAR: compose, start, stop, registry, runtime]
    P[OpenSilk Platform / SDK / Contracts]
    D[(PostgreSQL hiện hữu: app schema + core schema)]
    G[Trust Engine: framework checks + accounting checks]
    S[Open-Setup: deploy / upgrade / recovery]
    A --> U --> P
    A --> P
    A --> D
    P --> D
    G -. verify .-> A
    G -. verify .-> U
    S -. orchestrate .-> U
```

Sơ đồ mô tả ranh giới logic, không bắt buộc tách process hay DB mới. Trong cùng app, giao dịch ACID và quyền sở hữu bảng phải được bảo toàn. Không cho UAR ghi trực tiếp ledger nghiệp vụ.

| Năng lực | Owner cơ chế | Owner policy / dữ liệu |
|---|---|---|
| HTTP, bootstrap, health, request context, logging, tracing | OpenSilk UAR | App cung cấp extension/config hợp lệ |
| Identity, RBAC, tenant/site context | OpenSilk | Open-Kế Toán giữ accounting permission, branch scope, book/legal entity mappings |
| Module planner, lifecycle, load/hash, registry | OpenSilk | App khai required module, dependency, module actions, permissions |
| Migration executor, checksums, advisory lock | OpenSilk | App giữ lịch sử migration, source mapping, legacy hook kế toán |
| Outbox dispatcher, inbox, scheduler, worker lifecycle | OpenSilk | App giữ domain event schema, subscriber, job, transactional posting |
| Document / Item / Entity frameworks | OpenSilk | App giữ authority và policy hiện hữu theo manifest; không tự đổi chủ dữ liệu |
| Accounting Kernel, ledger, period, costing | Open-Kế Toán | Open-Kế Toán |
| Tax, local rulepacks, accounting contracts | Open-Kế Toán | Open-Kế Toán |
| SelfCheck / SelfFix / Trust Gate | OpenSilk | App đăng ký accounting checks và policy remediation |
| Deployment/backup orchestration | Open-Setup | Owner môi trường phê duyệt và vận hành |
| Cross-repo canonical contract | bizcity-platform | Các repo consumer tuân thủ, thay đổi chuẩn qua PR canonical trước |

**Chiều phụ thuộc:** business app → public SDK / UAR / platform. OpenSilk không import Open-Kế Toán hoặc biết tên tài khoản kế toán, bảng ledger hay danh mục quy định Việt Nam. UAR không cần biết domain cụ thể để vận hành.

## 4. Work breakdown — các lane thực thi

Các mã B0…B6 dưới đây là work package con của UAR-05B, không phải phase mới cấp platform. Đăng ký vào CLAIMS/LANES đang có; tránh trùng công việc S004, LOI-0.8, UAR-01b, UAR-03/04.

### B0 — Baseline, inventory, freeze ranh giới (bắt đầu ngay)

**Owner đề xuất:** maintainer Open-Kế Toán; lane R hỗ trợ compatibility; lane I kiểm evidence.

- Chụp commit SHA hai repo, tag và checksum gói, Node/package manager, lockfile, image digest nếu có, migration manifest, môi trường test và quyền DB. Xác minh release thực tế và phiên bản đang deploy riêng biệt.
- Sinh inventory tất cả import `@bizcity/*`, `@ketoan/*`, public/subpath/internal, package dependency và các module hiện hữu. Dùng `tools/ma-tran-app.mjs` hoặc công cụ đã có; mở rộng nếu thiếu, không tạo bộ đo song song.
- Phân loại từng đoạn trong main/app/lifecycle/migrate/events/auth/diagnostics thành: KEEP_DOMAIN, USE_CORE, EXTRACT_GENERIC, TEMP_ADAPTER, REMOVE_AFTER_PARITY. Ghi file:symbol, caller, owner, replacement, test và gate xóa.
- Chụp route/method/schema/status code, action ID, MCP tools, menu/screen, module, permission/branch checks, event/subscriber, cron/job, port, migration source và quyền runtime; snapshot đã redact secret.
- Chạy build, typecheck, test, accounting SelfCheck, ledger invariants; phân biệt lỗi đã có, lỗi môi trường, lỗi mới. Critical accounting/security failure phải chặn dù là lỗi cũ.
- Lập fixture deterministic cho từng luồng kế toán; chụp số dư theo tenant/book/account, kỳ khóa, chứng từ, kho/lô/serial, giá vốn, AR/AP, VAT, outbox/idempotency, audit và sequence. Mọi digest phải có quy tắc canonical rõ, không chứa dữ liệu thật ngoài vùng bảo mật.
- Thu baseline DX: LOC bootstrap generic, số public/internal import, số package nền nội bộ, runtime RSS, startup và p95 trên cùng dataset/máy.

**Deliverables:** `baseline.json`, `boundary-inventory.md`, `api-surface.json`, `accounting-baseline.json`, `test-baseline.md`, performance evidence. **Gate G0:** inventory đầy đủ, baseline có thể lặp lại, critical failures được xử lý hoặc phase chặn.

### B1 — LOI-0.8 & dependency normalization (bắt đầu ngay sau baseline)

**Owner đề xuất:** maintainer Open-Kế Toán; lane R release support.

- Nâng platform/module-sdk và các dependency dùng chung theo một release tương thích 0.8; Zod 4, Kysely, fastify-type-provider-zod theo version trong artifact, không dựa vào phỏng đoán version mới nhất.
- Không gộp upgrade Zod/Kysely với thay UAR entrypoint. Giữ runtime cũ trong PR này; test cả compile và runtime: coercion, default, nullable/optional, error path, precision tiền, decimal serialization, dates/timezone, schema OpenAPI/MCP.
- Kiểm lockfile/dependency tree để không có hai bản runtime platform hoặc registry singleton bị nhân đôi. Ghim versions/integrity; không `file:` tới checkout lõi, không submodule/vendor core trong release build.
- Đổi tên gói `@bizcity/*` cục bộ có nguy cơ xung đột theo LOI-0.8 (ví dụ `@bizcity/kernel`, rulepacks, domain package): kiểm callers trước; tên mới theo convention canonical, giữ compatibility exports khi cần. Không đổi tên public API đồng thời nếu không có migration plan.
- Chuyển accounting types, hooks, masterdata adapters, authz đặc thù về đúng domain owner; hoàn tất các đợt LOI-0.8 theo tài liệu gốc. Không copy implementation generic.
- Đối chiếu mọi migration hook legacy, `runLast`, `coveredBy`, source name, checksum, migration registry; không sửa lịch sử đã áp. Nếu source `platform` → `core` cần mapping explicit có test, không để chạy lại migration chỉ vì đổi tên.

**Deliverables:** PR LOI-0.8 độc lập, dependency report, API compatibility diff, migration source map. **Gate G1:** build/typecheck đạt, regression không có lỗi mới, accounting baseline khớp; app vẫn chạy runtime hiện tại trên release đã ghim.

### B2 — UAR capability gap closure (song song, ở open-silk)

**Owner đề xuất:** lane R/T/I OpenSilk theo UAR-01…04; app maintainer cung cấp use case/test.

Kiểm tra từng capability thực tế trước khi mở issue. Tính năng đã merge/test thì tái sử dụng, không mở lại chỉ vì checklist cũ ghi thiếu.

| Mã | Yêu cầu | Tiêu chí tối thiểu |
|---|---|---|
| B2.1 | Worker/event/scheduler lifecycle (UAR-01b) | start/stop/drain theo thứ tự; resume durable; retry/idempotency; không mất giao dịch đã commit; lỗi worker phản ánh readiness theo criticality |
| B2.2 | Module lifecycle parity (UAR-03) | failed hook không installed giả; failed dependency chặn dependent; prod hash drift fail; giữ required module protection; enable/disable enforcement |
| B2.3 | Context & extension | auth/site/tenant/book context không rò; route ngoài action đi qua guard phù hợp; static module list, onRegister hoặc hook public có kiểm |
| B2.4 | Migration compatibility | ordered sources, checksum, role separation, legacy hook app, advisory lock; dry-run/plan; không tự migrate lúc start |
| B2.5 | Registry & lock | collision detection, immutable registry theo lifecycle, lock digest, registry/package integrity theo contract; prod fail-closed khi thiếu/sai lock |
| B2.6 | Trust Gate & evidence | SelfCheck registry + app checks, restore rehearsal, redaction, release artifacts có provenance; CI hoặc runner độc lập tái tạo được |
| B2.7 | Operational parity | CORS, Swagger/OpenAPI, errors, trace/log, MCP, metrics, timeout, graceful shutdown qua public extension hoặc năng lực generic hiện có |

Đối chiếu L-UAR-1…5 và các test của `packages/platform`, `packages/server`; đặc biệt lifecycle cũ ở app có `recordLoad`, required modules, branch permissions. Chỉ đưa cơ chế generic lên lõi, giữ policy nghiệp vụ ở app. Nếu cần sửa canonical contract, đề xuất ở bizcity-platform trước. Nếu chỉ thiếu một hook nhỏ thì mở hook có type/test thay vì thiết kế package mới.

**Gate G2:** R2 beta đạt cổng UAR tương ứng; UAR-05A Open-Cake đã có parity theo critical path trước khi thay runtime mặc định của Open-Kế Toán. Có thể làm prototype B3 sớm trên preview riêng, nhưng không coi đó là release candidate. Không bypass AT-01…25 hoặc các gate hiện hành.

### B3 — Dual Runtime Verification (app consumer)

**Owner đề xuất:** maintainer Open-Kế Toán, lane R hỗ trợ runner.

- Tạo entrypoint UAR thử nghiệm tối thiểu, ghim artifact đã build; entrypoint hiện tại vẫn là default. Khai module tĩnh, migration sources, app actions, các extension point cho nghiệp vụ, worker registrations.
- Chuyển module dần qua `defineModule` / public registration; inventory các phân hệ, SDK modules, add-ins, port, subscriber/job. Không bắt buộc di chuyển mọi thư mục. Một module chỉ được register một lần.
- Thêm khối `runner` và `bizcity.lock.json` theo schema canonical đang phát hành; lock sinh từ code, version, migration và module digest, không viết tay. Không đưa secret vào manifest/lock.
- Giữ manifest axes hiện tại; authority của `item`, `uom`, `partner`, `branch`, `ledger`, `document` không đổi chỉ vì đổi runtime.
- Chuyển CORS, OpenAPI, MCP, route, auth branch guard, context, tracing, errors qua extension points có kiểm. Không bỏ guard để làm test pass. Xác nhận signed webhooks/file uploads/streaming nếu có.
- Chuyển `startEventRuntime` sang cơ chế worker chung khi đạt G2; giữ domain subscribers và clock semantics; không khởi động cả hai dispatcher/scheduler trong một môi trường đối soát.
- `suaSoDuDauKyCu` hoặc các sửa dữ liệu nền khi boot phải được kiểm toán riêng: giữ đúng nghiệp vụ nhưng chuyển thành migration/maintenance operation hoặc remediation có approval, dry-run, audit và idempotency. Tuyệt đối không tự sửa bút toán posted khi start.
- Trong thử nghiệm, dùng hai DB clone từ cùng snapshot hoặc tái tạo fixture; namespace event/queue khác, tắt tích hợp thật. Không chạy hai runtime cùng ghi vào DB production để "so sánh".

Minh họa entrypoint đích (pseudocode; tên option xác minh theo artifact, không tự phát minh API):

```ts
import { createServer } from '@bizcity/server';
// appModules / appActions / migrationSources / appExtensions do app khai báo.
const server = await createServer({
  modules: appModules,
  actions: appActions,
  migrations: migrationSources,
  extend: appExtensions,
  lock: verifiedAppLock,
});
await server.start({ port, host });
// Dùng lifecycle/worker hook public đã nghiệm thu; không viết lại bootstrap.
```

**Gate G3:** UAR start thành công với DB test đã migrate, API/MCP và module inventory đầy đủ; negative tests xác nhận config/lock/hash/schema/role failure; no new generic bootstrap. Không production.

### B4 — Accounting parity & failure injection

**Owner đề xuất:** lane I độc lập + maintainer app; chuyên gia kế toán xác nhận fixture và bất biến.

Chạy cùng test vectors trên runtime cũ và UAR bằng cùng dữ liệu đầu vào, thời điểm nghiệp vụ, policy và chart of accounts. Không chỉ so HTTP status: so tác động DB, sổ cái, sổ phụ, event, audit, side effects và quyền. Chỉ bỏ qua trường phi nghiệp vụ biến động đã được allowlist (ví dụ trace ID, timestamp kỹ thuật); không bỏ qua timestamp nghiệp vụ, ID liên kết hoặc số tiền.

| Nhóm test | Nội dung phải đối soát |
|---|---|
| P01 — Posting | kế toán sự kiện → conformance → posting; tổng Nợ = Có, single writer, append-only, reversal đúng, không double posting |
| P02 — Period | kỳ mở/khóa, backdate, kết chuyển, TK 911 sau kết chuyển theo nghiệp vụ hiện hữu; không ghi kỳ khóa trái quyền |
| P03 — Documents | draft → submit → approve → post → cancel/reverse theo policy; versions, links, source ID, audit và truy ngược ledger → chứng từ |
| P04 — Mua/bán/kho | nhập, bán, trả, điều chuyển, nhận lệch/partial; on-hand/reserved/available, lot/serial, FIFO/FEFO theo chính sách, COGS và đối soát sổ kho–sổ cái |
| P05 — 6 luồng item | chạy fixture theo loại nghiệp vụ đã có: hàng hóa, dịch vụ, vật tư tiêu hao, CCDC, TSCĐ và luồng thứ sáu theo business spec được duyệt; không tự đặt taxonomy hoặc build tính năng thiếu trong phase này |
| P06 — AR/AP/Cash/Tax | công nợ, thanh toán, đối trừ, thuế, làm tròn, các rulepack hiện có, hóa đơn ở sandbox |
| P07 — Idempotency | retry cùng key/payload, xung đột cùng key khác payload, concurrent posting, duplicate delivery, resume sau crash |
| P08 — Isolation | tenant/site/book/branch, RLS, cross-tenant negative cases; HO/branch permissions theo cấu hình hiện hữu |
| P09 — Interfaces | REST, MCP, action, schema, lỗi, permission, routes, module disable, legacy adapters; contract snapshot |
| P10 — Events | outbox chỉ xuất sau commit, rollback không phát, ordering theo contract, retry, inbox dedupe, worker drain, backlog recover |
| P11 — Audit/Security | actor, correlation, evidence, audit trail, redaction, HMAC/webhook, denied access không side effect |
| P12 — Faults | DB timeout, crash giữa transaction, crash sau commit trước publish, worker restart, failed migration/hook, missing module, corrupt lock, readiness fail |

Các test chưa hỗ trợ vì nghiệp vụ chưa triển khai: ghi phạm vi công bố hiện tại và owner; không tự đánh dấu pass. Nếu ảnh hưởng chức năng đã cam kết thì BLOCKED, không loại khỏi gate. Mọi lỗi mới ghi LOI-DA-GAP/incident, có regression test trước khi đóng.

**Gate G4:** 0 sai lệch bất biến, 0 regression mới, 0 double posting, 0 cross-tenant leakage, 0 mất dữ liệu, AT-27 VERIFIED; tất cả accounting checks bắt buộc PASS. Không được sử dụng tổng % test để bù cho fail nghiêm trọng.

### B5 — Safe migration, rehearsal, rollback/roll-forward

**Owner đề xuất:** lane R/T + vận hành + kế toán ký đối soát.

1. Backup có kiểm checksum và restore thử trên môi trường cô lập; lấy bản sao DB thật đã được cấp quyền hoặc dữ liệu tương đương được owner chấp thuận. Không đưa dump, secret, thông tin khách hàng lên GitHub.
2. Trung hòa hóa đơn điện tử, thanh toán, Zalo/POS, email, webhook, external queue, cron, credential production; test bằng sandbox/mocks. Xác nhận không có side effect thật trước khi chạy rehearsal.
3. Lưu schema fingerprint, migration registry, module registry, row counts, ID/sequence, tenant/book mappings, ledger/account balances, documents, inventory/cost layers, outbox và idempotency digest trước upgrade.
4. Chạy migration plan bằng role riêng; khóa đồng thời, source mapping, checksum và dependency order; chạy lại plan/apply để xác nhận idempotency. Cài mới trên DB rỗng là nhánh kiểm thử bắt buộc khác với upgrade.
5. Start UAR bằng runtime role không DDL/BYPASSRLS/CREATEROLE; production profile cấm auto migrate/install và data repair. Health/readiness phải chặn traffic khi có pending migration hoặc critical failure.
6. Chạy toàn bộ B4 và đối soát trước/sau (0 sai lệch nghiệp vụ không được giải trình). Test kill/restart, worker recover, backup/restore và upgrade interruption; ghi RPO/RTO thực đo. Chỉ chấp nhận chênh lệch đã được phê duyệt trong migration có chủ đích; không có thay đổi nghiệp vụ dự kiến trong phase này.
7. Diễn tập rollback trước khi có write mới; sau khi đã nhận write mới, **không restore đè giao dịch mới**. Nếu schema tương thích, chuyển về artifact/runtime trước theo runbook; nếu không, dừng write và roll-forward theo kế hoạch recovery đã duyệt. Không chạy down migration phá dữ liệu tự động.

**Gate G5:** AT-28 VERIFIED, install fresh và upgrade historical đều đạt; restore đã chạy thành công, owner xác nhận RPO/RTO theo SLA thực tế. Chưa có bản sao DB thật/được duyệt → BLOCKED, không ký cutover production.

### B6 — Cutover & decommission (chỉ sau G0…G5)

**Owner đề xuất:** maintainer app + release owner + vận hành + accounting sign-off.

- Tạo release candidate bất biến; artifact digest, manifest, lock, migration plan, trust report, release matrix và runbook triển khai. Không ghi đè tag cũ.
- Chạy canary trên môi trường được owner duyệt. Với production, cần cửa sổ thay đổi và điều phối ghi/worker: drain runtime cũ, xác nhận backlog/cursor, ngừng nhận ghi, backup/checkpoint, migrate riêng nếu cần, start UAR, readiness + smoke + accounting checks, rồi mở traffic. Không để hai runtime ghi song song ngoài cơ chế đã kiểm chứng.
- Theo dõi latency/errors, posting, outbox backlog, job failures, DB locks, tenant isolation và diagnostics trong cửa sổ quan sát do owner phê duyệt; có ngưỡng dừng trước deployment.
- Chỉ chuyển UAR thành default khi đạt gate, và chỉ xóa từng đoạn runtime cũ khi parity đã chứng minh, inventory caller = 0, không còn fallback cần thiết trong rollback window. Giữ artifact cũ + runbook, không giữ hai runtime code vô thời hạn.
- Cập nhật scripts, Docker/compose, docs, CLI, `core.meta.about` để phản ánh đúng phiên bản lõi thực tế. Bàn giao cùng artifact cho Open-Setup; không tạo deployment engine mới.

**Gate G6:** sign-off rõ ràng, Zero Core Duplication không có exception generic chưa xử lý ngoài adapter có deadline/owner; app chạy mặc định trên UAR; evidence đầy đủ, production cutover chỉ khi được phê duyệt riêng.

## 5. Yêu cầu Data Continuity — bất biến không được thương lượng

- **Identity continuity:** giữ item_id, lot_id/serial ID, partner_id, document_id, ledger entry ID, tenant/site/book/branch mapping và reference giữa bảng. Không sinh lại ID vì chuyển runner.
- **Accounting continuity:** ledger posted append-only; không update/delete bút toán cũ; mọi sửa nghiệp vụ qua reversal/adjustment đã được policy cho phép. Không có đường ghi ledger thứ hai.
- **Inventory/cost continuity:** giữ stock movements, layers, quantity/value, valuation policy, lịch sử giá vốn; reconcile theo từng site/tenant/book phù hợp; không dùng tổng cộng toàn hệ thống để che lệch đơn vị.
- **Transaction continuity:** transaction boundary của intake/posting/outbox giữ nguyên; không tách commit vì generic runtime. Delivery có thể at-least-once theo contract; hiệu ứng nghiệp vụ phải idempotent, không tuyên bố exactly-once mạng.
- **Authorization continuity:** bảo toàn quyền và scope hiện hành; không mặc định tenant là pháp nhân; HO và book chung không có nghĩa được vượt RLS tùy tiện.
- **Migration continuity:** migration file đã áp là immutable; mapping source/checksum/ordering rõ; không reset schema, không sửa sequence tùy tiện, không đổi ownership master data ngầm.
- **Traceability continuity:** ledger → document → source event → actor/policy version/correlation vẫn truy ngược được.

## 6. Trust Gate và Self-Evolving Foundation

Tận dụng Trust Engine và SelfCheck Registry hiện hữu. Không tạo `ketoan-trust-engine` riêng. App đăng ký accounting checks với stable ID, version, severity, scope, expected invariant, evidence và remediation classification theo contract canonical.

| Check family | Framework check | Accounting check |
|---|---|---|
| Runtime | config, health, lock, registry, artifact integrity | kernel/action registrations đầy đủ |
| DB Doctor | schema drift, privileges, migration checksums, RLS | ledger balance, stock/cost reconcile, kỳ, reference integrity |
| Compatibility | API/SDK diff, module dependency/version | rulepack, account mappings, posting contract, event semantics |
| Safe Migration | lock, plan, restore, upgrade | bất biến kế toán trước/sau, không mất lịch sử |
| SelfFix | dry-run, risk policy, recheck, audit | chỉ maintenance được phép; không tự sửa sổ, kỳ, thuế, giá vốn |

Trạng thái gate sử dụng enum canonical; nếu chưa thống nhất, biểu diễn PASS/FAIL/BLOCKED/UNKNOWN/SKIPPED trong evidence và mapping rõ. Check bắt buộc không PASS đều chặn release; SKIPPED không tương đương PASS. Waiver chỉ cho phạm vi optional có approval, lý do, thời hạn; không waiver cho bất biến ledger, security, data loss.

### Quy trình học từ lỗi

`Incident → reproduce → root cause → regression test → fix tại owner → registry/rule/runbook → recheck → release evidence`.

Mỗi lỗi lưu ID, repo/commit, symptom, environment, minimal fixture (redacted), root cause, invariant bị vi phạm, owner, test ID, PR, fix version, recheck result. Dùng LOI-DA-GAP/incident registry hiện có. Lỗi generic trả về OpenSilk để mọi app hưởng lợi; lỗi đặc thù ở Open-Kế Toán. Không đẩy dữ liệu kế toán thực tế vào Memory/AI logs.

SelfFix chỉ tự động với thao tác low-risk đã allowlist, có dry-run và recheck; mọi thao tác có thể đổi số dư, ledger, costing, thuế, dữ liệu lịch sử hoặc quyền phải từ chối auto-fix và chuyển approval có audit.

## 7. Acceptance matrix UAR-05B

ID dưới đây là ca con của AT-27/28 và các AT nền tảng liên quan, không thay bộ UAR-AT-01…35. Cột trạng thái khởi tạo tất cả là NOT_RUN; đội thực hiện cập nhật kèm evidence.

| ID | Ca nghiệm thu | Điều kiện PASS | Gate |
|---|---|---|---|
| B-AT-01 | Dependency source | release immutable, không vendor/checkout, một platform runtime | G1 |
| B-AT-02 | Build / types / schema | build và typecheck đạt, Zod runtime semantics parity | G1 |
| B-AT-03 | API surface | không breaking change chưa duyệt, action/MCP/permission snapshot khớp | G3/G4 |
| B-AT-04 | UAR entrypoint | start bằng public runner, không bootstrap generic mới | G3 |
| B-AT-05 | Manifest / lock | tamper/missing lock production chặn, version/digest reproducible | G3 |
| B-AT-06 | Lifecycle | fail hook, fail dependency, hash mismatch, enable/disable đúng | G2/G3 |
| B-AT-07 | Runtime role | cấm DDL/BYPASSRLS/CREATEROLE, không auto migrate/install/repair | G3/G5 |
| B-AT-08 | Site/tenant/book | test song song cô lập, negative access không side effect | G4 |
| B-AT-09 | Posting & reversal | Nợ = Có, append-only, single writer, no duplicate | G4 |
| B-AT-10 | Period | kỳ khóa, quyền và kết chuyển đúng baseline | G4 |
| B-AT-11 | Document trace | version, state, link, ledger trace và audit không mất | G4 |
| B-AT-12 | Inventory/cost | tồn, lot, layers, giá vốn và reconciliation không lệch | G4 |
| B-AT-13 | AR/AP/Tax | số dư, thanh toán, VAT/rulepack và rounding parity | G4 |
| B-AT-14 | Item scenarios | phạm vi luồng item hiện hữu chạy đúng, thiếu nghiệp vụ ghi BLOCKED nếu thuộc cam kết | G4 |
| B-AT-15 | Event/worker | rollback không emit; retry/resume/drain không mất/nhân đôi hiệu ứng | G4 |
| B-AT-16 | Crash/failure injection | transaction rollback đúng, restart không rerun posting | G4 |
| B-AT-17 | Install fresh | từ artifact trên DB rỗng, đúng thứ tự migration, re-run an toàn | G5 |
| B-AT-18 | Upgrade historical | bản sao DB, migration source/checksum đúng, invariants trước/sau đạt | G5 |
| B-AT-19 | Backup/restore | restore thực tế và đối soát, RPO/RTO ghi nhận | G5 |
| B-AT-20 | Staging neutrality | không gửi hóa đơn/tin/thanh toán/webhook thật | G5 |
| B-AT-21 | Rollback/forward | thử trước/sau write, không restore đè dữ liệu mới | G5 |
| B-AT-22 | Trust failure | FAIL/BLOCKED/UNKNOWN/SKIPPED bắt buộc không deploy | G5 |
| B-AT-23 | Performance | cùng máy/dataset, đạt ngân sách đã chốt trước test | G5 |
| B-AT-24 | Decommission | generic bootstrap/lifecycle cũ được loại sau parity, caller = 0 | G6 |
| B-AT-25 | Release / portability | artifact, lock, provenance, Open-Setup handoff, docs, version đúng | G6 |

## 8. Scoreboard và ngân sách Lean

Tái sử dụng Trust Foundation Scoreboard, UAR Scoreboard và DX scoreboard. Chỉ bổ sung view UAR-05B, không tạo hệ thống tính điểm thứ hai. Điểm chỉ tính ca có evidence VERIFIED theo quy tắc hiện hữu; không lấy điểm trung bình làm điều kiện thay thế hard gate.

| Chỉ số | Baseline | Đích / nguyên tắc |
|---|---|---|
| Generic core vendored/forked | đo B0 | 0 |
| Generic bootstrap/lifecycle implementation trong app | đo LOC + inventory B0 | 0 implementation trùng; entrypoint generic mục tiêu ≤30 LOC, domain extensions không tính nhưng phải phân loại |
| Platform dependency runtime instance | đo dependency graph | 1 phiên bản tương thích trong mỗi app instance |
| Internal/deprecated subpath imports | đo B0 | 0 import mới; giảm dần theo public API plan, không ép phá luật "không phá app đang chạy" của lõi ([K-1, open-silk KERNEL.md](https://github.com/hoanganh8389/open-silk/blob/main/docs/KERNEL.md)) |
| Accounting parity drift | đo B0 | 0 |
| New regression / critical failure | đo B0 | 0 mới / 0 critical |
| Duplicate posting / data loss / tenant leak | đo B0 | 0 |
| Migration and restore | đo B0 | 100% ca bắt buộc PASS |
| Startup / p95 / RSS | đo B0 | ngân sách đề xuất: không tăng >10% so baseline trên cùng điều kiện; owner chốt trước test, không nới sau khi fail |
| Evidence for required checks | đo B0 | 100% ca bắt buộc có evidence, UNKNOWN=0 |

Ngân sách 10% là đề xuất, chưa phải SLA đã duyệt. Nếu có chi phí mới do tính năng Trust cần thiết, phải có đo đạc, giải thích và quyết định owner; không cắt bảo mật để đạt LOC/performance. Không dùng tỷ lệ "90% công việc đã hoàn thành" như số đo kỹ thuật khi chưa có bằng chứng.

## 9. Tổ chức PR và phân công

| PR/work package | Repo | Phạm vi | Điều kiện |
|---|---|---|---|
| PR-B0 | open-ketoan | baseline + boundary inventory + claims | bắt đầu ngay |
| PR-B1a | open-ketoan | Zod/Kysely/platform 0.8, runtime cũ | G0, artifact tương thích |
| PR-B1b | open-ketoan | local package naming, legacy hook ownership | G0; phối hợp LOI-0.8, không đụng migration lịch sử tùy tiện |
| PR-B2-* | open-silk | phần gap generic còn thiếu; test-first | claims UAR-01…04 hiện có, không trùng lane |
| PR-B3 | open-ketoan | dual entrypoint + manifest/module declarations | G1; prototype preview, G2 trước release candidate |
| PR-B4 | open-ketoan + evidence | parity + failure injection | G3 |
| PR-B5 | open-ketoan / open-silk theo owner | rehearsal, Trust evidence, recovery runbook | G4 |
| PR-B6 | open-ketoan | default switch, sau đó remove old runtime | G5, approvals |

Lane R phát hành theo release plan hiện có; lane T phụ trách data/contracts/migration tương ứng phạm vi CLAIMS; lane I kiểm chứng độc lập; maintainer Open-Kế Toán sở hữu code app. Thủy/chuyên gia nghiệp vụ được đề xuất xác nhận fixture và kết quả kế toán (phân công chính thức do owner duyệt). AI coding agent đọc AGENTS.md, CANON, CLAIMS/LANES từng repo trước khi sửa. Không commit trực tiếp main nếu quy trình repo không cho phép.

Critical path: **B0 → B1 → B3 → B4 → B5 → B6**, B2 song song từ B0; G2 trước RC/cutover. Theo tài liệu UAR, UAR-05A Open-Cake phải đạt parity trước UAR-05B release. Không ấn định ngày production khi chưa qua gate.

## 10. Evidence, release và rollback decision

Đường dẫn đề xuất trong repo app (điều chỉnh theo convention hiện hữu, không tạo thư mục nếu đã có nơi tương đương):

```text
docs/phases/UAR-05B-OPEN-KETOAN-RUNTIME-DECOUPLING/
  README.md                    # đặc tả / liên kết canonical
  CHECKLIST.md                 # G0…G6, owner, trạng thái
  BOUNDARY-INVENTORY.md
  MIGRATION-SOURCE-MAP.md
  RUNBOOK-CUTOVER-RECOVERY.md
  evidence/                    # chỉ log/report đã redact, không dump DB
```

Mỗi lượt test ghi: test ID, UTC timestamp, commit SHA app/core, release tag, package/image digest, DB fixture ID, profile, command thực chạy, exit code, expected/actual, status, evidence path, verifier, related issue. Không đánh dấu VERIFIED bằng cách chỉ đọc code. Nếu CI GitHub còn bị khóa, có thể dùng self-hosted/independent runner được duyệt; log cục bộ ghi `LOCAL / NOT CI`, không giả mạo CI PASS.

Lệnh baseline app đã tồn tại: `npm run build`, `npm run typecheck`, `npm test`. Các lệnh runner/Trust/CLI khác phải đọc từ release và AGENTS.md; không giả định tên script chưa tồn tại. Dùng test suite SelfCheck và `assertLedgerInvariants` hiện hữu; không viết lại oracle kế toán ở lõi. Lệnh thực tế và kết quả được ghi evidence.

Quyết định release chỉ có GO khi mọi hard gate PASS, sign-off đủ và artifact khớp. NO-GO khi migration/restore chưa thử, parity không đạt, quyền lỏng, worker gap, hoặc evidence bắt buộc thiếu. Sau cutover, trigger rollback/roll-forward ngay khi có ledger drift, duplicate posting, loss, isolation failure hoặc critical readiness failure; ngưỡng vận hành khác do owner chốt trước.

## 11. Definition of Done

- [ ] G0 — baseline đã đo, inventory rõ owner, không còn critical failure chưa xử lý.
- [ ] G1 — LOI-0.8 hoàn thành trên runtime cũ, package/dependency compatibility đạt.
- [ ] G2 — UAR capability/release gate liên quan và UAR-05A đạt theo critical path; không còn blocker P0.
- [ ] G3 — entrypoint UAR, manifest/lock và module registrations chạy trên artifact độc lập.
- [ ] G4 — AT-27 và B-AT liên quan VERIFIED; accounting parity, security, worker tests đều đạt.
- [ ] G5 — AT-28, fresh/upgrade, restore và recovery rehearsal VERIFIED; DB thật sao/được duyệt đã đối soát.
- [ ] G6 — release approval, cutover và decommission có evidence; không còn generic runtime trùng; artifact rollback còn truy cập được.
- [ ] Accounting Kernel vẫn là nơi duy nhất ghi sổ cái; mọi domain rules và lịch sử được giữ nguyên.
- [ ] App API/MCP, UI hiện hữu và integration contract không bị phá; release notes giải thích mọi thay đổi được duyệt.
- [ ] Trust Engine có regression assets cho các lỗi phát hiện; Open-Setup nhận handoff.

Chỉ được ghi phase DONE khi toàn bộ gate bắt buộc thuộc phạm vi phát hành đạt. Nếu chưa có phê duyệt production, ghi rõ `RC VERIFIED / PRODUCTION NOT APPROVED`, không đánh đồng với production cutover.

## 12. Yêu cầu cho AI coding agent khi nhận tài liệu

1. Đọc canonical docs/ADR/AGENTS/CLAIMS, so lại branch head và tình trạng UAR hiện tại. Báo rõ phần đã xong, đang làm, blocker; không thực hiện lại hạng mục đã merge.
2. Bắt đầu PR-B0; trình inventory file:symbol, owner, replacement, baseline và test matrix trước khi sửa runtime.
3. Tách PR LOI-0.8 ra khỏi PR UAR. Phát hiện capability generic thiếu thì tạo issue/PR đúng lane OpenSilk, không bù bằng code riêng trong app.
4. Viết regression test trước khi sửa lỗi; ghi evidence và cập nhật checklist mỗi PR. Không thay đổi test expectation để che regression.
5. Mọi migration mới phải theo quy trình CLAIMS, immutable history và approval của owner; không tự chạy lệnh ghi production, không tự deploy hoặc xóa dữ liệu.
6. Báo cáo mỗi PR: mục tiêu, file đổi, dependency/contract impact, DB impact, test thực chạy, kết quả, risk, rollback, gate tiếp theo. Không dùng % hoàn thành tự ước lượng làm kết luận.

**Câu hỏi kiểm soát mỗi PR:** phần code này là năng lực chung của framework hay nghiệp vụ đặc thù kế toán? Nếu là năng lực chung, OpenSilk đã có chưa? Nếu đã có thì dùng lại. Nếu thiếu, cải tiến đúng owner. Nếu là nghiệp vụ, giữ ở app. Nếu không chứng minh được continuity và trust, không merge/cutover theo gate.

## 13. Nguồn tham chiếu và quyết định cần xác nhận

Nguồn đọc trực tiếp trên GitHub ngày 05/12/2026 (nhánh main có thể thay đổi):

- [OpenSilk — UAR index](https://github.com/hoanganh8389/open-silk/blob/main/docs/uar/README.md)
- [ADR-0012 — Universal App Runner](https://github.com/hoanganh8389/open-silk/blob/main/docs/adr/ADR-0012-universal-app-runner.md)
- [UAR compatibility](https://github.com/hoanganh8389/open-silk/blob/main/docs/uar/30-TUONG-THICH-CHUYEN-DOI.md)
- [UAR phase/lane plan](https://github.com/hoanganh8389/open-silk/blob/main/docs/uar/40-KE-HOACH-PHASE-LANE.md)
- [UAR acceptance](https://github.com/hoanganh8389/open-silk/blob/main/docs/uar/50-NGHIEM-THU.md)
- [Server implementation](https://github.com/hoanganh8389/open-silk/tree/main/packages/server)
- [PHASE-004 core độc lập](https://github.com/hoanganh8389/open-silk/tree/main/docs/phases/PHASE-004-CORE-DOC-LAP)
- [PHASE-005 khung ứng dụng khai báo](https://github.com/hoanganh8389/open-silk/tree/main/docs/phases/PHASE-005-KHUNG-UNG-DUNG-KHAI-BAO)
- [Open-Kế Toán API dependencies](https://github.com/hoanganh8389/open-ketoan/blob/main/apps/api/package.json)
- [API main](https://github.com/hoanganh8389/open-ketoan/blob/main/apps/api/src/main.ts), [app assembly](https://github.com/hoanganh8389/open-ketoan/blob/main/apps/api/src/app.ts), [module lifecycle](https://github.com/hoanganh8389/open-ketoan/blob/main/apps/api/src/core/module-lifecycle.ts)
- [App manifest](https://github.com/hoanganh8389/open-ketoan/blob/main/bizcity.app.json), [Accounting Kernel package](https://github.com/hoanganh8389/open-ketoan/blob/main/packages/kernel/package.json)

Các quyết định đề xuất cần owner xác nhận trước thực thi tương ứng: tên gói domain sau đổi tên; người giữ lane; ngân sách performance và RPO/RTO; fixture nghiệp vụ item thứ sáu; quyền truy cập bản sao DB; cửa sổ canary/cutover và rollback. Không cần chờ các quyết định production này để bắt đầu B0 và chuẩn bị LOI-0.8.

Giới hạn tài liệu: rà soát mã nguồn và đặc tả, chưa thực thi code, chưa xác minh CI/release deploy hiện hành, chưa có DB thật. Không có thay đổi nào được ghi lên repo từ việc lập tài liệu này.

---

**Kết luận:** Open-Kế Toán phải trở thành một ứng dụng nghiệp vụ chuyên sâu trên OpenSilk, không phải một framework thứ hai. Một lõi vận hành chung, nhiều ứng dụng độc lập; nghiệp vụ và dữ liệu xuyên suốt, kiểm chứng được, nâng cấp được.
