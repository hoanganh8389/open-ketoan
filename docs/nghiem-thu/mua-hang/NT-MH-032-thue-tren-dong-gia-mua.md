# NT-MH-032 · Thuế suất trên dòng giá mua (hợp đồng / giá NCC): mặt hàng chưa khai thuế thì bắt buộc chọn, không tự lấy 8%
<!-- [2026-12-01 09:02 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | Hợp đồng mua hàng → Giá mua (bảng giá theo hợp đồng); hồ sơ NCC → Mặt hàng & giá mua; DM10 form mặt hàng → thẻ Mua hàng (Giá mua theo NCC, hộp Khai / Sửa giá mua) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu (người dùng chốt 01/12/2026: "lưu riêng trên dòng giá", đã xin nhường tệp dòng HD) |

## 1. Yêu cầu

Bổ sung cho [NT-DM-021](../danh-muc/NT-DM-021-thue-gtgt-mat-hang-khong-bat-buoc.md). Sau NT-DM-021, mặt hàng được để trống thuế, nhưng bảng giá mua vẫn tự lấy **8%** (`thueMacDinh()`) để quy đổi giá chưa thuế ↔ gồm thuế. Mức % lấy từ bảng viết cứng trong mã, không đọc danh mục loại thuế.

Sửa:
1. Cột **Thuế** trên dòng giá mua là ô chọn. Danh sách lấy từ **danh mục loại thuế** (`/api/v1/tax-codes`, như các ô thuế khác), mức % cũng lấy từ danh mục.
2. Mặt hàng **đã khai thuế** thì ô tự chọn sẵn thuế đó, người dùng đổi được.
3. Mặt hàng **chưa khai thuế** thì ô **để trống**, không tự lấy mức nào. Ô "Giá gồm thuế (quy đổi)" để trống tới khi chọn thuế. Nút **Lưu** báo lỗi: *"Mã … (ĐVT): chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn ở cột Thuế"*.
4. Thuế đã chọn **lưu riêng trên dòng giá** (cột mới `supplier_products.tax_code`). Thuế của mặt hàng ở DM10 không đổi. Mở lại bảng thì thấy đúng thuế đã lưu.

## 2. Thay đổi

| # | Chỗ | Sau khi sửa |
|---|---|---|
| 1 | CSDL — migration `0195_thue_dong_gia_mua.sql` | `supplier_products` thêm cột `tax_code text NOT NULL DEFAULT ''`. `''` = theo thuế của mặt hàng (mọi dòng giá đã có). Không chạm sổ, không đổi định khoản |
| 2 | API `PUT/POST supplier-products` (`gia-mua.ts`) | Nhận `taxCode` (không gửi = giữ như cũ; dòng mới = `''`). Mã thuế phải có trong danh mục loại thuế, sai thì 400. Trả `taxCode` khi đọc; nhật ký thay đổi giá ghi kèm thuế |
| 3 | Bảng giá mua (`BangGiaMua.tsx`): hợp đồng, hồ sơ NCC, thẻ Mua hàng của mặt hàng | Cột Thuế: xem = nhãn thuế (trống thì *Chưa chọn*); sửa = ô chọn loại thuế. Thuế dùng: thuế dòng → thuế mặt hàng → trống. Quy đổi giá theo mức % của danh mục. Lưu gửi kèm thuế của dòng; dòng thiếu thuế chặn ở máy khách |
| 4 | Giá mua theo NCC (`GiaNccTheoMa.tsx`), hộp Khai / Sửa giá mua | Ô Thuế suất là ô chọn, cùng luật như #3. Danh sách đợt giá: giá gồm thuế tính theo thuế của từng dòng |
| 5 | Hợp đồng → thẻ Giá và chính sách, bảng giá gọn chỉ xem (`GiaVaChinhSach.tsx`) | Cột Thuế và Giá gồm thuế theo thuế của dòng giá → thuế mặt hàng; chưa có thì hiện *Chưa chọn*, giá gồm thuế để trống (trước: hiện 0% và giá gồm thuế = giá chưa thuế) |

Không đổi: giá vẫn lưu là **giá chưa thuế**; phiếu mua, đơn đặt, tờ khai, bảng kê; thuế của mặt hàng ở DM10.

Chưa làm trong phiếu này (việc sau nếu cần): Nhập Excel dòng hàng của phiếu mua có giá khác loại (gồm / chưa thuế) với phiếu vẫn quy đổi theo 8% khi mặt hàng chưa khai thuế (`PhieuMuaForm.tsx` importLines); phiếu mua tự lấy thuế từ dòng giá khi mặt hàng chưa khai thuế (hiện phiếu mua vẫn bắt chọn tay theo NT-DM-021); cột Thuế trong Nhập Excel giá mua.

## 3. Tệp nhận nhường (CLAIMS)

`BangGiaMua.tsx`, `GiaNccTheoMa.tsx`, `hop-dong/GiaVaChinhSach.tsx`, `apps/api/src/phan-he/mua-hang/gia-mua.ts`, `modules/mua-hang/domain/src/gia-mua.ts`, `packages/platform/src/db/types.ts` đang thuộc dòng HD; người dùng đã xin nhường 01/12/2026.

Migration 0195 cần dấu duyệt của chủ dự án trước khi merge (như 0193 / 0194).

## 4. Cách kiểm tra

1. Hợp đồng mua → Giá mua → thêm mã **chưa khai thuế**: cột Thuế trống, ô gồm thuế trống. Gõ giá chưa thuế → bấm Lưu → báo chưa chọn thuế.
2. Chọn 5% → ô gồm thuế = chưa thuế × 1,05 → Lưu được. Mở lại: Thuế vẫn 5%.
3. Thêm mã **đã khai 8%**: cột Thuế tự chọn 8%; đổi sang 10% → lưu, mở lại thấy 10%. DM10 của mã đó vẫn 8%.
4. DM10 → thẻ Mua hàng → Khai giá mua cho mã chưa khai thuế: ô Thuế suất trống, Ghi bị chặn tới khi chọn.
5. Dòng giá cũ (trước phiếu này) của mã đã khai thuế: hiện thuế của mặt hàng như cũ.

## 5. Kiểm thử tự động

- `apps/api/test/nt-mh-032-thue-dong-gia-mua.test.ts`: lưu dòng giá có `taxCode` → đọc lại đúng; không gửi `taxCode` khi sửa → giữ thuế cũ; dòng mới không gửi → `''`; mã thuế lạ → 400; nhật ký ghi thuế.

## 6. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
