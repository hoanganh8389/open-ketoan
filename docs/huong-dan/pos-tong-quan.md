# Tổng quan bán lẻ (BH16)
<!-- [2026-11-12 11:10 PM Võ Hoàng] POS-ADMIN — hướng dẫn màn BH16 (đóng góp) -->

Doanh thu bán tại quầy của các cửa hàng trong kỳ.

## Mở màn
Menu trái → **Phần riêng** → **Bán lẻ máy POS**. Cần quyền *Xem quản trị bán lẻ máy POS* (`pos:report`) — mặc định có ở chủ đơn vị, kế toán trưởng, kế toán, người xem; thu ngân không có quyền này nên không thấy màn. <!-- [2026-11-15 12:30 PM Võ Hoàng] NGHIEM-THU — pos:report mặc định cho vai trò kế toán (anh Hoàng đồng ý 15/11) (đóng góp) -->

## Bảng tham số (bên trái)
- **Kỳ**: chọn nhanh (hôm nay, tháng này…) hoặc gõ từ ngày – đến ngày.
- **Chi nhánh**: tích một hay nhiều cửa hàng; để trống = mọi cửa hàng.
- **So với** (bảng điều hành, NT-BH-075): kỳ để so mũi tên ↑↓ trên thẻ số — **Cùng kỳ tháng trước** (mặc định; ví dụ 01–28/11 so 01–28/10, cả tháng 11 so cả tháng 10), **Kỳ liền trước** (cùng số ngày, ngay trước kỳ xem; 01–28/11 so 04–31/10), **Cùng kỳ năm trước**. <!-- [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: bảng điều hành theo kênh (đóng góp) -->
- **Loại kênh**: chỉ dùng ở thẻ **Theo kênh** — tất cả / online / offline (loại kênh khai ở BH22).
- Bấm **Tìm kiếm** để áp. **Lưu bộ tham số** để lần sau chọn lại một lần bấm.
- Kỳ xem **không giới hạn** (từ 14/12/2026, NT-BH-123): số do cơ sở dữ liệu tự cộng, xem cả năm vẫn nhanh. Nút kỳ nhanh: Hôm nay · 7 ngày · 28 ngày · Tháng này · Quý này · Năm nay; kỳ khác chọn ở **Bộ lọc**.

## Đọc màn — thẻ Tổng quan
- Thẻ số: Số đơn, Doanh thu, Đơn trung bình (doanh thu ÷ số đơn), Trả hàng, Thuần. Dưới mỗi thẻ: mũi tên ↑ (tăng, xanh) / ↓ (giảm, đỏ) % so kỳ so và số của kỳ so; kỳ so = 0 thì ghi "mới". Rê chuột lên thẻ xem cách tính và ngày của kỳ so.
- **Theo chi nhánh**: so sánh các cửa hàng (doanh thu, trả hàng, thuần).
- **Theo hình thức thanh toán**, **Theo giờ** (giờ Việt Nam), **Mặt hàng bán chạy** (số lượng theo đơn vị nhỏ nhất).
- Chỉ tính đơn đã hoàn tất; đơn huỷ / chờ trả tiền không tính.

## Đọc màn — thẻ Theo kênh (bảng điều hành)
Gồm **đơn máy bán** và **phiếu bán BH10** đã duyệt — cùng số với BH22 (Kênh bán hàng → Bán hàng theo kênh).
- **Thẻ số** (có mũi tên so kỳ): Doanh thu thuần (doanh thu − trả hàng), Số đơn, Đơn trung bình, Số khách (khách có mã; khách lẻ không đếm), Khách mới (lần mua đầu trên toàn hệ thống nằm trong kỳ, như BH23), **% online** (thuần kênh online ÷ tổng thuần; mũi tên là chênh lệch điểm %), **Lãi gộp** (kèm % lãi gộp và "tạm tính N" nếu có).
- **Tỷ trọng theo kênh**: thanh ngang thuần từng kênh, xếp từ cao xuống, kèm % tổng thuần. Xanh đậm = online, xanh nhạt = offline.
- **Doanh thu theo ngày**: cột chồng online / offline mỗi ngày (doanh thu chưa trừ trả hàng). Trỏ cột xem số.
- **Kênh × cửa hàng**: bảng nhiệt thuần từng kênh ở từng cửa hàng; ô càng đậm càng cao.
- **Bảng theo kênh**: số đơn, doanh thu, khuyến mại, trả hàng, thuần, tỷ trọng, đơn TB, số khách, khách mới, thuần kỳ so, ± kỳ so, doanh thu chưa thuế, giá vốn, lãi gộp, % lãi gộp, ghi chú giá vốn. Rê chuột lên tiêu đề cột xem cách tính. **Xuất Excel** từ bảng.
- Bấm một kênh → **10 mặt hàng bán chạy** của kênh và **từng cửa hàng** (số đơn, doanh thu, trả hàng, thuần, lãi gộp). Bấm lại để đóng.

### Giá vốn, lãi gộp
- Giá vốn = số lượng (ĐVT nhỏ nhất) × **giá vốn bình quân tháng** của cửa hàng (tháng của ngày chứng từ), gồm cả quà, trừ hàng trả về. Lãi gộp = doanh thu chưa thuế − giá vốn.
- Tháng chưa **Tính giá vốn** → lấy tháng gần nhất có giá, ghi **"tạm tính"**; chạy Tính giá vốn tháng đó xong mở lại sẽ hết chữ "tạm tính". Mã chưa có giá tháng nào → "chưa có giá vốn" (tính 0).
- Giá vốn, lãi gộp **chỉ xem ở open-ketoan**. Máy bán POS có khối "Theo kênh" ở Tổng quan shop (số **thuần** = doanh thu − trả hàng theo kênh của đơn gốc, khớp BH16; ví dụ Zalo bán 650.000, trả 325.000 → hiện 325.000) nhưng không có giá vốn / lãi gộp. <!-- [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6 (đóng góp) -->
- Chi phí khuyến mại từng chương trình xem ở **BH24 Chi phí khuyến mại**; khai kênh, bảng kênh × cửa hàng chi tiết ở **BH22 Kênh bán hàng**.
