# NT-BH-099 · BH18 còn 3 thẻ: Tổng quan · CTKM · Báo cáo; hạn mức là cài đặt thêm của mọi chương trình (thôi tạo mới chương trình có hạn mức riêng)
<!-- [2026-12-07 11:32 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: tạo phiếu, Đã chốt 07/12: 3 thẻ (Tổng quan thay Kiểm soát, CTKM gồm nháp / chờ duyệt, Báo cáo chọn báo cáo); hạn mức là cài đặt thêm cho mọi loại chương trình, thôi tạo mới loại BH12; kiểm tra và báo cáo mới của file kế toán làm ở phiếu sau (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`, giao diện) |
| Bộ phận yêu cầu | Bán hàng + Kế toán (file kế toán "Báo cáo kiểm soát cảnh báo CTKM": DASHBOARD, 06_CANH_BAO, 05_BAO_CAO_*) |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Đã chốt** 07/12/2026 (§2) — chờ code |
| Liên quan | [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md) (gom 8 thẻ), [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) (hạn mức SL / ngân sách của chương trình), [NT-BH-097](NT-BH-097-bh18-giao-dien-thong-nhat-hai-cot.md) (khung hai cột), [NT-BH-098](NT-BH-098-ngay-thang-nam-trong-bang.md) (ngày) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / API / máy bán; chỉ giao diện BH18 |

## 1. Hiện trạng

- BH18 có **8 thẻ**: Khuyến mại, Có hạn mức, Nháp / chờ duyệt, Kiểm soát, Báo cáo khuyến mại, Báo cáo hạn mức, Chi phí KM, Quyết toán quà — báo cáo tách nhiều thẻ, khó thao tác.
- Thẻ **Có hạn mức** có hai bảng:
  - bảng trên: thống kê hạn mức SL quà / SL hàng được giảm / ngân sách đặt trên từng chương trình (NT-BH-088) — chỉ để xem;
  - bảng dưới: chương trình **khai riêng** kiểu màn BH12 cũ ("Tặng hàng có hạn mức cửa hàng", "Giảm giá có hạn mức cửa hàng"), form riêng.
- Hạn mức đã là **cài đặt thêm của mọi chương trình**: nút *Hạn mức SL / ngân sách* (tổng, mỗi cửa hàng, riêng cửa hàng; ngân sách) và *Hạn mức lượt theo cửa hàng* ở nháp — không cần một loại chương trình riêng.

## 2. Cách làm (chốt 07/12)

| # | Việc | Chốt |
|---|---|---|
| B1 | Ba thẻ | BH18 còn **3 thẻ**: **Tổng quan** · **CTKM** · **Báo cáo**. Địa chỉ cũ (`?the=km`, `han-muc`, `nhap`, `kiem-soat`, `bao-cao-km`, `bao-cao`, đường BH24 `/app/pos/chi-phi-km`, BH25 `/app/pos/quyet-toan-qua`, BH12 cũ) tự mở đúng thẻ mới / báo cáo tương ứng. Quyền xem từng phần giữ nguyên (C5 NT-BH-084) |
| B2 | Thẻ Tổng quan | Thay thẻ Kiểm soát, theo DASHBOARD + 06_CANH_BAO của file kế toán, **chỉ dùng số phần mềm đã tính**: cột trái bộ lọc (Chi nhánh, Kỳ) + 4 số theo kỳ (Đơn có áp, Doanh thu đơn có áp, Tiền giảm, Số quà); bên phải khối số cảnh báo (số đỏ / cam: CT đang chạy chưa có đơn, sắp hết hạn, hết hạn trong kỳ, lệch phạm vi CT — sai shop / mã hàng / ngoài thời gian, tặng thiếu quà, chiết khấu tay, quà tay, hạn mức / ngân sách sắp hết / vượt, đơn mất mạng lệch KM) — **bấm một số → bảng phiếu / chương trình tương ứng** ngay dưới; bảng **Cảnh báo cần xử lý** (Mức độ, Loại, Mã CTKM, Shop, Mã hàng, Số phiếu, Chi tiết) với xử lý / xử lý nhiều như NT-BH-092. Quyền như thẻ Kiểm soát (`pos:promo-control`) |
| B3 | Thẻ CTKM | Danh sách như thẻ Khuyến mại hiện nay (khung hai cột, lọc Chi nhánh / Kỳ, số trạng thái). **Trạng thái thêm Nháp, Chờ duyệt, Bị từ chối** (gộp thẻ Nháp / chờ duyệt); tên thẻ kèm số chờ duyệt, vd "CTKM (2 chờ duyệt)". Bấm một dòng mở **đủ khai báo** ở chế độ xem: thông tin chung (mã, tên, loại, thời gian, ghi chú), phạm vi cửa hàng, phạm vi hàng / quà / điều kiện, hạn mức + ngân sách, lịch sử lập / gửi / duyệt / sửa, đơn đã áp — bấm **Sửa** mới sửa; Duyệt / Từ chối / Gửi duyệt trong chi tiết theo quyền |
| B4 | Hạn mức = cài đặt thêm | Hạn mức SL quà / SL hàng được giảm / ngân sách / lượt theo cửa hàng khai **trong form của mọi loại chương trình** (khung Hạn mức đã có) và nút *Hạn mức SL / ngân sách*. **Thôi tạo mới** chương trình có hạn mức riêng (loại BH12): bỏ "Thêm chương trình có hạn mức"; chương trình loại đó đang có vẫn hiện trong danh sách CTKM (cột Loại "Có hạn mức cửa hàng (cũ)") để xem / sửa hạn mức / ngừng tới khi hết; máy bán không đổi |
| B5 | Thẻ Báo cáo | Cột trái: ô chọn **Báo cáo** + bộ lọc đổi theo báo cáo + số tổng của báo cáo; bên phải bảng. Gồm 4 báo cáo đã có: **Theo chương trình × cửa hàng** (Báo cáo khuyến mại), **Theo hạn mức** (Báo cáo hạn mức + thống kê hạn mức SL / ngân sách của chương trình — bảng trên thẻ Có hạn mức cũ), **Chi phí khuyến mại**, **Quyết toán quà** (hai báo cáo sau chỉ hiện với người có `pos:report`). Số liệu, cột, Excel không đổi |
| B6 | Phiếu sau | Kiểm tra mới của file kế toán (tặng quà vượt tỷ lệ, một mã hàng áp nhiều CTKM, dòng giá 0 cần kiểm tra, sửa sau khi duyệt, CTKM chưa phát sinh) và 3 báo cáo mới (Theo giai đoạn — từng phiếu có KM + kết luận / cảnh báo, Theo mã hàng, Theo shop / chi nhánh) làm ở **NT-BH-100**, đổ vào Tổng quan / Báo cáo |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 Mở BH18 với quyền đủ | 3 thẻ Tổng quan · CTKM · Báo cáo |
| 3.2 Mở địa chỉ cũ `?the=kiem-soat`, `?the=nhap`, `?the=bao-cao`, `/app/pos/chi-phi-km` | Mở Tổng quan / CTKM lọc Chờ duyệt / Báo cáo "Theo hạn mức" / Báo cáo "Chi phí khuyến mại" |
| 3.3 Tổng quan, kỳ đầu tháng → hôm nay | 4 số theo kỳ + khối số cảnh báo; bấm "Lệch phạm vi CT (3)" → bảng 3 dòng phiếu; bảng Cảnh báo cần xử lý xử lý được như NT-BH-092 |
| 3.4 CTKM, lọc Chờ duyệt | Chỉ bản chờ duyệt; tên thẻ "CTKM (n chờ duyệt)"; mở một bản → xem đủ khai báo, Duyệt / Từ chối theo quyền |
| 3.5 CTKM, bấm một chương trình đang chạy | Chế độ xem đủ: thông tin chung, phạm vi cửa hàng, phạm vi hàng / quà, hạn mức + ngân sách, lịch sử, đơn đã áp; Sửa mới sửa |
| 3.6 + Thêm | Chỉ form chương trình (8 loại); không còn "Thêm chương trình có hạn mức"; khung Hạn mức có trong form mọi loại |
| 3.7 Chương trình loại BH12 đang có | Hiện ở CTKM, Loại "Có hạn mức cửa hàng (cũ)"; mở xem, sửa hạn mức, ngừng được |
| 3.8 Báo cáo → chọn lần lượt 4 báo cáo | Bộ lọc + số tổng đổi theo báo cáo; số liệu khớp thẻ cũ cùng bộ lọc |
| 3.9 Người không có `pos:report` | Ô chọn báo cáo không có Chi phí khuyến mại, Quyết toán quà |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Người chỉ có quyền xem danh mục (không có `pos:promo-control`) | Không thấy thẻ Tổng quan; vào thẳng CTKM |
| 2 | Người chỉ có `pos:report` | Chỉ thấy Báo cáo (Chi phí khuyến mại, Quyết toán quà) |
| 3 | Bookmark `?the=han-muc` | Mở CTKM lọc loại "Có hạn mức cửa hàng (cũ)" |
| 4 | Không có chương trình chờ duyệt | Tên thẻ chỉ "CTKM" |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | |
| Bản code (commit) | |
| Test tự động | đề xuất: modules/pos/test/nt-bh-099-bh18-ba-the.test.ts (thẻ theo quyền, địa chỉ cũ → thẻ mới, danh sách báo cáo theo quyền, trạng thái nháp trong CTKM) |
| Tiêu chí lên mức | không đổi mức (chỉ giao diện) |

## 6. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 7. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt B1–B6 |
