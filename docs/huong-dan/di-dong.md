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
- Các màn điện thoại đang làm dần. Ô chưa có màn điện thoại mở nút **Mở màn trên bản máy tính**.
- **Bản máy tính** ở chân trang mở giao diện đầy đủ. Đường dẫn khác dưới /m báo "Màn này dùng trên máy tính".

## Cài ra màn hình chính
- Android (Chrome): bấm **Cài** trên thẻ "Cài app ra màn hình chính".
- iPhone (Safari): bấm nút Chia sẻ, chọn **Thêm vào MH chính**.
- Đóng thẻ thì lần sau không hiện lại trên máy đó.

## Mất mạng
- Đầu màn hiện "Mất mạng". App không giữ số liệu (tồn, giá, phiếu) trên máy: có mạng lại mới thấy số. Máy chỉ lưu phần vỏ giao diện để mở nhanh.

## Đăng xuất
- Bấm **Đăng xuất** ở chân trang chủ. Máy không giữ dữ liệu của người vừa đăng xuất.
