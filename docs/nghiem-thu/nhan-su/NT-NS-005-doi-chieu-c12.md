# NT-NS-005 · Đối chiếu thông báo C12-TS của cơ quan BHXH
<!-- [2026-12-17 02:38 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G11 (§5.3 dòng 4) và câu trả lời 17/12/2026: nhập tay số C12-TS theo quỹ, còn lệch thì chặn nộp BH (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU17 Nộp BH theo đơn vị BHXH (khối "Đối chiếu C12-TS") |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 17/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Hằng tháng cơ quan BHXH gửi thông báo kết quả đóng BHXH, BHYT, BHTN (mẫu C12-TS) theo từng mã đơn vị. Số cơ quan BHXH tính phải khớp với số doanh nghiệp đã trích trên bảng lương; lệch (người tăng / giảm chưa báo D02-LT, sai mức lương đóng, truy đóng) mà vẫn nộp theo số của mình thì phát sinh nợ đọng hoặc nộp thừa.

## 2. Quy tắc

1. Mỗi **đơn vị BHXH × kỳ** (tháng) có một bản C12-TS nhập tay: số **phải đóng phát sinh trong kỳ** của từng quỹ BHXH (gồm TNLĐ-BNN), BHYT, BHTN (tổng phần doanh nghiệp + người lao động); tuỳ chọn: số còn phải nộp cuối kỳ trên C12, ghi chú. Người có quyền lập chi lương nhập / sửa.
2. Đối chiếu từng quỹ: **số C12** − **số trích trên bảng lương** (tổng các bảng lương tháng đã ghi sổ của các chi nhánh thuộc đơn vị, gồm truy đóng G17). Khớp = bằng nhau tới đồng.
3. Còn quỹ lệch mà chưa có **lý do chấp nhận** thì **chặn nộp BH** của đơn vị × kỳ đó ở NSU17 (`NS_C12_MISMATCH`). Kế toán trưởng / chủ đơn vị (quyền huỷ chi lương) ghi lý do chấp nhận lệch; sửa số C12 sau đó thì lý do chấp nhận bị bỏ, phải chấp nhận lại.
4. Chưa nhập C12 của kỳ: không chặn, màn nhắc "chưa đối chiếu C12-TS" *(đề xuất — chờ xác nhận)*.
5. Số dư sổ các tài khoản BH (người dùng nhập số tài khoản, như đối chiếu 334) theo chi nhánh của đơn vị tới cuối kỳ hiện để tham khảo cạnh số còn phải nộp cuối kỳ trên C12; **không chặn** *(đề xuất — số dư sổ lẫn kỳ nộp trễ / nộp trước)*.

## 3. Không được sai

- Không có phiếu nộp BH nào của đơn vị × kỳ được lập khi C12 đã nhập, còn lệch và chưa có lý do chấp nhận.
- Số trích trên bảng lương dùng để đối chiếu đúng bằng số "tổng phải nộp" của đơn vị × kỳ ở NSU17.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | Đơn vị BHXH 01, kỳ 12/2026: bảng lương trích BHXH 2.565.000, BHYT 450.000, BHTN 300.000; C12 nhập đúng như vậy | Khớp cả 3 quỹ; nộp BH được |
| 2 | Như 1 nhưng C12 BHXH 2.640.000 (có người tăng chưa báo) | Lệch BHXH +75.000; bấm Nộp BH → chặn `NS_C12_MISMATCH` |
| 3 | Sau 2: kế toán (không quyền) ghi chấp nhận lệch | 403 |
| 4 | Sau 2: kế toán trưởng ghi lý do chấp nhận | Nộp BH được (theo số trên bảng lương) |
| 5 | Sau 4: sửa số C12 | Lý do chấp nhận bị bỏ; còn lệch thì chặn lại |
| 6 | Kỳ chưa nhập C12 | Nộp được, màn nhắc chưa đối chiếu |
| 7 | Số âm / kỳ sai dạng | Chặn đúng ô |

## 5. Chưa chốt

- Quy tắc 4 (chưa nhập C12 thì không chặn) và 5 (số dư sổ chỉ tham khảo) là đề xuất.
- Nhập file C12 tải từ cổng BHXH: để sau, cần mẫu file thật đã làm sạch. Từ 22/12/2026 có **Nhập Excel theo tệp mẫu của phần mềm** (đơn vị × kỳ, từng quỹ; nhập lại cùng kỳ = ghi đè, bỏ chấp nhận lệch cũ). <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) -->
- Sai số làm tròn của C12 (cơ quan BHXH làm tròn theo từng người) — hiện coi lệch 1 đồng cũng là lệch, xử lý bằng lý do chấp nhận.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A6:** lệch 1 đồng cũng là lệch, kế toán trưởng ghi lý do chấp nhận — giữ như đang làm.
- **B9, B10:** quy tắc 4 và 5 — đồng ý.
