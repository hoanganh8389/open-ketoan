# Loại hàng (DM20)
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — A2 khai báo tập trung: loại hàng mang tính chất + mục đích gợi ý, không mang tài khoản (đóng góp) -->

Mỗi mặt hàng thuộc **một loại hàng**. Loại hàng nói **hàng là gì** và **thường mua về để làm gì** — không khai tài khoản ở đây.
Tài khoản đi theo **mục đích** (Tài khoản ngầm định ACC41, thẻ *Mua vào* và *Xuất / nhập khác*).

## Bảng

Mã · Tên loại hàng · Tính chất · Mua vào để · Xuất dùng để · Theo dõi lô · Số mặt hàng.

- Thanh nút: **Thêm · Nhân bản · Sửa · Nạp · Xuất**. Bấm đúp một dòng mở hộp thoại ở chế độ xem, bấm **Sửa** mới sửa.
- Không có nút Xoá: loại không dùng nữa thì bỏ tích **Đang dùng**.

## Ô trong hộp thoại

- **Tính chất**: *Vật phẩm* (có số lượng, nhập kho được) hoặc *Dịch vụ* (không tồn kho: thuê, sửa chữa, vận chuyển…).
- **Mua vào để**: mục đích gợi ý khi dòng hoá đơn / phiếu mua là mặt hàng loại này. Ví dụ Hàng bán → *Hàng hoá để bán (nhập kho)*;
  Công cụ dụng cụ → *CCDC dùng ngay (phân bổ dần)*; Tài sản → *Tài sản cố định*; Dịch vụ → *Dịch vụ, chi phí cho bán hàng*.
  Người lập phiếu vẫn đổi được mục đích trên từng dòng (cùng một món hàng có lần mua để bán, có lần mua để dùng).
- **Xuất dùng để**: mục đích gợi ý khi xuất dùng không bán (dùng cho bộ phận, tặng khách, hủy…).
- Nút **+** cạnh hai ô mục đích: thêm mục đích mới ngay tại chỗ.
- **Theo dõi lô / mã định danh**: mặt hàng **mới** thuộc loại này mặc định bật theo dõi lô (vẫn tắt được ở từng mặt hàng). Dịch vụ không theo dõi lô.

## Loại hàng có sẵn

| Mã | Tên | Tính chất | Mua vào để |
|---|---|---|---|
| HANG-BAN | Hàng bán | Vật phẩm | Hàng hoá để bán (nhập kho) |
| QUA | Quà, vật phẩm | Vật phẩm | Hàng hoá để bán (nhập kho); xuất: tặng khách |
| VAT-TU | Vật tư tiêu hao | Vật phẩm | Vật tư, bao bì (nhập kho); xuất: dùng cho bán hàng |
| TRUNG-BAY | Vật dụng trưng bày | Vật phẩm | CCDC dùng ngay (phân bổ dần) |
| CCDC | Công cụ dụng cụ | Vật phẩm | CCDC dùng ngay (phân bổ dần) |
| TAI-SAN | Tài sản | Vật phẩm | Tài sản cố định |
| DICH-VU | Dịch vụ, khác | Dịch vụ | Dịch vụ, chi phí cho bán hàng |

## Căn cứ

- Thông tư 99/2025/TT-BTC (từ 01/01/2026): TK 153 công cụ dụng cụ là hàng tồn kho; TK 242 *Chi phí chờ phân bổ* — CCDC đưa vào dùng
  có giá trị lớn, dùng nhiều kỳ thì ghi 242 rồi phân bổ dần.
- Thông tư 45/2013/TT-BTC (sửa bởi Thông tư 30/2025/TT-BTC): tài sản cố định khi nguyên giá **từ 30 triệu đồng** và thời gian sử dụng
  **trên 1 năm**; không đủ điều kiện thì theo dõi như công cụ dụng cụ.
