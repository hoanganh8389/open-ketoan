# NT-MH-051 · MH11 danh sách chứng từ theo khung chung (như NT-MH-039), bảng giãn kín màn, bỏ dòng gợi ý phím trên phiếu
<!-- [2026-12-09 kiennt] NGHIEM-THU — người dùng gửi ảnh màn MH11, yêu cầu sửa giao diện; bỏ dòng "F3 tìm hàng · Ctrl + V…" trên phiếu mua. (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng (web) — `chung-tu/ChungTuPage.tsx`, `chung-tu/PhieuMuaForm.tsx`; khung dùng chung `components/BangXemNhanh.tsx` + `bang-xem-nhanh.css` (không sửa API, không migration) |
| Màn hình | MH11 Chứng từ mua hàng; màn dùng chung khung xem nhanh: KHO08 / KHO09, danh sách chứng từ Quỹ |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng
1. Bảng chứng từ cao cố định 32% màn (~7 dòng), dưới khung Xem nhanh còn trống cả khoảng lớn.
2. Khung Xem nhanh lúc chưa chọn phiếu thấp, chọn phiếu thì cao lên — bảng trên không đổi, trang trống / cuộn tuỳ lúc.
3. Nút "+ N chứng từ lập trong kỳ, ngày hạch toán ngoài kỳ — hiện" dài, đẩy xuống một hàng riêng.
4. Phiếu mua có dòng chữ "F3 tìm hàng · Ctrl + V dán dòng từ Excel · …" trên lưới hàng — người dùng không cần.

## 2. Thay đổi
- **MH11 dựng lại bằng khung chung** (`components/khung`, như nhánh giao diện khung NT-MH-039 / KHO08–09 NT-KHO-009):
  - Bỏ dòng tiêu đề màn và ô lọc trên cùng; một thanh `ThanhDanhSach`: Chi nhánh (cây) · Kỳ (một lịch từ – đến) · nút ngoài kỳ ‖ Thêm ▾ · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc · Thiết lập cột · Hướng dẫn (nút biểu tượng).
  - Nhà cung cấp, trạng thái, theo đơn / ngoài đơn, hoá đơn, khoản mục, chỉ phiếu lỗi → ngăn **Bộ lọc** (`useBoLoc`, bấm Lọc mới áp).
  - Bảng DataGrid `gon`: cột mặc định Ngày · Số · Loại · Tên NCC · Tổng tiền · **Trạng thái** (gộp Phiếu + Sổ, có màu) · **Chức năng** (Xem / Sửa / Lập phiếu nhập ▾, In phiếu); cột khác bật ở Thiết lập cột. Chân "Tổng số".
  - Thêm ▾ giữ luật 09/12: mũi tên mỗi thẻ chỉ có nghiệp vụ con của thẻ; thẻ Tất cả đủ danh sách + Hợp đồng.
  - Bỏ nút Mở / sửa, In, Danh sách phiếu / Gom theo… trên thanh (đã có ở cột Chức năng; MH11 luôn danh sách phiếu).
  - Xem nhanh dưới bảng giữ nguyên (bấm một dòng xem, bấm hai lần mở).
- Chưa kéo vạch: bảng **tự giãn kín phần còn lại của màn** (trừ khung Xem nhanh). Kéo vạch thì nhớ chiều cao đã kéo như trước; **bấm đúp vạch: trở lại tự giãn**.
- Khung Xem nhanh **cao cố định** (trống hay có phiếu như nhau), dòng hàng cuộn trong khung → bấm dòng không làm bảng nhảy.
- Nút ngoài kỳ rút gọn: "**+ N hạch toán ngoài kỳ**"; giải thích + danh sách số chứng từ ở chú thích khi trỏ chuột. Bấm vẫn mở rộng khoảng ngày như cũ.
- Bỏ dòng gợi ý phím trên lưới phiếu mua (F3, dán Excel vẫn dùng được).

## 3. Kết quả mong đợi
| Ca | Mong đợi |
|---|---|
| MH11, màn 1440×900, kỳ nhiều phiếu | Bảng hiện ~12 dòng, Xem nhanh sát đáy, trang không có thanh cuộn dọc |
| Bấm một dòng | Xem nhanh hiện dòng hàng trong khung cũ, bảng không đổi chiều cao |
| Kéo vạch rồi tải lại | Giữ chiều cao đã kéo; bấm đúp vạch → tự giãn lại |
| Thanh nút MH11 | Một hàng (không còn nút ngoài kỳ rớt dòng) |
| KHO08 / KHO09 / Quỹ | Cùng khung: bảng tự giãn, Xem nhanh cao cố định |
| Mở phiếu mua | Không còn dòng "F3 tìm hàng · Ctrl + V…" |
