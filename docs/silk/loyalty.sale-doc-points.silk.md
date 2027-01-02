---
silk: bizcity_silk_thread@1
id: loyalty.sale-doc-points
title: Điểm thành viên trên phiếu bán BH10 / phiếu trả BH11 (NT-BH-130)
intent: Khớp điểm theo mã đối tượng của phiếu như máy bán: tích, đổi quà / voucher; bỏ duyệt thì đảo; phiếu trả hoàn theo tỉ lệ. Voucher đổi điểm hôm nay là chiết khấu thương mại 5211; đã duyệt đổi sang hình thức thanh toán (3387), chưa có mã.
keywords: [voucher đổi điểm là thanh toán, 3387, doanh thu chờ phân bổ, NT-BH-091, points as tender, tích điểm, đổi điểm, voucher đổi điểm, 5211, POS-VOUCHER-DIEM, loyalty, BH10, BH11, hoàn điểm]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 6ebfa3d6881574eb9cec942f63bafbe320756f9e
updated: 2027-01-01
origin: retrospective
spec: mixed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [sales.manual-sale-doc, sales.pos-line-money]
contributors: [gh:H-Joyy, gh:hoanganh8389]
---

<!-- sinh bằng silk.mjs new; trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — EVOLVE 0.2.0: voucher đổi điểm là hình thức thanh toán, điểm chỉ dùng trong cùng sổ; đã duyệt, chưa có mã -->

# Silk — Điểm thành viên trên phiếu bán BH10 / phiếu trả BH11 (NT-BH-130)

## Ý định

Khớp điểm theo mã đối tượng của phiếu như máy bán: tích, đổi quà / voucher; voucher đổi điểm hôm nay là chiết khấu thương mại 5211, đã duyệt đổi sang hình thức thanh toán (R07); bỏ duyệt thì đảo; phiếu trả hoàn theo tỉ lệ.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Khách là mã đối tượng của phiếu; khách lẻ không tích điểm, đổi điểm phải là khách thành viên; điểm khoá theo phiên bản sổ; không tích cho quà và dòng phí ship; mỗi việc chỉ làm một lần | `modules/loyalty/api/subscribers/phieu-ban-doc.ts#onRecorded` |
| R02 | Lưu phiếu thì thêm / bớt dòng quà đổi điểm cho khớp; duyệt thì hỏi lại báo giá điểm, đổi không được hoặc thiếu dòng quà thì chặn duyệt | `modules/phieu-ban/api/diem.ts#quaDiemThieu` |
| R03 | **Mã hôm nay; R07 đã được duyệt để thay.** Voucher đổi điểm áp sau khuyến mại và voucher hãng: chia theo tiền gồm thuế của dòng bán thành chiết khấu trước thuế từng dòng; phần trước thuế vào phiếu kế toán POS-VOUCHER-DIEM (Nợ 5211 / Có 511) để doanh thu đủ giá; phiếu không còn gì để giảm thì chặn duyệt; sổ từ chối phiếu kế toán không chặn duyệt | `modules/phieu-ban/api/diem.ts#apVoucherDiem` |
| R04 | Huỷ / đảo phiếu bán đã duyệt: đảo điểm tích còn lại, trả điểm đã đổi, khoá voucher phát chưa dùng, voucher khách đã dùng được dùng lại; huỷ phiếu kế toán 5211, phiếu về dòng trước voucher | `modules/phieu-ban/api/diem.ts#goVoucherDiem` |
| R05 | Phiếu trả hàng hoàn điểm theo tỉ lệ tiền trả trên lượt tích của phiếu gốc; đảo phần voucher trước thuế theo tỉ lệ số lượng trả (POS-VOUCHER-DIEM-TRA); huỷ phiếu trả thì trả lại điểm đã hoàn | `modules/phieu-ban/api/diem.ts#diemNetTra` |
| R06 | Phiếu điều chỉnh chép từ phiếu đã ghi sổ dùng chiết khấu trước voucher điểm, để không trừ voucher hai lần | `modules/phieu-ban/api/domain/doc.ts#computeDoc` |
| R07 | **Đã duyệt 01/01/2027, chưa có mã.** Voucher đổi điểm là hình thức thanh toán ở phiếu bán và máy bán: doanh thu, thuế, hoá đơn tính trên giá đủ; dùng điểm ghi Nợ 3387 / Có 1311. Bỏ phiếu 5211 của R03. Voucher cửa hàng phát vẫn là giảm giá | `docs/nghiem-thu/ban-hang/NT-BH-091-hach-toan-diem-3387.md` §3, §4 |
| R08 | **Đã duyệt 01/01/2027, chưa có mã.** Lúc tích ghi Nợ 5111 / Có 3387 bằng số điểm × giá trị một điểm; điểm hết hạn hoặc bị trừ khi trả hàng ghi Nợ 3387 / Có 5111. Phải lên **cùng lúc** với R07, làm lệch thì số dư 3387 sai | `docs/nghiem-thu/ban-hang/NT-BH-091-hach-toan-diem-3387.md` §1, §3, §6 |
| R09 | **Đã duyệt 01/01/2027, chưa có mã chặn riêng (GIA-Q5).** Điểm chỉ dùng trong cùng một sổ. Dùng khác sổ thì chờ kế toán có bút toán đối trừ. Nhiều chi nhánh chung một sổ không bị ảnh hưởng | `docs/nghiem-thu/ban-hang/NT-BH-091-hach-toan-diem-3387.md` §4 |

## Hôm nay và sau khi đổi

Đơn 110.000 đồng gồm thuế 10%, voucher đổi điểm 11.000 đồng; số minh hoạ.

| | Doanh thu thuần | Thuế | Khách trả |
|---|---:|---:|---:|
| Mã hôm nay (R03) | 90.000 (Có 511 100.000, Nợ 5211 10.000) | 9.000 | 99.000 |
| Sau khi có mã (R07) | 100.000 | 10.000 | 99.000 |

- Máy bán hôm nay cũng chia voucher vào dòng rồi nộp phiếu 5211: `modules/pos/api/domain/point-voucher.ts`.
- Không nơi nào trong `modules`, `packages` ghi tài khoản 3387 cho điểm.
- Phía Kiot: [retail.point-redemption](https://github.com/hoanganh8389/open-kiot/blob/main/docs/silk/retail.point-redemption.silk.md) R04 (hôm nay), R07, R08. Kiot chỉ gửi kiểu mới khi Kế toán đã nhận được cả lúc tích lẫn lúc dùng.

## Chưa quyết

- Q01: kế toán xem lại bốn mặc định ở NT-BH-091 §5; chưa có chữ ký. Đây là chính sách của dự án, không phải xác nhận đúng luật thuế.
- Q02: bút toán đối trừ khi dùng điểm khác sổ. Chưa có thì R09 giữ nguyên.
- Q03 (GIA-Q4): thuế của quà đổi điểm, xem `sales.no-invoice-lines` Q01.

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan#1972@6f15481e9b09c9ad2c3956457b2a30beb3aaac32

## Lịch sử

- 2026-12-19: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan#1972@6f15481e9b09c9ad2c3956457b2a30beb3aaac32; không tính là bằng chứng native (UIU-05b).
- 2027-01-01: 0.2.0 (EVOLVE), theo quyết định của chủ dự án: thêm R07–R09, R03 ghi rõ là mã hôm nay. Nguồn: [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md), NT-BH-091. Không đổi mã.

## Nguồn

- `docs/nghiem-thu/ban-hang/NT-BH-091-hach-toan-diem-3387.md`
- `modules/pos/api/domain/point-voucher.ts`
- `modules/loyalty/api/subscribers/phieu-ban-doc.ts`
- `modules/phieu-ban/api/diem.ts`
- `modules/phieu-ban/api/domain/doc.ts`
