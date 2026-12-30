# NT-DM-031 · DM14 lưới giá: nút Sửa giá luôn hiện + Lịch sử giá
<!-- [2026-12-23 02:30 PM Võ Hoàng] NGHIEM-THU — tạo phiếu theo góp ý 23/12, chốt cùng ngày (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (bảng giá bán) |
| Màn hình | DM14 Bảng giá bán — lưới giá của một bảng giá |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 23/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 23/12/2026) |

## 1. Yêu cầu

1. Trước đây sửa được giá ngay trên lưới, sửa trong dòng, sửa hàng loạt rồi lưu. Nay không thấy chỗ sửa.
   - **Nguyên nhân:** từ 15/12 (S047-37, khuôn thanh danh sách chung) nút **Sửa giá** chuyển vào thanh "Đã chọn N", chỉ hiện sau khi tích dòng. Chức năng vẫn còn nhưng bị giấu.
2. Sửa giá có lưu nhật ký không?
   - **Có:** từ NT-DM-025 (14/12) mỗi lần **Ghi giá** (sửa tay hoặc nhập Excel) đều ghi vào nhật ký bằng chứng: người sửa, giờ, giá cũ → giá mới từng ô, nguồn.
   - **Nhưng** chưa có màn nào xem được.

## 2. Chốt (23/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Chỗ sửa giá | Nút **Sửa giá** luôn hiện trên thanh của lưới giá (người có quyền ghi, bảng không phải bảng tự động). Không tích dòng = mở ô giá của **mọi dòng đang hiện** (lọc / tìm trước để sửa hàng loạt). Có tích = chỉ các dòng đã tích. Sau đó vẫn **Điền theo tỉ lệ / Bỏ sửa / Ghi giá** như cũ |
| 2 | Xem nhật ký | Thêm nút **Lịch sử giá**: mỗi ô đổi giá một dòng. Lọc mã + khoảng ngày, Xuất Excel. Tích đúng một dòng rồi bấm thì lọc sẵn mã đó. Đọc từ nhật ký sẵn có, không migration |

## 3. Thay đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | Thanh lưới giá DM14 | Sửa giá chỉ hiện khi đã tích dòng | **Sửa giá** + **Lịch sử giá** luôn hiện. Không có dòng nào đang hiện thì Sửa giá khoá, kèm lý do |
| 2 | Hộp **Lịch sử giá** | — | Cột: Thời gian · Người sửa · Mã hàng · Tên hàng · ĐVT · Giá cũ · Giá mới · Chênh · Nguồn (Sửa tay / Nhập Excel). Mới trước, tối đa 500 lần ghi gần nhất. Ô ghi lại đúng giá cũ không thành dòng. Bỏ giá → Giá mới trống |
| 3 | API | — | `GET /api/v1/catalog/price-lists/:code/history?sku=&from=&to=` (quyền `catalog:read`) |
| 4 | Bảng giá tự động | Chỉ xem | Không đổi: không Sửa giá, không Lịch sử giá (phần mềm tự ghi) |

Không đổi: cách ghi giá (nguyên tử, báo lệch khi giá bị sửa đồng thời, chống bấm lặp), nhập Excel, nhật ký đã ghi.

## 4. Cách kiểm tra

Test tự động: `apps/api/test/nt-dm-031-lich-su-gia.test.ts` (T1–T3), `apps/web/src/features/catalog/nt-dm-031-sua-gia.test.tsx`.

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | DM14 chọn bảng giá công ty, chưa tích dòng nào | Thanh lưới có **Sửa giá** và **Lịch sử giá** |
| 2 | Tìm "sữa" ở cột Tên hàng → bấm **Sửa giá** | Ô Đơn giá của mọi dòng đang hiện thành ô nhập. Sửa vài ô → **Ghi giá (n ô)** → báo đã ghi |
| 3 | Tích 2 dòng → **Sửa giá** | Chỉ 2 dòng đó mở ô nhập |
| 4 | Bấm **Lịch sử giá** | Các ô vừa sửa: người sửa, giờ, giá cũ → giá mới, Chênh, Nguồn "Sửa tay" |
| 5 | Nhập Excel đơn giá một ô → Lịch sử giá | Thêm dòng Nguồn "Nhập Excel" |
| 6 | Tích đúng 1 dòng → **Lịch sử giá** | Ô Mã hàng lọc sẵn mã đó |
| 7 | Chọn bảng giá tự động | Không có Sửa giá / Lịch sử giá |
| 8 | Người chỉ có quyền xem | Có Lịch sử giá, không có Sửa giá |
