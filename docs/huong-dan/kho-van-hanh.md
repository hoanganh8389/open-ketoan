# Kiểm soát vận hành kho (KHO12)
<!-- [2026-12-10 kiennt] NT-KHO-015 — màn xem nhanh trong ngày của quản lý kho (đóng góp) -->

Một màn xem nhanh việc trong ngày của kho. Mặc định chi nhánh đang làm việc; ô **Chi nhánh** chọn thêm chi nhánh và phân kho. Màn chỉ xem, không ghi sổ.

| Thẻ | Gồm | Việc tiếp |
|---|---|---|
| Cận date | Lô còn tồn ở từng chi nhánh · phân kho, hạn dùng còn ≤ 30 ngày hoặc đã hết hạn. Chip **Mức hạn**: Đã hết hạn · ≤ 7 · ≤ 15 · ≤ 30 ngày | Đẩy bán, trả NCC (ghi đúng số lô) hoặc huỷ có biên bản. Xem đủ lô ở *Tồn theo lô* (KHO05) |
| Điều chuyển trong kỳ | Từng dòng hàng của phiếu chuyển kho trong kỳ (mặc định hôm nay): xuất từ → nhận tại, **lô · hạn dùng** đã xuất, SL xuất, SL nhận, trạng thái | Bấm **Xem** để mở phiếu ở *Chuyển kho* (KHO01) |
| Lệch điều chuyển | **Nhận thiếu** (kèm phiếu trả phần thiếu và trạng thái) · **Từ chối nhận** — theo kỳ, mặc định từ đầu tháng · **Đi đường quá hạn**: đã xuất, chưa nhận quá số ngày chọn ở chip **Đi đường quá** (không theo kỳ) | Duyệt xuất phiếu trả; nhắc bên nhận xác nhận nhận hàng |

Phiếu nhận thiếu theo cách cũ (trước NT-KHO-014) hiện "Chưa có phiếu trả".

Số trên thẻ: Cận date = số lô; Điều chuyển = số phiếu · tổng SL xuất; Lệch = số dòng.
