---
silk: bizcity_silk_thread@1
id: inventory.fefo-picking
title: Chọn lô hết hạn trước (FEFO)
intent: Ưu tiên xuất lô hết hạn sớm trước.
keywords: [FEFO, hạn dùng, cận date, xuất lô, expiry]
version: 0.3.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 6c989f417ec7cd7d7e6929bb2c55b0606d96b2fb
updated: 2026-12-15
origin: retrospective
spec: mixed
implementation: partial
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:Thuy2k, gh:H-Joyy]
related: [inventory.fifo-picking]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — ghim lại: engine.ts chỉ thêm trường phân bổ chi phí, không đổi việc chọn lô -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-14 04:44 PM Johnny Chu - Chu Hoàng Anh] Q-SILK-3 — thêm Luồng và Ví dụ minh hoạ đọc từ lot.service.ts; ghim lại: engine.ts đổi phần khác, fefoCheck giữ nguyên -->
<!-- [2026-12-15 09:50 PM Johnny Chu - Chu Hoàng Anh] MAT-16c — Silk Continuity: hàng bán bỏ lô quá hạn (NT-BH-125, Võ Hoàng 15/12); ghim lại 6c989f417 -->

# Silk — Chọn lô hết hạn trước (FEFO)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Thứ tự FEFO đã chạy. Từ 15/12/2026 **hàng bán không còn tự chọn lô đã quá hạn dùng** tại ngày chứng từ (NT-BH-125). **Cảnh báo:** chuyển kho, điều chỉnh, huỷ vẫn lấy được lô quá hạn (chủ ý); chưa chặn bán khi thiếu tồn lô, chưa kiểm lô ghi sẵn trên dòng, chưa có ngưỡng cận hạn và cách ly.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tự chọn: hạn sớm nhất trước, cùng hạn thì nhập trước | `docs/nghiep-vu/16-lo-hang.md` · `packages/kernel/src/modules/inventory/lot.service.ts#availableLots` |
| R02 | Lô ghi trên dòng được ưu tiên hơn thứ tự tự chọn | `packages/kernel/src/modules/inventory/lot.service.ts#allocateLots` |
| R03 | Cảnh báo khi trả nhà cung cấp / xuất quà chọn lô hạn muộn hơn | `modules/mua-hang/domain/src/engine.ts#fefoCheck` |
| R04 | Khuyến mại hàng cận hạn chỉ giảm phần lấy từ lô cận hạn (đợt trích này chưa mở mã) | `docs/nghiem-thu/ban-hang/NT-BH-064-khuyen-mai-theo-lo-han-dung.md` |
| R05 | Hàng bán bỏ lô có hạn dùng trước ngày chứng từ; lô hết hạn đúng ngày bán vẫn lấy. Chuyển kho, điều chỉnh, huỷ vẫn lấy lô quá hạn | `packages/kernel/src/modules/inventory/lot.service.ts#availableLots` · `docs/nghiem-thu/ban-hang/NT-BH-125-phieu-z-doanh-thu-lam-tron-lo-het-han.md` |
| R06 | Chặn bán khi thiếu tồn lô, kiểm lô ghi sẵn trên dòng, loại lô cách ly, ngưỡng cận hạn 30 ngày — chưa có mã | `docs/nghiem-thu/ban-hang/NT-BH-125-phieu-z-doanh-thu-lam-tron-lo-het-han.md` · `docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/30-FIFO-FEFO-VAN-HANH-KHO.md` |

## Luồng

Đường tự chọn lô của một dòng xuất, theo `packages/kernel/src/modules/inventory/lot.service.ts#allocateLots`.

1. Dòng đã ghi số lô hoặc hạn dùng thì lấy đúng lô đó và dừng; chưa ghi thì đi tiếp (R02)
2. Gom các lô còn tồn của mặt hàng ở đúng chi nhánh và kho, tính tới ngày chứng từ; hàng bán thì bỏ lô có hạn trước ngày chứng từ (R01, R05)
3. Xếp hạn sớm trước, lô không ghi hạn xếp cuối; cùng hạn thì lô nhập trước đứng trước (R01)
4. Lấy lần lượt từng lô còn lại cho tới đủ số cần; chuyển kho, điều chỉnh, huỷ vẫn lấy cả lô quá hạn (R01, R05)
5. Vẫn thiếu thì phần thiếu ghi vào phần không lô và đánh dấu thiếu; hàng bán chỉ còn lô quá hạn cũng đi nhánh này, lô quá hạn giữ nguyên tồn (R05)

## Ví dụ minh hoạ

Ngày chứng từ 2026-12-14, cần xuất 8, dòng không ghi lô. Dữ liệu giả định.

| Lô | Hạn dùng | Tồn | Phiếu bán lấy | Phiếu chuyển kho lấy | Ghi chú |
|---|---|---|---|---|---|
| LOT-001 | 2026-11-30 | 5 | 0 | 5 | quá hạn: bán bỏ qua (R05), chuyển kho vẫn lấy trước |
| LOT-002 | 2027-03-31 | 10 | 8 | 3 | đủ số thì dừng |
| LOT-003 | không ghi hạn | 4 | 0 | 0 | xếp cuối |

## Test

`apps/api/test/lo-hang.test.ts` (có nhóm "NT-BH-125 — bán bỏ qua lô quá hạn dùng") · `apps/api/test/mua-hang-loi-30-10.test.ts`. Đợt cập nhật này không chạy lại test.

## Nghiệm thu

NT-BH-064 "Đã chốt"; `docs/nghiem-thu/ban-hang/NT-BH-115-han-dung-cho-bot.md` "Đang làm"; NT-BH-125 (phần bán bỏ lô quá hạn) "Chờ nghiệm thu (chốt 15/12/2026)". Không thấy phiếu cho riêng thứ tự chọn lô FEFO.

## Dùng lại

Với ngành hạn dùng (dược, thực phẩm) đã có lớp đầu: bán không tự lấy lô quá hạn. Trước khi coi là đạt còn phải có R06 (chặn bán khi thiếu lô, kiểm lô ghi sẵn trên dòng, cách ly, cận hạn).

## Lịch sử

- 15/12/2026: 0.3.0, hàng bán bỏ lô quá hạn (R05 mới theo NT-BH-125); việc còn thiếu chuyển sang R06. Ghim lại `6c989f417`.
- 14/12/2026: 0.2.0, thêm Luồng và Ví dụ minh hoạ.

## Ghi công

Theo tài liệu: Thủy (engine lô); Võ Hoàng (NT-BH-064, 115, 125: bán bỏ lô quá hạn).

## Nguồn

`docs/nghiep-vu/16-lo-hang.md`
