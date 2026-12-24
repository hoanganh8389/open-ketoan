<!-- [2026-12-21 06:00 PM Johnny Chu - Chu Hoàng Anh] BL-30 — ca nghiệm thu viết TRƯỚC mã (backlog: "Chưa có ca UAT: viết trước khi làm"). Chưa có mã nào. -->
# BL-30 · Đóng ngày theo cửa hàng (Store Day) — ca nghiệm thu viết trước mã

Lane 1 giữ BL-30. Tài liệu này chỉ **viết ca**, không đổi mã, không đổi hợp đồng. Theo [STORE-DAY](STORE-DAY.md) §1–§2. Dữ liệu trong ca là giả lập.

## 1. Cổng: khi nào được phép làm và được phép bật

BL-30 phụ thuộc BL-03, BL-08, BL-18 (backlog). **Chưa bật đóng ngày thật** cho tới khi cả ba có bằng chứng ở cấp ca, đọc từ biên nhận chạy test (không đọc từ chữ trong tài liệu):

<!-- [2026-12-23 01:37 PM Johnny Chu - Chu Hoàng Anh] BL-30 — đo lại cổng 23/12, bảng ca × lớp đã chứng minh, ánh xạ L1-C18…26, hợp đồng bản nháp cho lane 2/3/4 -->

| Phụ thuộc | Điều kiện để U30 được chạy thật | Hiện trạng đo 21/12 (main) | Đo lại 23/12 (main `5ce486f2`, lõi 0.9.11) |
|---|---|---|---|
| BL-03 (D10) | ba ca `it.fails` ở `bl-03-mot-lan-thu-mot-but-toan.test.ts` đã lật thành `it` và xanh | còn `it.fails` — lỗi mở | vẫn **5** `it.fails`; PR #2362 mở, lane 1 nhận lại 23/12 |
| BL-08 | tập kỳ vọng theo **quầy · ca · hình thức**, có xác nhận không bán, có cửa hàng im lặng quá cửa sổ | mới ở mức cửa hàng; cửa hàng im lặng > 30 ngày biến khỏi tập kỳ vọng (`bl-08-kiem-cheo.test.ts`, `it.fails`) | im lặng > 30 ngày nay **vẫn bị báo thiếu** (`bl-08-kiem-cheo` hết `it.fails`; `bl-08-do-du-du-lieu`); vẫn ở **mức cửa hàng**, chưa có test mức quầy · ca · hình thức |
| BL-18 | UAT43, UAT44, UAT45 chạy đạt | chưa chạy; S048-23 không đọc sao kê | chưa có test, chưa có dòng giữ chỗ (lane 3) |

Trong lúc chờ: ca U30-01…U30-04 và U30-12 có thể viết thành test mô hình thuần (không CSDL) ngay; phần còn lại cần API.

## 2. Ba kết quả tách nhau (không gộp thành một cờ)

`nguồn` (đủ / thiếu / chờ) · `kiểm` (không lỗi chặn / có lỗi chặn / chưa kiểm) · `quyết định` (chưa đóng / đã đóng / đã mở lại). Đóng được khi và chỉ khi nguồn = đủ, kiểm = không lỗi chặn, người ký đủ thẩm quyền **tại thời điểm ký**, tất cả trong cùng một giao dịch với so phiên bản (quy tắc, quyền, mốc dữ liệu, hạn).

## 3. Ca nghiệm thu

Cột "Chứng minh bằng" là thứ phải có thì ca mới được ghi đạt. `SKIP` không bao giờ là đạt.

| Mã | Tình huống | Kết quả mong đợi | Chứng minh bằng |
|---|---|---|---|
| U30-01 | 99/100 quầy đã gửi, một quầy chưa | Không đóng được; lý do nêu **đúng quầy** thiếu; nguồn = thiếu dù 99 quầy khớp | test mô hình + API: trạng thái ngày không đổi |
| U30-02 | Đủ nguồn nhưng một lần thu 400.000 bị ghi hai lần (D10) | Kiểm = có lỗi chặn; không đóng. Sau khi D10 sửa: cùng dữ liệu đóng được | cặp trước/sau trên cùng fixture |
| U30-03 | Tiền QR chưa đến hạn báo có | `chờ`, **không** chặn đóng (theo chính sách chủ duyệt); quá hạn thì thành phát hiện chặn | hai mốc giờ, một ca mỗi bên |
| U30-04 | Chênh +200.000 và −200.000 cùng ngày | **Hai** phát hiện, không bù nhau; mỗi cái có chủ xử lý | số phát hiện = 2 |
| U30-05 | Bill đến muộn sau khi đã đóng | Lần kiểm mới được lập, **giữ lần cũ**; quyết định hiện hành bị đánh giá lại; **kỳ kế toán không tự mở** | lịch sử có đủ hai lần kiểm; trạng thái kỳ giữ nguyên |
| U30-06 | Mở lại ngày đã đóng bởi người không có quyền mở lại | Từ chối có `code/message/hint/help_code` (R-ERROR-UX); trạng thái giữ nguyên; có nhật ký | HTTP ≥ 400 + trạng thái không đổi |
| U30-07 | Hai người ký đóng đồng thời | Đúng **một** quyết định hiệu lực; người kia nhận xung đột | chạy song song, đếm quyết định hiệu lực = 1 |
| U30-08 | Đóng lại lần hai cùng điều kiện | Không tạo quyết định thứ hai (idempotent) | đếm bản ghi |
| U30-09 | Ngày đã nằm trong kỳ khoá (ACC2) | Đóng ngày không mở kỳ; sửa số vẫn chỉ qua chứng từ và Kernel | kỳ vẫn khoá sau mọi thao tác |
| U30-10 | Người ký hết ủy quyền đúng phút ký | Từ chối; quyền kiểm lại **tại lúc ký**, không dùng cache | biên phút: trước hết hạn đạt, sau hết hạn bị chặn |
| U30-11 | Mất nguồn / bằng chứng giữa lúc kiểm và lúc ký | Phiên bản mốc dữ liệu lệch ⇒ từ chối, buộc kiểm lại | so phiên bản trong cùng giao dịch |
| U30-12 | Cửa hàng không gửi gì (kể cả im lặng quá cửa sổ 30 ngày) | Hiện là **thiếu**, không phải 0 và không biến mất | đối chiếu `bl-08-kiem-cheo` (đang `it.fails`) |
| U30-13 | Ca bán qua nửa đêm | Thuộc ngày theo **lịch và múi giờ của cửa hàng**, không theo ngày máy chủ | bill 23:30 và 00:30 giờ VN |
| U30-14 | Cửa hàng đổi vùng ngày 01/01, bill 31/12 đến ngày 02/01 | Bill vào báo cáo lịch sử vùng cũ; người phụ trách hiện tại nhận việc theo chính sách bàn giao | hai cây tổ chức theo ngày |
| U30-15 | Đơn vị khác dùng cùng mã cửa hàng và ngày | Hoàn toàn độc lập | hai tenant |
| U30-16 | Hạn QR kích hoạt kiểm lại dù không có giao dịch mới | Quyết định đã đóng bị đánh giá lại khi hạn tới | giả lập đồng hồ |

## 3b. Ca × lớp đã chứng minh, và ánh xạ L1-C

<!-- [2026-12-23 01:37 PM Johnny Chu - Chu Hoàng Anh] BL-30 — đo lại cổng 23/12, bảng ca × lớp đã chứng minh, ánh xạ L1-C18…26, hợp đồng bản nháp cho lane 2/3/4 -->

Mô hình thuần (`apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts`, test `apps/api/test/bl-30-mo-hinh-dong-ngay.test.ts`) chỉ khoá **luật**. Cột "API thật" là thứ ca phải có để được ghi đạt; chưa có lớp nối nên **không ca nào đạt**. Mã L1-Cxx chỉ ghi trong chú thích test, không ghi trong tên test, để scoreboard không nạp test mô hình làm "đạt" (ERP10K §5: không tăng điểm bằng test thuần).

| Ca | Mô hình thuần | API thật | Ca lane 1 tương ứng |
|---|---|---|---|
| U30-01 | xanh (nêu đúng ô thiếu; kiểm vẫn "không lỗi chặn") | chưa | L1-C19 |
| U30-02 | xanh (trước/sau khi gỡ phát hiện) | chưa — cần BL-03 xanh để có "sau" thật | L1-C22 (một lần thu đếm một lần: thuộc cổng nguồn `StoreDaySourcePort`, chưa chứng minh ở mô hình) |
| U30-03 | xanh | chưa — chính sách chờ chủ (§4.1) | L1-C20 |
| U30-04 | xanh | chưa | L1-C21 |
| U30-05 | xanh (lần kiểm cũ giữ nguyên, thêm lần mới có lý do) | chưa | L1-C24 |
| U30-06 | xanh (quyền `pos:close-day-reopen`, phải có lý do, lý do vào lịch sử) | chưa — HTTP ≥ 400 + nhật ký | L1-C25 |
| U30-07 | xanh (rev) | chưa — đồng thời thật trong CSDL | — |
| U30-08 | xanh | chưa | — |
| U30-09 | xanh một phần (`opensPeriod` / `locksPeriod` luôn false) | chưa — kỳ khoá thật (ACC2) | L1-C25 (không mở kỳ), L1-C26 |
| U30-10 | xanh (câu từ chối nêu `pos:close-day`, hết hạn đúng phút) | chưa | L1-C23 |
| U30-11 | xanh | chưa — so phiên bản trong cùng giao dịch | — |
| U30-12 | xanh | chưa | — |
| U30-13 | xanh (mốc cắt cửa hàng; ca 22:00 → 02:00 là một ngày khi mốc cắt 04:00) | chưa | L1-C18 |
| U30-14 | — | chưa — cây tổ chức theo ngày | — |
| U30-15 | xanh (khoá có tenant) | chưa — hai tenant thật | — |
| U30-16 | xanh (`nextRecheckAt` + sự kiện `qr-due`; quá hạn chưa có tiền thì không đóng lại) | chưa — đồng hồ thật | L1-C20 |
| — | quyết định đóng lưu người · lúc ký · phiên bản · kết quả kiểm | chưa | L1-C23 |
| — | đủ nguồn không tự đóng; đóng không khoá kỳ | chưa — cần kết ca và khoá kỳ thật | L1-C26 |

## 3c. Hợp đồng bản nháp cho các lane (`store-day@0-nhap`)

<!-- [2026-12-23 01:37 PM Johnny Chu - Chu Hoàng Anh] BL-30 — đo lại cổng 23/12, bảng ca × lớp đã chứng minh, ánh xạ L1-C18…26, hợp đồng bản nháp cho lane 2/3/4 -->

Tệp `apps/api/src/phan-he/ke-toan/dong-ngay/contract.ts`, test `apps/api/test/bl-30-hop-dong.test.ts`. Chỉ kiểu + hàm thuần: không route, không bảng. Đổi được cho tới khi chủ chốt §4.

| Lane | Dùng | Nội dung |
|---|---|---|
| 3 (POS, sao kê) | `StoreDaySourcePort` — lớp nối phải cài | `expected` (quầy × ca × hình thức, kể cả cửa hàng im lặng) · `receivedKeys` (một lần thu hai đường = một ô, BL-03) · `findings` (mỗi chênh một dòng; QR chờ có `waitingUntil`) · `watermark` |
| 2 (màn hình) | `StoreDayView` qua `toView` | trạng thái · rev · ba kết quả tách nhau · `canClose` + `reasons` (đủ bốn trường R-ERROR-UX) · `nextRecheckAt` · lịch sử lần kiểm và quyết định |
| 4 (nghĩa vụ / Coverage) | `StoreDayDutySummary` qua `toDutySummary` | ba số riêng: thiếu · chặn · chờ; cửa hàng im lặng là thiếu, không phải 0 |

Mã lỗi đang dùng (nháp, chờ §4.4): `SOURCE_MISSING` · `CHECK_BLOCKING` · `SIGNER_NOT_AUTHORIZED` · `EVIDENCE_STALE` · `REV_CONFLICT` · `REOPEN_NOT_AUTHORIZED` · `REOPEN_REASON_REQUIRED` · `NOT_CLOSED`; `help_code` = `store_day_<mã viết thường>`.

## 4. Chờ chủ quyết (không tự chọn)

<!-- [2026-12-24 01:56 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt ma trận chính sách Store Day 24/12 (10 điểm); giờ chờ QR chưa chốt -->
<!-- [2026-12-24 02:00 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt giờ chờ QR: mặc định 24 giờ, cấu hình được -->
**Chủ đã chốt 24/12/2026** câu 1, 2, 3, 5: xem [STORE-DAY §7](STORE-DAY.md). Câu 1: giờ chờ QR mặc định 24 giờ, cấu hình được. **Còn mở: câu 4** (tên mã lỗi).

1. Chính sách đóng khi tiền QR còn trong hạn (U30-03): cho đóng kèm cờ `chờ`, hay giữ.
2. Ai có quyền mở lại ngày (U30-06) và có cần hai người không.
3. Đóng khi nguồn thiếu nhưng có biên bản xác nhận không bán / hủy hợp lệ: coi là đủ hay không.
4. Chốt tên mã lỗi cho U30-06/07/11 trong bảng mã lỗi chung.
5. Ma trận docType × phương thức × trạng thái ngày × chế độ cửa hàng: hiện POS (`modules/pos/api/ghi-so.ts`, docs/68) mặc định chốt ngày nhưng ghi ngay đơn ghi nợ / thu nợ, bill đến muộn của ngày đã chốt và cửa hàng ngoại lệ; BA-G3-1 bắt đầu ở trạng thái tắt. Trước khi nối mô hình vào luồng thật cần chủ chốt ma trận này (ERP10K §3). <!-- [2026-12-23 01:37 PM Johnny Chu - Chu Hoàng Anh] BL-30 — đo lại cổng 23/12, bảng ca × lớp đã chứng minh, ánh xạ L1-C18…26, hợp đồng bản nháp cho lane 2/3/4 -->

## 5. Chưa chứng minh được ở lượt này

Chưa chạy ca nào (chưa có mã). Mọi cột "Hiện trạng" lấy từ test và tài liệu trên `main` ngày 21/12, không phải từ chạy BL-30.

<!-- [2026-12-23 01:37 PM Johnny Chu - Chu Hoàng Anh] BL-30 — đo lại cổng 23/12, bảng ca × lớp đã chứng minh, ánh xạ L1-C18…26, hợp đồng bản nháp cho lane 2/3/4 --> Lượt 23/12: 29/29 test mô hình + hợp đồng xanh (`DATABASE_URL` Postgres cục bộ, `npx vitest run test/bl-30-`), `tsc` apps/api không còn lỗi ở tệp BL-30. Vẫn **chưa ca nào đạt ở API thật**; không nối luồng, không bật.
