# Phân tích chuyển kho (KHO13)
<!-- [2026-12-17 11:00 PM Nguyễn Văn Thủy] KHO13 (đóng góp) -->

Cho biết cửa hàng nào đang thiếu bao nhiêu so với tồn max, và lập nhanh phiếu chuyển kho cho cửa hàng đó.

## Các bước

1. Chọn **Kho tổng** và **Kho xuất**.
2. Bấm một cửa hàng ở biểu đồ hoặc bảng để xem các mặt hàng đang thiếu.
3. Tích mặt hàng cần chuyển, hoặc bấm **Chọn tất cả** / **Chọn hết hàng**. Sửa được **SL chuyển**.
4. Bấm **Tạo phiếu**, xem lại kho xuất, cửa hàng nhận và số lượng, rồi bấm **Tạo phiếu nháp**.
5. Phiếu mở ở *Phiếu chuyển kho* (KHO01). Kiểm lại rồi nhờ người khác **Duyệt xuất**: người tạo phiếu nháp không tự duyệt được. Phiếu nháp chưa trừ tồn. <!-- [2026-12-24 04:56 PM kiennt] BL-04 — người lập, người sửa cuối không tự duyệt xuất phiếu nháp (đóng góp) -->

## Cách tính

| Cột | Nghĩa |
|---|---|
| Cần chuyển | Tồn max − tồn − đang về − phiếu nháp, làm tròn thùng theo cài đặt ở Tồn max (MH16) |
| Đang về | Đã xuất chưa nhận, và đề nghị đã chốt ở MH19 |
| Phiếu nháp | Đã lên phiếu chuyển kho nháp, chưa duyệt xuất |
| Kho xuất còn | Tồn kho xuất − đề nghị đã chốt − phiếu nháp xuất từ kho đó |

Tình trạng: **Hết hàng** (không còn tồn) · **Thiếu nhiều** (dưới một nửa tồn max, hoặc dưới tồn min) · **Thiếu ít** · **Đủ**.

## Tránh lập trùng

Cột **Phiếu đang xử lý** cho biết cửa hàng đã có mấy phiếu nháp, mấy phiếu chờ nhận. Bấm vào để xem và mở phiếu. Phiếu nháp không dùng nữa thì huỷ ở KHO01.

## Lịch chuyển kho

Thẻ **Lịch chuyển kho**: mỗi dòng một cửa hàng, bấm ô thứ để chọn ngày chuyển (thường 2 ngày một tuần), rồi **Lưu lịch**. Khung giờ, người phụ trách xe, số xe, ghi chú điền hay để trống đều được. Bỏ hết các thứ là bỏ lịch.

Mục **Đến lịch hôm nay** liệt kê cửa hàng phải chuyển trong ngày. **Chưa lập** nghĩa là hôm nay chưa có phiếu chuyển nào cho cửa hàng đó; bấm vào để lập.
