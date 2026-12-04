# Tài khoản ngầm định

Mỗi nghiệp vụ (bán hàng, mua hàng, chuyển kho…) ghi Nợ gì, Có gì, và tài khoản lấy từ đâu. Chứng từ từ cửa hàng, kho, mua hàng vào sổ theo đúng màn này.

## Ba thẻ (chế độ Gọn)
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — A4: thẻ Mua vào · Xuất / nhập khác · Nghiệp vụ (đóng góp) -->

- **Mua vào** (mở sẵn): hàng mua về **dùng vào việc gì** thì Nợ tài khoản nấy. Dòng hoá đơn / phiếu mua chọn mục đích; loại hàng gợi ý sẵn (Danh mục Loại hàng DM20).
- **Xuất / nhập khác**: xuất hủy, dùng cho bộ phận, tặng, nhận quà… (phiếu kho không bán).
- **Nghiệp vụ**: bán, mua, trả hàng, chuyển kho, thu chi… — TK Nợ / Có từng nhóm dòng sổ. Nút **Chi tiết** xem khung Nợ / Có đầy đủ và xem thử bút toán.

## Mục đích mua vào

| Mục đích | Tài khoản Nợ | Vào kho | Bước sau |
|---|---|---|---|
| Hàng hoá để bán | Theo loại kho (156x) | Có | — |
| Vật tư, bao bì | 1532 / 152 | Có | — |
| Công cụ dụng cụ nhập kho | 1531 | Có | (phân bổ khi xuất dùng) |
| CCDC dùng ngay | 242 Chi phí chờ phân bổ | Không | Ghi tăng CCDC, phân bổ dần |
| Tài sản cố định (từ 30 triệu, dùng trên 1 năm) | 211x | Không | Ghi tăng TSCĐ, khấu hao |
| Chi phí chờ phân bổ (thuê nhà, bảo hiểm trả trước…) | 242 | Không | Phân bổ dần |
| Dịch vụ, chi phí cho bán hàng / quản lý | 641x / 642x | Không | — |

- **Vào kho**: ghi thẻ kho, tính giá vốn. Mục đích vào kho được **để trống tài khoản** = Nợ TK kho theo loại kho nhận hàng.
- **Bắt mã hàng / Bắt khoản mục chi phí**: dòng mua theo mục đích đó phải có mã hàng / khoản mục.
- Phạm vi tài khoản: 15x, 211, 213, 241, 242, 62x, 63x, 641, 642, 811. Mục đích mua vào không dùng được cho phiếu kho.
- Căn cứ: Thông tư 99/2025/TT-BTC (TK 242 Chi phí chờ phân bổ, TK 153 là hàng tồn kho); Thông tư 45/2013/TT-BTC sửa bởi Thông tư 30/2025/TT-BTC (TSCĐ từ 30 triệu).

## Đọc màn (chế độ Chi tiết)

- **Bên trái**: các nghiệp vụ. Bấm một nghiệp vụ để xem.
- **Bảng giữa**: các dòng sổ của nghiệp vụ. Mỗi dòng có:
  - **Bên**: Nợ hay Có.
  - **Dòng sổ**: dòng này để làm gì.
  - **Số tiền**: tiền hàng, tiền thuế, tổng tiền, số đã thu / trả, giá vốn.
  - **Lấy theo**: tài khoản lấy từ đâu.
  - **Tài khoản**: tài khoản đang dùng.
  - **Khi nào**: dòng chỉ có trong trường hợp nào (trống = luôn có).
- Dưới bảng là danh sách **nguồn** của nghiệp vụ: hình thức thanh toán, loại kho, loại thuế, mục đích xuất — mỗi dòng tài khoản của nó.
- **Tất cả tài khoản của quy tắc** ở cuối màn: mọi tài khoản đổi được, kèm phạm vi và nghiệp vụ dùng.

Dòng **đỏ** là tài khoản chưa đặt hoặc là tài khoản tổng hợp — chứng từ dùng tới sẽ báo lỗi khi ghi sổ. Sửa ngay.

## Đổi tài khoản

1. Bấm **Đổi** ở dòng "Tài khoản của quy tắc".
2. Chọn tài khoản. Ô chỉ cho chọn **tài khoản chi tiết** trong **phạm vi đầu số** của dòng đó (ví dụ doanh thu chỉ chọn trong 511).
3. **Ghi**.

Chứng từ ghi sổ từ lúc đổi theo tài khoản mới. Bút toán đã ghi không tự đổi; cần thì định khoản lại ở **Định khoản tự động (ACC14)**.

Khung Nợ / Có không đổi được: đó là nguyên tắc hạch toán của phần mềm.

## Tài khoản lấy theo nguồn khác

| Lấy theo | Sửa ở |
|---|---|
| Hình thức thanh toán (tiền mặt, chuyển khoản, QR…) | Hình thức thanh toán |
| Loại kho của phân kho | Loại kho |
| Loại thuế của dòng | Loại thuế |

Nguồn chưa khai tài khoản thì dùng **tài khoản dự phòng** ghi cạnh dòng.

<!-- [2026-11-26 01:00 AM Võ Hoàng] NT-BH-042 — hướng dẫn đổi tài khoản chênh lệch két ở ACC41 (đóng góp) -->
## Chênh lệch két máy bán

Chốt ca máy bán đếm thiếu / thừa tiền thì phần mềm lập phiếu kế toán theo lý do **POS-THIEU-KET** / **POS-THUA-KET**. Tài khoản nằm trên lý do:

1. Bấm **Chi tiết**, chọn nghiệp vụ **Chênh lệch két máy bán** (từ Cài đặt bán hàng BH17 bấm **Khai ở Quy tắc hạch toán** là vào thẳng).
2. Khối **Lý do phiếu kế toán** hiện TK Nợ / TK Có đang dùng; lý do chưa có tài khoản ghi *Chưa khai tài khoản*.
3. Bấm **Đổi** (hoặc **Khai**), chọn TK Nợ, TK Có rồi **Ghi**. Chỉ chọn được tài khoản chi tiết trong phạm vi: thiếu Nợ 138 / 334 / 632 / 811, Có 111; thừa Nợ 111, Có 338 / 711. Sai thì ô báo đỏ.

Chỉ người có quyền ghi cấu hình thấy nút Đổi. Đổi chỉ áp cho phiếu lập sau; phiếu đã ghi giữ nguyên.

## Mục đích xuất / nhập khác

Ở nghiệp vụ **Xuất kho không bán** và **Nhập kho khác**. Phiếu ghi mục đích nào (hủy hàng hỏng, dùng cho bộ phận bán hàng, tặng khách dùng thử…) thì ghi vào tài khoản của mục đích đó. Phiếu không ghi mục đích: thiếu / thừa chờ xử lý.

- **Thêm**: mã, tên, dùng cho phiếu giảm / tăng kho, tài khoản đối ứng.
- **Sửa**: mở xem, bấm Sửa. Mã không đổi được.
- Không xoá: bỏ tích **Đang dùng** để ngừng. Phiếu cũ giữ nguyên.

## Xem thử bút toán

Chọn chi nhánh, mã hàng, tiền hàng, loại thuế, số thu ngay / trả lại (hoặc mục đích, với phiếu kho), bấm **Xem thử**. Màn hiện bút toán sẽ ghi và báo **Cân** khi Nợ = Có. Không lưu gì, không ghi sổ.

## Nhập Excel
<!-- [2026-11-18 11:20 AM kiennt] NT-DM-004, NT-DM-005 — nhập Excel cho mọi màn danh mục (đóng góp) -->

Chế độ **Gọn** có nút **Nhập Excel** nhận tệp Xuất (Loại · TK Nợ · TK Có): đặt các tài khoản ngầm định sửa được của từng loại. Không thêm / xoá loại; tài khoản lấy theo nguồn khác (chữ *theo HTTT*, *theo loại kho*…) sửa ở màn nguồn. Dòng có nhiều ô ngầm định cùng bên: ghi các tài khoản theo thứ tự như tệp Xuất (một tài khoản = đặt cho mọi ô bên đó). Một ô dùng ở nhiều loại thì đổi ở mọi loại.
