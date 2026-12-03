# NT-BH-084 · BH18 gom mọi màn chính sách khuyến mại thành các thẻ (đợt A kiểm soát CTKM): thêm thẻ Chi phí KM (BH24) và Quyết toán quà (BH25)
<!-- [2026-12-03 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: tạo phiếu, Đã chốt (Hoàng 03/12): mọi màn liên quan chính sách nằm trong BH18; BH24 / BH25 thành thẻ của BH18, menu cũ giữ và mở đúng thẻ; thẻ khai báo trước, báo cáo sau (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại, BH24 Chi phí khuyến mại, BH25 Quyết toán quà (module `pos`) |
| Mục được giao | Đợt A của kế hoạch kiểm soát / cảnh báo CTKM (yêu cầu công ty "Báo cáo kiểm soát cảnh báo CTKM"): gom màn; đợt B (thẻ Kiểm soát), C (quà / CK thủ công có quyền + lý do), D (ngân sách + hạn mức theo shop), E (xử lý cảnh báo) làm ở phiếu sau |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 03/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 03/12/2026 (§2) |
| Liên quan | [NT-BH-016](NT-BH-016-khuyen-mai.md), [NT-BH-068](NT-BH-068-chi-phi-khuyen-mai-theo-chuong-trinh.md), [NT-BH-069](NT-BH-069-quyet-toan-qua-theo-khach.md) |
| Trụ cột / tiêu chí | không đổi mức trụ cột; chỉ giao diện, không đổi API / số liệu / quyền |

## 1. Hiện trạng

- BH18 có 5 thẻ: Khuyến mại · Nháp / chờ duyệt · Có hạn mức · Báo cáo hạn mức · Báo cáo khuyến mại.
- Chi phí khuyến mại (BH24) và Quyết toán quà (BH25) là hai màn riêng ở menu, dù cùng nói về chương trình khuyến mại → người dùng phải đi nhiều màn.
- Thanh nút Thêm / Sửa / Nhân bản / Ngừng / Thử tính hiện ở mọi thẻ, kể cả thẻ báo cáo.

## 2. Cách làm (Hoàng chốt 03/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | Mọi màn chính sách khuyến mại ở BH18 | BH24, BH25 thành **thẻ của BH18** (nội dung, cột, lọc, Xuất Excel như cũ). BH19 Điểm, BH21 Voucher giữ màn riêng |
| C2 | Thứ tự thẻ | **Khai báo trước, báo cáo sau**: Khuyến mại · Có hạn mức · Nháp / chờ duyệt · (Kiểm soát — đợt B) · Báo cáo khuyến mại · Báo cáo hạn mức · Chi phí KM · Quyết toán quà |
| C3 | Thanh nút | Thêm / Sửa / Nhân bản / Ngừng / Thử tính chỉ hiện ở 3 thẻ khai báo |
| C4 | Menu BH24 / BH25 | **Giữ** hai dòng menu; bấm thì mở BH18 đúng thẻ. Đường dẫn cũ (link đã lưu, link trong BH16) mở BH18 đúng thẻ |
| C5 | Quyền | Không đổi: thẻ khai báo / báo cáo khuyến mại theo quyền BH18 như cũ; thẻ Chi phí KM, Quyết toán quà theo quyền báo cáo máy bán như BH24 / BH25 cũ. Người chỉ có một trong hai quyền vẫn vào được BH18 và chỉ thấy thẻ mình có quyền |
| C6 | Địa chỉ thẻ | Thẻ đang mở ghi trên địa chỉ (`?the=`) — chép link gửi người khác mở đúng thẻ |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Mở BH18 | 7 thẻ đúng thứ tự C2; thẻ Khuyến mại mở sẵn |
| Bấm thẻ Chi phí KM / Quyết toán quà | Nội dung như BH24 / BH25 cũ (lọc, bảng, bấm xem chi tiết, Xuất Excel); không có thanh Thêm / Sửa |
| Bấm menu BH24 hoặc BH25 | Mở BH18 ở thẻ tương ứng |
| Mở link cũ /app/pos/chi-phi-km | Vào BH18 thẻ Chi phí KM |
| Người chỉ có quyền báo cáo máy bán | Vào BH18 chỉ thấy thẻ Chi phí KM, Quyết toán quà |
| Người chỉ có quyền khuyến mại | Không thấy hai thẻ đó |

Test tự động (thêm ở PR mã): danh sách thẻ theo quyền, thẻ mở từ địa chỉ.
