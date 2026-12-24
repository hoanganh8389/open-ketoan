# App cửa hàng trên điện thoại
<!-- [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ1: hướng dẫn app cửa hàng /m (đăng nhập, chọn chi nhánh, trang chủ, cài ra màn hình chính) (đóng góp) -->

App cửa hàng là giao diện điện thoại của phần mềm kế toán, mở ở địa chỉ **/m** (ví dụ `https://<tên miền kế toán>/m`). Dùng chung tài khoản, chi nhánh và quyền với bản máy tính: số liệu, phiếu lập trên điện thoại giống hệt lập trên máy tính.

## Đăng nhập
- Nhập **Mã đơn vị**, **Email**, **Mật khẩu** như trên máy tính. Mã đơn vị được nhớ cho lần sau.
- Có tài khoản trang quản trị bán hàng thì bấm **Đăng nhập bằng tài khoản cửa hàng**.
- Tài khoản còn mật khẩu tạm: phần mềm chuyển sang bản máy tính để đổi mật khẩu trước.

## Chọn chi nhánh làm việc
- Danh sách chỉ có các chi nhánh bạn được gán vai trò (HT12). Không được gán chi nhánh nào thì nhờ quản trị gán.
- Phiếu lập trên điện thoại tự điền chi nhánh này. Đổi ở nút **Đổi** trên trang chủ.

## Trang chủ
- Có tối đa 5 ô: **Xem tồn**, **Nhập mua**, **Điều chuyển**, **Giá bán**, **Khuyến mại**. Ô hiện theo quyền của bạn tại chi nhánh đang làm, giống nút trên màn máy tính:

| Ô | Hiện khi có quyền |
|---|---|
| Xem tồn | Xem ở ACC83 Tổng hợp tồn kho hoặc ACC83N Tồn trên nhiều kho |
| Nhập mua | Thêm ở MH11 Chứng từ mua hàng |
| Điều chuyển | Nhận hàng ở KHO01 Chuyển kho |
| Giá bán | Thêm / sửa ở DM14 Bảng giá bán |
| Khuyến mại | Xem ở BH18 Chương trình khuyến mại |

- Ẩn ô chỉ để màn gọn: máy chủ vẫn kiểm quyền từng lệnh.
- Các màn điện thoại đang làm dần: đã có **Xem tồn**. Ô chưa có màn điện thoại mở nút **Mở màn trên bản máy tính**.
- **Bản máy tính** ở chân trang mở giao diện đầy đủ. Đường dẫn khác dưới /m báo "Màn này dùng trên máy tính".

## Xem tồn
<!-- [2026-12-24 12:05 PM kiennt] NT-HT-007 — GĐ2: hướng dẫn màn Xem tồn trên điện thoại (đóng góp) -->
- Gõ hoặc dán **mã hàng** rồi bấm **Xem**. Máy quét cầm tay cắm vào điện thoại cũng dùng được (máy quét gõ mã như bàn phím). Quét bằng camera và tìm theo mã vạch sẽ có sau.
- Gõ sai / gõ thiếu: màn liệt kê các mã gần giống, chạm để xem.
- Màn hiện:

| Mục | Nghĩa | Cùng số với |
|---|---|---|
| Số lớn | Tồn tại chi nhánh đang làm tới hôm nay | ACC83 cột Tồn cuối |
| Đầu tháng | Tồn ngày 1 của tháng này | ACC83 cột Tồn đầu (kỳ tháng này) |
| Nhập chuyển | Số nhận chuyển kho trong tháng | ACC83 cột Nhập chuyển kho |
| Đang chuyển đến | Phiếu chuyển kho đã xuất tới chi nhánh này, chưa nhận đủ: số còn chờ nhận và số phiếu | danh sách KHO01, trạng thái chờ nhận |
| Lô gần hết hạn nhất | Lô còn hàng có hạn dùng gần nhất tại chi nhánh, số còn lại | KHO05 Tồn theo lô |
| Tồn ở nơi khác | Tồn tới hôm nay ở các chi nhánh khác bạn được xem | ACC83N |
| Cùng nhóm tại shop | Hàng cùng nhóm còn tồn tại chi nhánh, chạm để xem mã đó | ACC83 lọc theo nhóm |

- Số tính theo đơn vị nhỏ nhất, như báo cáo tồn.
- Mục nào tài khoản không có quyền xem thì mục đó báo "Không có quyền xem mục này", các mục khác vẫn hiện.
- Đường dẫn có mã đang xem (/m/xem-ton?ma=…): gửi link cho đồng nghiệp là mở đúng mã.

## Cài ra màn hình chính
- Android (Chrome): bấm **Cài** trên thẻ "Cài app ra màn hình chính".
- iPhone (Safari): bấm nút Chia sẻ, chọn **Thêm vào MH chính**.
- Đóng thẻ thì lần sau không hiện lại trên máy đó.

## Mất mạng
- Đầu màn hiện "Mất mạng". App không giữ số liệu (tồn, giá, phiếu) trên máy: có mạng lại mới thấy số. Máy chỉ lưu phần vỏ giao diện để mở nhanh.

## Đăng xuất
- Bấm **Đăng xuất** ở chân trang chủ. Máy không giữ dữ liệu của người vừa đăng xuất.
