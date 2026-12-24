# Sổ ca bán (BH15)
<!-- [2026-11-12 11:10 PM Võ Hoàng] POS-ADMIN — hướng dẫn màn BH15 (đóng góp) -->
<!-- [2026-11-13 10:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: phiếu kế toán chênh lệch két, Lập lại phiếu (đóng góp) -->

Theo dõi tiền mặt trong két từng ca của các cửa hàng.

## Mở màn
Menu trái → **Phần riêng** → **Bán lẻ máy POS**. Cần quyền *Xem quản trị bán lẻ máy POS* (`pos:report`) — mặc định có ở chủ đơn vị, kế toán trưởng, kế toán, người xem; thu ngân không có quyền này nên không thấy màn. <!-- [2026-11-15 12:30 PM Võ Hoàng] NGHIEM-THU — pos:report mặc định cho vai trò kế toán (anh Hoàng đồng ý 15/11) (đóng góp) -->

## Bảng tham số (bên trái)
- **Kỳ**: chọn nhanh (hôm nay, tháng này…) hoặc gõ từ ngày – đến ngày.
- **Chi nhánh**: tích một hay nhiều cửa hàng; để trống = mọi cửa hàng.
- Bấm **Tìm kiếm** để áp. **Lưu bộ tham số** để lần sau chọn lại một lần bấm.

- Tích **Chỉ ca có chênh lệch** để lọc ca cần xử lý.

## Đọc màn
- **Phải có** = Đầu ca + Tiền mặt bán (đã trừ tiền thối) − Tiền mặt hoàn.
- **Chênh lệch** = Đếm được − Phải có (âm là thiếu). Ca có chênh lệch từ ngưỡng ở *Cài đặt bán hàng* trở lên tô đỏ.
- Ca **Đang mở**: số liệu tính tới lúc xem. **Chốt bất chấp**: chốt khi còn đơn chờ trả tiền, có ghi lý do.
- Ca chốt có chênh lệch thì phần mềm **tự lập phiếu kế toán** (bật / tắt và tài khoản ở *Cài đặt bán hàng* BH17):
  - thiếu tiền: Nợ 1381 / Có 1111; thừa tiền: Nợ 1111 / Có 3381 — đối tượng là chi nhánh;
  - cột **Phiếu kế toán**: *Đã ghi sổ*, *Chờ duyệt* (duyệt ở Trạm chứng từ ACC14), *Lỗi — xem ACC14* (bấm để mở đúng phiếu);
  - *Chưa lập — xem lý do*: lúc chốt chưa khai lý do thiếu / thừa. Khai ở BH17, rồi chọn ca, bấm **Lập lại phiếu kế toán** (cần quyền ghi chứng từ).
- Ca chốt khi đang tắt "lập phiếu" hoặc trước khi có tính năng này: không lập; cần thì chọn ca, bấm **Lập lại phiếu kế toán**.
- Bấm một ca: nửa dưới hiện tiền theo từng hình thức thanh toán.

## Cửa hàng chưa gửi dữ liệu (dải vàng)
Phía trên các ô số, màn báo dữ liệu của **ngày cuối kỳ** đang xem đã về đủ chưa:
- **Cửa hàng phải gửi**: chi nhánh còn hoạt động, đã từng mở ca bán tính tới ngày đó — kể cả nơi lâu không mở ca. Kho không bán, văn phòng (chưa từng mở ca) và cửa hàng đã đóng không tính.
- **Đã gửi**: cửa hàng có ít nhất một ca **đã chốt** mở trong ngày đó (giờ Việt Nam). Ca còn đang mở chưa tính là đã gửi.
- Còn nơi chưa gửi: dải vàng "*N cửa hàng chưa gửi dữ liệu ngày …; số tổng chưa gồm các nơi này*", kèm số đã nhận / phải gửi và doanh thu của phần đã nhận. Bấm **Xem cửa hàng** để thấy từng nơi; nơi chưa gửi ghi *Chưa nhận*, không ghi 0.
- Khi cửa hàng gửi bù (chốt ca muộn), bấm làm mới: số đã gửi tăng thêm 1, doanh thu tăng đúng bằng doanh thu của ca đó.
- Đủ cả thì chỉ còn dòng nhỏ "Đã nhận đủ N/N cửa hàng". Người bị giới hạn chi nhánh chỉ thấy các chi nhánh của mình.
