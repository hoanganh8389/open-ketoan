---
silk: bizcity_silk_thread@1
id: catalog.combo-identity
title: Định danh combo và quà tặng
intent: Định danh combo và quà theo phiên bản, giữ nguồn quà mà không tạo thêm mặt hàng.
keywords: [combo, quà tặng, khuyến mại, gift, bundle]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: decided
implementation: spec-only
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:hoanganh8389]
requires: [catalog.item-identity]
related: [inventory.fifo-costing]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-14 09:29 PM Johnny Chu - Chu Hoàng Anh] MAT-13 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->

# Silk — Định danh combo và quà tặng

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Mới có luật, ADR và hợp đồng nháp; **chưa có mã cho bất kỳ quy tắc nào dưới đây**.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | `combo_id` không phải `item_id`; thành phần là mặt hàng có sẵn; không tạo mã cho bao bì hay tỷ lệ tặng — chưa có mã | `docs/rules/RULE-COMBO.md` · `docs/adr/ADR-0035-combo-identity-phan-kho-nguon-qua.md` |
| R02 | Phiên bản đã phát hành không sửa; dòng chứng từ giữ ảnh chụp `combo_id@version#hash` — chưa có mã | `docs/contracts/BIZCITY-COMBO-v1.md` |
| R03 | Ghép, tách, đổi mục đích giữ nguyên số lượng theo mặt hàng, lô, đơn vị — chưa có mã | `docs/rules/RULE-COMBO.md` |
| R04 | Mỗi dòng quà truy được về dòng nhập, chứng từ gốc, lô và phân bổ giá trị — chưa có mã | `docs/rules/RULE-COMBO.md` |
| R05 | Một sự thật kế toán: engine tồn giữ số lượng và giá trị, chỉ kernel ghi sổ — chưa có mã | `docs/rules/RULE-COMBO.md` |

## Kế hoạch

`docs/phases/PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md`. Phần giá trị chờ lớp giá vốn của PHASE-032.

## Đừng nhầm

Đã có khuyến mại theo mã hàng ở `apps/api/src/modules/system/rule-contracts/sale-promo.ts` và cờ giá vốn hàng tặng. Đó **không** phải định danh combo.

## Mâu thuẫn chưa giải

README phase dẫn hợp đồng 0.1.0-draft; hợp đồng và luật ghi 0.2.0-draft.

## Ghi công

Theo tài liệu: chủ dự án Johnny Chu chốt 17/11/2026.

## Nguồn

`docs/rules/RULE-COMBO.md`
