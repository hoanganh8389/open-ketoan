# NT-NS-008 · Chứng từ khấu trừ thuế TNCN (lập, in, lưu số)
<!-- [2026-12-18 08:35 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G16 (§6.4 bước 6, báo cáo "Chứng từ khấu trừ đã cấp") và câu trả lời 17/12/2026: lập, in, lưu số — chưa ký số (đóng góp) -->
<!-- [2026-12-18 08:42 AM khanhtd] NGHIEM-THU — chốt 18/12/2026: một chứng từ = người × năm × khoảng tháng; thông tin tổ chức tạm khai ở cài đặt nhân sự; bảng sửa sau khi cấp thì đánh dấu lệch (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU11 Thuế TNCN (thẻ mới Chứng từ khấu trừ) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt (quy tắc 2, 6, 8 — 18/12/2026); quy tắc 10 BLOCKED |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Doanh nghiệp đã khấu trừ thuế TNCN trên bảng lương phải **cấp chứng từ khấu trừ** cho người lao động (để họ tự quyết toán hoặc đối chiếu). Hiện module tính và khấu trừ được nhưng không lập được chứng từ, không có sổ theo dõi số chứng từ đã cấp. Cần: lập từ dữ liệu bảng lương đã ghi sổ, in, lưu số liên tục, huỷ có lý do, và danh sách "Chứng từ khấu trừ đã cấp".

## 2. Quy tắc

1. **Nguồn số liệu**: chỉ bảng lương / đợt thưởng / quyết toán nghỉ việc **đã ghi sổ** của người đó, theo **kỳ trả thu nhập** (không theo kỳ công). Mỗi chứng từ ghi: thu nhập chịu thuế, khoản đóng bảo hiểm bắt buộc, thu nhập tính thuế, số thuế đã khấu trừ, khoảng tháng trả thu nhập, năm.
2. **Phạm vi một chứng từ** *(chốt 18/12)*: một người × một năm × khoảng tháng chọn được (mặc định cả năm). Người ký HĐLĐ ≥ 3 tháng thường cấp một chứng từ cho cả năm; người vãng lai cấp theo lần hoặc khoảng tháng — cùng một cơ chế.
3. **Ảnh chụp số khi lập**: số trên chứng từ lưu lại tại lúc lập, không tự đổi khi bảng lương sửa sau.
4. **Ký hiệu và số** *(đề xuất)*: ký hiệu khai ở cài đặt (vd `CT/27E`); số tăng liên tục theo ký hiệu, 7 chữ số, không trùng, không nhảy; cấp số ngay khi lập.
5. **Huỷ** có lý do; chứng từ huỷ giữ số (không tái dùng). **Lập thay thế**: chứng từ mới số mới, ghi "thay thế số …".
6. **Bảng lương bị bỏ ghi sổ / sửa sau khi đã cấp** *(chốt 18/12)*: không chặn; danh sách đánh dấu **lệch** khi số hiện tại khác ảnh chụp, người dùng huỷ và lập thay thế.
7. **Không trùng**: một người không có hai chứng từ còn hiệu lực trùng tháng trong cùng năm.
8. **In** theo bố cục mẫu chứng từ khấu trừ thuế TNCN: phần tổ chức trả thu nhập (tên, MST, địa chỉ — *chốt 18/12: tạm khai ở cài đặt nhân sự, bỏ khi lõi cho module đọc hồ sơ sổ, obs-0007*; lưu vào ảnh chụp khi lập), phần người nộp thuế (họ tên, MST, CCCD/hộ chiếu, cư trú / không cư trú), phần thu nhập và thuế.
9. **Quyền** *(đề xuất)*: xem — `nhan-su:personal-income-tax-read`; lập / huỷ — `nhan-su:personal-income-tax-create`; mọi chi nhánh của người có quyền.
10. **Chưa làm (BLOCKED)**: ký số, gửi dữ liệu chứng từ điện tử cho cơ quan thuế, gửi cho người lao động qua email / cổng — chờ quyết định về nhà cung cấp chữ ký số và định dạng XML.

## 3. Không được sai

- Số thuế trên chứng từ = tổng thuế đã khấu trừ trên các bảng đã ghi sổ của người đó trong khoảng tháng, đúng tới đồng.
- Số chứng từ không trùng, không tái dùng sau khi huỷ.
- Không lập chứng từ cho tháng chưa có bảng đã ghi sổ.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | NV có bảng 01, 02/2027 đã ghi sổ; lập chứng từ năm 2027 tháng 1–2 | Số thuế = thuế tháng 1 + 2; số `0000001` theo ký hiệu |
| 2 | Lập lần hai cùng người, trùng tháng | Chặn trùng |
| 3 | Lập cho tháng chưa có bảng ghi sổ | Chặn |
| 4 | Chưa khai ký hiệu | Chặn, chỉ tới cài đặt |
| 5 | Kế toán không có quyền lập | 403 |
| 6 | Huỷ không lý do | Chặn ô lý do |
| 7 | Huỷ có lý do, lập lại | Số mới `0000002`, ghi thay thế số `0000001` |
| 8 | Bỏ ghi sổ bảng 02, sửa thuế, ghi sổ lại | Chứng từ số `0000002` đánh dấu lệch |
| 9 | In chứng từ | Bố cục đủ ba phần, số tiền đúng formatter |

## 5. Chưa chốt

- Quy tắc 4 (ký hiệu, số 7 chữ số tăng liên tục) và 9 (quyền): làm theo đề xuất, chờ bộ phận nghiệp vụ xác nhận.
- Quy tắc 10: ký số, gửi cơ quan thuế, gửi người lao động — BLOCKED.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **B16:** quy tắc 4 và 9 — đồng ý.
