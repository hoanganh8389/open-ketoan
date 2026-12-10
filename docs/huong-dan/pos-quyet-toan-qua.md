# Quyết toán quà
<!-- [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: hướng dẫn màn Quyết toán quà (đóng góp) -->

Quà khách đã nhận **theo từng lần nhận** và **theo khách**, trừ quà khách trả lại — để quyết toán quà với hãng / nội bộ theo giai đoạn của cửa hàng, chi nhánh, công ty. Gồm **đơn máy bán** hoàn tất và **phiếu bán BH10** đã duyệt; phiếu trả máy bán và phiếu trả BH11 đã duyệt là dòng âm. Báo cáo nội bộ, không lên sổ. Phiếu NT-BH-069.

## Mở màn
Menu **Bán hàng** → **Báo cáo** → **Quyết toán quà** (`/app/pos/quyet-toan-qua`, mã BH25). Quyền xem `pos:report`. Máy bán POS **không** có màn này vì có giá vốn.

## Bố cục (NT-BH-097)
<!-- [2026-12-07 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G3: bố cục hai cột của thẻ BH18 (đóng góp) -->
Màn là một thẻ của BH18, **hai cột**: bên trái là bảng tham số (luôn ghim, kéo thanh giữa để đổi bề rộng hoặc thu gọn), nút **Tìm kiếm**, rồi **số tổng trong kỳ** xếp dọc (Số lần nhận, Số khách, SL thực nhận, Trị giá bán lẻ, Giá vốn; rê chuột lên số để xem cách tính); bên phải là bảng.

<!-- [2026-12-07 01:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: cột trái chỉ một ô chọn + số tổng dạng chữ; bộ lọc ở thanh ngang Tìm kiếm · In · Tất cả bộ lọc (đóng góp) -->
**Từ NT-BH-099 B7**: bộ lọc (kỳ, chi nhánh) ở **thanh ngang trên cùng** với nút **Tìm kiếm**, **In**, **Tất cả bộ lọc** — ngăn kéo này chứa bộ lọc riêng của báo cáo và bộ lọc đã lưu. Cột trái chỉ còn ô **Báo cáo** và số tổng dạng dòng chữ *nhãn …… số* (Số lần nhận, Số khách, SL thực nhận, Trị giá bán lẻ, Giá vốn), không khung thẻ.

## Bảng tham số
| Ô | Ý nghĩa |
|---|---|
| Kỳ | Ngày chứng từ bán (ngày nhận quà); quà trả lại theo ngày phiếu trả |
| Chi nhánh | Chọn nhiều cửa hàng; trống = mọi cửa hàng (trong phạm vi) |
| Bản | **Chi tiết từng lần nhận** hoặc **Tổng hợp** |
| Tổng hợp theo | Khách / Chương trình / Mã quà / Cửa hàng |
| Chương trình, Khách, Mã quà | Gõ một phần (khách: mã, tên hoặc SĐT) |
| Nguồn quà | Khuyến mại (quà theo chương trình BH18) / Đổi điểm |

## Bản chi tiết
Mỗi dòng **một mã quà trên một chứng từ**: ngày, cửa hàng, khách (mã, tên, SĐT), chứng từ, loại (**Nhận** / **Trả lại**, kèm đơn gốc), chương trình, mã quà, tên, ĐVT, SL, SL quy ĐVT nhỏ nhất, giá bán lẻ, trị giá bán lẻ, đơn giá vốn, giá vốn, tháng giá vốn.

- **Giá bán lẻ**: giá bán hiện hành của cửa hàng theo ĐVT (gồm thuế), như Báo cáo khách hàng (BH23).
- **Giá vốn** = SL quy ĐVT nhỏ nhất × giá vốn bình quân tháng của cửa hàng. Tháng chưa tính giá vốn → lấy tháng gần nhất có giá, ghi **Tạm tính (tháng)**; chưa có giá tháng nào → "Chưa có giá vốn".
- Quà đổi điểm có chương trình **Đổi điểm — quà**; quà 0đ không mang mã chương trình có chương trình **Quà không gắn chương trình**.

## Bản tổng hợp
| Cột | Cách tính |
|---|---|
| Số lần nhận | Số chứng từ bán có quà (một đơn hai mã quà tính một lần) |
| SL nhận, SL trả lại, SL thực nhận | Theo ĐVT nhỏ nhất; thực nhận = nhận − trả lại |
| Trị giá bán lẻ, Giá vốn | Cộng các dòng chi tiết (dòng trả lại âm) |
| Ghi chú giá vốn | Số dòng tạm tính / chưa có giá vốn |

Khách lẻ (không mã khách) gộp một dòng **Khách lẻ**. Chương trình chưa có ô nhà cung cấp nên chưa tổng hợp theo NCC.

## Xuất Excel
Nút **Xuất Excel** của bảng (cả bản chi tiết và tổng hợp) — đúng cột, dòng đang lọc.

<!-- [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: BH18 còn 3 thẻ Tổng quan · CTKM · Báo cáo (đóng góp) -->
Trong màn **Chương trình khuyến mại (BH18)**: thẻ **Báo cáo** → ô *Báo cáo* chọn **Quyết toán quà** (từ 07/12/2026, NT-BH-099; đường `/app/pos/quyet-toan-qua` mở thẳng báo cáo này).
