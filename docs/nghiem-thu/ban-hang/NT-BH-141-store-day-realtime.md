# NT-BH-141 · Store Day realtime: nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp
<!-- [2026-12-24 03:25 PM Võ Hoàng] STORE-DAY-RT — tạo phiếu Đã chốt: quy tắc D-SDRT-1…6 (Võ Hoàng tự quyết ngày 24/12/2026, sếp hoanganh8389 giao xử lý Store Day realtime), ca SD-RT liên quan, điều không được sai (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng (POS) ↔ Kế toán tổng hợp (ACC14 chứng từ chờ vào sổ) |
| Màn hình | BH31 Chốt ngày, BH17 Cài đặt bán hàng, ACC14 Chứng từ chờ vào sổ |
| Bộ phận yêu cầu | Chủ dự án (handoff Store Day realtime ACC14 lane 2, 24/12/2026) |
| Ngày tạo | 24/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng tự quyết định ngày 24/12/2026 (sếp hoanganh8389 giao xử lý Store Day realtime). Không phải duyệt của sếp hay kế toán trưởng |
| Trụ cột / tiêu chí | không (chưa gắn tiêu chí trụ cột; gắn khi có test) |
| Nguồn | [Bản đồ S0](../../dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md) §1, §2, §4 · sợi Silk `sales.pos-store-day-realtime` ([tệp](../../silk/sales.pos-store-day-realtime.silk.md)) |

## 1. Mục đích quản trị

Kế toán thấy chứng từ bán của cửa hàng **ngay khi phát sinh** ở ACC14 để xem, kiểm, đối soát trong ngày, nhưng **chưa có bút toán Nợ/Có**. Cuối ngày Store Day kiểm khớp (chứng từ ↔ kho ↔ tiền ↔ doanh thu); khớp thì cửa hàng trưởng đóng ngày, Kernel mới ghi sổ hàng loạt. Không khớp thì xử lý sai lệch rồi kiểm lại.

## 2. Quy tắc đã chốt
<!-- [2026-12-24 04:41 PM Võ Hoàng] STORE-DAY-RT — sửa D-SDRT-1 (ghi nợ / thu nợ luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng); Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->
<!-- [2026-12-24 04:33 PM Võ Hoàng] STORE-DAY-RT — sửa D-SDRT-2 (bill đến muộn ghi ngay + kiểm lại), thêm D-SDRT-8 (một cờ, bước 2 chờ API đăng ký phạm vi BL-30), sửa D-SDRT-6; Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->

| Mã | Quy tắc | Lý do |
|---|---|---|
| D-SDRT-1 | **Đơn ghi nợ (tổng thanh toán nhỏ hơn tổng tiền), thu nợ tại quầy (`opt.ngay`)**: **luôn ghi ngay**, không có kế hoạch chuyển sang chờ; vẫn tính là nguồn của ngày khi kiểm đủ và khi đối soát két / phiếu nộp. Bỏ câu cũ "chuyển sang chờ khi tới S3". *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 3 (dòng 78), `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 53 và bảng cổng dòng 65 |
| D-SDRT-2 | Bill đến sau khi ngày đã chốt, kể cả đơn mất mạng gửi bù: **ghi ngay**, đồng thời thêm lần kiểm mới và bắt đánh giá lại ngày đó (U30-05); giữ lần kiểm cũ, không tự mở lại ngày. *Sửa 24/12/2026: lần đầu chốt "không ghi ngay, vào chờ", trái chốt của chủ dự án; đã sửa cùng ngày, chốt của chủ dự án đứng trên.* Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3, `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 4, 7 |
| D-SDRT-3 | **Cửa hàng ngoại lệ ghi ngay (`bizcity.pos.posting_now_shops`)**: chứng từ ghi ngay, không qua lần chuyển sổ, nhưng **vẫn phải đóng ngày để kiểm**; không vào pilot. **Đơn vị để `bizcity.pos.posting_mode = ngay`**: nằm ngoài phạm vi cổng (một cờ, D-SDRT-8). Bỏ ý cũ "coi như chưa bật Store Day". *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 55 và G6 (dòng 23), `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 10 (dòng 85) |
| D-SDRT-4 | **Phạm vi cổng**: chỉ chặn chứng từ **nguồn POS** (`pos:`) ở cửa hàng đã bật Store Day. **Tiền QR không chặn ở cổng** (cổng không đọc QR): xác nhận tiền QR (`cash_transfer` của đối soát QR) ghi như hiện hành; tiền QR chưa báo có xử lý ở **bước kiểm cuối ngày** (cho đóng, gắn cờ "chờ", quá hạn thành phát hiện chặn). **Ngoài cổng:** phiếu kho, chuyển kho, kiểm kê (xuất kho do POS sinh khi bán đi theo chứng từ bán); mua hàng; phiếu bán nhập tay (giai đoạn đầu). *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 51 (phạm vi `pos:`), dòng 122 ("cổng không đọc QR"); `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 6 (dòng 81). Chuyển kho dính hai cửa hàng; kiểm kê có duyệt riêng; phiếu bán nhập tay phần lớn bán buôn / văn phòng |
| D-SDRT-5 | Đơn vị chặn là **cửa hàng × ngày kinh doanh**, không phải cả đơn vị | Một Store Day lỗi không khoá toàn chuỗi; khớp hợp đồng BL-30 |
| D-SDRT-6 | Lane 2 làm trước: giao diện chỉ đọc ACC14 (lọc "Chờ Store Day", ba trục trạng thái), sửa lỗi chốt ngày coi "chờ" là "đã ghi", cầu POS gửi chứng từ sang ACC14 ở trạng thái chờ. Luồng mới chỉ bật theo cửa hàng **sau khi Lane 1 có cổng ở Kernel**. Cổng ở Kernel do Lane 1 làm. Bước 2 (cầu POS gửi ACC14 ngay) chờ API đăng ký phạm vi của cổng BL-30 (D-SDRT-8) | Không bật luồng khi chưa có chặn ở Kernel |
| D-SDRT-8 | **Một cờ** `bizcity.pos.posting_mode` = chốt ngày, không thêm khoá thứ hai. Cầu POS gửi ACC14 ngay bật cùng lúc POS đăng ký phạm vi với cổng BL-30 (Lane 1): Kernel giữ `pending` + `SD-HOLD`; chưa đăng ký thì cổng không làm gì. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 | Chủ dự án chốt "Một cờ": `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3, `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 1 |

## 3. Điều không được sai

1. **Nhận ≠ ghi.** Chứng từ Store Day nằm ở ACC14 chờ không được có bút toán. Không đường nào (định khoản tay ở ACC14, định khoản hàng loạt, định khoản lại, chế độ tự định khoản, cửa nạp) ghi được khi ngày chưa được phép chuyển.
2. **Kho không trừ hai lần.** Tồn quản trị trừ phần đang chờ; khi Kernel ghi sổ, tồn sổ trừ đúng một lần, tồn quản trị không trừ thêm.
3. **Đóng ngày ≠ đã ghi.** Đóng ngày khoá tập chứng từ + phiên bản; trạng thái "đã ghi" chỉ khi Kernel trả đã ghi. Kernel trả "chờ" thì POS không được báo "đã ghi".
4. Một cửa hàng lỗi Store Day không chặn cửa hàng khác cùng đơn vị (D-SDRT-5).

## 4. Tình huống nghiệm thu (đề xuất, chưa có test)

Mã ca theo bản đồ S0 §2. Dữ liệu giả: cửa hàng CH-A, CH-B; ngày kinh doanh N.

| Ca | Làm thế này | Phần mềm phải |
|---|---|---|
| SD-RT-01 | CH-A (đã bật Store Day) bán một bill trong ngày N | Chứng từ hiện ở ACC14 trạng thái chờ ngay; không có bút toán |
| SD-RT-03 | Chứng từ nguồn POS của CH-A đi cổng sổ của module, docType đang ở chế độ tự định khoản | Vẫn giữ chờ; Store Day thắng chế độ tự định khoản |
| SD-RT-04 | Cầu POS gửi chứng từ sang ACC14; sửa bill khi chưa ghi | Bản mới thay bản cũ, vẫn chờ; tồn quản trị đúng, không trừ hai lần |
| SD-RT-06 | Chứng từ từ kết nối / bể chờ cửa nạp thuộc CH-A ngày N | Giữ chờ; ghi sau đó chỉ qua cổng như ACC14 |
| SD-RT-08 | Cuối ngày N, CH-A khớp; cửa hàng trưởng đóng ngày | Khoá tập chứng từ + phiên bản; chưa ghi cho tới khi được phép chuyển; Kernel kiểm lại cổng rồi ghi hàng loạt |
| SD-RT-09 | Đóng ngày xong, Kernel trả "chờ" cho một chứng từ | Biên bản chốt không đếm chứng từ đó là "đã ghi"; POS và ACC14 cùng nói "chờ" |
| SD-RT-10 | Xác nhận tiền QR (`cash_transfer`) của ngày N ở CH-A trước khi đóng ngày | Ghi như hiện hành, cổng không chặn (D-SDRT-4); QR chưa báo có thì bước kiểm cuối ngày cho đóng, gắn cờ "chờ", quá hạn thành phát hiện chặn |
| SD-RT-14 | Duyệt phiếu chuyển kho CH-A → CH-B, kiểm kê CH-A trong ngày N | Ghi như cũ (ngoài cổng); xuất kho do bán POS không đi đường này |
| SD-RT-16 | Kernel tự lập sự việc (khấu hao, giá vốn tháng) | Không bị cổng Store Day chặn |

Thêm theo quyết định:

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| Q-1 | CH-A bán ghi nợ cho khách, thu nợ tại quầy | Luôn ghi ngay (D-SDRT-1); công nợ và hạn mức đúng tức thời; chứng từ vẫn được tính khi kiểm đủ nguồn và đối soát két ngày N |
| Q-2 | Ngày N đã chốt, bill của ngày N đến muộn (hoặc đơn mất mạng gửi bù) | Ghi ngay, giữ ngày N; ngày N thêm lần kiểm mới, bắt đánh giá lại, lần kiểm cũ còn nguyên; không tự mở lại ngày (D-SDRT-2, U30-05) |
| Q-3 | CH-B nằm trong danh sách "ghi ngay" | Chứng từ ghi ngay, không qua lần chuyển; cuối ngày CH-B **vẫn phải đóng ngày để kiểm**; CH-B không vào pilot (D-SDRT-3) |
| Q-4 | CH-A lệch Store Day ngày N; CH-B khớp | CH-B ghi được; CH-A vẫn chặn (D-SDRT-5) |
| Q-5 | Phiếu bán nhập tay, phiếu mua hàng trong ngày N | Ghi như cũ (D-SDRT-4) |
| Q-6 | `posting_mode` = chốt ngày, POS chưa đăng ký phạm vi với cổng BL-30 | Không có cờ thứ hai; chứng từ vẫn ở hàng chờ POS như hiện hành, cổng không làm gì (D-SDRT-8) |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | chưa chạy |
| Bản code (commit) | chưa có mã cổng |
| Test tự động | chưa có (dự kiến `apps/api/test/pos-chot-ngay.test.ts` cho SD-RT-09) |
| Tiêu chí lên mức | không đổi mức — chưa có mã |

## 6. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|
| 24/12/2026 | Lane 2 (Võ Hoàng) | Chốt quy tắc | Võ Hoàng tự quyết định (sếp hoanganh8389 giao xử lý Store Day realtime). Chưa nghiệm thu phần mềm |

## 7. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 24/12/2026 | Tạo phiếu, trạng thái Đã chốt với D-SDRT-1…6 |
| 24/12/2026 | Sửa D-SDRT-2 (bill đến muộn ghi ngay + kiểm lại), thêm D-SDRT-8 (một cờ), bổ sung D-SDRT-6; ca Q-2 sửa, thêm Q-6. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 |
| 24/12/2026 | Sửa D-SDRT-1 (luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng); sửa ca SD-RT-10, Q-1, Q-3. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày |
