# Chi phí khuyến mại
<!-- [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: hướng dẫn màn Chi phí khuyến mại (đóng góp) -->

Xem **mỗi chương trình khuyến mại** (BH18), **mỗi đợt voucher** (BH21) và **đổi điểm** đã tốn bao nhiêu so với doanh thu nó mang lại: số đơn, doanh thu đơn có áp, tiền giảm, quà (giá vốn tháng), voucher, đổi điểm, **tổng chi phí**, **chi phí / doanh thu**. Gồm **đơn máy bán** và **phiếu bán BH10** đã duyệt. Báo cáo nội bộ, không lên sổ. Phiếu NT-BH-068.

## Mở màn
Menu **Bán hàng** → **Chính sách bán** → **Chi phí khuyến mại** (`/app/pos/chi-phi-km`, mã BH24). Quyền xem `pos:report` (chủ đơn vị, kế toán trưởng, kế toán, người xem). Máy bán POS **không** có màn này vì có giá vốn.

Người được gán vai trò theo **chi nhánh** chỉ thấy cửa hàng trong phạm vi của mình.

## Bố cục (NT-BH-097)
<!-- [2026-12-07 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G3: bố cục hai cột của thẻ BH18 (đóng góp) -->
Màn là một thẻ của BH18, **hai cột**: bên trái là bảng tham số (luôn ghim, kéo thanh giữa để đổi bề rộng hoặc thu gọn), nút **Tìm kiếm**, rồi **số tổng trong kỳ** xếp dọc (Số đơn có áp, Doanh thu đơn có áp, Tổng chi phí (% doanh thu), Giá vốn quà, Dòng quà tạm tính / chưa có giá vốn; rê chuột lên số để xem cách tính); bên phải là bảng.

<!-- [2026-12-07 01:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: cột trái chỉ một ô chọn + số tổng dạng chữ; bộ lọc ở thanh ngang Tìm kiếm · In · Tất cả bộ lọc (đóng góp) -->
**Từ NT-BH-099 B7**: bộ lọc (kỳ, chi nhánh) ở **thanh ngang trên cùng** với nút **Tìm kiếm**, **In**, **Tất cả bộ lọc** — ngăn kéo này chứa bộ lọc riêng của báo cáo và bộ lọc đã lưu. Cột trái chỉ còn ô **Báo cáo** và số tổng dạng dòng chữ *nhãn …… số* (Số đơn có áp, Doanh thu đơn có áp, Tổng chi phí (% doanh thu), Giá vốn quà, Dòng quà tạm tính / chưa có giá vốn), không khung thẻ.

## Bảng tham số
| Ô | Ý nghĩa |
|---|---|
| Kỳ | Từ ngày – đến ngày: ngày bán (đơn máy bán), ngày phiếu (BH10), ngày dùng mã (voucher), ngày trả (phiếu trả) |
| Chi nhánh | Chọn nhiều cửa hàng; trống = mọi cửa hàng (trong phạm vi) |
| Kiểu xem | **Theo chương trình** · **Theo giai đoạn** (tháng / quý) · **So hai giai đoạn** |
| Loại | Khuyến mại / Voucher / Đổi điểm; trống = tất cả |
| Chương trình | Gõ một phần mã hoặc tên |
| Giai đoạn, Chỉ tiêu | (Theo giai đoạn) cột theo tháng hoặc quý; chỉ tiêu: tổng chi phí, số đơn, doanh thu, tiền giảm, số quà, giá vốn quà, voucher, đổi điểm |
| Kỳ 2 | (So hai giai đoạn) từ ngày – đến ngày của kỳ so; kỳ 1 là Kỳ ở trên |

## Cột (Theo chương trình)
| Cột | Cách tính |
|---|---|
| Loại, Mã, Chương trình / đợt | Mã chương trình BH18; đợt voucher ghi `V:<đợt>`; hai dòng **Đổi điểm — quà**, **Đổi điểm — voucher**; dòng **Quà không gắn chương trình** cho quà 0đ không mang mã chương trình |
| Số đơn | Đơn máy bán hoàn tất / phiếu BH10 đã duyệt có áp. Đơn trả **cả đơn** không tính (như BH18) |
| Doanh thu đơn có áp | Tiền khách phải trả của cả chứng từ, gồm thuế. Một đơn áp hai chương trình hiện ở cả hai dòng; ô tổng (KPI) không đếm trùng |
| Tiền giảm | Tiền giảm theo chương trình trên đơn, gồm thuế (cùng số với BH18) |
| Số quà | Số quà quy **ĐVT nhỏ nhất** (1 lốc 4 hộp = 4). Quà khách trả lại trừ ở ngày trả |
| Giá vốn quà | Số quà × **giá vốn bình quân tháng bán** của cửa hàng (lần Tính giá vốn mới nhất). Tháng chưa tính → tạm lấy tháng gần nhất có giá của cửa hàng; cột **Ghi chú giá vốn** ghi "tạm tính n". Mã chưa có giá tháng nào → 0, ghi "chưa có giá vốn n" |
| Voucher đã dùng | Tiền voucher thực trừ (module Voucher). **Voucher hãng** (nhãn "hãng") hiện số tiền nhưng **không** cộng vào chi phí — hãng trả lại |
| Giá trị đổi điểm | Đổi quà = giá vốn quà; đổi voucher = số tiền voucher đổi điểm đã trừ trên đơn |
| Tổng chi phí | Tiền giảm + giá vốn quà + voucher TGS + giá trị đổi điểm |
| Chi phí / DT | Tổng chi phí ÷ doanh thu đơn có áp × 100 |

**Bấm một dòng** → bảng **theo cửa hàng**; bấm một cửa hàng → bảng **theo chứng từ** (đơn, phiếu BH10, phiếu trả kèm đơn gốc).

## Theo giai đoạn / So hai giai đoạn
- **Theo giai đoạn**: mỗi dòng một chương trình × cửa hàng; mỗi cột một tháng (`2026-11`) hoặc quý (`2026-Q4`) trong kỳ; cột **Cộng** là cả kỳ.
- **So hai giai đoạn**: mỗi chương trình một dòng — số đơn, doanh thu, chi phí của kỳ 1 và kỳ 2; **Chênh chi phí** = kỳ 2 − kỳ 1; **% chênh** so với kỳ 1; chi phí / doanh thu từng kỳ.

## Đối chiếu sổ (tham khảo)
Gõ **đầu số tài khoản** chi phí quà và tài khoản chiết khấu (cách nhau dấu phẩy) → **Đối chiếu**: hiện phát sinh Nợ / Có trong kỳ của các tài khoản đó (cùng cửa hàng đã lọc) cạnh số của báo cáo (giá vốn quà + đổi quà; tiền giảm + voucher TGS + đổi voucher). Phần mềm nhớ tài khoản đã gõ trên máy này. Tài khoản quà theo **quy tắc hạch toán** của lý do quà kèm mua (kế toán khai).

Chỉ tham khảo: tiền giảm của báo cáo gồm thuế, sổ chưa thuế; tiền giảm khuyến mại hiện trừ thẳng doanh thu; sổ chưa có chiều "chương trình" nên chưa so được từng chương trình (đợt sau).

## Xuất Excel
Nút **Xuất Excel** trên mỗi bảng (theo chương trình, theo cửa hàng, theo chứng từ, theo giai đoạn, so hai kỳ) — đúng cột, dòng đang lọc.

<!-- [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: BH18 còn 3 thẻ Tổng quan · CTKM · Báo cáo (đóng góp) -->
Trong màn **Chương trình khuyến mại (BH18)**: thẻ **Báo cáo** → ô *Báo cáo* chọn **Chi phí khuyến mại** (từ 07/12/2026, NT-BH-099; đường `/app/pos/chi-phi-km` mở thẳng báo cáo này).
