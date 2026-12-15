# NT-BH-085 · BH18 thẻ Kiểm soát (đợt B kiểm soát CTKM): xem nhanh chương trình khuyến mại, cảnh báo hạn mức / hết hạn, đơn bán lệch chương trình, chiết khấu tay, tặng quà ít hơn mức chương trình
<!-- [2026-12-04 10:42 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: tạo phiếu, Đã chốt (Hoàng 04/12): thẻ Kiểm soát chỉ đọc; ngân sách dời đợt D; không tính lại quà, máy bán gửi số quà được hưởng; ngưỡng hạn mức 80 %; sắp hết hạn mặc định 3 ngày có cài đặt; quyền riêng gán theo role; kỳ mặc định tháng này (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`) + máy bán POS React (`tgs_pos`, PR riêng) |
| Mục được giao | Đợt B của kế hoạch kiểm soát / cảnh báo CTKM (yêu cầu công ty "Báo cáo kiểm soát cảnh báo CTKM"; đối chiếu ở `docs123/ctkm-doi-chieu-yeu-cau.html`). Đợt A: [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md). Đợt C (quà / CK thủ công có quyền + lý do), D (ngân sách + hạn mức SL theo shop), E (xử lý cảnh báo + tắt plugin WP) làm ở phiếu sau |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 04/12/2026 (§2) |
| Liên quan | [NT-BH-016](NT-BH-016-khuyen-mai.md), [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md), [NT-BH-077](NT-BH-077-ban-khi-mat-mang.md), [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ; thêm một action đọc, một quyền, một cài đặt; máy bán gửi thêm một trường mô tả (không đổi tiền, không đổi khuyến mại) |

## 1. Hiện trạng

- BH18 có 7 thẻ (NT-BH-084). Thẻ "Báo cáo khuyến mại" và "Báo cáo hạn mức" cho số theo chương trình × cửa hàng, nhưng không có chỗ nào **gom cảnh báo**: chương trình sắp hết hạn, hạn mức lượt sắp hết, đơn bán lệch phạm vi chương trình, chiết khấu nhập tay.
- Plugin website `tgs_selling_policy` có dashboard + 12 kiểm tra, nhưng không còn bao trọn đơn máy bán React (sẽ tắt ở đợt E).
- Máy bán cho thu ngân **hạ** số quà của chương trình (quầy thiếu hàng lành), không nâng được. Đơn gửi lên chỉ có số quà thực tặng; hạ về 0 thì không có dòng quà — kế toán không biết đơn đã tặng thiếu.
- Nút "Thêm quà ghi log kế toán" ở máy bán React chưa dùng được (đợt C). Chiết khấu nhập tay ở dòng hàng (`manualDiscount`) đã có.

## 2. Cách làm (Hoàng chốt 04/12)

| # | Việc | Chốt |
|---|---|---|
| K1 | Thẻ | Thẻ **Kiểm soát** trong BH18, đặt sau 3 thẻ khai báo, trước các thẻ báo cáo (C2 của NT-BH-084). Chỉ đọc — đánh dấu "đã xử lý" làm ở đợt E |
| K2 | Tổng quan | Số chương trình: đang chạy · chưa phát sinh đơn trong kỳ · sắp hết hạn · đã hết hạn trong kỳ. Số đơn có áp, doanh thu đơn có áp, tiền giảm, số quà, số dòng chiết khấu tay, số đơn tặng thiếu quà, số đơn mất mạng lệch khuyến mại (NT-BH-077). **Không có giá vốn** |
| K3 | Ngân sách | **Không làm ở đợt B** — dời sang đợt D cùng ô ngân sách |
| K4 | Hạn mức lượt | Báo **Sắp hết** khi đã dùng ≥ **80 %** hạn mức (theo cửa hàng), **Đã hết** khi 100 %. Ví dụ 100 suất ở 00001Plus, đã dùng 82 → Sắp hết |
| K5 | Sắp hết hạn | Chương trình còn ≤ **N ngày** đến ngày kết thúc → "Sắp hết hạn". N là **cài đặt** `bizcity.pos.promo_expiry_days`, mặc định **3**, sửa ngay trên thẻ (người có quyền sửa cài đặt) |
| K6 | Đơn lệch chương trình (hậu kiểm, không tính lại) | Trên từng dòng có chương trình, so với bản chương trình đúng ngày bán: **cửa hàng ngoài phạm vi** · **mã hàng ngoài phạm vi** · **ngày bán ngoài thời gian chương trình** · **chồng chương trình khi có chương trình "áp riêng"** (cả hai cho áp đồng thời → hợp lệ). Không gọi Core tính lại quà |
| K7 | Tặng thiếu quà | Máy bán gửi kèm **số quà chương trình cho** cạnh số thực tặng (kể cả hạ về 0). Thẻ báo đơn tặng ít hơn: "CT cho 10, tặng 8, thiếu 2". Chỉ đúng cho đơn từ khi máy bán cập nhật. Lý do hạ quà làm ở **đợt C** |
| K8 | Chiết khấu tay | Danh sách dòng có chiết khấu nhập tay: đơn, cửa hàng, thu ngân, mã hàng, SL, tiền giảm, giờ |
| K9 | Bấm số | Bấm số / dòng cảnh báo → danh sách đơn → mở chi tiết đơn như BH13 |
| K10 | Quyền | Quyền mới **`pos:promo-control`** "Xem kiểm soát chương trình khuyến mại (BH18 thẻ Kiểm soát)", mặc định owner, kế toán trưởng, kế toán; gán thêm cho role khác ở màn phân quyền. Người có quyền nhưng bị giới hạn cửa hàng (nhân viên POS theo vé, NT-BH-055) chỉ thấy cửa hàng mình. Thu ngân mặc định không có |
| K11 | Kỳ | Mặc định **tháng này** (đầu tháng → hôm nay), đổi được; tối đa 92 ngày như các báo cáo máy bán khác |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Mở BH18 bằng người có `pos:promo-control` | Có thẻ Kiểm soát sau Nháp / chờ duyệt; kỳ mặc định đầu tháng → hôm nay |
| Người không có `pos:promo-control` | Không thấy thẻ Kiểm soát |
| Chương trình 100 suất ở CN01, bán 80 đơn có áp | Dòng "Sắp hết" 80 / 100 ở CN01; bán thêm 20 → "Đã hết" |
| Chương trình kết thúc sau 2 ngày (cài đặt 3) | Có trong "Sắp hết hạn"; đổi cài đặt về 1 → không còn |
| Đơn có dòng giảm theo chương trình chỉ cho CN02 nhưng bán ở CN01 | Cảnh báo "Cửa hàng ngoài phạm vi" kèm mã đơn |
| Đơn có hai chương trình trên một mã, một chương trình "áp riêng" | Cảnh báo "Chồng chương trình áp riêng"; cả hai cho áp đồng thời → không cảnh báo |
| Máy bán: chương trình cho 10 quà, thu ngân hạ còn 8 (hoặc 0) rồi bán | Thẻ báo "CT cho 10, tặng 8 (0), thiếu 2 (10)" |
| Đơn có chiết khấu nhập tay 20.000đ | Có trong danh sách chiết khấu tay, đúng thu ngân / mã hàng / tiền |
| Nhân viên shop CN01 (vé POS, đã gán quyền) | Chỉ thấy số của CN01 |
| Bất kỳ ai | Thẻ không có cột / số giá vốn |

Test tự động (thêm ở PR mã): hàm hậu kiểm thuần (phạm vi cửa hàng, mã hàng, ngày, chồng áp riêng, tặng thiếu, ngưỡng 80 %, sắp hết hạn theo cài đặt); action theo quyền + giới hạn cửa hàng; thẻ hiện theo quyền.
