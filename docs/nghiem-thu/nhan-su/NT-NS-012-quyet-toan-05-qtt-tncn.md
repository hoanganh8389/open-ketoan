# NT-NS-012 · Tờ khai quyết toán thuế TNCN 05/QTT-TNCN và phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN
<!-- [2026-12-18 12:35 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G18, quyết định Q1 (lấy mẫu theo hướng dẫn Kế toán Thiên Ưng) và quyết định 18/12/2026 "lập ánh xạ trước, kế toán duyệt" (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU11 Thuế TNCN, tờ khai, quyết toán năm (thêm thẻ Tờ khai 05/QTT-TNCN) |
| Bộ phận yêu cầu | Phòng kế toán (kế toán thuế) |
| Ngày tạo | 18/12/2026 |
| Trạng thái | **Kế toán đã soát ánh xạ mục 3 (21/12/2026)**; tờ khai chính (quyết định 18/12/2026) và ba phụ lục (mục 7) đã làm theo ánh xạ đề xuất, XML chưa |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Tổ chức trả thu nhập từ tiền lương, tiền công phải nộp tờ khai quyết toán năm 05/QTT-TNCN kèm phụ lục, hạn cuối tháng thứ 3 sau năm (tài liệu nghiệp vụ §6, dòng 8). Repo đã tính quyết toán thay người uỷ quyền và bù trừ qua lương (NSU11), đã có tờ khai quý 05/KK-TNCN (G08), nhưng chưa lập tờ khai năm và phụ lục.

## 2. Nguồn mẫu

- Mẫu 05/QTT-TNCN ban hành kèm Phụ lục I Thông tư 89/2026/TT-BTC ngày 30/6/2026, áp dụng từ kỳ quyết toán năm 2026 (thay mẫu TT 80/2021 sửa bởi TT 40/2025).
- Danh sách chỉ tiêu [01]–[45] và công thức in trên mẫu lấy theo trang hướng dẫn của Kế toán Thiên Ưng (Q1), đọc ngày 18/12/2026: ketoanthienung.net (bài "Mẫu số 05/QTT-TNCN … theo TT89/2026") và ketoanthienung.org (bài "Tờ khai quyết toán thuế thu nhập cá nhân mẫu 05/QTT-TNCN"). Đã đối chiếu 21/12/2026 với [bản chụp Thông tư 89/2026/TT-BTC](https://amis.misa.vn/wp-content/uploads/2026/07/89_15072026_180604.pdf) (MISA lưu, trang 312–320): chỉ tiêu [15]–[45] khớp. <!-- [2026-12-21 10:39 AM khanhtd] G18: đối chiếu bản chụp TT 89/2026 (đóng góp) -->
- Trang không có hướng dẫn cách điền từng chỉ tiêu của mẫu TT 89 (phần hướng dẫn trên trang là của mẫu TT 80), nên cột "Đề xuất lấy số" ở mục 3 là **đề xuất**, chờ kế toán duyệt.
- Cột của ba phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN: lấy từ bản chụp trên, trang 315–320 (mục 7). Tên: 05-1 bảng kê cá nhân tính thuế theo biểu lũy tiến từng phần; 05-2 bảng kê cá nhân tính thuế theo thuế suất toàn phần; 05-3 bảng kê người phụ thuộc giảm trừ gia cảnh.

## 3. Bảng ánh xạ tờ khai chính (đề xuất, chờ duyệt)

Nguồn số liệu chung: dòng thuế của mọi bảng đã ghi sổ có kỳ chi trong năm (bảng lương, đợt thưởng, quyết toán nghỉ việc, bảng chi cộng tác viên) — cùng nguồn với bảng kê và 05/KK. Mục II lấy từ bảng quyết toán năm đã ghi sổ của năm (NSU11).

| Chỉ tiêu | Tên trên mẫu | Đề xuất lấy số |
|---|---|---|
| [01]–[14] | Kỳ tính thuế, lần đầu / bổ sung, thông tin người nộp thuế, đơn vị dịch vụ thuế | [01] năm chọn; [02] / [03] theo lần nộp; tên, MST, địa chỉ lấy ở cài đặt tạm đã dùng cho chứng từ khấu trừ (G16) tới khi lõi cho đọc hồ sơ sổ (obs-0007); [04] không đánh dấu (chưa có điều chuyển); [08]–[14] nhập tay |
| [15] | Tổng số người lao động | Số người có ít nhất một dòng ở bảng đã ghi sổ trong năm |
| [16] | Trong đó: cá nhân cư trú có HĐLĐ | Người cư trú có thu nhập trong năm, hồ sơ loại "Nhân viên có HĐLĐ" (cộng tác viên chỉ ở [15]) — chốt 18/12 |
| [17] = [18] + [19] | Tổng số cá nhân đã khấu trừ thuế | Người có tổng thuế khấu trừ trong năm > 0, tách cư trú / không cư trú như 05/KK |
| [20] | Số cá nhân được miễn, giảm theo Hiệp định tránh đánh thuế hai lần | 0 (chưa có dữ liệu nguồn) |
| [21] | Tổng số cá nhân giảm trừ gia cảnh | Người cư trú có giảm trừ bản thân > 0 ở ít nhất một kỳ trong năm |
| [22] = [23] + [24] | Tổng thu nhập chịu thuế trả cho cá nhân | Tổng thu nhập chịu thuế cả năm, tách cư trú / không cư trú |
| [25] | Trong đó: phí bảo hiểm nhân thọ / không bắt buộc của DN bảo hiểm nước ngoài | 0 (như [23] của 05/KK, G24) |
| [26] = [27] + [28] + [29] | Thu nhập được miễn (hợp đồng dầu khí; khoa học, công nghệ, đổi mới sáng tạo; chuyên gia hỗ trợ khởi nghiệp) | 0 (chưa có loại thu nhập này) |
| [30] = [31] + [32] | Thu nhập chịu thuế thuộc diện phải khấu trừ | Như [29]–[31] của 05/KK cộng cả năm: thu nhập chịu thuế của người bị khấu trừ > 0 |
| [33] = [34] + [35] | Tổng số thuế TNCN đã khấu trừ | Tổng thuế đã khấu trừ cả năm, tách cư trú / không cư trú; đối chiếu bằng tổng [42] bốn tờ khai quý |
| [36] | Trong đó: thuế trên phí bảo hiểm của DN bảo hiểm nước ngoài | 0 |
| [37] | Số cá nhân uỷ quyền quyết toán thay | Số người có dòng ở bảng quyết toán năm đã ghi sổ |
| [38] | Tổng số thuế đã khấu trừ (của người uỷ quyền) | Tổng "đã khấu trừ" của các dòng quyết toán |
| [39] | Trong đó: đã khấu trừ tại tổ chức trước khi điều chuyển | 0 ([04] không đánh dấu) |
| [40] | Tổng số thuế phải nộp | Tổng "thuế năm" của các dòng quyết toán |
| [41] | Thuế được miễn do còn phải nộp từ 50.000 đ trở xuống | **Xem câu hỏi Q-QTT-2** |
| [42], [43] | Thuế được miễn của nhân lực công nghiệp công nghệ số chất lượng cao / nhân lực công nghệ cao | 0 (chưa có dữ liệu nguồn) |
| [44] / [45] | Còn phải nộp / nộp thừa = ([40] − [38] − [41] − [42] − [43]) > 0 / < 0 | Theo công thức trên mẫu |

## 4. Kiểm trước khi nộp (đề xuất)

- [16] ≤ [15]; [17] = [18] + [19]; [22] = [23] + [24]; [30] ≤ [22]; [33] = [34] + [35].
- [33] khác tổng [42] của bốn tờ khai quý đã ghi nhận nộp → cảnh báo (kèm quý lệch).
- Năm chưa có bảng quyết toán đã ghi sổ mà có người uỷ quyền → cảnh báo mục II = 0.
- Ghi nhận lần nộp và khoá như 05/KK (bỏ ghi sổ bảng của năm đã nộp → chặn, mở khai bổ sung có lý do — G10).

<!-- [2026-12-18 09:18 PM khanhtd] PHASE-044 — G18 / NT-NS-012: tờ khai quyết toán năm 05/QTT-TNCN (đóng góp) -->
**Đã làm (theo quyết định 18/12/2026 "làm tờ khai chính, phụ lục chờ"):**
- Hàm thuần `declare05QTT`, `check05QTT`, `smallDue` (`modules/nhan-su/api/domain/to-khai-qtt.ts`): mục I dùng lại `declare05KK` trên dòng cả năm, mục II từ dòng đủ điều kiện của bảng quyết toán đã ghi sổ.
- Xem / ghi nhận nộp (`modules/nhan-su/api/to-khai-qtt.ts`), lưu ở `pit_declarations` kỳ `YYYY` (migration `0027_to_khai_quyet_toan_nam.sql`); khoá bỏ ghi sổ bảng của năm, mở / đóng khai bổ sung và huỷ ghi nhận dùng chung với 05/KK.
- NSU11 thẻ Tờ khai 05/QTT (`QttTab.tsx`); form ghi nhận nộp dùng chung (`ToKhaiNopForm.tsx`).
- [41] chỉ báo (không tự miễn); kiểm mục 4 trừ các tổng đã đúng theo cách tính.

**Còn mở:** ánh xạ mục 3 và mục 7 chờ kế toán duyệt; Q-QTT-5 đến Q-QTT-7; XML chờ XSD.

## 5. Tình huống nghiệm thu (dữ liệu giả, điền sau khi duyệt ánh xạ)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | Năm có bảng lương 12 tháng của 2 người cư trú, 1 người không cư trú | [15] = 3, [17] = [18] + [19], [33] = tổng thuế khấu trừ 12 tháng |
| 2 | [33] lệch tổng [42] bốn quý | Cảnh báo, chỉ rõ quý |
| 3 | Bảng quyết toán năm đã ghi sổ của 2 người uỷ quyền | [37] = 2, [38], [40], [44] / [45] khớp bảng quyết toán |
| 4 | Năm đã ghi nhận nộp, bỏ ghi sổ một bảng của năm | Chặn như 05/KK |

## 6. Chưa chốt

- **Q-QTT-1 · ĐÃ CHỐT 18/12/2026: loại cộng tác viên khỏi [16], sửa cả 05/KK (tờ khai đã nộp không đổi).** <!-- [2026-12-18 03:12 PM khanhtd] PHASE-044 — G18: chốt Q-QTT-1 (đóng góp) -->
  Câu hỏi gốc · [16] "cá nhân cư trú có HĐLĐ"** (áp cho cả [16] của 05/KK): G08 chốt 16/12 đếm mọi người cư trú (lũy tiến và HĐ dưới 3 tháng). Từ G21 (18/12) có hồ sơ cộng tác viên **không có HĐLĐ**, hiện cũng bị đếm vào [16]. Đề xuất: [16] chỉ đếm hồ sơ loại "Nhân viên có HĐLĐ" (loại cộng tác viên ra khỏi [16], vẫn ở [15]); sửa cả 05/KK.
- **Q-QTT-2 · [41]** — **chốt 18/12/2026: giữ như đang làm** — [41] chỉ hiện số để xem, chưa tự miễn dòng còn phải nộp từ 50.000 đ trở xuống. <!-- [2026-12-18 10:19 PM khanhtd] PHASE-044 — G18: chốt Q-QTT-2 (đóng góp) --> Ghi chú cũ: repo chưa có luật miễn số thuế còn phải nộp từ 50.000 đ trở xuống khi quyết toán thay. Đề xuất: thêm vào bảng quyết toán năm (dòng còn phải nộp ≤ 50.000 → không trừ lương, cộng vào [41]); cần kế toán xác nhận ngưỡng và cách hạch toán.
- **Q-QTT-3 · phụ lục 05-1, 05-2, 05-3** — đã có cột từ bản chụp TT 89/2026 (21/12/2026), xem mục 7.
- **Q-QTT-4 · đối chiếu văn bản gốc** — đã đối chiếu bản chụp TT 89/2026 (21/12/2026): [15]–[45] khớp.
- **Q-QTT-5 · tháng của người phụ thuộc ở 05-3**: đang ghi từ tháng – đến tháng khai ở hồ sơ, cắt trong năm khai, kể cả khi nhân viên vào làm giữa năm. Có cắt theo tháng làm việc không?
- **Q-QTT-6 · thu nhập được miễn khác [57] của 05-1**: đang ghi phần tiền làm thêm / làm đêm được miễn (như [24] của 05/KK). Tờ khai chính không có dòng tương ứng ở [26]. Có đúng chỗ không?
- **Q-QTT-7 · người có cả lần chi lũy tiến và lần chi vãng lai trong năm**: đang có dòng ở cả 05-1 và 05-2, mỗi bảng phần thu nhập của cách khấu trừ đó. Có gộp về một bảng không?
- XML theo XSD của cơ quan thuế: BLOCKED như G08 (chưa có XSD).

## 7. Phụ lục kèm tờ khai (đề xuất, chờ duyệt) <!-- [2026-12-21 10:39 AM khanhtd] G18 / NT-NS-012: ánh xạ ba phụ lục (đóng góp) -->

Cùng nguồn với tờ khai chính. Phân bảng theo cách khấu trừ của từng lần chi: lũy tiến → 05-1; vãng lai 10%, không cư trú 20% → 05-2.

| Phụ lục | Chỉ tiêu | Đề xuất lấy số |
|---|---|---|
| 05-1 bảng 1 | [07]–[09] | Họ tên, MST; chưa có MST thì số CCCD ở [09] |
| | [10] | x khi người đó có dòng đủ điều kiện ở bảng quyết toán năm đã ghi sổ |
| | [12], [21] | Thu nhập chịu thuế, thuế đã khấu trừ cả năm (phần lũy tiến) |
| | [15] | Số người phụ thuộc có dòng ở 05-3 |
| | [16], [18], [20] | Người uỷ quyền: theo bảng quyết toán năm. Người khác: cộng theo tháng (mỗi tháng một lần giảm trừ gia cảnh) |
| | [22]–[24] | Chỉ người uỷ quyền: thuế cả năm, nộp thừa, còn phải nộp |
| | [25] | Không tự tích (Q-QTT-2); đánh dấu dòng còn phải nộp ≤ 50.000 đ để xem xét |
| | [11], [13], [14], [17], [19] | Chưa có dữ liệu nguồn, khai tay nếu có |
| 05-1 bảng 2 | [40]–[50] | Không áp dụng (không có điều chuyển) |
| 05-1 bảng 3 | [57] | Phần tiền làm thêm / làm đêm được miễn (Q-QTT-6); [55], [56], [58]–[61] không có |
| 05-2 | [10] | x khi không cư trú |
| | [11], [15], [20] | Thu nhập chịu thuế, bảo hiểm được trừ, thuế đã khấu trừ (phần vãng lai / không cư trú) |
| 05-3 | [07]–[16] | Người phụ thuộc của người ở 05-1 có tháng giảm trừ trong năm; [12] "Số ĐDCN" khi số giấy tờ đủ 12 số, giấy tờ khác điền tay; [15], [16] cắt trong năm |

Đối chiếu hiện trên màn: 05-1 [12] + 05-2 [11] = [22]; 05-1 [21] + 05-2 [20] = [33]; số người [10] = [37]; Σ [22] của 05-1 = [40] tờ khai. Thiếu MST / CCCD, ngày sinh hoặc giấy tờ người phụ thuộc: chỉ cảnh báo.

**Đã làm:** hàm thuần `annexes`, `annexChecks` (`modules/nhan-su/api/domain/phu-luc-qtt.ts`), xem ở `modules/nhan-su/api/phu-luc-qtt.ts`, màn `modules/nhan-su/web/screens/QttPhuLuc.tsx`; ngày sinh nhân viên, chức danh, ngày sinh người phụ thuộc ở hồ sơ (migration `0028_mau_d02_phu_luc_qtt.sql`). Ghi nhận nộp lưu kèm ba phụ lục và phần đối chiếu (migration `0029_phu_luc_qtt_luc_nop.sql`): sửa hồ sơ sau khi nộp không làm đổi bản đã nộp; người nay thuộc nhóm lương bảo mật cũng bị che. Lần ghi nhận trước khi có cột này không có phụ lục. Phụ lục đổi mà số tờ khai chính không đổi thì chưa coi là khai bổ sung (cùng cách với phụ lục 05-1/PBT). <!-- [2026-12-21 11:15 AM khanhtd] G18: phụ lục lưu lúc nộp (đóng góp) -->

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **Mục 3:** kế toán soát bảng cách lấy số, không ghi chỗ sai; không đánh dấu trường hợp đặc thù nào ở dòng các chỉ tiêu bằng 0.
- **A14:** 05-3 chỉ ghi tháng giảm trừ trong thời gian làm ở công ty; nghỉ rồi vào lại thì mỗi đoạn một dòng.
- **A15:** tiền làm thêm, làm đêm được miễn không ghi vào [57]. [57] để trống, tổng để ở bảng riêng cho người lập xem. Kế toán chưa chỉ ô đúng.
- **A16:** người vừa có thuế luỹ tiến vừa có khấu trừ 10%: uỷ quyền quyết toán thì chỉ ở 05-1; không uỷ quyền thì ở cả 05-1 và 05-2.
- Tệp XSD chưa nhận được.
