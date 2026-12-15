# 55 — Biểu đồ bán hàng (BH29) · "Tốc độ bán hàng toàn hệ thống"

<!-- [2026-12-14 02:00 PM Nguyễn Văn Thủy] UXMH — mô tả nghiệp vụ màn BH29 cho người kiểm thử: số lấy từ đâu, tính thế nào, bấm gì ra gì, kiểm ra sao (đóng góp) -->

> Viết cho người kiểm thử. Đọc xong biết: màn này để làm gì, số lấy từ đâu, tính thế nào, và kiểm từng ô ra sao.

## 1. Màn này để làm gì

Thế Giới Sữa có khoảng **650 cửa hàng**, chia theo cơ cấu nhiều cấp:

```
Công ty tổng
 └─ Miền (Bắc, Nam…)
     └─ Chi nhánh / Kho tổng vùng
         └─ Tỉnh
             └─ Cửa hàng
```

Ban giám đốc và quản lý vùng mở màn này để trả lời nhanh:

- Hàng **bán nhanh hay chậm** (mỗi ngày bán bao nhiêu tiền, bao nhiêu sản phẩm)?
- So với **kỳ trước** thì tăng hay giảm?
- **Cửa hàng nào, nhãn hàng nào, vùng nào** bán tốt, cái nào đang chậm?
- Hàng trong kho **quay vòng** có nhanh không, có bị **tồn đọng** không?

Đường vào: **Bán hàng → Báo cáo → Biểu đồ bán hàng (BH29)**.

## 2. Số liệu lấy từ đâu

- **Lấy từ các phiếu bán hàng đã ghi sổ**: bán ở máy POS cửa hàng và bán hàng BH10.
- **Trả lại hàng bán (BH11) bị trừ đi.** Ví dụ: bán 10 hộp, khách trả 2 hộp thì tính 8 hộp.
- **Không tính phiếu điều chỉnh xuất kho.** Đó là phiếu kế toán chỉnh số, không phải bán thật.
- **Doanh thu** = tiền hàng **sau chiết khấu, chưa thuế**, đã trừ hàng trả lại.
- **Giá vốn** = giá vốn ghi trên phiếu bán.
  - Phiếu không có giá vốn thì lấy giá vốn bình quân của tháng gần nhất.
  - Tháng chưa tính giá vốn thì lấy giá nhập gần nhất.
  - Vì vậy lãi gộp ở đây là số **xem xu hướng**. Số khớp từng đồng xem ở báo cáo **BH04**.
- **Ngày tính** là ngày trên phiếu bán. Khi chọn "Hôm nay", biểu đồ chia theo **giờ ghi sổ** phiếu.

## 3. Thanh trên cùng: chọn kỳ xem

| Nút | Kỳ này | Kỳ trước (để so) |
|---|---|---|
| Hôm nay | hôm nay | hôm qua |
| 7 ngày | 7 ngày gần nhất, tính cả hôm nay | 7 ngày liền trước đó |
| 28 ngày | 28 ngày gần nhất | 28 ngày liền trước đó |
| Quý này | từ ngày đầu quý đến hôm nay | cùng số ngày, liền trước đó |
| Năm nay | từ 01/01 đến hôm nay | cùng số ngày, liền trước đó |

Ví dụ: hôm nay là 14/12, chọn **7 ngày**:
- kỳ này là 08/12 – 14/12;
- kỳ trước là 01/12 – 07/12.

Ô **"Tóm tắt kỳ"** ghi rõ khoảng ngày đang xem.

Một số ô so với **cùng kỳ năm trước** (YoY). Ví dụ: 08/12–14/12/2026 so với 08/12–14/12/2025.

## 4. Bộ lọc

Lọc theo cơ cấu, chọn từ trên xuống:

> Đơn vị · Công ty · Chi nhánh · Miền · Kho tổng vùng · Tỉnh · Cửa hàng

Lọc theo hàng:

> Nhãn hàng · Nhóm hàng

- **Chưa chọn gì** = toàn hệ thống. Dòng "Đang áp dụng" ghi rõ "hiển thị toàn hệ thống".
- **Chọn một cấp** thì gồm luôn mọi cấp con cháu bên dưới.
  - Chọn Miền Bắc → mọi chi nhánh, tỉnh, cửa hàng của Miền Bắc.
  - Chọn Nhóm hàng "Sữa bột" → gồm cả các nhóm con của nó.
- Đổi bộ lọc thì **mọi ô trên màn tính lại** theo phạm vi mới.

## 5. Các ô trên màn và cách tính

### 5.1 Năm thẻ số đầu trang

| Thẻ | Cách tính | So sánh (mũi tên xanh / đỏ) |
|---|---|---|
| **Doanh thu / ngày** | Doanh thu kỳ ÷ số ngày của kỳ | % tăng / giảm doanh thu so với kỳ trước |
| **SP bán / ngày** | Số lượng bán (đã trừ trả lại) ÷ số ngày | % so với kỳ trước |
| **Vòng quay tồn kho** | (Giá vốn kỳ ÷ số ngày × 365) ÷ giá trị tồn kho cuối kỳ, đơn vị "lần / năm" | chênh lệch số lần so với kỳ trước |
| **Ngày tồn kho TB** | 365 ÷ vòng quay. Hàng nằm kho trung bình bao nhiêu ngày mới bán hết | chênh lệch số ngày |
| **Giá trị TB / đơn (AOV)** | Tiền hàng bán (chưa thuế) ÷ số đơn bán | % so với kỳ trước |

Ví dụ tính tay (kỳ 7 ngày):
- doanh thu 2.919.000đ → Doanh thu / ngày = 2.919.000 ÷ 7 = **417.000đ** (màn ghi "₫ 417K");
- bán 9 sản phẩm → SP / ngày = 9 ÷ 7 = **1,3**.

Các trường hợp đặc biệt:
- **Không có tồn kho** thì vòng quay không tính được, Ngày tồn hiện trống.
- **Tồn rất nhiều mà bán rất ít** thì vòng quay gần 0, Ngày tồn hiện **"> 999 ngày"**. Dữ liệu thử thường rơi vào trường hợp này.
- **Kỳ trước không có số** thì không hiện % so sánh. Rê chuột vào thẻ sẽ thấy "Kỳ so sánh không có số".

### 5.2 Xu hướng tốc độ bán (biểu đồ đường)

Biểu đồ có ba đường:
- **Kỳ này** (đậm): số sản phẩm bán của từng mốc.
- **Kỳ trước** (nét mảnh): cùng vị trí ngày của kỳ trước. Ví dụ ngày thứ 1 của kỳ này đặt cạnh ngày thứ 1 của kỳ trước.
- **Mục tiêu** (chấm): xem mục 6.

Mỗi mốc là:
- **Hôm nay**: một giờ, từ 6h đến 22h. Có đơn ngoài khung giờ này thì trục tự nới ra.
- **7 ngày, 28 ngày**: một ngày.
- **Quý, năm** (dài hơn 62 ngày): **gom theo tuần**, để đường không quá dày.

Rê chuột vào một ngày: hộp nhỏ hiện "Kỳ này / Kỳ trước / Mục tiêu" của ngày đó.
Nhãn "Cao nhất dd/mm" đánh dấu mốc bán nhiều nhất trong kỳ.

### 5.3 Tóm tắt kỳ (cột phải)

- **Tổng doanh thu**: doanh thu cả kỳ, % so với kỳ trước, thanh tiến độ so với kế hoạch.
- **Lợi nhuận gộp** = Doanh thu − Giá vốn.
  - **Biên LN** = Lợi nhuận gộp ÷ Doanh thu × 100.
  - Nhãn đỏ/xanh "± x điểm biên" là biên kỳ này trừ biên kỳ trước, tính bằng điểm phần trăm.
- **Cơ cấu doanh thu**: thanh chia hai phần, tỷ lệ Lợi nhuận và tỷ lệ Giá vốn trên doanh thu. Hai phần cộng lại 100%.

### 5.4 Xếp hạng cửa hàng

- Chọn chỉ số xếp hạng: **Doanh thu**, **Số SP** hoặc **Lãi gộp**. Số hiện là giá trị **mỗi ngày**.
- Có trên 6 cửa hàng thì hiện **4 cửa hàng cao nhất** và **2 cửa hàng chậm nhất** (dòng nền vàng). Có 6 cửa hàng trở xuống thì hiện hết.
- Cột **% kế hoạch** = kết quả kỳ này ÷ (kết quả kỳ trước × 1,08). Đây là số tạm, có nhãn "mẫu".
- Cột **YoY** = so với cùng kỳ năm trước của chính cửa hàng đó.

### 5.5 Nhãn hàng

- Xếp theo doanh thu, hiện **6 nhãn lớn nhất**. Các nhãn còn lại gộp thành một dòng "Khác".
- Mỗi dòng gồm:
  - **số mã hàng** của nhãn;
  - **SP / ngày**;
  - **tỷ trọng doanh thu**: các dòng cộng lại 100%;
  - **YoY**.
- Mặt hàng chưa gán nhãn gom vào dòng **"Chưa gán nhãn"**.

### 5.6 Luân chuyển hàng

- Chọn xem theo **Nhóm hàng** (cấp 1 của cây nhóm), **Nhãn hàng** hoặc **Cửa hàng**.
- Mỗi ô ghi vòng quay / năm, số ngày tồn, giá trị tồn và số mã. Ô được xếp loại như sau:

| Vòng quay / năm | Xếp loại | Mức |
|---|---|---|
| từ 8 trở lên | Luân chuyển nhanh | Tốt |
| 5 đến dưới 8 | Luân chuyển ổn | Bình thường |
| 3 đến dưới 5 | Luân chuyển chậm | Theo dõi |
| 1 đến dưới 3 | Luân chuyển chậm | Nguy cấp |
| dưới 1 | Hàng tồn đọng | Tồn đọng |

- Hiện tối đa **6 ô, trải đều từ nhanh nhất đến chậm nhất**, để thấy cả đầu tốt lẫn đầu xấu.
- Chỉ tính đối tượng **đang có tồn kho**.

### 5.7 Kênh bán

- Dòng **Cửa hàng (Offline)** là số **thật**.
- Các dòng **Website, Shopee + TikTok, B2B / Dự án** là số **mẫu** (xem mục 6).

### 5.8 Hoàn thành đơn hàng

| Chỉ số | Thật / mẫu | Cách tính |
|---|---|---|
| Tỷ lệ trả hàng | **thật** | Tiền hàng trả lại ÷ tiền hàng bán × 100; chênh lệch so với kỳ trước |
| Khách quay lại | **thật** | Số khách mua từ 2 đơn trở lên trong kỳ ÷ tổng số khách có mua × 100 (chỉ đếm đơn có ghi khách hàng) |
| Giao đúng hạn (OTD), Chu kỳ bán, NPS | **mẫu** | Chưa có nguồn dữ liệu |

### 5.9 Top vùng địa lý

- Chưa lọc gì: hiện **4 Miền** có doanh thu cao nhất, kèm số cửa hàng và YoY.
- Đã lọc xuống một cấp (ví dụ một Miền): ô này lấy **cấp ngay bên dưới** (các chi nhánh của Miền đó). Tiêu đề đổi theo, ví dụ "Top chi nhánh".

## 6. Số "mẫu" là gì (quan trọng khi kiểm)

Phần mềm **chưa có nguồn** cho một số số liệu sau:
- kế hoạch / mục tiêu bán;
- kênh online;
- giao hàng đúng hạn, chu kỳ bán, NPS.

Các ô này hiện **số tạm**, và **luôn có nhãn nhỏ "mẫu"** bên cạnh:

- **Mục tiêu / kế hoạch** = số kỳ trước × 1,08 (tăng 8%). Kỳ trước bằng 0 thì lấy kỳ này × 1,05.
- **Kênh online** = tính theo tỷ lệ cố định so với kênh cửa hàng.
- **OTD, chu kỳ bán, NPS** = số giả. Cùng phạm vi lọc và cùng kỳ thì luôn ra cùng một số, tải lại trang không đổi.

→ Người kiểm thử **không báo lỗi số mẫu sai**. Chỉ kiểm **ô nào có số mẫu thì phải có nhãn "mẫu"**.

## 7. Kịch bản kiểm thử gợi ý

| # | Làm gì | Mong đợi |
|---|---|---|
| 1 | Mở BH29, không lọc, chọn **7 ngày** | Tóm tắt kỳ ghi đúng 7 ngày gần nhất, tính cả hôm nay |
| 2 | Lập 1 phiếu bán ở một cửa hàng hôm nay: 2 hộp, 200.000đ chưa thuế. Ghi sổ. Bấm **Hôm nay** | Doanh thu / ngày tăng 200.000; SP / ngày tăng 2; biểu đồ giờ có điểm đúng giờ ghi sổ |
| 3 | Trả lại 1 hộp của phiếu trên (BH11), ghi sổ | Doanh thu giảm 100.000; SP giảm 1; **Tỷ lệ trả hàng** tăng |
| 4 | Lập phiếu nhưng **chưa ghi sổ** (nháp) | Màn **không đổi** |
| 5 | Lọc **Cửa hàng** = cửa hàng ở bước 2 | Mọi ô chỉ còn số của cửa hàng đó; Xếp hạng chỉ còn 1 dòng |
| 6 | Lọc **Miền** | Top vùng đổi sang cấp dưới của Miền (chi nhánh), tiêu đề đổi theo |
| 7 | Lọc **Nhãn hàng** = nhãn của mặt hàng ở bước 2 | Số chỉ gồm hàng của nhãn đó |
| 8 | Chọn **Quý này** / **Năm nay** | Biểu đồ gom theo tuần khi kỳ dài hơn 62 ngày |
| 9 | Đổi chỉ số Xếp hạng cửa hàng: Doanh thu → Số SP → Lãi gộp | Thứ hạng đổi theo chỉ số |
| 10 | Kiểm các ô kế hoạch, mục tiêu, kênh online, OTD, chu kỳ, NPS | Đều có nhãn **"mẫu"** |
| 11 | Tính tay: tổng doanh thu kỳ ÷ số ngày | Bằng thẻ Doanh thu / ngày (làm tròn) |
| 12 | Tính tay: Lợi nhuận gộp ÷ Doanh thu | Bằng Biên LN; hai phần thanh Cơ cấu cộng lại 100% |

## 8. Lưu ý

- Màn **chỉ xem**, không sửa được số liệu. Muốn số đổi thì lập / ghi sổ / trả lại phiếu bán.
- Lãi gộp, giá vốn ở đây là **số xem xu hướng**. Đối chiếu từng đồng thì dùng **BH04**.
- Mặt hàng đổi mã (mã cha – con) vẫn được gom về **mã hiện hành** khi tính theo nhãn / nhóm.
