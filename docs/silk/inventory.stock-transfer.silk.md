---
silk: bizcity_silk_thread@1
id: inventory.stock-transfer
title: Chuyển kho (KHO01)
intent: Chuyển hàng giữa kho hoặc chi nhánh: đầu xuất ghi xuất, đầu nhận xác nhận số thực nhận, giá trị đi qua hàng đang chuyển.
keywords: [chuyển kho, KHO01, hàng đang chuyển, stock transfer, nhận hàng]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: mixed
implementation: partial
verification: reported
acceptance: pending
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:Thuy2k]
requires: [catalog.item-identity, accounting.posting-traceability]
related: [inventory.transfer-request, inventory.short-receipt-return]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — thêm loại quy tắc để nạp dần -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:08 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — silk reconcile báo quy tắc bị chạm; đọc diff, cập nhật quy tắc, ghim lại b68e8fe61 -->

# Silk — Chuyển kho (KHO01)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Phiếu chuyển hai đầu. Đã có mã cho chuyển nội bộ; cặp mua bán giữa hai pháp nhân (R-INV-8) chưa có.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | Hai vế sổ: xuất Nợ 1579 (13681 khi khác đơn vị hạch toán) / Có 1561; nhận Nợ 1561 / Có 1579 | `docs/nghiep-vu/17-chuyen-kho.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postOut` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postIn` |
| R02 | invariant | Kho đi khác kho đến; cùng chi nhánh phải khác kho; mã tạm "~" không chuyển tới shop | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#validate` |
| R03 | policy | Âm kho theo chính sách `bizcity.kho.negative_stock`: mặc định cảnh báo, `block` thì chặn | `docs/nghiem-thu/kho/NT-KHO-003-chan-xuat-am.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#chanXuatAm` |
| R04 | policy | Tách hàng không xuất VAT: dòng bỏ tích "Xuất VAT" (thay cột Z cũ) sang phiếu Z số = số phiếu + "Z", lý do `KHONG-HD`, là chứng từ con; mọi dòng không xuất thì chính phiếu thành phiếu Z; chỉ tách ở phiếu nháp; còn dòng chưa tách thì không duyệt xuất | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#tachZTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#chuaTachZ` · `docs/nghiem-thu/ban-hang/NT-BH-124-xuat-vat-tren-dong.md` |
| R05 | invariant | Đầu nhận kế thừa đúng lô đầu xuất đã ra | `docs/nghiep-vu/16-lo-hang.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postIn` |
| R06 | policy | Khác pháp nhân phải có cặp bán / mua nội bộ — chưa có mã | `docs/rules/RULE-INVENTORY.md` |

## Luồng

`draft → shipped → received`; `rejected`; `cancelled`; luồng điều chỉnh và bỏ nhận.

## Bản đồ hiện thực

- `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`
- `db/migrations/0099_phieu_chuyen_kho.sql`, `db/migrations/0145_chuyen_kho_nhap_dieu_chinh.sql`
- `apps/web/src/phan-he/kho/chuyen-kho/`
- Hướng dẫn: `docs/huong-dan/kho-phieu-chuyen-kho.md`

## Test

`apps/api/test/phieu-chuyen-kho.test.ts` · `apps/api/test/chan-xuat-am.test.ts` · `apps/api/test/golden-chuyen-kho-doi-ma.test.ts`

## Bằng chứng

`docs/nghiem-thu/kho/NT-KHO-003-chan-xuat-am.md` ghi chan-xuat-am 7/7 và 126 test liên quan đạt (27/11/2026). Chưa chạy lại.

## Nghiệm thu

NT-KHO-003 "Chờ nghiệm thu" (phần trả hàng mua MH11 chưa làm); `docs/nghiem-thu/kho/NT-KHO-005-acc83-tach-chuyen-kho.md` "Chờ nghiệm thu". Không thấy phiếu cho cả KHO01.

## Lịch sử

10/11/2026 bản đầu; 15/11 thêm nháp; 27/11 chặn âm; 10/12 trả phần nhận thiếu; 11–12/12 tách Z; 15/12 (0.2.0) dòng cần tách là dòng bỏ tích Xuất VAT (NT-BH-124), ghim lại `b68e8fe61` sau `silk reconcile`.

## Mâu thuẫn chưa giải

- `docs/nghiep-vu/17-chuyen-kho.md` còn chữ cũ "ghi phiếu = xuất" cạnh luồng nháp mới.
- R-INV-8 mô tả cặp nội bộ mà mã chưa có.

## Dùng lại

Đi qua KHO01 và cửa ghi sổ có thẩm quyền. Không tự ghi bảng kho hay bút toán trong module khác.

## Ghi công

Theo tài liệu: Nguyễn Văn Thủy (nghiệp vụ 17, tách Z); kiennt, yêu cầu Phòng kế toán (NT-KHO-003, 005); Võ Hoàng (NT-BH-124: Xuất VAT trên dòng).

## Nguồn

`docs/nghiep-vu/17-chuyen-kho.md`
