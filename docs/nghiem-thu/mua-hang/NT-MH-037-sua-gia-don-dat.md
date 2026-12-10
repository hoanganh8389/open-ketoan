# NT-MH-037 · Đơn đặt hàng: đơn giá sửa tay được (tự điền sẵn giá hợp đồng / giá NCC)
<!-- [2026-12-01 11:15 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH11 Chứng từ mua hàng → Đơn đặt hàng |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu (yêu cầu 01/12/2026: "đơn đặt hàng đang không sửa được giá") |

## 1. Yêu cầu

Ô **Đơn giá** trên đơn đặt hàng hiện chỉ hiện chữ, khoá theo giá hợp đồng / giá mua của NCC. Mỗi lần sửa đơn, giá tự đưa về giá hợp đồng (*"Đơn giá đã cập nhật theo giá hợp đồng … Muốn giá khác thì sửa hợp đồng"*). Sửa: cho **sửa tay** đơn giá trên đơn đặt.

## 2. Thay đổi

| # | Chỗ | Sau khi sửa |
|---|---|---|
| 1 | Ô **Đơn giá** dòng đơn đặt | Là ô nhập như phiếu nhập. Vẫn **tự điền sẵn** giá hợp đồng / giá NCC khi chọn mã. Dòng chưa có giá: chữ mờ *"chưa có giá"* (NT-MH-035) |
| 2 | Tự đưa về giá hợp đồng | Dòng **đã sửa giá tay** thì giữ giá đã sửa (kể cả khi mở lại đơn); dòng chưa sửa vẫn tự cập nhật theo giá hợp đồng như cũ. Gõ lại đúng giá hợp đồng thì dòng quay về "theo hợp đồng" |
| 3 | Dữ liệu | Dòng phiếu thêm cờ `priceManual` (giá sửa tay) — lưu cùng dòng, không đổi CSDL |
| 4 | Kiểm tra | Giá sửa lệch giá thoả thuận: Trợ lý báo như luật sẵn có (`price_fixed` — lệch nhiều tô đỏ *"… cần cấp trên duyệt"*, kèm nhắc điều chỉnh giá hợp đồng nếu NCC đổi giá). Luật này **không chặn** duyệt (như trước) |

Không đổi: chiết khấu trên đơn đặt vẫn tự lấy theo chính sách (không gõ tay); thuế (NT-MH-033); giá hợp đồng ở MH29.

## 3. Cách kiểm tra

1. Mở đơn đặt nháp có giá theo hợp đồng 100.000 → sửa ô đơn giá 120.000 → giữ 120.000 (không tự về 100.000); Trợ lý báo lệch +20%.
2. Ghi → mở lại đơn → vẫn 120.000. Duyệt đơn được.
3. Gõ lại 100.000 → dòng trở lại theo giá hợp đồng.

## 4. Kiểm thử tự động

- `apps/api/test/nt-mh-037-sua-gia-don-dat.test.ts`: lưu đơn đặt dòng giá sửa tay → đọc lại giữ giá + `priceManual`; `price_fixed` không chặn; duyệt được.
- Kiểm trên màn 01/12/2026: DH26120016 dòng 190035001 sửa 100.000 → 120.000, Ghi, API trả `price 120000, priceManual true`.

## 5. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
