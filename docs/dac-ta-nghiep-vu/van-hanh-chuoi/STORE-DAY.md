<!-- [2026-12-20 09:40 PM Johnny Chu - Chu Hoàng Anh] STORE-DAY — hội tụ Retail Sales Audit theo ngày của cửa hàng vào backlog đang có -->
# Store Day · Hội tụ Retail Sales Audit vào việc đang có

Bản đồ, **không** phải việc mới: không thêm engine, bảng, sợi Silk hay thuộc tính. Đo trên `main` 2fafe1db5 (20/12/2026).

## 1. Định danh

Một Store Day = **bộ sổ × cửa hàng × ngày kinh doanh theo lịch của cửa hàng**. Đi kèm: múi giờ, mốc cắt ngày, phiên bản chính sách, phạm vi nguồn dự kiến, dấu mốc đã nhận. Ca qua nửa đêm không tự chia theo ngày máy chủ.

Bốn việc khác nhau, không gộp: **kết ca** (tiền của một ca) · **đóng ngày** (Store Day) · **khoá kỳ** (ACC2) · **duyệt BCTC**.

## 2. Ba kết quả độc lập

| Kết quả | Câu hỏi | Đọc từ đâu | Đang thiếu |
|---|---|---|---|
| Độ đầy đủ nguồn | Đã nhận đủ mọi quầy, ca, hình thức chưa? | BL-08 (độ đủ dữ liệu cửa hàng), BL-07 (ca ↔ phiếu nộp) | BL-08, BL-07 chưa làm. Chưa có dữ liệu sao kê; thiết kế S048-23 nói rõ không đọc sao kê |
| Kết quả kiểm | Phần đã nhận có khớp không? | BL-02 (công nợ hai chiều), `docs/standard/cong-kiem.json`, `tests/conformance/diagnostics/quy-tac-silk.diag.mjs` | `quy-tac-silk` chỉ tuân thủ kiểm tra đồng nhất R-DIAG-9, không phải đối soát tiền |
| Quyết định đóng | Ai cho đóng, theo điều kiện nào? | BL-11, ACC2, M12, nhật ký, phiên bản | **Chưa có mục backlog nào cho "đóng ngày"** (BL-11 là khoá kỳ). Cần chủ quyết có thêm không |

99/100 quầy đều khớp vẫn là **chưa đủ nguồn**. Tiền QR chưa đến hạn báo có là **chờ**, quá hạn mới là phát hiện. Chênh +200.000 và −200.000 là **hai** phát hiện. Giao dịch đến muộn làm lần kiểm trước phải đánh giá lại, giữ bản cũ; không tự mở kỳ.

## 3. Ánh xạ

| Store Day cần | Mục đang có | Mô-đun | Trạng thái đo 20/12 |
|---|---|---|---|
| Đủ nguồn theo quầy, ca, hình thức | BL-08, BL-07 | M01, M07 | Chưa làm; BL-07 chờ L1-13 |
| Một lần thu một lần ghi | BL-03 (lane 1) | M08 | [Đề xuất](BL-03-DE-XUAT.md), lỗi đang mở |
| Tiền QR đã về chưa | S048-21 (xong), S048-23 (xong, #2229), BL-18 | M08 | S048-23 đối soát theo người chọn bill, chưa theo sao kê |
| Công nợ nội bộ từng chiều | BL-02 (đọc, xong); L3-01 (ghi) | M10 | D7, D8 xanh |
| Hàng treo, truy vết kho | BL-06, BL-19 | M09 | BL-06 đang làm |
| Một hồ sơ nhiều phát hiện, giao và kiểm lại | BL-05 | M05 | Chờ L1-07, L1-09 |
| Đúng người, đúng ghế | BL-04, BL-16, BL-17 | M03, M04 | H4 còn mở (§4) |
| Số theo cây đơn vị, khoá kỳ, loại trừ | BL-14, BL-11, BL-12 | M01, M12 | Chờ BL-02 / 06 / 08 |
| Cơ cấu đơn vị theo ngày | BL-15 | M02 | Chưa làm |
| Mua giao thẳng, vốn và chi phí nội bộ | BL-09, BL-10 | M06, M11 | Ngoài phạm vi ngày bán đầu tiên |

Sợi Silk tra trước khi làm, theo phạm vi: `sales.pos-line-money`, `cash.internal-transfer`, `accounting.posting-traceability`, `accounting.internal-unit-boundary` và các Trust Silk `trust.effect-uniqueness`, `trust.idempotency` (catalog ở open-silk).

## 4. H4 · người lập tự duyệt phiếu chuyển kho (BL-04)

Còn mở: `apps/api/test/kho01-pham-vi-theo-phia.test.ts` ca H4 vẫn là `it.fails` (tệp đạt 14/14). Chuỗi chặn:

1. L1-03 đã merge ở open-silk (#863) nhưng **chưa vào bản phát hành** (v0.9.8 không chứa).
2. Cần L1-16 (phát hành), L1-17 (nâng bản) và chuyển lệnh ký sang `ctx.authz.require` (PHASE-028 P4).
3. `apps/api/src/phan-he/kho/stock-transfers.ts` đang do BL-06 giữ chỗ; BL-04 vào sau.

Không sửa mã H4 trong đợt này.

## 5. Ba ca đầu

| Ca | Kết quả | Còn thiếu |
|---|---|---|
| D7 / D8 · BL-02 | Đạt: `bl-02-cong-no-noi-bo-hai-chieu.test.ts` 6/6 | Phần ghi (trả nợ, bù trừ) và quyền hai phía chưa đo ở lượt này |
| D10 · BL-03 | Tái hiện được: ghi 800.000 thay vì 400.000 | Chữ chốt |
| H4 · BL-04 | Còn mở | §4 |

## 6. Đã chốt trước khi làm BL-30

<!-- [2026-12-21 07:18 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt quyền đóng / mở lại ngày và nơi đặt mốc cắt ngày -->
Chủ dự án chốt ngày 21/12/2026:

| Điểm | Quyết định | Ca |
|---|---|---|
| Quyền | Hai quyền riêng: **cửa hàng trưởng đóng ngày**, **kế toán trưởng mở lại**. Có quyền đóng không kéo theo quyền mở lại | L1-C23, L1-C25 |
| Mốc cắt ngày | Đặt trong **cài đặt theo chi nhánh**, mặc định 00:00; cửa hàng bán qua đêm tự đổi (ví dụ 04:00); mỗi lần đổi có lịch sử | L1-C18 |
| Múi giờ <!-- [2026-12-25 09:40 AM Johnny Chu - Chu Hoàng Anh] BL-30-C18 — chủ chốt 25/12: Hoàng làm mốc cắt ở POS, múi giờ cố định +07:00 --> | **Cố định +07:00** (giờ Việt Nam) cho mọi cửa hàng; chưa có cài đặt múi giờ. Khoá mốc cắt `bizcity.pos.day_cutoff` (chi nhánh), POS áp khi lập chứng từ — việc L2-H9 của Hoàng | L1-C18 |

Chưa làm mã: BL-30 còn chờ BL-03.

## 7. Chính sách Store Day, chốt 24/12/2026

<!-- [2026-12-24 01:56 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt ma trận chính sách Store Day 24/12 (10 điểm); giờ chờ QR chưa chốt -->
Chủ dự án chốt ngày 24/12/2026, theo ma trận ở [kiểm toán ERP10K §8.1](../../audits/ERP10K-MATURITY-AUDIT-2026-12-24.md). Áp cho mọi cửa hàng bật Store Day. Dòng 5, 9, 10 nhắc lại §6.

| # | Điểm | Quyết định |
|---|---|---|
| 1 | Cờ | **Một cờ**, mặc định **bật** (giữ chốt 22/12 ở docs/68). BL-30 là bước kiểm và quyết định đứng trước bước chuyển sổ của POS; không dựng cơ chế thứ hai |
| 2 | Đóng và chuyển sổ | **Tách hai bước**: đóng ngày là quyết định, chuyển sổ là ghi; mỗi bước một trạng thái |
| 3 | Đơn ghi nợ, thu nợ tại quầy | **Ghi sổ ngay** (công nợ 131 đúng tức thời), vẫn tính là nguồn của ngày khi kiểm đủ và khi đối soát két / phiếu nộp |
| 4 | Bill đến sau khi ngày đã chốt | **Ghi ngay**, tạo lần kiểm mới, **bắt đánh giá lại** ngày đó; giữ lần kiểm cũ; không tự mở lại ngày |
| 5 | Mở lại ngày | **Kế toán trưởng, một người, bắt buộc lý do**; vào lịch sử; không mở kỳ |
| 6 | Tiền QR chưa báo có | **Cho đóng**, gắn cờ "chờ", kiểm lại khi tới hạn; quá hạn chưa có tiền thành phát hiện chặn. **Giờ chờ: mặc định 24 giờ, cấu hình được** — khoá `bizcity.pos.qr_wait_hours` (1–720 giờ, khai ở `modules/pos/settings.registry.json`), quản trị đổi ở HT13 (#2677) |
| 7 | Đơn mất mạng chờ duyệt | **Cho đóng**; đơn đó đi theo luật bill đến muộn (dòng 4) |
| 8 | Biên bản "không bán / huỷ hợp lệ" | **Coi là đủ nguồn** cho ô đó |
| 9 | Mốc cắt ngày | **Theo từng cửa hàng**, mặc định 00:00 (§6) |
| 10 | Người đóng ngày | **Cửa hàng trưởng**, chỉ cửa hàng mình, **gắn ghế** (`seat: 'required'`). Hoá đơn điện tử chưa phát hành: **chỉ cảnh báo**. Cửa hàng ngoại lệ ghi ngay: **vẫn đóng ngày** (kiểm, không chuyển sổ), **không vào pilot** |

<!-- [2026-12-24 02:00 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt giờ chờ QR: mặc định 24 giờ, cấu hình được -->
<!-- [2026-12-24 07:45 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHOT — chủ chốt phạm vi cổng ghi sổ và vai trò cửa hàng trưởng; tên mã lỗi giữ nguyên (Q-G4) -->
Tên mã lỗi U30-06/07/11 (BL-30-UAT §4 câu 4): **giữ nguyên** (chủ chốt 24/12, Q-G4).

### Phạm vi cổng ghi sổ, chốt 24/12/2026

Cổng chỉ giữ chứng từ POS sinh khi bán (khoá `pos:`) ở cửa hàng bật Store Day. Chủ dự án chốt ngày 24/12/2026:

| # | Điểm | Quyết định |
|---|---|---|
| 11 | Xác nhận tiền QR (`cash_transfer` của đối soát QR, ĐG-12) | **Ngoài cổng**: tiền đã về thì ghi ngay. QR chưa báo có xử lý ở bước kiểm đóng ngày (dòng 6) |
| 12 | Chứng từ kho: phiếu nhập / xuất, chuyển kho giữa cửa hàng, kiểm kê (ĐG-15) | **Ngoài cổng**. Kho lệch với bán hàng của cửa hàng × ngày thành **phát hiện** ở bước kiểm đóng ngày, không giữ bút toán kho |
| 13 | Phiếu bán nhập tay, voucher điểm, giữ hàng (ĐG-17) | **Ngoài cổng giai đoạn đầu** (không có quầy / ca / két để đối chiếu). Sau này chỉ đưa vào phiếu lập tại cửa hàng bật Store Day **và** thu tại két cửa hàng đó (thêm tiền tố vào phạm vi, không sửa cổng) |
| 14 | Vai trò cửa hàng trưởng (dòng 10) | **Vai trò mới**: đóng ngày (`pos:close-day`) **chỉ cửa hàng được giao** (theo phạm vi chi nhánh `bizcity.authz.branch_scope`), xem kết quả và phát hiện của ngày; **không** có quyền mở lại (`pos:close-day-reopen` giữ cho kế toán trưởng). Chủ chốt cách làm 24/12: **vai trò đơn vị** ở HT12, không thêm vai trò hệ thống (xem cách lập dưới bảng) |
| 15 | Một cơ chế đóng ngày (chủ chốt hội tụ 24/12) <!-- [2026-12-24 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU — chủ chốt hội tụ --> | **Hội tụ về lõi**: POS gửi chứng từ ngay lúc bán, Kernel giữ `pending`; cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day`; Kernel nghe `core.duty.signed` thì chuyển sổ, `core.duty.reopened` thì dừng; dữ liệu muộn ⇒ kiểm lại. Bỏ hàng chờ `cho_ghi_so` của POS sau khi cổng bật; BL-30 giữ cổng và lần chuyển, bỏ phần quyết định trùng lõi. Chia việc: [BL-30-HOI-TU-LANE-2.md](BL-30-HOI-TU-LANE-2.md) |

<!-- [2026-12-24 08:20 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHT — cách lập vai trò cửa hàng trưởng bằng vai trò đơn vị -->
**Lập vai trò "Cửa hàng trưởng"** (quản trị, HT12):
1. HT12 › Danh sách vai trò › thêm vai trò loại *công việc*, nền **Nhân viên** (`staff`); Cho `pos:close-day` (đóng ngày) và `documents:read` (xem kết quả, phát hiện của ngày). **Không** Cho `pos:close-day-reopen` (mở lại) và `documents:write` (chuyển sổ).
2. HT12 › Tài khoản: người đó vai trò chính **Nhân viên**, gán vai trò "Cửa hàng trưởng" **tại chi nhánh** cửa hàng mình.
3. Bật giới hạn theo chi nhánh (`bizcity.authz.branch_scope`).

Kết quả (ca API `apps/api/test/bl-30-cua-hang-truong.test.ts`): xem và đóng được ngày cửa hàng mình; không xem, không đóng được cửa hàng khác (kể cả khai header chi nhánh đang làm); không mở lại; không chuyển sổ.

### Nguồn bán lẻ ngoài POS (Kiot), chốt 01/01/2027

<!-- [2027-01-01 05:44 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — ghi quyết định của chủ dự án cho nguồn bán lẻ ngoài POS; chưa có mã -->
Ba điểm dưới đây chủ dự án **đã duyệt, chưa có mã**. Mã câu theo [trang 41 của Kiot](https://github.com/hoanganh8389/open-kiot/blob/main/docs/phases/P9-QUAN-TRI-CUA-HANG/41-CHUNG-TU-VA-NGAY-CUA-HANG.md).

| # | Mã | Quyết định |
|---|---|---|
| 16 | V2-D-2 | Nguồn đã khai có chốt ngày mà thiếu phạm vi hoặc cấu hình: **giữ chờ và báo**, không cho qua. Quầy vẫn bán |
| 17 | V2-D-3 | Giờ cắt ngày của cửa hàng Kiot do **Kiot giữ** và gửi kèm bảng kê ngày. Kế toán thấy khác thì báo. Dòng 9 vẫn đúng cho POS |
| 18 | V2-D-4 | Thiếu đơn so với bảng kê: **không ai được chốt vượt**. Đơn mất mạng đã khai lý do tính là "muộn" (dòng 4, 7), không phải "thiếu" |

**Chờ kế toán trưởng ký, chưa áp dụng (V2-D-1):** đơn chờ tiền QR cũng chờ chốt ngày mới vào sổ. Chủ dự án đồng ý hướng này. Ký xong mới sửa dòng 11; tới lúc đó dòng 11 giữ nguyên.

**Hôm nay cổng chưa giữ chứng từ nào của Kiot.** Xem R17, R18 ở sợi `sales.pos-store-day-realtime`.

### Nguồn bán không quầy (Open CRM), đề xuất 01/01/2027

<!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chính sách ngày cho Open CRM; đề xuất, có hiệu lực khi chủ dự án gộp PR; chưa có mã -->
Chủ dự án đã quyết: đơn Open CRM đi thẳng sang Kế toán, **qua phễu trước khi ghi sổ**. Bảng dưới là cách áp quyết định đó. <!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1 có mã --> <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã --> Dòng 19, 20, 21, 24 có mã, bật / tắt qua API và **chưa bật cho sổ nào**; sổ thật chưa bật được; dòng 22, 23, 25 chưa có mã. Chỉ áp cho nguồn `cake`; dòng 1–18 giữ nguyên cho POS và Kiot. Chi tiết và ví dụ số: [NGUON-CRM-STORE-DAY](NGUON-CRM-STORE-DAY.md).

| # | Điểm | Đề xuất cho Open CRM | Khác quầy |
|---|---|---|---|
| 19 | Đơn chưa thu đủ, phiếu thu, phiếu trả | **Chờ đóng ngày** | Dòng 3 ghi ngay |
| 20 | Chứng từ tới sau khi ngày đã đóng | **Chờ**, ngày phải kiểm lại; đóng lại mới ghi | Dòng 4 ghi ngay |
| 21 | Ngày của Open CRM | **Phần ngày riêng** ở cùng chi nhánh; không kéo theo và không chặn ngày quầy (chủ chốt 2027-01-02, Q-CRM-1) <!-- [2027-01-02 12:45 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chủ dự án trả lời Q-CRM-1, Q-CRM-2 --> | Quầy giữ một dòng ngày |
| 22 | Căn cứ đủ | Bảng kê ngày theo kênh, có phiên bản từng chứng từ. Không có quầy, ca. Thiếu thì không ai được vượt | Như dòng 18 |
| 23 | Khách chưa khớp chắc | **Chờ** (`KH-HOLD`), kế toán chọn khách; còn đơn như vậy thì chưa đóng được ngày | Quầy chưa áp |
| 24 | Nguồn chưa bật | **Từ chối, không lưu.** Mặc định tắt, bật theo chi nhánh, có ngày bắt đầu | Dòng 16 áp khi đã bật mà cấu hình lỗi |
| 25 | Người đóng, người mở lại | Như dòng 5, 10: `pos:close-day`, `pos:close-day-reopen` | Không |

Thứ tự làm sau chốt: viết ca API U30 theo từng dòng; nối mô hình BL-30 vào luồng chốt ngày của POS chỉ sau G1 + G2 (ERP10K §3).
