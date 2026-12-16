---
silk: bizcity_silk_thread@1
id: inventory.fifo-picking
title: Chọn lô nhập trước (FIFO)
intent: Dòng xuất không ghi lô thì tự lấy lô, nhập trước chỉ dùng cho lô không hạn hoặc cùng hạn.
keywords: [FIFO, xuất lô, chọn lô, picking, lot]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: mixed
implementation: partial
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:Thuy2k]
related: [inventory.fefo-picking, inventory.fifo-costing]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — thêm loại quy tắc và cảnh báo lô hết hạn -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:08 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — silk reconcile báo quy tắc bị chạm; đọc diff, cập nhật quy tắc, ghim lại b68e8fe61 -->

# Silk — Chọn lô nhập trước (FIFO)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Việc chọn lô (vật lý), khác với giá vốn (R-INV-5). Chưa có tuỳ chọn luật FIFO để chọn.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | exception | Lô ghi trên dòng chứng từ được ưu tiên | `docs/nghiep-vu/16-lo-hang.md` · `packages/kernel/src/modules/inventory/lot.service.ts#allocateLots` |
| R02 | policy | Không ghi lô: xếp theo hạn dùng, rồi ngày nhập đầu, rồi id | `packages/kernel/src/modules/inventory/lot.service.ts#availableLots` · `apps/api/src/modules/lots/lots.service.ts#suggestLots` |
| R03 | invariant | Phạm vi là chi nhánh và kho của dòng | `packages/kernel/src/modules/inventory/lot.service.ts#availableLots` |
| R04 | exception | Thiếu lô thì vào lô không số; với hàng bán, chỉ còn lô quá hạn cũng đi nhánh này (R06) | `packages/kernel/src/modules/inventory/lot.service.ts#allocateLots` |
| R06 | policy | Hàng bán bỏ lô có hạn dùng trước ngày chứng từ; chuyển kho, điều chỉnh, huỷ vẫn lấy (xem `inventory.fefo-picking` R05) | `packages/kernel/src/modules/inventory/lot.service.ts#availableLots` · `docs/nghiem-thu/ban-hang/NT-BH-125-phieu-z-doanh-thu-lam-tron-lo-het-han.md` |
| R05 | policy | Tuỳ chọn luật FIFO qua `core.inventory.lot_picking@1` — chưa có mã | `docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/30-FIFO-FEFO-VAN-HANH-KHO.md` |

## Bản đồ hiện thực

- `packages/kernel/src/modules/inventory/lot.service.ts`, `db/migrations/0098_lo_hang.sql`
- `apps/web/src/features/lots/TonTheoLoPage.tsx`

## Test

`apps/api/test/lo-hang.test.ts`

## Cảnh báo

- Chọn lô FIFO là việc vật lý; giá vốn đang là bình quân gia quyền tháng (`inventory.fifo-costing`). Đừng suy giá vốn từ thứ tự lô.
- Hàm chọn lô chưa loại lô đã hết hạn; lô hết hạn có hạn sớm nhất nên được lấy trước (`packages/kernel/src/modules/inventory/lot.service.ts#availableLots`). Ngành dược, thực phẩm phải xử lý trước khi dùng lại.

## Mâu thuẫn chưa giải

Nhãn lưu là `how='fifo'` trong khi thứ tự thực tế là hạn trước.

## Lịch sử

- 15/12/2026: 0.2.0, thêm R06 (bán bỏ lô quá hạn, NT-BH-125); R04 nói rõ nhánh chỉ còn lô quá hạn. R01–R03 không đổi. Ghim lại `b68e8fe61` sau `silk reconcile`.

## Ghi công

Theo tài liệu: Nguyễn Văn Thủy (engine lô); Võ Hoàng (NT-BH-125: bán bỏ lô quá hạn).

## Nguồn

`docs/nghiep-vu/16-lo-hang.md`
