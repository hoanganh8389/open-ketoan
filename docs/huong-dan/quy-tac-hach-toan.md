# Tài khoản ngầm định

Mỗi nghiệp vụ (bán hàng, mua hàng, chuyển kho…) ghi Nợ gì, Có gì, và tài khoản lấy từ đâu. Chứng từ từ cửa hàng, kho, mua hàng vào sổ theo đúng màn này.

## Chế độ Gọn
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — trái nhóm nghiệp vụ, phải cây Nghiệp vụ · TK Nợ · TK Có theo bảng nghiệp vụ của kế toán (đóng góp) -->

- **Bên trái**: Mua hàng · Bán hàng · Kho · Tiền và công nợ. Liên kết **CCDC, TSCĐ** mở danh mục nhóm, loại tài sản (tài khoản CCDC, TSCĐ, chi phí chờ phân bổ khai ở đó).
- **Bên phải**: bảng **Nghiệp vụ · TK Nợ · TK Có** dạng cây. Dòng cha chỉ để nhóm, không ghi sổ; mặc định thu gọn — bấm ▸ mở, **Mở hết** / **Thu gọn** cả bảng.
  - Mua hàng: Mua hàng nhập kho · Mua không qua kho · Nhận hàng tặng nhà cung cấp · Thanh toán ngay · Trả hàng nhà cung cấp · Chiết khấu, thưởng cuối kỳ.
  - Kho: Nhập kho khác · Xuất kho khác · Điều chỉnh, kiểm kê · Điều chuyển kho, HO – BO.
- Ô **Tìm** tìm cả dòng con (nghiệp vụ, mục đích, số tài khoản), không phân biệt dấu.
- Bấm đúp một dòng con để đổi tài khoản. **+ Thêm mục đích** (nhóm Mua hàng, Kho) chỉ thêm mục đích — khung hạch toán cố định, không thêm được nghiệp vụ.
- "theo loại kho / theo HTTT / theo loại thuế": tài khoản lấy từ danh mục đó. **Chi tiết**: khung hạch toán đầy đủ, xem thử bút toán.

## Mục đích mua hàng

Khai báo: **Mã · Tên · Phân loại · TK Nợ**. Hộp hiện sẵn bút toán để đối chiếu.

Mục đích chọn **một lần trên phiếu mua**; mọi dòng của phiếu đi theo mục đích đó. Hàng khác mục đích lập phiếu riêng.

**Luồng:** người nhập **chọn mục đích** trên phiếu (phần mềm không tự đổi) → hạch toán theo mục đích: mục đích nhập kho có **Nhóm TK kho** → phân kho phải thuộc nhóm → TK chi tiết theo loại kho. Mục đích lệch với Loại hàng (DM20) thì Trợ lý nhắc; kho sai nhóm thì chặn duyệt.

| Mục đích nhập kho | Nhóm TK kho | Loại kho dùng |
|---|---|---|
| Hàng hóa | 156 | KHH, KKM, KCL… (TK 1561) |
| Nguyên vật liệu, bao bì | 152, 1532 | KVT Kho vật tư, bao bì (TK 1532) |
| CCDC nhập kho | 1531 | KCCDC Kho công cụ dụng cụ (TK 1531) |

Chọn sai kho → khung Kiểm tra báo lỗi, phiếu không duyệt được. Cửa hàng mua CCDC dùng ngay thì chọn **CCDC xuất dùng** (Nợ 242), không qua kho.

| Phân loại | TK Nợ | Bút toán khi ghi sổ chứng từ mua | Ràng buộc |
|---|---|---|---|
| Hàng tồn kho | theo loại kho của phân kho (đúng nhóm TK kho) | Nợ 15x, 1331 / Có 331 · ghi thẻ kho | Mã hàng · phân kho đúng nhóm |
| Công cụ dụng cụ | 242 | Nợ 242, 1331 / Có 331 · ghi tăng CCDC | Khoản mục chi phí |
| Tài sản cố định | 211, 213, 241 | Nợ 211x, 1331 / Có 331 · ghi tăng TSCĐ | Khoản mục chi phí |
| Chi phí chờ phân bổ | 242 | Nợ 242, 1331 / Có 331 · lập thẻ chi phí chờ phân bổ | Khoản mục chi phí |
| Chi phí trong kỳ | 62x, 63x, 641, 642, 811 | Nợ 641x/642x…, 1331 / Có 331 | Khoản mục chi phí |

Mục đích gieo sẵn: Hàng hóa, Nguyên vật liệu bao bì, CCDC nhập kho (Hàng tồn kho) · CCDC xuất dùng · Tài sản cố định · Chi phí chờ phân bổ · Chi phí bán hàng, Chi phí quản lý doanh nghiệp (Chi phí trong kỳ).

- Phạm vi TK: 15x, 211, 213, 241, 242, 62x, 63x, 641, 642, 811.
- Tiền đặt cọc thuê mặt bằng ghi **244 Ký quỹ, ký cược**, không ghi 242 (chi phí chờ phân bổ).
- Hàng thiếu (Điều chỉnh, kiểm kê): chưa rõ nguyên nhân → 1381; đã có quyết định: cá nhân bồi thường → 1388, tính vào giá vốn → 632 (TT 99/2025; bảng nghiệp vụ kho của kế toán).
- Căn cứ: Thông tư 99/2025/TT-BTC; Thông tư 45/2013/TT-BTC sửa đổi bởi Thông tư 30/2025/TT-BTC (TSCĐ từ 30.000.000 đồng).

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

## Mục đích xuất, nhập kho khác

Ở nghiệp vụ **Xuất kho không bán** và **Nhập kho khác**. Phiếu ghi mục đích nào (hủy hàng hỏng, dùng cho bộ phận bán hàng, tặng khách dùng thử…) thì ghi vào tài khoản của mục đích đó. Phiếu không ghi mục đích: thiếu / thừa chờ xử lý.

- **Thêm**: mã, tên, dùng cho phiếu giảm / tăng kho, tài khoản đối ứng.
- **Sửa**: mở xem, bấm Sửa. Mã không đổi được.
- Không xoá: bỏ tích **Đang dùng** để ngừng. Phiếu cũ giữ nguyên.

## Xem thử bút toán

Chọn chi nhánh, mã hàng, tiền hàng, loại thuế, số thu ngay / trả lại (hoặc mục đích, với phiếu kho), bấm **Xem thử**. Màn hiện bút toán sẽ ghi và báo **Cân** khi Nợ = Có. Không lưu gì, không ghi sổ.

## Nhập Excel
<!-- [2026-11-18 11:20 AM kiennt] NT-DM-004, NT-DM-005 — nhập Excel cho mọi màn danh mục (đóng góp) -->

Chế độ **Gọn** có nút **Nhập Excel** nhận tệp Xuất (Loại · TK Nợ · TK Có): đặt các tài khoản ngầm định sửa được của từng loại. Không thêm / xoá loại; tài khoản lấy theo nguồn khác (chữ *theo HTTT*, *theo loại kho*…) sửa ở màn nguồn. Dòng có nhiều ô ngầm định cùng bên: ghi các tài khoản theo thứ tự như tệp Xuất (một tài khoản = đặt cho mọi ô bên đó). Một ô dùng ở nhiều loại thì đổi ở mọi loại.
