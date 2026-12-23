# Lập báo cáo tài chính (ACC99)

Lập bộ báo cáo tài chính cuối kỳ theo Thông tư 99/2025/TT-BTC, lưu lại để xem, in, sửa về sau. Mở ở **Tổng hợp → Lập báo cáo tài chính**.

## Lập báo cáo

1. Bấm **Lập báo cáo tài chính** (nút ▾ có thêm **Thuyết minh báo cáo tài chính**).
2. Hộp **Chọn tham số**: Kỳ báo cáo (Năm, 6 tháng đầu / cuối năm, Quý, Tùy chọn), Năm, Từ – Đến; doanh nghiệp đáp ứng / không đáp ứng giả định hoạt động liên tục; tích các báo cáo cần lập: **B01-DN** Báo cáo tình hình tài chính, **B02-DN** Báo cáo kết quả hoạt động kinh doanh, **B03-DN** Báo cáo lưu chuyển tiền tệ (trực tiếp). Bấm **Đồng ý**.
3. Hộp **Báo cáo tài chính**: mỗi báo cáo một thẻ. Số lấy từ sổ, cùng cách tính các màn B01, B02, B03.
   - Sửa tay được ô của chỉ tiêu chi tiết; dòng tổng tự tính lại.
   - **Lấy lại dữ liệu**: lấy lại số từ sổ (bỏ số đã sửa tay).
   - Thẻ B01-DN: **BCTC đã được kiểm toán**, **Ý kiến kiểm toán**.
   - Cuối hộp: **Người lập**, **Người đại diện theo pháp luật**, **Ngày lập** (bắt buộc; điền sẵn theo Hồ sơ in HT16).
4. **Kiểm tra báo cáo**: đối chiếu Tổng tài sản [280] = Tổng nguồn vốn [440]; tiền cuối kỳ B03 [70] = B01 [110]; tiền đầu kỳ B03 [60] = số đầu năm B01 [110]; lợi nhuận sau thuế B02 [60] với B01 [420b].
5. Chân hộp: **Hủy** · **Ghi** · **Ghi và In**.

Số liệu lấy cho cả đơn vị (mọi chi nhánh). Cột: B01 số cuối kỳ và số đầu năm; B02, B03 kỳ này và cùng kỳ năm trước.

## Danh sách đã lập

Cột Kỳ báo cáo, Tên báo cáo, Mẫu, Thông tư áp dụng, Người lập, Ngày lập; **Xem** mở bộ đã lập ở chế độ xem (In, Sửa), **Xoá** xoá bộ đã lập.

Ghi là chụp số tại lúc lập: sổ sửa sau đó thì mở bộ đã lập, bấm **Sửa** → **Lấy lại dữ liệu** → **Ghi**.

Báo cáo lưu chuyển tiền tệ theo phương pháp gián tiếp (B03-DN-GT) đang phát triển.

<!-- [2026-12-22 09:10 AM kiennt] BL-12 — bộ tổng hợp nhiều đơn vị (đóng góp) -->
## Bộ tổng hợp nhiều đơn vị

Thẻ **Bộ tổng hợp nhiều đơn vị** dùng khi doanh nghiệp có nhiều đơn vị hạch toán (trụ sở, chi nhánh). Chọn **Năm**, **Tháng** (hoặc Cả năm).

- **Theo sổ hiện tại (chưa lưu)**: B01, B02, B03 có cột từng đơn vị, **Cộng**, **Loại trừ**, **Tổng hợp**. Số từng đơn vị lấy đúng từ báo cáo đơn lẻ của đơn vị đó. Đánh dấu **Ẩn dòng không có số** để bảng gọn.
- **Bút toán loại trừ** chỉ nằm trên bộ báo cáo, không ghi vào sổ của đơn vị nào:
  - E01: vốn cấp cho đơn vị trực thuộc (B01 335 với 213).
  - E02: phải thu, phải trả nội bộ của từng cặp đơn vị (B01 317 với 133).
  - E03: phí dịch vụ nội bộ (TK 51136): giảm doanh thu và chi phí quản lý cùng số, lợi nhuận không đổi.
  - E05: khoản mới một bên ghi nhưng có chứng từ gốc. Tiền đang chuyển đưa về Tiền (111, thêm vào B03 07). Hàng đang đi đường đưa về Hàng tồn kho (141).
  - Lãi chưa thực hiện trong hàng bán nội bộ còn tồn (E04) chưa đưa vào bộ.
- **Bảng kiểm**: mọi chênh nội bộ có căn cứ; 280 = 440; 133 và 317 sau loại trừ bằng 0; vốn cấp 213 = vốn nhận 335; loại trừ không đổi lợi nhuận; tiền B03 70 = B01 110; mọi chi nhánh đã khai đơn vị hạch toán. Có chênh không căn cứ thì bộ **không tự cân**: dòng còn nguyên số chênh, không gửi duyệt được. Xử lý chênh (đối chiếu ở màn Công nợ nội bộ) rồi lập lại.

Các bước:

1. **Lập bộ tổng hợp**: chụp số hiện tại thành một lần lập (lần 1, 2, …), trạng thái Nháp. Lập không ghi gì vào sổ.
2. Người lập bấm **Gửi duyệt**. Chỉ gửi được khi bảng kiểm đạt và sổ chưa đổi từ lúc lập.
3. Kế toán trưởng (quyền khoá kỳ) bấm **Duyệt**, hoặc **Trả lại** kèm lý do (bắt buộc). Người lập không được tự duyệt bộ của mình.
4. Bị trả lại thì sửa sổ, lập lần mới rồi gửi lại. Mọi lần lập đều được giữ cùng lịch sử Lập / Gửi duyệt / Trả lại / Duyệt (bấm **Xem**).

Cột **Sổ sau khi lập** = Đã đổi khi sổ có thay đổi sau lần lập đó. Số của lần đó (kể cả lần đã duyệt) giữ nguyên; muốn số mới thì lập lần mới.
