---
silk: bizcity_silk_thread@1
id: inventory.fifo-costing
title: Giá vốn FIFO
intent: Tính giá xuất kho theo lớp nhập trước; hiện phần mềm chạy bình quân gia quyền tháng, chưa có FIFO.
keywords: [FIFO, giá vốn, tính giá, bình quân gia quyền, costing]
version: 0.1.1
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: mixed
implementation: spec-only
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
related: [inventory.fifo-picking]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-14 09:29 PM Johnny Chu - Chu Hoàng Anh] MAT-13 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->

# Silk — Giá vốn FIFO

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Sợi này ghi để người sau không tưởng FIFO giá vốn đã có. Cái đang chạy là bình quân gia quyền tháng. Chọn phương pháp bằng chính sách có phiên bản chưa hiện thực.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đang áp dụng: bình quân gia quyền theo tháng và nhóm giá vốn | `docs/adr/ADR-0021-accounting-continuity-lien-tuc-ke-toan.md` · `docs/rules/RULE-INVENTORY.md` · `packages/kernel/src/modules/inventory/costing.service.ts` |
| R02 | Chưa biết giá lúc ghi sổ thì để dòng chờ, lượt tính giá tháng điền | `docs/rules/RULE-LEDGER.md` · `packages/kernel/src/modules/ledger/ledger.service.ts#overwriteCostPairs` |
| R03 | Hai công thức (nội bộ / thuế) | `packages/accounting-contracts/src/costing-formula.ts#COST_FORMULAS` |
| R04 | Chọn FIFO / bình quân / đích danh qua `core.costing.method@1` — chưa có mã | `docs/rules/RULE-INVENTORY.md` · `docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md` |

## Test

Cho bình quân (không phải FIFO): `apps/api/test/costing.test.ts`.

## Lịch sử

14/12/2026 đọc lại mã: vẫn bình quân gia quyền tháng. `costing.service.ts` chỉ thêm chỗ gọi ghi lại bảng giá tự động sau khi tính (NT-DM-024), không đổi cách tính.

03/11/2026 ADR-0021 chọn FIFO mặc định rồi đổi cùng ngày sang bình quân tháng; FIFO / FEFO chuyển sang việc chọn lô.

## Dùng lại

Giá vốn là việc của kernel. Không REGENERATE một bộ tính giá hay sổ riêng trong module hoặc app khác.

## Nguồn

`docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/00-MASTER-PLAN.md` · `docs/huong-dan/tinh-gia-von.md`
