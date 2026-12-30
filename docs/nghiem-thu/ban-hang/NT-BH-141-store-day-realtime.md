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
| D-SDRT-6 | Lane 2 làm trước: giao diện chỉ đọc ACC14 (lọc "Chờ Store Day", ba trục trạng thái), sửa lỗi chốt ngày coi "chờ" là "đã ghi", cầu POS gửi chứng từ sang ACC14 ở trạng thái chờ. Luồng mới chỉ bật theo cửa hàng **sau khi Lane 1 có cổng ở Kernel**. Cổng ở Kernel do Lane 1 làm. Bước 2 (cầu POS gửi ACC14 ngay) chờ API đăng ký phạm vi của cổng BL-30 (D-SDRT-8). **Sửa 25/12/2026 theo hội tụ của chủ dự án** ([BL-30-HOI-TU-LANE-2](../../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md) §2, STORE-DAY §7 dòng 15): đóng ngày là **cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day`** trên bàn làm việc; Kernel nghe `core.duty.signed` rồi **tự** cấp và chạy lần chuyển sổ, nghe `core.duty.reopened` thì dừng. **POS không gọi API đóng / chuyển sổ của BL-30.** Thay ý cũ "POS chỉ gọi đóng ngày" / "`chotNgay` gọi lần chuyển". <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> | Không bật luồng khi chưa có chặn ở Kernel; một cơ chế đóng ngày (chủ chốt hội tụ 24/12) |
| D-SDRT-7 | Chốt ngày POS: chỉ Kernel trả `posted` mới là **Đã ghi sổ** (`da-ghi`). Kernel trả `pending` → **Đã chuyển kế toán, chờ ghi sổ** (`da-chuyen`); `unchanged` hỏi lại Kernel (`LEDGER.get`), đã ghi đúng phiên bản mới là `da-ghi`. `pending` / `closed` / `received` / `unchanged` không bao giờ được hiểu là `posted` (khớp BL-30 §3, STORE-DAY §7). Biên bản chốt tách số đã ghi / chờ ghi; ngày còn chứng từ chờ là **Chờ kế toán ghi sổ**. Huỷ bill khi chứng từ chờ ở kế toán → dòng hàng chờ thành Huỷ. Chữ chốt: [S0 §4](../../dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md). **Sửa 25/12/2026 theo hội tụ:** hàng chờ `mod_pos.cho_ghi_so` và trạng thái `da-chuyen` là **trạng thái tạm** trong lúc cổng Kernel chưa bật; bỏ bằng migration ở L2-H6, sau khi cổng bật (L1-H4) và một bản chạy thật. Luật "chỉ `posted` là đã ghi" giữ nguyên. <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> | Hai nơi (POS và ACC14) phải nói cùng một trạng thái; tồn POS không trừ mãi bill đã huỷ |
| D-SDRT-8 | **Một cờ** `bizcity.pos.posting_mode` = chốt ngày, không thêm khoá thứ hai. Cầu POS gửi ACC14 ngay bật cùng lúc POS đăng ký phạm vi với cổng BL-30 (Lane 1): Kernel giữ `pending` + `SD-HOLD`; chưa đăng ký thì cổng không làm gì. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026. **Ghi thêm 25/12/2026:** thời điểm bật L2-H2 (POS gửi ngay lúc bán) **chờ sếp trả lời** — [BL-30-HOI-TU-LANE-2](../../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md) §4 xếp L2-H2 ở bước 2 với ca "cổng tắt ⇒ `posted` ngay", nhưng cổng chỉ bật ở L1-H4 (bước 7); gửi ngay khi cổng tắt thì đơn vị để mặc định `chot-ngay` sẽ ghi sổ lúc bán. Đề xuất: L2-H2 vào cùng một lần với L1-H4. Chưa viết mã L2-H2. <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> | Chủ dự án chốt "Một cờ": `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3, `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 1 |
| D-SDRT-9 | **Kế toán huỷ ở ACC14 một chứng từ POS đang `da-chuyen`**: trước mắt POS **giữ nguyên** (không tự huỷ bill, dòng giữ `da-chuyen`, tồn vẫn trừ); trường hợp này vào **danh sách lệch ở bước kiểm cuối ngày** (mục cảnh báo `ke-toan-huy`, lưu vào biên bản chốt) để cửa hàng xử lý. Khi có cổng BL-30: **chặn huỷ chứng từ POS ở ACC14, bắt huỷ từ POS** (việc của Lane 1). *Võ Hoàng tự quyết 25/12/2026, theo phân công sếp giao BH31.* <!-- [2026-12-25 09:29 AM Võ Hoàng] BH31 — D-SDRT-9 (đóng góp) --> **Sửa 25/12/2026:** cảnh báo cuối ngày `ke-toan-huy` giữ nguyên. Phần "chặn huỷ ở ACC14 chứng từ POS" **chưa ai nhận**: [BL-30-HOI-TU-LANE-2](../../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md) §3 không có việc này (huỷ chứng từ của ngày **đã đóng** ⇒ Kernel đánh dấu dữ liệu muộn, nghĩa vụ "cần kiểm lại", L1-H2). Huỷ ở ACC14 chứng từ POS của ngày **chưa đóng** là **câu mở hỏi Lane 1** (Q-SDRT-10 ở §8). <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> | POS và ACC14 không được nói hai trạng thái khác nhau mà không ai thấy; chặn tận gốc cần Kernel (Lane 1) |

<!-- [2026-12-24 05:05 PM Võ Hoàng] STORE-DAY-RT — bước 1: D-SDRT-7 trạng thái "Đã chuyển kế toán, chờ ghi sổ" (Võ Hoàng tự quyết định, sếp giao), kết quả test BH31-B1 (đóng góp) -->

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
| Q-7 | Chứng từ POS đã chuyển kế toán (`da-chuyen`), kế toán **huỷ** ở ACC14 | Theo **D-SDRT-9**: POS giữ bill, dòng giữ `da-chuyen`, tồn vẫn trừ; màn BH31 báo "Kế toán đã huỷ ở ACC14"; bước kiểm của ngày có mục cảnh báo `ke-toan-huy` (lưu vào biên bản khi chốt); không chặn chốt |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 24/12/2026 — bước 1 (D-SDRT-6, D-SDRT-7); 25/12/2026 — bước 3 (ACC14 chỉ đọc, đồng bộ `da-chuyen` → `da-ghi`). Cầu POS gửi ACC14 ngay (bước 2) chờ API đăng ký phạm vi BL-30 |
| Bản code (commit) | bước 1: nhánh `feat/bh31-store-day-rt` (#2660 vào `dev`); bước 3: `c58d6ed07` nhánh `feat/bh31-store-day-rt-b3` (PR #2724 vào `dev`) |
| Test tự động | `apps/api/test/bh31-store-day-rt-b1.test.ts`: BH31-B1-a (SD-RT-09 phía POS: chờ duyệt → `da-chuyen`, không bút toán, biên bản tách số, tồn 90 trước và sau), B1-b (`posted` → `da-ghi`), B1-c (chốt lại không gửi trùng, không chặn ngày sau), B1-d (`unchanged` hỏi lại Kernel), B1-e (kế toán ghi sau đó, tồn không trừ hai lần), B1-f (huỷ khi chờ ở kế toán, tồn trả lại). Đỏ trước sửa: run `20261224T090926334Z-afd2c3a5ac5ff433`, `20261224T091722420Z-d695c3847abbea06` (B1-f); xanh: run `20261224T091841182Z-8d04605096800be3`. Bước 3 — `apps/api/test/bh31-store-day-rt-b3.test.ts`: BH31-B3-a (kế toán ghi ở ACC14 → đọc bảng ngày: `da-ghi` có `ghi_luc`, đơn `posted`, biên bản `da-chot`; tồn 90 ở mọi bước), B3-b (ghi một phần → chi tiết tách `da-ghi` / `da-chuyen`, biên bản chờ 1), B3-c (ghi nốt rồi chốt lại → `da-chot`, không gửi lại), B3-d (ACC14 lọc `status=pending&sourceSystem=pos`; kế toán huỷ ở ACC14 → POS giữ `da-chuyen`, chi tiết báo `soKeToan = cancelled`); `apps/web/src/features/documents/bh31-store-day-rt-b3.test.ts` (nhãn / thẻ Chờ Store Day, chữ vi + en). Đỏ trước sửa: `20261225T011545847Z-9fe49e42954e016a` (API), `20261225T011918391Z-cff4ddca41cb79f1` (web); xanh: `20261225T011933595Z-922240ec6aad5bad` (b3 + b1 + pos-chot-ngay, 16 test), `20261225T012052338Z-72bfe9372c4610e8` (web); xanh trên nhánh PR #2724: `20261225T013416138Z-019190344124babd` (API, 16 test), `20261225T013523150Z-827fd45088259cf1` (web). D-SDRT-9: BH31-B3-e (kế toán huỷ ở ACC14 → mục lệch `ke-toan-huy` ở bước kiểm và trong biên bản) — đỏ `20261225T022314602Z-2f21ec8fd3909c66`, xanh `20261225T022420943Z-8f69ac386428c364` (b3 + b1 + pos-chot-ngay, 17 test); commit `425bed913`, chưa đẩy được (tệp chữ pos đang nhường tạm cho NT-BH-145) |
| L2-H9 mốc cắt ngày <!-- [2026-12-26 12:43 AM Võ Hoàng] L2-H9 — tiến độ mốc cắt ngày theo chi nhánh (đóng góp) --> | 26/12/2026: hàm thuần ngày kinh doanh theo mốc cắt `HH:MM` của chi nhánh, giờ +07:00 (PR #2789 vào `dev`, mã chưa lên `main`); 7 ca đạt (mốc 04:00 ⇒ bill 01:30 ngày 15 thuộc ngày 14; mốc 00:00 ⇒ ngày 15; mặc định trùng ngày hiện tại), run_id `20261225T173821567Z-89cca83aa061a52a`. Chưa nối: khai khoá `bizcity.pos.day_cutoff` và áp lúc lập chứng từ chờ dòng HT12-CHUAN + KHUNG-ERP trả `modules/pos/settings.registry.json`; ca "đổi mốc cắt có lịch sử" chạy khi khoá đã khai |
| BA-G3-1 nghĩa vụ đóng ngày <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: kết quả test (đóng góp) --> | 26/12/2026: nghĩa vụ lõi `pos.close-day` của module POS, tắt mặc định (`bizcity.pos.close_day_enabled`), phát hiện ca mở / chênh két từng ca / QR quá giờ chờ (PR #2802 vào `dev`, mã chưa lên `main`); 8 ca BA-G3-1 cùng b1, b3, chốt ngày POS, BL-30 hội tụ, cửa hàng trưởng, BL-08: 63/63 đạt, run_id `20261226T021038142Z-4f6f63f184d79533`. Chỗ hở: HT12 chưa gán được mục đích `approve` nên cửa hàng trưởng thật chưa ký được (test chèn dòng `approve` bằng SQL) — chờ Lane 1 |
| Tiêu chí lên mức | không đổi mức — cầu POS (bước 2) chưa có; chặn huỷ chứng từ POS ở ACC14 chờ cổng BL-30 (D-SDRT-9, Lane 1) |

## 6. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|
| 24/12/2026 | Lane 2 (Võ Hoàng) | Chốt quy tắc | Võ Hoàng tự quyết định (sếp hoanganh8389 giao xử lý Store Day realtime). Chưa nghiệm thu phần mềm |

## 7. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 24/12/2026 | Tạo phiếu, trạng thái Đã chốt với D-SDRT-1…6 |
| 24/12/2026 | Sửa D-SDRT-2 (bill đến muộn ghi ngay + kiểm lại), thêm D-SDRT-8 (một cờ), bổ sung D-SDRT-6; ca Q-2 sửa, thêm Q-6. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 |
| 24/12/2026 | Thêm D-SDRT-7 (tên trạng thái, Võ Hoàng tự quyết định, sếp giao) và kết quả test bước 1 |
| 24/12/2026 | Sửa D-SDRT-1 (luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng); sửa ca SD-RT-10, Q-1, Q-3. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày |
| 25/12/2026 | Bước 3: kết quả test BH31-B3 (ACC14 thẻ Chờ Store Day chỉ đọc; POS đồng bộ `da-chuyen` → `da-ghi` khi kế toán ghi ở ACC14); thêm ca Q-7 (kế toán huỷ ở ACC14, chưa chốt) <!-- [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: kết quả test, ca Q-7 (đóng góp) --> |
| 25/12/2026 | Theo hội tụ của chủ dự án (L2-H7): sửa D-SDRT-6 (cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day`, Kernel tự chuyển sổ), D-SDRT-7 (hàng chờ / `da-chuyen` tạm, bỏ ở L2-H6), D-SDRT-8 (thời điểm bật L2-H2 chờ sếp), D-SDRT-9 (chặn huỷ ngày chưa đóng thành câu mở hỏi Lane 1); thêm §8 câu mở. Võ Hoàng ghi theo tài liệu của chủ dự án <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> |
| 25/12/2026 | Thêm D-SDRT-9 (kế toán huỷ ở ACC14 chứng từ `da-chuyen`: báo lệch cuối ngày, sau chặn ở cổng BL-30), ca Q-7 chốt theo D-SDRT-9, kết quả test B3-e. Võ Hoàng tự quyết 25/12/2026, theo phân công sếp giao BH31 <!-- [2026-12-25 09:29 AM Võ Hoàng] BH31 — D-SDRT-9 (đóng góp) --> |
| 26/12/2026 | L2-H9: kết quả hàm mốc cắt ngày (PR #2789 vào `dev`), thêm câu mở Q-SDRT-11 (phạm vi chi nhánh của khoá). Phần khai khoá và áp lúc lập chứng từ chờ tệp của dòng HT12-CHUAN + KHUNG-ERP <!-- [2026-12-26 12:43 AM Võ Hoàng] L2-H9 — tiến độ mốc cắt ngày theo chi nhánh (đóng góp) --> |
| 26/12/2026 | BA-G3-1 (L2-H3 + L2-H4): kết quả test nghĩa vụ `pos.close-day` (PR #2802 vào `dev`), chỗ hở mục đích `approve` chờ Lane 1 <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — tiến độ (đóng góp) --> |

## 8. Câu mở (chưa chốt)
<!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) -->

| # | Câu hỏi | Hỏi ai | Đề xuất |
|---|---|---|---|
| Q-SDRT-8 | Thời điểm bật L2-H2 (POS gửi chứng từ ngay lúc bán): cùng lúc L1-H4 (đăng ký phạm vi cổng) hay sớm hơn như [BL-30-HOI-TU-LANE-2](../../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md) §4 bước 2? | Chủ dự án (Võ Hoàng hỏi) | Gộp L2-H2 cùng một lần với L1-H4; trước đó giữ hàng chờ POS (D-SDRT-8) |
| Q-SDRT-10 | Kế toán huỷ ở ACC14 chứng từ POS (`pos:`) của ngày **chưa đóng**: Kernel chặn, bắt huỷ từ POS? | Lane 1 (BL-30) | Chặn ở Kernel cho chứng từ trong phạm vi cổng; POS giữ cảnh báo `ke-toan-huy` tới khi có |
| Q-SDRT-11 | Phạm vi `branch` của khoá `bizcity.pos.day_cutoff`: `ctx.settings.get(key)` của module (lõi 0.9.15) chưa nhận chi nhánh. Lưu bản đồ `<cửa hàng>=HH:MM` ở phạm vi tenant (như khoá hạn trả theo shop), hay lõi thêm đọc theo chi nhánh? <!-- [2026-12-26 12:43 AM Võ Hoàng] L2-H9 — tiến độ mốc cắt ngày theo chi nhánh (đóng góp) --> | Lane 1 / chủ dự án | Bản đồ theo cửa hàng ở tenant cho tới khi lõi có đọc theo chi nhánh; mỗi lần đổi vẫn có lịch sử của cài đặt |
