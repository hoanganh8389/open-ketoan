# NT-MH-059 · Đơn đặt hàng / phiếu nhập mua theo hợp đồng: cột "Đơn giá theo hợp đồng" cạnh "Đơn giá chưa thuế"
<!-- [2026-12-11 08:00 AM kiennt] NGHIEM-THU — NT-MH-059: tạo phiếu theo yêu cầu người dùng 11/12/2026 ("trong phiếu đặt hàng và mua hàng nếu theo hợp đồng thì thêm cột đơn giá theo hợp đồng bên cạnh cột đơn giá chưa thuế");
     chốt 11/12: phiếu tham chiếu hợp đồng thì hiện, không thì ẩn (không ẩn tay); lệch giá chỉ đổi màu + di chuột thấy chênh lệch. -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | Đơn đặt hàng, Phiếu nhập mua (form chứng từ mua hàng, bảng Hàng đặt / Hàng nhập) |
| Bộ phận yêu cầu | Phòng mua hàng |
| Ngày tạo | 11/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Khi đặt / nhập hàng theo hợp đồng, người lập phải thấy ngay giá đã ký trong hợp đồng **trên từng dòng**, đặt cạnh đơn giá đang nhập, để biết đơn giá có đúng hợp đồng không mà không phải mở hợp đồng ra so.

## 2. Khai báo trước
- Hợp đồng đang hiệu lực, đã khai giá mua ở MH29 › Giá và chính sách (giá Công ty và / hoặc giá riêng cho đơn vị).
- Không thêm dữ liệu, không đổi API. Cột chỉ để xem, không lưu.

## 3. Màn hình
**Khi phiếu có chọn Hợp đồng** (đơn đặt hàng và phiếu nhập mua):
- Thêm cột **Đơn giá theo hợp đồng**, đặt **ngay sau cột Đơn giá chưa thuế**. Phiếu nhập giá gồm thuế thì cột ghi "Đơn giá theo hợp đồng (gồm thuế)".
- Cột **hiện khi phiếu tham chiếu hợp đồng, không tham chiếu thì ẩn** (không có lựa chọn ẩn tay). Luôn ngay sau cột Đơn giá, kể cả khi người dùng đã kéo thả thứ tự cột.
- Cột cũ "Giá hợp đồng chưa thuế" (giá đã thoả thuận chung) không hiện trên phiếu theo hợp đồng để khỏi trùng.
- Giá lấy **đúng hợp đồng đang chọn**, theo thứ tự: giá riêng của đơn vị lập phiếu → giá của đơn vị cấp trên → giá Công ty của hợp đồng; theo ngày phiếu; quy về ĐVT của dòng và loại giá của phiếu (chưa / gồm thuế). **Không** lấy giá mua chung của NCC hay giá của hợp đồng khác.
- Mặt hàng hợp đồng chưa có giá: ô ghi "—", di chuột: "Hợp đồng chưa khai giá mặt hàng này".
- Đơn giá đang nhập **khác** giá hợp đồng: chỉ đổi màu ô và di chuột thấy chênh lệch (vd "Cao hơn giá hợp đồng 1.200 đ / Hộp"); không có nút áp giá. Cảnh báo lệch giá ở khung Kiểm tra giữ như hiện nay.
- Dòng hàng tặng / quà: ô để trống.

**Khi phiếu không theo hợp đồng:** giữ như hiện nay (cột ẩn "Giá hợp đồng chưa thuế" là giá đã thoả thuận với NCC).

## 4. Các bước thao tác
1. Hợp đồng HĐ-X (NCC N) đang hiệu lực, giá Công ty: mặt hàng A 100.000 đ / Thùng (chưa thuế, 1 Thùng = 24 Hộp); giá riêng chi nhánh CN02: mặt hàng A 96.000 đ / Thùng. Mặt hàng B thuộc hợp đồng nhưng chưa khai giá.
2. Lập Đơn đặt hàng chi nhánh CN01, chọn hợp đồng HĐ-X, thêm A (Thùng): cột Đơn giá theo hợp đồng = 100.000, ngay cạnh Đơn giá chưa thuế.
3. Đổi ĐVT dòng A sang Hộp: cột hiện 4.167 (100.000 / 24, làm tròn như đơn giá).
4. Sửa Đơn giá chưa thuế dòng A thành 105.000 (Thùng): ô Đơn giá theo hợp đồng đổi màu, di chuột thấy "Cao hơn giá hợp đồng 5.000 đ / Thùng".
5. Thêm B: cột ghi "—" kèm giải thích chưa khai giá.
6. Lập Phiếu nhập mua chi nhánh CN02 theo HĐ-X, mặt hàng A: cột = 96.000 (giá riêng của CN02).
7. Phiếu nhập giá gồm thuế (VAT 8%): tiêu đề "Đơn giá theo hợp đồng (gồm thuế)", A ở CN01 = 108.000.
8. Phiếu không chọn hợp đồng: không có cột này (như hiện nay).

## 5. Kết quả mong đợi
- Bước 2–3, 6–7: giá đúng hợp đồng đang chọn, đúng đơn vị, đúng ĐVT và loại giá của phiếu.
- Bước 4: lệch giá nhìn thấy ngay trên dòng.
- Bước 5, 8: không hiện giá sai nguồn.

## 6. Kết quả chạy
(điền khi bàn giao)
