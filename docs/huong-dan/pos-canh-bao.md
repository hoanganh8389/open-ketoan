# Cảnh báo cửa hàng
<!-- [2026-11-30 03:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: hướng dẫn màn Cảnh báo cửa hàng (đóng góp) -->

Một bảng cho biết **cửa hàng nào đáng lo và lo vì cái gì**: mỗi cửa hàng một dòng, mỗi loại cảnh báo một ô **đỏ / vàng / xanh**. Cửa hàng có nhiều ô đỏ xếp lên đầu. Báo cáo nội bộ, không lên sổ. Phiếu NT-BH-076.

## Mở màn
Menu **Bán hàng** → **Báo cáo** → **Bán hàng** → **Cảnh báo cửa hàng** (`/app/pos/canh-bao`, mã BH26). Quyền xem `pos:report` (chủ đơn vị, kế toán trưởng, kế toán, người xem). Máy bán POS **không** có màn này.

Người được gán vai trò theo **chi nhánh** chỉ thấy cửa hàng trong phạm vi của mình.

## Bảng tham số
| Ô | Ý nghĩa |
|---|---|
| Kỳ | Mặc định **30 ngày gần nhất**, tối đa 92 ngày. Kỳ so sánh tự lấy **cùng kỳ tháng trước** (vd 01–30/11 so 01–31/10) |
| Chi nhánh | Để trống = mọi cửa hàng trong phạm vi |
| Mức | Mọi cửa hàng / chỉ cửa hàng có ô đỏ / có ô đỏ hoặc vàng |
| Loại cảnh báo | Chỉ hiện một cột, chỉ cửa hàng có ô đỏ / vàng ở cột đó |

Số liệu **tính khi mở màn** (bấm Tìm kiếm hoặc Làm mới để tính lại).

## Các cột
| Cột | Cách tính | Mặc định vàng / đỏ |
|---|---|---|
| Doanh thu | Doanh thu thuần (bán − trả, **gồm thuế**; đơn máy bán hoàn tất + phiếu BH10 / BH11 đã duyệt) so cùng kỳ tháng trước. Ô ghi % thay đổi. Kỳ so = 0 → "chưa có kỳ so" | giảm ≥ 15 % / ≥ 30 % |
| Tồn âm | Số mặt hàng tồn < 0 ở bất kỳ kho nào của cửa hàng | — / từ 1 mã |
| Tồn cao | Mã **có tồn max** (MH16 / MH17): tồn **vượt max** theo kho. Mã **chưa có max** và có bán trong kỳ: đủ bán = tồn ÷ (đã bán ÷ số ngày kỳ). Ô ghi "N mã · vượt max M". Tồn max đọc từ Tồn kho của Mua hàng — cần quyền xem Tồn kho, không có thì chỉ xét số ngày | vượt max: vượt > 0 % / > 100 % max; chưa có max: đủ bán > 60 / > 120 ngày |
| Chậm bán | Mặt hàng còn tồn, không bán (máy bán + BH10) tính tới cuối kỳ | ≥ 30 / ≥ 60 ngày |
| Chi phí | Chi phí các TK khai ở BH17 (mặc định 641, 642) **chỉ tính chi phí có ghi chi nhánh** ÷ doanh thu thuần; hoặc tăng so cùng kỳ tháng trước — lấy mức nặng hơn | ≥ 10 % / ≥ 15 %; tăng ≥ 30 % / ≥ 50 % |
| Cận date | Lô còn tồn ở cửa hàng theo **Lô và hạn sử dụng** (MH08). Cần quyền xem lô / hạn dùng ở Mua hàng, không có thì ô "—" | còn ≤ 60 / ≤ 30 ngày (hết hạn luôn đỏ) |
| Trả hàng | Tiền trả ÷ tiền bán (gồm thuế) | ≥ 5 % / ≥ 10 % |
| Lệch két | Ca chốt trong kỳ lệch vượt **mức nhắc của Sổ ca** (BH17 ①); ô ghi số ca · tổng lệch | có ca lệch / tổng ≥ 500.000 |
| QR chờ tiền | Đơn máy bán còn chờ tiền QR tới cuối kỳ (kể cả đơn lập trước kỳ) | ≥ 1 / ≥ 3 đơn |
| Ca chưa chốt | Ca mở từ hôm trước chưa chốt | — / từ 1 ca |
| Điểm rủi ro | Số ô đỏ × 2 + số ô vàng | |

Tồn cao / chậm bán xét **kho bán** của cửa hàng: bỏ kho quà (KKM) và kho hàng lỗi (KTL) đã khai ở BH17. Rê chuột lên ô để xem ngưỡng đang dùng của cửa hàng.

## Xem chi tiết
Bấm một ô:
- **Doanh thu**: theo kênh và theo nhóm hàng — kỳ này, cùng kỳ tháng trước, chênh, % (phần giảm nhiều nhất lên đầu).
- **Tồn âm**: mã, tên, kho, số tồn.
- **Tồn cao**: bảng **Vượt tồn max** (mã, kho, tồn, max, vượt bao nhiêu, % vượt) và bảng mã chưa có max (tồn, đã bán trong kỳ, bán / ngày, đủ bán, giá trị theo **giá bán**).
- **Chậm bán**: mã, tồn, bán lần cuối (trống = không bán trong cửa sổ xét), số ngày, giá trị theo giá bán.
- **Chi phí**: theo tài khoản và theo đối tượng, kỳ này / kỳ so. Chứng từ chi phí lớn nhất: chờ chủ repo mở mã chi nhánh ở khung nhìn sổ. Nút sang **Chi phí khuyến mại (BH24)**.
- **Cận date**: mã, lô, hạn dùng, còn (ngày), SL.
- **Trả hàng**: từng phiếu trả (máy bán / BH11), đơn gốc, tiền, lý do.
- **Lệch két / Ca chưa chốt / QR chờ tiền**: từng ca / đơn, nút sang Sổ ca (BH15) / Đơn bán (BH13).

## Khai ngưỡng
**Cài đặt bán hàng (BH17)** → khối **⑥ Ngưỡng cảnh báo cửa hàng**:
- **Ngưỡng chung**: ô trống = mặc định (số mờ); **0 = tắt mức đó**.
- **Ngưỡng riêng một cửa hàng**: chọn cửa hàng, điền ô cần khác; ô trống = theo chung. Vd shop mới thuê mặt bằng cao đặt chi phí đỏ 20 %.
- Dòng **Vượt tồn max (%)**: vàng 0 = mọi mã vượt max; đỏ mặc định 100 % (tồn hơn gấp đôi max).
- **Tài khoản chi phí (đầu số)**: mặc định 641, 642.

Bấm **Ghi ngưỡng cảnh báo** (cần quyền ghi cấu hình). Có lịch sử ai đổi, lúc nào.

## Chưa có (chờ)
- Chứng từ chi phí lớn nhất: chờ chủ repo mở cửa đọc.
- Hoá đơn chưa gửi thuế: bỏ khỏi đợt này — làm khi website đẩy trạng thái phát hành về.
- Đẩy số đỏ vào khung "Việc cần làm" của Bán hàng; gửi Zalo / email hằng ngày.
