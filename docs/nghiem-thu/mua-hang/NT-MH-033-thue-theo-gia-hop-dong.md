# NT-MH-033 · Đơn đặt / phiếu nhập lấy thuế suất theo dòng giá hợp đồng; tính thử không còn lỗi "Mã số thuế: không được để trống"
<!-- [2026-12-01 09:44 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH11 Chứng từ mua hàng → Đơn đặt hàng / Nhập mua (thêm hàng, Lấy từ hợp đồng, Điền mặt hàng của NCC) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Yêu cầu

Bổ sung cho [NT-MH-032](NT-MH-032-thue-tren-dong-gia-mua.md). Hợp đồng đã khai thuế trên dòng giá mua, nhưng lập đơn đặt hàng từ hợp đồng thì đơn chỉ lấy **giá**, còn **thuế** vẫn lấy từ mặt hàng. Mặt hàng chưa khai thuế nên ô thuế trống. Chân phiếu báo lỗi kỹ thuật *"Dữ liệu gửi lên không hợp lệ: Dòng phiếu › dòng 1 › Mã số thuế: không được để trống"*.

## 2. Thay đổi

| # | Chỗ | Sau khi sửa |
|---|---|---|
| 1 | Đơn đặt / phiếu nhập: chọn mã (+ Thêm hàng, gõ mã, Nhập Excel dòng hàng) — `PhieuMuaForm.tsx` | Dòng hàng mua lấy giá theo dòng giá (hợp đồng / NCC) thì lấy luôn **thuế của dòng giá đó**. Thứ tự: thuế dòng giá → thuế mặt hàng → trống (chọn tay, như NT-DM-021). Dòng giá cũ chưa có thuế thì theo mặt hàng như trước |
| 2 | **Lấy từ hợp đồng** / **Điền mặt hàng của NCC** — `DienMatHang.tsx` | Cùng luật như #1 |
| 2b | Ô **Thuế suất** trên dòng **đơn đặt hàng** — `PhieuMuaForm.tsx` | Trước: khoá khi thuế đã tự điền (chỉ mở khi dòng trống thuế). Sau (người dùng chốt 01/12/2026: "cho sửa tay ở đơn đặt hàng luôn"): **sửa tay được** như phiếu nhập; vẫn tự điền sẵn theo #1 |
| 3 | Tính thử phiếu đang nhập (`POST /purchase/analyze`, chạy mỗi lần sửa phiếu) — `service.ts` | Dòng hàng mua trống thuế không còn lỗi kỹ thuật 400. Vẫn tính thử (dòng đó tạm không thuế) và Trợ lý báo dòng kiểm tra chặn: *"Dòng n (mã): chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay trên dòng"*. Ghi phiếu thuế trống vẫn bị chặn như NT-DM-021 |

Không đổi: giá lấy như cũ; thuế mặt hàng ở DM10; phiếu đã ghi.

## 3. Cách kiểm tra

1. Hợp đồng → Giá mua: chọn thuế 5% cho dòng giá của mã chưa khai thuế (NT-MH-032) → Lưu.
2. Lập đơn đặt hàng của NCC đó, hợp đồng đó → **Lấy từ hợp đồng** → chọn mã → dòng có giá hợp đồng và thuế **5%**, tiền thuế tính đúng. Không còn câu đỏ "Mã số thuế".
3. **+ Thêm hàng** cùng mã → thuế 5%.
4. Mã chưa khai thuế, dòng giá cũng chưa có thuế → ô thuế trống, chọn được tay; Trợ lý báo "chưa chọn thuế suất", không ghi được tới khi chọn.
5. Mã đã khai 8%, dòng giá hợp đồng chọn 10% → đơn lấy 10%.
6. Đơn đặt hàng: ô thuế đã tự điền vẫn đổi tay được (ví dụ 5% → 10%), Ghi lưu đúng thuế đã đổi.

## 4. Kiểm thử tự động

- `apps/api/test/nt-mh-033-thue-theo-gia-hop-dong.test.ts`: tính thử dòng thuế trống → 200 + kiểm tra `line_no_tax` chặn đúng dòng; đã chọn thuế → không có; ghi phiếu thuế trống vẫn 400.

## 5. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
