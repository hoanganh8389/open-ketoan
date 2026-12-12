# NT-KHO-015 · Kiểm soát nội bộ (KHO12): cận date theo lô, điều chuyển trong kỳ, lệch điều chuyển
<!-- [2026-12-10 kiennt] NGHIEM-THU — NT-KHO-015: tạo phiếu theo yêu cầu người dùng 10/12/2026 ("màn hình quản lý vận hành thông báo tồn cận date, lô, số lượng điều chuyển trong ngày, lệch điều chuyển"); chốt qua câu trả lời 10/12: 3 thẻ + đi đường quá hạn; ngưỡng 30 / 15 / 7 ngày + hết hạn; dữ liệu thử trên bản sao + test tự động. -->

| | |
|---|---|
| Phân hệ | Kho |
| Màn hình | KHO12 Kiểm soát nội bộ (`/kho/kiem-soat-noi-bo`) — menu Báo cáo kho |
| Bộ phận yêu cầu | Phòng kế toán / quản lý kho |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Quản lý kho cần một màn xem nhanh trong ngày, khỏi phải mở từng báo cáo:
- hàng nào sắp hết hạn, nằm lô nào, kho nào, còn bao nhiêu;
- hôm nay chuyển đi / chuyển đến những gì, lô nào, đã nhận chưa;
- phiếu nào lệch: nhận thiếu, bị từ chối, hàng đi đường quá lâu chưa nhận.

## 2. Khai báo trước
- Màn chỉ **đọc**, không ghi sổ. Số liệu lấy từ phân lô (`inventory_lot_moves`) và phiếu chuyển kho KHO01.
- Giao diện như KHO10:
  - hàng thẻ kiểu xem (`TheDanhSach`), số đếm trên từng thẻ;
  - thanh nút một hàng (`ThanhDanhSach`): Chi nhánh (kèm phân kho) · Kỳ · chip lọc ‖ Làm mới · Xuất Excel · In · Thiết lập cột · Hướng dẫn;
  - bảng `DataGrid gon`, cột Chức năng mở phiếu.
- Thẻ **Cận date**:
  - mỗi dòng: một lô còn tồn ở một chi nhánh · phân kho, hạn dùng còn ≤ 30 ngày hoặc đã hết hạn;
  - chip **Mức hạn**: Tất cả · Đã hết hạn · Còn ≤ 7 ngày · Còn ≤ 15 ngày · Còn ≤ 30 ngày (ngưỡng như MH08 / KHO05);
  - sắp xếp hạn gần trước; không dùng ô Kỳ (tính đến hôm nay).
- Thẻ **Điều chuyển trong kỳ**:
  - mỗi dòng: một dòng hàng của phiếu chuyển kho có ngày chứng từ trong kỳ (mặc định hôm nay), không gồm phiếu đã huỷ;
  - kèm **lô / hạn dùng** đầu xuất đã xuất (phiếu nháp: lô ghi trên dòng nếu có), SL xuất, SL nhận, trạng thái;
  - chip **Trạng thái**: Tất cả · Nháp · Đã xuất, chờ nhận · Đã nhận · Từ chối nhận.
- Thẻ **Lệch điều chuyển**, chip **Loại lệch**:
  - **Nhận thiếu**: dòng của phiếu đã nhận có SL nhận < SL xuất. Kèm phiếu trả phần thiếu (NT-KHO-014) và trạng thái, hoặc "chưa có phiếu trả" (dữ liệu cũ);
  - **Từ chối nhận**: phiếu bên nhận từ chối (hàng về lại bên chuyển);
  - **Đi đường quá hạn**: phiếu đã xuất, chưa nhận, ngày chứng từ cách hôm nay **quá 1 ngày** (mặc định, đổi được 1 / 2 / 3 / 7 ngày ở chip **Quá**). Loại này không theo ô Kỳ vì còn mở;
  - Nhận thiếu / Từ chối theo ô Kỳ (mặc định từ đầu tháng tới hôm nay).
- Lọc Chi nhánh: phiếu có chi nhánh xuất **hoặc** nhận trong các chi nhánh chọn (như KHO01). Phân kho: kho xuất hoặc kho nhập.
- Quyền:
  - thẻ Cận date theo quyền đọc báo cáo (`reports:read`), như KHO05;
  - hai thẻ điều chuyển theo quyền xem KHO01 (`kho.chuyen-kho` · xem).
- API mới (chỉ đọc):
  - `GET /api/v1/kho/van-hanh/dieu-chuyen?from&to&branchCodes&warehouses`;
  - `GET /api/v1/kho/van-hanh/lech?from&to&branchCodes&warehouses&quaNgay`.
- Không migration.

## 3. Các bước thao tác
1. Kho → Báo cáo kho → **Kiểm soát nội bộ (KHO12)**.
2. Thẻ Cận date: chọn chi nhánh / phân kho, chọn mức hạn ở chip.
3. Thẻ Điều chuyển trong kỳ: mặc định hôm nay. Đổi kỳ, lọc trạng thái, bấm **Xem** để mở phiếu ở KHO01.
4. Thẻ Lệch điều chuyển: lọc loại lệch; đổi ngưỡng "Quá N ngày" của hàng đi đường. Bấm **Xem** mở phiếu gốc, bấm số phiếu trả để mở phiếu trả.
5. Xuất Excel / In từng thẻ.

## 4. Kết quả mong đợi
- Lô hạn còn 5 ngày, tồn 24 ở 07000 · KHH → dòng ở Cận date, mức "Còn ≤ 7 ngày". Lô còn 60 ngày không hiện.
- Phiếu chuyển hôm nay 3 lon lô L1 hạn 01/03/2027, đã nhận 3 → dòng ở Điều chuyển trong kỳ, SL xuất 3, SL nhận 3, "Đã nhận".
- Phiếu nhận 2 / 3 → Lệch: Nhận thiếu, lệch 1, phiếu trả CK… · Nháp.
- Phiếu đã xuất 3 ngày trước, chưa nhận → Lệch: Đi đường quá hạn, 3 ngày.
- Phiếu bị từ chối → Lệch: Từ chối nhận.
- Số đếm trên thẻ khớp số dòng của thẻ (theo lọc chi nhánh).

## 5. Kết quả chạy
(điền khi bàn giao)
