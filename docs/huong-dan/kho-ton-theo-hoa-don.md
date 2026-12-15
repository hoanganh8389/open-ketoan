# Tồn có hoá đơn / không hoá đơn (KHO11)

<!-- [2026-12-12 12:00 PM Nguyễn Văn Thủy] HOADONZ — tra tồn có / không hoá đơn (đóng góp) -->

Tra một mã hàng (hoặc mọi mã) xem **còn bao nhiêu có hoá đơn, bao nhiêu không hoá đơn (Z)** ở từng chi nhánh, kho tại ngày chọn.

## Số lấy từ đâu

Không có chứng từ riêng. Mỗi dòng hàng vào / ra kho mang cờ hoá đơn của **chính chứng từ** đó; tồn = cộng các dòng theo cờ:

| Chứng từ | Cờ dòng kho |
|---|---|
| Mua hàng, ô Hoá đơn = Nhận kèm hoá đơn / Kèm bảng kê | Có hoá đơn |
| Mua hàng, ô Hoá đơn = Nhận hoá đơn sau (chưa có hoá đơn) | Chờ hoá đơn (tính vào Z) |
| Mua hàng, ô Hoá đơn = Z — không hoá đơn (quà NCC tặng, quà tự mua không VAT) | Không hoá đơn (Z) |
| Chuyển kho Z (số đuôi Z) | Không hoá đơn ở cả kho đi và kho đến |
| Bán hàng bill Z (quà 0đ) | Không hoá đơn |

Quà là hàng thường, mã thường: nhận quà lập ở **Mua hàng**; đưa quà đi bằng **chuyển kho** (quà không hoá đơn thì **chuyển kho Z**); tặng khách ở **bán hàng bill Z**.

## Cột

- **Có hoá đơn**: gồm hàng kèm bảng kê.
- **Không hoá đơn (Z)**: hàng không hoá đơn + hàng chờ hoá đơn. Cột **Trong đó: chờ hoá đơn** tách riêng phần chờ — khi đánh dấu "Đã nhận hoá đơn" ở phiếu nhập, phần này chuyển sang Có hoá đơn.
- **Tổng tồn** = Có hoá đơn + Không hoá đơn.

Tích **Chỉ mã còn tồn Z** để xem nhanh hàng không hoá đơn còn lại.
