# PHASE-046 — App mỏng: phân loại hạ tầng còn nằm trong open-ketoan
<!-- [2026-12-06 10:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — W0: bảng phân loại N/L/C/T/G trên API, web, gói, selfcheck, scripts; thứ tự đợt, cổng, điểm chặn. Chủ dự án: "làm phase app mỏng: phân loại kỹ khoảng 25% mã hạ tầng còn nằm trong open-ketoan" -->
<!-- [2026-12-06 10:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — W0 xong; Q046-1…4 đã chốt -->
> © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity — kiến trúc Bizcity Core Framework.
> **Việc lộ trình:** —
> **Checklist công bố:** —
> **Phân hệ:** he-thong · tong-hop
> **Trạng thái:** ✅ **W0 xong (06/12, #992)**; Q046-1…4 chủ dự án đã chốt theo đề xuất ([checklist](40-MASTER-CHECKLIST.md#câu-hỏi-cho-chủ-dự-án)). Tài liệu phân loại vào `main`, **chưa sửa mã, chưa dời tệp**. Đợt 0 chỉ bắt đầu sau khi cắt `v0.3.0-rc.1` ([PHAT-HANH-0.3.0](../../ops/PHAT-HANH-0.3.0.md)): không dời tooling giữa lúc phát hành.
> **Nền:** open-ketoan `dev` ≈ `0ba4952` / `a1130df` (đo 06/12) · open-silk `0.8.0-beta.7` (`0983fde`) · [PHASE-045](../PHASE-045-UAR-05B-TACH-RUNTIME/README.md) (UAR) · [BOUNDARY-INVENTORY](../PHASE-045-UAR-05B-TACH-RUNTIME/BOUNDARY-INVENTORY.md)
> **Phụ thuộc:** PHASE-045 B6 (đợt 1) · open-silk lane R nhận phần C (đợt 3) · cổng nghiệm thu NT-UAR-2 và NT-UAR-4 của chủ dự án
> **Người làm chính:** lane R open-silk (Johnny Chu - Chu Hoàng Anh)

| Tệp | Một câu |
|---|---|
| [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) | việc `S046-*` theo đợt 0…4, câu hỏi `Q046-*`, nhật ký |
| [PHAN-LOAI-API](PHAN-LOAI-API.md) | `apps/api/src` hạ tầng 16 520 dòng: từng tệp, nhóm, bản tương đương ở lõi |
| [PHAN-LOAI-WEB](PHAN-LOAI-WEB.md) | `apps/web/src` + `packages/ui-kit` 40 791 dòng |
| [PHAN-LOAI-GOI](PHAN-LOAI-GOI.md) | `packages/*`, `tests/conformance`, `scripts`, `tools`, `docker` 58 804 dòng |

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
| **0** | Xoá mã chết web (`BlockedHint`, `ExcelImport`, `ChonNhieuTaiKhoan`, 314 dòng). Thay ngay bản L: `numbering.ts` → `defaultNumberer`; `PhienBanLoi` → `OpenSilkFooter`; `money.check` → `kiem-tien`; diag `events`/`evidence` → `system/diagnostics.ts` (sửa SC-DIAG-1 theo); codemod shim `core/*` → import thẳng `@bizcity/platform` | ~0,8k | không ai (sau rc.1) | SC-DIAG-1, SC-STD-5 chuyển nợ |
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
| `kernel/.../numbering.ts` trùng lõi | đọc hai tệp | ✅ cùng câu upsert `document_sequences`, cùng `KEY_RE`; lõi có dấu "chép đúng". Lõi không kiểm khoảng năm 2000–2100 như app: khi thay phải giữ phép kiểm này ở app hoặc đưa lên lõi |
| "9 bảng cùng tạo ở lõi 0001 và app" | grep `CREATE TABLE` cả hai dãy | ⚠️ sửa thành **26/26 bảng**; đã được `CORE_COVERED_BY_KETOAN` xử lý (điểm chặn 1) |
| app web chưa phụ thuộc `@bizcity/web-shell` | `apps/web/package.json` | ✅ (agent web) |

Các nhận định còn lại trong ba bảng đo là số của agent, **chưa kiểm tận nơi**. Mỗi claim đợt sau phải kiểm lại phần mình đụng trước khi sửa.
