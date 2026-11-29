<!-- [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: phiếu quyết toán quà theo khách / từng lần nhận (checklist dòng 50) — màn BH25 ở open-ketoan, chi tiết + tổng hợp, giá bán lẻ + giá vốn tháng (đóng góp) -->
# NT-BH-069 · Quyết toán quà theo khách / từng lần nhận

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (màn mới **BH25 Quyết toán quà**, chỉ ở open-ketoan); đọc phiếu bán / trả BH10 / BH11 qua action `phieu-ban.customer.docs` |
| Mục được giao | Checklist "danh gia lai 28-11" tab Banhang-CTKM **dòng 50** (báo cáo quyết toán quà chi tiết theo từng khách và từng lần nhận theo giai đoạn của shop / CN / công ty). Dòng 49 (nợ quà): **không làm** — giữ chốt 05/11, nhắc lại 29/11 |
| Ngày tạo | 29/11/2026 |
| Trạng thái | **Chờ nghiệm thu** — đã chốt 29/11/2026 (Hoàng chốt C0, C11, C13, C14). Các chỗ **"chọn tạm, chờ Hoàng chốt"** ở §5 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/99-DE-XUAT-NO-QUA-QUYET-TOAN-QUA.md` mục "Hoàng chốt 29/11/2026"; NT-BH-034 (báo cáo khách, giá trị quà theo giá bán); NT-BH-038 (quà trả theo phiếu trả); NT-BH-068 (giá vốn quà bình quân tháng / tạm tính — dùng chung phần đọc) | (đề xuất — tệp ở nhánh code)

## 1. Vì sao cần

- Quyết toán quà với hãng / nội bộ cần biết **ai nhận, nhận lúc nào, ở shop nào, theo chương trình nào, mã quà gì, bao nhiêu**. BH23 chỉ có tổng quà của khách (số lượng, giá bán); BH18 chỉ có số quà theo chương trình, không có khách, không có mã quà.
- Quà trả lại (khách trả hàng kèm quà) phải trừ ra.

## 2. Làm

| # | Việc | Chỗ |
|---|---|---|
| Q1 | Nguồn (C11): **dòng quà trên chứng từ bán** — đơn máy bán hoàn tất (`mod_pos.orders`, cả bill Z) và phiếu bán BH10 đã duyệt (`phieu-ban.customer.docs`); **trừ phiếu trả** (phiếu trả máy bán theo dòng đơn gốc, phiếu trả BH11 đã duyệt): quà trả lại là **dòng âm**. Dòng quà = dòng có cờ quà hoặc dòng 0đ (như BH23); quà đổi điểm (`lp:`) có chương trình "Đổi điểm" | `modules/pos/api/promo-cost.ts` (`giftMoves`), `modules/pos/api/domain/promo-cost.ts` | (đề xuất — tệp ở nhánh code)
| Q2 | Action đọc `pos.report.gift-settlement` (`GET /api/v1/m/pos/reports/gift-settlement`, quyền `pos:report`). **Bản chi tiết** (`view=detail`): mỗi dòng một mã quà trên một chứng từ — ngày, cửa hàng, khách (mã, tên, SĐT), số chứng từ (đơn gốc với phiếu trả), loại (nhận / trả lại), chương trình (mã, tên), mã quà, tên quà, ĐVT, số lượng, số lượng quy ĐVT nhỏ nhất, giá bán lẻ, trị giá bán lẻ, đơn giá vốn, giá vốn (tháng / **tạm tính**) | `modules/pos/api/actions/report-gift-settlement.ts` | (đề xuất — tệp ở nhánh code)
| Q3 | **Bản tổng hợp** (`view=summary&groupBy=customer|program|sku|shop`): số lần nhận, SL nhận, SL trả lại, SL thực nhận (ĐVT nhỏ nhất), trị giá bán lẻ, giá vốn, số dòng tạm tính / chưa có giá vốn | `domain/promo-cost.ts` (`settlementSummary`) | (đề xuất — tệp ở nhánh code)
| Q4 | Lọc: kỳ, cửa hàng (nhiều), chương trình (mã / tên, gõ một phần), khách (mã / tên / SĐT, gõ một phần), mã quà, nguồn quà (khuyến mại / đổi điểm) | như trên |
| Q5 | Giá vốn (C13): đơn giá vốn bình quân tháng của cửa hàng (`bizcity_read.monthly_unit_costs`); tháng chưa tính → tháng gần nhất có giá, ghi "tạm tính" — **cùng hàm với NT-BH-068** | `domain/promo-cost.ts` (`costLookup`) | (đề xuất — tệp ở nhánh code)
| W1 | Màn **BH25 Quyết toán quà** `/app/pos/quyet-toan-qua` (menu Bán hàng → Báo cáo → Bán hàng), hai kiểu xem Chi tiết / Tổng hợp; **Xuất Excel** cả hai bản (nút Xuất của bảng — định dạng chuẩn của phần mềm, như BH23). **Không có bản trên máy bán** (C13) | `modules/pos/web/screens/QuyetToanQuaPage.tsx`, `modules/pos/web/index.tsx`, `apps/web/src/layout/menu-gon.ts` | (đề xuất — tệp ở nhánh code)
| H1 | Hướng dẫn màn | `docs/huong-dan/pos-quyet-toan-qua.md` | (đề xuất — tệp ở nhánh code)

**Không làm:** nợ quà (C0); bản trên máy bán (C13); mẫu Excel riêng theo hãng (C14 — làm khi có mẫu của hãng).

## 3. Các bước nghiệm thu (thử trên máy local)

1. Có sẵn đơn máy bán có quà theo chương trình (có khách có SĐT), một đơn quà đổi điểm, một phiếu bán BH10 có quà, một phiếu trả kèm quà.
2. BH25, kỳ tháng 11, kiểu **Chi tiết** → mỗi dòng một lần nhận (đúng ngày, shop, khách, SĐT, số chứng từ, chương trình, mã quà, SL); dòng phiếu trả ghi "Trả lại", SL âm.
3. Cột giá vốn = SL quy ĐVT nhỏ nhất × đơn giá vốn tháng; tháng chưa tính → "tạm tính".
4. Kiểu **Tổng hợp** theo Khách → mỗi khách: số lần nhận, SL nhận, trả lại, thực nhận, trị giá, giá vốn; đổi nhóm theo Chương trình / Mã quà / Cửa hàng.
5. Bấm **Xuất Excel** ở cả hai bản → tệp mở được, đúng cột.
6. Tài khoản thiếu `pos:report` → 403.

## 4. Số liệu mong đợi (test)

Cùng dữ liệu mẫu NT-BH-068 §4 (giá bán lẻ QUA1 tại CN01 = 25.000 / hộp, 90.000 / lốc; giá vốn tháng 11 = 20.000 / hộp). Khách: D2, R1 khách K1 (SĐT 0909000001); P1 khách K3; D4 khách K2.

| Ca | Kết quả | Test |
|---|---|---|
| Chi tiết kỳ 11 | 4 dòng: D2 06/11 K1 KM-B QUA1 +2 hộp, bán lẻ 50.000, giá vốn 40.000 · D4 07/11 K2 Đổi điểm QUA1 +1, 25.000, 20.000 · P1 08/11 K3 KM-B QUA1 +1 lốc (= 4 hộp), 90.000, 80.000 · R1 10/11 K1 KM-B QUA1 **−1** "Trả lại" (đơn gốc D2), −25.000, −20.000 | `modules/pos/test/quyet-toan-qua.test.ts` | (đề xuất — tệp ở nhánh code)
| Tổng hợp theo khách | K1: 1 lần nhận · nhận 2 · trả 1 · thực nhận 1 · 25.000 · 20.000; K2: 1 · 1 · 0 · 1 · 25.000 · 20.000; K3: 1 · 4 · 0 · 4 · 90.000 · 80.000 | như trên |
| Tổng hợp theo chương trình | KM-B: 2 lần · nhận 6 · trả 1 · thực nhận 5 · 115.000 · 100.000; Đổi điểm: 1 · 1 · 0 · 1 · 25.000 · 20.000 | như trên |
| Tổng hợp theo mã quà / cửa hàng | QUA1 / CN01: 3 lần · thực nhận 6 · 140.000 · 120.000 | như trên |
| D3 02/12 (tháng 12 chưa tính) | giá vốn 20.000 "tạm tính" (theo tháng 11) | như trên |
| Lọc khách theo SĐT "0909000001" | chỉ D2, R1 | như trên |
| Qua API (máy chủ thật): đơn máy bán có quà + phiếu trả kèm quà | chi tiết có dòng âm; tổng hợp theo khách đúng; thiếu `pos:report` → 403 | `apps/api/test/nt-bh-069-quyet-toan-qua.test.ts` | (đề xuất — tệp ở nhánh code)

## 5. Chọn tạm, chờ Hoàng chốt

| Mã | Chọn tạm | Phương án khác | Lý do chọn |
|---|---|---|---|
| T1 | **"Một lần nhận" = một chứng từ bán** có dòng quà (một đơn có hai mã quà → hai dòng chi tiết, tính một lần nhận) | (b) mỗi dòng quà là một lần | Khách nhận quà một lần khi lấy hàng |
| T2 | **NCC**: chương trình (BH18) chưa có ô nhà cung cấp → bản tổng hợp **chưa nhóm theo NCC**; nhóm theo khách / chương trình / mã quà / cửa hàng | (b) thêm ô "NCC tài trợ" vào chương trình (BH18) rồi nhóm — đụng khuôn khuyến mại ở Core | Không có dữ liệu để đọc |
| T3 | **Giá bán lẻ** = giá bán hiện hành của cửa hàng theo ĐVT (`branch_prices`, gồm thuế), như BH23 — không phải giá lúc bán | (b) giá lúc bán (đơn không lưu giá của dòng 0đ) | Dòng quà 0đ không mang giá bán lẻ |
| T4 | **Quà trả lại** ghi ở **ngày trả**, giá vốn tháng trả (như NT-BH-068 T4) | (b) theo ngày / tháng đơn gốc | Báo cáo theo ngày chứng từ |
| T5 | **Khách lẻ** (không mã khách) vẫn có dòng, cột khách ghi "Khách lẻ"; tổng hợp theo khách gộp mọi khách lẻ một dòng | (b) bỏ khách lẻ | Quyết toán với hãng cần đủ số quà đã phát |
| T6 | **SĐT** khách của đơn máy bán lấy theo đơn lúc bán; phiếu BH10 lấy theo danh mục khách (di động trước, cố định sau) | — | Phiếu BH10 không lưu SĐT |

## 6. Mặc định đã áp (rà khi nghiệm thu)

| Mã | Mặc định | Lý do |
|---|---|---|
| D1 | Chỉ đơn máy bán **hoàn tất**, phiếu BH10 / BH11 **đã duyệt** | Như BH23 |
| D2 | Quà đổi điểm có chương trình **"Đổi điểm"**; dòng 0đ không mang mã chương trình có chương trình **"Quà không gắn chương trình"** | Như NT-BH-068 T8 |
| D3 | Phân quyền chi nhánh như BH23 | NT-BH-055 |
| D4 | Phiếu trả BH11: dòng quà lấy theo phiếu trả (chương trình theo mã trên dòng; dòng không mang mã → "Quà không gắn chương trình") | Phiếu trả BH11 chép dòng phiếu gốc |

## 7. Kết quả chạy (29/11/2026, máy local)

Lệnh kiểm chung với NT-BH-068 §7 (module pos 221/221; API 068 + 069 10/10; kiem-chuan ĐẠT; selfcheck không đỏ mới; typecheck không lỗi mới).

Thử bằng giao diện (docker local, kỳ 01/11–29/11): báo cáo `docs123/docs/module-pos/101-KET-QUA-THU-068-069.md`. (đề xuất — tệp ở nhánh code)

| Ca | Phần mềm | Tính tay |
|---|---|---|
| Chi tiết | 34 dòng: phiếu bán BH10 (BH2611000004–06, khách KH-THU), đơn máy bán, phiếu trả là dòng âm kèm đơn gốc; giá vốn 235.714 / lon mã 100021001 | đơn giá vốn tháng 11 |
| Lọc SĐT 0912345678 | 5 dòng: CN02BT10078 (đổi điểm), CN02BT10084 (+2 quà), CN02.B00015 (−2) | — |
| Tổng hợp theo khách 0912345678 | 2 lần · nhận 3 · trả 2 · thực nhận 1 · 325.000 · 235.714 | 325.000 + 325.000 + 14.000 − 325.000 − 14.000 = 325.000 |
| Tổng | 22 lần nhận · thực nhận 21 · bán lẻ 3.084.000 · giá vốn 2.131.426 | = giá vốn quà + đổi quà của BH24 (1.895.712 + 235.714) |
| Xuất Excel | tệp chi tiết 38 dòng, tổng hợp theo khách 12 dòng, đúng cột | — |
