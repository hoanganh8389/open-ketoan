---
silk: bizcity_silk_thread@1
id: catalog.item-identity
title: Định danh mặt hàng
intent: Mỗi mặt hàng có định danh bất biến; mã và tên đổi được, gộp được mà không đứt lịch sử.
keywords: [định danh, mặt hàng, mã hàng, item_id, SKU, item identity, gộp mã]
version: 0.1.2
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: decided
implementation: partial
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:hoanganh8389, gh:Thuy2k]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — thêm loại quy tắc để nạp dần -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:08 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — silk reconcile báo quy tắc bị chạm; đọc diff, cập nhật quy tắc, ghim lại b68e8fe61 -->

# Silk — Định danh mặt hàng

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Nền cho mọi nghiệp vụ hàng hoá. Phần lớn đã có mã; một số việc của PHASE-024 còn mở.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | `item_id`, đơn vị, ngày tạo không đổi; không xoá mặt hàng, chỉ ngừng | `docs/rules/RULE-ITEM.md` · `db/migrations/0065_mat_hang_dinh_danh.sql#items_guard` |
| R02 | invariant | Mã chỉ thêm, có ngày hiệu lực; một mã tại một ngày trỏ đúng một mặt hàng | `docs/adr/ADR-0017-dinh-danh-hang-hoa-bat-bien.md` · `db/migrations/0065_mat_hang_dinh_danh.sql#item_codes_guard` |
| R03 | policy | Đổi mã, thêm mã, ngừng mã, phân loại, gộp đều qua action `core.item.*` | `apps/api/src/modules/catalog/item.actions.ts` |
| R04 | invariant | Dòng gửi cả `sku` và `itemId` trỏ hai mặt hàng khác nhau thì từ chối | `packages/kernel/src/modules/documents/document.service.ts#resolveLineItems` · `packages/kernel/src/modules/masterdata/item-resolver.ts` |
| R05 | policy | Mã lạ: theo cấu hình đơn vị, tự tạo kèm nhắc hoặc giữ ở mặt hàng nháp | `docs/nghiep-vu/10-dinh-danh-mat-hang.md` · `packages/kernel/src/modules/intake/draft-items.ts#createDraftItemsFromLines` |

## Test

`apps/api/test/item-master.test.ts` · `apps/api/test/golden-chuyen-kho-doi-ma.test.ts`

## Nghiệm thu

Không thấy phiếu. ADR-0017 "Chấp nhận về nguyên tắc"; còn chờ chữ ký kế toán trưởng cho đặc tả K3.

## Việc mở

`docs/phases/PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md`

## Mâu thuẫn chưa giải

- Đầu `docs/rules/RULE-ITEM.md` ghi "chưa có mã" trong khi trigger, resolver, action đã có.
- ADR-0017 cho mặc định tự tạo mã, nhẹ hơn câu "mã lạ vào tiền kiểm" ở README phase.

## Dùng lại

Lõi framework có UIF; ứng dụng mới dùng định danh bất biến, không lấy mã hàng làm khoá ngoại ở bảng sổ.

## Lịch sử

- 15/12/2026: 0.1.2, quy tắc không đổi; R04 dẫn đúng hàm `resolveLineItems` thay cả tệp (tệp đổi vì bảng lương PHASE-044 B3, không chạm R04). Ghim lại `b68e8fe61`.

## Ghi công

Theo tài liệu: chủ dự án yêu cầu 02/11/2026; Johnny Chu (thiết kế), Nguyễn Văn Thủy (action, resolver).

## Nguồn

`docs/nghiep-vu/10-dinh-danh-mat-hang.md`
