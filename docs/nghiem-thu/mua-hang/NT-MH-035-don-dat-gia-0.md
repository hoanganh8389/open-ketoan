# NT-MH-035 · Đơn đặt hàng / phiếu nhập mua có dòng hàng mua chưa có giá: vẫn lập / duyệt được, hỏi xác nhận trước
<!-- [2026-12-01 10:19 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH11 Chứng từ mua hàng → Đơn đặt hàng, Nhập mua |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu (yêu cầu 01/12/2026: "vẫn cho tạo đơn nhưng hiện popup xác nhận trước"; bổ sung cùng ngày: "đơn mua cảnh báo nhưng vẫn cho tạo với giá bằng 0") |

## 1. Yêu cầu

Nhiều NCC chưa báo giá lúc lên đơn đặt hàng. Hiện tại mã chưa có giá thì dòng **tự thành "Hàng tặng"**. Muốn giữ là hàng mua thì đơn bị chặn: *"Đơn đặt chưa có dòng hàng mua có đơn giá (tổng tiền 0) … — chặn duyệt"*, và nút Ghi bị khoá.

Sửa: đơn đặt hàng **vẫn lập, ghi, gửi duyệt, duyệt được** với dòng hàng mua giá 0, nhưng **hiện hộp xác nhận trước**.

## 2. Thay đổi

| # | Chỗ | Hiện tại | Sau khi sửa |
|---|---|---|---|
| 1 | Đơn đặt — chọn mã chưa có giá / gõ đơn giá 0 | Dòng tự thành **Hàng tặng** | Dòng giữ là **Hàng mua**, ô giá hiện *"chưa có giá (0)"* màu vàng. Mã là hàng quà (mã KM / loại QUA / không gửi thuế) vẫn thành hàng tặng như cũ; muốn hàng tặng thì đổi cột Loại hàng như cũ |
| 2 | Đơn đặt — nút Ghi | Khoá: *"Có dòng hàng mua chưa thiết lập giá ở hợp đồng…"*, *"Chưa có dòng hàng mua có đơn giá — tổng tiền 0"* | Không khoá. Ô giá không tô đỏ |
| 3 | Đơn đặt — Ghi / Gửi duyệt / Duyệt đơn | — | Có dòng hàng mua giá 0 thì hỏi: *"Đơn đặt có n dòng hàng mua CHƯA CÓ GIÁ (đơn giá 0): mã…. NCC chưa báo giá lúc lên đơn? Đơn vẫn ghi / gửi duyệt / duyệt được — nhập giá khi NCC báo; phiếu nhập từ đơn bắt buộc có giá. Vẫn …?"*. Bấm **Huỷ** thì không làm gì. Ghi lại đơn không đổi gì thì không hỏi lại |
| 4 | Trợ lý / máy chủ — kiểm tra `price_missing` của đơn đặt | Lỗi chặn duyệt | **Cảnh báo** (không chặn): *"… chưa có đơn giá — NCC chưa báo giá: đơn vẫn lập được, nhập giá khi có (khai ở hợp đồng / giá mua của NCC); phiếu nhập từ đơn phải có giá"* |
| 5 | Đơn đặt **chỉ có quà / hàng tặng** (không có dòng hàng mua nào) | Chặn | **Vẫn chặn**: *"Đơn đặt chỉ có quà / hàng tặng — đổi loại dòng thành Hàng mua (NCC chưa báo giá vẫn đặt được), hoặc lập phiếu Nhận quà"* |
| 6 | **Phiếu nhập mua** (kể cả lập từ đơn có giá 0) — bổ sung 01/12/2026 | Chặn dòng hàng mua chưa có giá; nút Ghi khoá | Như đơn đặt: **cảnh báo**, không khoá Ghi, không tô đỏ; Ghi / Gửi duyệt / Duyệt hỏi: *"Phiếu nhập có n dòng hàng mua CHƯA CÓ GIÁ (đơn giá 0): …. Phiếu vẫn … được với giá 0 — duyệt thì hàng vào kho giá trị 0, giá vốn thiếu tới khi điều chỉnh giá phiếu. Vẫn …?"*. Có giá thì **Lập điều chỉnh** phiếu. Phiếu chỉ có quà vẫn chặn. Gõ 0 vào ô giá của dòng tự thêm vẫn là "0 = tặng" như cũ |
| 7 | **Trả / đổi hàng** NCC | Chặn dòng hàng mua chưa có giá | **Giữ nguyên chặn** |

Không đổi: ô đơn giá trên đơn đặt vẫn khoá theo giá hợp đồng / giá mua của NCC (NCC báo giá thì khai ở đó); giá khai bằng 0 có chủ đích (NT-MH-030).

## 3. Cách kiểm tra

1. Lập đơn đặt, NCC chưa khai giá cho mã → thêm mã: Loại hàng = **Hàng mua**, ô giá *"chưa có giá (0)"*; Trợ lý cảnh báo vàng, không đỏ.
2. Bấm **Ghi** → hiện hộp xác nhận → OK → đơn được số. Bấm Huỷ ở hộp → đơn không ghi.
3. **Duyệt đơn** → hỏi lại → OK → đơn *Đã duyệt*.
4. **Lập phiếu nhập kho từ đơn** → dòng giá 0 chỉ cảnh báo vàng; Ghi / Duyệt hỏi xác nhận → OK → phiếu *Đã duyệt*, hàng vào kho giá trị 0. Có giá thì **Lập điều chỉnh**.
5. Đơn / phiếu chỉ có dòng hàng tặng → vẫn bị chặn. Phiếu trả hàng NCC giá 0 → vẫn bị chặn.

## 4. Kiểm thử tự động

- `apps/api/test/mua-hang-kb.test.ts` CT-01 (sửa theo luật mới): đơn đặt và phiếu nhập giá 0 → `price_missing` mức cảnh báo, không `no_buy_line`, **duyệt được**; phiếu trả hàng giá 0 vẫn chặn; đơn toàn hàng tặng vẫn `no_buy_line`.
- `apps/api/test/nt-mh-030-gia-mua-bang-0.test.ts`: mã chưa khai giá — đơn đặt và phiếu nhập chỉ cảnh báo.

## 5. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
