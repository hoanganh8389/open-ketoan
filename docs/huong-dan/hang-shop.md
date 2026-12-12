# Hạng shop (DM21)

<!-- [2026-12-11 08:00 AM kiennt] NT-DM-023 — hướng dẫn màn Hạng shop (đóng góp) -->

Hạng shop dùng để **chia chi phí chung** của HO và chi nhánh xuống từng shop. Mỗi hạng có một **trọng số**:

- chi phí chuẩn = chi phí chung của đơn vị cấp trên ÷ tổng trọng số các shop bên dưới;
- mỗi shop nhận chi phí chuẩn × trọng số của mình.

Ví dụ: chi nhánh có 4 shop Thường (1), 2 shop Plus (1,5), 1 shop Premium (2). Tổng trọng số là 9. Chi phí chung 90 triệu thì chi phí chuẩn là 10 triệu: shop Thường nhận 10, Plus nhận 15, Premium nhận 20.

Chỉ **kế toán trưởng** (và chủ đơn vị) vào được màn này và đổi được hạng của shop.

## Hạng và trọng số
- Tự thêm bao nhiêu hạng cũng được: mã, tên, trọng số (lớn hơn 0). Phần mềm không tạo sẵn hạng nào.
- **Công ty không chia hạng thì không cần khai gì**: shop không có hạng mang trọng số 1, chi phí chia đều.
- Sửa trọng số có tác dụng ngay. Mỗi lần thêm, sửa, xoá đều ghi ở thẻ **Nhật ký**.
- Hạng đang có shop mang thì không ngừng dùng, không xoá được. Đổi hạng các shop đó trước.

## Hạng của shop
- Shop là đơn vị ở Cơ cấu tổ chức có **Tên gọi cấp** là Cửa hàng (hoặc Shop, Điểm bán).
- Đổi hạng từng shop: ở **Cơ cấu tổ chức**, mở đơn vị và chọn ô **Hạng shop**.
- Đổi nhiều shop một lần: ở thẻ **Hạng của shop**, tích chọn các cửa hàng, bấm **Đổi hạng**.
- **Không nhận phân bổ chi phí chung**: dùng cho đơn vị khai là Cửa hàng nhưng không chịu chi phí chung, ví dụ bộ phận online.
- Lịch sử đổi hạng của từng shop xem ở thẻ Lịch sử của đơn vị trong Cơ cấu tổ chức.

## Shop theo hạng
Mỗi đơn vị cấp trên (HO, miền, chi nhánh…) có một dòng: số shop từng hạng, số shop không hạng, **tổng trọng số** của mọi shop bên dưới.
- Báo cáo tính theo cơ cấu hiện tại.
- Không tính cửa hàng ngừng hoạt động và cửa hàng không nhận phân bổ.
