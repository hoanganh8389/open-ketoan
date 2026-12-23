# Đơn online (BH30)
<!-- [2026-12-21 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: hướng dẫn màn Đơn online ở kế toán (đóng góp) -->

Màn này chỉ có số khi **BH17 Cài đặt bán hàng → Tính năng máy bán → "Đơn online"** đang bật. Màn **chỉ để xem**: đổi trạng thái, huỷ, hoàn tất đơn vẫn làm ở tab Đơn online của máy bán.

Khác tab Đơn online của máy bán (chỉ thấy cửa hàng đang mở máy, mặc định đơn còn mở), màn này thấy đơn của **mọi cửa hàng**, mọi trạng thái. Dùng để đếm, tra cứu và đối chiếu với số bên bot báo.

## Cách dùng

1. Chọn **khoảng ngày lập đơn** (mặc định hôm nay, tối đa 31 ngày) và **chi nhánh** (để trống = mọi cửa hàng bạn được xem).
2. Dải nút dưới thanh công cụ đếm số đơn theo trạng thái: **Tất cả · Đang mở · Mới · Đã xác nhận · Đang giao · Hoàn tất · Đã huỷ**. Bấm một nút để lọc.
3. Nút **Bộ lọc**: lọc thêm theo nguồn (FB, ZALO, tay…) hoặc tìm theo mã OL, SĐT, tên khách, mã bên bot.
4. Bấm đúp một dòng (hoặc tích một dòng rồi bấm **Xem chi tiết**) để xem dòng hàng, phí ship, báo chuyển khoản, nhật ký, hội thoại, khiếu nại và yêu cầu của khách.
5. Nút **Xuất Excel** trên thanh xuất đúng các dòng đang lọc.

## Đối chiếu với bot

Khi bên bot báo "đã đẩy N đơn" mà số trên máy bán ít hơn:

1. Bấm **Đối chiếu với bot**.
2. Dán danh sách mã bên bot gửi: mã OL hoặc mã bên bot, mỗi dòng một mã hoặc cách nhau dấu phẩy, tối đa 500 mã.
3. Bấm **Đối chiếu**. Màn báo bao nhiêu mã có trong kế toán, chia theo cửa hàng, và liệt kê riêng các mã **không có** để báo lại bên bot. Mỗi mã có kèm cửa hàng và trạng thái (ví dụ đơn đã huỷ thì máy bán không hiện ở bộ lọc "Đang mở").

## Phạm vi

- Cần quyền **xem báo cáo máy bán** (`pos:report`).
- Tài khoản bị giới hạn chi nhánh chỉ thấy đơn của các cửa hàng trong phạm vi. Mã thuộc cửa hàng ngoài phạm vi hiện "Ngoài phạm vi chi nhánh của bạn" khi đối chiếu.
- **Tiền hàng** là số lượng × giá trên đơn bot gửi. Máy bán tính lại giá và khuyến mại lúc Hoàn tất.
