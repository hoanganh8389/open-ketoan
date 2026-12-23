# NT-NS-007 · Mở khai bổ sung tờ khai 05/KK-TNCN và đối chiếu 3335
<!-- [2026-12-18 08:19 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G10 (§6.4 bước 9) và câu trả lời 17/12/2026: mở khai bổ sung có lý do; chặn khoá sổ khi 3335 lệch là đề xuất lõi (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU11 Thuế TNCN (thẻ Tờ khai 05/KK) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Quý đã nộp tờ khai 05/KK-TNCN thì bảng lương / đợt thưởng trong quý đang bị khoá bỏ ghi sổ (G08, `NS_TK_DA_NOP`). Khi phát hiện sai (thiếu người, sai thu nhập, sai thuế) mà sửa bằng truy lĩnh / truy thu không đúng bản chất, kế toán cần **mở lại quý có kiểm soát**: ai mở, vì sao, sửa xong phải **khai bổ sung** và quý khoá lại. Đồng thời số thuế khấu trừ trên bảng lương, số đã khai, số đã nộp và số trên sổ 3335 phải đối chiếu được trong một chỗ.

## 2. Quy tắc

1. **Mở khai bổ sung**: kế toán trưởng / chủ đơn vị (quyền ghi nhận lần nộp tờ khai) mở một quý **đã nộp**, bắt buộc **lý do**. Mỗi quý chỉ một lần mở đang hiệu lực.
2. Trong lúc quý đang mở: bảng lương / đợt thưởng có kỳ trong quý **bỏ ghi sổ được** (không còn chặn `NS_TK_DA_NOP`); sửa, tính lại, duyệt, ghi sổ lại như thường.
3. **Ghi nhận nộp khai bổ sung** (bổ sung lần thứ n, như G08) thì lần mở **tự đóng**, quý khoá lại.
4. **Đóng lần mở không khai** (bỏ ý định sửa): chỉ được khi số chỉ tiêu hiện tại **không đổi** so với lần nộp gần nhất; đã đổi thì chặn `NS_TK_OPEN_CHANGED` — phải khai bổ sung, hoặc sửa lại cho khớp.
5. Màn tờ khai hiện **bảng 01/KHBS**: từng chỉ tiêu đổi — số đã khai (lần nộp gần nhất), số nay, chênh lệch — dùng để lập tờ khai bổ sung trên cổng thuế. Tệp XML 01/KHBS chờ mẫu / XSD như tờ khai chính.
6. **Đối chiếu 3335 theo quý** (chỉ xem, không chặn trong module): thuế đã khấu trừ trên bảng lương / đợt thưởng đã ghi sổ ([42] tính lại) · [42] lần nộp gần nhất · số đã nộp (phiếu nộp thuế) · trên sổ tài khoản người xem nhập (mặc định trống; vd 3335): phát sinh Có, phát sinh Nợ trong quý, số dư cuối quý — mọi chi nhánh. Mỗi cặp so sánh hiện khớp / lệch.
7. **Chặn khoá sổ tháng khi 3335 lệch**: module không có cách đăng ký phép kiểm vào bước khoá sổ của lõi ⇒ **không làm trong module**; ghi đề xuất năng lực lõi (Core Admission, sổ học năng lực). Trong lúc chờ, lệch hiện ở đối chiếu (quy tắc 6) và ở khối Việc cần làm *(đề xuất)*.

## 3. Không được sai

- Quý đã nộp, chưa mở khai bổ sung: không bỏ ghi sổ được bảng nào có kỳ trong quý.
- Không đóng được lần mở khi số đã đổi mà chưa khai bổ sung.
- Bảng 01/KHBS: chênh = số nay − số đã khai lần gần nhất, đúng tới đồng.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | Quý 2026-Q4 đã nộp lần đầu; bỏ ghi sổ bảng 11/2026 | Chặn `NS_TK_DA_NOP` (như G08) |
| 2 | Kế toán (không quyền) mở khai bổ sung | 403 |
| 3 | Kế toán trưởng mở, lý do trống | Chặn ô lý do |
| 4 | Kế toán trưởng mở có lý do | Bỏ ghi sổ bảng 11/2026 được |
| 5 | Mở lần hai khi đang mở | Chặn `NS_TK_OPEN_EXISTS` |
| 6 | Mở quý chưa nộp | Chặn `NS_TK_NOT_DECLARED` |
| 7 | Sau 4: tính lại thuế khác, ghi sổ lại; xem tờ khai | Bảng 01/KHBS có [35], [42]… đã khai / nay / chênh |
| 8 | Sau 7: đóng lần mở không khai | Chặn `NS_TK_OPEN_CHANGED` |
| 9 | Sau 7: ghi nhận nộp bổ sung lần 1 | Lần mở tự đóng; bỏ ghi sổ lại bị chặn `NS_TK_DA_NOP` |
| 10 | Đối chiếu 3335 quý có nhập tài khoản 3335 | Hiện 4 số + phát sinh / số dư sổ, trạng thái khớp / lệch |

## 5. Chưa chốt

- Quy tắc 7: chặn khoá sổ tháng khi 3335 lệch — chờ lõi có điểm đăng ký phép kiểm khoá sổ cho module (đề xuất A).
- Đưa "3335 lệch" vào Việc cần làm: đề xuất.
- Tệp XML 01/KHBS và tờ khai: chờ mẫu / XSD.
- Có cần mở khai bổ sung cho quý mà chỉ có đợt thưởng / quyết toán nghỉ việc (không có bảng lương tháng) — hiện áp chung mọi bảng có kỳ trong quý.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **B14, B15:** đồng ý.
- **B20:** tài khoản thuế lệch tờ khai thì hiện ở Việc cần làm. Đã làm: người dùng khai tài khoản ở NSU09; so phát sinh Có trong quý với [42] đã khai của hai quý gần nhất. Chỉ hiện trên màn, chưa có thông báo hằng ngày.
