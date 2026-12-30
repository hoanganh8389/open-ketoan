# Lane 1 · hoanganh8389: nền dùng chung
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->

## Bắt đầu

**Trợ lý AI nhận trang này:** đọc [cách làm một việc](CACH-LAM.md) trước, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 1` để lấy việc đầu tiên, rồi báo kế hoạch cho người dùng trước khi sửa mã.

**Đọc thêm:** [Thiết kế phân quyền chuỗi (Δ1 tới Δ5)](../../phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md), [LANES của open-silk](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/LANES.md), [nghiệp vụ M03 tới M05](../van-hanh-chuoi/van-hanh-chuoi.md). Việc trong open-silk theo `AGENTS.md` và CLAIMS của repo đó.

**Phạm vi:** open-silk, `packages/**`, hợp đồng, migration, cửa nạp. Lane khác cần đổi những chỗ này thì ghi yêu cầu vào đây, không tự sửa.

**L1-01 đã xong** ([ADR-0021](https://github.com/hoanganh8389/open-silk/blob/main/docs/adr/ADR-0021-phan-quyen-chuoi.md), open-silk #860; chủ đồng ý Q-21-1, Q-21-2). <!-- [2026-12-20 08:00 PM Johnny Chu - Chu Hoàng Anh] L1-01 — ADR-0021 đã merge -->

**L1-03 và L1-11 đã xong ở lõi** (open-silk #863, #862): L1-C02, L1-C11 đạt bằng test của lõi. Lệnh ký của open-ketoan chỉ được tách nhiệm sau khi chuyển sang `ctx.authz.require` (PHASE-028 P4) và nâng lên bản lõi có hai thay đổi này (L1-16, L1-17). <!-- [2026-12-20 08:59 PM Johnny Chu - Chu Hoàng Anh] L1-03, L1-11 — đã merge -->

**L1-02, L1-04, L1-06 đã xong ở lõi** (open-silk #870, #872, #871): L1-C01, L1-C03, L1-C05 đạt bằng test của lõi; app còn phải nâng bản lõi (L1-16, L1-17) và chuyển màn, API của mình sang dùng. **L1-13:** hợp đồng đã vào lõi (#867: `cash_transfer.shiftCode`, `bankStatementLineSchema` theo bộ trường chủ đồng ý); L1-C14 còn phần nối phiếu đúng ca, làm ở BL-07. <!-- [2026-12-20 11:20 PM Johnny Chu - Chu Hoàng Anh] L1-02, L1-04, L1-06, L1-13 -->

**Làm trước:** L1-02. Ba lane còn lại đang chờ phần phân quyền và giao việc.

## A. Phân quyền nâng cao, SoD, uỷ quyền · 5%

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| L1-01 | ADR-0021: chốt thiết kế Δ1, Δ2, Δ3 vào `main` của open-silk (bản nháp đã có ở LANES §8) | — | — | ✅ |
| L1-02 | Δ1 uỷ quyền hết đúng giờ phút; hiện mới làm tròn theo ngày | L1-01 | L1-C01 | ✅ |
| L1-03 | Δ2 điều kiện "người duyệt khác người lập" ở bộ tính quyền | L1-01 | L1-C02 | ✅ |
| L1-04 | Hạn mức duyệt theo từng phân công (Q-02 đã chốt) | L1-01 | L1-C03 | ✅ |
| L1-05 | Δ3 ghi bằng chứng thẩm quyền lúc ký; API trả lời vì sao được, vì sao không | L1-01 | L1-C04 | ✅ |
| L1-06 | Che trường ở máy chủ (`maskFields`), dùng chung cho màn, báo cáo, tệp xuất | — | L1-C05 | ✅ |

## B. Giao việc theo vai trò và phạm vi · 3%

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| L1-07 | Δ4 `entity_tasks` giao cho vai trò ở một phạm vi, có hạn | L1-02 | L1-C06, L1-C07 | ✅ |
| L1-08 | Quá hạn thì chuyển lên cấp trên theo cây đơn vị | L1-07 | L1-C08 | ✅ |

## C. Vòng đời xử lý ngoại lệ · 2%

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| L1-09 | So workflow lõi với các bước của hồ sơ ngoại lệ (BL-05); chỉ bổ sung phần thiếu: bằng chứng bắt buộc, người khác kiểm lại, điều kiện đóng | L1-07 | L1-C09 | ✅ |

## D. Hợp đồng, migration, tương thích · 2%

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| L1-10 | Nâng open-ketoan lên lõi 0.9.8 (dòng CORE-0.9.8 ở CLAIMS) <!-- [2026-12-24 03:32 PM Johnny Chu - Chu Hoàng Anh] L1-10 — main nay ở lõi 0.9.12 (#2621); L1-C10 "toàn bộ test đạt" chưa đạt: 90 tệp đỏ có sẵn trên main, giống hệt trên lõi 0.9.11 --> | — | L1-C10 <!-- [2026-12-26 10:55 PM Johnny Chu - Chu Hoàng Anh] L1-C14-C20 — L1-C10 chưa nạp đạt được: ca ghi "toàn bộ test đạt", main còn 28 tệp / 44 ca đỏ có sẵn (G0-NEN-DO.md §4, phần lớn là nợ cũ của lane khác). Câu Q-L1-C10 chờ chủ, xem mục cuối trang --> | ✅ <!-- [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] L1-C10 — L1-C10 đạt: bộ đầy đủ trên commit nâng lõi 0.9.15 (154791b88) 25 tệp / 40 ca đỏ, đều đỏ sẵn ở nền 0.9.14 (28 / 44), không tệp đỏ mới (G0-NEN-DO §4); test l1-c10-nang-loi-giu-so trên CSDL thật --> <!-- [2026-12-25 10:03 PM Johnny Chu - Chu Hoàng Anh] L1-10 — main nay ở lõi 0.9.14 (#2755): bộ đầy đủ 699/699 tệp, 44 ca đỏ đều có sẵn trên main (main lõi 0.9.13: 47 ca) -->|
| L1-11 | Mục đích chuyển tiền nội bộ ở hợp đồng (open-silk #849) | — | L1-C11 | ✅ |
| BL-03 | Một lần thanh toán đến từ phiếu bán và phiếu thu chỉ ghi tiền một lần; chốt thiết kế trước vì chạm cửa nạp <!-- [2026-12-24 11:14 AM Johnny Chu - Chu Hoàng Anh] BL-03 — xong: #2362 vào main (migration 0267, apps/api/test/bl-03-mot-lan-thu-mot-but-toan.test.ts 11/11 trên CSDL thật); tên test chưa mang mã L1-C12 nên ca chưa được scoreboard tính — đặt mã ở PR mã sau --> | — | L1-C12 | ✅ <!-- [2026-12-25 10:03 PM Johnny Chu - Chu Hoàng Anh] BL-03 — thêm test tính chất D10 (`d10-tinh-chat-mot-lan-thu.test.ts`, PRNG có hạt giống): một lần thu gửi 2–5 lần qua phiếu bán, phiếu thu, gửi lại, gửi đồng thời thì TK 111 tăng đúng A và 131 về 0; 12 + 40 ca đạt, làm hỏng mã lần thu thì đỏ kèm hạt giống và chuỗi gửi; #2757 -->|
| L1-12 | Chốt thiết kế và migration cho phiếu làm dở trên máy chủ; gắn `core.me.meta` và `core.views.shared` vào app | — | L1-C13 | ✅ <!-- [2026-12-25 10:03 PM Johnny Chu - Chu Hoàng Anh] L1-12 — lõi có thêm `core.draft.candidates` (open-silk #983): liệt kê người nhận bàn giao phiếu làm dở theo đúng quyền bàn giao; có từ bản lõi sau 0.9.14, lane 2 dùng thay cho tự lọc danh sách người dùng -->|
| L1-13 | Chốt hợp đồng mã ca bán trên phiếu nộp tiền (open-pos gửi) và dòng sao kê ngân hàng | — | L1-C14 <!-- [2026-12-26 10:55 PM Johnny Chu - Chu Hoàng Anh] L1-C14-C20 — L1-C14 đạt trên API thật (apps/api/test/l1-c14-noi-ca-phieu-nop.test.ts): ca mở / chốt bằng máy bán, phiếu nộp qua cửa nạp, nối ca qua đối chiếu ca BL-07; không sửa tệp test BL-07 của lane 3 --> | ✅ <!-- [2026-12-23 02:31 PM Johnny Chu - Chu Hoàng Anh] L1-13 — tài liệu bàn giao + 9 ca ở cửa nạp thật đã vào main (#2533, L1-13-HOP-DONG-CA-NOP-SAO-KE.md); L1-C14 còn nửa nối đúng ca ở BL-07 (lane 3) --> <!-- [2026-12-25 10:03 PM Johnny Chu - Chu Hoàng Anh] L1-13 — phí ngân hàng (lỗ (b) của BL-18 / UAT43) xong: lõi 0.9.14 có `cash_transfer.fee` (open-silk #974), luật định khoản phí ở app (#2755: Nợ 64275 khoá `bank_fee` / Có tài khoản gửi; chưa gán khoá thì không ghi sổ). Bàn giao lane 3 (Thủy): (1) màn ghép sao kê QR gửi `fee` khi lưu hàng loạt; (2) `bl-18-sao-ke-ghep-qr.test.ts` dòng 105 (UAT43 phí) đổi `it.fails` thành `it` khi (1) xong, dòng 147 (chờ BL-03) xem lại vì BL-03 đã vào main; (3) hai test BL-07 nối ca (`bl-07-ca-ban-phieu-nop.test.ts` dòng 99, 105) thêm mã L1-C14 vào tên để scoreboard tính -->|

## E. Trust Framework bổ sung · 1%

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| L1-14 | Bổ sung ca vào Trust Silk về quyền: từ chối nêu đúng bước, uỷ quyền hết giờ, quyền lúc ký | L1-02, L1-05 | L1-C15 | ✅ |

## F. Nâng cấp OpenSilk dùng chung · 3%

<!-- [2026-12-25 10:05 AM Johnny Chu - Chu Hoàng Anh] LANE1-TY-TRONG-F — chủ giao tỷ trọng 3% cho nhóm F (25/12); lane 1 thành 16% dự án -->

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-30 | Đóng ngày theo cửa hàng (Store Day), khác khoá kỳ; viết ca nghiệm thu trước khi làm <!-- [2026-12-21 07:11 PM Johnny Chu - Chu Hoàng Anh] BL-30 — ca nghiệm thu viết trước khi làm, theo STORE-DAY.md §1–§2 --> <!-- [2026-12-26 08:30 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — L1-C26 đạt cả ba việc trên API thật (đóng ngày qua nghĩa vụ `pos.close-day`, không còn [lỗ còn]); L1-C21 đạt trên nghĩa vụ (quầy = ca theo NT-BH-007 Q3, Q-BL08-1 chờ chủ) --> <!-- [2026-12-26 09:20 PM Johnny Chu - Chu Hoàng Anh] BL-08-C19 — chủ chốt Q-BL08-1 (a) quầy = ca; L1-C19 đạt trên nghĩa vụ pos.close-day qua API thật (apps/api/test/bl-08-nguon-that.test.ts) --> | BL-03, BL-08, BL-18 | L1-C18, L1-C19, L1-C20, L1-C21, L1-C22, L1-C23, L1-C24, L1-C25, L1-C26 <!-- [2026-12-26 10:55 PM Johnny Chu - Chu Hoàng Anh] L1-C14-C20 — L1-C20 đạt trên nghĩa vụ pos.close-day với đơn QR thật (apps/api/test/l1-c20-qr-cho-qua-han.test.ts); BL-30 còn L1-C22 chờ BL-03 --> | ✅ <!-- [2026-12-27 06:44 PM Johnny Chu - Chu Hoàng Anh] BL-30 — xong: L1-C22 đạt trên API thật (apps/api/test/l1-c22-mot-lan-thu-dem-mot-lan.test.ts, #2889): bán nợ, thu nợ có collectionId rồi gửi lại, thu lần thứ hai thật ⇒ két phải có, kết quả kiểm và nguồn chứng từ của pos.close-day đếm mỗi lần thu một lần; đủ chín ca L1-C18…L1-C26 --> <!-- [2026-12-23 02:31 PM Johnny Chu - Chu Hoàng Anh] BL-30 — mô hình thuần + U30-16 + hợp đồng nháp store-day@0-nhap đã vào main (#2529); chưa nối luồng thật, chờ BL-03, BL-08 mức quầy/ca, BL-18 và chủ chốt BL-30-UAT §4 --> <!-- [2026-12-25 10:03 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C23 phần câu từ chối đạt trên lõi 0.9.14 (`it.fails` thành `it`, #2755) -->|
| L1-15 | Duyệt và phát hành phần VFER / UIF của lane 2 trong lõi <!-- [2026-12-24 03:32 PM Johnny Chu - Chu Hoàng Anh] L1-15 — duyệt + merge VFER-024 đợt E (open-silk #912, đo lại +26 tên web-shell) và khai 10 tên platform/contracts app đang dùng (#945); chờ phát hành trong lõi 0.9.13 --> <!-- [2026-12-24 10:12 PM Johnny Chu - Chu Hoàng Anh] L1-15 — xong: lõi v0.9.13 đã phát hành (open-silk #963, tag tại bbb9b849, Trust 98.4, chữ ký VERIFIED; tải lại bản phát hành: SHA256SUMS 10/10) --> | — | — | ✅ |
| L1-16 | Phát hành bản open-silk có Δ1 tới Δ4 và che trường | L1-02, L1-03, L1-05, L1-06, L1-07 | L1-C16 | ✅ |
| L1-17 | Đưa bản đó vào open-ketoan, diễn tập trên bản sao cơ sở dữ liệu <!-- [2026-12-21 11:22 PM Johnny Chu - Chu Hoàng Anh] L1-17 — ghim 0.9.9; diễn tập đạt, số đo ở PR --> | L1-16 | L1-C17 | ✅ |

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L1-C01 | Uỷ quyền tới 17:00: 16:59 duyệt được, 17:00 bị từ chối, gọi thẳng API cũng vậy | test |
| L1-C02 | Người lập có quyền duyệt vẫn không duyệt được phiếu của mình; thiếu mã người lập thì từ chối | test |
| L1-C03 | Hạn mức 50 triệu: phiếu 50 triệu duyệt được, 60 triệu bị từ chối và nêu hạn mức | test |
| L1-C04 | Chứng từ đã ký đọc lại được phân công đã dùng và kết quả từng bước tại lúc ký, kể cả khi người đó đã chuyển việc | test |
| L1-C05 | Người không có quyền xem giá gọi API, đọc dòng tổng hay tải tệp xuất đều không có giá | test |
| L1-C06 | Việc giao cho thủ kho của một kho: người giữ ghế thấy, người ở kho khác không thấy | test |
| L1-C07 | Đổi người giữ ghế: người mới thấy việc cũ, người cũ không còn thấy | test |
| L1-C08 | Quá hạn thì cấp trên thấy việc, lịch sử ghi lý do chuyển | test |
| L1-C09 | Hồ sơ thiếu bằng chứng hoặc chưa được người khác kiểm lại thì không đóng được | test |
| L1-C10 <!-- [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] L1-C10 — đổi chữ ca theo chủ chốt Q-L1-C10 (a) 26/12; chữ cũ: "Toàn bộ test của open-ketoan đạt với lõi 0.9.8, không đổi lịch sử sổ" --> | Nâng lõi không làm đỏ thêm ca nào so với main ngay trước khi nâng; lịch sử sổ không đổi | test |
| L1-C11 | Chứng từ cũ không có mục đích vẫn nộp được; giá trị lạ bị từ chối | test |
| L1-C12 | Cùng bill gửi qua phiếu bán rồi phiếu thu: tiền ghi một lần, lần hai bị từ chối hoặc giữ chờ | test |
| L1-C13 | Phiếu làm dở không đọc được từ đơn vị khác hoặc người khác, không xuất hiện trong bảng sổ | test |
| L1-C14 | Phiếu nộp tiền cũ không có mã ca vẫn nhận; phiếu có mã ca nối đúng ca | test |
| L1-C15 | Bộ kiểm Silk đạt, mỗi ca mới trỏ tới một test chạy được | test |
| L1-C16 | Bộ kiểm phát hành của open-silk đạt, không phá hợp đồng cũ | test |
| L1-C17 | Nâng trên bản sao: sổ cân, số dòng sổ trước và sau bằng nhau, khôi phục lại được | test |
| L1-C18 | Store Day là bộ sổ × cửa hàng × ngày kinh doanh theo lịch của cửa hàng: ca bắt đầu 22:00 và kết thúc 02:00 hôm sau thuộc một ngày theo mốc cắt của cửa hàng, không bị chia theo ngày máy chủ <!-- [2026-12-21 07:11 PM Johnny Chu - Chu Hoàng Anh] BL-30 — ca nghiệm thu viết trước khi làm, theo STORE-DAY.md §1–§2 --> | test |
| L1-C19 | Ba kết quả tách nhau: 99 trên 100 quầy khớp, một quầy chưa gửi ⇒ độ đủ nguồn "chưa đủ", kết quả kiểm "khớp phần đã nhận", nút đóng ngày bị chặn và nêu quầy còn thiếu | test |
| L1-C20 | Tiền QR chưa tới hạn báo có là "chờ", không phải phát hiện; quá hạn mà chưa có tiền về thì thành một phát hiện | test |
| L1-C21 | Quầy A chênh +200.000 và quầy B chênh −200.000 là hai phát hiện riêng, không bù trừ thành 0 ở mức cửa hàng | test |
| L1-C22 | Một lần thu đến từ phiếu bán và phiếu thu (BL-03) chỉ được đếm một lần trong độ đủ nguồn và trong kết quả kiểm | test |
| L1-C23 | Đóng ngày ghi người đóng, lúc đóng, phiên bản chính sách và kết quả kiểm lúc đóng; người không có quyền đóng ngày bị từ chối và câu từ chối nêu quyền còn thiếu | test |
| L1-C24 | Giao dịch đến muộn của ngày đã đóng làm ngày chuyển sang "cần kiểm lại"; lần kiểm trước được giữ nguyên làm bản cũ, không bị ghi đè | test |
| L1-C25 | Mở lại ngày đã đóng cần quyền riêng và lý do, ghi vào lịch sử; mở lại ngày không mở kỳ kế toán đã khoá | test |
| L1-C26 | Kết ca, đóng ngày và khoá kỳ là ba việc riêng: kết ca đủ các ca không tự đóng ngày; đóng ngày không khoá kỳ; khoá kỳ không đánh dấu ngày đã đóng | test |

## Câu chờ chủ chốt

<!-- [2026-12-26 10:55 PM Johnny Chu - Chu Hoàng Anh] L1-C14-C20 — chủ 26/12 giao làm L1-C10 -->
- **Q-L1-C10: Cách đo ca L1-C10 khi main còn test đỏ có sẵn.** **Đã chốt 26/12: (a).** <!-- [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] L1-C10 — chủ "đồng ý" (a); đã đổi chữ ca và đo, L1-C10 đạt --> Ca hiện ghi "Toàn bộ test của open-ketoan đạt với lõi 0.9.8, không đổi lịch sử sổ". Lượt đầy đủ gần nhất (25/12, lõi 0.9.14) có 28 tệp / 44 ca đỏ, tất cả đỏ sẵn trên main trước khi nâng lõi. Lượt trên lõi 0.9.13 có 47 ca đỏ. Nâng lõi không làm đỏ thêm ca nào.
  - **(a) Đổi chữ ca (đề xuất).** "Nâng lõi không làm đỏ thêm ca nào so với main ngay trước khi nâng; lịch sử sổ không đổi". Đo bằng lượt đầy đủ chia mẻ trên lõi đang ghim (0.9.15), so với bảng nền G0-NEN-DO.md §4. Nợ đỏ cũ theo dõi riêng ở G0-NEN-DO.
  - **(b) Giữ chữ ca.** L1-C10 chỉ đạt khi cả 44 ca đỏ được sửa. Phần lớn là tệp của lane khác, nên L1-10 còn 🟡 tới lúc đó.

