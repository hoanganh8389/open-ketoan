# NT-NS-014 · Lương net: quy đổi net → gross, doanh nghiệp chịu thuế TNCN thay
<!-- [2026-12-18 02:03 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G20 (§6.3 "Lương net → gross: README ghi chưa làm", §6.5 dòng 6 "Thuế TNCN doanh nghiệp chịu thay (lương net)") (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU03 Hợp đồng lao động (kiểu lương) · NSU04 Bảng lương · NSU11 Thuế TNCN |
| Bộ phận yêu cầu | Phòng kế toán (kế toán lương, kế toán thuế) |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt (18/12/2026); đã làm (test `modules/nhan-su/test/luong-net.test.ts`, `apps/api/test/nhan-su-g20.test.ts`) |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Một số HĐLĐ thoả thuận **lương net** (số người lao động thực nhận). Doanh nghiệp phải quy đổi ra **gross** để tính BH, thuế TNCN và ghi chi phí: Nợ 641 / 642 / Có 334 theo gross; Nợ 334 / Có 3335 thuế. Thuế doanh nghiệp chịu thay là một phần thu nhập chịu thuế của người lao động.

## 2. Hiện trạng

Bộ tính chỉ đi xuôi: lương HĐLĐ (gross) → BH người lao động → thuế lũy tiến → thực lĩnh. Chưa có kiểu "lương net" ở hợp đồng.

## 3. Quy tắc (đề xuất)

1. HĐLĐ có **kiểu lương**: gross (mặc định, như hiện nay) hoặc **net**. Kiểu net: ô lương là **lương net thoả thuận** cho đủ công chuẩn.
2. **Lương đóng BH** của HĐLĐ net — câu Q-G20-2.
3. Mỗi kỳ, bộ tính tìm **gross** sao cho: gross − BH người lao động − thuế TNCN (lũy tiến, giảm trừ bản thân, người phụ thuộc, BH) = phần net theo công của kỳ. Dùng chính bảng bậc thuế của thư viện, không dùng bảng quy đổi rút gọn.
4. **Phần net theo công** = lương net × công hưởng lương / công chuẩn.
5. Các khoản cộng khác của kỳ (làm thêm, thưởng, năng suất…) — câu Q-G20-3.
6. Đoàn phí, thu hồi, khoản trừ khác, tạm ứng: vẫn trừ sau, như người lương gross (không gross-up) — câu Q-G20-1.
7. Phiếu lương, bảng lương hiện cả **net thoả thuận** và **gross quy đổi**; bảng kê TNCN, 05/KK, chứng từ khấu trừ, quyết toán dùng gross quy đổi.
8. Gross quy đổi làm tròn tới đồng; sai lệch net ≤ 1 đồng do làm tròn được chấp nhận, ghi lệch trên dòng.

## 4. Không được sai

- Thực lĩnh (trước đoàn phí, khoản trừ khác) = đúng phần net thoả thuận của kỳ.
- Thuế trên chứng từ khấu trừ, 05/KK = thuế tính trên gross quy đổi.
- Người không cư trú (20%) và vãng lai (10%) có lương net: quy đổi theo đúng phương pháp thuế của họ.

## 5. Chưa chốt

<!-- [2026-12-18 03:12 PM khanhtd] PHASE-044 — G20: chốt 18/12 (đóng góp) -->
**Chốt 18/12/2026:** Q-G20-1 = (a) net sau BH người lao động và thuế; Q-G20-2 = (a) lương đóng BH nhập riêng trên HĐLĐ; Q-G20-3 = (a) khoản cộng khác của người lương net cũng là số net, quy đổi cùng lương.


- **Q-G20-1 · Net là sau những gì?** (a, đề xuất) net = sau BH người lao động **và** thuế TNCN (doanh nghiệp chịu cả hai); (b) net = sau thuế, BH người lao động vẫn trừ vào net (doanh nghiệp chỉ chịu thuế).
- **Q-G20-2 · Lương đóng BH của HĐLĐ net:** (a, đề xuất) nhập riêng trên HĐLĐ (mức đóng BH theo thang bảng lương), không lấy gross quy đổi; (b) lấy gross quy đổi của kỳ.
- **Q-G20-3 · Khoản cộng khác của người lương net** (làm thêm, thưởng, năng suất): (a, đề xuất) cũng là số net, gross-up cùng lương; (b) là số gross, cộng thẳng vào thu nhập rồi mới tính thuế (người lao động chịu thuế phần đó).

<!-- [2026-12-18 03:32 PM khanhtd] PHASE-044 — G20: kết quả làm (đóng góp) -->
**Còn mở (làm theo hiện trạng, chờ xác nhận):**
- Trợ cấp thôi việc, tiền phép quyết toán, bồi thường của hợp đồng net tính trên **lương net** ghi ở hợp đồng (như lương cơ bản), rồi quy đổi gross khi chi. Nếu luật cần tính trên lương đóng BH thì sửa sau.
- Trần tạm ứng của người lương net tính trên lương net (thấp hơn gross — an toàn).
- Nhập hợp đồng từ Excel: đã có cột Kiểu lương và Lương đóng BH; kiểm như lập tay, lập ở trạng thái Nháp. <!-- [2026-12-21 08:43 AM khanhtd] PHASE-044 — G20: nhập hợp đồng net từ Excel (đóng góp) -->

## 6. Tình huống nghiệm thu (tính tay sau khi chốt, theo tham số thư viện của kỳ)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | Net 20.000.000, lương đóng BH 10.000.000, đủ công, 0 NPT | BH người lao động 1.050.000; thu nhập tính thuế A − 5%·A = 20.000.000 − 15.500.000 ⇒ A = 4.736.842, thuế 236.842; **gross 21.286.842**, thực lĩnh 20.000.000 |
| 2 | Như 1, 1 NPT | Gross nhỏ hơn ca 1 (giảm trừ NPT làm thuế giảm) |
| 3 | Net 12.000.000, lương đóng BH 12.000.000, thuế = 0 | Gross = 12.000.000 + 1.260.000 = 13.260.000 |
| 3a | Net 40.000.000, lương đóng BH 30.000.000 (bậc 2) | A = 26.666.667, thuế 2.166.667, gross 45.316.667 |
| 3b | Không cư trú, không đóng BH, net 10.000.000 | G − 20%·G = 10.000.000 ⇒ gross 12.500.000, thuế 2.500.000 |
| 3c | Đợt thưởng net 2.000.000 cùng tháng với lương net | Thực nhận đúng 2.000.000, gross = 2.000.000 + thuế phần thêm của tháng |
| 4 | Net, nửa tháng công | Phần net = net × công / công chuẩn; quy đổi trên phần đó |
| 5 | HĐLĐ gross như hiện nay | Không đổi kết quả nào (test hồi quy) |

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A4:** trợ cấp thôi việc, tiền phép chưa nghỉ và bồi thường của hợp đồng net tính trên lương đóng bảo hiểm. Đã làm. Hợp đồng net không đóng bảo hiểm không có số này nên vẫn tính trên lương net.
- Các khoản đó vẫn quy đổi net → gross ở bảng quyết toán theo Q-G20-3 (chốt 18/12).
