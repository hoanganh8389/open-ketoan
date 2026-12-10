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
- 01/12/2026 — thêm §10 bộ ví dụ thu chi và công cụ `scripts/quy/nap-vi-du-thu-chi.mjs` (khanhtd). <!-- [2026-12-01 11:15 AM khanhtd] NGHIEM-THU — NT-QUY-002 · bộ ví dụ (đóng góp) -->

## 10. Bộ ví dụ test chứng từ ↔ bút toán
<!-- [2026-12-01 11:15 AM khanhtd] NGHIEM-THU — NT-QUY-002 · bộ ví dụ: 11 chứng từ mẫu nạp qua API vào đơn vị test mới, bảng bấm thử hai chiều (đóng góp) -->

Công cụ `scripts/quy/nap-vi-du-thu-chi.mjs` nạp 11 chứng từ mẫu (kỳ 11/2026) vào một **đơn vị test mới** qua đúng API của giao diện / máy bán, rồi tự kiểm từng ví dụ hiện ở màn nào. Đơn vị đã có chứng từ thì công cụ từ chối: sổ chỉ thêm, không làm sạch để nạp lại (R-REV-11). Muốn chạy lại thì tạo đơn vị mới.

### 10.1 Chạy

```bash
# 1. Đơn vị test mới (mã chưa có), mật khẩu tự đặt
SEED_TENANT_CODE=vdquy1 SEED_TENANT_NAME="Ví dụ thu chi" SEED_ADMIN_EMAIL=vd@ketoan.local SEED_ADMIN_PASSWORD='<mật khẩu>' SEED_API_KEY= npm run db:seed
# 2. API dev (cổng 4100) và giao diện (http://localhost:4180)
npm run dev
# 3. Xem trước, nạp, kiểm lại
node scripts/quy/nap-vi-du-thu-chi.mjs
VD_TENANT=vdquy1 VD_EMAIL=vd@ketoan.local VD_PASSWORD='<mật khẩu>' VD_CHAY=1 node scripts/quy/nap-vi-du-thu-chi.mjs
VD_TENANT=vdquy1 VD_EMAIL=vd@ketoan.local VD_PASSWORD='<mật khẩu>' VD_KIEM=1 node scripts/quy/nap-vi-du-thu-chi.mjs
```

Máy dùng `.env` có `DB_PASSWORD` / `DB_PORT` riêng thì đặt `DATABASE_URL=postgres://ketoan:<DB_PASSWORD>@localhost:<DB_PORT>/ketoan` trước lệnh 1 và 2. Kết quả mong đợi ở cuối: `KẾT QUẢ: ĐẠT — 14 đạt, 0 lệch`.

### 10.2 Các ví dụ

Tài khoản theo gói định khoản mặc định của đơn vị mới (`bizcity.vn-tt99.nen`); 112x là tài khoản ngân hàng của hình thức CK.

| VD | Chứng từ (số) | Bút toán trong sổ | Phải thấy ở |
|---|---|---|---|
| VD01 | Bán tiền mặt HD-VD01, 200.000 | Nợ 1311 / Có 51111, 33311 · Nợ 1111 / Có 1311 | ACC51 và Phiếu thu: khung, thu 200.000 |
| VD02 | Bán chuyển khoản HD-VD02, 300.000 | Nợ 1311 / Có 51111, 33311 · Nợ 112x / Có 1311 | ACC54 và Giấy báo có: khung, tiền vào 300.000 |
| VD03 | Trả hàng hoàn tiền mặt TH-VD01, 50.000 | Nợ 52131, 33311 / Có 1311 · Nợ 1311 / Có 1111 | ACC51 và Phiếu chi ACC52: khung, chi 50.000 |
| VD04 | Thu tiền khách PT-VD01 (KH-VD01), 500.000 | Nợ 1111 / Có 1311 | ACC51 và Phiếu thu: khung, thu 500.000 |
| VD05 | Trả tiền NCC PC-VD01 (NCC-VD01), CK 400.000 | Nợ 3312 / Có 112x | ACC54 và Giấy báo nợ: khung, tiền ra 400.000 |
| VD06 | Chuyển tiền CT-VD01 quỹ CN01 → quỹ CN02, đã xác nhận, 5.000.000 | CN01: Nợ 11319 / Có 1111 · CN02: Nợ 1111 / Có 11319 | ACC51 lọc CN01: chi 5.000.000; lọc CN02: thu 5.000.000 |
| VD07 | Nộp tiền mặt vào ngân hàng CT-VD02, 1.000.000 | Nợ 112x / Có 1111 | ACC51: chi 1.000.000 **và** ACC54: tiền vào 1.000.000 (một chứng từ, hai màn) |
| VD08 | Phiếu thu tay PT26-000001 "VD08 thu khác", 100.000 | Nợ 1111 / Có 7118 | Danh sách chính ACC51 và Phiếu thu (không ở khung) |
| VD09 | Phiếu chi tay PC26-000001 "VD09 chi phí", 80.000 | Nợ 64231 / Có 1111 | Danh sách chính ACC51 và Phiếu chi ACC52 |
| VD10 | Bán HD-VD03 120.000 rồi huỷ | Bán + thu tiền, rồi hai bút toán đảo ghi số âm | **Không** hiện ở khung (ròng 0); ACC55 có dòng thu và dòng âm |
| VD11 | Bán HD-VD04 200.000, sửa thành 250.000 | Bản 1 đảo ghi số âm, bản 2 ghi 250.000 | Khung: thu 250.000; ACC55: 200.000, −200.000, 250.000 |

### 10.3 Bấm thử trên giao diện

Đăng nhập đơn vị `vdquy1`, chọn kỳ 01/11/2026 – 30/11/2026, mọi chi nhánh.

| # | Chiều thử | Làm | Phải thấy |
|---|---|---|---|
| 1 | Bút toán → chứng từ | Sổ quỹ tiền mặt ACC55, bấm dòng HD-VD01 | Mở thẳng **đơn bán** HD-VD01; thẻ "Bút toán" có hai bút toán của VD01 |
| 2 | Bút toán → chứng từ | ACC55, bấm dòng PT26-000001 (VD08) | Mở "Thông tin hạch toán chi tiết"; nút **Chứng từ gốc** mở phiếu thu |
| 3 | Bút toán → chứng từ | ACC55, bấm dòng CT-VD01 ở CN02 | Mở phiếu chuyển tiền CT-VD01 |
| 4 | Bút toán đảo → chứng từ | ACC55, bấm dòng −200.000 của HD-VD04 | Mở đơn bán HD-VD04 (đơn bán mở thẳng chứng từ gốc); thẻ "Bút toán" cho xem bút toán bản 1 đã đảo và bản 2 |
| 4b | Bút toán → lịch sử | Sổ cái bút toán, mở một bút toán của phiếu tay PT26-000001 → **Lịch sử thay đổi** | Các bút toán đã ghi theo phiên bản và nhật ký định khoản của phiếu |
| 5 | Chứng từ → bút toán | Phiếu chi ACC52, khung "Tiền mặt ra từ chứng từ khác", bấm đúp TH-VD01 | Mở phiếu trả hàng; thẻ "Bút toán" có Nợ 1311 / Có 1111 50.000 |
| 6 | Đủ một chứng từ ở hai màn | ACC51 thấy CT-VD02 chi 1.000.000; ACC54 thấy CT-VD02 tiền vào 1.000.000 | Cùng một chứng từ, mỗi màn một chiều |
| 7 | Lọc theo chi nhánh của dòng sổ | ACC51, khung, chi nhánh CN02 | Chỉ CT-VD01, thu 5.000.000 |
| 8 | Khớp sổ | Cộng Thu − Chi của khung + phiếu tay ở danh sách chính (ACC51), so phát sinh Nợ − Có 111 ở ACC55 cùng kỳ | Bằng nhau, từng chi nhánh |
| 9 | Đã huỷ không hiện | Khung ACC51 tìm HD-VD03 | Không có; ACC55 vẫn có dòng thu và dòng đảo |
