---
silk: bizcity_silk_thread@1
id: inventory.short-receipt-return
title: Nhận thiếu và chuyển trả
intent: Bên nhận ghi đủ số trên phiếu, phần thiếu lập thành phiếu chuyển trả nháp về bên gửi.
keywords: [nhận thiếu, chuyển trả, hàng đang chuyển, short receipt, return transfer]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: decided
implementation: implemented
verification: reported
acceptance: pending
sharing: library
consent_ref: [docs/silk/CONSENT.md]
requires: [inventory.stock-transfer]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->

# Silk — Nhận thiếu và chuyển trả

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Thay cách cũ để chênh lệch treo trên tài khoản hàng đang chuyển.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Bên nhận ghi đủ số lượng; phần thiếu thành phiếu trả nháp B→A | `docs/nghiem-thu/kho/NT-KHO-014-tra-phan-nhan-thieu.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#receiveTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#lapPhieuTra` |
| R02 | Lô trả lấy lô xuất sau cùng trước | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#lapPhieuTra` |
| R03 | Thiếu thêm thì thêm phiếu nháp; nhận quá số đang giữ bị từ chối | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#receiveTransfer` |
| R04 | Bỏ nhận / huỷ: phiếu trả còn nháp thì huỷ theo; phiếu trả đã xuất thì chặn | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#huyPhieuTraNhap` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#unreceiveTransfer` |
| R05 | Danh sách lệch (nhận thiếu, từ chối, đang đi quá lâu) chỉ đọc | `docs/nghiem-thu/kho/NT-KHO-015-van-hanh-kho.md` |

## Bản đồ hiện thực

- `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`, `db/migrations/0228_chuyen_kho_tra_nhan_thieu.sql`
- `apps/web/src/phan-he/kho/chuyen-kho/NhanHangModal.tsx`

## Test

`apps/api/test/nt-kho-014-tra-phan-nhan-thieu.test.ts` · `apps/api/test/phieu-chuyen-kho.test.ts`

## Bằng chứng

NT-KHO-014 ghi 3/3, phiếu chuyển kho 9/9, 93/93 cả bộ (10/12/2026). NT-KHO-015 chưa điền kết quả chạy.

## Nghiệm thu

NT-KHO-014 và NT-KHO-015 "Chờ nghiệm thu". NT-KHO-014 ghi migration 0228 chưa có dấu duyệt tại lúc viết.

## Mâu thuẫn chưa giải

Chú thích đầu tệp mã vẫn nói phần thiếu nằm lại tài khoản đang chuyển, cạnh chú thích mới theo NT-KHO-014.

## Ghi công

Theo phiếu: kiennt, yêu cầu Phòng kế toán.

## Nguồn

`docs/nghiem-thu/kho/NT-KHO-014-tra-phan-nhan-thieu.md`
