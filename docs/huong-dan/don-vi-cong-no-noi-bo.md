# Đơn vị công nợ nội bộ (TI16)

<!-- [2026-12-20 09:36 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-22: hướng dẫn màn TI16 -->

Khai mỗi chi nhánh, cửa hàng, kho thuộc **đơn vị công nợ** nào, từ ngày nào. Hai nơi khác đơn vị chuyển hàng, chuyển tiền cho nhau thì ghi phải thu, phải trả nội bộ. Hai nơi cùng đơn vị thì không.

**Mở ở đâu:** menu **Thiết lập → Đơn vị công nợ nội bộ**. **Quyền:** sửa thiết lập (`settings:write`), không bị giới hạn theo chi nhánh.

**Khai ở đây chưa đổi bút toán nào.** Cách ghi theo đơn vị công nợ phải bật riêng ở Cấu hình hệ thống (HT13), sau khi kế toán trưởng xác nhận.

## Các bước

1. Kiểm ô **Xem và áp dụng từ ngày**. Mặc định 01/01/2027.
2. Bấm **Điền theo đề xuất**. Hệ thống chỉ điền dòng chưa khai; nơi còn lại theo cấp trên.
3. Đi qua các dòng có lý do *Có MST chi nhánh phụ thuộc*: chi nhánh chưa có kế toán riêng thì đổi về công ty. Hệ thống không tự biết điều này.
4. Bấm **Lưu**, ghi lý do. Sai một dòng thì không dòng nào được lưu.

Xong khi **Chưa khai** và **Cần xem lại** đều bằng 0.

<!-- [2026-12-24 09:21 PM kiennt] BL-15 — mở thẳng danh sách chưa khai từ hồ sơ đơn vị (đóng góp) -->
Từ **Hồ sơ theo ngày** của một đơn vị ở [Cơ cấu tổ chức (DM16)](so-do-to-chuc.md), bấm **Mở danh sách chưa khai** để vào màn này, lọc sẵn đơn vị chưa khai tại ngày đang xem.

## Trước khi bật: tiền QR, thẻ vào tài khoản công ty
<!-- [2026-12-20 12:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-21: điều kiện DM05 trước khi bật -->

Màn báo **hình thức thanh toán chưa rõ nơi nhận tiền** khi một hình thức QR / thẻ còn trỏ đối tượng chung như `NC600000`. Làm theo thứ tự:

1. Phát hành bản chính sách kế toán mới, hiệu lực từ ngày bật. Bỏ bước này thì chứng từ cũ định khoản lại sẽ đổi đối tượng.
2. Vào [Hình thức thanh toán (DM05)](hinh-thuc-thanh-toan.md), đổi Đối tượng nhận hộ sang `CN-<mã chi nhánh giữ tài khoản ngân hàng>`.
3. Mở lại màn này, cảnh báo phải hết.

Từ ngày bật, mỗi bill được ghi thêm ở nơi nhận tiền: Nợ 11319 / Có 33681 chi tiết cửa hàng. Khi ngân hàng báo có, nơi đó ghi Nợ 112 / Có 11319.

## Chọn đơn vị nào

| Trường hợp | Chọn |
|---|---|
| Cửa hàng, kho trực thuộc thẳng công ty | Công ty |
| Chi nhánh phụ thuộc có kế toán riêng | Chính chi nhánh; cửa hàng và kho của nó tự theo |
| Chi nhánh chưa có kế toán riêng | Công ty, tới khi có |
| Kho tổng, kho vùng phục vụ nhiều chi nhánh | Công ty, trừ khi một chi nhánh giữ sổ của kho |
| Cửa hàng chuyển sang chi nhánh khác | Đổi ngày ở ô đầu màn thành ngày chuyển, rồi chọn chi nhánh mới |
| Pháp nhân khác | **Không thuộc đơn vị nào**: mua bán ghi phải thu, phải trả thường |

Vùng, tỉnh chỉ là địa lý, không phải căn cứ chọn.

## Khi không lưu được

| Thông báo | Cách làm |
|---|---|
| *Ngày hiệu lực … sớm hơn lần khai gần nhất* | Chọn ngày từ lần khai gần nhất trở đi |
| *Đơn vị công nợ phải tự là đơn vị của chính nó* | Đơn vị được chọn lại đang thuộc nơi khác: sửa dòng của nó trước |
| *MST cho thấy là pháp nhân khác* | Chọn *Không thuộc đơn vị nào* cho dòng được nêu; MST khai sai thì sửa ở Cơ cấu tổ chức |
| *… phiếu đã ghi sổ theo khai báo cũ sẽ đổi đơn vị công nợ* | Chọn ngày sau các phiếu đó. Phiếu đã ghi giữ đơn vị cũ |
