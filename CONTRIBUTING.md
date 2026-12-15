# Đóng góp cho Bizcity Core (open-ketoan)
<!-- [2026-11-03 08:05 PM Johnny Chu - Chu Hoàng Anh] SC-DOC-4 — sửa tham chiếu đường dẫn lỗi thời sau khi tách Kernel / Platform (mã đã dời; gói đích chưa tách ghi rõ "chưa tách") -->
<!-- [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp. -->
<!-- [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration. -->
<!-- [2026-10-30 01:22 PM Johnny Chu - Chu Hoàng Anh] R-LICENSE — giấy phép GPL-2.0-or-later, chính sách nhãn hiệu BizCity. -->
<!-- [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn. -->
<!-- [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng. -->
<!-- [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — T0 gồm packages/platform -->
<!-- [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng Kernel @bizcity/kernel; T0 gồm packages/kernel -->

Cảm ơn bạn muốn đóng góp. Đây là **phần mềm kế toán**: một dòng code sai có thể làm sai sổ của doanh nghiệp. Quy trình dưới đây chặt hơn một dự án web thường. Làm đúng thì PR vào nhanh.

> **Cộng đồng được tự do phát triển module, nhưng không được tự do thay đổi sự thật kế toán.** (Johnny Chu – Chu Hoàng Anh, [Bản công bố kiến trúc §0](docs/CONG-BO-KIEN-TRUC.md))

<!-- [2026-11-03 11:45 PM Johnny Chu - Chu Hoàng Anh] ADR-0024 — yêu cầu kiến trúc cho người đóng góp -->
> **Yêu cầu kiến trúc (chủ dự án Johnny Chu – Chu Hoàng Anh, [ADR-0024](docs/adr/ADR-0024-phan-he-nam-o-modules-phan-he-dong-bang.md)):** phân hệ nghiệp vụ nằm ở **`modules/<key>/`**; thư mục `apps/*/src/phan-he/` **đóng băng** (không thêm phân hệ mới, sửa lỗi tại chỗ) và được chuyển theo từng đợt. Tạo module mới bằng `npx bizcity ketoan module new`. Hướng dẫn, lộ trình và lời nhắn riêng cho người đang giữ phân hệ: [docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md](docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md).

> **Giấy phép:** đóng góp của bạn (code, tài liệu, gói định khoản, preset) được phát hành theo **GPL-2.0-or-later** như phần còn lại của repository ([LICENSE](LICENSE)). Mở PR nghĩa là bạn đồng ý điều đó và có quyền đóng góp nội dung ấy. Không đưa code chép từ nguồn có giấy phép không tương thích, không đưa dữ liệu thật của khách hàng. Đặt tên module: không dùng tiền tố `bizcity` cho tên sản phẩm của bạn ([TRADEMARK.md](TRADEMARK.md) §3).

> Người mới: đọc [docs/00-CANON.md](docs/00-CANON.md) (luật), [docs/architecture/README.md](docs/architecture/README.md) (kiến trúc), [docs/phat-trien.md](docs/phat-trien.md) (chạy máy dev). Agent AI: [AGENTS.md](AGENTS.md).

<!-- [2026-12-14 06:30 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — tiếp nhận nghiệp vụ thành Silk trước khi code (thí điểm) -->
> **Có tài liệu nghiệp vụ?** Kéo `main` mới nhất, mở trợ lý AI trong thư mục này, đưa tệp và nói "Triển khai nghiệp vụ này". Trợ lý tự tìm phần đã có, viết phiếu, hỏi bạn những điều chưa chốt rồi mới làm. Bạn không phải viết thêm tài liệu nào. Đừng commit tệp gốc của doanh nghiệp: repo này công khai.

## 1. Bốn câu không thương lượng

1. Không sự việc (`accounting_events`) thì không bút toán.
2. Sổ cái chỉ thêm. Sửa / huỷ bằng bút toán đảo, không `UPDATE` / `DELETE` bảng `ledger_*`.
3. Mọi đầu vào tài chính đi `postDocumentIn()` → luật định khoản → `ledgerService.post()`; sự việc Kernel tự lập đi `eventStore`. Module, add-in không gọi thẳng `ledgerService`, không ghi bảng nhân.
4. Không viết số tài khoản trong code định khoản: tra qua `AccountResolver`.

PR vi phạm một trong bốn câu sẽ bị đóng, dù test xanh. Từ 02/11/2026 thêm luật danh mục ([ADR-0018](docs/adr/ADR-0018-danh-muc-co-phien-ban-toan-framework.md)): sổ trỏ định danh, không trỏ mã; danh mục không sinh bút toán — xem [AGENTS.md](AGENTS.md) "Danh mục có phiên bản". <!-- [2026-11-02 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 -->

## 2. Bạn muốn đóng góp gì?

| Loại | Bắt đầu ở | Người duyệt |
|---|---|---|
| **Module mới** (CRM, nhân sự, sản xuất…) | [docs/standard/README.md](docs/standard/README.md) + ca mẫu [GOLDEN-CASE-HOP-DONG](docs/standard/GOLDEN-CASE-HOP-DONG.md). Không sửa Kernel, không sửa module khác | 1 người phụ trách module |
| **Gói định khoản theo ngành** | [BIZCITY-POSTING-TEMPLATE-v1](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md), kiểm `--module <thư mục gói>` (SC-TPL-1) | 1 người hiểu nghiệp vụ kế toán |
| **Preset cài nhanh** | [presets/README.md](presets/README.md), dữ liệu **hư cấu** (SC-PRESET-1) | 1 người |
| **Sửa lỗi** | issue theo mẫu [Báo lỗi](.github/ISSUE_TEMPLATE/bao-loi.yml); viết test tái hiện **trước** khi sửa | theo tầng bị đụng (§4) |
| **Kernel** (định khoản, sổ, kỳ, cửa nạp) | [RULE-KERNEL](docs/rules/RULE-KERNEL.md): ghi mức K0–K3; K2 / K3 có mục **K** trong mô tả PR (đụng gì, số đo, đường lui) | 1 người duyệt cho mọi mức (R-KER-2 bản smallwin, 2026-11-07) |
| **Năng lực Core mới** module cần | đề xuất theo [VERSIONING §5](docs/standard/VERSIONING.md) trước, code sau | nhóm Lõi |
| **Tài liệu** | sửa thẳng; liên kết phải tới được (SC-DOC-1) | 1 người |
| **Lỗ hổng bảo mật** | **không** mở issue công khai, xem [SECURITY.md](SECURITY.md) | — |

## 3. Quy trình

1. **Issue hoặc thảo luận trước** với việc lớn hơn sửa lỗi nhỏ: tránh làm rồi bị từ chối vì sai hướng kiến trúc.
2. **Nhánh** từ `main`: `feat/<việc>`, `fix/<việc>`, `docs/<việc>`. Không đẩy thẳng `main`.
3. **Commit** theo Conventional Commits, mô tả tiếng Việt: `feat(quy): …`, `fix(ledger): …`, `docs: …`. Một commit một ý.
4. **Đổi code X thì sửa tài liệu Y trong cùng PR**: bảng [CANON §5](docs/00-CANON.md). Thêm khoá cấu hình → settings registry. Thêm mã lỗi → [BIZCITY-ERRORS](docs/contracts/BIZCITY-ERRORS-v1.md). Thêm số đo / cảnh báo → [OBSERVABILITY](docs/ops/OBSERVABILITY.md).
5. **Chạy kiểm** (§5), dán khối bằng chứng vào PR theo [DIAGNOSTICS §4](docs/ops/DIAGNOSTICS.md).
6. **Mở PR** theo [mẫu](.github/PULL_REQUEST_TEMPLATE.md): tầng bị đụng, mức Kernel, luật đã kiểm.
7. **CHANGELOG**: thay đổi người dùng thấy được ghi vào `[Chưa phát hành]` (R-REL-2). Đổi cách ghi sổ ghi vào mục "Thay đổi định khoản".

## 4. Tầng và người duyệt

| Tầng | Đường dẫn | Duyệt |
|---|---|---|
| T0 Nhân | `packages/kernel/`, `packages/platform/` (từ 01/11/2026), `apps/api/src/core/`, `modules/{documents,posting,ledger,periods}`, `packages/contracts`, trigger sổ cái, `db/migrations` | 1 người duyệt ([CODEOWNERS](.github/CODEOWNERS)); mục **K** trong mô tả PR khi đụng Kernel |
| T1 Dịch vụ lõi | `apps/api/src/modules/*` khác, `apps/web/src/{features,components}` | 1 nhóm Lõi |
| T2 Phân hệ / module | **`modules/<key>/`** (mới, bắt buộc — [ADR-0024](docs/adr/ADR-0024-phan-he-nam-o-modules-phan-he-dong-bang.md)); phân hệ cũ ở `apps/*/src/phan-he/<key>/` đóng băng, chuyển theo đợt | người phụ trách module |
| T3 Add-in, preset, gói định khoản | `apps/*/src/addins/<id>/`, `presets/`, gói | người phụ trách |

## 5. Trước khi mở PR

<!-- [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12 -->
Lần đầu và mỗi khi kéo `main`: `node scripts/moi-truong-dev.mjs --sua`. Lệnh cài gói, build gói dùng chung, lấy `../bizcity-platform`, tạo `.env`, bật CSDL test và bật hook `pre-push`. Hook chặn khi nhánh làm thêm kiểm đỏ so với `main`; đỏ có sẵn trên main không tính. Xem trước: `node scripts/moi-truong-dev.mjs --truoc-khi-day`.

```bash
node tests/conformance/selfcheck.mjs        # bộ kiểm chuẩn + bảng điểm: ĐẠT (không cần npm install)
node tests/conformance/selfcheck.mjs --strict   # như CI
bash scripts/kiem-chuan.sh                  # ranh giới: ĐẠT
node scripts/gan-nhan-lop.mjs --write       # tệp mới trong apps/api/src có nhãn lớp (R-BOUND-10)
npm run typecheck
docker compose up -d db && npm test         # PostgreSQL thật, CSDL riêng ketoan_test (tự tạo; tên CSDL phải có "test"); sau mỗi tệp tự kiểm bất biến sổ
```

- **Nợ mới** bộ kiểm báo thì sửa, **không** thêm vào `tests/conformance/baseline.json`. Nợ cũ đã hết thì chạy `--update-baseline`.
- **Check mới**: [tests/conformance/README.md](tests/conformance/README.md) §7, kèm ca tự kiểm trong `fixtures/`.

## 6. Quy ước code

- **Ngôn ngữ:** tên bảng, cột, biến bằng tiếng Anh; chú thích, thông báo, tài liệu bằng tiếng Việt có dấu.
- **Tiền:** `numeric(18,2)` ở CSDL, cộng trừ qua `toCents` / `fromCents`.
- **Lỗi:** `Errors.*`, mã trong danh mục `bizcity_errors@1`, thông báo nói sai gì và làm gì tiếp (R-ERR-3).
- **Migration:** tệp mới số kế tiếp; không sửa tệp đã chạy; có `COMMENT ON`; cập nhật `packages/platform/src/db/types.ts` (SC-DATA-7) và `schema-catalog.ts`.
- **Ranh giới:** phân hệ không import phân hệ khác (R-BOUND-1); import đúng chiều lớp (SC-LAYER-2); ngoài Kernel chỉ dùng cổng `@ketoan/kernel` (gốc gói; đường cũ `apps/api/src/kernel/public.ts` chuyển tiếp) (SC-KERNEL-6 — thêm mục vào cổng cần nhóm Lõi duyệt).
- **Thao tác ghi mới:** viết bằng `defineAction` (quyền, idempotency, bằng chứng do runtime lo), không route Fastify tay.
- **Log và số đo:** không dữ liệu cá nhân, không bí mật (R-SEC-10); số đo không nhãn `tenant` (R-OBS-4).
- **Đặt tên mới:** [04-DAT-TEN-BIZCITY](docs/framework/04-DAT-TEN-BIZCITY.md).
- **Chữ ký và dấu thay đổi (R-SIG):**
  - sửa có chức năng một tệp framework → thêm dấu `[YYYY-MM-DD HH:MM AM/PM <người chỉ đạo>] <MÃ> — <mô tả>` tại chỗ đổi (`node scripts/ky-dau.mjs`);
  - không xoá chữ ký kiến trúc Johnny Chu – Chu Hoàng Anh;
  - không ghi tên agent ([RULE-SIGNATURE](docs/rules/RULE-SIGNATURE.md), SC-SIG-1 / -2).

## 7. Quyết định kiến trúc (ADR)

Cần ADR khi quyết định khó đảo ngược hoặc là ngoại lệ Tier 1. Ví dụ:
- thêm hạ tầng bắt buộc;
- đổi cách đảo bút toán;
- tách gói;
- bỏ một luật.

Khuôn và danh sách: [docs/adr/README.md](docs/adr/README.md). ADR chỉ thêm. Quyết định bị thay thì ghi "Thay bởi ADR-xxxx".

Số ADR (và số migration) lấy bằng `node scripts/so-tiep-theo.mjs adr` (`migration`) — script xem cả các nhánh đang mở; trước khi merge chạy `node scripts/so-tiep-theo.mjs kiem`, lệch thì `--doi-so` ([RULE-REVIEW §6 W-13](docs/rules/RULE-REVIEW.md)). <!-- [2026-11-02 06:49 PM Johnny Chu - Chu Hoàng Anh] SO-DANG-KY — số ADR / migration lấy bằng script. -->

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
