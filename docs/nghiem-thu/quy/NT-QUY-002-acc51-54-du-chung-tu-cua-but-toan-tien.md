# NT-QUY-002 · ACC51–54 thấy đủ chứng từ của mọi bút toán tiền
<!-- [2026-11-30 03:13 PM khanhtd] NGHIEM-THU — tạo phiếu, Đã chốt (khanhtd giao 30/11 theo phản ánh của tester; Võ Hoàng nhường phần NT-BH-052) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Quỹ |
| Màn hình | ACC51 Thu, chi tiền / Phiếu thu, ACC52 Phiếu chi, ACC53 Giấy báo nợ, ACC54 Thu, chi tiền gửi / Giấy báo có; đối chiếu với ACC55 Sổ quỹ, ACC56 Tiền gửi ngân hàng |
| Bộ phận yêu cầu | Kế toán (tester phản ánh: có bút toán tiền ở sổ nhưng không tìm thấy chứng từ ở ACC51 / ACC52 / ACC54) |
| Ngày tạo | 30/11/2026 |
| Trạng thái | Chờ nghiệm thu — đã chốt "làm theo R-FLOW, đã nói với Hoàng" (khanhtd 30/11) |
| Trụ cột / tiêu chí | không đổi mức trụ cột (sửa chỗ thiếu hiển thị, không đổi định khoản) |

## 1. Mục đích quản trị
Mỗi dòng ở Sổ quỹ ACC55 / Sổ tiền gửi ACC56 phải tìm được chứng từ gốc ở màn phiếu tiền cùng kỳ, cùng chi nhánh. Tiếp nối
NT-BH-052 (khung "Tiền từ chứng từ khác"), vá bốn chỗ khung đó còn hụt so với sổ.

## 2. Khai báo trước
Hai chi nhánh A, B; mỗi chi nhánh một quỹ tiền mặt (111x). Hình thức thanh toán TM gắn 111x, CK gắn 112x (DM05).

## 3. Chỗ hụt và cách sửa

| # | Chỗ hụt hiện tại | Sửa |
|---|---|---|
| H1 | Khung chỉ gắn ở `/quy/thu-chi`, `/quy/thu-chi-tien-gui`; màn Phiếu thu, Phiếu chi (ACC52), Giấy báo nợ, Giấy báo có ở `/nghiep-vu/phieu-*` không có | Gắn khung vào bốn màn đó, chỉ hiện chiều tương ứng (phiếu thu / báo có: tiền vào; phiếu chi / báo nợ: tiền ra) |
| H2 | Gom số ròng theo **cả chứng từ** rồi bỏ số ròng 0: phiếu chuyển tiền quỹ A → quỹ B (Có 111 ở A, Nợ 111 ở B) biến mất sau khi kế toán xác nhận | Gom theo **chứng từ × chi nhánh của dòng sổ**; số ròng của mỗi chi nhánh tính riêng |
| H3 | Lọc theo ngày và chi nhánh **của chứng từ**; sổ ACC55 / ACC56 lọc theo **ngày ghi sổ và chi nhánh của dòng sổ** | Lọc theo `posting_date` và `branch_id` của dòng sổ, như ACC55 / ACC56; cột ngày hiện ngày ghi sổ, kèm ngày chứng từ |
| H4 | Phiếu tay (thu / chi / báo có / báo nợ) ở trạng thái `error` (sửa rồi định khoản lại lỗi; sổ còn giữ bản cũ) không màn nào liệt kê | Khung hiện thêm phiếu tay trạng thái `error` còn số trong sổ, ghi rõ "Lỗi định khoản — sổ đang giữ bản cũ"; không sửa màn danh sách phiếu (tệp thuộc dòng NT-HT-003) |

## 4. Số liệu đầu vào

| Chứng từ | Ngày chứng từ | Ngày ghi sổ | Bút toán | Số tiền |
|---|---|---|---|---|
| Đơn bán HD0001 (chi nhánh A) | 05/11 | 05/11 | Nợ 1111 A / Có 1311 | 200.000 |
| Phiếu chuyển tiền CT0001 A → B, kế toán xác nhận | 10/11 | 10/11 (nơi chuyển), 12/11 (nơi nhận) | Nợ 11319 / Có 1111 A; Nợ 1111 B / Có 11319 | 100.000 |
| Phiếu thu PT0001 (A) đã ghi sổ, sửa lại bị lỗi định khoản | 15/11 | 15/11 | Nợ 1111 A / Có 711 (bản cũ) | 50.000 |

## 5. Kết quả mong đợi

**Trên màn hình** (kỳ 01/11–30/11):

| Màn, lọc | Dòng | Thu | Chi |
|---|---|---|---|
| ACC51, chi nhánh A | HD0001 · Bán hàng | 200.000 | |
| ACC51, chi nhánh A | CT0001 · Chuyển tiền | | 100.000 |
| ACC51, chi nhánh B | CT0001 · Chuyển tiền (ngày ghi sổ 12/11) | 100.000 | |
| ACC51, mọi chi nhánh | CT0001 hiện **hai** dòng (A chi, B thu), không biến mất | 100.000 | 100.000 |
| ACC51, chi nhánh A | PT0001 · Phiếu thu · "Lỗi định khoản — sổ đang giữ bản cũ" | 50.000 | |
| ACC52 Phiếu chi, chi nhánh A | CT0001 (chỉ chiều tiền ra) | | 100.000 |
| ACC51, kỳ 01/11–11/11, chi nhánh B | không có CT0001 (ngày ghi sổ nơi nhận là 12/11) | | |

- Tổng Thu − Chi của khung + phiếu tay trong danh sách chính = phát sinh Nợ − Có của 111 (112) ở ACC55 (ACC56) cùng kỳ, cùng chi nhánh.
- Phiếu tay ở trạng thái `pending` / `posted` vẫn chỉ nằm ở danh sách chính (không đếm trùng).

**Bút toán:** không đổi — chỉ đọc sổ cái (`bizcity_read.ledger_*`).

**Sai số làm tròn chấp nhận:** 0đ.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Huỷ đơn bán HD0001 trong cùng kỳ | Số ròng 0, không hiện |
| 2 | Huỷ HD0001 ở kỳ sau (bút toán đảo ghi sổ kỳ sau) | Kỳ trước vẫn hiện thu 200.000; kỳ sau hiện chi 200.000 (khớp ACC55 từng kỳ) |
| 3 | Tài khoản 113 (tiền đang chuyển) | Vẫn chưa hiện (giữ M2 của NT-BH-052) |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 30/11/2026 (máy dev, CSDL ketoan_test) |
| Bản code (commit) | |
| Test | `apps/api/test/nt-quy-002-du-chung-tu-tien.test.ts` 4/4 đạt (trước khi sửa: 4/4 đỏ — CT-Q1 biến mất, sổ CN01 −4.800.000 / CN02 +5.000.000 mà khung chỉ thấy CN01 +200.000); `nt-bh-052-tien-tu-chung-tu.test.ts` 4/4 đạt |

## 8. Biên bản
(chờ nghiệm thu)

## 9. Lịch sử
- 30/11/2026 — tạo, Đã chốt theo giao việc của khanhtd; tiếp nối NT-BH-052 (Võ Hoàng nhường các tệp của phần 052).
