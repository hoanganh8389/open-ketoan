# NT-BH-099 · BH18 còn 3 thẻ: Tổng quan · CTKM · Báo cáo; hạn mức là cài đặt thêm của mọi chương trình (thôi tạo mới chương trình có hạn mức riêng)
<!-- [2026-12-07 11:32 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: tạo phiếu, Đã chốt 07/12: 3 thẻ (Tổng quan thay Kiểm soát, CTKM gồm nháp / chờ duyệt, Báo cáo chọn báo cáo); hạn mức là cài đặt thêm cho mọi loại chương trình, thôi tạo mới loại BH12; kiểm tra và báo cáo mới của file kế toán làm ở phiếu sau (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`, giao diện) |
| Bộ phận yêu cầu | Bán hàng + Kế toán (file kế toán "Báo cáo kiểm soát cảnh báo CTKM": DASHBOARD, 06_CANH_BAO, 05_BAO_CAO_*) |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 (§2, B7, B8 chốt 07/12 sau góp ý thử máy local), code + test xong 07/12/2026 (§5) |
| Liên quan | [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md) (gom 8 thẻ), [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) (hạn mức SL / ngân sách của chương trình), [NT-BH-097](NT-BH-097-bh18-giao-dien-thong-nhat-hai-cot.md) (khung hai cột), [NT-BH-098](NT-BH-098-ngay-thang-nam-trong-bang.md) (ngày) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / API / máy bán; chỉ giao diện BH18 |

## 1. Hiện trạng

- BH18 có **8 thẻ**: Khuyến mại, Có hạn mức, Nháp / chờ duyệt, Kiểm soát, Báo cáo khuyến mại, Báo cáo hạn mức, Chi phí KM, Quyết toán quà — báo cáo tách nhiều thẻ, khó thao tác.
- Thẻ **Có hạn mức** có hai bảng:
  - bảng trên: thống kê hạn mức SL quà / SL hàng được giảm / ngân sách đặt trên từng chương trình (NT-BH-088) — chỉ để xem;
  - bảng dưới: chương trình **khai riêng** kiểu màn BH12 cũ ("Tặng hàng có hạn mức cửa hàng", "Giảm giá có hạn mức cửa hàng"), form riêng.
- Hạn mức đã là **cài đặt thêm của mọi chương trình**: nút *Hạn mức SL / ngân sách* (tổng, mỗi cửa hàng, riêng cửa hàng; ngân sách) và *Hạn mức lượt theo cửa hàng* ở nháp — không cần một loại chương trình riêng.

## 2. Cách làm (chốt 07/12)
<!-- [2026-12-07 01:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: góp ý thử máy local — một ô chọn cột trái, bỏ bộ lọc cột trái, thanh ngang Tìm kiếm · In · Tất cả bộ lọc (đóng góp) -->
<!-- [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: góp ý thử máy local lần 2 — cột trái như DM10, bấm đúp Tổng quan mở CTKM, giữ trạng thái từng thẻ, Kỳ + Chi nhánh ở cột trái (đóng góp) -->

| # | Việc | Chốt |
|---|---|---|
| B1 | Ba thẻ | BH18 còn **3 thẻ**: **Tổng quan** · **CTKM** · **Báo cáo**. Địa chỉ cũ (`?the=km`, `han-muc`, `nhap`, `kiem-soat`, `bao-cao-km`, `bao-cao`, đường BH24 `/app/pos/chi-phi-km`, BH25 `/app/pos/quyet-toan-qua`, BH12 cũ) tự mở đúng thẻ mới / báo cáo tương ứng. Quyền xem từng phần giữ nguyên (C5 NT-BH-084) |
| B2 | Thẻ Tổng quan | Thay thẻ Kiểm soát, theo DASHBOARD + 06_CANH_BAO của file kế toán, **chỉ dùng số phần mềm đã tính**: cột trái bộ lọc (Chi nhánh, Kỳ) + 4 số theo kỳ (Đơn có áp, Doanh thu đơn có áp, Tiền giảm, Số quà); bên phải khối số cảnh báo (số đỏ / cam: CT đang chạy chưa có đơn, sắp hết hạn, hết hạn trong kỳ, lệch phạm vi CT — sai shop / mã hàng / ngoài thời gian, tặng thiếu quà, chiết khấu tay, quà tay, hạn mức / ngân sách sắp hết / vượt, đơn mất mạng lệch KM) — **bấm một số → bảng phiếu / chương trình tương ứng** ngay dưới; bảng **Cảnh báo cần xử lý** (Mức độ, Loại, Mã CTKM, Shop, Mã hàng, Số phiếu, Chi tiết) với xử lý / xử lý nhiều như NT-BH-092. Quyền như thẻ Kiểm soát (`pos:promo-control`) |
| B3 | Thẻ CTKM | Danh sách như thẻ Khuyến mại hiện nay (khung hai cột, lọc Chi nhánh / Kỳ, số trạng thái). **Trạng thái thêm Nháp, Chờ duyệt, Bị từ chối** (gộp thẻ Nháp / chờ duyệt); tên thẻ kèm số chờ duyệt, vd "CTKM (2 chờ duyệt)". Bấm một dòng mở **đủ khai báo** ở chế độ xem: thông tin chung (mã, tên, loại, thời gian, ghi chú), phạm vi cửa hàng, phạm vi hàng / quà / điều kiện, hạn mức + ngân sách, lịch sử lập / gửi / duyệt / sửa, đơn đã áp — bấm **Sửa** mới sửa; Duyệt / Từ chối / Gửi duyệt trong chi tiết theo quyền |
| B4 | Hạn mức = cài đặt thêm | Hạn mức SL quà / SL hàng được giảm / ngân sách / lượt theo cửa hàng khai **trong form của mọi loại chương trình** (khung Hạn mức đã có) và nút *Hạn mức SL / ngân sách*. **Thôi tạo mới** chương trình có hạn mức riêng (loại BH12): bỏ "Thêm chương trình có hạn mức"; chương trình loại đó đang có vẫn hiện trong danh sách CTKM (cột Loại "Có hạn mức cửa hàng (cũ)") để xem / sửa hạn mức / ngừng tới khi hết; máy bán không đổi |
| B5 | Thẻ Báo cáo | Cột trái: ô chọn **Báo cáo** + bộ lọc đổi theo báo cáo + số tổng của báo cáo; bên phải bảng. Gồm 4 báo cáo đã có: **Theo chương trình × cửa hàng** (Báo cáo khuyến mại), **Theo hạn mức** (Báo cáo hạn mức + thống kê hạn mức SL / ngân sách của chương trình — bảng trên thẻ Có hạn mức cũ), **Chi phí khuyến mại**, **Quyết toán quà** (hai báo cáo sau chỉ hiện với người có `pos:report`). Số liệu, cột, Excel không đổi |
| B6 | Phiếu sau | Kiểm tra mới của file kế toán (tặng quà vượt tỷ lệ, một mã hàng áp nhiều CTKM, dòng giá 0 cần kiểm tra, sửa sau khi duyệt, CTKM chưa phát sinh) và 3 báo cáo mới (Theo giai đoạn — từng phiếu có KM + kết luận / cảnh báo, Theo mã hàng, Theo shop / chi nhánh) làm ở **NT-BH-100**, đổ vào Tổng quan / Báo cáo |
| B7 | Bố cục (chốt 07/12, góp ý thử máy local) | **Bỏ mọi ô thẻ số** trong BH18. Cột trái mỗi thẻ chỉ **một ô chọn xổ xuống**: Tổng quan ô **Mục** kèm số (vd "Cảnh báo chưa xử lý (3)"); CTKM ô **Trạng thái** kèm số (Tất cả, Đang chạy, Sắp chạy, Đã ngừng, Đã hết, Nháp, Chờ duyệt, Bị từ chối, Có hạn mức cửa hàng (cũ)); Báo cáo ô chọn báo cáo. Dưới ô chọn là dòng chữ gọn "nhãn … số" cho số tổng; khối chi tiết bên phải của mục đang chọn là chữ thường, không khung; màu cảnh báo chỉ ở chữ. **Bỏ bảng lọc ở cột trái**: chi nhánh / kỳ ở thanh ngang trên cùng, thanh có nút **Tìm kiếm**, **In**, **Tất cả bộ lọc** (ngăn kéo chứa bộ lọc riêng của báo cáo + bộ lọc đã lưu). Khung báo cáo chung thêm tuỳ chọn `cotTrai` cho chế độ này; màn không truyền giữ nguyên |
| B8 | Sửa sau thử máy local (chốt 07/12, Hoàng) | (1) **Cột trái như DM10** (khung Nhóm hàng của Quản lý mặt hàng): hai cột, mỗi cột một thẻ nền riêng; đầu cột trái có nút nhỏ **«** *Thu gọn khung …*; thu gọn còn nút dọc **» …** để mở lại; kéo mép phải để giãn / co; nhớ theo máy. Bỏ nút thu gọn trên thanh kéo giữa (làm vỡ bố cục). Sửa ở khung báo cáo chung nên mọi màn dùng `cotTrai` đều theo; màn không truyền giữ nguyên. (2) **Tổng quan: bấm đúp dòng có mã chương trình** (lệch phạm vi, tặng thiếu quà, vượt hạn mức khi mất mạng, hạn mức lượt / SL, ngân sách, sắp hết hạn, đang chạy, chưa có đơn, hết hạn) → sang thẻ **CTKM** mở **chi tiết** chương trình đó. (3) **Đổi qua lại 3 thẻ giữ nguyên trạng thái** từng thẻ: mục / trạng thái / báo cáo đang chọn, chi tiết đang mở, bộ lọc, ô tìm, cuộn bảng (thẻ và báo cáo đã mở chỉ ẩn, không dựng lại; mở form Thêm / Sửa rồi đóng cũng về đúng chỗ). (4) **Kỳ + Chi nhánh ở đầu cột trái** cả 3 thẻ (Kỳ chọn nhanh + Từ / Đến ngày, Chi nhánh một dòng tóm tắt bấm mở danh sách tích chọn, nút **Tìm kiếm**), cùng giá trị với thanh lọc ngang; ngăn kéo *Tất cả bộ lọc* chỉ còn ô lọc riêng của báo cáo. (5) **Bớt chữ trên màn**: bỏ đoạn giới thiệu / ghi chú dài (vd đầu và cuối báo cáo Chi phí khuyến mại); giải thích cần giữ chuyển vào chú thích rê chuột (nút ⓘ, tiêu đề) — cả 3 thẻ BH18 + các báo cáo, chi tiết CTKM, form chương trình, và các màn khác của module bán lẻ (tổng quan bán hàng, cảnh báo, kênh bán, đơn mất mạng, trả quá hạn, báo cáo khách hàng); **không** đụng màn Voucher (BH19), Điểm (BH21). Giữ nhãn ô ngắn và câu báo lỗi / thiếu dữ liệu; khối *Đối chiếu sổ (tham khảo)* giữ, đoạn chữ còn một dòng ngắn (chi tiết ở chú thích). (6) **Form chương trình: bỏ ô tích "Hủy/dừng chương trình"** ở Thông tin chung; thay bằng nút đỏ **Dừng** trên thanh nút cạnh *Duyệt (phát hành)*: hỏi xác nhận, làm đúng việc ô tích cũ (bản mới kết thúc hôm qua — người có quyền duyệt thì phát hành ngay, người khác thì gửi duyệt bản dừng); chỉ hiện khi đang sửa chương trình đã phát hành và chưa dừng / hết. (7) **Bỏ chữ lịch sử** ("trước là màn …", "màn cũ", "plugin cũ", "loại cũ", số phiếu) ở chú thích, ô chọn, câu trên màn bán lẻ — chỉ nói việc của nút / số liệu (không đụng Voucher, Điểm). (8) **BH18 bỏ thanh lọc ngang** (Chi nhánh · Kỳ · Nhóm hàng · Tìm kiếm · In · Tất cả bộ lọc) ở cả 3 thẻ: cột trái có Kỳ, Chi nhánh, Nhóm hàng (nếu báo cáo có), **Bộ lọc khác** (ngăn kéo: ô lọc riêng + bộ lọc đã lưu); màn ngoài BH18 giữ thanh ngang. (9) Cột trái hàng nút **Tìm kiếm** + **In** (In nhỏ hơn, bên phải; cả hai có biểu tượng); In như nút In của thanh ngang cũ. (10) Thẻ bảng bên phải có **lề trong** như khung cột trái (chữ, dòng chọn, ⓘ không dính mép). (11) Thanh nút danh sách CTKM và chi tiết CTKM dùng **thanh nút danh mục của Core** (cùng cỡ nút DM08 / DM10: Thêm · Nhân bản · Làm mới · In + nút riêng), qua ui-kit. (12) **Chi nhánh dạng cây theo sơ đồ tổ chức, trong phạm vi người dùng**: chỉ chi nhánh đang làm việc ∩ phạm vi quyền (vd kế toán chi nhánh Phú Thọ chỉ thấy Phú Thọ và cửa hàng con); nút cha mở / gập, mặc định gập trừ đường tới chi nhánh đang chọn / đang làm việc; ô tìm giữ nút cha của dòng khớp; chỉ vẽ nhánh đang mở; tích cha = cả nhánh, ô gạch ngang khi chọn một phần; nút **Chọn tất cả trong phạm vi**, **Bỏ chọn**. Máy chủ giới hạn phạm vi: xem §5 B8 |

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
<!-- [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: kết quả chạy B1–B5 (đóng góp) -->

| | |
|---|---|
| Ngày chạy | 07/12/2026 (thử trên máy local) |
| Bản code (commit) | nhánh `feat/nt-bh-099-bh18-ba-the` |
| Test tự động | `modules/pos/test/nt-bh-099-bh18-ba-the.test.ts` (7 tình huống: 3.1, 3.2 + lệch chuẩn 3, 3.8 / 3.9 + lệch chuẩn 2, 3.4 + lệch chuẩn 4, 3.7, 3.5, B7), `modules/pos/test/nt-bh-084-bh18-the.test.ts` (sửa theo 3 thẻ, giữ nghĩa quyền / đường cũ) |
| Tiêu chí lên mức | không đổi mức (chỉ giao diện) |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| B1 ba thẻ | Tổng quan · CTKM · Báo cáo theo quyền; địa chỉ cũ mở đúng chỗ | Như mong đợi (`the-bh18.ts`: `viTriTuDiaChi`, `diaChiViTri`) | 0 | `?the=bao-cao` không kèm `?bao-cao=` hiểu là địa chỉ cũ thẻ Báo cáo hạn mức |
| B2 Tổng quan | 4 số theo kỳ, ô số cảnh báo bấm ra bảng, xử lý cảnh báo | Thẻ Kiểm soát cũ: bỏ ô chọn ở cột trái, các mục thành ô số bấm được bên phải (đỏ / cam), bảng + xử lý như NT-BH-092 | 0 | |
| B3 CTKM | Trạng thái Nháp / Chờ duyệt / Bị từ chối, tên thẻ kèm số chờ duyệt, xem đủ khai báo, Sửa mới sửa | Số ở cột trái gồm cả 3 trạng thái nháp (bấm → bảng nháp với Sửa nháp / Gửi duyệt / Duyệt / Từ chối / Nhật ký); bấm đúp hoặc **Xem** → màn chi tiết 5 thẻ con (Thông tin chung, Hàng / quà / điều kiện, Hạn mức + ngân sách, Lịch sử, Đơn đã áp); lưu form xong mở đúng lọc (Nháp / Chờ duyệt / mọi chương trình) | 0 | Duyệt / Từ chối ở bảng nháp (chọn dòng), không trong màn chi tiết của chương trình đã phát hành |
| B4 hạn mức | Thôi tạo mới loại có hạn mức cửa hàng; chương trình cũ xem / sửa hạn mức / ngừng | Bỏ hộp "Thêm chương trình có hạn mức"; mục *Có hạn mức cửa hàng (cũ)* ở cột trái CTKM (chỉ hiện khi còn chương trình loại này) mở danh sách cũ, bấm dòng mở form hạn mức | 0 | Loại cũ hiện như một mục lọc ở cột trái (bảng riêng, cột của loại cũ) thay vì trộn vào bảng chương trình. Giá chương trình một mặt hàng (kể cả cận date) khai bằng loại **Giảm giá cố định** (giá mới + lọc HSD / lô) + hạn mức SL hàng được giảm từng cửa hàng; tặng hàng bằng **Mua X tặng Y** + hạn mức SL quà |
| B5 Báo cáo | Ô chọn 4 báo cáo, bộ lọc đổi theo; Chi phí / Quyết toán quà theo `pos:report` | Ô **Báo cáo** đầu bảng lọc (ngữ cảnh `DauBangLoc` của `RangeLayout`); *Theo hạn mức* = thống kê hạn mức SL / ngân sách + báo cáo hạn mức cửa hàng cũ | 0 | Số liệu, cột, Excel không đổi |

| B7 bố cục | Một ô chọn cột trái mỗi thẻ + số tổng dạng chữ; bộ lọc ở thanh ngang Tìm kiếm · In · Tất cả bộ lọc | `ReportSideLayout` / `FilterLayout` thêm `cotTrai` (cột trái cố định của màn, thanh ngang thêm **In**, không có nút Ghim); `RangeLayout` của BH18 dùng chế độ này. Tổng quan: ô **Mục** + 4 số theo kỳ, bên phải một dòng chữ tóm tắt mục; CTKM: ô **Trạng thái** (`muc-chon.ts` `mucTrangThaiCtkm`); Báo cáo: ô **Báo cáo** + số tổng của báo cáo; ô lọc riêng (cửa hàng, mã CT…) trong ngăn kéo | 0 | Nút **In** ở thanh ngang bấm nút In của bảng lọc (màn tự đặt cách in), không có thì in trang. Màn ngoài BH18 không đổi |
| B8 sửa sau thử máy | Cột trái như DM10; bấm đúp Tổng quan mở chi tiết CTKM; đổi thẻ giữ trạng thái; Kỳ + Chi nhánh ở cột trái | (1) `ReportSideLayout` chế độ `cotTrai` dùng CSS chung `.acc17` của DM10 (không có thành phần dùng chung cho khung Nhóm hàng — DM10 tự dựng trong `ProductsPage.tsx`): thẻ cột trái + thẻ bảng, nút **«** đầu cột, nút dọc **» Chọn xem** mở lại, kéo mép giãn / co; nhớ theo máy (khoá `ketoan.rp.cot-mo`, `ketoan.rp.cot-rong`); thêm tuỳ chọn `tenCotTrai`. (2) `KiemSoatTab` nhận `onMoCtkm`, bấm đúp dòng có mã → `the-bh18.ts` `moCtkmTuTongQuan` + mở `?xem=`. (3) Thẻ / báo cáo đã mở dựng một lần, chỉ ẩn; `chuyenThe` giữ báo cáo + trạng thái đã chọn của thẻ kia, địa chỉ chỉ ghi phần thẻ đang xem. (4) `RangeLayout` (`modules/pos/web/lib.tsx`) chế độ BH18 đặt Kỳ + Chi nhánh (gọn) + Tìm kiếm ở đầu cột trái. (5) Thành phần `GoiY` (`modules/pos/web/lib.tsx`): "ⓘ Cách tính / Lưu ý" rê chuột xem đủ; dòng mô tả của báo cáo nhúng trong BH18 bỏ (mô tả ở chú thích ô chọn Báo cáo); câu báo thiếu dữ liệu (chưa gồm BH10, không đọc được sổ…) vẫn hiện. (6) `old-types.ts` `formDung` (bản dừng) + `coTheDung` (khi nào hiện nút); `PolicyForm.tsx` nút **Dừng** lớp `btn-danger`. (7) chữ lịch sử bỏ ở `the-bh18.ts`, `muc-chon.ts` (mục "Có hạn mức cửa hàng"), `HanMucTab.tsx`, `KhuyenMaiPage.tsx`, `PolicyForm.tsx`, `KiemSoatTab.tsx`, `Drafts.tsx`, `CaiDatPage.tsx`, `TraHangPage.tsx`. (8, 9) `ReportSideLayout` / `FilterLayout` thêm `locTrai` (ô lọc đầu cột trái → bỏ thanh lọc ngang; Tìm kiếm · In · Bộ lọc khác · Nhóm hàng ở cột trái); `RangeLayout` BH18 truyền Kỳ + Chi nhánh. (10) CSS `.acc17.rp-cot > .acc17-main` lề 8px 10px. (11) ui-kit thêm `CatalogToolbar`. (12) `CayChiNhanhLoc` trong khung báo cáo (dùng `CayDonVi` có sẵn + `catTheoPhamVi`, `duongMo` ở `apps/web/src/lib/orgUnits.ts`), qua ui-kit `BranchTreeCheck` | 0 | Máy chủ (12): Tổng quan (reports/promo-control), Chi phí KM (reports/promo-cost), Quyết toán quà (reports/gift-settlement) đã cắt theo phạm vi khi không chọn chi nhánh (`customerFilter` + `ctx.branchScope`); Theo CT (promo/report, tham số `branches`) qua móc phạm vi đọc chung. **Chưa cắt**: promo/report/orders (tham số `branch` không thuộc danh sách tham số chi nhánh của móc), promo/limits/log (đã dùng theo mọi cửa hàng), /api/v1/sale-programs — đã báo, chưa sửa API (ngoài phạm vi phiếu, chờ chốt) | Thu gọn cột trái chỉ ẩn (ô chọn, kỳ, chi nhánh giữ giá trị). Chi nhánh / kỳ ở cột trái là bản nháp như bảng lọc: bấm Tìm kiếm (cột trái hoặc thanh ngang) mới áp |
Kiểm chạy máy: test module pos 44 tệp, 415 / 415 đạt; `npm run typecheck` 0 lỗi; selfcheck ĐẠT (71 đạt · 24 nợ cũ · 3 cảnh báo · 0 không đạt); dựng web (vite build) được.

Kiểm chạy máy B7: test module pos 44 tệp, 416 / 416 đạt (thêm tình huống B7 ô chọn Trạng thái CTKM); `npm run typecheck` 0 lỗi; selfcheck 70 đạt · 24 nợ cũ · 3 cảnh báo · 1 không đạt — SC-FLOW-1 do dòng lạc trong `docs/phases/CLAIMS.md` (dòng 141, đã có sẵn trên main, ngoài phạm vi phiếu); dựng web (vite build) được.

Kiểm chạy máy B8: test module pos 44 tệp, 419 / 419 đạt (thêm 3 tình huống B8: đổi thẻ giữ trạng thái, bấm đúp Tổng quan mở CTKM, nút Dừng); `npm run typecheck` 0 lỗi. Đợt 2 (7–12): test module pos 419 / 419 đạt, `npm run typecheck` 0 lỗi; hàm cắt cây `catTheoPhamVi` / `duongMo` chưa có test tự động (khung web chưa có bộ test).

## 6. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 7. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt B1–B6 |
| 07/12/2026 | Code + test B1–B5, chuyển Chờ nghiệm thu |
| 07/12/2026 | Chốt + code B7 (góp ý thử máy local: một ô chọn cột trái, bỏ bộ lọc cột trái, thanh ngang Tìm kiếm · In · Tất cả bộ lọc) |
| 07/12/2026 | Chốt + code B8 (góp ý thử máy local: cột trái như DM10, bấm đúp Tổng quan mở CTKM, giữ trạng thái từng thẻ, Kỳ + Chi nhánh ở cột trái; bớt chữ trên màn; nút Dừng thay ô tích Hủy/dừng trong form; đợt 2: bỏ chữ lịch sử, bỏ thanh lọc ngang BH18, Tìm kiếm + In ở cột trái, lề thẻ bảng, thanh nút danh mục, chi nhánh dạng cây trong phạm vi) |
