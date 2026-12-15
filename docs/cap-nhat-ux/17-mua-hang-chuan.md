# 17 — Chứng từ mua hàng theo bố cục chuẩn (đợt nâng cấp giao diện)

<!-- [2026-12-13 Nguyễn Văn Thủy] UXMH — kế hoạch nâng cấp giao diện chứng từ mua hàng (đóng góp) -->

Nhánh `ux/mua-hang-chuan` (chỉ commit ở máy, người dùng tự đẩy sau khi kiểm). Giữ nguyên luồng nghiệp vụ đã chốt
(Nháp ⇄ Ghi sổ / Bỏ ghi sổ, hợp đồng, đơn đặt, cột Z, ghép mã, tài sản / CCDC, hoá đơn thay thế / điều chỉnh). Chỉ đổi giao diện
và bổ sung vài chức năng còn thiếu.

## Thông số giao diện (đo trên mẫu tham khảo)

| Phần | Thông số |
|---|---|
| Chữ | Inter 13px, giãn dòng 1,5, màu `#10141b`; chữ phụ `#6b707a` |
| Nền trang | `#ecedef`; thẻ trắng |
| Ô nhập | cao 28px, viền `#ced1d6`, bo 6px, nền chỉ đọc `#f2f2f4`, viền khi chọn = màu chính |
| Đầu bảng | cao 32px, nền màu chính pha nhạt (`#d8e7e1`), viền dưới màu chính pha (`#7cc7ae`), chữ đậm 13px, lề 0 4px |
| Dòng bảng | nền `#fbfbfc`, viền dưới `#ced1d6`, rê chuột `#f2f9ff`, chọn `#e5f3ff`; dòng tổng nền `#ebedec` đậm |
| Tab | 13px, tab đang chọn gạch chân 2px màu chính, chữ màu chính |
| Nút | cao 28px, bo 6px; nút chính nền màu chính chữ trắng; nút phụ viền `#ced1d6` |
| Tiêu đề phiếu | 20px đậm |
| Màu chính | lấy bộ màu đang chọn (`--base`); mặc định bộ "Xanh lá" `#0e9a62` cho giống mẫu, đổi được ở menu tài khoản |

## Việc

1. **Nền**: biến giao diện chuẩn (chữ 13px, ô 28px, bảng, tab, nút) dùng chung; bộ màu mặc định Xanh lá.
2. **Ngăn trượt** `NganTruot` dùng chung: mở nửa màn bên phải, nền mờ thấy phiếu bên dưới, bấm nền KHÔNG đóng, chỉ nút X;
   nút phóng to ra toàn màn. Dùng cho: phân bổ chiết khấu, chọn / phân bổ chi phí, nhật ký, trả tiền.
3. **Danh sách MH11**: cột theo thứ tự Ngày hạch toán · Số chứng từ · Số hoá đơn · Nhà cung cấp · Tổng tiền thanh toán ·
   Chi phí mua hàng · Giá trị nhập kho · TT nhận hoá đơn · TT thanh toán · Loại chứng từ · Chức năng; ô tích chọn nhiều dòng →
   thanh Đã chọn N · Bỏ chọn · Ghi sổ · Bỏ ghi · Xoá. **Xoá** chỉ cho phiếu nháp (đã bỏ ghi sổ / chưa ghi sổ): phiếu chuyển trạng
   thái *Đã xoá* trong sổ chứng từ, không xoá cứng; phiếu đã ghi sổ → cảnh báo "phải Bỏ ghi sổ trước". Cột Chức năng: nút chính
   (Trả tiền / Xem / Sửa) + mũi tên: Nhân bản, Ghi sổ / Bỏ ghi sổ, Xoá. Bảng chi tiết dưới giữ.
4. **Form phiếu**: tiêu đề + loại chứng từ + ô hợp đồng; hàng Thanh toán / Hoá đơn; tab Phiếu nhập / Hoá đơn; lưới ô 3 cột +
   Tổng tiền thanh toán bên phải; Điều khoản thanh toán thu gọn; các phần ít dùng (hợp đồng chi tiết, đơn đặt) vào khối đóng mở.
   Bảng dòng: tab Hàng tiền / Chi phí, ô Chiết khấu (Không · Theo mặt hàng · Theo % hoá đơn · Theo số tiền trên tổng hoá đơn);
   cột # · Mã hàng · Tên hàng · Kho · TK Kho · TK Công nợ · ĐVT · Số lượng · Đơn giá · Thành tiền · (Tỷ lệ CK · Tiền CK) · % Thuế ·
   Tiền thuế · TK thuế · Chi phí mua hàng · Giá trị nhập kho · Số lô · Hạn sử dụng (bỏ cột Nhóm HHDV); cột Z, cột thêm giữ ở
   nút chọn cột. Mũi tên sao chép giá trị ô xuống các dòng dưới. Dưới bảng: Thêm dòng · Thêm ghi chú (dòng ghi chú nằm ở cột
   Tên hàng, nhiều dòng; sau này lấy diễn giải từ hoá đơn đầu vào) · Xoá hết dòng · Phân bổ chiết khấu; Mã tra cứu HĐĐT,
   Đường dẫn tra cứu HĐĐT, Đính kèm (kéo thả); khối tổng bên phải (Tổng tiền hàng · Tiền chiết khấu · Thuế GTGT · Tổng tiền
   thanh toán · Chi phí mua hàng · Giá trị nhập kho). Chân: công tắc Hiển thị tài khoản (mặc định bật) bên trái; In · Tiện ích
   (Xem nhật ký · Nhân bản · Thêm) · Sửa · Ghi sổ / Bỏ ghi sổ bên phải. Trợ lý thành nút biểu tượng, tự mở khi lưu có lỗi.
5. **Phân bổ chiết khấu / chi phí**: ngăn trượt có Số tiền + Phương pháp phân bổ (Số lượng · Giá trị · Tự nhập) + Phân bổ →
   bảng Mã hàng · Tên · Số lượng · Thành tiền · Tỷ lệ % · Số phân bổ → Thực hiện. Tab Chi phí: danh sách chứng từ chi phí đã
   gắn (Ngày hạch toán · Ngày chứng từ · Số · NCC · Tổng chi phí · Luỹ kế đã phân bổ · Phân bổ lần này), nút Chọn chứng từ CP
   (lọc NCC, kỳ; chưa có thì + Lập chứng từ chi phí) và Phân bổ CP mua hàng.
6. **Trả tiền theo hoá đơn**, **Xem nhật ký** (Người dùng · Thời gian · Hành động · Mô tả chi tiết) trong ngăn trượt.
7. Kết hợp luồng hoá đơn thay thế / điều chỉnh (MH40): sửa SL → cảnh báo SL thay đổi so với hoá đơn.

Thứ tự làm: 1 → 2 → 3 → 4 → 5 → 6 → 7, mỗi bước chạy test 25 tình huống + tự chụp so sánh.

## Tiến độ (13/12/2026)

- Đã xong: 1 (màu giữ bộ màu đang chọn của mình, mẫu chỉ để tham khảo bố cục, cỡ chữ, viền), 2, 3, 4 (đầu phiếu 3 cột,
  thẻ Phiếu nhập · Phiếu chi · Hóa đơn · Chi nhánh, kho — ô đặc thù như phân kho, chi nhánh, đơn đặt, hợp đồng chi tiết để ở
  thẻ Chi nhánh, kho, không chen vào bố cục chính; thẻ dưới Hàng tiền · Chi phí; thứ tự cột như mẫu; cột Chi phí mua hàng,
  Giá trị nhập kho; dòng ghi chú; mũi tên chép xuống trong ô; dưới bảng + khối tổng), phần phân bổ chiết khấu của 5, thẻ Chi phí.
- Trường mới trên chứng từ: `nguoiGiao`, `nvMua`, `kemTheo`, `ngayChungTu`, `ghiChuDong`, `maTraCuu`, `linkTraCuu`;
  `discountMode.basis`.
- Còn: chọn / phân bổ chi phí trong ngăn trượt (5), 6, 7.
