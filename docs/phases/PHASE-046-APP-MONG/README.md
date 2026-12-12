# PHASE-046 — App mỏng: phân loại hạ tầng còn nằm trong open-ketoan
<!-- [2026-12-06 10:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — W0: bảng phân loại N/L/C/T/G trên API, web, gói, selfcheck, scripts; thứ tự đợt, cổng, điểm chặn. Chủ dự án: "làm phase app mỏng: phân loại kỹ khoảng 25% mã hạ tầng còn nằm trong open-ketoan" -->
<!-- [2026-12-06 10:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — W0 xong; Q046-1…4 đã chốt -->
<!-- [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — tiến độ 07/12, đợt 0 đo lại, lộ trình tiếp app mỏng + tách UAR -->
> © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity — kiến trúc Bizcity Core Framework.
> **Việc lộ trình:** —
> **Checklist công bố:** —
> **Phân hệ:** he-thong · tong-hop
> **Trạng thái:** 🟡 W0 xong (06/12, #992); Q046-1…4 đã chốt. **Đợt 0 xong** (S046-2, #1061 vào `dev` 07/12). Dòng app bỏ được tới nay: **287** / ~63,2k dòng không phải nghiệp vụ (S046-2 đợt 0 xong 07/12, #1061). Xem [§Tiến độ · lộ trình tiếp](#tiến-độ--lộ-trình-tiếp).
> **Nền:** open-ketoan `dev` ≈ `0ba4952` / `a1130df` (đo 06/12) · open-silk `0.8.0-beta.7` (`0983fde`) · [PHASE-045](../PHASE-045-UAR-05B-TACH-RUNTIME/README.md) (UAR) · [BOUNDARY-INVENTORY](../PHASE-045-UAR-05B-TACH-RUNTIME/BOUNDARY-INVENTORY.md)
> **Phụ thuộc:** PHASE-045 B6 (đợt 1) · open-silk lane R nhận phần C (đợt 3) · cổng nghiệm thu NT-UAR-2 và NT-UAR-4 của chủ dự án
> **Người làm chính:** lane R open-silk (Johnny Chu - Chu Hoàng Anh)

| Tệp | Một câu |
|---|---|
| [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) | việc `S046-*` theo đợt 0…4, câu hỏi `Q046-*`, nhật ký |
| [PHAN-LOAI-API](PHAN-LOAI-API.md) | `apps/api/src` hạ tầng 16 520 dòng: từng tệp, nhóm, bản tương đương ở lõi |
| [PHAN-LOAI-WEB](PHAN-LOAI-WEB.md) | `apps/web/src` + `packages/ui-kit` 40 791 dòng |
| [PHAN-LOAI-GOI](PHAN-LOAI-GOI.md) | `packages/*`, `tests/conformance`, `scripts`, `tools`, `docker` 58 804 dòng |
| [KE-HOACH-TACH-C-API](KE-HOACH-TACH-C-API.md) | nhóm C phía API 4 666 dòng: 13 khối, điểm cắt đi lõi / ở lại app, năm lượt A–E (S046-12…16) <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — thêm kế hoạch tách C phía API --> |
| [DANH-GIA-2026-12-13](DANH-GIA-2026-12-13.md) | đánh giá tiến độ app mỏng và việc tiếp theo (đo 13/12) <!-- [2026-12-13 12:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — thêm dòng đánh giá --> |

## Đề bài

Chủ dự án (06/12): "làm phase 'app mỏng': phân loại kỹ khoảng 25% mã hạ tầng còn nằm trong open-ketoan". Mục tiêu: open-ketoan chỉ giữ nghiệp vụ kế toán cộng một lớp keo mỏng nối với open-silk. Phase này **chỉ đo và xếp thứ tự**. Mỗi đợt sửa mã đi bằng claim riêng (R-FLOW).

## Năm nhóm

| Nhóm | Nghĩa | Việc phải làm |
|---|---|---|
| **N** | nghiệp vụ kế toán | giữ ở app |
| **L** | lõi đã có bản tương đương | xoá bản ở app, dùng lõi |
| **C** | hạ tầng chung, lõi chưa có | chuyển lên open-silk (claim ở open-silk trước), app xoá sau |
| **T** | trộn chung và kế toán | tách đôi: phần chung đi C hoặc L, phần kế toán ở lại |
| **G** | keo nối app ↔ lõi | giữ ở app, giữ mỏng |

## Tổng số đo (06/12)

Đếm bằng `git ls-files | wc -l`, gồm cả test, fixture và dữ liệu như `baseline.json`. Ba agent chỉ đọc đã phân loại theo từng tệp. Lane R kiểm tận nơi các nhận định nhóm L chính (xem §Đã kiểm).

| Khu | Dòng | N | L | L? | C | T | G |
|---|---|---|---|---|---|---|---|
| API (`apps/api/src`, phần hạ tầng) | 16 520 | 3 798 | 2 440 | — | 4 666 | 4 633 | 983 |
| Web (`apps/web/src` + `packages/ui-kit`) | 40 791 | 15 809 | 246 | 2 664 | 13 540 | 6 939 | 1 593 |
| Gói + selfcheck + scripts + docker | 58 804 | 33 293 | 447 | — | 8 474 | 7 642 | 8 948 |
| **Cộng** | **116 115** | **52 900** | **3 133** | **2 664** | **26 680** | **19 214** | **11 524** |

*L? = lõi có bản tương đương nhưng phải đổi API server trước. G của gói gồm `baseline.json` 6 038 dòng: đây là sổ nợ dữ liệu, không phải mã.*

Đọc số:

- **Phần không phải nghiệp vụ trong vùng đã quét: 63 215 dòng.** Bỏ `baseline.json` thì còn khoảng 57 200 dòng. Con số này lớn hơn mức "25%" ước ban đầu, vì lần ước trước không tính test, fixture và scripts.
- **App tự bỏ được mà không chờ lõi: 3 133 dòng L, cộng 314 dòng mã chết ở web.** Thêm 2 664 dòng L? khi API server đã đổi sang action của lõi.
- **Phần lớn là C: 26 680 dòng.** App chỉ mỏng đi thật sự khi open-silk nhận phần này. Mỗi khối C là một việc ở lõi, có claim ở open-silk; app xoá bản của mình sau khi lõi phát hành.
- **T: 19 214 dòng** phải tách đôi trước khi chuyển. Đây là phần tốn công nhất.
- **Kernel (20 102 dòng) gần như toàn N.** Chỉ có `numbering.ts` là bản trùng lõi.

## Thứ tự đợt

| Đợt | Nội dung | Dòng app bỏ (ước) | Chờ ai | Cổng thêm |
|---|---|---|---|---|
| **0** | Xoá mã chết web (`ExcelImport`, `ChonNhieuTaiKhoan`, 258 dòng). Thay bản L: `numbering.ts` → `defaultNumberer`. *(Đo lại 07/12: `BlockedHint` giữ — chuẩn R-BLOCK-2; `PhienBanLoi` dời 3e, `money.check` + diag `events`/`evidence` dời 3a, codemod shim thành Q046-5 — [nhật ký](40-MASTER-CHECKLIST.md#nhật-ký).)* | ~0,28k | không ai (v0.3.0 đã phát hành) | selfcheck `--strict`, typecheck, test |
| **1** | Gắn với **PHASE-045 B6**. Xoá `main.ts`, `core/observability.ts`, `system/metrics.routes.ts` (chuyển collector sang `registerCollector`), `module.actions`, `db/migrate`. Thêm khoảng 438 dòng khi phân hệ thành ModuleDef | ~0,4k (+0,4k) | PHASE-045: V4 CORS, trường health, B4, B5 | B4 đối soát P01–P12 = 0 lệch; **NT-UAR-1, NT-UAR-2** |
| **2** | Chuyển bề mặt action sang lõi: `access` + `auth` → `USER_ADMIN_ACTIONS` / `ROLE_ACTIONS` / `AUTH_ACTIONS` (~1,1k, đang chạy song song logic bảo mật); `notify`, `settings-values`, `settings-overview`. Web L? sau đó: `ThongBao`, `ConfigCenter`, `TraMa`, `NhapExcelWizard`, `KpiCards` | ~2,1k + 2,7k web | lõi: module bắt buộc cho `MODULE_ACTIONS`, action api-keys, trường health của app | đổi đường route **một lần**, không gắn song song; bí danh mã action cũ (bằng chứng, idempotency, tên công cụ MCP) |
| **3** | Lõi nhận phần C, mỗi khối một claim ở open-silk: (a) khung selfcheck thành gói `packages/conformance`, app giữ check N làm plugin; (b) `@bizcity/cli`, app chỉ đăng ký lệnh kế toán; (c) bộ triển khai (`cai-nhanh`, `cap-nhat`, sao lưu, giám sát) vào `templates/`, app thêm móc "Nợ = Có"; (d) devtools (proxy Tempo/Loki/Prometheus), site provisioning `/_sites/v1/*`; (e) gói UI cho web (DataGrid, ReportPanel, filters, PageHeader, khung app) qua `@bizcity/web-shell`; (f) công cụ quy trình (CLAIMS, bảng việc, R-SIG) → tools lõi hoặc open-hub; công cụ đo tiết kiệm → opensilk-benchmarks | đến ~26k | open-silk lane R; chủ dự án chốt Q046-1…4 | mỗi khối: lõi phát hành trước, app nâng gói rồi xoá; **NT-UAR-4** (nâng lõi 0 tệp nghiệp vụ) |
| **4** | Tách T (system.routes, policy, doc-refs, connections, signature.routes, rulepack engine, selfcheck runner, sao lưu…). Phân hệ thành ModuleDef. Đảo chủ 26 bảng nền (§Điểm chặn 1) | đến ~19k | đợt 2–3 | đối soát kế toán trước/sau = 0 lệch (**NT-UAR-3**) |

Mỗi đợt đều phải qua các cổng chung: selfcheck `--strict`, typecheck, toàn bộ test PostgreSQL, và báo lại bảng số đo (S046-11).

## Điểm chặn

1. **Bảng nền do app sở hữu.**
   - Kiểm tận nơi: cả **26 bảng** trong migration lõi `0001_platform_nen_tang.sql` (users, tenants, api_keys, tenant_roles, user_role_assignments, business_documents, document_*, event_outbox, notifications, setting_values, policy_registry, mcp_confirm_tokens, app_installations, tenant_modules…) đều đã được migration cũ của app tạo ra (0001…0158).
   - Hiện trạng đã được xử lý có chủ ý: `CORE_COVERED_BY_KETOAN` trong `packages/ketoan-legacy/src/migrate-hooks.ts` ghi nhận lõi 0001–0004 là "đã có", còn 0005–0011 và 0014 hoãn tới khi "open-ketoan lên lõi qua R-FLOW".
   - Hệ quả: app **chưa bỏ được** migration cũ của mình. Trên CSDL kế toán cũng chưa dùng được trục chứng từ, danh mục, việc có hạn hay sổ nhận đồng bộ của lõi. Đảo chủ phải làm ở đợt 4, có diễn tập trên bản sao CSDL.
2. **Trùng đường route và mã action.**
   - Lõi và app gắn cùng đường (`/auth/login`, `/users`, `/api/v1/notifications`, settings). Chỉ đổi được một lần, không chạy song song.
   - Mã action đổi tên (`core.notification.*` → `core.notify.*`) làm vỡ bằng chứng, idempotency và tên công cụ MCP nếu không có bí danh.
3. **Web chưa dùng `@bizcity/web-shell`.**
   - Hai bên làm khác cách: web-shell gọi action-id và chỉ nhận peer React (ADR-0005); app dùng REST, react-query, react-router, lucide, xlsx/exceljs.
   - Giao diện cũng khác: `.btn`/`.modal` với hơn 5k dòng CSS, so với token `bz-*` và `t()` vi/en của lõi.
   - Chủ dự án đã chốt (Q046-1): lõi mở gói UI mới nhận peer react-query / react-router.
4. **Trùng tên gói `@bizcity/*`.**
   - App dùng scope của lõi cho `ui-kit`, `cli`, `kernel`, `vn-rulepacks`, nên sẽ va tên khi lõi phát hành `@bizcity/cli` hoặc gói UI (Q046-2 đã chốt: đổi sang `@ketoan/*`).
   - Công cụ lõi `ma-tran-app`, `be-mat`, `api-surface` quét `@ketoan/contracts`, nên đổi tên gói phải đổi cả hai phía.
5. **Selfcheck hứa chạy bằng node trần.**
   - CI lane selfcheck và `api.Dockerfile` dòng 44 chạy không cần `npm install`. Chuyển khung vào gói lõi thì phải cài trước (Q046-3 đã chốt: chấp nhận, giữ vỏ node trần).
6. **Máy chủ thật gọi scripts theo đường cũ.**
   - `cap-nhat.sh` (cron aaPanel qua `scripts/loi/dung-lai-theo-yeu-cau.sh`), `cap-nhat-cpanel.sh`, `cai-nhanh.sh`, `sao-luu.sh`; `readiness.tsx` và `fault-catalog.ts` nhắc đường dẫn.
   - Chuyển đi thì phải để lại vỏ gọi ở đường cũ ít nhất một bản phát hành.
7. **Lõi còn chữ kế toán, trái luật lõi:**
   - `db/site-backup.ts` kiểm `ledger_entries`;
   - `tools/dien-tap/do-bat-bien.mjs --ho-so open-ketoan`;
   - `tools/kiem-luoc-do.mjs` mặc định open-ketoan;
   - web-shell `AccountingApplicability`;
   - module-sdk slot `ledger.drilldown.source`;
   - MCP `mode:'accounting'` ở app khi chuyển `mcp.routes`.

   Dọn ở cùng claim chuyển khối tương ứng.
8. **Claim đang mở đụng vùng quét:**
   - S040-30 (`baseline.json`, `cham-pr.*`, `nhan-viec.mjs`);
   - S020-25 (kernel conformance);
   - NT-BH-079 (`phieu-hang`);
   - NT-BH-045/046/047 (`tradeDocs`);
   - NT-DM-021 (`nhapExcel`);
   - UIF-CANON;
   - AN-DANH-CSDL.

   Đợt nào đụng các tệp này phải chờ claim nhả.

## Đã kiểm (lane R, 06/12)

| Nhận định | Cách kiểm | Kết quả |
|---|---|---|
| `kernel/.../numbering.ts` trùng lõi | đọc hai tệp | ✅ cùng câu upsert `document_sequences`, cùng `KEY_RE`; lõi có dấu "chép đúng". ~~Lõi không kiểm khoảng năm~~ — sửa 07/12: `defaultNumberer` của lõi (beta.7) **có** kiểm năm 2000–2100, thay thẳng được |
| "9 bảng cùng tạo ở lõi 0001 và app" | grep `CREATE TABLE` cả hai dãy | ⚠️ sửa thành **26/26 bảng**; đã được `CORE_COVERED_BY_KETOAN` xử lý (điểm chặn 1) |
| app web chưa phụ thuộc `@bizcity/web-shell` | `apps/web/package.json` | ✅ (agent web) |

Các nhận định còn lại trong ba bảng đo là số của agent, **chưa kiểm tận nơi**. Mỗi claim đợt sau phải kiểm lại phần mình đụng trước khi sửa.

## Tiến độ · lộ trình tiếp
<!-- [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — bảng tiến độ chung app mỏng + tách UAR (chủ dự án 07/12: "update tiến độ, roadmap, checklist và dự kiến tiếp theo") -->

Đo ngày 07/12 trên open-ketoan `dev` `871c9978`, open-silk `main` `ceb71e9`. App mỏng (PHASE-046) và tách UAR (PHASE-045) là một con đường: đợt 1 của app mỏng **là** B6 của UAR.

**Đã có:**

- Bảng phân loại N/L/C/T/G (W0); bốn câu Q046 đã chốt.
- Đường UAR chạy song song: `main-uar.ts`, `start:uar` (#974); sửa số dư đầu kỳ thành lệnh bảo trì (S045-12); móc migration hai nhãn (S045-16).
- Lõi: V4 CORS preflight đã merge (open-silk #465, chưa phát hành); `@bizcity/cli` của lõi đã phát hành trong 0.8.0-beta.10 (phía lõi của đợt 3b xong).
- open-ketoan `v0.3.0` phát hành 07/12 (đường cũ vẫn mặc định).

**Còn thiếu (theo cổng):**

| Cổng | Hiện trạng 07/12 |
|---|---|
| NT-UAR-1 — 100% lối khởi động qua UAR | ❌ 0/4 (`docker/api-entrypoint.sh`, `npm start`, `npm run dev`, `scripts/kiem-nang-cap.sh` còn `main.ts`) |
| NT-UAR-2 — manifest + lock, bỏ runtime cũ | 🟡 manifest có; chưa có khối `runner`, `bizcity.lock.json`; `main.ts` còn |
| NT-UAR-3 — đối soát 0 lệch | ❌ chờ bản sao CSDL ẩn danh + fixture số dư (S045-4) |
| NT-UAR-4 — nâng lõi 0 tệp nghiệp vụ | 🟡 beta.7 → beta.11 (#1074) chạm 12 `package.json`, 0 tệp mã; open-ketoan đã theo kịp lõi mới nhất |
| NT-UAR-5 — gói phát hành độc lập | ❌ `v0.3.0` chỉ có `evidence.txt`, `SCOREBOARD.md`, `SHA256SUMS` |
| App mỏng — dòng đã bỏ | 287 (đợt 0); còn **67 960** dòng không phải nghiệp vụ theo script S046-11 (mốc 08/12) |

**Lộ trình tiếp (thứ tự đề xuất):**

| # | Việc | Repo | Mở khoá |
|---|---|---|---|
| 1 | ✅ S046-2 đợt 0 (#1061) | open-ketoan | 287 dòng đầu tiên |
| 2 | ✅ open-silk 0.8.0-beta.11 đã phát hành (open-silk #480) → ✅ S045-19 (#1074) nâng open-ketoan beta.7 → beta.11, đếm tệp nghiệp vụ bị chạm | open-silk → open-ketoan | V4 cho UAR; số đo NT-UAR-4 |
| 3 | ✅ S046-11 script đo N/L/C/T/G (#1079) <!-- [2026-12-08 05:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11 xong --> | open-ketoan | mốc đo 67 960 / 120 443; chạy lại sau mỗi đợt |
| 4 | S045-11 phần cuối: khối `runner` + `bizcity.lock.json`; trường health `bookMode` / `envLabel` / `bugReportUrl` (lõi nhận qua claim open-silk) | open-silk + open-ketoan | NT-UAR-2; điều kiện B6 |
| 5 | S045-17 module / kernel khai `@bizcity/*` là `peerDependencies` + cổng đếm tệp nghiệp vụ = 0 | open-ketoan | NT-UAR-4 đạt hẳn — ✅ #1127 (dev 76b8930f) <!-- [2026-12-08 11:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — bước 5 xong --> |
| 6 | 🟡 Đổi gói app sang `@ketoan/*` (Q045-1, Q046-2): bốn gói ở S046-17, `mua-hang-domain` ở S045-7 <!-- [2026-12-08 11:48 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — bước 6 giữ chỗ S046-17 --> | open-ketoan | đợt 3b (dùng CLI lõi), tránh va tên |
| 7 | ✅ S046-4: lõi thêm module bắt buộc cho `MODULE_ACTIONS`, action api-keys, bí danh mã action (open-silk #514, #519, #525) <!-- [2026-12-08 09:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-4 lõi xong (open-silk #514, #519, #525) --> | open-silk | đợt 2 (~2,1k API + 2,7k web) |
| 8 | B4 đối soát P01–P12, B5 diễn tập trên bản sao CSDL (chờ S045-4, AN-DANH-CSDL) → rc có UAR mặc định → B6 + S046-3 xoá runtime cũ | open-ketoan | NT-UAR-1, -2, -3; đợt 1 |
| 9 | S045-18 gói phát hành độc lập theo khuôn UAR-AT-33 | open-ketoan | NT-UAR-5 |
| 10 | Đợt 3 (C, ~26,7k) rồi đợt 4 (T, ~19,2k) — mỗi khối một claim ở open-silk trước | open-silk → open-ketoan | phần lớn độ mỏng |

