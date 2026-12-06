# NT-BH-094 · Sửa lỗi sau kiểm thử luồng POS 04/12: địa chỉ webhook mặc định về website, thẻ Kiểm soát hiểu chương trình quà BH12, "Giảm KM" ở bảng điều hành
<!-- [2026-12-05 08:34 AM Võ Hoàng] NGHIEM-THU — NT-BH-094: tạo phiếu, Đã chốt (Hoàng 05/12): sửa ngay cho go-live 21/12 các lỗi kiểm thử luồng POS (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` + ứng dụng `tgs-wp` (đẩy sự kiện về website) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) — kiểm thử luồng POS 04/12 (`docs123/tong-quan-he-thong/kiem-tra-luong-pos-04-12.md`) |
| Ngày tạo | 05/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 05/12/2026 |
| Liên quan | [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md), [NT-BH-092](NT-BH-092-xu-ly-canh-bao-km.md), [NT-BH-075](NT-BH-075-bang-dieu-hanh-theo-kenh.md) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ |

## 1. Hiện trạng (kiểm thử 04/12)

- Ứng dụng `tgs-wp` khai địa chỉ webhook mặc định `…/wp-json/tgs-pos/v1/ketoan-events`; cầu nối website nhận ở `tgs-acc/v1`. Máy local có bản ghi đè nên chạy đúng; môi trường thật dùng mặc định thì phiếu trả / phiếu bán BH10 gửi về website bị **mất im lặng** (website trả 2xx).
- BH18 thẻ Kiểm soát chỉ đọc chương trình `sale.promo.*`; chương trình quà lập ở BH12 (`sale.program.*`) bị báo nhầm "Không có bản hiệu lực" và không có trong danh sách đang chạy.
- Bảng điều hành (BH16 / POS) ô "Giảm KM" luôn 0 (giá trị gán cứng).

## 2. Cách làm (Hoàng chốt 05/12)

| # | Việc | Chốt |
|---|---|---|
| S1 | Webhook | Mặc định đổi sang `…/wp-json/tgs-acc/v1/ketoan-events` (đúng cầu nối); ghi CHANGELOG. Cầu nối trả lỗi (không 2xx) với loại sự kiện lạ làm ở plugin cầu nối (repo riêng) |
| S2 | Thẻ Kiểm soát | Đọc cả chương trình BH12 (`sale.program.*`) như chương trình BH18: đang chạy / sắp hết hạn / lệch phạm vi theo bản đúng ngày bán; hết báo nhầm "Không có bản hiệu lực" |
| S3 | Giảm KM | Ô "Giảm KM" ở bảng điều hành lấy đúng tổng tiền giảm khuyến mại của đơn trong kỳ |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Đọc khai báo `tgs-wp` | Webhook mặc định `tgs-acc/v1/ketoan-events` |
| Bán đơn có quà theo chương trình BH12, mở thẻ Kiểm soát | Chương trình có trong "đang chạy", không có cảnh báo "Không có bản hiệu lực" |
| Bán đơn giảm KM 50.000đ, xem bảng điều hành | "Giảm KM" = 50.000đ |
