# NT-MH-031 · Bảng giá mua hợp đồng / giá NCC: gõ 0 thì ô hiện 0, không trở lại "chưa thiết lập"
<!-- [2026-11-30 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | Hợp đồng mua hàng → Giá mua (bảng giá theo hợp đồng); Giá mua NCC theo mã (form sửa giá) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 30/11/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Yêu cầu

Bổ sung cho [NT-MH-030](NT-MH-030-gia-mua-bang-0.md), giá mua khai bằng 0 có chủ đích.

Hiện tại, gõ **0** vào ô *Giá chưa thuế* / *Giá gồm thuế (quy đổi)* rồi rời ô thì ô lại hiện chữ mờ "chưa thiết lập". Giá 0 vẫn được lưu, nhưng người dùng tưởng chưa nhập.

Sửa:
1. Ô giá đã gõ 0 hiện **0**, cả ô chưa thuế lẫn ô gồm thuế.
2. Chỉ ô **trống** (chưa khai giá) mới hiện "chưa thiết lập", như cũ.
3. Form sửa giá ở *Giá mua NCC theo mã* cũng hiện 0.

Không đổi cách lưu: 0 lưu là 0, trống lưu là chưa khai giá.

## 2. Cách kiểm tra

1. Mở hợp đồng mua → **Giá mua** → Sửa. Ở một dòng, gõ `0` vào *Giá chưa thuế* rồi bấm ra ngoài: ô hiện `0`, ô gồm thuế tự quy đổi cũng hiện `0`.
2. Xoá trắng ô: hiện lại "chưa thiết lập".
3. Lưu thay đổi, mở lại: dòng giá 0 vẫn hiện `0`.

## 3. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
