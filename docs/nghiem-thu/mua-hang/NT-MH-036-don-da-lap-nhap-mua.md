# NT-MH-036 · Đơn đặt hàng: trạng thái "Đã lập nhập mua", hiện ở danh sách MH11 và đầu form đơn
<!-- [2026-12-01 11:09 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH11 Chứng từ mua hàng → thẻ Đơn đặt hàng (danh sách); form Đơn đặt hàng |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Yêu cầu

Đơn đặt hàng thêm trạng thái **"Đã lập nhập mua"** khi đơn đã có phiếu nhập mua. Màn danh sách đơn đặt hàng hiện cột trạng thái đó.

## 2. Thay đổi

| # | Chỗ | Sau khi sửa |
|---|---|---|
| 1 | Danh sách MH11, thẻ **Đơn đặt hàng** | Thêm cột **"Đơn: nhập mua"** (mặc định hiện, ngay sau cột Phiếu): *Chưa lập nhập mua* (xám) · *Đã lập nhập mua — chưa duyệt (n)* (vàng, phiếu nhập còn nháp / chờ duyệt) · *Đã lập nhập mua (n)* (xanh, có phiếu nhập đã duyệt). n = số phiếu nhập; rê chuột xem số phiếu. Lọc / xuất Excel theo cột như các cột khác. Ở thẻ khác bật được qua nút **Cột** |
| 2 | Đầu form **Đơn đặt hàng** | Cạnh trạng thái đơn hiện thêm nhãn *Đã lập nhập mua (n)* / *… — chưa duyệt (n)* khi đã có phiếu nhập |

Cách tính: phiếu nhập có **Theo đơn đặt hàng** là đơn này (lập từ đơn / chọn đơn), **trừ phiếu đã huỷ**. Phiếu nhập còn nháp cũng tính là đã lập. Không đổi trạng thái lưu của đơn (Nháp / Chờ duyệt / Đã duyệt / Đã huỷ) và luồng duyệt; cột *Đơn: đã nhận* (số lượng đã nhận) giữ như cũ.

## 3. Cách kiểm tra

1. Đơn đặt chưa có phiếu nhập → cột *Chưa lập nhập mua*.
2. Lập phiếu nhập kho từ đơn → Ghi nháp → cột *Đã lập nhập mua — chưa duyệt (1)*; mở đơn thấy nhãn tương ứng.
3. Duyệt phiếu nhập → *Đã lập nhập mua (1)*.
4. Huỷ phiếu nhập → đơn về *Chưa lập nhập mua*.

## 4. Kiểm thử

Chỉ giao diện (suy ra từ dữ liệu phiếu đã có — `receiptsOfOrder` của domain, đã có test). Kiểm trên màn 01/12/2026: DH26120017 (có NM26120009 đã duyệt) hiện *Đã lập nhập mua (1)* ở danh sách và đầu form; DH26120016 / DH26120018 *Chưa lập nhập mua*.

## 5. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
