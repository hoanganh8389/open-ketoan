# PHASE-043 — Đổi nguồn: open-ketoan chạy trên lõi Open Silk

<!-- [2026-12-01 07:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-043 — chốt thiết kế đổi nguồn (chủ dự án 2026-12-01: "tự chúng ta đổi nguồn"; "đổi rồi rồi nâng zod sau"; "đổi nguồn nhận tệp này" cho packages/platform/src/db/types.ts; "làm ngay, merge sau 0.2.0") -->

> **Việc lộ trình:** —
>
> **Checklist công bố:** —
>
> **Mục tiêu:** bỏ ba gói nền riêng `packages/{platform, contracts, module-sdk}`, cài lõi từ bản phát hành Open Silk (`@bizcity/platform`, `@bizcity/contracts`, `@bizcity/module-sdk`, `@bizcity/accounting-contracts`), **sổ không đổi một dòng**.
> **Quy trình chuẩn** (lệnh, công cụ, cổng): [open-silk PHASE-004 · 10 §7 – §8](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-004-CORE-DOC-LAP/10-BAN-DO-TUONG-THICH-OPEN-KETOAN.md), kế hoạch sau đó [50](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-004-CORE-DOC-LAP/50-KE-HOACH-0-8.md). Tài liệu này là phần chốt **phía open-ketoan** (R-FLOW §3: đụng `packages/contracts`, gói nền, migration).

## 1. Chủ dự án đã chốt (2026-12-01)

| # | Quyết định |
|---|---|
| D043-1 | Đổi nguồn do phiên lane R / lane I của Open Silk làm ("tự chúng ta đổi nguồn"). |
| D043-2 | Lõi đích **0.7.x** (`zod` 3.25, `kysely` 0.27, `fastify` 5.12.8 — cùng bộ phụ thuộc đang dùng). Nâng `zod` 4 / `kysely` 0.28 là **bước riêng sau**, cùng lõi 0.8.0-beta. Không gộp hai việc. |
| D043-3 | Làm và kiểm **ngay**; PR đổi nguồn **chỉ merge sau tag `v0.2.0`** (0.2.0 vẫn phát hành trên nền riêng — `docs/ops/PHAT-HANH-0.2.0.md`). Ngay trước khi merge: bắt trôi lại tới commit cuối của `dev`. |
| D043-4 | `packages/platform/src/db/types.ts` (đang trong phạm vi dòng NT-MH-032) đi theo gói khi xoá nền riêng. Cột `SupplierProductsTable.tax_code` (0195) đã có ở lõi (open-silk #177). Từ lúc đổi nguồn, thay đổi kiểu bảng kế toán / nền: **PR vào open-silk trước** (đã là luật ở CANON — nay không còn bản sao để sửa). |

## 2. Số đo làm căn cứ (open-ketoan `dev` ba9b560)

| Lõi | Khớp tên | Lỗi kiểu MỚI | Nguồn |
|---|---|---|---|
| 0.7.4 | 656 import, thiếu 0 | 0 (trước trôi `tax_code`) | `open-silk/tools/ma-tran-app.mjs --only ketoan --strict` |
| `main` có `zod` 4 | 656, thiếu 0 | 52 | như trên — lý do D043-2 |

Lần đo `npm test` của open-ketoan trên lõi gần nhất (2026-11-29): tệp hỏng **mới** = 1 (`phan-quyen-tgs` đọc văn bản tệp nền — G-6). Phải đo lại ở S043-4.

## 3. Bốn bước

| Bước | Làm | Cổng đạt |
|---|---|---|
| **1. Bắt trôi** | `bat-troi.mjs` tới đúng commit đổi nguồn = 0 tệp; phần trôi còn thì vào lõi trước (bản vá trên nhánh `release/0.7` của open-silk (0.7.5 đã có: bắt trôi `tax_code`)) | ma trận khớp tên thiếu 0, lỗi kiểu mới 0 |
| **2. Đổi nguồn** | codemod `ketoan-0.7.mjs . --ban 0.7.5` (hoặc bản 0.7 mới nhất) (tệp nạp ở 7 điểm vào, kiểu bảng sang khu cách ly, 16 `package.json` trỏ tgz) · sửa E-1…E-7 + **R-1** (`ketoanAuthzPreset()` trước `buildApp` — thiếu là mọi người dùng 403) · bỏ ba gói nền · dọn `package-lock.json` | `npm run build` + typecheck mọi workspace |
| **3. Kiểm** | `npm test` (PostgreSQL) ≥ số test qua trên nền riêng, tệp hỏng mới = 0 · `selfcheck --strict` không phát hiện mới · diễn tập nâng cấp ([open-silk 20](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-004-CORE-DOC-LAP/20-DIEN-TAP-NANG-CAP.md)): bất biến lệch = 0 trên CSDL dev, rồi bản sao CSDL thật | cổng ②, ③ |
| **4. Dọn đường dẫn** | 53 tệp mã / cấu hình + 21 tài liệu quy trình trỏ thẳng nền riêng ([open-silk 10 §8](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-004-CORE-DOC-LAP/10-BAN-DO-TUONG-THICH-OPEN-KETOAN.md)): Docker, script, CI, `scripts/phan-quyen/tgs-anh-xa.mjs`… | `git grep packages/(platform\|contracts\|module-sdk)` ngoài lịch sử = 0 |

Bước 1–3 một PR (nhánh `feat/phase-043-doi-nguon`, gốc `dev`); bước 4 PR kế tiếp, giữ chỗ riêng (phạm vi rộng, nhiều tệp của người khác).

## 4. Rủi ro

| Rủi ro | Chặn |
|---|---|
| Người khác vẫn sửa nền riêng trong lúc làm | bắt trôi lại ngay trước merge (D043-3); sau merge không còn bản sao để sửa |
| R-1 bị quên ⇒ 403 khắp nơi | test `authz-shadow` + làn chạy thật; kiểm thủ công đăng nhập vai kế toán trưởng trên bản diễn tập |
| Lõi cần vá trong lúc chuyển | nhánh `release/0.7` ở open-silk, bản 0.7.5…; lane T ghi "cần cho đổi nguồn: có/không" ở mỗi PR lõi |
| Hai bản `fastify` / `kysely` trong cây | `npm ls fastify kysely zod` một bản mỗi gói sau bước 2 |
