# Chương trình khuyến mại (BH18)
<!-- [2026-11-14 01:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-016: hướng dẫn màn Khuyến mại (đóng góp) -->
<!-- [2026-11-15 10:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: một màn Chương trình khuyến mại — gộp Chương trình bán BH12 (đóng góp) -->
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: nháp → duyệt → phát hành, cảnh báo trùng, hạn mức lượt, báo cáo khuyến mại, chuyển chương trình cũ (đóng góp) -->
<!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: một form duy nhất (8 loại cũ), mở được chương trình đã ngừng / hết hạn, ẩn chương trình không chuyển được; sửa câu "+ Thêm có 8 loại", "Người lập không tự duyệt" (đóng góp) -->

Khai báo khuyến mại cho máy bán POS (và phiếu bán): mua nhiều giảm nhiều, giảm theo tổng đơn / mã giảm giá, quà theo tổng đơn, combo, mua bất kỳ tặng món rẻ nhất, mua X tặng Y. Phát hành xong máy bán áp từ ngày áp dụng, không phải cài lại máy.

Mở: **Bán hàng → Chính sách bán → Chương trình khuyến mại**. Ai cũng xem và thử tính được; thêm / sửa / ngừng khuyến mại cần quyền ghi cấu hình (kế toán trưởng, quản trị), chương trình có hạn mức cần quyền ghi danh mục.

<!-- [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: BH18 còn 3 thẻ Tổng quan · CTKM · Báo cáo (đóng góp) -->
Từ 15/11/2026 đây là **màn duy nhất** khai ưu đãi bán hàng (màn *Chương trình bán (BH12)* đã gộp vào). Từ 07/12/2026 (NT-BH-099) màn còn **ba thẻ**:

| Thẻ | Nội dung | Quyền |
|---|---|---|
| **Tổng quan** | Bộ lọc chi nhánh + kỳ, 4 số theo kỳ (Đơn có áp, Doanh thu đơn có áp, Tiền giảm, Số quà); ô chọn **Mục** các cảnh báo kèm số (lệch phạm vi, tặng thiếu quà, chiết khấu tay, quà tay, hạn mức / ngân sách sắp hết / vượt, chương trình sắp hết hạn…) — chọn một mục ra bảng bên phải; cảnh báo xử lý được như trước (trước là thẻ *Kiểm soát*, bên dưới) | Xem kiểm soát chương trình khuyến mại |
| **CTKM** | Danh sách chương trình. Cột trái: Kỳ (hiệu lực chạm kỳ, để trống = mọi chương trình), Chi nhánh (thanh ngang); ô chọn **Trạng thái** ở cột trái: Tất cả / Đang chạy / Sắp chạy / Đã ngừng / Đã hết / Nháp / Chờ duyệt / Bị từ chối, kèm số. Tên thẻ kèm số chờ duyệt, vd *CTKM (2 chờ duyệt)*. **Bấm đúp** (hoặc chọn dòng → **Xem**) mở đủ khai báo ở chế độ xem; **Sửa** mới mở form | Đọc danh mục |
| **Báo cáo** | Ô **Báo cáo** ở cột trái: *Theo chương trình × cửa hàng*, *Theo hạn mức*, *Chi phí khuyến mại*, *Quyết toán quà* — bộ lọc và số tổng đổi theo báo cáo | Hai báo cáo đầu: đọc danh mục; Chi phí, Quyết toán quà: báo cáo máy bán |


<!-- [2026-12-07 01:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: cột trái chỉ một ô chọn + số tổng dạng chữ; bộ lọc ở thanh ngang Tìm kiếm · In · Tất cả bộ lọc (đóng góp) -->
**Bố cục ba thẻ (từ 07/12/2026, NT-BH-099 B7)**: bộ lọc chi nhánh / kỳ ở **thanh ngang trên cùng** với các nút **Tìm kiếm**, **In**, **Tất cả bộ lọc** (ngăn kéo bên phải chứa bộ lọc riêng của báo cáo và bộ lọc đã lưu). Cột trái chỉ có **một ô chọn** và dưới đó các dòng số tổng dạng chữ *nhãn …… số* (không khung thẻ; số cảnh báo tô chữ đỏ / cam):

- **Tổng quan**: ô **Mục**, mỗi mục kèm số, vd *Cảnh báo chưa xử lý (3)*, *Dòng lệch phạm vi CT (3)*; dưới là 4 số theo kỳ. Bên phải một dòng chữ tóm tắt mục đang chọn rồi bảng của mục.
- **CTKM**: ô **Trạng thái** — *Tất cả*, *Đang chạy*, *Sắp chạy*, *Đã ngừng*, *Đã hết*, *Nháp*, *Chờ duyệt*, *Bị từ chối*, *Có hạn mức cửa hàng (cũ)* (chỉ khi còn chương trình loại này), số trong ngoặc theo kỳ / chi nhánh đang lọc.
- **Báo cáo**: ô **Báo cáo** chọn báo cáo; dưới là số tổng của báo cáo đó.

Địa chỉ cũ vẫn mở đúng chỗ: `?the=kiem-soat` → Tổng quan, `?the=nhap` → CTKM lọc Chờ duyệt, `?the=han-muc` → CTKM lọc *Có hạn mức cửa hàng (cũ)*, `?the=bao-cao-km` / `?the=bao-cao` → Báo cáo theo chương trình / theo hạn mức, `/app/pos/chi-phi-km`, `/app/pos/quyet-toan-qua` → Báo cáo Chi phí / Quyết toán quà.

**Hạn mức là cài đặt thêm của mọi chương trình**: tối đa SL quà / SL hàng được giảm / ngân sách (tổng, mỗi cửa hàng, riêng cửa hàng) và hạn mức lượt theo cửa hàng khai ngay trong form chương trình (khung Hạn mức) hoặc nút **Hạn mức SL / ngân sách**. Không tạo mới *chương trình có hạn mức cửa hàng* kiểu BH12 nữa — giá chương trình một mặt hàng (kể cả cận date) khai bằng loại **Giảm giá cố định** (giá mới, lọc HSD / lô), tặng hàng bằng **Mua X tặng Y**, rồi đặt hạn mức từng cửa hàng. Chương trình loại cũ đang có vẫn ở CTKM (mục *Có hạn mức cửa hàng (cũ)* ở cột trái) để xem / sửa hạn mức / ngừng tới khi hết.

**+ Thêm** ở thẻ *CTKM* mở form chương trình, loại chọn trong form — **8 loại như plugin cũ**: Chiết khấu, Mua X tặng Y, Giảm giá cố định, Theo lô hàng, Voucher / Mã giảm giá, Combo bộ sản phẩm, Quà tặng theo giá trị đơn hàng, Mua đủ sản phẩm tặng sản phẩm giá thấp nhất. Chương trình **có hạn mức cửa hàng** (*Tặng hàng có hạn mức cửa hàng*, *Giảm giá có hạn mức cửa hàng*) thêm ở thẻ riêng *Có hạn mức* (**+ Thêm** của thẻ đó). **Thử tính** (không chọn dòng nào) tính một giỏ hàng với **mọi** chương trình đang chạy, cả hai kiểu — đúng kết quả máy bán và phiếu bán nhập tay nhận.

## Danh sách

| Cột | Ý nghĩa |
|---|---|
| Mã | Mã khuyến mại (vd `KM-TET-2026`) — trùng mã là sửa khuyến mại đó |
| Loại, Cửa hàng | Loại khuyến mại; cửa hàng áp (trống = mọi cửa hàng) |
| Từ ngày, Đến ngày | Thời gian chiến dịch |
| Trạng thái | *Sắp chạy*, *Đang chạy*, *Đã hết*, *Đã ngừng* |
| Bản, Chứng từ đã áp | Số lần sửa; số chứng từ bán đã dùng khuyến mại |
| Tên / ghi chú | Ghi ở lần phát hành đầu |

## Thêm

<!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: bỏ form cũ chọn 9 loại mới — chỉ còn form 8 loại như plugin cũ (đóng góp) -->
1. **+ Thêm** → form chương trình (mã điền sẵn `TGS_<MMYY>_<NN>`, sửa được); chọn **loại** ở thẻ *Thông tin chương trình* (8 loại như plugin cũ, xem trên).
2. Điền **Mã**, **Áp dụng từ ngày**, tên / mô tả, cửa hàng, thời gian chiến dịch.
3. Điền bảng mặt hàng của loại ở thẻ *Khuyến mãi theo mặt hàng* (bảng nhiều dòng, **Thêm dòng**, dán / nhập từ Excel).
4. **Điều kiện và cách cộng**:
   - thứ trong tuần, khung giờ, đơn tối thiểu;
   - mã giảm giá khách đọc, chỉ khách có sinh nhật trong tháng, hạng thành viên;
   - **Ưu tiên**: số lớn tính trước;
   - **Áp riêng**: dòng đã được khuyến mại này giảm thì khuyến mại tính sau không áp lên dòng đó;
   - **Trần khuyến mại** theo NĐ81: mặc định 50 % tiền dòng. Miễn trần thì tích ô và ghi lý do.
5. (Tuỳ chọn) **Hạn mức lượt theo cửa hàng**: mỗi cửa hàng tối đa bao nhiêu đơn được áp, hoặc riêng từng cửa hàng `CN01=2, CN02=5`.
6. Ô sai hiện ở chân form; sửa xong bấm **Ghi** (nháp), **Gửi duyệt** hoặc **Duyệt (phát hành)** (người có quyền duyệt). Máy bán **chưa** áp cho tới khi được duyệt.

### Ô Xuất VAT trên dòng (từ 15/12/2026, phiếu NT-BH-124)
<!-- [2026-12-15 01:14 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Mã Z thành ô Xuất VAT trên dòng quà / dòng mặt hàng (đóng góp) -->
- Dòng mặt hàng (chiết khấu, giá mới, hàng mua) và dòng quà có ô **Xuất VAT**, mặc định có tích. Bỏ tích = mặt hàng / quà không hoá đơn.
- Đơn đặt hàng (BH20) và phiếu bán (BH10) áp chương trình thì dòng tự lấy ô này; người lập sửa được trên đơn nếu có quyền **Bỏ tích Xuất VAT**. Sửa chương trình không đổi đơn đã lưu.
- Cột **Mã Z** cũ (NT-BH-121) nay là ô Xuất VAT của dòng quà: chương trình cũ tích Z mở ra thấy quà đó bỏ tích. Máy bán tách quà bỏ tích sang bill Z khi bật công tắc *Tách quà Z theo chương trình* ở BH17 (như cũ).
- Đổi ô cần quyền **Bỏ tích Xuất VAT**; không có quyền thì ô giữ nguyên và báo câu nhắc liên hệ quản trị.

## Sửa, ngừng

- **Sửa** (hoặc bấm đúp một dòng): mở nội dung đang có, đổi rồi lưu thành bản nháp áp từ hôm nay (NT-BH-081) — được duyệt mới phát hành.
- <!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (đóng góp) -->**Chương trình đã ngừng / đã hết** (từ 07/12/2026, phiếu NT-BH-096) mở form sửa được như chương trình đang chạy: màn đọc nội dung **bản mới nhất** của mã, không lọc theo Từ / Đến ngày trong nội dung. Ví dụ sửa *Đến ngày* thành 31/12 rồi lưu + duyệt → bản mới áp từ hôm nay, danh sách thành *Đang chạy*, máy bán áp lại. **Nhân bản**, **Ngừng** cũng đọc như vậy.
  - Từ ngày đó áp nội dung mới; bản cũ kết thúc hôm trước.
  - Chứng từ đã bán giữ đúng bản đã áp.
- **Ngừng**: chọn *Ngừng từ ngày* (hôm nay = ngừng ngay). Từ ngày đó máy bán không giảm nữa.
- Khuyến mại không xoá được: mọi bản đã phát hành giữ lại để tra chứng từ cũ.

## Thử tính

Chọn một khuyến mại (hoặc không chọn = mọi khuyến mại đang hiệu lực) → **Thử tính**.
1. Nhập ngày bán, cửa hàng, giờ, mã giảm giá khách đọc, giỏ hàng (mã, số lượng, đơn giá gồm thuế).
2. Bấm **Tính**.

Kết quả:
- **Áp được**: giảm bao nhiêu ở dòng nào, tặng gì;
- **Không áp**: kèm lý do (thiếu mã giảm giá, ngoài khung giờ, chưa đủ tổng đơn, bị khuyến mại áp riêng giữ dòng…);
- dòng bị **kẹp theo trần** NĐ81.

Chỉ thử được khuyến mại **đã phát hành**. Muốn thử trước khi chạy thật: phát hành với ngày áp dụng ở tương lai, thử tính ở ngày đó, rồi sửa nếu cần.

## Duyệt (từ 18/11/2026, phiếu NT-BH-025)

Thêm / sửa khuyến mại ở màn này lưu thành **bản nháp**, chưa áp ở máy bán / phiếu bán. Thẻ **Nháp / chờ duyệt**:

| Nút | Ai | Làm gì |
|---|---|---|
| **Sửa nháp**, **Gửi duyệt** | người có quyền ghi cấu hình | sửa nội dung, gửi người duyệt |
| **Duyệt** | quyền **Duyệt khuyến mại** (`pos:promo-approve`, mặc định chủ đơn vị + kế toán trưởng; gán thêm ở Phân quyền) | xem cảnh báo trùng → *Duyệt và phát hành*: phát hành vào sổ chính sách, máy bán áp từ ngày áp dụng |
| **Từ chối** | như Duyệt | ghi lý do; người lập sửa rồi gửi lại |
| **Nhật ký** | mọi người xem | lập, sửa, gửi duyệt, duyệt, phát hành, từ chối, ngừng — ai, lúc nào |

- <!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (đóng góp) -->Từ 28/11/2026 (NT-BH-049) **người lập có quyền Duyệt khuyến mại tự duyệt được** nháp của mình (nút *Duyệt (phát hành)* ngay trong form); người không có quyền duyệt thì gửi duyệt. Nhật ký ghi người duyệt.
- Duyệt xong mà phát hành lỗi (mạng, sai nội dung): dòng ở trạng thái *Đã duyệt, chưa phát hành* → bấm **Phát hành lại**.
- Giới hạn: người có quyền ghi chính sách của Core vẫn gọi thẳng API chính sách được — màn này không đi đường đó.

## Cảnh báo trùng

Khi lưu nháp và khi duyệt, màn liệt kê các khuyến mại **đang áp / chờ duyệt** cùng mã hàng, cùng cửa hàng, trùng thời gian, ví dụ *Giảm 10 % SUA330 (KM10-SUA330; CN01; 20/11 – 30/11)*. Chỉ là cảnh báo: vẫn lưu / duyệt được; lúc bán, luật **Ưu tiên** và **Áp riêng** quyết định.

<!-- [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: kiểm trùng theo kênh bán (đóng góp) -->
Hai chương trình **khác kênh bán** không bị báo trùng: *Chỉ online* với *Chỉ offline*; *Chọn kênh* không chung kênh nào; *Chọn kênh Zalo* với *Chỉ offline* (Zalo là kênh online ở màn Kênh bán hàng). Chương trình *Tất cả kênh* vẫn trùng với mọi chương trình cùng mã.

## Hạn mức lượt theo cửa hàng

Khai ở nháp (ô *Hạn mức lượt theo cửa hàng*), có hiệu lực khi duyệt. Một lượt = một đơn máy bán hoặc một phiếu bán BH10 đã duyệt áp chương trình đó ở cửa hàng.
- Hết lượt: máy bán **báo trước khi thanh toán** và máy chủ không nhận đơn còn áp chương trình (`POS_PROMO_QUOTA`) — bỏ khuyến mại đó khỏi đơn; phiếu bán BH10 không duyệt được (`PHIEU_BAN_PROMO_QUOTA`).
- **Trả cả đơn** (máy bán), huỷ đơn chờ thanh toán, bỏ duyệt phiếu bán → trả lại lượt. Trả một phần không trả lượt; phiếu trả BH11 chưa trả lượt.
- Hai máy cùng bán lượt cuối: một đơn được, đơn kia bị từ chối. Đơn bán lúc mất mạng gửi bù khi đã hết lượt: vẫn nhận (hàng đã giao), đánh dấu *Vượt khi mất mạng* ở báo cáo.

## Quà cùng mã hàng bán: trừ tồn ở kho khuyến mại
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028 (đóng góp) -->
Quà là chính mặt hàng đang bán (vd mua 2 tặng 1 cùng mã) không cần mã con: chọn **kho quà** (loại KKM) của từng cửa hàng ở *Cài đặt bán hàng (BH17)*. Máy bán và phiếu bán BH10 trừ dòng quà ở kho quà, dòng bán ở kho bán; hộp chọn quà ở máy bán hiện tồn kho quà (không cộng số đang bán). Kho quà hết thì không tặng; kho bán hết thì không bán dù kho quà còn. Cửa hàng chưa chọn kho quà: như cũ (quà trừ kho bán). Thuế / hoá đơn / bill Z vẫn theo mã hàng (chờ chính sách quà của lõi).

## Kiểm soát (từ 04/12/2026, phiếu NT-BH-085)
<!-- [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: hướng dẫn thẻ Kiểm soát (đóng góp) -->

Thẻ **Kiểm soát** (sau Nháp / chờ duyệt) chỉ để xem — người có quyền *Xem kiểm soát chương trình khuyến mại* (mặc định chủ, kế toán trưởng, kế toán; gán thêm ở màn phân quyền). Nhân viên cửa hàng được gán quyền chỉ thấy cửa hàng mình. Kỳ mặc định: đầu tháng → hôm nay.

- **Ô số phía trên** (bấm để mở bảng tương ứng): chương trình đang chạy, đang chạy chưa có đơn, sắp hết hạn, hết hạn trong kỳ, hạn mức sắp hết / đã hết; đơn có áp, doanh thu đơn có áp, tiền giảm, số quà; dòng lệch phạm vi, đơn tặng thiếu quà, dòng chiết khấu tay, đơn mất mạng lệch khuyến mại chờ duyệt (duyệt ở BH13).
- **Sắp hết hạn**: chương trình còn ≤ N ngày đến ngày kết thúc. N sửa ngay trên thẻ (ô *Báo sắp hết hạn trước … ngày*, cần quyền sửa cài đặt), mặc định 3.
- **Hạn mức lượt**: *Sắp hết* khi đã dùng ≥ 80 % hạn mức của cửa hàng, *Đã hết* khi đủ 100 %.
- **Đơn lệch phạm vi**: so từng đơn máy bán với chương trình đúng ngày bán — bán ở cửa hàng không thuộc chương trình, mã hàng được giảm không thuộc chương trình, bán ngoài thời gian, hoặc một đơn có chương trình *áp riêng* mà vẫn áp thêm chương trình khác (hai chương trình cùng cho áp đồng thời thì không báo).
- **Tặng thiếu quà**: máy bán ghi số quà chương trình cho và số thực tặng (thu ngân hạ quà khi thiếu hàng lành). Chỉ có số từ khi máy bán đã cập nhật.
- **Chiết khấu tay**: dòng thu ngân nhập chiết khấu tay — đơn, cửa hàng, thu ngân, mã hàng, tiền giảm.
- Bấm một dòng có đơn → chi tiết đơn (dòng hàng, chương trình, tiền giảm, chiết khấu tay, quà được hưởng, lý do). Thẻ không có giá vốn (giá vốn ở thẻ Chi phí KM) — trừ bảng Quà tay cho người được xem giá vốn.

### Quà tay / giảm tay trên máy bán (từ 04/12/2026, phiếu NT-BH-087)
<!-- [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: hướng dẫn quà tay / giảm tay ở thẻ Kiểm soát (đóng góp) -->

- **Ai được làm**: chỉ nhân viên máy bán có tên ở khối **Nhân viên được tặng quà / giảm ngoài chương trình** (cuối thẻ). Chọn trong các tài khoản đã dùng máy bán (đã bán, trả hàng hoặc mở ca). Ví dụ: chọn chị Lan (quản lý shop), không chọn thu ngân Minh → chỉ chị Lan thấy nút *Thêm quà ngoài CTKM* và nhập được ô CK(%) / CK(VNĐ). Nhân viên không cần vào phần mềm kế toán.
- **Ai sửa danh sách**: người có quyền *Chọn nhân viên máy bán được tặng quà / giảm ngoài CTKM* (mặc định chủ, kế toán trưởng; gán thêm ở màn phân quyền) bấm **Sửa** → tick → **Lưu**. Người chỉ có quyền xem kiểm soát thấy danh sách, không sửa được. Người vừa được chọn / bỏ chọn đăng nhập lại máy bán để máy nhận quyền mới.
- **Mức**: không giới hạn — người được chọn tự quyết, kế toán hậu kiểm ở thẻ này.
- **Lý do**: mỗi dòng giảm tay / quà tay bắt gõ lý do (1–200 ký tự). Thu ngân hạ số quà chương trình dưới mức (kể cả về 0) cũng bắt gõ lý do — việc này không cần có tên trong danh sách.
- **Ghi sổ**: giảm tay trừ thẳng vào giá dòng như tiền giảm khuyến mại (doanh thu sau giảm, hoá đơn ghi giảm trên dòng). Quà tay là dòng 0đ như quà khuyến mại, xuất từ **kho quà KKM** của cửa hàng, giá vốn vào tài khoản giá vốn quà chung; lý do ghi ở ghi chú dòng chứng từ. Muốn tặng hàng đang bán thì chuyển sang kho quà trước.
- **Mất mạng**: máy bán dùng quyền đã nhớ lúc còn mạng, vẫn bắt lý do. Khi gửi bù, đơn luôn được nhận; nếu người gửi đã bị bỏ khỏi danh sách thì đơn vào **chờ duyệt** ở BH13 với lý do *không có trong danh sách được tặng quà / giảm ngoài chương trình*.
- **Trả hàng**: hoàn đúng giá đã trả (sau giảm tay). Trả hết hàng mua của đơn thì phải trả kèm quà tay; còn giữ hàng mua thì giữ quà.
- **Bảng Quà tay** (ô số *Quà tay*): đơn, cửa hàng, người tặng, mã quà, SL, giá bán (giá bảng giá × SL, chỉ để xem), lý do, ngày giờ. Người có quyền xem quản trị bán lẻ (có giá vốn) thấy thêm cột **Đơn giá vốn / Giá vốn** (giá vốn tháng của cửa hàng; tháng chưa tính → tháng gần nhất, ghi *tạm tính*).
- **Chiết khấu tay** có thêm cột *Người giảm* và *Lý do*; **Tặng thiếu quà** có thêm *Lý do hạ quà*. Chi tiết đơn hiện lý do từng dòng, dòng quà tay ghi *quà tay*.
- Chi phí khuyến mại (BH24) gom quà tay thành một dòng **Quà ngoài chương trình**.

Chưa có ở thẻ này: tài khoản giá vốn riêng cho quà tay (cần Core cho lý do theo dòng). Ngân sách: mục *Ngân sách và hạn mức số lượng*; xử lý cảnh báo: mục *Xử lý cảnh báo*.

## Ngân sách và hạn mức số lượng (từ 04/12/2026, phiếu NT-BH-088)
<!-- [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hướng dẫn ngân sách / hạn mức số lượng quà và hàng được giảm (đóng góp) -->

Chọn một chương trình ở thẻ **Khuyến mại** → bấm **Hạn mức SL / ngân sách** (hoặc bấm dòng ở thẻ **Có hạn mức**, hoặc khung **Hạn mức số lượng / ngân sách** trong form Thêm / Sửa — nhập mã chương trình trước):

| Ô | Nghĩa |
|---|---|
| Tối đa SL quà tặng — tổng / mỗi cửa hàng / riêng | Số quà tặng theo chương trình, tính theo ĐVT nhỏ nhất. Riêng ghi dạng `CN01=50, CN02=20`. Trống = không giới hạn |
| Tối đa SL hàng được giảm — tổng / mỗi cửa hàng / riêng | Số lượng hàng được giảm theo chương trình (ĐVT nhỏ nhất) |
| Ngân sách (đ) | Một số tiền cho cả chương trình. Chỉ người được xem giá vốn mới thấy và đặt |

- **Lưu hạn mức (áp ngay)**: áp ngay cả khi chương trình đang chạy, không phải duyệt lại. Mỗi lần đổi ghi **Nhật ký sửa hạn mức** (người sửa, giờ, cũ → mới). Cần quyền ghi cấu hình.
- **Hết mức nào trước dừng mức đó**: hết mức tổng thì mọi cửa hàng dừng; hết mức của một cửa hàng thì riêng cửa hàng đó dừng.
- **Đơn được nhiều hơn phần còn lại**: máy bán tặng / giảm tới phần còn lại, báo "hết hạn mức" và tự ghi lý do hạ quà "Hết hạn mức chương trình"; phần hàng vượt bán giá thường. Đơn sau không áp chương trình.
- **Mất mạng**: đơn gửi bù vượt hạn mức vẫn được nhận, đếm vào đã dùng, có dấu **Vượt khi mất mạng** ở Báo cáo khuyến mại và chờ duyệt ở BH13.
- **Trả cả đơn** trả lại số quà / hàng được giảm vào hạn mức (như lượt).
- **Ngân sách chỉ cảnh báo**, vẫn bán: đã dùng = **Tổng chi phí** ở BH24 (tiền giảm + giá vốn quà). **Sắp hết** khi ≥ 80 %, **Vượt** khi > 100 %. Danh sách thẻ Khuyến mại có cột **% ngân sách** (xanh / vàng / đỏ); thẻ Kiểm soát có ô **Ngân sách sắp hết / vượt**, bấm dòng xem đã dùng theo từng cửa hàng. Máy bán không thấy ngân sách.
- Thẻ Kiểm soát có ô **Hạn mức SL quà / hàng giảm sắp hết / đã hết** (≥ 80 %).
- Phiếu bán BH10 đếm chung vào hạn mức số lượng; phiếu vượt phần còn lại không duyệt được (báo chương trình, loại hạn mức, số còn lại) — giảm số quà / số hàng được giảm hoặc bỏ khuyến mại rồi duyệt lại.

**Chọn cả chi nhánh**: ở ô cửa hàng áp dụng, chọn chi nhánh (nhóm theo cơ cấu tổ chức DM16) rồi bấm **Chọn cả chi nhánh** — tick mọi cửa hàng đang có của chi nhánh và lưu đúng danh sách đó (cửa hàng mở sau không tự vào). Thẻ Kiểm soát và Báo cáo khuyến mại có cột / lọc **Chi nhánh**.

## Xử lý cảnh báo (từ 04/12/2026, phiếu NT-BH-092)
<!-- [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: hướng dẫn xử lý cảnh báo khuyến mại ở thẻ Kiểm soát (đóng góp) -->

Mỗi dòng cảnh báo của thẻ **Kiểm soát** có **trạng thái**: *Mới* → *Đã xem* → *Đã xử lý*, hoặc *Bỏ qua*. Cảnh báo gồm:

- **Theo đơn**: lệch phạm vi (cửa hàng / mã hàng / ngày), chồng chương trình áp riêng, tặng thiếu quà, giảm tay, quà tay, **vượt hạn mức khi mất mạng** (ô số và bảng mới). Sinh ngay khi máy chủ nhận đơn máy bán, hoặc khi duyệt phiếu bán BH10 (cột *Nguồn* = BH10). Đơn máy bán cũ (bán trước khi có tính năng) được nạp khi mở thẻ ở kỳ chứa đơn đó; phiếu BH10 duyệt trước ngày này không có cảnh báo. Cảnh báo theo đơn **không tự đóng** — kể cả khi huỷ / trả đơn.
- **Theo chương trình**: sắp hết hạn, hạn mức lượt / số lượng sắp hết / đã hết, ngân sách ≥ 80 % / vượt (chỉ người được xem giá vốn). Tính lại mỗi lần mở thẻ. Khi điều kiện hết, cảnh báo **tự chuyển Đã xử lý** với ghi chú **Hết điều kiện** (người xử lý: *Phần mềm (tự đóng)*). Ví dụ hạn mức 1.000 quà, đã tặng 850 (85 %) → cảnh báo *Mới*; nâng hạn mức lên 2.000 (43 %) → tự đóng; bán tiếp tới ≥ 80 % → **cảnh báo mới**. Lên mức nặng hơn (sắp hết → đã hết) cũng là cảnh báo mới. Đã bấm *Đã xử lý* / *Bỏ qua* mà điều kiện còn thì không sinh lại.

Trên thẻ:

| Phần | Cách dùng |
|---|---|
| Ô **Cảnh báo chưa xử lý** | Số cảnh báo *Mới* + *Đã xem* trong kỳ / cửa hàng đang xem (cảnh báo chương trình tính trên mọi kỳ) |
| Hộp **Trạng thái** | Lọc các bảng cảnh báo: *Chưa xử lý (Mới + Đã xem)* (mặc định), *Đã xử lý*, *Bỏ qua*, *Tất cả*. Lọc khác *Chưa xử lý* thì bảng chương trình hiện thêm các cảnh báo đã tự đóng trong kỳ |
| Cột **Trạng thái / Người, giờ xử lý / Ghi chú xử lý** | Có ở mọi bảng cảnh báo |
| Bấm một dòng | Mở **chi tiết cảnh báo**: nội dung, ghi chú, **lịch sử** (lúc, người, cũ → mới, ghi chú). Người có quyền xử lý mở cảnh báo *Mới* → tự thành *Đã xem* (ghi lịch sử). Dòng đơn máy bán mở thêm chi tiết đơn |
| Ô chọn ✓ + **Đã xử lý / Bỏ qua** | Tick nhiều dòng (hoặc *Chọn hết dòng chưa xử lý*), gõ **ghi chú** (bắt buộc, vd "shop nhầm, đã nhắc") rồi bấm. Một cảnh báo trong lô đã đóng thì cả lô không đổi. Cảnh báo đã đóng không mở lại |

- **Quyền**: *Xử lý cảnh báo khuyến mại* (mặc định chủ, kế toán trưởng, kế toán; gán thêm ở màn phân quyền). Chỉ có quyền *Xem kiểm soát* thì thấy trạng thái, lịch sử, không có ô chọn / nút. Không giao cảnh báo cho người — ai có quyền đều xử lý, phần mềm ghi người xử lý.
- **Giới hạn cửa hàng**: người bị giới hạn cửa hàng chỉ thấy cảnh báo của cửa hàng mình (và cảnh báo chương trình áp cho cửa hàng mình); chỉ xử lý được cảnh báo nằm trọn trong cửa hàng mình — cảnh báo cả chuỗi (vd ngân sách, hạn mức tổng của chương trình nhiều cửa hàng) do người không giới hạn xử lý.
- Không gửi Zalo / email, không chạy định kỳ: mở thẻ mới tính lại.

## Báo cáo khuyến mại

Thẻ **Báo cáo khuyến mại** (quyền xem quản trị bán lẻ): bảng lọc ghim bên trái — chọn kỳ (mặc định đầu tháng → hôm nay), cửa hàng, mã chương trình, chi nhánh → **Tìm kiếm**; số tổng trong kỳ (số đơn áp, tiền giảm, số quà, đơn đã trả lượt) xếp dọc dưới nút (từ 07/12/2026, phiếu NT-BH-097). Mỗi dòng một chương trình × cửa hàng: số đơn áp, tiền giảm, số quà, đơn đã trả lượt, lượt đang dùng / hạn mức / còn. Bấm một dòng để xem danh sách đơn máy bán / phiếu bán đã áp. Nút xuất Excel ở góc bảng. Số liệu tính từ ngày cài bản này.

## Chuyển chương trình cũ của website

Quản trị website chạy một lần: `wp tgs-pos promo-migrate --dry-run` (xem trước) rồi `wp tgs-pos promo-migrate`. Chương trình còn hiệu lực của plugin bán hàng cũ thành **bản nháp** ở thẻ *Nháp / chờ duyệt* (nguồn *Chuyển từ website*); loại không chuyển được được liệt kê ở cuối lệnh. Người có quyền duyệt rồi mới áp. Chạy lại không tạo trùng.

## Cài đặt đủ như phần mềm cũ (từ 27/11/2026, phiếu NT-BH-049)

- **Giá riêng từng mã (nhiều mã)**: mỗi dòng một mã, một mức giảm (% / giá chương trình / giảm tiền mỗi cái) hoặc bảng bậc riêng; ô **ĐVT** + **tỉ lệ** để khai theo thùng / lốc (vd Thùng = 24: "từ 2 thùng giá 2.000.000 / thùng"). Nút **Dán từ Excel…**: chép các cột *Mã ⇥ Cách (% / giá / tiền) ⇥ Mức ⇥ Tối đa / phiếu ⇥ ĐVT ⇥ Tỉ lệ* rồi dán.
- **Mua nhiều mã tặng quà (quà lựa chọn)**: khách chọn quà ở máy bán — khung Khuyến mãi hiện "khách chọn N quà" và các nút quà; chọn đủ thì dòng quà tự thêm.
- **Khung giờ qua đêm**: giờ bắt đầu sau giờ kết thúc (22:00 – 02:00) là qua nửa đêm.
- **Sinh nhật**: đúng ngày sinh / trong tuần sinh nhật / trong tháng sinh nhật.
- **Loại đơn**: bán lẻ (máy bán), bán sỉ, đơn đặt hàng — không chọn = mọi loại.
- **Mã giảm giá**: có khai mã = chỉ áp khi khách đọc mã; không khai = tự áp khi đủ điều kiện.
- **Mỗi khách tối đa N lần** (ở khung Hạn mức lượt): tính theo mã khách của đơn, mọi cửa hàng; khách lẻ không giới hạn. Hết lượt → máy bán báo, bỏ khuyến mại đó rồi thanh toán.
- **Hàng dưới 24 tháng**: form cảnh báo khi chương trình có mã hàng dưới 24 tháng (NĐ100/2014 không cho khuyến mại sản phẩm dinh dưỡng cho trẻ dưới 24 tháng).
- <!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (đóng góp) -->~~Mẫu dựng sẵn khi Thêm~~ (Flash sale, Khai trương, Sinh nhật): đã ẩn từ 27/11, **bỏ hẳn** từ 07/12/2026 (NT-BH-096).
- **Nhân bản**: chọn một khuyến mại → Nhân bản → form Thêm điền sẵn, gõ mã mới.
- Chưa có: nhóm (bộ) chương trình, nhập cả chương trình từ Excel.

## Lọc HSD / lô, kênh bán (từ 29/11/2026, phiếu NT-BH-064, 065, 067)
<!-- [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: lọc lô cho Mua X tặng Y / quà theo tổng đơn; kênh ở BH10 / BH20; máy chủ kiểm lại kênh (đóng góp) -->
- **Chiết khấu / Giảm giá cố định / Theo lô hàng**: cột **Lọc HSD / lô** trên từng dòng — chỉ phần hàng xuất từ lô khớp được giảm.
- **Mua X tặng Y**: bảng **Hàng mua** (mọi combo) có cột **Lọc HSD / lô** — chỉ đếm phần hàng mua thuộc lô khớp vào điều kiện mua (vd *mua 2 lon HSD còn ≤ 30 ngày tặng 1*). Quà không lọc lô.
- **Quà tặng theo giá trị đơn**: ô **Lọc HSD / lô hàng tính tổng đơn** — chỉ tiền hàng thuộc lô khớp được cộng vào tổng đơn xét quà.
- Máy chủ tự chọn lô xuất theo hạn gần trước; thu ngân / kế toán không chọn lô. Máy bán mất mạng không áp chương trình có lọc lô.
- **Kênh bán** (Tất cả / Chỉ offline / Chỉ online / Chọn kênh): máy bán, phiếu bán BH10 (nút Áp khuyến mại) và đơn đặt hàng BH20 (khi Ghi) đều tính theo kênh của chứng từ; không chọn kênh = *Gần shop* (offline).
- Máy chủ kiểm lại khi ghi: dòng khuyến mại của chương trình theo kênh mà kênh của đơn / phiếu không khớp → báo lỗi kiểm dữ liệu ở ô Kênh bán (`field: saleChannel`) (vd "KM-ONL — chỉ áp kênh online"), không ghi; đổi đúng kênh hoặc áp khuyến mại lại. Đơn máy bán mất mạng gửi bù vẫn nhận, đánh dấu cho kế toán xem.

## Một form duy nhất (từ 07/12/2026, phiếu NT-BH-096)
<!-- [2026-12-07 10:16 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: hướng dẫn một giao diện, chương trình đã ngừng, ẩn chương trình không chuyển được (đóng góp) -->

- Thêm, Sửa, Nhân bản, Sửa nháp, mở lại bằng địa chỉ `?ct=<mã>` — **chỉ** mở form chương trình 8 loại như plugin cũ. Form khác (giảm theo bậc, mua X tặng Y bản 1, mua bất kỳ / mua đủ nhiều mã, nhiều cách giảm lẫn nhau, mẫu dựng sẵn) **đã bỏ**.
- Chương trình / nháp **không chuyển được** sang 8 loại đó (chỉ có ở dữ liệu thử, vd `KM-THU-BAC`, `KM-THU-QUA`, `E2E-QUA-CHON-*`, `E2E-NHIEU-DONG-*`) **không hiện** ở thẻ *Khuyến mại* và *Nháp / chờ duyệt*. Chúng vẫn ở sổ chính sách (Hệ thống → Chính sách nghiệp vụ); máy bán vẫn áp nếu còn hạn — luật tính không đổi.
- Chương trình **Có hạn mức** (thẻ *Có hạn mức*) giữ form hạn mức riêng như cũ.
- Cho người viết tích hợp: `GET /api/v1/policies` thêm tham số tuỳ chọn `key` — chỉ trả mã đó (bản phủ ngày `at` theo hiệu lực sổ) kèm nội dung, **không** lọc theo Từ / Đến ngày trong nội dung. Không gửi `key` thì như cũ (máy bán, plugin, `etag` không đổi).

## Bảng lọc thẻ Khuyến mại / Nháp (từ 07/12/2026, phiếu NT-BH-097)
<!-- [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: hướng dẫn bảng lọc chi nhánh + kỳ, số tổng theo trạng thái (đóng góp) -->

Thẻ **Khuyến mại** và **Nháp / chờ duyệt** cùng khung với các thẻ báo cáo: bảng lọc ghim bên trái, nút Thêm / Sửa / Nhân bản / Hạn mức SL / Ngừng / Thử tính và bảng bên phải.

- **Kỳ**: hiện chương trình có thời gian hiệu lực **chạm kỳ** (Từ ngày ≤ cuối kỳ và Đến ngày trống hoặc ≥ đầu kỳ). Mặc định **để trống** = mọi chương trình (không giấu chương trình sắp chạy). Chỉ chọn một đầu thì lọc một đầu (vd chỉ Đến ngày → chương trình bắt đầu trước hoặc đúng ngày đó).
- **Chi nhánh**: chương trình áp cho cửa hàng đã chọn, hoặc áp mọi cửa hàng.
- Bấm **Tìm kiếm** để áp bộ lọc.
- Thẻ Khuyến mại: số tổng **Đang chạy / Sắp chạy / Đã ngừng / Đã hết** theo kỳ / chi nhánh đang lọc; bấm một số để chỉ xem nhóm đó, bấm lại để bỏ. *(Từ NT-BH-099 B7: chọn ở ô **Trạng thái** cột trái thẻ CTKM; chi nhánh / kỳ ở thanh ngang.)*
- Cột Từ ngày / Đến ngày hiện `dd/mm/yyyy` (sắp theo ngày); Đến ngày trống ghi **không hạn**.
- Thẻ **Có hạn mức** giữ ô tìm + lọc trạng thái riêng như cũ.

## Chi tiết chương trình (từ 07/12/2026, NT-BH-099)
<!-- [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: BH18 còn 3 thẻ Tổng quan · CTKM · Báo cáo (đóng góp) -->

Ở thẻ **CTKM**, bấm đúp một chương trình (hoặc chọn → **Xem**): màn chi tiết ở chế độ xem, các thẻ con:

| Thẻ con | Nội dung |
|---|---|
| Thông tin chung | Mã, tên, mô tả, loại, thời gian, giờ / ngày trong tuần, loại đơn, kênh bán, điều kiện khách, lượt, áp đồng thời, cửa hàng áp |
| Hàng / quà / điều kiện | Từng mặt hàng / combo / quà / mã voucher theo loại chương trình (kèm lọc HSD / lô) |
| Hạn mức + ngân sách | Như nút *Hạn mức SL / ngân sách* (sửa ngay, có nhật ký — cần quyền ghi cấu hình) |
| Lịch sử | Các bản đã phát hành (áp từ / đến, người, lúc, số chứng từ đã áp) + nhật ký lập / gửi duyệt / duyệt / từ chối / ngừng |
| Đơn đã áp | Theo cửa hàng từ ngày bắt đầu chương trình tới hôm nay; bấm cửa hàng xem từng đơn (cần quyền báo cáo máy bán) |

Nút **Sửa / Nhân bản / Hạn mức SL / ngân sách / Ngừng / Thử tính** ở đầu màn chi tiết như ở danh sách; **← Danh sách** quay lại.
Bản nháp / chờ duyệt / bị từ chối: chọn mục tương ứng ở ô **Trạng thái** cột trái thẻ CTKM → bảng nháp với nút Sửa nháp, Gửi duyệt, Duyệt, Từ chối, Nhật ký như thẻ *Nháp / chờ duyệt* cũ.
