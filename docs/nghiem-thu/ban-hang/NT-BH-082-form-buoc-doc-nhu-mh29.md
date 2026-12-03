# NT-BH-082 · BH18 / BH19 / BH21 — form chia bước dọc như MH29; mục tuỳ chọn hiện sẵn (xám tới khi tích); "Tất cả cửa hàng" tích hết và bỏ được từng cửa hàng
<!-- [2026-12-03 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: tạo phiếu, Đã chốt (Hoàng 03/12): ba form khai khuyến mại / điểm / voucher theo khung MH29; mục thời gian hiện sẵn xám, bấm chỗ chưa mở thì nháy đỏ ô tích; Tất cả cửa hàng tích hết các cửa hàng con (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`), BH19 Điểm thành viên (module `loyalty`), BH21 Voucher (module `voucher`) |
| Mục được giao | Giao diện form thêm / sửa của ba màn (sau [NT-BH-063](NT-BH-063-form-theo-buoc-nhieu-combo.md) / [NT-BH-066](NT-BH-066-form-trong-trang.md) form trong trang) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 03/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 03/12/2026 (§2) |
| Căn cứ | MH29 Hợp đồng mua hàng: khung khai báo nhiều phần dùng chung (thanh bước dọc bên trái dính khi cuộn, các phần nối liền bên phải) |
| Trụ cột / tiêu chí | không đổi mức trụ cột; chỉ giao diện, không đổi dữ liệu gửi đi |

## 1. Hiện trạng

- Ba form BH18 / BH19 / BH21 chia bước bằng **thanh bước ngang** ở trên (mỗi module một bản sao `ThanhBuoc`), khác MH29 (thanh bước **dọc** bên trái, cuộn tới đâu bước sáng tới đó, bấm bước thì cuộn tới phần đó).
- "Chọn thời gian khuyến mãi" (BH18): phải tích "Chỉ áp dụng trong khoảng thời gian" / "khung giờ" / "ngày trong tuần" thì ô của mục đó mới hiện → người dùng không biết có những gì để khai.
- "Chỉ áp dụng cho các chi nhánh": tích "Tất cả cửa hàng" thì danh sách cửa hàng bị khoá xám, không bỏ được một cửa hàng; muốn 899 / 900 cửa hàng phải tích tay 899 lần.

## 2. Cách làm (Hoàng chốt 03/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | Bố cục form | **Giống hệt MH29**: cột trái là các bước (dính khi cuộn, bước sáng theo phần đang xem, bấm bước thì cột phải cuộn tới phần đó, có Thu gọn), cột phải là block từng bước nối liền, cuối block có "Tiếp theo … / Tiếp tục". Dùng **chung một component** với MH29 (đưa khung khai báo nhiều phần của MH29 vào `@bizcity/ui-kit`, MH29 dùng lại đúng component đó — giao diện MH29 không đổi). Tên các bước giữ như hiện tại của từng màn. Áp cho BH18, BH19, BH21 |
| C2 | Mục tuỳ chọn có ô tích (khoảng thời gian, khung giờ, ngày trong tuần …) | Ô của mục **luôn hiện**, **xám, không nhập được** tới khi tích. Bấm vào chỗ chưa mở → **ô tích của mục đó nháy đỏ** (kèm gợi ý "Tích để dùng") để người dùng biết phải tích trước. Bỏ tích → ô xám lại, giá trị đã nhập không gửi đi. Áp cho cả 3 màn ở mọi mục cùng kiểu |
| C3 | "Tất cả cửa hàng" | Tích "Tất cả" → **tích hết** các cửa hàng con, **vẫn bấm bỏ được** từng cửa hàng. Bỏ tích một cửa hàng → "Tất cả" tự bỏ tích. Tích đủ lại mọi cửa hàng → "Tất cả" tự tích. Bỏ "Tất cả" → bỏ hết. Áp cho cả 3 màn |
| C4 | Nghĩa khi ghi | "Tất cả" đang tích = áp **tất cả** như cũ. "Tất cả" không tích = áp đúng danh sách cửa hàng đang tích (vd 899 / 900). Không đổi khuôn dữ liệu gửi đi |

Chỉ giao diện (`packages/ui-kit` + màn của 3 module, MH29 chỉ đổi chỗ nhập component). Không đổi Core, API, sổ đăng ký, máy bán.

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Mở Thêm / Sửa ở BH18, BH19, BH21 | Cột trái các bước, cột phải block từng bước như MH29; cuộn thì bước sáng theo; bấm bước thì cuộn tới block |
| MH29 Hợp đồng mua hàng | Như trước (cùng component) |
| BH18 "Chọn thời gian khuyến mãi" chưa tích gì | Thấy đủ Từ ngày / Đến ngày, Từ giờ / Đến giờ, các thứ trong tuần, tất cả xám |
| Bấm vào ô Từ giờ khi chưa tích "khung giờ" | Ô tích "Chỉ áp dụng trong khung giờ" nháy đỏ; ô giờ không nhận nhập |
| Tích "Tất cả cửa hàng" | Mọi cửa hàng con được tích, vẫn bỏ được |
| Bỏ một cửa hàng | "Tất cả" tự bỏ tích; ghi xong chương trình áp đúng các cửa hàng còn tích |
| Tích lại cửa hàng đó | "Tất cả" tự tích |

Test tự động (thêm ở PR mã): kiểm hàm chọn cửa hàng (tích tất cả / bỏ một / tích đủ lại) và mục tuỳ chọn không gửi giá trị khi chưa tích.
