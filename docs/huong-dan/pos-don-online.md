# Đơn online (BH30)
<!-- [2026-12-21 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: hướng dẫn màn Đơn online ở kế toán (đóng góp) -->
<!-- [2026-12-25 10:05 AM Võ Hoàng] NGHIEM-THU — NT-BH-146 / 147: fanpage / nhân viên trực ở cột Nguồn; thẻ Chờ chia, Chia / Chuyển cửa hàng (đóng góp) -->

Màn này chỉ có số khi **BH17 Cài đặt bán hàng → Tính năng máy bán → "Đơn online"** đang bật. Màn **chỉ để xem** (trừ việc chia đơn của người điều phối, xem dưới): đổi trạng thái, huỷ, hoàn tất đơn vẫn làm ở tab Đơn online của máy bán.

Khác tab Đơn online của máy bán (chỉ thấy cửa hàng đang mở máy, mặc định đơn còn mở), màn này thấy đơn của **mọi cửa hàng**, mọi trạng thái. Dùng để đếm, tra cứu và đối chiếu với số bên bot báo.

## Cách dùng

1. Chọn **khoảng ngày lập đơn** (mặc định hôm nay, tối đa 31 ngày) và **chi nhánh** (để trống = mọi cửa hàng bạn được xem).
2. Dải nút dưới thanh công cụ đếm số đơn theo trạng thái: **Tất cả · Đang mở · Chờ chia · Mới · Đã xác nhận · Đang giao · Hoàn tất · Đã huỷ**. Bấm một nút để lọc.
3. Nút **Bộ lọc**: lọc thêm theo nguồn (FB, ZALO, tay…) hoặc tìm theo mã OL, SĐT, tên khách, mã bên bot.
4. Bấm đúp một dòng (hoặc tích một dòng rồi bấm **Xem chi tiết**) để xem dòng hàng, phí ship, báo chuyển khoản, nhật ký, hội thoại, khiếu nại và yêu cầu của khách.
5. Nút **Xuất Excel** trên thanh xuất đúng các dòng đang lọc.

## Chia đơn (người điều phối)

Bot có thể gửi đơn vào hàng đợi **Chờ chia** thay vì gửi thẳng cho một cửa hàng. Đơn chờ chia chưa hiện ở máy bán nào.

1. Tài khoản cần quyền **Điều phối đơn online** (`pos:online-order-assign`) kèm `pos:report`. Gán ở màn phân quyền.
2. Bấm nút **Chờ chia** ở dải đếm trạng thái: danh sách chỉ còn đơn chờ chia, cột **Cửa hàng bot báo giá** ghi cửa hàng bot đã chọn (hoặc "Bot chưa chọn được cửa hàng").
3. Tích một đơn, thanh **Đã chọn 1** hiện nút **Chia cho cửa hàng**. Chọn cửa hàng, ghi chú nếu cần, bấm **Chia đơn**. Máy bán của cửa hàng đó thấy đơn ngay lần tải sau; bot được báo để nhắn khách.
4. Đơn **Mới / Đã xác nhận** đã ở một cửa hàng: mở chi tiết, bấm **Chuyển cửa hàng** để đưa sang cửa hàng khác. Đơn đang giao hoặc đã đóng thì không chuyển được.
5. Tài khoản bị giới hạn chi nhánh chỉ chia được cho cửa hàng trong phạm vi.

Cột **Nguồn** ghi kênh, fanpage và nhân viên trực page (nếu bot gửi), ví dụ "FB · Sữa Mẹ Bé · Lan". Ô tìm tìm được theo tên fanpage và nhân viên.

### Tự động chia theo bot

Bot có bản đồ và chọn được cửa hàng gần khách nhất. Người điều phối có thể để hệ thống tự đưa đơn vào cửa hàng bot chọn, không phải chia tay.

1. Trên thanh công cụ, nút **Tự chia theo bot: Tắt / Bật** cho biết đang tắt hay bật; rê chuột xem ai đổi lần cuối và lúc nào. Bấm nút, xác nhận để đổi. Chỉ người điều phối **toàn đơn vị** đổi được; người bị giới hạn chi nhánh chỉ xem.
2. Khi bật: đơn bot gửi kèm cửa hàng hợp lệ vào thẳng cửa hàng đó. Ô người chia ghi tên người đã bật; cột **Nguồn** thêm "tự chia: <tên>".
3. Bot không gửi cửa hàng, hoặc cửa hàng không có / đã ngừng: đơn vẫn vào **Chờ chia**, cột cửa hàng báo giá ghi "Bot chưa chọn được cửa hàng". Chia tay như bước 3 ở trên.
4. Tắt lại: đơn bot lại vào **Chờ chia**. Đơn đã tự chia vẫn chuyển cửa hàng được như thường.

## Đối chiếu với bot

Khi bên bot báo "đã đẩy N đơn" mà số trên máy bán ít hơn:

1. Bấm **Đối chiếu với bot**.
2. Dán danh sách mã bên bot gửi: mã OL hoặc mã bên bot, mỗi dòng một mã hoặc cách nhau dấu phẩy, tối đa 500 mã.
3. Bấm **Đối chiếu**. Màn báo bao nhiêu mã có trong kế toán, chia theo cửa hàng, và liệt kê riêng các mã **không có** để báo lại bên bot. Mỗi mã có kèm cửa hàng và trạng thái (ví dụ đơn đã huỷ thì máy bán không hiện ở bộ lọc "Đang mở").

## Phạm vi

- Cần quyền **xem báo cáo máy bán** (`pos:report`).
- Tài khoản bị giới hạn chi nhánh chỉ thấy đơn của các cửa hàng trong phạm vi. Mã thuộc cửa hàng ngoài phạm vi hiện "Ngoài phạm vi chi nhánh của bạn" khi đối chiếu.
- **Tiền hàng** là số lượng × giá trên đơn bot gửi. Máy bán tính lại giá và khuyến mại lúc Hoàn tất.
