# NT-MH-053 · Mua TSCĐ / CCDC / CP chờ phân bổ theo cách "Chờ ghi tăng": treo Nợ 2411, khai thẻ sau thì kết chuyển sang 211 / 213 / 242
<!-- [2026-12-09 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu Phòng kế toán (ý 3.2 trong tin nhắn lập chứng từ mua): thêm cách "Chờ ghi tăng" cạnh cách "Ghi tăng ngay" đang có. (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng (phiếu mua) + Tài sản (lập thẻ từ chứng từ, báo cáo số dư chờ ghi tăng) |
| Màn hình | Phiếu mua (MH11 lập / sửa; mở từ MH22 Hoá đơn đầu vào) · ACC28 Ghi tăng TSCĐ · ACC22 Công cụ dụng cụ · ACC23 Chi phí chờ phân bổ |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu — code theo đề xuất ở §8 (Q1–Q5 chưa được Phòng kế toán chốt) |
| Trụ cột / tiêu chí | Chọn ở HT10 khi chốt phiếu (tiêu chí tài sản / mua hàng) |

## 1. Mục đích quản trị
Hoá đơn mua tài sản, công cụ về trước nhưng người quản lý tài sản **chưa khai được mã thẻ ngay**: chưa bàn giao, chưa lắp đặt, chưa biết chia mấy thẻ. Kế toán vẫn phải ghi nhận công nợ nhà cung cấp và thuế đầu vào đúng kỳ hoá đơn.

Cách làm:
- Phiếu mua ghi **Nợ 2411 / Có 331**, không bắt khai thẻ.
- Người quản lý tài sản khai thẻ sau. Mỗi thẻ ghi **Nợ 211 / 213 / 242 / Có 2411**.
- Cuối kỳ, số dư 2411 của hàng mua chờ ghi tăng phải về 0. Phần mềm chỉ ra dòng nào còn treo.

Cách **Ghi tăng ngay** giữ nguyên như hiện nay: phiếu mua ghi Nợ 211 / 242, khai thẻ trên phiếu, khai đủ thẻ mới duyệt được.

## 2. Hiện trạng
1. Phiếu mua chọn mục đích TSCĐ / CCDC / CP chờ phân bổ thì **mỗi dòng phải khai đủ thẻ mới duyệt được**. Máy chủ chặn qua hàm `kiemTheDong` trong `apps/api/src/phan-he/mua-hang/muc-dich-dong.ts`. Không có cách ghi phiếu mua tài sản khi chưa khai thẻ.
2. TK 2411 "Mua sắm TSCĐ" có sẵn trong hệ thống tài khoản, nhưng không màn nào dùng.
3. Danh sách "Lập thẻ từ chứng từ (mua, xuất kho)" ở phân hệ Tài sản chỉ lấy dòng **Nợ 211 / 213 / 242**. Lập thẻ từ danh sách này **không sinh bút toán**, vì phiếu mua đã ghi vào 211 / 242 rồi.
4. Không có báo cáo hay cảnh báo nào về số dư 2411 cuối kỳ.

## 3. Khai báo trước
- Mục đích mua: **Tài sản cố định** (MUA-TSCD), **Công cụ dụng cụ** (MUA-CCDC), có sẵn.
- Hệ thống tài khoản có TK chi tiết **2411** (có sẵn trong bộ tài khoản mẫu). Phần mềm lấy 2411, không có thì lấy TK chi tiết nhỏ nhất đầu 2411. **Không** thêm khoá ở Quy tắc hạch toán (ACC41) vì danh sách khoá nằm trong lõi; kế toán sửa TK trên dòng được, nhưng chỉ trong đầu 2411.
- Nhà cung cấp `NCC-GT` (Công ty TNHH Thiết bị Văn phòng thử), phân kho / chi nhánh `CN01`.
- Nhóm tài sản `TS-MAY` (Máy móc thiết bị, TK nguyên giá 2112, khấu hao 2141, chi phí 6424, 36 tháng).
- Nhóm CCDC `CC-VP` (TK 24218, phân bổ 12 tháng).
- Kỳ tháng 12/2026 chưa khoá.

## 4. Các bước thao tác

**Ca A: TSCĐ chờ ghi tăng, khai thẻ sau**
1. MH22 › hoá đơn 0001234 của NCC-GT › Lập chứng từ mua tài sản cố định. Phiếu mua mở sẵn mục đích **Tài sản cố định**.
2. Ở đầu phiếu, ngay dưới ô Mục đích, có lựa chọn **Cách ghi tăng: Ghi tăng ngay | Chờ ghi tăng**. Mặc định là Ghi tăng ngay. Chọn **Chờ ghi tăng**.
3. Bảng hàng: TK Nợ các dòng đổi thành **2411**. Cột / nút khai thẻ ẩn, dải "Còn n dòng chưa khai thẻ" không hiện.
4. Ghi, gửi duyệt, duyệt phiếu, ngày 05/12/2026.
5. Ngày 10/12/2026, người quản lý tài sản vào **ACC28 › Lập thẻ từ chứng từ**. Dòng "Máy tính xách tay" của phiếu vừa duyệt hiện với nhãn **Chờ ghi tăng** và **Còn lại 36.000.000**.
6. Chọn dòng đó, thẻ mở điền sẵn. Tích "Mỗi chiếc một thẻ" để ra 2 thẻ TS-0001, TS-0002, mỗi thẻ 18.000.000. Nhập **Ngày ghi tăng 10/12/2026** rồi ghi.
7. Mở Sổ cái 2411 và báo cáo **Số dư chờ ghi tăng** để kiểm.

**Ca B: CCDC chờ ghi tăng, khai thẻ làm hai lần**
1. Phiếu mua mục đích **Công cụ dụng cụ**, chọn **Chờ ghi tăng**, 3 bàn làm việc, 5.000.000 / cái. Duyệt ngày 06/12/2026.
2. Ngày 12/12 lập thẻ CC-0001 cho 1 bàn, 5.000.000. Dòng còn hiện trong danh sách với **Còn lại 10.000.000**.
3. Ngày 20/12 lập thẻ CC-0002, CC-0003 cho 2 bàn còn lại. Dòng hết khỏi danh sách.

**Ca C: cuối kỳ còn treo 2411**
1. Lập phiếu mua chờ ghi tăng TSCĐ 50.000.000 (máy chiếu), duyệt ngày 28/12/2026, không lập thẻ.
2. Mở báo cáo **Số dư chờ ghi tăng** đến ngày 31/12/2026.
3. Khoá kỳ 12/2026.

## 5. Số liệu đầu vào

| Ca | Phiếu | Mục đích | Cách ghi tăng | Dòng hàng | SL | Đơn giá | Tiền hàng | Thuế GTGT | Ngày duyệt |
|---|---|---|---|---|---|---|---|---|---|
| A | Hoá đơn 0001234 | Tài sản cố định | Chờ ghi tăng | Máy tính xách tay | 2 | 18.000.000 | 36.000.000 | 10% · 3.600.000 | 05/12/2026 |
| B | Hoá đơn 0001240 | Công cụ dụng cụ | Chờ ghi tăng | Bàn làm việc | 3 | 5.000.000 | 15.000.000 | 10% · 1.500.000 | 06/12/2026 |
| C | Hoá đơn 0001299 | Tài sản cố định | Chờ ghi tăng | Máy chiếu | 1 | 50.000.000 | 50.000.000 | 10% · 5.000.000 | 28/12/2026 |

## 6. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục | Mong đợi |
|---|---|
| Lựa chọn Cách ghi tăng | Ô **Cách ghi tăng** (Ghi tăng ngay / Chờ ghi tăng) cạnh ô Mục đích mua, chỉ hiện khi mục đích là TSCĐ / CCDC / CP chờ phân bổ. Mục đích Hàng hoá, Chi phí: không hiện |
| Mặc định | **Ghi tăng ngay**: phiếu chạy đúng như hiện nay (Nợ 211 / 242, khai đủ thẻ mới duyệt) |
| Chờ ghi tăng: TK Nợ dòng | 2411 (xem §3). Sửa được trên dòng nhưng chỉ trong đầu 2411 |
| Chờ ghi tăng: khai thẻ | Không có nút khai thẻ trên dòng; dải báo xanh "Chờ ghi tăng: các dòng ghi Nợ 2411…". Duyệt được khi chưa có thẻ nào |
| Đổi Cách ghi tăng trên phiếu đã có thẻ | Hỏi xác nhận, bỏ thẻ khỏi dòng (thẻ cũ giữ ở phân hệ), TK Nợ về theo cách mới |
| Lập thẻ từ chứng từ (ACC28 / ACC22 / ACC23) | Hiện thêm dòng Nợ 2411 của phiếu mua đã duyệt, **ở cả ba danh sách** (sổ không mang mục đích của phiếu mua; người quản lý tài sản lập thẻ ở đúng màn loại thẻ). Có cột **Cách** (Chờ ghi tăng / Ghi tăng ngay), **Tiền dòng** và **Còn lại** |
| Thẻ lập từ dòng 2411 | Điền sẵn tên, nguyên giá = số còn lại, ngày ghi tăng (ô Ngày mua / ngày bắt đầu của thẻ) = hôm nay, không được trước ngày phiếu mua. TK nguyên giá / chờ phân bổ lấy theo nhóm, **không** điền 2411. Mỗi thẻ lập một phiếu kế toán ghi tăng riêng |
| Thẻ đã ghi tăng từ 2411 | Không sửa được nguyên giá, TK ghi tăng, ngày ghi tăng (xoá thẻ rồi lập lại) |
| Dòng 2411 khai một phần | Dòng vẫn ở danh sách cho đến khi tổng nguyên giá các thẻ = tiền dòng. Tổng nguyên giá thẻ vượt số còn lại thì chặn |
| Thẻ lập từ dòng 211 / 242 (Ghi tăng ngay, phiếu kế toán tay) | Như hiện nay: không sinh bút toán |
| **Số dư chờ ghi tăng** | Nút **Chờ ghi tăng (n)** trên thanh công cụ ACC28 / ACC22 / ACC23 (không thêm mục menu). Lọc đến ngày. Mỗi dòng: ngày, số chứng từ, chi nhánh, NCC, diễn giải, TK, tiền dòng, đã ghi tăng, **còn lại**, nút Lập thẻ (khi xem đến hôm nay). Tổng còn lại so với số dư 2411 trên Sổ cái cùng ngày; lệch thì báo "lệch X" |
| Khoá kỳ | **Chưa làm ở bản này.** Cảnh báo ở màn khoá kỳ cần thêm phép kiểm vào khung chẩn đoán (bản chép ở `tests/conformance`, phần của Nhóm Lõi) — làm phiếu riêng. Cuối kỳ kế toán xem nút Chờ ghi tăng (n) |

**Bút toán (Ca A):**

| Ngày | Chứng từ | Nợ | Có | Số tiền | Ghi chú |
|---|---|---|---|---|---|
| 05/12/2026 | Phiếu mua (HĐ 0001234) | 2411 | 331 | 36.000.000 | Máy tính xách tay, chờ ghi tăng |
| 05/12/2026 | Phiếu mua (HĐ 0001234) | 1331 | 331 | 3.600.000 | Thuế GTGT đầu vào |
| 10/12/2026 | Ghi tăng thẻ TS-0001 | 2112 | 2411 | 18.000.000 | Số chứng từ ghi tăng riêng, nguồn: phiếu mua HĐ 0001234 |
| 10/12/2026 | Ghi tăng thẻ TS-0002 | 2112 | 2411 | 18.000.000 | như trên |

**Bút toán (Ca B):**

| Ngày | Chứng từ | Nợ | Có | Số tiền |
|---|---|---|---|---|
| 06/12/2026 | Phiếu mua (HĐ 0001240) | 2411 | 331 | 15.000.000 |
| 06/12/2026 | Phiếu mua (HĐ 0001240) | 1331 | 331 | 1.500.000 |
| 12/12/2026 | Ghi tăng CC-0001 | 24218 | 2411 | 5.000.000 |
| 20/12/2026 | Ghi tăng CC-0002 | 24218 | 2411 | 5.000.000 |
| 20/12/2026 | Ghi tăng CC-0003 | 24218 | 2411 | 5.000.000 |

**Báo cáo phải thấy:**

| Báo cáo | Ngày | Mong đợi |
|---|---|---|
| Sổ cái 2411 | 31/12/2026 | Phát sinh Nợ 101.000.000 (36 tr + 15 tr + 50 tr), phát sinh Có 51.000.000, **dư Nợ 50.000.000** |
| Số dư chờ ghi tăng | 09/12/2026 (sau Ca A bước 4, trước bước 6) | 1 dòng: HĐ 0001234, còn lại 36.000.000 |
| Số dư chờ ghi tăng | 31/12/2026 | Chỉ 1 dòng: HĐ 0001299 máy chiếu, còn lại 50.000.000. Tổng 50.000.000 = dư Nợ 2411 trên Sổ cái |
| Sổ tài sản (ACC29) | 31/12/2026 | TS-0001, TS-0002 nguyên giá 18.000.000, ngày ghi tăng 10/12/2026, nguồn HĐ 0001234 |
| Công nợ NCC-GT | 31/12/2026 | Tăng 39.600.000 + 16.500.000 + 55.000.000 = 111.100.000, ghi nhận đúng ngày phiếu mua, không phụ thuộc ngày lập thẻ |
| Khấu hao tháng 12 | ACC31 | TS-0001 / TS-0002 tính khấu hao từ ngày ghi tăng 10/12, không phải ngày phiếu mua 05/12 |

**Sai số làm tròn chấp nhận:** 0đ.

## 7. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Phiếu chọn Ghi tăng ngay mà chưa khai đủ thẻ, bấm Duyệt | Chặn như hiện nay: "Dòng n chưa khai thẻ…" |
| 2 | Phiếu Chờ ghi tăng, sửa TK Nợ dòng thành 2112 | Chặn: "Chờ ghi tăng thì TK Nợ phải thuộc đầu 241", hoặc gợi ý chuyển sang Ghi tăng ngay |
| 3 | Lập thẻ từ dòng 2411 với nguyên giá lớn hơn số còn lại | Chặn: "Dòng còn X đ chờ ghi tăng, thẻ nhập Y đ" |
| 4 | Ngày ghi tăng trên thẻ trước ngày phiếu mua, hoặc rơi vào kỳ đã khoá | Chặn, báo đúng ô Ngày ghi tăng |
| 5 | Bỏ duyệt hoặc huỷ phiếu mua Chờ ghi tăng đã có thẻ lập từ nó | Chặn: "Đã có thẻ TS-0001, TS-0002 ghi tăng từ phiếu này, huỷ ghi tăng thẻ trước" |
| 6 | Huỷ ghi tăng / xoá thẻ lập từ dòng 2411 | Đảo bút toán Nợ 211 / Có 2411 (không xoá), dòng quay lại danh sách với số còn lại tăng tương ứng |
| 7 | Bỏ duyệt phiếu mua Chờ ghi tăng chưa có thẻ | Đảo bút toán phiếu mua như hiện nay. Dòng biến khỏi danh sách và khỏi báo cáo Số dư chờ ghi tăng |
| 8 | Phiếu kế toán tay Nợ 2411 / Có 331 (không qua phiếu mua) | Hiện ở danh sách Lập thẻ từ chứng từ của ACC28 (TSCĐ), cách = Chờ ghi tăng. Lập thẻ sinh Nợ 211 / Có 2411 như Ca A |
| 9 | Hai người cùng lập thẻ cho cùng dòng 2411, tổng vượt tiền dòng | Người ghi sau bị chặn như #3 |
| 10 | Phiếu Hàng hoá (qua kho) hoặc Chi phí | Không có lựa chọn Cách ghi tăng; hạch toán như hiện nay |

## 8. Câu hỏi cần chốt với Phòng kế toán
| # | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | CCDC và CP chờ phân bổ cũng treo **2411** như TSCĐ, hay dùng TK khác (vd 2421 tạm)? 2411 theo chế độ là "Mua sắm TSCĐ" | Theo yêu cầu: dùng chung 2411. Khoá TK chờ ghi tăng cho phép mỗi loại một TK nếu sau này cần |
| Q2 | Cuối kỳ số dư 2411 khác 0: **chặn** khoá kỳ hay chỉ **cảnh báo**? Hàng về cuối tháng chưa bàn giao vẫn có thể treo hợp lệ | Cảnh báo, kế toán trưởng xác nhận rồi vẫn khoá được. Báo cáo chỉ rõ dòng treo |
| Q3 | Ngày bút toán ghi tăng là **ngày lập thẻ** hay **ngày phiếu mua**? | Ngày ghi tăng nhập trên thẻ (mặc định hôm nay); khấu hao / phân bổ tính từ ngày này |
| Q4 | Mặc định của lựa chọn Cách ghi tăng là gì? | Ghi tăng ngay (không đổi thói quen hiện nay); đơn vị đổi mặc định ở Quy tắc hạch toán |
| Q5 | Bút toán Nợ 211 / Có 2411 lập thành **phiếu kế toán** riêng (có số, xem được ở màn Phiếu kế toán) hay chỉ là chứng từ ghi tăng của thẻ? | Một chứng từ ghi tăng mỗi lần lập (gom các thẻ lập cùng lúc từ cùng một dòng), có số, xem / in được, nguồn trỏ về phiếu mua |

## 9. Phạm vi kỹ thuật (để giao việc)
- Phiếu mua: thêm trường `cachGhiTang` (`ngay` | `cho`) ở đầu phiếu; `kiemTheDong` bỏ qua khi `cho`; TK Nợ dòng lấy từ khoá TK chờ ghi tăng.
- Quy tắc hạch toán: thêm khoá TK chờ ghi tăng (mặc định 2411). Dùng cơ chế khoá có sẵn, migration mới nếu cần, không sửa migration cũ.
- Tài sản: `ungVienGhiTang` nhận thêm dòng Nợ 241x, phân loại theo mục đích phiếu nguồn, tính **còn lại** (tiền dòng trừ tổng nguyên giá thẻ); lập thẻ từ dòng 241x thì sinh chứng từ ghi tăng Nợ TK nguyên giá / Có 241x; huỷ thẻ thì đảo.
- Báo cáo Số dư chờ ghi tăng + một mục trong danh sách kiểm tra khoá kỳ.
- Không đụng Kernel / `packages/*`. Hằng `PURCHASE_RANGE` đã có `241`, không cần sửa.

## 10. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 09/12/2026 |
| Bản code (commit) | nhánh `feat/mh-cho-ghi-tang-2411` (từ `origin/dev`) |
| Test tự động | `apps/api/test/cho-ghi-tang-2411.test.ts` — 6/6 đạt; giữ đạt `ghi-tang-tu-chung-tu-mua`, `muc-dich-dong`, `assets-statements`, `asset-postings`, `the-nguoi-giu`, `so-chung-tu-quy-tai-san`, `loai-hang-muc-dich` |
| Tiêu chí lên mức | không đổi mức (chưa chọn tiêu chí ở HT10) |
| `npm test` (API, cả bộ) | 459/485 tệp đạt. 25 tệp có ca hỏng: 19 tệp hỏng y hệt trên bản gốc (luật bắt buộc phân kho, hợp đồng, kho, sao lưu site…); 6 tệp còn lại (kiểm chuẩn, chẩn đoán đêm, theo dõi sử dụng) chạy riêng đều đạt ở cả bản gốc và bản sửa — chập chờn khi chạy cả bộ chung CSDL. Không ca hỏng nào do thay đổi này |
| Lệnh kiểm | `typecheck` đạt (0 lỗi) · `kiem-chuan.sh` ĐẠT · `selfcheck` không thêm phát hiện mới (9 mục KHÔNG ĐẠT là nợ có sẵn) |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Ca A — phiếu mua Chờ ghi tăng | Nợ 2411 36.000.000; thuế 3.600.000; Có 331 39.600.000; duyệt không cần thẻ | đúng | 0 | Thuế theo TK của mã thuế V10 (1331), như Ghi tăng ngay |
| Ca A — 2 thẻ × 18.000.000 | Nợ 2112 / Có 2411 mỗi thẻ; dư 2411 về 0; dòng hết khỏi danh sách | đúng | 0 | |
| Thẻ vượt số còn lại / ngày trước phiếu mua | Chặn | chặn (400) | — | |
| Sửa nguyên giá thẻ đã ghi tăng | Chặn | chặn (409) | — | |
| Bỏ duyệt phiếu mua đã có thẻ | Chặn, nêu mã thẻ | chặn (409) "Đã có thẻ TS-A1…" | — | |
| Xoá thẻ | Đảo Nợ 2112 / Có 2411, dòng quay lại, còn lại 18.000.000 | đúng | 0 | |
| Ca B — CCDC Chờ ghi tăng | Thuế 1.500.000 vào 1331 (không 1332); thẻ Nợ 24218 / Có 2411 | đúng | 0 | |
| TK dòng 2112 khi Chờ ghi tăng | Không duyệt | không duyệt, báo "đầu 2411" | — | |
| Số dư chờ ghi tăng 31/12 | Tổng còn lại 28.000.000 = dư 2411 Sổ cái | 28.000.000 = 28.000.000 | 0 | số liệu test (đã xoá 1 thẻ, CCDC lập 1/3) |
| Số dư chờ ghi tăng 09/12 | Thẻ ngày 10/12, 12/12 chưa tính | 51.000.000 = 51.000.000 | 0 | |

## 11. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 12. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 09/12/2026 | Tạo phiếu (Nháp) theo yêu cầu Phòng kế toán, ý 3.2 lập chứng từ mua |
| 09/12/2026 | Code theo đề xuất §8: không thêm khoá ACC41 (không đụng lõi) — lấy TK chi tiết đầu 2411; dòng 2411 hiện ở cả ba danh sách lập thẻ; mỗi thẻ một phiếu ghi tăng; số dư chờ ghi tăng mở từ nút trên ACC28 / ACC22 / ACC23; cảnh báo khoá kỳ để phiếu sau. Chuyển Chờ nghiệm thu |
