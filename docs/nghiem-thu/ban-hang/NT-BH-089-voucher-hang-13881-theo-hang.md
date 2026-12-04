# NT-BH-089 · Voucher hãng ghi phải thu hãng 13881 theo đối tượng hãng
<!-- [2026-12-04 04:05 PM khanhtd] NGHIEM-THU — tạo phiếu từ câu trả lời của kế toán TGS 04/12 về voucher hãng (V-01 bàn giao BH21) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — Voucher (`modules/voucher`), máy bán (`modules/pos`), DM05 Hình thức thanh toán |
| Màn hình | BH21 Voucher (đợt hãng phát); DM05; máy bán (bước thanh toán nhập mã) |
| Bộ phận yêu cầu | Kế toán (chốt cách ghi voucher hãng, 04/12/2026) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — kế toán TGS chốt 04/12/2026 (Khánh hỏi, V-01 của bàn giao BH21); test API đạt <!-- [2026-12-04 04:50 PM khanhtd] NGHIEM-THU — test đạt, tài liệu đã sửa (đóng góp) --> |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Khách dùng voucher do hãng phát (vd Abbott 50.000đ) để trả tiền đơn: cửa hàng ghi doanh thu đủ, phần voucher là tiền **hãng phải trả lại**. Kế toán chốt:

- Ghi **phải thu hãng**, dùng **chung một tài khoản 13881**, theo dõi riêng từng hãng **theo đối tượng công nợ**.
- Lúc bán: doanh thu đủ; phần voucher **Nợ 13881 (đối tượng là hãng) / Có 1311 (khách hàng)**.

Phần mềm đã ghi đúng như vậy (NT-BH-026: voucher hãng là một dòng thanh toán theo hình thức thanh toán của đợt). Tài liệu hướng dẫn còn ghi voucher vào 3387 — sai với chốt này. Phiếu này sửa tài liệu và khoá cách ghi bằng test.

## 2. Khai báo trước

- Hãng là một đối tượng (vd `NCC-ABBOTT`).
- DM05: **mỗi hãng một hình thức thanh toán** (vd `VC-ABBOTT` "Voucher Abbott"): tài khoản tiền **13881**, **Đối tượng nhận hộ = hãng**.
- BH21: đợt voucher do hãng phát chọn hãng phát và hình thức thanh toán vừa khai.

## 3. Các bước thao tác

1. Máy bán CN01, khách A, giỏ 30.000đ, nhập mã voucher Abbott 50K → Thanh toán.

## 4. Kết quả mong đợi

| Bước | Kết quả |
|---|---|
| 1 | Đơn trừ 30.000đ bằng voucher hãng (phần dư mất). Doanh thu ghi đủ (27.778 + thuế 2.222). Bút toán thu: **Nợ 13881 chi tiết `NCC-ABBOTT` 30.000 / Có 1311 chi tiết khách A 30.000**. Không có dòng 13881 nào gắn đối tượng khác hãng |

## 5. Mặc định đã áp / ngoài phạm vi

- **Không sửa code**: cách ghi đã đúng; chỉ thêm câu kiểm đối tượng vào test NT-BH-026 và sửa tài liệu.
- Voucher giấy TGS tặng khách / nhân viên (hình thức "Voucher" cũ, cuối tháng kết chuyển chi phí): giữ như cũ. Kế toán 04/12: chương trình tặng voucher cho khách (kể cả voucher điện tử) khi khách dùng ghi nhận vào **chi phí**.
- Voucher đổi từ điểm và hạch toán điểm (3387 doanh thu chờ phân bổ): phiếu [NT-BH-091](NT-BH-091-hach-toan-diem-3387.md).

## 6. Nơi sửa

| Tệp | Đổi |
|---|---|
| `docs/huong-dan/hinh-thuc-thanh-toan.md` | Dòng Voucher: tách voucher hãng (13881 theo hãng) với voucher giấy TGS |
| `docs/nghiep-vu/07-luong-ban-hang-sang-ke-toan.md` | Bảng hình thức thanh toán: thêm voucher hãng 13881 |
| `apps/api/test/nt-bh-026-voucher.test.ts` | Kiểm 13881 gắn đối tượng hãng, 1311 gắn đối tượng khách |

## 7. Kết quả nghiệm thu

| Bước | Ngày | Đạt / Không | Ghi chú |
|---|---|---|---|
| 1 | 04/12/2026 | Đạt (test API) | Nợ 13881 chi tiết NCC-ABBOTT 30.000 / Có 1311 chi tiết khách (SĐT) 30.000; không có dòng 13881 gắn đối tượng khác hãng |
