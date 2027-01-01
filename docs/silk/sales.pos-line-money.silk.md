---
silk: bizcity_silk_thread@1
id: sales.pos-line-money
title: Tiền một dòng bán tại quầy và tiền hoàn
intent: Giá niêm yết đã gồm VAT; mỗi dòng tách chưa thuế / thuế theo đồng, tổng đơn cộng các dòng; hoàn từng phần không bao giờ lệch tổng dòng.
keywords: [giá gốc trước thuế, price before tax, POS, bán lẻ, VAT, giá gồm thuế, làm tròn, tiền hoàn, trả hàng, line money, refund rounding]
version: 0.2.1
language: vi
repo: hoanganh8389/open-ketoan
commit: 6ebfa3d6881574eb9cec942f63bafbe320756f9e
updated: 2027-01-01
origin: retrospective
spec: mixed
implementation: partial
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:H-Joyy, gh:hoanganh8389]
related: [pricing.fixed-selling-price, loyalty.sale-doc-points]
---

<!-- [2026-12-16 09:22 AM Johnny Chu - Chu Hoàng Anh] MAT-16e — sợi trích từ mã module pos để làm mốc cho open-kiot dẫn sang (Cross-repo Composition); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-16 09:36 AM Johnny Chu - Chu Hoàng Anh] MAT-16e — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-16 03:04 PM Johnny Chu - Chu Hoàng Anh] MAT-14 — silk reconcile trên main: R02 dẫn cả tệp; dẫn hàm computeOrder -->
<!-- [2026-12-19 11:55 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại 0b3716a19: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — EVOLVE 0.2.0: máy bán tính từ giá trước thuế đã duyệt, chưa có mã (KT-MOI-E-2) -->

# Silk — Tiền một dòng bán tại quầy và tiền hoàn

> Bản nháp trích từ mã tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Máy bán và sổ phải ra cùng một số đến từng đồng: tiền dòng, thuế dòng, tổng đơn, và mọi lần hoàn tiền cộng lại đúng bằng tiền dòng khi khách trả hết.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | **Mã hôm nay; R05 đã được duyệt để thay giá gốc.** Giá bán đã gồm VAT. Tiền dòng gồm thuế = làm tròn (giá × SL − giảm); chưa thuế = làm tròn (số chưa làm tròn đó ÷ (1 + thuế suất)); thuế = gồm thuế − chưa thuế, không làm tròn riêng | `modules/pos/api/domain/order.ts#lineMoney` |
| R02 | invariant | Tổng đơn = cộng chưa thuế và thuế của các dòng đã làm tròn; không làm tròn lại tổng | `modules/pos/api/domain/order.ts#computeOrder` |
| R03 | invariant | Hoàn một phần dòng = làm tròn (tiền dòng × SL trả ÷ SL bán), tính riêng từng lần; lần trả nốt hoàn đúng phần còn lại (tiền dòng − đã hoàn), nên tổng các lần hoàn bằng tiền dòng | `modules/pos/api/domain/returns.ts#refundFor` |
| R04 | invariant | Tách tiền hoàn: lần trả nốt lấy phần chưa thuế còn lại của dòng; lần khác chưa thuế = làm tròn (tiền hoàn ÷ (1 + thuế suất)); thuế = tiền hoàn − chưa thuế | `modules/pos/api/domain/returns.ts#splitRefund` |
| R05 | decision | **Đã duyệt 01/01/2027, chưa có mã (KT-MOI-E-2).** Máy bán tính từ giá trước thuế: giá khách trả = giá trước thuế × (1 + mức thuế tại ngày bán), làm tròn theo luật của bảng giá. Giữ R02: làm tròn từng dòng, tổng là cộng các dòng. Trả hàng theo giá và mức thuế đã chụp trên đơn gốc. Kế toán và Kiot phải đổi cùng bộ mẫu từng đồng | [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md) · hàm phải đổi: `modules/pos/api/domain/order.ts#lineMoney` |

## Cảnh báo

- R01–R04 đã có mã. `implementation: partial` là vì R05 chưa có mã, không phải phần cũ bị hỏng.
- Voucher đổi điểm hôm nay vẫn trừ vào dòng trước khi tách thuế; khi thành hình thức thanh toán thì theo `loyalty.sale-doc-points` R07.
- R05 là chính sách của dự án, không phải xác nhận đúng luật thuế.

## Test

`modules/pos/test/order.test.ts` (khối "NT-BH-004 — tiền dòng tách thuế như máy bán") · `modules/pos/test/returns.test.ts`

## Nghiệm thu

Không thấy phiếu nghiệm thu riêng cho phần tiền.

## Dùng lại

open-kiot (hoanganh8389/open-kiot, gói retail-kernel, tệp money.ts) dùng cùng R01, R02, R03 (xem sợi `retail.line-money` của open-kiot). Trước 26/12/2026 Kiot hoàn theo luỹ kế; nay hoàn từng lần như R03.

## Lịch sử

- 01/01/2027: 0.2.1, sửa mục Dùng lại: Kiot đã hoàn từng lần như R03 từ 26/12/2026. Luật không đổi. <!-- [2027-01-01 07:21 PM Johnny Chu - Chu Hoàng Anh] OSFL-F — sửa theo lượt soát độc lập -->
- 01/01/2027: 0.2.0 (EVOLVE), theo quyết định của chủ dự án: thêm R05. Không đổi mã, không chạy lại test.
- 16/12/2026: 0.1.1, R02 dẫn đúng hàm `computeOrder` thay cả tệp (tệp đổi vì NT-BH-127 cờ Xuất VAT, không chạm R02). Ghim lại `de439d59d` (main).
- 16/12/2026: 0.1.0, trích từ mã tại `a39d30389`.
- 16/12/2026: chủ dự án đồng ý công bố cả nội dung (`docs/silk/CONSENT.md`); quy tắc không đổi.

## Ghi công

Theo lịch sử Git: Võ Hoàng viết `lineMoney`, `refundFor`, `splitRefund` (NT-BH-004, NT-BH-005, 11/2026).

## Nguồn

`modules/pos/api/domain/order.ts` · `modules/pos/api/domain/returns.ts`
