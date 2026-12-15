# Nhân sự – tiền lương – bảo hiểm (NSU02–NSU13)

<!-- [2026-12-11 05:30 PM khanhtd] PHASE-044 — B4–B5: hướng dẫn sử dụng nhân sự – lương – bảo hiểm (đóng góp) -->
<!-- [2026-12-12 03:00 PM khanhtd] PHASE-044 — B6: hướng dẫn chấm công, ca, đơn từ, bảng lương lấy công đã chốt (đóng góp) -->
<!-- [2026-12-12 07:05 PM khanhtd] PHASE-044 — B7: hướng dẫn phép năm (sổ phép, phiếu điều chỉnh, chốt năm) (đóng góp) -->
<!-- [2026-12-11 11:45 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: lương 33411, KPCĐ 3382, miễn thuế làm thêm trong giới hạn BLLĐ, BH người vào giữa tháng (đóng góp) -->
<!-- [2026-12-13 02:40 PM khanhtd] PHASE-044 — B8: hướng dẫn đợt thưởng, lương tháng 13, thuế tháng gộp, trích trước / hoàn nhập 335 (NSU10) (đóng góp) -->
<!-- [2026-12-13 07:20 PM khanhtd] PHASE-044 — B9: hướng dẫn thuế không cư trú / vãng lai, cam kết, uỷ quyền, bảng kê, quyết toán năm (NSU11) (đóng góp) -->
<!-- [2026-12-14 04:30 PM khanhtd] PHASE-044 — B10: hướng dẫn nghỉ việc, bàn giao, quyết toán nghỉ việc (NSU12) (đóng góp) -->
<!-- [2026-12-14 07:10 PM khanhtd] PHASE-044 — B11: hướng dẫn lương năng suất cửa hàng (NSU13), khoản NANG_SUAT_CH trên bảng lương (đóng góp) -->

Quản lý hồ sơ nhân viên và hợp đồng lao động, chấm công và đơn nghỉ / làm thêm, phép năm, tính lương tháng (bảo hiểm, đoàn phí, thuế TNCN), duyệt và ghi sổ bảng lương, chi lương, tạm ứng, nộp bảo hiểm, kinh phí công đoàn và thuế.

| Mã | Màn | Đường dẫn | Ai dùng |
|---|---|---|---|
| NSU02 | Hồ sơ nhân viên | `/app/nhan-su` | kế toán, kế toán trưởng, chủ đơn vị |
| NSU03 | Hợp đồng lao động | `/app/nhan-su/hop-dong` | kế toán lập, kế toán trưởng duyệt |
| NSU04 | Bảng lương | `/app/nhan-su/bang-luong` | kế toán lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ |
| NSU05 | Chi lương, nộp BH / thuế | `/app/nhan-su/chi-luong` | kế toán lập phiếu, kế toán trưởng huỷ phiếu |
| NSU06 | Bảng công, ca làm việc | `/app/nhan-su/cham-cong` | kế toán / nhân sự chấm, kế toán trưởng chốt |
| NSU07 | Đơn từ (nghỉ, làm thêm) | `/app/nhan-su/don-tu` | kế toán / nhân sự lập, kế toán trưởng duyệt |
| NSU08 | Phép năm | `/app/nhan-su/phep-nam` | kế toán / nhân sự lập phiếu điều chỉnh, kế toán trưởng duyệt, chốt năm |
| NSU09 | Cài đặt nhân sự – lương | `/app/nhan-su/cai-dat` | kế toán trưởng, chủ đơn vị |
| NSU10 | Thưởng, lương tháng 13, trích trước | `/app/nhan-su/thuong` | kế toán lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ |
| NSU11 | Thuế TNCN, quyết toán năm | `/app/nhan-su/thue-tncn` | kế toán lập, kế toán trưởng / chủ đơn vị ghi sổ quyết toán |
| NSU12 | Nghỉ việc, quyết toán nghỉ việc | `/app/nhan-su/nghi-viec` | kế toán / nhân sự lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ, đóng hồ sơ |
| NSU13 | Lương năng suất cửa hàng | `/app/nhan-su/nang-suat` | kế toán / nhân sự lập quỹ, kế toán trưởng / chủ đơn vị duyệt |

Chưa có: thanh toán phép chưa nghỉ cuối năm (khi nghỉ việc thì có — NSU12), doanh thu đọc thẳng từ POS (lương năng suất NSU13 nhập doanh thu theo báo cáo), hoa hồng cá nhân theo doanh số, lương net (doanh nghiệp chịu thuế thay), tờ khai XML và chứng từ khấu trừ điện tử. Chấm công không bắt buộc: kỳ không lập bảng công thì nhập công tay ở bảng lương.

## 1. Thiết lập một lần (kế toán trưởng)

Làm đủ các bước này trước khi ghi sổ bảng lương đầu tiên. Thiếu bước nào thì màn báo đúng chỗ thiếu khi ghi sổ hoặc lập phiếu.

1. **Danh mục đối tượng**: thêm ba đối tượng nhận khoản phải nộp: cơ quan BHXH, công đoàn, cơ quan thuế. Ghi lại mã.
2. **Lý do – tài khoản (ACC18)**: thêm các lý do loại **journal** (phiếu kế toán) với cặp Nợ / Có. Kế toán trưởng chốt (2026-12-11): lương phải trả hạch toán vào **33411**, KPCĐ vào **3382**. Hệ thống tài khoản chưa có 33411 thì thêm tài khoản chi tiết 33411 dưới 334 trước. Ví dụ:

   | Dùng cho | Nợ | Có |
   |---|---|---|
   | Trừ đoàn phí vào lương | 33411 | 3382 |
   | Thu hồi bồi thường trừ lương | 33411 | 1388 |
   | Chi lương, tạm ứng bằng tiền mặt | 33411 | 1111 |
   | Chi lương chuyển khoản | 33411 | 1121 (tài khoản ngân hàng chi lương) |
   | Nộp BHXH | 3383 | 1121 |
   | Nộp BHYT | 3384 | 1121 |
   | Nộp BHTN | 3386 | 1121 |
   | Nộp KPCĐ, đoàn phí | 3382 | 1121 |
   | Nộp thuế TNCN | 3335 | 1121 |
   | Ghi nhận thưởng phải trả (NSU10) | 64111 (chi phí lương của nhóm) | 33411 |
   | Thuế TNCN trên thưởng (NSU10) | 33411 | 3335 |
   | Trích trước lương 13, thưởng Tết (NSU10) | 64111 | 335 |
   | Hoàn nhập trích trước khi chi thưởng (NSU10) | 335 | 64111 |
   | Thu thuế TNCN còn thiếu khi quyết toán (NSU11) | 33411 | 3335 |
   | Hoàn thuế TNCN nộp thừa khi quyết toán (NSU11) | 3335 | 33411 |
   | Tiền phép chưa nghỉ khi nghỉ việc (NSU12) | 64111 (chi phí lương của nhóm) | 33411 |
   | Trợ cấp thôi việc (NSU12) | 6422 (hoặc 641) | 33411 |
   | Bồi thường do nghỉ việc trái luật (NSU12) | 33411 | 711 |

   Mỗi cách trả tiền (tiền mặt, từng tài khoản ngân hàng) là **một lý do riêng**, vì lý do mang cả tài khoản tiền.
   Lý do trừ đoàn phí phải ghi Có đúng tài khoản mà lý do nộp KPCĐ ghi Nợ.
3. **NSU09 Cài đặt nhân sự – lương**: điền số cấp duyệt, ba mã cơ quan nhận, các mã lý do ở bước 2, hạn dùng phép tồn năm trước (dạng MM-DD, để trống = 03-31, hết quý I). Nhập lý do đổi rồi bấm **Lưu cài đặt**. Mỗi lần lưu là một phiên bản mới; bút toán đã ghi không đổi theo.
4. **Quy tắc hạch toán (ACC41)**: kiểm các khoá tài khoản bảng lương (`payroll_*`: phải trả người lao động, chi phí lương theo nhóm, BHXH, BHYT, BHTN, KPCĐ, thuế TNCN). Đặt khoá **phải trả người lao động = 33411** và **KPCĐ = 3382** theo chốt của kế toán trưởng. Các khoá khác chỉ đổi khi đơn vị dùng tài khoản khác.
5. **Phân quyền**: chỉ chủ đơn vị có quyền xem lương nhóm bảo mật. Cấp thêm cho người khác ở màn phân quyền nếu cần.

## 2. Hồ sơ nhân viên (NSU02)

1. Bấm **+ Thêm**. Mã nhân viên phải có ở **Danh mục nhân viên (DM04)**. Người có quyền danh mục lưu hồ sơ thì mã tự được thêm vào DM04.
2. Bắt buộc: mã, họ tên, ngày vào làm, chi nhánh, vùng lương. CCCD (12 số) và MST (10 hoặc 12 số) sai dạng thì không lưu được. Để trống thì màn nhắc.
3. Ô dùng khi tính lương và ghi sổ:
   - **Đoàn viên công đoàn**: bảng lương trừ đoàn phí.
   - **Cá nhân cư trú**: bỏ chọn với người không cư trú — thuế 20% trên thu nhập chịu thuế, không giảm trừ gia cảnh, không trừ BH (mục 8).
   - **Nhóm chi phí lương**: trực tiếp sản xuất, quản lý phân xưởng, bán hàng, quản lý doanh nghiệp. Quyết định tài khoản chi phí khi ghi sổ.
   - **Bộ phận**: mã phòng ban trên sổ (không bắt buộc).
   - **Mã đối tượng (công nợ)**: mã của nhân viên ở danh mục đối tượng. Cần khi trừ lương thu hồi bồi thường hoặc khoản trừ khác.
   - **Bảo mật lương**: người không có quyền xem lương bảo mật thấy tên nhưng không thấy số của người này.
   - **Phép năm cơ bản**: 12 ngày (bình thường), 14 (nặng nhọc, độc hại, chưa thành niên, khuyết tật), 16 (đặc biệt nặng nhọc). Thâm niên đủ 5 năm cộng 1 ngày, máy tự tính từ ngày vào làm.
4. Thêm **người phụ thuộc** (tên, quan hệ, từ tháng, đến tháng) để giảm trừ gia cảnh.
5. Không xoá hồ sơ. Nhân viên nghỉ: bấm **Ngừng dùng**.

## 3. Hợp đồng lao động (NSU03)

1. Kế toán lập hợp đồng: loại (thử việc, xác định thời hạn, không xác định thời hạn), ngày bắt đầu, ngày kết thúc, lương cơ bản, phụ cấp tính đóng BHXH, có đóng bảo hiểm không.
2. Máy kiểm theo tham số pháp lý tại ngày bắt đầu:
   - lương không thấp hơn lương tối thiểu vùng;
   - thời gian thử việc đúng hạn;
   - hợp đồng xác định thời hạn không quá 36 tháng và không ký lần thứ ba;
   - không chồng thời gian với hợp đồng khác.
3. Kế toán trưởng bấm **Duyệt**. Hợp đồng đã duyệt không sửa được; thay đổi thì lập hợp đồng mới. Hợp đồng sắp hết hạn trong 30 ngày có nhắc.

Chỉ nhân viên có **hợp đồng đã duyệt** trong kỳ mới vào bảng lương.

## 4. Chấm công và đơn từ (NSU06, NSU07)

Làm trước bảng lương mỗi tháng. Bảng lương lấy công từ **bảng công đã chốt**.

### Ca làm việc (một lần, NSU06)

Ở phần **Ca làm việc**, bấm **+ Ca**: mã, tên, giờ vào, giờ ra, phút nghỉ giữa ca, số giờ của ca rơi vào ban đêm (22h–6h). Giờ ra nhỏ hơn giờ vào là ca qua đêm. Máy tự tính giờ làm của ca. Ca không xoá được, chỉ bỏ chọn **Còn dùng**. Không bắt buộc khai ca.

### Lập bảng công (NSU06, kế toán)

1. Bấm **+ Lập bảng công**, chọn kỳ, chi nhánh, ngày nghỉ hằng tuần (mặc định Chủ nhật), ngày lễ trong kỳ (gõ số ngày, cách nhau dấu phẩy).
2. Công chuẩn để trống thì máy lấy số ngày trong tháng trừ ngày nghỉ hằng tuần. Ngày lễ vẫn tính vào công chuẩn vì được hưởng lương.
3. Bấm **Lập bảng công**. Mỗi nhân viên có hợp đồng đã duyệt trong kỳ có một dòng mỗi ngày trong thời gian hợp đồng: **X** ngày thường, **N** nghỉ tuần, **L** ngày lễ. Đơn đã duyệt được ghi sẵn vào ngày.

Mã công (theo bảng 2.3 của bản mô tả nghiệp vụ kế toán):

| Mã | Nghĩa | Tính lương |
|---|---|---|
| X | Làm việc đủ ca | Hưởng lương, 1 công |
| X/2 | Làm nửa ca | Hưởng lương, 0,5 công |
| P | Nghỉ phép năm | Hưởng lương |
| L | Nghỉ lễ, tết | Hưởng lương |
| R | Việc riêng có lương (cưới, tang…) | Hưởng lương |
| HT | Hỗ trợ cửa hàng khác | Hưởng lương như ngày làm |
| RO | Nghỉ không lương | Không lương, tính vào ngưỡng không đóng BH |
| Ô | Nghỉ ốm có chứng từ (BHXH trả) | Không lương, tính vào ngưỡng không đóng BH |
| TS | Nghỉ thai sản (BHXH trả) | Không lương, tính vào ngưỡng không đóng BH; không chia nửa ngày |
| V | Vắng không phép | Không lương, tính vào ngưỡng không đóng BH |
| N | Nghỉ hằng tuần | Không tính |

Luật của bản mô tả: **tổng công hưởng lương ≤ công chuẩn + số ngày lễ** trong kỳ. Máy chặn khi chốt công và khi tính lương.

### Chấm từng ngày (NSU06)

1. Mở bảng công, bấm vào ô của một ngày. Khung bên dưới hiện ngày đó.
2. Sửa mã công. Nghỉ nửa ngày: giữ mã nửa đầu, chọn **Nửa ngày sau** (ví dụ X + P = nửa ngày làm, nửa ngày phép).
3. Nhập giờ làm thêm, giờ làm đêm, phần làm thêm rơi vào ban đêm. Chọn ca thì máy điền sẵn giờ đêm của ca.
4. Ô đã sửa tô vàng. Bấm **Lưu ngày công**. Ô sai tô đỏ, rê chuột để xem lý do.

Loại làm thêm do lịch quyết định, không do mã: làm thêm ngày lễ là làm thêm ngày lễ, ngày nghỉ tuần là làm thêm nghỉ tuần. Đi làm ngày nghỉ tuần thì giữ mã N, nhập giờ làm thêm.

Đổi ngày nghỉ tuần, ngày lễ, công chuẩn, hoặc có nhân viên mới / hợp đồng mới: sửa ở đầu bảng rồi bấm **Cập nhật lịch, nhân viên**. Ngày chưa ai sửa đổi mã theo lịch mới; ngày đã sửa giữ nguyên.

### Đơn từ (NSU07)

1. Bấm **+ Lập đơn**, chọn chi nhánh, nhân viên, loại đơn: phép năm (P), việc riêng có lương (R), không lương (RO), ốm có chứng từ (Ô), thai sản (TS, không chọn nửa ngày được), hỗ trợ cửa hàng khác (HT), làm thêm giờ, quên chấm công (X).
2. Chọn ngày. Đơn làm thêm, quên chấm công, nghỉ nửa ngày chỉ một ngày. Đơn làm thêm nhập số giờ và phần ban đêm.
3. Kế toán trưởng mở đơn, bấm **Duyệt** hoặc **Từ chối** (nhập lý do). Người lập đơn không tự duyệt đơn của mình.
4. Duyệt thì đơn ghi vào bảng công đang mở (ô có nguồn "đơn"). Đơn nghỉ không trừ vào ngày nghỉ tuần, ngày lễ.
5. Huỷ đơn đã duyệt thì ngày công trở về như cũ.

Kỳ đã chốt công thì không duyệt hay huỷ đơn được. Mở lại công trước.

### Chốt công (NSU06, kế toán trưởng)

1. Duyệt hoặc từ chối hết đơn chờ duyệt của kỳ.
2. Mở bảng công, bấm **Chốt công**. Máy kiểm: không còn đơn chờ duyệt, danh sách nhân viên khớp hợp đồng, mọi ngày đúng luật, không ai có công hưởng lương vượt công chuẩn + ngày lễ.
3. Sau khi chốt, vào bảng lương bấm **Tính lại**.

Chốt công cũng cộng và trừ phép năm (mục 5). Ai nghỉ phép (P) quá số phép còn lại thì không chốt được.

Cần sửa sau khi chốt: nhập lý do, bấm **Mở lại công**, sửa, chốt lại, rồi tính lại bảng lương. Bảng lương kỳ đó đã gửi duyệt thì phải trả lại về nháp trước. Kỳ sau đã chốt thì mở lại kỳ sau trước.

## 5. Phép năm (NSU08)

Sổ phép **không nhập tay**. Máy tự cộng và trừ khi chốt công. Muốn sửa số dư thì lập phiếu điều chỉnh, người khác duyệt.

### Phép được hưởng

- Cả năm = phép cơ bản ở hồ sơ (12 / 14 / 16) + thâm niên (đủ 5 năm làm việc cộng 1 ngày).
- Mỗi tháng chốt công, ai đủ điều kiện được cộng một phần mười hai. Ví dụ vào làm 01/4, phép 12 ngày: mỗi tháng cộng 1, cả năm 9 ngày.
- Tháng đủ điều kiện: số ngày đi làm, nghỉ hưởng lương, ốm, thai sản từ nửa công chuẩn trở lên. Tháng nghỉ không lương quá nửa thì không cộng.
- Ngày nghỉ phép (mã P trên bảng công đã chốt) bị trừ khỏi sổ.

### Bắt đầu dùng: nhập số dư đầu

Nhân viên đang còn phép từ trước khi dùng phần mềm:

1. Mở **Phép năm**, bấm **+ Phiếu điều chỉnh**.
2. Chọn nhân viên, năm, số ngày, ghi lý do ("Số dư đầu khi bắt đầu dùng phần mềm"). Bấm **Lập phiếu**.
3. Kế toán trưởng mở phiếu ở danh sách phiếu bên dưới, bấm **Duyệt**. Người lập không tự duyệt.

Số ngày âm là trừ bớt. Phiếu trừ không được làm số dư âm. Sửa sai về sau cũng làm bằng phiếu như vậy.

### Xin nghỉ phép

Lập đơn phép năm ở NSU07. Form hiện số ngày **còn xin được** = còn lại − các đơn phép khác chưa chốt công. Đơn vượt số này bị chặn cả khi lập lẫn khi duyệt. Số ngày đơn tính theo lịch bảng công: bỏ ngày nghỉ tuần, ngày lễ; nửa ngày tính 0,5.

### Xem sổ phép

Bảng chính: được hưởng, tồn năm trước, hạn tồn, đã cộng, điều chỉnh, đã nghỉ, tồn hết hạn, còn lại, đơn chưa chốt, còn xin được. Cột **Nhắc** báo phép tồn sắp hết hạn trong 60 ngày. Bấm một dòng để xem từng lần cộng, trừ.

Ô **Tính tới ngày**: để trống là hôm nay. Chọn một ngày sau hạn phép tồn để xem phần sẽ mất.

### Chốt phép năm (kế toán trưởng)

1. Chốt công tháng 12 của chi nhánh. Duyệt hoặc huỷ hết phiếu điều chỉnh chờ duyệt của năm.
2. Bấm **Chốt phép năm…**, chọn năm, chi nhánh, bấm **Chốt năm**.
3. Số còn lại cuối năm chuyển thành **phép tồn** năm sau, hết hạn theo cài đặt (mặc định 31/3). Nghỉ trước hạn thì trừ phép tồn trước. Quá hạn chưa nghỉ thì phần tồn mất.

Năm đã chốt thì không lập phiếu điều chỉnh cho năm đó, không mở lại công các tháng của năm đó. Cần sửa: bấm **Mở lại chốt năm** (nhập lý do). Chỉ mở lại được khi phép tồn chưa được trừ ở năm sau.

## 6. Lương hằng tháng

### Bước 1: Tạm ứng giữa tháng (NSU05, nếu có)

1. Vào **Chi lương, nộp BH / thuế**, bấm **+ Tạm ứng**.
2. Chọn nhân viên, kỳ lương sẽ trừ, số tiền, ngày chi. Lý do để trống thì dùng lý do chi lương ở NSU09.
3. Bấm **Lập phiếu**. Phiếu ghi sổ ngay: Nợ 334 của nhân viên, Có tiền.

Bảng lương kỳ đó đã gửi duyệt thì không lập tạm ứng được nữa. Khi đó chọn kỳ sau, hoặc nhờ người duyệt trả bảng về nháp.

### Bước 2: Lập và tính bảng lương (NSU04, kế toán)

1. Bấm **+ Lập bảng lương**, chọn kỳ, chi nhánh, công chuẩn của tháng (kỳ có bảng công đã chốt thì máy lấy công chuẩn của bảng công), chính sách đơn vị: % đoàn phí và trần, mốc ngày đóng BH (14), mức miễn thuế tiền ăn ca, trần thu hồi, trần làm thêm cả năm (200 giờ, ngành được phép 300 giờ).
2. Bảng tự lấy mọi nhân viên đủ điều kiện, mặc định đủ công, tính ngay. Mỗi kỳ × chi nhánh chỉ có một bảng chưa huỷ.
3. Kỳ có bảng công đã chốt: công, nghỉ không lương, làm thêm, giờ đêm lấy từ bảng công, ô chỉ xem. Kỳ không có bảng công: nhập tay. Nhập từng dòng: công hưởng lương, nghỉ không lương, giờ làm thêm (ngày thường, nghỉ tuần, lễ), giờ đêm, hoa hồng, ăn ca, phụ cấp khác, tạm ứng nhập tay (tạm ứng chi ngoài phần mềm), thu hồi, trừ khác.
4. Bấm **Tính lại**. Máy tính lại cả bảng với hồ sơ, hợp đồng và tham số pháp lý tại ngày cuối kỳ. Dòng sai được tô đỏ; khi có lỗi chặn thì không dòng nào được lưu.
5. Lương năng suất cửa hàng (quỹ) không nhập ở cột "Năng suất, hoa hồng" — cột đó cho năng suất / hoa hồng cá nhân nhập tay. Khoản **NANG_SUAT_CH** lấy từ quỹ năng suất đã duyệt (NSU13, mục 10) khi bấm Tính lại — cộng mọi cửa hàng nhân viên được chia (kể cả giờ hỗ trợ cửa hàng khác).
6. Cột cuối: tổng thu nhập, BH người lao động, đoàn phí, thuế TNCN, **thực lĩnh**, **chuyển khoản** (thực lĩnh − tạm ứng).

Tham số pháp lý (lương cơ sở, tối thiểu vùng, tỷ lệ bảo hiểm, biểu thuế) lấy từ thư viện tham số. Màn ghi rõ phiên bản thư viện và ngày đọc.

**Có đóng BH tháng này không** (mốc 14 ngày, kế toán trưởng chốt 2026-12-11):

- Làm đủ tháng: nghỉ không lương (RO, Ô, TS, V) từ 14 ngày trở lên thì tháng đó không đóng.
- Vào làm hoặc nghỉ việc giữa tháng (hợp đồng không phủ cả tháng): đóng khi công hưởng lương trong tháng từ 14 ngày trở lên.

**Làm thêm và thuế TNCN.** Tiền làm thêm vẫn trả đủ. Phần trả cao hơn (miễn toàn bộ hay chỉ phần chênh là theo thư viện, xem mục 12) chỉ được miễn thuế với số giờ nằm trong giới hạn của Bộ luật Lao động 2019:

| Giới hạn | Mức | Phần vượt |
|---|---|---|
| Một ngày làm việc bình thường | làm thêm không quá 50% giờ chuẩn, cộng giờ chuẩn không quá 12 giờ | tính thuế |
| Ngày nghỉ tuần, ngày lễ | không quá 12 giờ một ngày | tính thuế |
| Một tháng | 40 giờ | tính thuế, màn nhắc NS_LUONG_OT_CAP |
| Một năm | 200 giờ (ngành được phép: 300 giờ, chọn khi lập bảng) | tính thuế, màn nhắc NS_LUONG_OT_YEAR_CAP |

Giới hạn ngày chỉ kiểm được khi kỳ có bảng công đã chốt (máy đếm từng ngày). Kỳ nhập công tay chỉ kiểm tháng và năm. Giờ đã làm trong năm lấy từ các bảng lương trước của năm đó chưa huỷ.

### Bước 3: Gửi duyệt và duyệt (NSU04)

1. Kế toán bấm **Gửi duyệt**. Bảng bị khoá, không tính lại được. Kỳ có bảng công thì công phải đã chốt và bảng lương phải tính lại sau lần chốt cuối. Quỹ năng suất của cửa hàng trong kỳ phải đã duyệt (hoặc huỷ) và bảng lương tính lại sau lần duyệt / bỏ duyệt quỹ.
2. Kế toán trưởng hoặc chủ đơn vị mở bảng:
   - **Duyệt**: nếu cài 2 cấp, nút đầu là **Duyệt cấp 1**; người thứ hai bấm **Duyệt** để xong.
   - **Trả lại** (nhập lý do): bảng về nháp để kế toán sửa. Lý do hiện ở đầu bảng.
3. **Phân tách nhiệm vụ**: người tính lại lần cuối và người gửi duyệt không được duyệt; hai cấp phải là hai người khác nhau. Vi phạm thì máy báo "phân tách nhiệm vụ".

### Bước 4: Ghi sổ (NSU04, người duyệt)

Bấm **Ghi sổ** trên bảng đã duyệt. Phần mềm lập **một chứng từ bảng lương** (số `BL-<kỳ>-<chi nhánh>`, ngày cuối kỳ):

| Nợ | Có | Số tiền |
|---|---|---|
| Chi phí lương theo nhóm (622 / 627 / 641 / 642) | 33411 từng nhân viên | tổng thu nhập |
| Chi phí theo nhóm | 3383 / 3384 / 3386 / 3382 (cơ quan nhận) | phần doanh nghiệp đóng |
| 33411 từng nhân viên | 3383 / 3384 / 3386 | BH người lao động |
| 33411 | 3335 (cơ quan thuế) | thuế TNCN khấu trừ |
| 33411 | tài khoản Có của lý do (3382, 1388…) | đoàn phí, thu hồi, trừ khác |

Sau bút toán này, số dư 334 của mỗi người bằng thực lĩnh trừ tạm ứng đã chi.
Thiếu lý do khoản trừ ở NSU09 thì máy chặn trước, không ghi gì. Thiếu cơ quan nhận, hoặc kỳ đã khoá sổ, thì sổ từ chối.

**Bỏ ghi sổ** (kế toán trưởng / chủ đơn vị, nhập lý do): đảo bút toán và đưa bảng về nháp. Sau đó tính lại, duyệt lại rồi ghi sổ lại. Chỉ làm được khi bảng **chưa có phiếu chi / nộp** nào. Đã chi thì huỷ phiếu trước, hoặc điều chỉnh ở kỳ sau.

### Bước 5: Chi lương (NSU05)

1. Chọn bảng đã ghi sổ. Bảng trên cùng hiện từng người: thực lĩnh, tạm ứng, đã chi, **còn phải chi**.
2. Bấm **Chi lương**, bỏ chọn người chưa chi, chọn ngày và lý do (tiền mặt hay chuyển khoản), bấm **Lập phiếu**.
3. Mỗi người một phiếu, đúng số còn phải chi (Nợ 334 / Có tiền). Chi đủ mọi người thì bảng chuyển sang **Đã chi lương**.

### Bước 6: Nộp BH, KPCĐ, thuế (NSU05)

1. Bảng bên phải hiện từng khoản: phải nộp, đã nộp, còn.
   - BHXH, BHYT, BHTN = phần người lao động + phần doanh nghiệp.
   - KPCĐ = phần doanh nghiệp + đoàn phí đã trừ lương.
   - Thuế TNCN = thuế đã khấu trừ.
2. Bấm nút khoản cần nộp. Số nộp mặc định là số còn phải nộp; nộp từng phần được, nộp vượt thì bị chặn.
3. Phiếu ghi Nợ 338x / 3335 của cơ quan nhận, Có tiền.

### Bước 7: Đối chiếu 334 (NSU05)

Nhập tài khoản phải trả người lao động (33411), bấm **Đối chiếu 334**. Máy so số còn phải chi của từng người với số dư sổ theo nhân viên; dòng lệch được tô màu.
Lệch thường do tạm ứng nhập tay (chi ngoài phần mềm) hoặc bút toán 334 lập tay không gắn nhân viên.

### Huỷ phiếu (NSU05, kế toán trưởng)

Chọn phiếu, bấm **Huỷ phiếu**, nhập lý do. Bút toán bị đảo; phiếu vẫn còn với trạng thái "Đã huỷ". Huỷ phiếu chi lương thì số còn phải chi trở lại, bảng về **Đã ghi sổ**.

## 7. Thưởng, lương tháng 13, trích trước (NSU10)

Đợt thưởng là một bảng riêng, không lẫn vào bảng lương tháng. Mỗi đợt có loại (lương tháng 13, thưởng Tết, thưởng khác), kỳ chi, chi nhánh, tên đợt và **căn cứ** (quy chế thưởng, HĐLĐ, thoả ước, quyết định khen thưởng số …). Thiếu căn cứ thì không lập được.

### Thuế TNCN của thưởng

Kế toán trưởng chốt (2026-12-11): thưởng **cộng vào thu nhập chịu thuế của tháng chi**, kể cả thưởng chi sau khi đã trả lương tháng đó.

- Máy tính thuế trên **tổng thu nhập cả tháng** = lương tháng + mọi đợt thưởng cùng kỳ đã gửi duyệt / duyệt / ghi sổ, rồi trừ số thuế các bảng đó đã khấu trừ. Giảm trừ bản thân, người phụ thuộc chỉ trừ một lần.
- Chi tiết đợt hiện phần **Thuế tháng** của từng người: thu nhập các bảng khác, thuế đã khấu trừ trước, thuế đợt này.
- Thưởng **không tính thuế** chỉ khi thuộc một trong năm loại: danh hiệu Nhà nước; thi đua khen thưởng; giải thưởng quốc gia / quốc tế; cải tiến, sáng chế được công nhận; phát hiện, khai báo vi phạm pháp luật. Chọn đúng loại ở ô **Không tính thuế TNCN**; để trống là chịu thuế.
- Bảng lương hoặc đợt thưởng khác cùng kỳ đổi sau lần tính thì gửi duyệt bị chặn (NS_BL_TAX_STALE): bấm **Tính lại**.
- Bảng đã được bảng sau cùng kỳ dùng làm căn cứ tính thuế thì không trả lại / bỏ ghi sổ được (NS_BL_TAX_DEPENDENT): xử lý bảng sau trước.

Người không cư trú: 20% trên tổng thu nhập chịu thuế của tháng. Người HĐLĐ dưới 3 tháng: 10% riêng từng đợt (mục 8).

### Trích trước lương 13, thưởng Tết (hằng tháng, nếu đơn vị trích)

1. Thiết lập: lý do **Trích trước** (Nợ chi phí lương / Có 335) và **Hoàn nhập** (Nợ 335 / Có chi phí lương) ở ACC18, khai ở NSU09 nhóm *Thưởng, lương tháng 13*. Tài khoản 335 theo dõi đối tượng: khai **đối tượng trích trước** ở NSU09 (một mã ở danh mục đối tượng, ví dụ "CBNV").
2. NSU10, bấm **+ Trích trước**, chọn loại, kỳ, chi nhánh. Lương 13: bấm **Gợi ý** — máy lấy tổng lương cơ bản cuối tháng của nhân viên chi nhánh ÷ 12. Sửa số được.
3. Bấm **Ghi sổ phiếu trích**. Mỗi kỳ × chi nhánh × loại một phiếu; phiếu thứ hai bị chặn (NS_TH_ACCRUAL_EXISTS).
4. Huỷ phiếu trích (kế toán trưởng) đảo bút toán. Năm đã chi thưởng có hoàn nhập thì không huỷ được (NS_TH_ACCRUAL_RELEASED): bỏ ghi sổ đợt thưởng trước.

### Lập và chi một đợt thưởng

1. NSU10, bấm **+ Đợt thưởng**: chọn loại, kỳ chi, chi nhánh, tên đợt, căn cứ. Lương 13 và thưởng Tết phải chọn **năm hưởng** (năm làm việc được thưởng, không sau năm của kỳ chi). Bấm **Lập đợt**.
2. Danh sách nhân viên gồm cả người đã nghỉ trong năm. Lương 13 được điền sẵn số gợi ý (lương cơ bản bình quân); sửa số từng người, để 0 người không được thưởng.
3. Bấm **Tính lại**: máy tính thuế tháng như trên, ra thực lĩnh.
4. **Gửi duyệt** → **Duyệt** (phân tách nhiệm vụ như bảng lương) → **Ghi sổ**.
5. Ghi sổ lập **mỗi nhân viên một phiếu kế toán**: Nợ chi phí / Có 33411 số thưởng; Nợ 33411 / Có 3335 thuế khấu trừ. Lương 13 / thưởng Tết có trích trước năm hưởng thì kèm một phiếu **hoàn nhập** toàn bộ số đã trích còn lại của năm hưởng: Nợ 335 / Có chi phí (trích thừa thì phần thừa làm giảm chi phí; trích thiếu thì phần thiếu nằm trong chi phí thưởng). Chưa khai lý do hoàn nhập mà năm đó có trích trước thì ghi sổ bị chặn (NS_TH_RELEASE_REASON).
6. Chi thưởng ở **NSU05** như chi lương: chọn đợt thưởng (cột Loại), bấm **Chi lương**. Thuế trên thưởng nộp ở bảng nộp của chính đợt thưởng (chọn đợt, bấm nút Thuế TNCN).
7. **Bỏ ghi sổ** đảo mọi phiếu của đợt (kể cả phiếu hoàn nhập), đợt về nháp. Đã có phiếu chi thì huỷ phiếu chi trước.

Thưởng chi từ quỹ khen thưởng (3531) thay vì chi phí: dùng lý do ghi nhận thưởng Nợ 3531 / Có 33411 ở NSU09. Cài đặt là một lý do cho cả đơn vị; đơn vị dùng cả hai nguồn thì đổi cài đặt trước khi ghi sổ đợt.

## 8. Thuế TNCN, quyết toán năm (NSU11)

Thuế khấu trừ ngay trên bảng lương và đợt thưởng, theo **kỳ chi trả**. Máy chọn cách khấu trừ từng người:

| Người | Cách khấu trừ | Ghi chú |
|---|---|---|
| Cư trú, HĐLĐ từ 3 tháng (hoặc không thời hạn) | Biểu lũy tiến 5 bậc trên tổng thu nhập của tháng | Giảm trừ bản thân, người phụ thuộc, BH bắt buộc |
| Không cư trú (bỏ chọn **Cá nhân cư trú** ở NSU02) | 20% trên thu nhập chịu thuế, gộp cả tháng | Không giảm trừ gia cảnh, không trừ BH |
| Hợp đồng có thời hạn dưới 3 tháng | 10% trên thu nhập của từng bảng / đợt, khi số chi của lần đó từ ngưỡng trở lên (5.000.000 từ 01/07/2026) | Có cam kết thu nhập dưới ngưỡng của năm thì không khấu trừ |

Tỷ lệ và ngưỡng đọc ở thư viện tham số pháp lý theo ngày cuối kỳ. Máy xét theo thời hạn hợp đồng dùng cho dòng bảng: hợp đồng có ngày kết thúc chưa tới 3 tháng kể từ ngày bắt đầu (kể cả hợp đồng thử việc) tính là dưới 3 tháng. Với thử việc, điểm này chờ kế toán trưởng xác nhận (mục 12).

### Cam kết, uỷ quyền (đầu năm và tháng 1 năm sau)

1. NSU11, tab **Cam kết, uỷ quyền**, chọn năm. Danh sách gồm mọi người có hợp đồng trong năm, kể cả người đã nghỉ.
2. Bấm đúp một người:
   - **Cam kết thu nhập dưới ngưỡng**: người HĐLĐ dưới 3 tháng nộp bản cam kết hợp lệ của năm → bảng lương không khấu trừ 10%.
   - **Uỷ quyền quyết toán**: đã nhận giấy uỷ quyền quyết toán năm. Người không cư trú không uỷ quyền được (NS_QT_AUTH_NON_RESIDENT).
3. Bấm **Lưu**. Đổi cam kết thì bấm **Tính lại** ở bảng lương nháp của kỳ đó.

### Bảng kê đã khấu trừ (hằng tháng / quý)

1. Tab **Bảng kê đã khấu trừ**, nhập kỳ: tháng `2026-11` hoặc quý `2026-Q4`, bấm tìm.
2. Mỗi dòng một nhân viên × cách khấu trừ: thu nhập chịu thuế, giảm trừ (mỗi tháng tính một lần dù tháng có cả lương và thưởng), thu nhập tính thuế, thuế đã khấu trừ.
3. Dòng tổng tách theo lũy tiến / không cư trú / vãng lai — số liệu để lập tờ khai khấu trừ tháng / quý trên cổng thuế. Chỉ lấy bảng đã ghi sổ.
4. Đối chiếu: tổng thuế đã khấu trừ phải khớp số phát sinh Có 3335 từ bảng lương / đợt thưởng của kỳ.

### Quyết toán năm thay nhân viên uỷ quyền (kế toán thuế)

Thiết lập một lần: lý do **Thu thuế còn thiếu** (Nợ 33411 / Có 3335) và **Hoàn thuế nộp thừa** (Nợ 3335 / Có 33411) ở ACC18, khai ở NSU09 nhóm *Quyết toán thuế TNCN năm*.

1. Ghi sổ đủ bảng lương, đợt thưởng có kỳ chi trong năm. Nhập uỷ quyền.
2. Tab **Quyết toán năm**, bấm **+ Quyết toán năm**: chọn năm, **kỳ lương bù trừ** (tháng của năm sau, ví dụ 2027-03), ngày chứng từ. Bấm **Lập và tính**. Quyết toán tính cho cả đơn vị: người chỉ có quyền một số chi nhánh không lập được.
3. Mỗi dòng: thu nhập chịu thuế cả năm, giảm trừ (bản thân đủ 12 tháng, người phụ thuộc theo tháng, BH), thuế cả năm theo bậc năm (= bậc tháng × 12), đã khấu trừ, **thiếu (+) / thừa (−)**. Ví dụ §10.3: thu nhập tính thuế năm 84.022.400 → thuế năm 4.201.120, đã khấu trừ 4.885.380 → hoàn 684.260.
4. Cột **Quyết toán thay** = Không khi: không uỷ quyền, đã nghỉ việc, hoặc có lần chi khấu trừ không cư trú / vãng lai. Những người này tự quyết toán; số vẫn hiện để đối chiếu.
5. Đổi kỳ bù trừ / ngày thì sửa rồi bấm **Tính lại**. Bảng lương / đợt thưởng trong năm hoặc uỷ quyền đổi sau lần tính thì ghi sổ bị chặn (NS_QT_STALE): bấm **Tính lại**.
6. Kế toán trưởng bấm **Ghi sổ**: mỗi người thiếu / thừa một phiếu kế toán (thiếu: Nợ 33411 / Có 3335; thừa: Nợ 3335 / Có 33411), đối tượng cơ quan thuế.
7. Ở NSU05, bảng lương kỳ bù trừ tự trừ số thiếu / cộng số thừa vào **còn phải chi** từng người, và cộng số thiếu / trừ số thừa vào **thuế phải nộp** của bảng đó. Chi lương, nộp thuế như thường.
8. **Bỏ ghi sổ** (cần lý do) đảo các phiếu, bản về nháp. Bảng lương kỳ bù trừ đã có phiếu chi lương / nộp thuế thì chặn (NS_QT_APPLIED): huỷ phiếu ở NSU05 trước.

Người được hoàn / phải thu phải có dòng trong bảng lương kỳ bù trừ của chi nhánh mình; người đã chuyển chi nhánh hoặc nghỉ trước kỳ đó thì chi / thu bằng phiếu tay.

## 9. Nghỉ việc, quyết toán nghỉ việc (NSU12)

Mỗi trường hợp nghỉ việc là **một hồ sơ** chạy hai việc song song: bàn giao / thu hồi và quyết toán tiền. Hồ sơ chỉ đóng khi cả hai xong. Tiền gồm hai phần:

- **Lương đến ngày nghỉ** nằm ở bảng lương tháng (NSU04) như mọi người nghỉ giữa tháng. BH tháng nghỉ theo quy tắc 14 ngày: không làm việc và không hưởng lương từ 14 ngày làm việc trở lên trong tháng thì không đóng (máy tự kiểm khi tính bảng lương).
- **Bảng quyết toán nghỉ việc** (một bảng riêng cho hồ sơ): tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường do nghỉ trái luật, khấu trừ thiếu hụt. Thuế TNCN tính gộp với bảng lương cùng tháng.

Thiết lập một lần: ba lý do ở ACC18 (tiền phép, trợ cấp thôi việc, bồi thường — bảng mục 1), khai ở NSU09 nhóm *Quyết toán nghỉ việc*. Thuế dùng lý do **Thuế TNCN trên thưởng**; thiếu hụt dùng lý do **Thu hồi bồi thường** (Nợ 33411 / Có 1388).

### Lập và duyệt hồ sơ

1. NSU12, bấm **+ Hồ sơ nghỉ việc**: chọn chi nhánh, nhân viên (phải có hợp đồng đang hiệu lực), lý do, ngày nộp đơn / ghi nhận, **ngày làm việc cuối**, căn cứ (đơn xin nghỉ, biên bản vắng mặt, quyết định số …). Bấm **Lập hồ sơ**.
2. Máy tính sẵn:
   - **Thời hạn báo trước** khi nhân viên đơn phương nghỉ (Điều 35 BLLĐ): HĐ không xác định thời hạn 45 ngày, HĐ từ 12 tháng 30 ngày, HĐ dưới 12 tháng 3 ngày làm việc, thử việc không phải báo trước. Nghỉ sớm hơn thì màn **cảnh báo** kèm ngày nghỉ sớm nhất (NS_NV_NOTICE_SHORT): hai bên thoả thuận thì đổi lý do sang *Hai bên thoả thuận*; nhân viên bỏ việc thì chọn *Nghỉ không báo trước*.
   - **Hạn thanh toán**: 14 ngày làm việc kể từ ngày làm việc cuối (Điều 48). Danh sách hiện số ngày còn lại; còn từ 3 ngày làm việc trở xuống thì có dấu ⚠.
   - **Danh sách kiểm bàn giao / thu hồi**: đồng phục, thẻ tên; chìa khoá / mã két; thiết bị; kiểm quỹ ca cuối; tạm ứng, công nợ nội bộ; thu hồi quyền POS, mã giảm giá nhân viên, email, app, chấm công; báo giảm BH; trả giấy tờ.
3. Hồ sơ nháp sửa được (bấm **Lưu**) hoặc **Huỷ hồ sơ** (cần lý do).
4. Kế toán trưởng / chủ đơn vị bấm **Duyệt hồ sơ** (người lập không tự duyệt — NS_NV_SOD). Duyệt = **chấm dứt hợp đồng tại ngày làm việc cuối**: từ ngày sau, bảng công và bảng lương không còn người này.

### Bàn giao, thu hồi

Đánh dấu từng mục khi xong, ghi chú số biên bản / phiếu thu hồi, bấm **Lưu bàn giao**. Kiểm quỹ ca cuối có thiếu hụt thì lập biên bản, nhân viên xác nhận, rồi mới đưa vào khấu trừ ở bảng quyết toán.

### Bảng quyết toán

1. Hồ sơ đã duyệt, phần **Bảng quyết toán nghỉ việc** hiện số gợi ý:
   - **Ngày phép còn lại**: số dư sổ phép (NSU08) tới ngày làm việc cuối. Phép tháng cuối chưa cộng (chưa chốt công) thì sửa tay.
   - **Công chuẩn**: của bảng lương tháng nghỉ; chưa có bảng thì 26. Tiền phép = lương theo HĐ / công chuẩn × ngày phép (ví dụ §11.3: 7.000.000 / 26 × 3 = 807.692), chịu thuế.
   - **Số tháng đã đóng BHTN**: máy chỉ thấy hợp đồng có đóng BH trong phần mềm — **nhập theo sổ BHXH** nếu nhân viên đã đóng BHTN từ trước khi dùng phần mềm.
   - **Trợ cấp thôi việc** (Điều 46, NĐ 145/2020): chỉ khi làm từ đủ 12 tháng và không nghỉ trái luật / bị sa thải / chỉ thử việc. Thời gian tính = thời gian làm việc từ ngày vào làm − thời gian đóng BHTN − thời gian đã được chi trợ cấp; tháng lẻ 1–5 tháng = 1/2 năm, từ 6 tháng = 1 năm; mỗi năm nửa tháng lương bình quân 6 tháng liền kề (lương + phụ cấp theo HĐ). Phần theo luật không tính thuế; **Trợ cấp thực chi** cao hơn thì phần vượt chịu thuế.
   - **Bồi thường** (nghỉ trái luật, Điều 40): nửa tháng lương theo HĐ + lương những ngày làm việc không báo trước; trừ vào quyết toán.
   - **Thiếu hụt quỹ / tài sản**: chỉ nhập khi có biên bản và nhân viên xác nhận; ghi số biên bản ở ô căn cứ (NS_NV_SHORTAGE_BASIS).
2. Bấm **+ Bảng quyết toán**. Sửa số rồi bấm **Tính lại** khi cần. Khấu trừ lớn hơn số quyết toán thì bị chặn (NS_NV_NET_NEGATIVE): giảm khấu trừ, phần còn lại thu bằng phiếu thu ở Quỹ.
3. **Gửi duyệt** → **Duyệt** → **Ghi sổ** (phân tách nhiệm vụ như bảng lương). Ghi sổ lập một phiếu kế toán cho nhân viên: Nợ chi phí / Có 33411 tiền phép và trợ cấp; Nợ 33411 / Có 3335 thuế; Nợ 33411 / Có 1388 thiếu hụt; Nợ 33411 / Có 711 bồi thường.
4. Chi ở **NSU05**: chọn bảng *Quyết toán nghỉ việc …* trong danh sách, bấm **Chi lương** trước hạn thanh toán. Lương đến ngày nghỉ chi ở bảng lương tháng; hạn 14 ngày đến trước ngày trả lương thì chi trước bằng **tạm ứng** (NSU05).
5. Dòng **Thực lĩnh quyết toán (cả lương tháng nghỉ)** = thực lĩnh ở bảng lương tháng + thực lĩnh bảng quyết toán.

### Đóng hồ sơ

Bấm **Đóng hồ sơ** khi: bàn giao xong hết (NS_NV_CHECKLIST_OPEN), bảng lương tháng nghỉ đã ghi sổ (NS_NV_SALARY_OPEN), bảng quyết toán đã chi đủ (NS_NV_SETTLE_OPEN). Không có khoản nào để quyết toán thì không cần lập bảng. Đóng xong, hồ sơ nhân viên chuyển **ngừng dùng**.

Chưa có: báo giảm lao động điện tử, chứng từ khấu trừ thuế điện tử, khoá tài khoản POS tự động (đánh dấu thủ công ở danh sách kiểm), báo cáo tỷ lệ / lý do nghỉ việc.

## 10. Lương năng suất cửa hàng (NSU13)

Mỗi kỳ × cửa hàng một quỹ năng suất. Quỹ không vào sổ riêng: số chia của quỹ đã duyệt vào bảng lương tháng của từng người thành khoản **NANG_SUAT_CH** (chịu thuế TNCN, không tính đóng BHXH), ghi sổ cùng bảng lương.

**Cách tính** (bản mô tả nghiệp vụ §4.3):

- Quỹ = tỷ lệ % × doanh thu thuần được tính × hệ số hao hụt % × hệ số khách hàng bí mật %.
- Chỉ có quỹ khi đạt từ **ngưỡng** % chỉ tiêu (mặc định 90%). Dưới ngưỡng: quỹ = 0, màn nhắc NS_NSU_BELOW_THRESHOLD.
- Doanh thu được tính tối đa **trần** % chỉ tiêu (mặc định 150%), màn nhắc NS_NSU_CAPPED.
- Chia: trọng số = hệ số chức danh × (công thực tế + giờ hỗ trợ / giờ làm việc ngày). Hệ số: cửa hàng trưởng 2,0; phó 1,5; thu ngân / bán hàng 1,0; part-time 0,6. Số mỗi người = quỹ × trọng số / Σ trọng số, làm tròn đồng; phần lẻ dồn vào người có trọng số lớn nhất.
- Ví dụ §8: quỹ 27.000.000, Σ trọng số 144, cửa hàng trưởng 2,0 × 24 công = 48 → 9.000.000.

### Lập quỹ

1. Chốt bảng công của cửa hàng trước (NSU06). Bảng công còn mở thì không lập quỹ được (NS_NSU_TIMESHEET_OPEN). Kỳ không có bảng công: công = 0, nhập tay.
2. NSU13, bấm **+ Quỹ năng suất**: chọn kỳ, cửa hàng; nhập doanh thu thuần, chỉ tiêu, tỷ lệ quỹ, ngưỡng, trần, hai hệ số điều chỉnh và **nguồn số liệu** (số báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật). Bấm **Lập quỹ**.
3. Máy lấy sẵn nhân viên của cửa hàng có hợp đồng trong kỳ, công thực tế = công hưởng lương − phép năm − lễ (bảng công đã chốt), chức danh theo quỹ tháng trước (lần đầu: thu ngân / bán hàng).
4. Mở quỹ: sửa chức danh, công. Nhân viên cửa hàng khác đến hỗ trợ: chọn ở **Thêm nhân viên hỗ trợ**, nhập **giờ hỗ trợ** (không nhập công). Người không được hưởng theo quy chế (kỷ luật…): công = 0, ghi chú lý do. Bấm **Lưu** để tính lại quỹ và số chia.

Doanh thu hiện nhập tay theo báo cáo: phần mềm kế toán chưa đọc được doanh số theo cửa hàng từ POS. Người duyệt đối chiếu báo cáo trước khi duyệt.

### Duyệt và đưa vào bảng lương

1. Kế toán trưởng hoặc chủ đơn vị bấm **Duyệt**. Người lập / sửa cuối không tự duyệt (NS_NSU_SOD). Có quỹ mà chưa ai có công thì không duyệt được (NS_NSU_NO_WEIGHT).
2. Mở bảng lương tháng của cửa hàng (và cửa hàng của người hỗ trợ), bấm **Tính lại**: dòng có thêm khoản "Lương năng suất (quỹ …)".
3. Bảng lương chỉ gửi duyệt được khi quỹ của cửa hàng đã duyệt / huỷ (NS_BL_PROD_DRAFT) và số trên bảng khớp số chia (NS_BL_PROD_STALE — bấm Tính lại).
4. Sửa quỹ đã duyệt: **Bỏ duyệt** (nhập lý do) → sửa → duyệt lại → tính lại bảng lương. Bảng lương có người trong quỹ đã gửi duyệt / ghi sổ thì phải trả lại bảng đó về nháp trước (NS_NSU_RUN_LOCKED).

## 11. Lỗi thường gặp

| Báo | Nghĩa | Làm gì |
|---|---|---|
| NS_BL_NO_EMPLOYEE | Kỳ này chi nhánh không ai có hợp đồng đã duyệt | Duyệt hợp đồng ở NSU03 |
| NS_BL_EXISTS | Kỳ × chi nhánh đã có bảng chưa huỷ | Mở bảng cũ, hoặc huỷ bảng cũ |
| NS_LUONG_PAID_DAYS | Công hưởng lương vượt công chuẩn + ngày lễ | Sửa công hoặc công chuẩn |
| NS_LUONG_OT_CAP / NS_LUONG_OT_DAY_CAP / NS_LUONG_OT_YEAR_CAP | Nhắc: làm thêm vượt giới hạn tháng / ngày / năm, phần vượt tính thuế | Kiểm lại giờ làm thêm; đúng thì để nguyên |
| Phân tách nhiệm vụ (NS_BL_SOD) | Người tính / người gửi / người duyệt cấp 1 tự duyệt | Nhờ người khác duyệt |
| NS_SO_REASON_MISSING | Có khoản trừ mà chưa khai lý do | Khai ở NSU09 |
| NS_BL_HAS_PAYMENTS | Bỏ ghi sổ khi đã có phiếu chi / nộp | Huỷ phiếu ở NSU05 trước |
| NS_CC_EXISTS | Kỳ × chi nhánh đã có bảng công | Mở bảng cũ, hoặc huỷ bảng cũ |
| NS_CC_OT_NO_WORK | Có giờ làm thêm ở ngày không đi làm | Đổi mã ngày, hoặc bỏ giờ làm thêm |
| NS_CC_DAY_OUT | Ngày ngoài thời gian hợp đồng | Kiểm hợp đồng; bấm Cập nhật lịch, nhân viên |
| NS_CC_NOT_HOLIDAY | Mã L ở ngày không khai là ngày lễ | Thêm ngày lễ ở đầu bảng |
| NS_CC_REQUEST_PENDING | Chốt khi còn đơn chờ duyệt | Duyệt / từ chối đơn ở NSU07 |
| NS_CC_STAFF_CHANGED | Nhân viên / hợp đồng đổi sau khi lập bảng công | Bấm Cập nhật lịch, nhân viên rồi chốt |
| NS_CC_OVER_STANDARD | Công hưởng lương vượt công chuẩn + ngày lễ | Đi làm ngày nghỉ ghi là làm thêm; hoặc sửa công chuẩn |
| NS_CC_RUN_LOCKED | Mở lại công khi bảng lương đã gửi duyệt / ghi sổ | Trả lại / bỏ ghi sổ bảng lương trước |
| NS_DT_OVERLAP | Đơn nghỉ trùng ngày đơn khác | Huỷ đơn cũ hoặc đổi ngày |
| NS_DT_SOD | Người lập tự duyệt đơn | Nhờ người khác duyệt |
| NS_DT_TIMESHEET_CLOSED | Duyệt / huỷ đơn khi kỳ đã chốt công | Mở lại công |
| NS_PN_OVER_BALANCE | Đơn phép, ngày P khi chốt công, hoặc phiếu trừ vượt số phép còn lại | Rút ngắn đơn, đổi phần vượt sang RO / R; số dư sai thì lập phiếu điều chỉnh |
| NS_PN_SOD | Người lập tự duyệt phiếu điều chỉnh phép | Nhờ người khác duyệt |
| NS_PN_ADJUST | Số ngày điều chỉnh bằng 0, quá 60, không bước 0,5, hoặc thiếu lý do | Sửa ô được tô |
| NS_PN_YEAR_OPEN | Chốt phép năm khi tháng 12 chưa chốt công | Chốt công tháng 12 |
| NS_PN_ADJUST_PENDING | Chốt phép năm khi còn phiếu chờ duyệt | Duyệt / huỷ phiếu |
| NS_PN_YEAR_CLOSED | Năm đã chốt phép | Điều chỉnh vào năm sau, hoặc mở lại chốt năm |
| NS_PN_CARRY_USED | Mở lại chốt năm khi phép tồn đã bị trừ ở năm sau | Mở lại công các tháng đó trước |
| NS_CC_LATER_CLOSED | Mở lại công khi kỳ sau cùng năm đã chốt | Mở lại kỳ sau trước |
| NS_BL_TIMESHEET_OPEN | Gửi duyệt bảng lương khi bảng công chưa chốt | Chốt công, tính lại |
| NS_BL_TIMESHEET_STALE | Bảng công chốt lại sau lần tính | Bấm Tính lại |
| NS_CHI_RUN_LOCKED | Tạm ứng khi bảng kỳ đó đã gửi duyệt / ghi sổ | Chọn kỳ sau, hoặc trả bảng về nháp |
| NS_CHI_OVERPAID | Nộp / chi vượt số còn phải trả | Giảm số tiền |
| NS_CHI_NOTHING | Không còn gì phải chi / nộp | Tải lại; người khác có thể vừa chi |
| NS_CHI_REASON_MISSING | Chưa chọn lý do và chưa có lý do mặc định | Khai ở NSU09 hoặc chọn lý do trên phiếu |
| NS_CHI_REMIT_MISSING / NS_CHI_REMIT_UNKNOWN | Chưa khai cơ quan nhận, hoặc mã chưa có ở danh mục đối tượng | Khai ở NSU09, thêm đối tượng ở danh mục |
| NS_TH_KIND / NS_TH_TITLE / NS_TH_BASIS | Đợt thưởng thiếu loại, tên hoặc căn cứ | Điền ô được tô |
| NS_TH_EXEMPT | Loại không tính thuế không thuộc năm loại được miễn | Chọn lại, hoặc để trống (chịu thuế) |
| NS_TH_ACCRUAL_YEAR / NS_TH_ACCRUAL_KIND | Lương 13 / thưởng Tết thiếu năm hưởng hoặc năm hưởng sau kỳ chi; thưởng khác lại có năm hưởng | Sửa năm hưởng |
| NS_TH_AMOUNT | Số thưởng âm hoặc không phải số | Sửa số |
| NS_TH_REASON_MISSING | Chưa khai lý do ghi nhận thưởng / thuế trên thưởng | Khai ở NSU09 |
| NS_TH_RELEASE_REASON | Năm hưởng có trích trước mà chưa khai lý do hoàn nhập | Khai ở NSU09 |
| NS_TH_ACCRUAL_REASON | Lập phiếu trích mà chưa có lý do trích trước | Chọn lý do trên phiếu hoặc khai ở NSU09 |
| NS_TH_ACCRUAL_EXISTS | Kỳ × chi nhánh × loại đã có phiếu trích | Huỷ phiếu cũ hoặc chọn kỳ khác |
| NS_TH_ACCRUAL_RELEASED | Huỷ phiếu trích khi năm đó đã hoàn nhập | Bỏ ghi sổ đợt thưởng trước |
| NS_BL_TAX_STALE | Bảng / đợt khác cùng kỳ đổi sau lần tính thuế tháng | Bấm Tính lại |
| NS_BL_TAX_DEPENDENT | Bảng sau cùng kỳ đã tính thuế dựa trên bảng này | Trả lại / bỏ ghi sổ bảng sau trước |
| NS_QT_AUTH_NON_RESIDENT | Uỷ quyền quyết toán cho người không cư trú | Bỏ chọn uỷ quyền, hoặc sửa hồ sơ cư trú nếu nhầm |
| NS_QT_EXISTS | Năm đã có bản quyết toán chưa huỷ | Mở bản đang có, hoặc huỷ bản nháp |
| NS_QT_APPLY_PERIOD / NS_QT_DATE | Kỳ bù trừ hoặc ngày chứng từ không sau năm quyết toán | Chọn tháng / ngày của năm sau |
| NS_QT_PERIOD | Kỳ bảng kê sai dạng | Nhập YYYY-MM hoặc YYYY-Q1…Q4 |
| NS_QT_REASON_MISSING | Chưa khai lý do thu / hoàn thuế quyết toán | Khai ở NSU09 |
| NS_QT_STALE | Bảng trong năm hoặc uỷ quyền đổi sau lần tính | Bấm Tính lại |
| NS_QT_APPLIED | Bỏ ghi sổ quyết toán khi kỳ bù trừ đã chi lương / nộp thuế | Huỷ phiếu ở NSU05 trước |
| NS_NV_EXISTS | Nhân viên đã có hồ sơ nghỉ việc chưa huỷ | Mở hồ sơ đang có, hoặc huỷ hồ sơ nháp |
| NS_NV_NO_CONTRACT | Không có hợp đồng đang hiệu lực vào ngày làm việc cuối | Kiểm hợp đồng ở NSU03 |
| NS_NV_DATE / NS_NV_DATE_ORDER / NS_NV_BASIS | Ngày sai dạng / ngày cuối trước ngày nộp đơn / thiếu căn cứ | Sửa ô được tô |
| NS_NV_NOTICE_SHORT | Nhắc: chưa đủ thời hạn báo trước | Dời ngày nghỉ, hoặc đổi lý do (thoả thuận / nghỉ không báo trước) |
| NS_NV_REASON_KIND | Lý do kết thúc thử việc mà hợp đồng không phải thử việc | Chọn lý do khác |
| NS_NV_SOD | Người lập tự duyệt hồ sơ | Nhờ người khác duyệt |
| NS_NV_CONTRACT_CHANGED | Hợp đồng đã đổi sau khi lập hồ sơ | Sửa hồ sơ rồi duyệt |
| NS_NV_RUN_EXISTS | Hồ sơ đã có bảng quyết toán | Mở bảng đang có, hoặc huỷ bảng nháp |
| NS_NV_NOTHING | Không có khoản nào để quyết toán | Đóng hồ sơ không cần bảng |
| NS_NV_AMOUNT / NS_NV_SHORTAGE_BASIS | Số âm / khấu trừ thiếu hụt chưa ghi số biên bản | Sửa ô được tô |
| NS_NV_NET_NEGATIVE | Khấu trừ lớn hơn số quyết toán | Giảm khấu trừ, thu phần còn lại ở Quỹ |
| NS_NV_REASON_MISSING | Chưa khai lý do tiền phép / trợ cấp / bồi thường / thuế khi ghi sổ quyết toán | Khai ở NSU09 |
| NS_NV_CHECKLIST_OPEN / NS_NV_SALARY_OPEN / NS_NV_SETTLE_OPEN | Đóng hồ sơ khi còn bàn giao / lương tháng nghỉ chưa ghi sổ / quyết toán chưa chi | Làm xong phần còn thiếu |
| NS_NSU_TIMESHEET_OPEN | Bảng công của cửa hàng chưa chốt | Chốt công ở NSU06 rồi lập quỹ |
| NS_NSU_EXISTS | Kỳ × cửa hàng đã có quỹ | Mở quỹ đang có, hoặc huỷ quỹ nháp |
| NS_NSU_TARGET / NS_NSU_REVENUE / NS_NSU_RATE / NS_NSU_THRESHOLD / NS_NSU_CAP / NS_NSU_ADJ / NS_NSU_SOURCE | Số liệu quỹ sai hoặc thiếu nguồn | Sửa ô được tô |
| NS_NSU_BELOW_THRESHOLD / NS_NSU_CAPPED | Nhắc: dưới ngưỡng (quỹ = 0) / vượt trần | Kiểm lại doanh thu, chỉ tiêu |
| NS_NSU_SUPPORT_DAYS | Nhân viên cửa hàng khác được nhập công | Nhập giờ hỗ trợ, để công = 0 |
| NS_NSU_EMP_UNKNOWN / NS_NSU_LINE_DUP | Nhân viên không có / ngừng dùng / trùng dòng | Bỏ dòng |
| NS_NSU_NO_WEIGHT | Có quỹ nhưng chưa ai có công | Nhập công rồi Lưu |
| NS_NSU_SOD | Người lập / sửa cuối tự duyệt quỹ | Nhờ người khác duyệt |
| NS_NSU_RUN_LOCKED | Bảng lương tháng có người trong quỹ đã gửi duyệt / ghi sổ | Trả lại / bỏ ghi sổ bảng lương rồi đổi quỹ |
| NS_BL_PROD_DRAFT / NS_BL_PROD_STALE | Gửi duyệt bảng lương khi quỹ năng suất còn nháp / đổi sau lần tính | Duyệt / huỷ quỹ; bấm Tính lại |
| Sổ không nhận phiếu / bảng lương | Lý do không có hoặc không phải loại journal, thiếu đối tượng, kỳ đã khoá | Sửa lý do ở ACC18 / khoá tài khoản ở ACC41; mở kỳ |

## 12. Còn chờ kế toán trưởng chốt

- **Thuế (B9)**: hợp đồng thử việc riêng dưới 3 tháng khấu trừ 10% (hiện: có); người uỷ quyền quyết toán có thu nhập nơi khác (ngưỡng bình quân tháng ở thư viện) — hiện máy không kiểm, kế toán tự loại trước khi nhập uỷ quyền; lương net (doanh nghiệp chịu thuế thay) chưa làm.
- **Nghỉ việc (B10)** — máy đang làm theo mặc định sau, chờ xác nhận: tiền phép = lương HĐ / công chuẩn × ngày (không cộng phụ cấp); lương bình quân tính trợ cấp = lương + phụ cấp tính BHXH theo HĐ của 6 tháng liền kề trước tháng nghỉ; thời gian làm việc tính từ ngày vào làm ở hồ sơ; bồi thường nghỉ trái luật đếm ngày không báo trước theo ngày làm việc; khấu trừ thiếu hụt khi quyết toán không áp trần 30% / tháng (Điều 102); ngày làm việc để tính hạn 14 ngày và báo trước 3 ngày chỉ trừ Chủ nhật (chưa trừ ngày lễ, chưa theo lịch 5 ngày / tuần).
- **Lương năng suất (B11)** — máy đang làm theo mặc định sau, chờ xác nhận: "tỷ lệ × doanh thu vượt chỉ tiêu" hiểu là tỷ lệ × toàn bộ doanh thu được tính khi đạt ngưỡng (không phải chỉ phần vượt 100%); trần 150% áp lên doanh thu được tính; hai hệ số điều chỉnh nhân thẳng vào quỹ (nhập % tay, chưa có bảng quy đổi tỷ lệ hao hụt / điểm khách hàng bí mật ra hệ số); công thực tế = công hưởng lương − phép năm − lễ (nghỉ việc riêng có lương vẫn tính); 1 công hỗ trợ = giờ làm việc ngày của thư viện (8); thử việc hưởng như chính thức; nhân viên nghỉ trước ngày chốt hưởng theo công thực tế; phần lẻ làm tròn dồn vào người trọng số lớn nhất.
- **Q044-6**: trong giới hạn giờ, miễn thuế toàn bộ tiền làm thêm hay chỉ phần trả cao hơn lương giờ thường. Hiện theo thư viện: miễn toàn bộ. (Kế toán trưởng đã chốt giới hạn giờ, chưa chốt điểm này.)
- **Q044-10**: đoàn phí nộp chung phiếu KPCĐ hay tách riêng. Hiện gộp chung.
- **Q044-8**: công chuẩn cố định (26) hay theo lịch tháng. Hiện mặc định theo lịch, sửa tay được.
- Số cấp duyệt mặc định (hiện 1 cấp).
- Tham số pháp lý trong thư viện chưa được kế toán trưởng xác nhận; màn bảng lương ghi rõ điều này.
- Phép năm: tháng ốm, thai sản vượt giới hạn luật có còn tính phép không; làm tròn phép tháng (hiện 0,01 ngày); có trả tiền phép chưa nghỉ cuối năm, có gộp phép nhiều năm không. Hiện: không giới hạn, 0,01, không trả, không gộp.
