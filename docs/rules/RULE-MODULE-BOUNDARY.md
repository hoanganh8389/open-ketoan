# RULE · Ranh giới phân hệ (R-BOUND)
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk. -->
<!-- [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn. -->
<!-- [2026-10-31 08:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — R-BOUND-3 thêm chặt: ngoài Kernel đọc sổ qua bizcity_read.* / ledgerQuery, SC-KERNEL-7 chặn -->
<!-- [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — R-BOUND-1: dùng chung qua action đọc công khai (callAction / ctx.actions.call) hoặc route lắp ở phan-he/loi.ts -->
<!-- [2026-11-06 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — ma trận: ghi tệp niêm phong bằng chứng chỉ ở core/evidence-export.ts (ADR-0030 D-SEAL-2) -->

> **Cấp:** Tier 1 · **Phiên bản:** 1.0 · 2026-10-28 · **Chỉ mục:** [../00-CANON.md](../00-CANON.md)

| Mã | Luật | Kiểm bằng |
|---|---|---|
| **R-BOUND-1** | Phân hệ **không import** phân hệ khác (máy chủ lẫn giao diện). Cần dùng chung → đưa về lõi theo tiêu chí [../framework/01-CORE-MODULES.md](../framework/01-CORE-MODULES.md) §4, **gọi action đọc công khai** của phân hệ kia (`callAction` / `ctx.actions.call`, STD-MOD-3), hoặc route dùng chung lắp ở `phan-he/loi.ts` (`LEDGER`, `GOODS`) | `phan-he-ranh-gioi.test.ts` |
| **R-BOUND-2** | Phân hệ **không ghi** bảng nhân: `accounting_events*`, `posting_log`, `ledger_*`, `document_sequences`, `tax_invoices*`, `inventory_movements`, `inventory_costs`, `debt_*`. Ghi sổ chỉ bằng nộp sự việc | Grep CI |
| **R-BOUND-3** | Phân hệ **đọc** dữ liệu lõi qua service lõi hoặc view (`sales_lines`, `posted_event_payloads`…); không join trực tiếp vào cột nội bộ có thể đổi. **Sổ cái** (từ 2026-10-31, PHASES 3.7): mọi tệp ngoài Kernel — báo cáo, phân hệ, add-in, danh mục — đọc khung nhìn chỉ đọc `bizcity_read.ledger_entries` / `ledger_lines` / `ledger_balances_daily` (migration 0043) hoặc `ledgerQuery` / `ctx.ledger.query` (kernel/public.ts), **không** `FROM ledger_*` | Duyệt PR; SC-KERNEL-7 (chặn) |
| **R-BOUND-4** | Phân hệ chạy được **một mình** với lõi: `ENABLED_MODULES=<key>`; muốn số liệu phân hệ khác thì khai `includes`, không import | `phan-he.test.ts` |
| **R-BOUND-5** | Bảng riêng của phân hệ đặt tiền tố phân hệ (R-DB-6) và chỉ phân hệ đó ghi | Duyệt PR |
| **R-BOUND-6** | Gói `packages/contracts` (nhân) không chứa nghiệp vụ riêng một phân hệ. `src/mua-hang/*` hiện có là nợ kỹ thuật, chuyển ra gói riêng ở Giai đoạn 1 | Duyệt PR |
| **R-BOUND-7** | Add-in tuân như phân hệ; thêm: route chỉ dưới `/api/v1/addins/<id>` | `core/addins.ts` |
| **R-BOUND-8** | Plugin ngoài chỉ dùng HTTP + hợp đồng có phiên bản; không đọc CSDL lõi, không dùng route chưa nằm trong hợp đồng (route giao diện nội bộ có thể đổi không báo) | `bizcity_api@1` §Phạm vi |
| **R-BOUND-9** | Mỗi phân hệ có người phụ trách trong `.github/CODEOWNERS` cho **cả hai** thư mục `apps/api/src/phan-he/<key>/` và `apps/web/src/phan-he/<key>/` | Duyệt PR |
| **R-BOUND-10** | Mọi tệp `apps/api/src/**` mở đầu bằng nhãn lớp `// @bizcity-layer <lớp> <đích>` (lớp `K`, `P`, `M`, `D`, `A`, `U`; ghép bằng `+`) khớp bảng lớp [`tests/conformance/lib/layers.mjs`](../../tests/conformance/lib/layers.mjs), chép từ [REUSE-MAP §3](../standard/REUSE-MAP.md). Tệp mới: `node scripts/gan-nhan-lop.mjs --write`; tệp mới **cùng lớp / đích với tệp sẵn có cạnh nó** (vd `core/policies.ts` cạnh `core/settings.ts`, cùng `P bizcity.config`) chỉ cần thêm một dòng bảng lớp trong PR của tệp đó — làm theo khuôn đã chốt, không cần chữ chốt riêng (RULE-FLOW §3) <!-- [2026-11-07 11:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — R-BOUND-10 làm rõ: thêm dòng lớp cho tệp mới cùng lớp không phải đổi phân loại -->. Đổi phân loại: sửa REUSE-MAP + bảng lớp trong cùng PR | SC-LAYER-1 |

## Ma trận được / không được

| Hành động | Nhân | Dịch vụ lõi | Phân hệ | Add-in | Plugin ngoài |
|---|---|---|---|---|---|
| Ghi `ledger_*` | `ledgerService` | ✗ (đích) | ✗ | ✗ | ✗ |
| Tạo / sửa `accounting_events` | Event Gateway | qua `eventStore` | qua `postDocumentIn` | qua `postDocumentIn` | qua `POST /documents` |
| Sửa danh mục khung kế toán | — | ✓ (màn cấu hình) | ✗ | ✗ | ✗ |
| Tạo đối tượng, mặt hàng | — | ✓ | ✓ qua service lõi | ✓ qua service lõi | ✓ qua sự việc / `PUT` |
| Bảng CSDL riêng | — | ✓ | ✓ tiền tố | ✓ `addin_` | — |
| Thêm quyền | `core/auth.ts` | PR lõi | PR lõi | PR lõi | — |
| Thêm khoá cấu hình | registry | registry | registry (nhánh riêng) | registry (nhánh riêng) | — |
| Ghi tệp niêm phong bằng chứng (`DATA_DIR/bang-chung`) | ✗ | chỉ `core/evidence-export.ts` ([ADR-0030](../adr/ADR-0030-ban-niem-phong-bang-chung.md), SC-EVD-9) | ✗ | ✗ | ✗ |

## Ghi chú chốt: tệp chuyển lên lõi thì bỏ khỏi bảng lớp
<!-- [2026-12-08 10:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-12 A3: chữ chốt R-FLOW-2 cho thay đổi tests/conformance/lib/layers.mjs -->

Khi một tệp `apps/api/src/**` được thay bằng bản của lõi (`@bizcity/platform`, PHASE-046 app mỏng) và bị xoá khỏi app, dòng của nó trong bảng lớp [`tests/conformance/lib/layers.mjs`](../../tests/conformance/lib/layers.mjs) bị bỏ cùng PR. Không thêm nhãn lớp cho mã lõi: lõi có luật ranh giới riêng ở open-silk. S046-12 A3 (2026-12-08) bỏ bốn dòng `modules/system/{presence,evidence.routes,events.routes,findings.routes}.ts`. S046-14 lượt C (2026-12-09) bỏ hai dòng modules/help/ — đã xoá khỏi app — (lõi `@bizcity/platform/core/help` › `mountHelpRoutes`) và modules/print-templates/ — đã xoá khỏi app — (lõi `@bizcity/platform/core/print` › `mountPrintRoutes`); hai thư mục không còn tệp nào. <!-- [2026-12-09 10:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-14 lượt C: chữ chốt R-FLOW-2 cho layers.mjs -->
<!-- [2026-12-09 11:05 PM Johnny Chu - Chu Hoàng Anh] CAT-0.4.0 — bỏ dấu huyền ở hai đường dẫn đã xoá (SC-DOC-4 đọc dấu huyền là đường dẫn phải tồn tại) -->

## Ghi chú chốt: module Kernel `store-day` (BL-30)
<!-- [2026-12-24 08:10 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chữ chốt R-FLOW-2 cho dòng lớp modules/store-day/ ở tests/conformance/lib/layers.mjs -->

Cổng ghi sổ Store Day và lần chuyển sổ nằm trong Kernel: `packages/kernel/src/modules/store-day/`, lớp `K kernel/store-day` (một dòng trong bảng lớp). Như mọi module Kernel: đọc / ghi bảng sổ được, gọi cửa nạp `postDocumentIn` trực tiếp; app và phân hệ dùng qua cổng công khai `@ketoan/kernel`. Thiết kế: [BL-30-CONG-GHI-SO](../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md).

## Ghi chú chốt: module `khung-chung-tu` (BL-27)
<!-- [2026-12-27 09:23 PM Johnny Chu - Chu Hoàng Anh] BL-27 — chữ chốt R-FLOW-2 cho dòng lớp modules/khung-chung-tu/ ở tests/conformance/lib/layers.mjs -->

Vùng việc và trao đổi trên phiếu dùng chung cho mọi loại chứng từ nằm ở thư mục apps/api/src/modules/khung-chung-tu/ (đề xuất, chưa có trong mã — vào cùng PR code BL-27 lát 1), lớp `P documents` (một dòng trong bảng lớp), cùng lớp với module `documents`. Module chỉ đọc đầu phiếu trong sổ lõi `business_documents` và gọi lõi (`documentSpine.note` / `activities`, `notifyMentions`); không ghi sổ, không đổi trạng thái phiếu. Luật riêng của từng phân hệ (vd thẩm quyền duyệt xuất của kho) **không** được module import ngược: phân hệ tự đăng ký vào module qua `dangKyBuocRieng` (giữ SC-LAYER-2). Thiết kế: [bl-27-thiet-ke](../dac-ta-nghiep-vu/khong-gian-lam-viec/bl-27-thiet-ke.md).
