# Bản công bố kiến trúc open-ketoan framework
<!-- [2026-10-30 12:50 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — bản công bố kiến trúc: 4 lớp hợp đồng, luật hạ tầng, checklist nhận việc. -->
<!-- [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration. -->
<!-- [2026-10-30 01:22 PM Johnny Chu - Chu Hoàng Anh] R-LICENSE — giấy phép GPL-2.0-or-later, chính sách nhãn hiệu BizCity. -->
<!-- [2026-10-30 01:36 PM Johnny Chu - Chu Hoàng Anh] AUDIT — thư mục phase PHASE-001…017, SC-PHASE-1. -->
<!-- [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn. -->
<!-- [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id. -->
<!-- [2026-10-30 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — MCP ghi: lập nháp, đề xuất huỷ, luôn chờ duyệt; ADR-0009 đề xuất. -->
<!-- [2026-10-30 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-008 — PITR: lưu WAL, sao lưu gốc, diễn tập khôi phục. -->
<!-- [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009). -->
<!-- [2026-10-30 09:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-007 — cô lập đơn vị bằng RLS. -->
<!-- [2026-11-21 08:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — §4 dòng "Nhiều site", §4.2 mô hình triển khai và luật nâng cấp (ADR-0036) -->

> **Phiên bản:** 1.1 · 2026-10-30
> **Thiết kế kiến trúc:** **Johnny Chu – Chu Hoàng Anh.** Quyền tác giả đối với kiến trúc open-ketoan framework (nền tảng lấy Accounting Core ổn định, module mở rộng) và bộ tài liệu này thuộc về tác giả, theo công bố của chủ dự án.
> **Giấy phép:** mã nguồn và tài liệu cấp phép GPL-2.0-or-later ([LICENSE](../LICENSE)); GPL không cấp quyền nhãn hiệu BizCity ([TRADEMARK.md](../TRADEMARK.md)).
>
> Đây là văn bản **công bố** cho cộng đồng: kiến trúc gồm những lớp nào, luật nào bắt buộc, việc nào thuộc giai đoạn nào. Mọi đóng góp (người hay AI) phải tuân theo. Luật chi tiết ở [00-CANON.md](00-CANON.md); quy trình đóng góp ở [CONTRIBUTING.md](../CONTRIBUTING.md).

## 0. Tuyên bố tối thượng

> **Mục tiêu: SQL minh bạch, Accounting Core ổn định, cộng đồng tự do vibe-code phần mở rộng mà không làm mất tính toàn vẹn của dữ liệu kế toán.**
>
> **Cộng đồng được tự do phát triển module, nhưng không được tự do thay đổi sự thật kế toán.**
>
> — Johnny Chu – Chu Hoàng Anh

Mọi luật, hợp đồng, check trong repo là cách thực thi câu trên:
- **mọi kênh:** giao diện, API, POS, WordPress, Bizcity Cell, Claude / ChatGPT qua MCP;
- **mọi module:** bán hàng, mua hàng, kho, thuế, nhân sự, sản xuất, dự án, CRM, trợ lý AI.

Tất cả chạm tiền qua **một luồng** và quy về ba lớp kiểm soát (§2). Module mở rộng được vô hạn. Lõi kế toán chỉ đổi theo quy trình Kernel (K0–K3), không bao giờ vì tiện cho một module.

## 1. Bảy nguyên tắc kiến trúc (khoá vào Standard)

Bảy nguyên tắc do Johnny Chu – Chu Hoàng Anh yêu cầu, khoá trong `bizcity-standard.json#principles`. Mỗi nguyên tắc **phải** có cách thực thi trong runtime hoặc CI (AP-7). Nguyên tắc chỉ có trên giấy là nợ.

| Mã | Nguyên tắc | Nghĩa | Thực thi bằng |
|---|---|---|---|
| **AP-1** | **Core owns accounting truth** | Chỉ Accounting Core được quyết định việc ghi sổ chính thức | một cửa ghi (STD-DOM-5): SC-KERNEL-1..3, SC-MOD-2; vai trò CSDL `ketoan_app` (DG-SEC-1); trigger sổ |
| **AP-2** | **Commands request, Events report** | Command (action) **yêu cầu** hành động, có thể bị từ chối; Event **phản ánh** việc đã xảy ra, không được dùng để ra lệnh ghi sổ | `defineAction` (lệnh, có quyền, idempotency); `bizcity_event@1` (sự kiện sau commit, R-OUTBOX); SC-EVT-1 |
| **AP-3** | **Contracts before code** | Module khai và tuân hợp đồng trước khi tích hợp | manifest `bizcity.module.json` (SC-CON-2); `defineAction` từ chối khai thiếu; `selfcheck --module` |
| **AP-4** | **Immutable posted history** | Không sửa âm thầm lịch sử hạch toán đã ghi; sửa sai bằng nghiệp vụ điều chỉnh hợp lệ (đảo + ghi mới) | trigger chỉ thêm (DG-DB-2); DG-LEDGER-3; bằng chứng chuỗi băm (DG-EVD-1) |
| **AP-5** | **Version everything** | Phiên bản schema, domain contract, chính sách kế toán, nguồn phát phải truy nguyên được | migration khoá checksum (SC-DATA-2); `bizcity_*@N`; sự việc có `version`; sự kiện có `version` + `source`; chính sách kế toán có phiên bản (STD-CMP-9 — **chưa đủ**) |
| **AP-6** | **Events are replayable, consumers are idempotent** | Có cơ chế phát lại sự kiện, xử lý trùng an toàn; không giả định broker bảo đảm exactly-once end-to-end | R-OUTBOX-3..7; consumer khoá `(consumer, event_id)`; SC-EVT-2, DG-EVT-1 — **có** từ 2026-10-30 (PHASE-006) |
| **AP-7** | **Compliance is enforced, not documented only** | Bất biến được kiểm trong runtime và CI, không chỉ viết trong tài liệu | ma trận tuân thủ tính tự động trên bảng điểm ([compliance-matrix.json](standard/compliance-matrix.json)); `assertLedgerInvariants` sau mọi tệp test; tự chẩn đoán chặn khoá kỳ |

<!-- [2026-11-05 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — §1.1 mười ba nguyên tắc ECP, mô hình nhất quán, bốn nhóm nền móng (ADR-0028) -->
### 1.1 Mười ba nguyên tắc Enterprise Continuity (ECP-01..13)

AP-1..AP-7 giữ **sự thật kế toán**; ECP-01..13 giữ **sự thật nghiệp vụ của doanh nghiệp** — định danh, lịch sử, phiên bản, quyền, đối chiếu, chỉ tiêu — qua mọi module. Danh sách và một câu mỗi nguyên tắc: [CANON §0.3](00-CANON.md); luật, lớp thi hành và hiện trạng: [R-ECP](rules/RULE-ENTERPRISE-CONTINUITY.md); quyết định: [ADR-0028](adr/ADR-0028-enterprise-continuity-nen-mong-doanh-nghiep.md).

- **ECP-13 — không thay đổi phá huỷ lịch sử nghiệp vụ đã được tham chiếu** — được bảo vệ đồng thời bằng ràng buộc / trigger CSDL, SDK, phân quyền và cổng kiểm chuẩn. Ẩn nút Xoá trên giao diện không tính là thi hành.
- **Sáu thao tác vòng đời** cho mọi dữ liệu gốc: CREATE · UPDATE · ARCHIVE · MERGE · REVERSE · DELETE (chỉ khi an toàn) — [standard/DU-LIEU-GOC.md](standard/DU-LIEU-GOC.md).
- **Mô hình nhất quán ba tầng** (bổ sung §3.2): **Strong** trong một giao dịch PostgreSQL (Nợ = Có, kiểm quyền, kỳ khoá); **Eventual** sau commit qua outbox, retry, idempotency (CRM, POS, HRM, báo cáo, hệ ngoài); **Reconciliation** — mỗi projection / đồng bộ có phép đối chiếu có mã và đường khắc phục.
- **Sáu năng lực lõi, Small Core – Strong Contracts** <!-- [2026-11-05 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — sáu lõi + LEAN --> — Identity & Master Data · Authorization & Context · Settings & Policies · Documents & Workflow · Events & Accounting · Continuity & Conformance; là thư viện, hợp đồng, capability trong Platform / Kernel, không phải sáu dịch vụ; bảy nguyên tắc tinh gọn LEAN-1..7 ([CANON §0.7–§0.8](00-CANON.md)).
- **Bốn nhóm nền móng, mười bảy trụ cột** — thống nhất doanh nghiệp · xử lý giao dịch · dữ liệu luôn đúng · cộng đồng mở rộng: [standard/NEN-MONG-DOANH-NGHIEP.md](standard/NEN-MONG-DOANH-NGHIEP.md).

## 2. Ba lớp kiểm soát: điều gì là đúng

| Lớp | Quy định | Hợp đồng | Bản máy đọc / thực thi | Ai được đổi |
|---|---|---|---|---|
| **Domain Contracts** | Một nghiệp vụ **được phép làm gì**, điều kiện thực hiện, những **bất biến** không được vi phạm (loại chứng từ, trạng thái, định khoản, đảo bút toán, kho, công nợ) | [`bizcity_domain@1`](contracts/BIZCITY-DOMAIN-v1.md) (STD-DOM-1..22) | trigger CSDL; DG-LEDGER-*, DG-EVENT-*; `assertLedgerInvariants` | nhóm Lõi, mức K3 + ADR |
| **Event Contracts** | **Sự kiện** nào được phát, **phiên bản**, cấu trúc **payload**, **nguồn phát**, **ý nghĩa nghiệp vụ**; gửi ít nhất một lần, consumer idempotent | [`bizcity_event@1`](contracts/BIZCITY-EVENT-v1.md) + [R-OUTBOX](rules/RULE-INFRASTRUCTURE.md) | `coreEvents` trong `bizcity-standard.json`; manifest `events.emits / subscribes`; SC-EVT-1 | thêm sự kiện: minor; đổi payload = `version` mới |
| **Compliance Contracts** | Yêu cầu tuân thủ **chế độ kế toán, chứng từ, sổ sách, chỉnh sửa, lưu trữ, kiểm toán** | [`bizcity_compliance@1`](contracts/BIZCITY-COMPLIANCE-v1.md) (STD-CMP-1..9) + ma trận pháp lý | [compliance-matrix.json](standard/compliance-matrix.json) → mục "Ma trận tuân thủ" trên bảng điểm; SC-CMP-1 | nới / bỏ yêu cầu: ADR + chủ dự án |

### 2.0 Ba đường vào: ai gọi Core bằng gì

Ba đường vào đều phải đi qua ba lớp kiểm soát ở trên.

| Đường vào | Nói gì | Hợp đồng | Công bố máy đọc ở | Kiểm bằng | Ai được đổi |
|---|---|---|---|---|---|
| **Capability Contract** (command) | Mỗi năng lực công bố: **input schema, output schema, quyền, tác dụng phụ, idempotency, loại bằng chứng trả về**, mã lỗi, chạy thử | [`bizcity_action@1`](contracts/BIZCITY-ACTION-v1.md) + [`bizcity_errors@1`](contracts/BIZCITY-ERRORS-v1.md) | `GET /api/v1/system/capabilities` (`actions[]`: `inputSchema`, `outputSchema`, `permission`, `sideEffects`, `idempotency`, `evidence`) | `defineAction` từ chối khai thiếu lúc nạp; `test/actions.test.ts`; SC-ERR-1 | thêm: minor; đổi phá vỡ: major |
| **MCP Tool Contract** | Công cụ cho AI: tên ổn định, mô tả cho LLM. Ghi sổ cần **quyền cụ thể + xem trước + người dùng xác nhận**, chờ duyệt khi cần | [`bizcity_mcp@1`](contracts/BIZCITY-MCP-v1.md) | `POST /mcp` → `tools/list` | `test/mcp.test.ts` (CONF-MCP-1, -3, -4) | thêm công cụ: minor; đổi input / output = công cụ mới |
| **Extension Contract** | Cộng đồng thêm module bán hàng, kho, thuế, CRM, trợ lý AI **mà không sửa ledger engine**: slot giao diện, hook, gọi action, nghe sự kiện | [`bizcity_extension@1`](contracts/BIZCITY-EXTENSION-v1.md) + [`bizcity_module@1`](contracts/BIZCITY-MODULE-v1.md) | manifest `bizcity.module.json`; `extensionPoints` | SC-MOD-1..3, SC-CON-2, SC-LAYER-2 | người phụ trách module |

```mermaid
flowchart LR
  subgraph Vao["Đường vào"]
    CAP["Capability (command)"] --- TOOL["MCP Tool (AI)"] --- EXT["Extension (module)"]
  end
  subgraph KS["Ba lớp kiểm soát"]
    DOM["Domain Contracts<br/>được làm gì · bất biến"]
    EVT["Event Contracts<br/>đã xảy ra gì · phiên bản · nguồn"]
    CMP["Compliance Contracts<br/>chế độ · chứng từ · lưu trữ · kiểm toán"]
  end
  CORE[("Accounting Core<br/>sổ cái chỉ thêm · SQL minh bạch")]
  Vao -->|"command"| DOM --> CORE
  CORE -->|"sau commit, qua outbox"| EVT --> Vao
  CMP -. "kiểm trong runtime + CI" .- DOM
  CMP -. "kiểm" .- EVT
```

### 2.1 Bộ công cụ kế toán chuẩn cho AI (MCP Tool Contract)

Tên dạng `<miền>.<thực thể>.<động từ>` (STD-MCP-1). Miền của Core kế toán là `accounting`.

| Công cụ | Làm gì | Quyền | Xác nhận / duyệt | Trạng thái |
|---|---|---|---|---|
| `accounting.balance.get` | Số dư tài khoản tại một ngày, đọc thẳng sổ (R-CACHE-2) | `reports:read` | không (đọc) | **có** |
| `accounting.report.trial_balance` · `accounting.cash.balances` · `accounting.debts.partner_balances` | Cân đối phát sinh, tiền, công nợ | `reports:read` | không | **có** |
| `accounting.document.create_draft` | Lập chứng từ nháp (bán, mua, thu, chi) → sự việc `pending` ở ACC14 (cả khi chế độ "Tự động"), kế toán duyệt mới vào sổ; xem trước = bút toán dựng thử | `documents:write` | **luôn** xem trước + xác nhận | **có** (PHASE-009) |
| `accounting.journal.post` | Đề xuất phiếu kế toán / thu / chi **nháp** → `pending`, 0 bút toán; tài khoản trên dòng chỉ là đề xuất, người có quyền xem, sửa rồi duyệt (`POST /api/v1/vouchers/:id/approve`, `ai: deny`) mới ghi qua eventStore; xem trước = bút toán dựng thử | `documents:write` + duyệt | **luôn** xác nhận; không AI tự duyệt (STD-MCP-6) | **có** (PHASE-009, Q009-1 a) <!-- [2026-10-30 10:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — journal.post có. --> |
| `accounting.entry.reverse` | Đề xuất huỷ / đảo một chứng từ đã ghi → "Chờ huỷ" chờ duyệt, sổ giữ nguyên; xem trước = bút toán sẽ đảo | `documents:write` + duyệt | **luôn** xác nhận + lý do; `destructiveHint` | **có** (PHASE-009) |

AI **không bao giờ**: duyệt chứng từ, khoá / mở kỳ, đổi cấu hình định khoản, xoá (STD-MCP-6).

## 3. Một lệnh ghi qua API công khai: Core làm gì

Mọi lệnh ghi đi cùng một trình tự, dù đến từ kênh hay module nào. Trình tự đó: kiểm quyền, nhận mã chứng từ, xác minh điều kiện ghi sổ, ghi trong một giao dịch, trả kết quả kèm bằng chứng.

| # | Bước | Đồng bộ? | Ở đâu | Lỗi chuẩn |
|---|---|---|---|---|
| 1 | Xác thực (phiên JWT, khoá API, khoá Cell / MCP) qua HTTPS | đồng bộ | `core/auth.ts` | `UNAUTHORIZED` |
| 2 | Quyền = quyền người dùng ∩ phạm vi khoá ∩ `expose.ai` (nếu AI); quyền theo trạng thái chứng từ, theo chủ chứng từ | đồng bộ | runtime action + handler | `FORBIDDEN` |
| 3 | Kiểm input bằng zod | đồng bộ | runtime | `VALIDATION_ERROR` |
| 4 | **Nhận mã chứng từ**: `docKey` + `version` (cửa nạp sổ), hoặc `Idempotency-Key` (action). Gửi lặp thì trả kết quả cũ | đồng bộ | cửa nạp sổ / `action_requests` | `CONFLICT`, `IDEMPOTENCY_CONFLICT` |
| 5 | **Xác minh điều kiện ghi sổ**: kỳ còn mở, danh mục có thật, cấu hình định khoản đủ, Nợ = Có, phiên bản hợp lệ | đồng bộ | Kernel | `PERIOD_LOCKED`, `POSTING_FAILED`, `UNBALANCED_ENTRY` |
| 6 | **Một giao dịch PostgreSQL**: chứng từ + bút toán + sổ phụ + bằng chứng (chuỗi băm) + outbox | đồng bộ | Kernel + Platform | rollback toàn bộ |
| 7 | Commit, rồi mới trả kết quả kèm **biên nhận bằng chứng** (`meta.receipt`) và `requestId` | đồng bộ | runtime | — |
| 8 | Gửi sự kiện từ outbox (Cell, webhook, NATS nếu bật) | **bất đồng bộ**, sau phản hồi | worker outbox (R-OUTBOX) | thử lại, dead-letter |

### 3.1 Mô hình 10 bước tham chiếu → open-ketoan

Mô hình "10 bước" (Client → Kong → Keycloak → handler → Redis → Prisma → PostgreSQL → response → NATS → trả về) hữu ích để **giới thiệu**. Nhưng nó **không phải một pipeline cứng**:
- Keycloak chủ yếu nằm ở luồng cấp token;
- Prometheus thu số đo độc lập;
- Redis có thể bỏ qua;
- NATS là việc bất đồng bộ sau commit.

| Bước tham chiếu | open-ketoan | Bắt buộc? | Ghi chú kỹ thuật |
|---|---|---|---|
| 1. Client gửi HTTPS kèm JWT | có | **có** | TLS ở proxy phía trước (DEPLOY D-8); không lộ token trong log (R-OBS) |
| 2. Kong: định tuyến, rate limit | nginx + giới hạn tần suất trong runtime | không | Kong chỉ khi có nhiều dịch vụ (P2). Kong không tự xác thực token nếu chưa cấu hình plugin |
| 3. Keycloak cấp JWT | đăng nhập sẵn có; `adapters/oidc` tuỳ chọn | không | API tự kiểm chữ ký JWT (JWKS khi dùng OIDC), không hỏi Keycloak mỗi yêu cầu |
| 4. Handler: zod, vai trò, đơn vị | runtime action | **có** | kiểm cả quyền theo đối tượng và theo trạng thái chứng từ |
| 5. Redis trước CSDL | đệm trong tiến trình; `adapters/redis` khi nhiều máy | không | chỉ cho danh mục / cấu hình, có huỷ đệm; **không** cho số dư (R-CACHE-1, -2) |
| 6. ORM gọi PostgreSQL | Kysely + SQL migration (không Prisma — ADR-0007) | **có** (PostgreSQL) | ORM không quyết định tính đúng kế toán: trigger + Domain Contract quyết định |
| 7. PostgreSQL giao dịch ACID | có | **có** | chứng từ, bút toán, sổ phụ, bằng chứng, outbox trong **một** giao dịch |
| 8. Dựng phản hồi | có | **có** | không trả "đã ghi sổ" trước khi commit (R-OUTBOX-2) |
| 9. Phát sự kiện NATS | outbox; `adapters/nats` khi nhiều consumer (P2) | không | dùng transactional outbox để không mất sự kiện |
| 10. Trả JSON | `{ ok, data, meta: { requestId, receipt } }` | **có** | sự kiện có thể xử lý xong sau khi đã trả phản hồi |

### 3.2 Nghiệp vụ nào đồng bộ, nghiệp vụ nào theo sự kiện

Nguyên tắc AP-2: ghi sổ là **lệnh đồng bộ** trong giao dịch ACID. Sự kiện chỉ dùng cho việc **được phép trễ** và **không quyết định** sự thật kế toán.

| Nghiệp vụ | Cơ chế | Vì sao | Ở open-ketoan |
|---|---|---|---|
| Ghi sổ kế toán | Giao dịch ACID | Phải nhất quán tức thời | cửa nạp sổ + `ledgerService` trong một giao dịch |
| Cân đối Nợ / Có | Domain validation **+** ràng buộc CSDL | Không chấp nhận bút toán mất cân đối | `validateLines()` + trigger `assert_entry_balanced` (R-DB-18) |
| Khoá kỳ | Giao dịch + Period Lock | Không để ghi sổ trái quy tắc | kiểm khoá trong giao dịch ghi; chặn khoá khi sổ lệch (STD-CMP-4) |
| Điều chỉnh chứng từ | Command + chứng từ điều chỉnh | Giữ dấu vết, cơ sở pháp lý | phiên bản mới → đảo + ghi mới (STD-DOM-11) |
| Đồng bộ CRM | Event-driven | Chấp nhận xử lý trễ | sự kiện `bizcity.masterdata.*` qua outbox |
| Gửi thông báo | Event-driven | Không ảnh hưởng việc ghi sổ | `notify.inapp`; Cell / Zalo qua sự kiện |
| Cập nhật dashboard | Event-driven hoặc đọc CSDL | Tuỳ yêu cầu độ mới; **số dư luôn đọc thẳng sổ** (R-CACHE-2) | `ledger.query`, `accounting.balance.get` |
| AI Agent xử lý nghiệp vụ | MCP / Command Contract | AI không được tự xác nhận kết quả kế toán | `POST /mcp`: xem trước + người dùng xác nhận + chờ duyệt (STD-MCP-4, -6) |
| Module cộng đồng | Contract + đăng ký nghe sự kiện | Không cần truy cập CSDL lõi | `@bizcity/module-sdk`, `bizcity_extension@1`, `events.subscribe` |

## 4. Mức ưu tiên hạ tầng

| Hạng mục | Ưu tiên | Quyết định | open-ketoan hôm nay |
|---|---|---|---|
| Bất biến kế toán + ACID | P0 | Bắt buộc | **có**: Domain Contract, trigger, kiểm sau mọi tệp test |
| Cô lập đơn vị + Audit Ledger | P0 | Bắt buộc | **có**: `tenant_id` mọi truy vấn + RLS mọi bảng có `tenant_id` (0041, PHASE-007), bằng chứng chuỗi băm. Bản cài phải chạy API bằng `ketoan_app` (R-SEC-6), superuser vượt RLS |
| Nhiều site: mỗi site một database + vai trò riêng, một bản mã | P0 | Bắt buộc khi chạy nhiều khách ([ADR-0036](adr/ADR-0036-mot-ban-ma-moi-site-mot-database.md)) | **chưa**: chấp nhận 2026-11-21, làm ở PHASE-039; hôm nay một `DATABASE_URL` |
| Contract + SDK + MCP | P0 | Lợi thế chiến lược | **một phần**: 4 lớp hợp đồng, MCP có; SDK là bản nháp (G1-10) |
| Sao lưu, PITR, kiểm khôi phục | P0 | Bắt buộc | **có cơ chế**: sao lưu, kiểm khôi phục, PITR (`infrastructure/backup/`) + diễn tập máy dev ĐẠT (RTO 8 giây, RPO ≤ 60 giây); còn bật trên bản cài thật (PHASE-008) |
| Prometheus + Grafana | P1 | Nên triển khai sớm | **có**: `infrastructure/monitoring/` |
| Transactional outbox | P1 | Cần có trước khi tích hợp sự kiện | **có**: `core/events.ts`, migration 0039 (PHASE-006) |
| Redis | P1 | Khi đo được nhu cầu | chưa, luật R-CACHE có (G2-06) |
| NATS JetStream | P2 | Khi có nhiều consumer / module | chưa (G3-03) |
| Kong + Keycloak | P2 | Khi quản trị API và danh tính phức tạp | chưa (G3-08) |
| Kubernetes | P3 | Khi có nhu cầu scale / HA thực tế | để sau (G3-09) |

### 4.1 Ma trận tuân thủ bắt buộc

Chín yêu cầu của [`bizcity_compliance@1` §2](contracts/BIZCITY-COMPLIANCE-v1.md). Trạng thái **tính tự động** mỗi lần chạy `node tests/conformance/selfcheck.mjs`, ở mục "Ma trận tuân thủ" của bảng điểm (AP-7). Bảng dưới là ảnh chụp ngày 2026-10-30, chạy kèm CSDL; điểm tổng **94%** (59% trước PHASE-004 → 66% → 81% sau PHASE-006 → 94% sau PHASE-005; còn một phần: C-6 xác nhận thời hạn lưu trữ, C-7 nợ A-17).

| Mã | Yêu cầu | Rủi ro nếu thiết kế sai | Quy tắc Bizcity bắt buộc | Trạng thái |
|---|---|---|---|---|
| C-1 | Chứng từ hợp lệ | Sự kiện tạo giao dịch không có chứng từ | Bút toán phải có nguồn chứng từ và căn cứ hạch toán | ✔ đạt từ 2026-10-30 (một cửa ghi xong, PHASE-004) |
| C-2 | Ghi sổ chính xác | Hai consumer ghi trùng nghiệp vụ | Idempotency và uniqueness tại CSDL | ✔ đạt |
| C-3 | Sửa chữa sổ | Consumer cập nhật trực tiếp bút toán cũ | Chứng từ điều chỉnh, giữ dấu vết | ✔ đạt |
| C-4 | Khoá kỳ kế toán | Sự kiện đến chậm ghi vào kỳ đã khoá | Period Lock Gate | ✔ đạt |
| C-5 | Nhất quán dữ liệu | Sự kiện phát ra khi giao dịch chưa commit | Transactional Outbox | ✔ đạt từ 2026-10-30 (PHASE-006) |
| C-6 | Lưu trữ | Message hết hạn, mất lịch sử nghiệp vụ | Lưu sổ / chứng từ / bằng chứng riêng theo thời hạn áp dụng | ◐ một phần (PITR có từ 2026-10-30; còn kế toán trưởng / luật sư xác nhận thời hạn lưu trữ) |
| C-7 | Phân quyền | Module tự ghi vào bảng ledger | Chỉ Accounting Core có quyền ghi sổ | ◐ một phần (nợ A-17; A-01 xong 2026-10-30) |
| C-8 | Kiểm toán | Không rõ sự kiện do ai tạo | Actor, source, correlation, evidence, version | ✔ đạt từ 2026-10-30 (`correlation_id` từ X-Correlation-Id vào bằng chứng và sự kiện) |
| C-9 | Thay đổi chế độ kế toán | Áp dụng quy tắc mới vào chứng từ cũ | Phiên bản chính sách và ngày hiệu lực | ✔ đạt từ 2026-10-30 (ADR-0009, PHASE-005) |

### 4.2 Mô hình triển khai nhiều site ([ADR-0036](adr/ADR-0036-mot-ban-ma-moi-site-mot-database.md), luật [R-SITE](rules/RULE-SITE.md))

**Frappe** = giao diện điều hành và quản lý site. **Open Kế Toán** = ứng dụng kế toán dùng chung, độc lập với Frappe. **PostgreSQL** = mỗi site một database, mỗi site một vai trò riêng.

```text
┌──────────────────────────────────────────────────────────────┐
│  FRAPPE — SITE MANAGER (repo bizcity-open-setup)             │
│  Một Frappe site quản trị · database quản trị riêng          │
└──────────────────────────────┬───────────────────────────────┘
                               │ Provisioning API
                               ▼
┌──────────────────────────────────────────────────────────────┐
│  OPEN KẾ TOÁN — ỨNG DỤNG DÙNG CHUNG                          │
│  Một bản mã từ GitHub · React + Fastify + Accounting Kernel  │
│  Site Registry + Database Router                             │
└────────────┬──────────────────────┬──────────────────────┬───┘
             ▼                      ▼                      ▼
      SITE A  a.<miền>       SITE B  b.<miền>       SITE C  c.<miền>
      DB A · vai trò A       DB B · vai trò B       DB C · vai trò C
      chuỗi 500 cửa hàng     chuỗi 20 cửa hàng      1 cửa hàng
```

Tạo một kế toán mới là cấp một database và một cặp vai trò, không dựng thêm ứng dụng, không tạo thêm Frappe site. Đơn vị và chi nhánh nằm trong site như trước; RLS giữ nguyên.

**Luật nâng cấp — một bản mã cho mọi site:**

```text
GitHub: open-ketoan
        ↓
Kéo mã · build · test                 (bản đang chạy vẫn phục vụ)
        ↓
Một phiên bản Open Kế Toán mới
        ↓
Migration từng site DB                (kt_template trước; sao lưu trước mỗi site)
        ↓
Chuyển ứng dụng sang phiên bản mới
        ↓
Tất cả site dùng chung mã mới
```

Ứng dụng chỉ phục vụ site có lược đồ đúng bản nó cần (cổng lược đồ). Site nâng lỗi dừng riêng; không có migration lùi, lùi một site là khôi phục bản sao lưu vừa tạo.

## 5. Luật bắt buộc cho người đóng góp

| Nhóm | Luật | Ở đâu |
|---|---|---|
| Bốn câu không thương lượng | không sự việc thì không bút toán · sổ chỉ thêm · một cửa vào sổ · không số tài khoản trong code định khoản | [AGENTS.md](../AGENTS.md), STD-DOM-1, -2, -5, -16 |
| Domain | không phá bất biến STD-DOM-1..22; đổi = K3 + ADR | [BIZCITY-DOMAIN-v1](contracts/BIZCITY-DOMAIN-v1.md) |
| Capability | thao tác ghi mới viết bằng `defineAction`, khai đủ quyền, `sideEffects`, idempotency; không route Fastify tay | [BIZCITY-ACTION-v1](contracts/BIZCITY-ACTION-v1.md) |
| AI | ghi qua AI chỉ tạo nháp / chờ duyệt, luôn xem trước + xác nhận | [BIZCITY-MCP-v1](contracts/BIZCITY-MCP-v1.md) STD-MCP-4, -6 |
| Extension | module không import module khác, không ghi bảng nhân, không sửa Kernel | [RULE-MODULE-BOUNDARY](rules/RULE-MODULE-BOUNDARY.md), SC-LAYER-2 |
| Cache | không cache dữ liệu sổ; đọc nhất quán sau khi ghi | [RULE-INFRASTRUCTURE §1](rules/RULE-INFRASTRUCTURE.md) |
| Sự kiện | outbox cùng giao dịch; consumer idempotent | [RULE-INFRASTRUCTURE §2](rules/RULE-INFRASTRUCTURE.md) |
| Sao lưu | kiểm khôi phục trước khi tin bản sao lưu | [RULE-INFRASTRUCTURE §3](rules/RULE-INFRASTRUCTURE.md) |
| Lỗi, quan sát | mã lỗi trong danh mục; `requestId`; không dữ liệu cá nhân trong log | [BIZCITY-ERRORS-v1](contracts/BIZCITY-ERRORS-v1.md), [OBSERVABILITY](ops/OBSERVABILITY.md) |
| Bằng chứng tự động | PR chạy `selfcheck`, `kiem-chuan`, typecheck, test PostgreSQL thật | [CONTRIBUTING §5](../CONTRIBUTING.md) |
| Nguyên tắc | 7 nguyên tắc AP-1..AP-7 (§1); nguyên tắc nào chưa có cách thực thi là nợ | `bizcity-standard.json#principles` |
| Chữ ký | mọi tệp framework mang chữ ký kiến trúc Johnny Chu – Chu Hoàng Anh; mỗi lần sửa có chức năng thêm dấu theo phase, không ghi tên agent | [RULE-SIGNATURE](rules/RULE-SIGNATURE.md), SC-SIG-1 / -2 |
| CSDL | SQL là nguồn sự thật; migration đã phát hành bất biến, kiểm trên CSDL sạch + nâng cấp; migration do AI sinh không chạy production khi chưa kiểm + duyệt | [RULE-DATABASE](rules/RULE-DATABASE.md) R-DB-14..19 |

## 6. Checklist chuẩn hoá theo giai đoạn (nhận việc)

**Nhận việc:**
1. Mở issue theo mẫu [Nhận việc](../.github/ISSUE_TEMPLATE/nhan-viec.yml), ghi mã việc (vd `G1-05`).
2. Nhóm Lõi gán người.
3. PR ghi mã việc trong tiêu đề.

Mỗi mã việc thuộc đúng một **thư mục phase** ở [docs/phases/](phases/README.md) (kế hoạch, checklist con, bằng chứng; SC-PHASE-1 kiểm). Trạng thái chính thức tính tự động bằng bảng điểm lộ trình (`node tests/conformance/selfcheck.mjs`, [roadmap.json](standard/roadmap.json)). Cột "Trạng thái" dưới đây chụp ngày 2026-10-30.

**có** = đủ tiêu chí · **một phần** = có nền, còn việc · **chưa** = mở cho người nhận.

### Giai đoạn 1: Lõi kế toán chạy thật, an toàn

| Mã | Việc | Xong khi | Trạng thái | PHASES | Người nhận |
|---|---|---|---|---|---|
| G1-01 | PostgreSQL 16 + Docker Compose, migration SQL đánh số, **Kysely** | `docker compose up` chạy đủ; SC-DATA-* đạt | **có** | 0.3 | — |
| G1-02 | Accounting Ledger: giao dịch ACID, chỉ thêm, Nợ = Có, trigger bảo vệ | DG-LEDGER-1..4, DG-DB-2 đạt | **có** | — | — |
| G1-03 | Đảo bút toán + phiên bản sự việc | STD-DOM-4, -11 có test | **có** | — | — |
| G1-04 | Idempotency: `docKey` + `version`; `Idempotency-Key` cho action | CONF-RUN-4 đạt | **có** | 2.5 | — |
| G1-05 | Cô lập đơn vị: `tenant_id` + **RLS** + test đơn vị A không đọc được đơn vị B | DG-PLAN-5 thành kiểm thật | **có** (RLS 84 bảng + DG-PLAN-5 / `TENANT_ISOLATION` kiểm thật, PHASE-007); bản cài thật đặt `DB_APP_USER=ketoan_app` | 2.4 | — |
| G1-06 | RBAC: vai trò, quyền, khoá API có phạm vi; registry quyền mở theo module | `permissions.module` available | **có** (`permissions.module` available; khoá `mcp_…` có phạm vi làm cùng PHASE-015 — Q009-2) <!-- [2026-11-05 04:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — G1-06 khớp bảng điểm --> | 3.x | — |
| G1-07 | Audit Ledger: bằng chứng chỉ thêm, chuỗi băm, biên nhận | DG-EVD-1, SC-EVD-2 đạt | **có** | 2.6 | — |
| G1-08 | Sao lưu + **PITR** (WAL archiving: wal-g / pgBackRest ở `infrastructure/backup/`) + kiểm khôi phục | R-BAK-1..3; diễn tập PITR có biên bản | **có** cơ chế + diễn tập máy dev ([biên bản](audits/PITR-2026-10-30.md)); bật trên bản cài thật: việc của chủ | 2.15 | — |
| G1-09 | Health (L0 / L1 / L3), `/metrics` | `/health/ready`, `/system/diagnostics`, `/metrics` có test | **có** | 2.10, 2.13 | — |
| G1-10 | SDK TypeScript `@bizcity/module-sdk` | `packages/module-sdk/package.json`; ca chuẩn hợp đồng chạy bằng SDK | **một phần** (bản nháp API) | 1.5, 3.1 | _mở_ |
| G1-11 | Contract tests: bộ kiểm chuẩn SC-* / DG-*, tự kiểm, bảng điểm | `selfcheck --strict` đạt trong CI | **có** | 0.5 | — |
| G1-12 | Cell 1API: khoá `biz-…`, kết nối bốn bước, PKCE | đường `/api/v1/cell/mcp` chạy với Hub | **chưa** (cần Hub) | 5.3 | _mở_ |
| G1-13 | **Kiểm migration**: khoá checksum khi phát hành; thử trên CSDL sạch **và** nâng cấp từ bản phát hành trước có dữ liệu sổ | SC-DATA-2; job CI `test` + `migrate-upgrade`; `scripts/kiem-nang-cap.sh` đạt | **có** (mốc bắt đầu từ tag v* đầu tiên) | — | — |

> **Đã chốt (2026-10-30, Johnny Chu):** **không dùng Prisma**. Giữ Kysely + SQL migration ([ADR-0007](adr/ADR-0007-goi-chia-se-va-ha-tang.md) chấp nhận; R-DB-14: SQL là nguồn sự thật của schema). Trigger chỉ thêm, cân Nợ = Có, chuỗi băm, RLS cần kiểm soát SQL trực tiếp.

### Giai đoạn 2: Hợp đồng, AI, sự kiện, giám sát

| Mã | Việc | Xong khi | Trạng thái | PHASES | Người nhận |
|---|---|---|---|---|---|
| G2-01 | Domain Contract | `bizcity_domain@1` công bố, mỗi bất biến có cách bảo vệ | **có** | — | — |
| G2-02 | Capability Contract | `/system/capabilities` công bố schema, quyền, `sideEffects`, idempotency, bằng chứng; `defineAction` chặn khai thiếu | **có** | 2.5 | — |
| G2-03 | Extension Contract chạy thật: slot, hook, `ctx.actions.call` | ca chuẩn hợp đồng dùng slot + hook | **một phần** (có tài liệu) | 3.x | _mở_ |
| G2-04 | MCP Server kế toán đủ bộ: `accounting.document.create_draft`, `accounting.journal.post`, `accounting.entry.reverse` | 3 công cụ ghi có xem trước + duyệt; CONF-MCP-5 | **có** (PHASE-009: `create_draft`, `journal.post`, `entry.reverse`; `test/mcp-write.test.ts`, `test/mcp-journal.test.ts`) <!-- [2026-10-30 10:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — G2-04 có. --> | 2.16 | — |
| G2-05 | **Transactional outbox + worker** | R-OUTBOX-1..5 có test; `events.outbox` available | **có** (PHASE-006) | 3.4 | — |
| G2-06 | Đệm cho Accounting Core có huỷ theo phiên bản cấu hình; `adapters/redis` | R-CACHE-3..6 có test; chạy đúng khi tắt Redis | **chưa** | 5.9 | _mở_ |
| G2-07 | Prometheus + Grafana + cảnh báo cơ bản | `infrastructure/monitoring/` chạy với API thật | **có** (cấu hình đã kiểm) | 2.13 | — |
| G2-08 | Mã lỗi chuẩn + quan sát (request id, log, số đo) | SC-ERR-1, `test/observability.test.ts` | **có** | 2.13 | — |
| G2-09 | **Chính sách kế toán có phiên bản + ngày hiệu lực** (`posting.policy-version`): `policy_version`, `effective_from`, `posting_log.policy_version` | C-9 của ma trận tuân thủ đạt ([COMPLIANCE §4](contracts/BIZCITY-COMPLIANCE-v1.md)) | **có** ([ADR-0009](adr/ADR-0009-chinh-sach-ke-toan-co-phien-ban.md), PHASE-005) | 2.14 | — |
| G2-10 | Ba lớp kiểm soát + ma trận tuân thủ tính tự động | `bizcity_compliance@1`, SC-CMP-1, mục ma trận trên bảng điểm | **có** | — | — |

### Giai đoạn 3: Hệ sinh thái

| Mã | Việc | Xong khi | Trạng thái | PHASES | Người nhận |
|---|---|---|---|---|---|
| G3-01 | Registry module + skills (cài module, gói định khoản, kỹ năng AI có chữ ký) | cài một module từ registry bằng một lệnh | **chưa** | 5.8 | _mở_ |
| G3-02 | Developer CLI: `bizcity ketoan module new / check`, `bizcity init --preset` | scaffold module chạy bộ kiểm đạt ngay | **một phần** (`packages/cli`: `module new / check / list`, `migrate`, `doctor`, `ledger verify`; `templates/starter-module`; còn `bizcity init --preset`, `events replay`, `evidence verify`) <!-- [2026-11-05 04:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — G3-02 khớp mã --> | 4.1, 4.2 | _mở_ |
| G3-03 | NATS JetStream cho tích hợp liên module (`adapters/nats` chuyển tiếp outbox) | 2 consumer ngoài tiến trình nhận sự kiện, không mất khi NATS tạm ngừng | **chưa** (sau G2-05) | 5.9 | _mở_ |
| G3-04 | Bizcity Cell API key + dịch vụ AI (đọc hoá đơn, gợi ý lý do định khoản) | `ai.ocr-invoice`, `posting.reason-suggest` available | **chưa** | 5.3, 5.8 | _mở_ |
| G3-05 | Benchmark tải | 30.000 chứng từ / ngày, p95 ghi sổ < 1 giây, có báo cáo | **chưa** | 5.5 | _mở_ |
| G3-06 | Kiểm thử cô lập đơn vị | thử tấn công chéo đơn vị qua API, MCP, RLS: không lọt | **có** (`test/tenant-isolation.test.ts`: API, MCP, đọc / ghi / sửa chéo qua SQL dưới `ketoan_app`) | 2.4 | — |
| G3-07 | Diễn tập phục hồi dữ liệu | PITR tới một thời điểm, đo RTO / RPO thật, có biên bản | **một phần**: máy dev ĐẠT ([biên bản](audits/PITR-2026-10-30.md)); còn diễn tập trên máy chủ thật | 2.15 | _mở_ |
| G3-08 | Kong + Keycloak (`adapters/oidc`), khi cần | đăng nhập OIDC; JWKS; không phụ thuộc khi tắt | **chưa** (P2) | 5.9 | _mở_ |
| G3-09 | Kubernetes / Helm, khi cần | chart `infrastructure/helm/`; 2 bản API chạy đúng | **để sau** (P3) | — | _mở_ |

## 7. Thay đổi bản công bố

Bản công bố đổi theo phiên bản (1.0, 1.1…). Thêm việc / cập nhật trạng thái là sửa thường. Đổi lớp hợp đồng, bỏ luật bắt buộc, hoặc đổi mức ưu tiên P0 cần ADR và chủ dự án duyệt.

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
