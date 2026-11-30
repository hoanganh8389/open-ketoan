# Đơn bán máy POS (BH13)
<!-- [2026-11-12 11:10 PM Võ Hoàng] POS-ADMIN — hướng dẫn màn BH13 (đóng góp) -->

Xem mọi đơn bán tại quầy của các cửa hàng để đối chiếu với chứng từ đã vào sổ. Đơn được lập ở **máy bán**, màn này chỉ xem.

## Mở màn
Menu trái → **Phần riêng** → **Bán lẻ máy POS**. Cần quyền *Xem quản trị bán lẻ máy POS* (`pos:report`) — mặc định có ở chủ đơn vị, kế toán trưởng, kế toán, người xem; thu ngân không có quyền này nên không thấy màn. <!-- [2026-11-15 12:30 PM Võ Hoàng] NGHIEM-THU — pos:report mặc định cho vai trò kế toán (anh Hoàng đồng ý 15/11) (đóng góp) -->

## Bảng tham số (bên trái)
- **Kỳ**: chọn nhanh (hôm nay, tháng này…) hoặc gõ từ ngày – đến ngày.
- **Chi nhánh**: tích một hay nhiều cửa hàng; để trống = mọi cửa hàng.
- Bấm **Tìm kiếm** để áp. **Lưu bộ tham số** để lần sau chọn lại một lần bấm.

- Ô riêng: **Mã phiếu / khách** (mã HD… hoặc mã dạng shop `08022BT12346`, số điện thoại, tên khách) và **Thu ngân**.
- **Kênh bán**: chọn một kênh của danh mục [Kênh bán hàng](pos-kenh-ban.md) (kênh đã ngừng ghi *(ngừng)*); đơn không mang kênh tính là *Gần shop*. Cột **Kênh** hiện tên kênh lúc bán. <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: lọc / cột kênh bán (đóng góp) -->

## Đọc màn
- **Thẻ chỉ số** tính trên cả kết quả lọc: Số đơn, Doanh thu, Đã hoàn (tiền trả lại khách của các đơn này — **theo shop bán gốc**, gồm cả phiếu trả lập ở shop khác), Thuần = Doanh thu − Đã hoàn, **Trong đó trả ở shop khác**. <!-- [2026-11-29 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4 (đóng góp) -->
- Cột **Đã hoàn**: tiền đã trả lại khách của từng đơn; **Trả ở shop**: các cửa hàng đã nhận trả hàng của đơn (khác cột Chi nhánh = trả khác shop). Sổ ghi giảm doanh thu ở cửa hàng nhận trả; muốn xem theo shop nhận dùng BH14.
- **Bấm một lần** vào đơn: nửa dưới hiện dòng hàng (mã, tên, ĐVT, số lượng, đơn giá, thành tiền, thuế).
- Cột **Chứng từ sổ**: trạng thái chứng từ bán lúc máy gửi (Đã ghi sổ / Chờ duyệt…). Chứng từ chờ duyệt xử lý ở màn Chứng từ kế toán.
- Lọc / sắp xếp / ẩn cột ngay trên tiêu đề cột; **Xuất Excel** theo định dạng chuẩn.

## Đơn giao (máy bán)
<!-- [2026-11-30 09:58 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: cột / lọc giao hàng, cảnh báo đơn giao treo (đóng góp) -->
- **Đơn giao** = đơn bán lẻ máy bán có giao hàng: khách **trả trước đủ tiền** (tiền mặt / QR / nhiều hình thức), đơn ghi bán ngay như đơn tại quầy. Phí ship thu khách là một dòng dịch vụ (mã khai ở [BH17 khối ⑤](pos-cai-dat.md)). Phí ship **không** tính vào đơn tối thiểu của voucher, khuyến mại và điểm (voucher chỉ trừ trên tiền hàng). Đơn COD vẫn lập ở Đơn đặt hàng BH20.
- Cột **Giao hàng**: trạng thái (*Chờ lấy hàng* → *Đang giao* → *Đã giao* | *Không thành*) · hãng · mã vận đơn; rê chuột xem người nhận, địa chỉ, phí ship, lý do không thành, số ngày ở trạng thái đó. Nhân viên shop đổi trạng thái ở màn **Đơn giao** trên máy bán; màn này chỉ xem.
- Ô **Giao hàng** ở bảng tham số: Chỉ đơn giao / Chưa giao xong / từng trạng thái / **Treo quá N ngày** (lọc treo xét **mọi ngày bán**, bỏ kỳ đang chọn).
- Ô cảnh báo vàng **"Đơn giao treo quá N ngày: X đơn"** (N ở BH17, mặc định 5): đơn còn Chờ lấy hàng / Đang giao quá N ngày của các chi nhánh đang lọc. Bấm để chỉ xem các đơn đó, bấm lại để bỏ.
- **Không thành**: shop lập phiếu trả + hoàn tiền ở máy bán, **không tính hạn trả** (phiếu trả hiện ở BH14 như phiếu trả thường).

## Số bill
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027: số bill theo dạng shop (đóng góp) -->
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 (18/11 anh chốt): mặc định dạng shop, bỏ bật / tắt, website tự báo số cuối (đóng góp) -->
- **Mặc định mọi cửa hàng**: số bill = mã shop + `BT` + 5 số (vd `08022BT12346`), chạy liên tục qua ngày / tháng (quá 99999 sang `BU00001`…). Không có công tắc bật / tắt.
- **Số bắt đầu do website tự báo**: khi mở máy bán, trang POS website báo số cuối đã phát của shop (bán và hoàn) — số bill đầu trên máy bán nối tiếp ngay sau. Shop mới (website chưa có số): bill đầu `…BT10000`. Không phải điền tay ở đâu.
- Bill Z = số bill + `Z`. Đơn huỷ giữ số, trạng thái *Đã huỷ*.
- Cửa hàng có mã chi nhánh không dựng được mã 12 ký tự (có ký tự không phải chữ / số hoặc dài quá 5 ký tự, vd `CN-NA`): giữ `HD` + năm tháng + 6 số như cũ.
- Đơn mã `HD…` đã phát hành trước đây vẫn tra cứu, trả hàng được.
- Máy bán xin trước dải số để bán khi mất mạng nên có thể **hở số**. Xem số hở ở **Tổng quan bán lẻ (BH16) → Số bill bị thiếu**: chọn cửa hàng × ngày, mỗi dải số thiếu kèm lý do (*máy … xin lúc … chưa dùng*; dải đã quá hạn ghi thêm *dải hết hạn*).

## Hoá đơn điện tử tại quầy (NT-BH-034)
<!-- [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: hoá đơn tại quầy làm y POS cũ (đóng góp) -->
- Shop có plugin hoá đơn Viettel: thanh toán xong máy bán **tự mở màn "Khách xuất hoá đơn"**, điền sẵn khách của đơn (MST, email, địa chỉ, tên công ty thu ngân sửa ở ô khách lúc bán). **Gửi thuế & in bill** (Enter): bill in ngay, hoá đơn phát hành chạy ngầm, xong tự gửi email PDF cho khách (email trống thì bỏ qua) và báo Zalo kế toán. **Hủy gửi thuế** (Esc): in bill, đơn chờ gửi sau ở màn Gửi thuế / Đơn hàng.
- Mã số thuế nhận **10 số** (doanh nghiệp), **12 số** (căn cước công dân), **13 số** (chi nhánh). Nút **Tra cứu** (hoặc rời ô) tự điền và khoá Tên công ty, Địa chỉ; doanh nghiệp ngừng hoạt động thì cảnh báo; mã 12 số không tra.
- Luật bắt buộc (máy bán và máy chủ cùng kiểm, mã lỗi `POS_INVOICE_BUYER`): có mã số thuế → tên người mua không được là "Khách lẻ" và phải có địa chỉ; mã 12 số → phải có email; email đã gõ phải đúng định dạng. Không có tên người mua và không có mã → hoá đơn ghi "Bán cho người tiêu dùng".
- Dòng gửi thuế: mã Nội bộ / Z và quà kèm sữa dưới 24 tháng (cả quà cấp đơn khi đơn có hàng dưới 24 tháng) luôn bỏ và khoá; dòng 0đ khác bật / tắt được; dòng có tiền luôn gửi; hàng chính dưới 24 tháng cảnh báo, bấm lần hai mới gửi.
- Viettel báo sai người mua / MST → máy bán mở lại form sửa rồi phát hành lại.
