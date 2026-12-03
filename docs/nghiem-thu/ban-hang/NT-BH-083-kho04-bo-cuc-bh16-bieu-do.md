# NT-BH-083 · KHO04 form đề nghị điều chuyển hết vỡ bố cục; BH16 Tổng quan bán lẻ thành bảng điều hành biểu đồ
<!-- [2026-12-03 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-083: tạo phiếu, Đã chốt (Hoàng 03/12): KHO04 chỉ sửa vỡ bố cục; BH16 thẻ Tổng quan lưới 2×2 biểu đồ có Xem bảng; Số bill bị thiếu tách thẻ riêng; ô So với ra khỏi thanh lọc (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — KHO04 Đề nghị điều chuyển (module `de-nghi-dieu-chuyen`); Bán hàng — BH16 Tổng quan bán lẻ (module `pos`) |
| Mục được giao | Sửa giao diện của [NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md) (KHO04) và [NT-BH-075](NT-BH-075-bang-dieu-hanh-theo-kenh.md) / [NT-BH-008](NT-BH-008-pos-quan-tri-ban-le.md) (BH16) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 03/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 03/12/2026 (§2) |
| Trụ cột / tiêu chí | không đổi mức trụ cột; chỉ giao diện, không đổi API / số liệu |

## 1. Hiện trạng

- **KHO04 "Lập đề nghị điều chuyển":** thân hộp thoại rộng là lưới 4 cột; khối thông tin phiếu (3 cột ô nhập) và bảng hàng mỗi khối chỉ chiếm **một cột** → nhãn và ô nhập bị ép còn vài chục điểm ảnh, chữ chồng lên nhau; bảng hàng nằm bên cạnh thay vì bên dưới.
- **BH16 thẻ Tổng quan:** dưới hàng thẻ số là **4 bảng** (Theo chi nhánh, Theo hình thức thanh toán, Theo giờ, Mặt hàng bán chạy) xếp liền nhau, rồi khối "Số bill bị thiếu" → một màn nhiều bảng, khó nhìn, không ra dáng bảng tổng quan.
- **BH16 thanh lọc:** ô "So với" nằm trong bảng tham số nên hiện thành nhãn tóm tắt trên thanh lọc gọn, bị nút "Tìm kiếm" đè (chỉ thấy chữ "So"), và làm "Tất cả bộ lọc" luôn báo 1 bộ lọc.

## 2. Cách làm (Hoàng chốt 03/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | KHO04 bố cục | **Chỉ sửa vỡ**: khối thông tin phiếu (3 cột ô nhập) trải hết bề ngang ở trên, bảng hàng ở dưới, như thiết kế NT-BH-056. Không đổi ô, nút, luồng duyệt |
| C2 | BH16 thẻ Tổng quan | Giữ hàng thẻ số so kỳ. Thay 4 bảng bằng **lưới 2×2 thẻ biểu đồ**: (1) Doanh thu theo giờ — cột dọc theo giờ, trỏ cột xem số đơn / doanh thu; (2) Hình thức thanh toán — thanh ngang, số tiền + tỷ trọng %; (3) Top 10 chi nhánh — thanh ngang theo thuần, xếp giảm; (4) Top 10 mặt hàng bán chạy — thanh ngang theo doanh thu, kèm SL. Mỗi thẻ có nút **Xem bảng** mở bảng đầy đủ (cột như cũ, lọc, tổng cộng, Xuất Excel). Kỳ không có số → thẻ ghi "Chưa có doanh thu trong kỳ" |
| C3 | Số bill bị thiếu | **Tách thành thẻ riêng** thứ 3 cạnh "Tổng quan", "Theo kênh"; nội dung, cách xem không đổi |
| C4 | Ô "So với" (và "Loại kênh" của thẻ Theo kênh) | Ra khỏi bảng tham số, đặt ngay trên nội dung thẻ (đổi là xem lại luôn) → hết bị nút Tìm kiếm đè, "Tất cả bộ lọc" chỉ đếm bộ lọc thật. Chỉ sửa trong module `pos`, không sửa khung lọc dùng chung |

Không đổi API, số liệu, quyền. Không đổi Core.

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| KHO04 → Lập đề nghị | Ô Chi nhánh đề nghị / Chi nhánh nhận / Khách hàng / Lý do / Nhân viên / Ngày lập 3 cột hết bề ngang, Ghi chú một dòng, bảng hàng bên dưới rộng hết hộp thoại |
| KHO04 → mở đề nghị đã duyệt / từ chối | Thông báo trạng thái, khối thông tin, bảng hàng đều hết bề ngang |
| BH16 → Tổng quan, kỳ có đơn | Thẻ số + 4 thẻ biểu đồ 2×2; trỏ cột giờ thấy số; Top 10 chi nhánh / mặt hàng xếp giảm |
| Bấm "Xem bảng" ở một thẻ | Mở bảng đầy đủ như trước (lọc, tổng cộng, Xuất Excel) |
| BH16 → kỳ không có đơn | Mỗi thẻ biểu đồ ghi "Chưa có doanh thu trong kỳ" |
| BH16 → thẻ "Số bill bị thiếu" | Nhập cửa hàng + ngày xem như trước |
| Đổi "So với" | Thẻ số so lại kỳ mới; thanh lọc không còn nhãn bị đè |

Test tự động (thêm ở PR mã): hàm dựng số liệu biểu đồ (top 10 xếp giảm, tỷ trọng %, giờ đủ dải, kỳ trống).
