<!-- [2026-11-30 02:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: phiếu bảng điều hành theo kênh bán (checklist dòng 21) — BH16 thêm thẻ số so kỳ, thẻ "Theo kênh" có biểu đồ, lãi gộp theo kênh (tạm tính), trần 92 ngày; máy bán khối "Theo kênh" không giá vốn (đóng góp) -->
# NT-BH-075 · Bảng điều hành theo kênh bán

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (nâng màn **BH16 Tổng quan bán lẻ**, chỉ đọc); đọc thêm module `phieu-ban` (phiếu bán / trả BH10, BH11) qua action đọc; giá vốn tháng `bizcity_read.monthly_unit_costs`. Máy bán POS (open-pos, PR riêng): khối "Theo kênh" ở màn Tổng quan shop |
| Mục được giao | Checklist "danh gia lai 28-11" tab Banhang-CTKM **dòng 21** (báo cáo thống kê nhanh dạng BI theo kênh bán hàng) |
| Ngày tạo | 30/11/2026 |
| Trạng thái | **Chờ nghiệm thu** (code + test xong 30/11/2026) — đã chốt 30/11/2026 (Hoàng chốt KB1–KB4 theo đề xuất). Các chỗ **"chọn tạm, chờ Hoàng chốt"** ở §5 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/102-DE-XUAT-BAO-CAO-KHACH-NHOM-KENH-CANH-BAO.md` §3 + "Chốt 30/11, đợt 2"; BH22 Kênh bán hàng (NT-BH-031); BH16 (NT-BH-008); giá vốn tháng + tạm tính của BH24 (NT-BH-068 A3, T5); khách mới toàn hệ thống (NT-BH-071 KH2); phạm vi chi nhánh (NT-BH-055) | (đề xuất — tệp ở nhánh code)

## 1. Vì sao cần

- BH16 và BH22 đã có số theo kênh nhưng đều là bảng: không có thẻ số so kỳ trước, không biểu đồ, không đơn trung bình, số khách, khách mới, lãi gộp theo kênh.
- API của BH16 đã trả số theo kênh (`bySaleSource`) nhưng màn chưa hiện.
- Máy bán có "Theo nguồn bán" (doanh thu, số đơn) nhưng không so kỳ trước, không đơn trung bình.

## 2. Làm

| # | Việc | Chỗ |
|---|---|---|
| A1 | Action đọc `pos.admin.dashboard` (`GET /api/v1/m/pos/admin/dashboard`, quyền `pos:report` như cũ) thêm tham số: `view` (`overview` mặc định = như cũ; `channels` = bảng điều hành theo kênh), `compare` (`month` mặc định = cùng kỳ tháng trước; `prev` = kỳ liền trước cùng độ dài; `year` = cùng kỳ năm trước), `kind` (`online` / `offline`, trống = mọi kênh). Không thêm action, không đổi bảng | `modules/pos/api/actions/admin-dashboard.ts` |
| A2 | **Kỳ tối đa 92 ngày** (KB4): kỳ dài hơn → máy chủ trả `VALIDATION_ERROR` (400) câu báo *"Tổng quan bán lẻ xem tối đa 92 ngày một lần (đang chọn N ngày) — thu hẹp kỳ"*; từ ngày sau đến ngày → 400 | `admin-dashboard.ts` |
| A3 | **Kỳ so sánh** (KB2): cùng kỳ tháng trước = lùi một tháng từng ngày (ngày không có ở tháng trước → ngày cuối tháng; đến ngày là cuối tháng → cuối tháng trước); kỳ liền trước = cùng số ngày, kết thúc hôm trước "từ ngày"; cùng kỳ năm trước = lùi 12 tháng (cùng quy tắc). Mũi tên ↑↓ = (kỳ này − kỳ so) ÷ kỳ so × 100, làm tròn 1 số lẻ; kỳ so = 0 → "mới" (không có %) | `modules/pos/api/domain/channel-dashboard.ts` (`compareRange`, `pctChange`) | (đề xuất — tệp ở nhánh code)
| A4 | `view=overview`: như cũ (chỉ đơn máy bán) + khối `compare` (số đơn, doanh thu, trả hàng, thuần, đơn TB của kỳ so) để thẻ số có mũi tên — gọi lại hàm `adminDashboard` cho kỳ so, không sửa `admin.ts` | `admin-dashboard.ts` |
| A5 | `view=channels` — gộp **đơn máy bán + phiếu bán / trả BH10, BH11 đã duyệt** (như BH22), mỗi kênh: số đơn, doanh thu (gồm thuế, sau khuyến mại), khuyến mại, trả hàng, **thuần** = doanh thu − trả hàng, **đơn TB** = doanh thu ÷ số đơn, **số khách**, **khách mới**, tỷ trọng thuần, thuần kỳ so + % thay đổi; **doanh thu chưa thuế**, **giá vốn**, **lãi gộp**, **% lãi gộp**, số dòng tạm tính / chưa có giá vốn (KB3). Kèm: thẻ số tổng (thêm **% online** = thuần kênh online ÷ thuần), doanh thu theo ngày tách online / offline, mỗi kênh top 10 mặt hàng + từng cửa hàng | `modules/pos/api/channel-dashboard.ts`, `domain/channel-dashboard.ts` | (đề xuất — tệp ở nhánh code)
| A6 | **Giá vốn** = SL quy ĐVT nhỏ nhất × **giá vốn bình quân tháng** của cửa hàng (tháng của ngày chứng từ); tháng chưa tính → tháng gần nhất có giá, ghi **"tạm tính"**; không tháng nào → "chưa có giá vốn" (tính 0, đếm dòng). Dùng lại hàm của NT-BH-068 (`costLookup`, đọc giá vốn tháng, tỉ lệ ĐVT phiếu BH10), không viết lại | `modules/pos/api/promo-cost.ts` (mở hai hàm đọc dùng chung), `domain/promo-cost.ts` | (đề xuất — tệp ở nhánh code)
| A7 | Phiếu BH10 trả thêm **tiền chưa thuế của dòng** cho module pos (action đọc `phieu-ban.customer.docs` có sẵn, thêm trường, không đổi trường cũ) — để tính doanh thu chưa thuế của lãi gộp | `modules/phieu-ban/api/store.ts` |
| W1 | Màn **BH16** hai thẻ: **Tổng quan** (như cũ, thẻ số có mũi tên so kỳ) · **Theo kênh**: hàng thẻ số (Doanh thu thuần, Số đơn, Đơn TB, Số khách, Khách mới, % online, Lãi gộp) có mũi tên; biểu đồ (1) **thanh ngang** thuần theo kênh xếp hạng + tỷ trọng, (2) **cột chồng** doanh thu theo ngày online / offline, (3) **bảng nhiệt** kênh × cửa hàng; bảng kênh (cột ở A5, chú thích rê chuột từng cột, Xuất Excel); bấm kênh → top 10 mặt hàng + từng cửa hàng của kênh. Bảng tham số thêm ô **So với** (3 lựa chọn) và **Loại kênh**. Nút sang **BH24 Chi phí khuyến mại** và **BH22 Kênh bán hàng**. Biểu đồ tự vẽ (CSS), không thêm thư viện | `modules/pos/web/screens/TongQuanPage.tsx` |
| H1 | Hướng dẫn màn | `docs/huong-dan/pos-tong-quan.md` |
| A8 | (T6, chốt 30/11) Tổng quan máy bán `pos.report.dashboard` (và `view=overview` của BH16): mỗi dòng `bySaleSource` thêm **`returns`** = tiền hoàn phiếu trả trong kỳ (ngày trả, cửa hàng nhận trả) theo **kênh của đơn gốc**, **`net`** = `total − returns`; trường cũ giữ nguyên. Kênh chỉ có trả trong kỳ vẫn có dòng (0 đơn, thuần âm) | `modules/pos/api/domain/shifts.ts`, `modules/pos/api/shifts.ts`, `modules/pos/api/admin.ts` |
| P1 | **Máy bán** (open-pos, PR riêng `feat/pos-tong-quan-kenh`): màn Tổng quan shop, khối "Theo nguồn bán" thành **"Theo kênh"**: mỗi kênh **thuần** (doanh thu − trả hàng, khớp BH16 — T6), số đơn, đơn TB, trả hàng, tỷ trọng thuần (thanh ngang), thuần kỳ so + mũi tên; ô **So với** (cùng kỳ tháng trước mặc định / kỳ liền trước / cùng kỳ năm trước). Chỉ shop của vé (`pos.report.dashboard`, gọi thêm một lần cho kỳ so). **Không giá vốn, không lãi gộp** | `tgs_pos/react/src/features/overview/**`, `react/openapi/pos.yaml`, `react/src/api/schema.d.ts` | (đề xuất — tệp ở nhánh code)

**Không làm (đợt này):** bảng tổng hợp ban đêm (KB4 — để sau); lọc nhóm / loại khách ở BH16 (đã có ở BH22, NT-BH-071); xem dài hơn 92 ngày "theo tháng"; lọc kênh ở BH24 (nút chỉ mở BH24).

## 3. Các bước nghiệm thu (thử trên máy local)

1. Có sẵn đơn máy bán ở hai kênh (một kênh online, một kênh offline), một phiếu trả, khách có mã + khách lẻ, trong tháng này và tháng trước; giá vốn tháng trước đã tính (ACC — Tính giá xuất kho).
2. BH16 → thẻ **Tổng quan**: thẻ Số đơn / Doanh thu / Đơn TB / Trả hàng / Thuần có dòng "so cùng kỳ tháng trước" + ↑↓ %.
3. Thẻ **Theo kênh**: số từng kênh khớp BH22 cùng kỳ (số đơn, doanh thu, khuyến mại, trả hàng, thực thu = thuần).
4. Đổi ô **So với** sang "Kỳ liền trước" rồi "Cùng kỳ năm trước" → dòng kỳ so đổi ngày, % đổi theo.
5. Cột **Lãi gộp**: kỳ tháng đã tính giá vốn — không chữ "tạm tính"; kỳ có ngày tháng này (chưa tính) — ghi "tạm tính N".
6. Chọn kỳ 01/08–30/11 (122 ngày) → dòng báo đỏ ngay dưới bảng tham số "Tổng quan bán lẻ xem tối đa 92 ngày một lần (đang chọn 122 ngày) — thu hẹp kỳ", không treo máy.
7. Máy bán → Tổng quan: khối **Theo kênh** chỉ shop đang đăng nhập; không có cột giá vốn / lãi gộp. Kênh có trả hàng: số hiện là thuần (ví dụ Zalo bán 650.000, trả 325.000 → hiện 325.000).
8. Tài khoản thiếu `pos:report` → máy chủ trả 403, không thấy menu BH16.

## 4. Số liệu mong đợi (test)

Dữ liệu mẫu (cửa hàng CN01; mặt hàng SUA075 thuế 8 %, giá 216.000 gồm thuế = 200.000 chưa thuế; giá vốn tháng trước (T−1) = 150.000 / hộp, tháng T−2 và tháng này chưa tính; khách K1 mua lần đầu ở T−1, khách K2 mua lần đầu ở T−2):

| Chứng từ | Ngày | Kênh | Khách | Nội dung |
|---|---|---|---|---|
| O1 (máy bán) | T−1 ngày 05 | Gần shop (offline) | K1 | SUA075 × 2 = 432.000 |
| O2 (máy bán) | T−1 ngày 06 | TMĐT-Shopee (online) | K2 | SUA075 × 1 = 216.000 |
| O3 (máy bán) | T−1 ngày 07 | TMĐT-Shopee (online) | khách lẻ | SUA075 × 1 = 216.000 |
| R1 (phiếu trả máy bán) | T−1 ngày 08 | (kênh của O1) | K1 | trả 1 SUA075 của O1 — hoàn 216.000 (200.000 chưa thuế) |
| P1 (máy bán) | T−2 ngày 15 | Gần shop | K2 | SUA075 × 1 = 216.000 |
| O4 (máy bán) | hôm nay | Gần shop | K1 | SUA075 × 1 = 216.000 |

| Ca | Kết quả | Test |
|---|---|---|
| Kỳ T−1 01–20, so cùng kỳ tháng trước (T−2 01–20) — thẻ số | doanh thu 864.000 · trả 216.000 · **thuần 648.000** (kỳ so 216.000, **↑ 200 %**) · 3 đơn (kỳ so 1, ↑ 200 %) · đơn TB 288.000 · **2 khách** · **khách mới 1** (K1) · **% online 66,7** · chưa thuế 600.000 · giá vốn 450.000 · **lãi gộp 150.000 (25 %)** | `apps/api/test/nt-bh-075-bang-dieu-hanh-kenh.test.ts` | (đề xuất — tệp ở nhánh code)
| Kênh Gần shop | 1 đơn · 432.000 · trả 216.000 · thuần 216.000 · đơn TB 432.000 · 1 khách · 1 khách mới · chưa thuế 400.000 − 200.000 = 200.000 · giá vốn 2 × 150.000 − 1 × 150.000 = 150.000 · lãi gộp 50.000 (25 %) · kỳ so 216.000 → **0 %** | như trên |
| Kênh TMĐT-Shopee | 2 đơn · 432.000 · thuần 432.000 · đơn TB 216.000 · 1 khách (khách lẻ không đếm) · 0 khách mới · giá vốn 300.000 · lãi gộp 100.000 (25 %) · kỳ so 0 → **"mới"** (không %) | như trên |
| Tỷ trọng thuần | Shopee 66,7 % · Gần shop 33,3 % (thanh ngang xếp Shopee trước) | như trên |
| Theo ngày | ngày 05: offline 432.000; ngày 06: online 216.000; ngày 07: online 216.000 | như trên |
| Kỳ liền trước (`compare=prev`) | kỳ so = 20 ngày cuối tháng T−2 (gồm ngày 15) → thuần kỳ so 216.000 | như trên |
| Cùng kỳ năm trước (`compare=year`) | kỳ so = T−1 01–20 năm trước → 0, mọi % "mới" | như trên |
| Lọc `kind=online` | chỉ Shopee: thuần 432.000 · 2 đơn · % online 100 | như trên |
| Kỳ tháng này (01 → hôm nay) | O4: lãi gộp 216.000/1,08 − 150.000 = 50.000 · **tạm tính 1** (giá tháng T−1) | như trên |
| Kỳ > 92 ngày | 400 `VALIDATION_ERROR`, câu báo "tối đa 92 ngày" | như trên |
| `view=overview` | như cũ + `compare`: kỳ so T−2 01–20: 1 đơn · 216.000 | như trên |
| Thiếu `pos:report` | 403 | như trên |
| Hàm thuần: kỳ so (cuối tháng, 29–31, năm nhuận), % thay đổi, gộp kênh (đơn máy bán + phiếu BH10, trả hàng theo kênh đơn gốc, khách đếm một lần, giá vốn tạm tính / chưa có) | khớp từng số | `modules/pos/test/bang-dieu-hanh-kenh.test.ts` | (đề xuất — tệp ở nhánh code)
| Máy bán (máy chủ, T6): CN01 kỳ T−1 01–20 — Gần shop doanh thu 432.000 · trả 216.000 · **thuần 216.000**; Shopee thuần 432.000 | khớp từng số | `apps/api/test/nt-bh-075-bang-dieu-hanh-kenh.test.ts`, `modules/pos/test/bang-dieu-hanh-kenh.test.ts` (Zalo 650.000 − 325.000 = 325.000; kênh chỉ có trả → thuần âm) | (đề xuất — tệp ở nhánh code)
| Máy bán: kỳ so, % thay đổi, dòng theo kênh (thuần, đơn TB, tỷ trọng thuần, kênh chỉ có ở kỳ so) | khớp từng số | `tgs_pos/react/src/features/overview/overview.test.ts` | (đề xuất — tệp ở nhánh code)

## 5. Chọn tạm, chờ Hoàng chốt

<!-- [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: Hoàng chốt T1 (giữ), T6 (đổi: máy bán hiện thuần theo kênh, mở trả hàng theo kênh ở pos.report.dashboard) (đóng góp) -->
**Hoàng chốt 30/11/2026:** T1 **giữ** (lãi gộp có trừ giá vốn quà). T6 **đổi theo (b)**: máy bán hiện thuần theo kênh (đã trừ trả hàng, khớp BH16) — làm ở A8 / P1. T2–T5 giữ như chọn tạm (chưa có ý kiến khác).

| Mã | Chọn tạm | Phương án khác | Lý do chọn |
|---|---|---|---|
| T1 (**chốt: giữ**) | **Lãi gộp** = doanh thu **chưa thuế** sau trừ hàng trả − **giá vốn mọi dòng xuất** (gồm cả quà, trừ hàng trả về). Ví dụ đơn 432.000 (400.000 chưa thuế) tặng 1 quà giá vốn 20.000, hàng giá vốn 300.000 → lãi gộp 80.000 | (b) không trừ giá vốn quà (quà xem ở BH24) | Quà đã xuất kho cho đơn của kênh đó — kênh tặng nhiều thì lãi thật thấp hơn |
| T2 | **Đơn TB** = doanh thu (trước trừ trả) ÷ số đơn | (b) thuần ÷ số đơn | Như "giá trị đơn trung bình" thường dùng; trả hàng xem ở cột riêng |
| T3 | **Số khách** chỉ đếm khách có mã (khách lẻ không đếm). **Khách mới** = lần mua đầu trên toàn hệ thống nằm trong kỳ (như BH23); một khách mua hai kênh đếm ở cả hai dòng kênh, dòng tổng đếm một lần | (b) khách mới chỉ tính ở kênh của lần mua đầu | Theo KH2 đã chốt; dòng tổng không trùng |
| T4 | Thẻ **Theo kênh** gồm đơn máy bán **và** phiếu BH10 (cùng số BH22); thẻ **Tổng quan** giữ như cũ chỉ đơn máy bán | (b) cả hai chỉ đơn máy bán | Bảng điều hành theo kênh phải khớp BH22 |
| T5 | Biểu đồ theo ngày dùng **doanh thu trước trừ trả** (ngày có trả hàng nhiều không ra cột âm) | (b) thuần theo ngày | Cột chồng không vẽ được số âm |
| T6 (**chốt: đổi sang (b)**) | ~~Máy bán: doanh thu theo kênh chưa trừ trả hàng~~ | **(b) mở thêm trả hàng theo kênh ở `pos.report.dashboard`, máy bán hiện thuần** — đã làm (A8, P1) | Hoàng chốt 30/11: số máy bán phải khớp BH16 |

## 6. Mặc định đã áp (rà khi nghiệm thu)

| Mã | Mặc định | Lý do |
|---|---|---|
| D1 | Kỳ theo **ngày bán** (đơn máy bán), **ngày phiếu** (BH10 / BH11), **ngày trả** (phiếu trả, kênh của đơn gốc) | Như BH22 |
| D2 | Chỉ đơn máy bán **hoàn tất**, phiếu BH10 / BH11 **đã duyệt** | Như BH22 |
| D3 | Phạm vi chi nhánh của người xem áp cho BH16 (cả hai thẻ): người có vai trò theo chi nhánh chỉ thấy cửa hàng trong phạm vi | Như BH22, BH23, BH24 (NT-BH-055) |
| D4 | Module phiếu bán chưa bật / người xem thiếu quyền đọc → thẻ Theo kênh chỉ đơn máy bán, ghi chú dưới bảng | Như BH22 |
| D5 | Giá vốn chỉ ở open-ketoan (quyền `pos:report`; vé máy bán không có quyền này) | Luật "máy bán không hiện giá vốn" |

## 7. Kết quả chạy

<!-- [2026-11-30 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: điền kết quả chạy test + thử giao diện trên máy local (đóng góp) -->
Chạy 30/11/2026, nhánh `feat/nt-bh-075-bang-dieu-hanh-kenh` đã gộp `origin/dev` + `origin/main` mới nhất; máy bán nhánh `feat/pos-tong-quan-kenh` (open-pos).

| Kiểm | Kết quả |
|---|---|
| `modules/pos` vitest (gồm `bang-dieu-hanh-kenh.test.ts`) | 31 tệp · 267 ca đạt (sau T6) |
| `apps/api/test/nt-bh-075-bang-dieu-hanh-kenh.test.ts` (CSDL test) | 7 / 7 đạt — khớp từng số §4 (thêm ca T6) | (đề xuất — tệp ở nhánh code)
| Test cũ liên quan (NT-BH-007 tổng quan máy bán, 008 BH16, closing, 031 BH22, 068 BH24, 071) | đạt (7 tệp · 52 ca cùng test 075) |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `npx bizcity module check pos` | ĐẠT |
| selfcheck (trước khi đẩy) | 0 đỏ mới do nhánh (đỏ có sẵn trên main không tính) |
| Kiểu (tsc) `modules/pos`, `modules/phieu-ban`, `apps/api` ở tệp của nhánh | 0 lỗi |
| Máy bán (open-pos) vitest / tsc / eslint | 108 tệp · 1031 ca đạt / 0 lỗi / 0 lỗi |

Thử giao diện (Docker trên máy local, bản `origin/dev` + nhánh; ảnh ở thư mục thử của phiên):

| Bước §3 | Kết quả |
|---|---|
| 2 — thẻ Tổng quan có mũi tên so kỳ | Đạt: Số đơn 142 (kỳ so 2, ↑ 7.000 %), Đơn TB 297.215 (↓ 8,5 %), Trả hàng "mới" khi kỳ so 0 |
| 3 — thẻ Theo kênh khớp BH22 | Đạt: tháng 11 và tháng 10, từng kênh số đơn / doanh thu / khuyến mại / trả hàng / thuần khớp BH22 từng đồng (tháng 11: 150 đơn, thuần 36.787.167) |
| 4 — đổi So với | Đạt: tháng trước 01/10–31/10; kỳ liền trước 02/10–31/10; năm trước 01/11–30/11/2025 (mọi thẻ "mới") |
| 5 — lãi gộp | Đạt: tháng 11 đã tính giá vốn → không "tạm tính"; tháng 10 chưa tính → "tạm tính 2", lãi gộp 130.424 (21,7 %) |
| 6 — kỳ 122 ngày | Đạt: 400, dòng báo đỏ "xem tối đa 92 ngày một lần (đang chọn 122 ngày)" |
| 7 — máy bán khối Theo kênh | Đạt: chỉ CN02 (shop của vé), doanh thu · tỷ trọng · đơn TB · kỳ so + mũi tên, 3 lựa chọn So với; không chữ "giá vốn" / "lãi gộp" trên màn |
| 7 (T6, sau chốt 30/11) — máy bán có trả hàng | Đạt: CN02 hôm nay đơn Zalo 2 lon 650.000, trả 1 lon 325.000 → khối Theo kênh Zalo **325.000** (14,9 %, "trả 325.000"); Gần shop 2.175.000 − 317.500 = 1.857.500 — khớp BH16 thẻ Theo kênh cùng ngày từng đồng |
| 8 — thiếu `pos:report` | Đạt ở test API (403) |

