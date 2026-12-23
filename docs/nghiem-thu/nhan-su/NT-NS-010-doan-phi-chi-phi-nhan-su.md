# NT-NS-010 · Tách phiếu nộp đoàn phí, tỉ lệ chi phí nhân sự / doanh thu
<!-- [2026-12-18 09:53 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G24 (§6.5, §6.3) và câu trả lời 18/12/2026: hai phiếu cùng TK 3382; doanh thu từ phát sinh tài khoản doanh thu theo chi nhánh (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU05 Chi lương / nộp (nút Nộp) · NSU09 Cài đặt · NSU18 Báo cáo nhân sự – lương (thẻ mới Chi phí nhân sự) |
| Bộ phận yêu cầu | Phòng kế toán, ban điều hành chuỗi |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt phạm vi (18/12/2026); quy tắc 3, 4, 8 đề xuất; quy tắc 10 BLOCKED |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

- **Đoàn phí (Q044-10):** kinh phí công đoàn (doanh nghiệp đóng) và đoàn phí (trừ lương người lao động) hiện nộp chung một phiếu. Thực tế hai khoản nộp khác lúc, có khi khác nơi nhận; kế toán cần phiếu riêng để đối chiếu từng khoản.
- **Chi phí nhân sự / doanh thu:** ban điều hành theo dõi tỉ lệ chi phí nhân sự trên doanh thu theo cửa hàng và theo tháng để so hiệu quả giữa các cửa hàng.

## 2. Quy tắc

**Đoàn phí**

1. Số phải nộp của một bảng lương tách hai dòng: **Nộp KPCĐ** = phần doanh nghiệp đóng; **Nộp đoàn phí** = đoàn phí đã trừ lương. Hai phiếu riêng, cùng ghi Nợ tài khoản kinh phí công đoàn (3382) / Có tiền, qua lý do chi.
2. Định khoản bảng lương **không đổi**: đoàn phí vẫn ghi Có cùng tài khoản và cùng đối tượng công đoàn như hiện nay.
3. *(đề xuất)* Lý do chi nộp đoàn phí là cài đặt riêng; để trống thì dùng lý do nộp KPCĐ (cùng loại journal), đơn vị đang chạy không phải khai thêm. Đối tượng nhận dùng chung cài đặt đối tượng công đoàn.
4. *(đề xuất)* **Phiếu KPCĐ đã lập trước khi tách** (gộp cả đoàn phí): trừ vào KPCĐ trước, phần vượt số KPCĐ tính là đoàn phí đã nộp. Không sửa, không huỷ phiếu cũ.
5. Không nộp vượt số còn phải nộp của từng dòng; huỷ phiếu như phiếu nộp khác.

**Chi phí nhân sự / doanh thu (thẻ mới NSU18)**

6. Theo **tháng × chi nhánh**: **chi phí nhân sự** = tổng thu nhập (gross) + phần doanh nghiệp đóng (BHXH, BHYT, BHTN, KPCĐ) của mọi bảng lương, đợt thưởng, quyết toán nghỉ việc **đã ghi sổ** của tháng đó. Trợ cấp BHXH trả thay không tính (không phải chi phí doanh nghiệp).
7. **Doanh thu thuần** đọc từ sổ qua cổng đọc sổ của lõi, không nhập tay: phát sinh Có của các tài khoản doanh thu − phát sinh Nợ của các tài khoản giảm trừ doanh thu, trong tháng, theo chi nhánh. Danh sách tài khoản khai ở NSU09 (mặc định trống, module không tự điền số tài khoản).
8. *(đề xuất)* Cách tính ở quy tắc 7 bỏ qua bút toán kết chuyển cuối kỳ (Nợ doanh thu / Có kết quả), vì chỉ lấy chiều Có của tài khoản doanh thu. Hạn chế: đơn vị ghi hàng bán trả lại, chiết khấu thẳng vào bên Nợ tài khoản doanh thu (không qua tài khoản giảm trừ) thì doanh thu bị tính **dư** phần đó. Cổng đọc sổ chưa có lọc "trừ bút toán kết chuyển" — đề xuất lõi, chưa ghi tệp quan sát (thư mục `docs/learning/` ngoài phạm vi giữ chỗ, chờ #2009).
9. **Tỉ lệ** = chi phí nhân sự / doanh thu thuần; doanh thu ≤ 0 thì để trống, không chia. Chưa khai tài khoản doanh thu thì thẻ vẫn hiện chi phí, cột doanh thu báo "chưa khai tài khoản doanh thu (NSU09)".
10. **BLOCKED**: chỉ tiêu [23], [36], [45] của tờ khai 05/KK-TNCN (phí bảo hiểm nhân thọ / hưu trí tự nguyện mua ở doanh nghiệp nước ngoài, thuế được miễn theo hiệp định) — giữ 0, làm khi có trường hợp thật.
11. Quyền: thẻ Chi phí nhân sự cần quyền xem bảng lương (như bảng trích bảo hiểm); số doanh thu đọc trong phạm vi chi nhánh người xem được giao; nhóm lương bảo mật vẫn che theo người xem như NSU04 (chỉ hiện tổng của chi nhánh, không hiện từng người).

## 3. Không được sai

- Tổng hai phiếu KPCĐ + đoàn phí của một bảng không vượt số KPCĐ + đoàn phí của bảng đó (bằng số phải nộp cũ).
- Chi phí nhân sự lấy từ bảng đã ghi sổ, không tính lại lương.
- Doanh thu đọc từ sổ; module không biết số tài khoản nào nếu người dùng chưa khai.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | Bảng có KPCĐ doanh nghiệp 2% × 10.000.000 = 200.000, đoàn phí 1% × 10.000.000 = 100.000 | Còn phải nộp: KPCĐ 200.000, đoàn phí 100.000 |
| 2 | Nộp đoàn phí 100.000 | Phiếu "Nộp đoàn phí", Nợ 3382 / Có tiền 100.000; KPCĐ vẫn còn 200.000 |
| 3 | Nộp đoàn phí 150.000 | Chặn: vượt số còn phải nộp |
| 4 | Bảng cũ đã có phiếu KPCĐ gộp 250.000 | KPCĐ đã nộp 200.000 (còn 0), đoàn phí đã nộp 50.000 (còn 50.000) |
| 5 | Chưa khai lý do đoàn phí, đã khai lý do KPCĐ | Phiếu đoàn phí dùng lý do KPCĐ |
| 6 | Tháng 11, chi nhánh A: gross 30.000.000, DN đóng 6.000.000; doanh thu Có 500.000.000, giảm trừ Nợ 20.000.000, kết chuyển Nợ doanh thu 480.000.000 | Chi phí 36.000.000; doanh thu 480.000.000; tỉ lệ 7,5% |
| 7 | Chưa khai tài khoản doanh thu | Có chi phí, doanh thu trống kèm lời nhắc |
| 8 | Bảng lương chưa ghi sổ | Không tính vào chi phí |

## 5. Chưa chốt

- Quy tắc 3, 4, 8: làm theo đề xuất, chờ kế toán xác nhận.
- Đoàn phí nộp cho đối tượng khác đối tượng KPCĐ (cài đặt đối tượng riêng) — chưa làm; cần thì đổi cả định khoản bảng lương.
- Quy tắc 10: BLOCKED tới khi có trường hợp thật.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **B11:** tách riêng đoàn phí (đoàn viên đóng) và KPCĐ (doanh nghiệp đóng, 2% quỹ lương đóng BHXH). Đã làm: nộp đoàn phí phải có lý do riêng, không còn mượn lý do KPCĐ (thay quy tắc 3); nơi nhận khai riêng được, để trống thì như KPCĐ.
- **B12:** phiếu gộp cũ trừ KPCĐ trước (quy tắc 4) — đồng ý.
- **A11:** trả lại, chiết khấu luôn qua tài khoản giảm trừ (quy tắc 8) — giữ như đang làm.
