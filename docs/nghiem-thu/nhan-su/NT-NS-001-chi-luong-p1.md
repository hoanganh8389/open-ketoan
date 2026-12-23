# NT-NS-001 · Chi lương kỳ 01/2027 — tạm ứng, số tài khoản, lệnh chi gộp, nộp BH theo tỉnh, 02-LĐTL
<!-- [2026-12-16 09:30 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026), mục G01–G07 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU01 hồ sơ nhân viên, NSU05 chi lương / nộp BH, NSU04 bảng lương |
| Bộ phận yêu cầu | Phòng kế toán, HR |
| Ngày tạo | 16/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Chạy kỳ lương đầu tiên (01/2027) mà không chi nhầm: tạm ứng không vượt công đã làm, không chi vào số tài khoản vừa đổi chưa kiểm, một ủy nhiệm chi cho cả bảng nhưng sổ vẫn theo dõi 33411 từng người, lệnh chi có hai người duyệt, số phải nộp BH tách theo mã đơn vị BHXH từng tỉnh.

## 2. Khai báo trước

- Hồ sơ nhân viên có mã ở danh mục nhân viên (DM04), hợp đồng đang hiệu lực, số tài khoản ngân hàng.
- Bảng công kỳ đang mở (để tính công đã làm khi tạm ứng).
- Cài đặt NSU09: lý do chi lương, lý do nộp từng quỹ, mã cơ quan nhận; số ngày chặn chi sau khi đổi số tài khoản (mặc định 3).
- Mỗi tỉnh một mã đơn vị BHXH (Q2, chốt 15/12/2026). Khai ở NSU09 danh sách **Đơn vị BHXH**: mã đơn vị, tỉnh, cơ quan nhận (mã đối tượng có sẵn ở danh mục) và các chi nhánh thuộc đơn vị; một chi nhánh thuộc tối đa một đơn vị (chốt 16/12/2026). <!-- [2026-12-16 03:16 PM khanhtd] NGHIEM-THU — G04 / G05 chốt 16/12: đơn vị BHXH khai ở NSU09; một phiếu nộp gộp các quỹ / đơn vị × tháng; hạn cuối tháng của kỳ lương; luật D02-LT (đóng góp) -->

## 3. Các bước thao tác

1. HR lập tạm ứng nhiều người cho kỳ (G07).
2. HR sửa số tài khoản của một nhân viên → hệ thống tạo yêu cầu đổi, người khác duyệt (G03).
3. Kế toán thanh toán lập lệnh chi từ bảng lương đã ghi sổ (G01).
4. Kế toán trưởng duyệt cấp 1, chủ đơn vị / giám đốc tài chính duyệt cấp 2; người lập không duyệt, một người không duyệt cả hai cấp (G02). <!-- [2026-12-16 01:36 PM khanhtd] NGHIEM-THU — G02 chốt 16/12: hai cấp KTT → chủ đơn vị; bỏ chi lương trực tiếp; tiền mặt là dòng trong lệnh chi có lý do; G01 tạm mỗi người một chứng từ (đóng góp) -->
   - Chi lương còn lại của bảng **chỉ** qua lệnh chi đã duyệt; tạm ứng giữa kỳ (G07) vẫn lập phiếu trực tiếp.
   - Người không chi chuyển khoản được (thiếu / vừa đổi số tài khoản) bị loại khỏi lệnh chi, hoặc chuyển dòng đó sang tiền mặt; dòng tiền mặt bắt buộc ghi lý do, hai người duyệt lệnh là duyệt luôn ngoại lệ (Nợ 334 / Có 111).
   - Trong lúc lõi chưa có chiều nhân viên theo dòng (G01, obs-0006), bấm "đã chuyển" sinh mỗi người một chứng từ; lệnh chi vẫn gộp ở màn hình và bảng kê.
5. Kế toán đánh dấu ngân hàng đã chuyển → ghi sổ (quyết định 16/12/2026: ghi sổ lúc bấm "đã chuyển").
6. In 02-LĐTL có cột ký nhận và phiếu lương từng người (G06).
7. Lập số phải nộp BH theo mã đơn vị BHXH × tháng, dữ liệu D02-LT (G04, G05). Chốt 16/12/2026:
   - Số phải nộp của đơn vị = tổng BHXH + BHYT + BHTN (phần người lao động + doanh nghiệp) còn phải nộp của các bảng lương đã ghi sổ kỳ đó thuộc các chi nhánh trong đơn vị.
   - **Một phiếu nộp gộp các quỹ** cho mỗi đơn vị × tháng (một lần chuyển khoản), cơ quan nhận = cơ quan của đơn vị. Lõi chưa có chi nhánh theo dòng bút toán nên phiếu ghi sổ mỗi chi nhánh một chứng từ (các dòng quỹ), giữ đúng 338x theo chi nhánh; số đã nộp chia về từng bảng lương. Chi nhánh đã thuộc đơn vị thì không nộp BH lẻ theo bảng ở NSU05 nữa (KPCĐ, thuế vẫn nộp theo bảng).
   - **Hạn nộp** = ngày cuối tháng của kỳ lương (kỳ 01/2027 → 31/01/2027): màn tô vàng khi còn ≤ 5 ngày, tô đỏ khi quá hạn mà chưa nộp đủ.
   - **D02-LT** (danh sách ở thẻ D02-LT; theo đúng cột mẫu ở thẻ Mẫu D02-LT, xem dòng dưới): **tăng** = hợp đồng có đóng BH bắt đầu trong tháng mà tháng trước chưa đóng; **giảm** = nghỉ việc (ngày làm cuối trong tháng), hết hợp đồng có đóng BH không nối tiếp, hoặc nghỉ không lương / ốm / thai sản (RO, Ô, TS) từ 14 ngày làm việc trở lên trong tháng; **điều chỉnh** = mức đóng (lương hợp đồng + phụ cấp tính BH) khác tháng trước.
   - **Mẫu D02-LT** (QĐ 366/QĐ-BHXH ngày 29/4/2026; [bản của BHXH TP.HCM](https://tphcm.baohiemxahoi.gov.vn/content/tintuc/Lists/News/Attachments/17361/5858-TB_5858_Phu%20luc%20F%20-%20DM_Mau%20bieu_TST.signed.pdf), trang 10–11), cách điền **đề xuất, chờ kế toán xác nhận**: <!-- [2026-12-21 10:39 AM khanhtd] NGHIEM-THU — G04: đã có mẫu D02-LT, ánh xạ cột (đóng góp) -->
     (2) ngày sinh, (3) chức danh lấy ở hồ sơ NSU02 (hai ô mới, không bắt buộc); (4) lương cơ bản hợp đồng (hợp đồng Net: lương đóng BH); (9) phụ cấp tính đóng BH; (10) / (11) / (12) dấu x theo loại hợp đồng không xác định thời hạn / xác định thời hạn / thử việc; (13) ngày hiệu lực hợp đồng, dòng giảm để trống; (14) tháng áp dụng; (18) tăng / giảm / điều chỉnh; (19) lý do.
     Dòng truy đóng: ghi cả mức đóng mới vào (4), (14) = (15) = tháng gốc. Để trống, điền tay: (5)–(8) chỉ dùng cho lương theo hệ số nhà nước, (16) nơi khám chữa bệnh, (17) hình thức nhận kết quả.
8. Cuối quý lập tờ khai khấu trừ 05/KK-TNCN (mẫu TT 89/2026, quý 1/2027 là tờ đầu tiên), ghi nhận lần nộp (G08). Chốt 16/12/2026: <!-- [2026-12-16 04:17 PM khanhtd] NGHIEM-THU — G08 chốt 16/12: [16], [24], kiểm 3335, khoá kỳ đã nộp (đóng góp) -->
   - [16] "cư trú có HĐLĐ" = mọi người cư trú có dòng bảng lương / đợt thưởng trong quý (gồm cả HĐ dưới 3 tháng), chỉ loại người không cư trú.
   - <!-- [2026-12-18 03:14 PM khanhtd] PHASE-044 — Q-QTT-1 (đóng góp) --> Chốt 18/12/2026: hồ sơ cộng tác viên, thuê ngoài (không HĐLĐ, G21) không tính ở [16], chỉ ở [15] (NT-NS-012 Q-QTT-1).
   - [24] thu nhập được miễn = phần tiền làm thêm / làm đêm cao hơn giờ thường đã miễn trên bảng lương; [25]–[28] chưa chia theo loại (chờ kế toán). Tiền ăn ca trong mức và thưởng loại không tính thuế không vào [24].
   - Kiểm [16] ≤ [15], [23] ≤ [20], [42] < [29] và [42] < [32] sai thì không ghi nhận nộp. Số đã nộp 3335 của quý ít hơn [42] chỉ cảnh báo.
   - Sau khi ghi nhận đã nộp, bảng lương / đợt thưởng có kỳ trong quý **không bỏ ghi sổ được**. Muốn đổi số: lập khai bổ sung lần thứ n (lưu bản chụp mới, giữ bản cũ). Nộp nhầm: huỷ ghi nhận lần mới nhất kèm lý do.

## 4. Số liệu đầu vào

Dữ liệu giả.

| Nhân viên | Lương HĐ + phụ cấp BH | Công chuẩn | Công đã làm đến ngày tạm ứng | Đã tạm ứng | Xin tạm ứng |
|---|---|---|---|---|---|
| NV-A | 26.000.000 | 26 | 10 | 0 | 8.000.000 |
| NV-B | 26.000.000 | 26 | 10 | 5.000.000 | 6.000.000 |
| NV-C (hồ sơ nghỉ việc đã duyệt) | 13.000.000 | 26 | 12 | 0 | 1.000.000 |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục | Mong đợi |
|---|---|
| Trần tạm ứng NV-A | 26.000.000 / 26 × 10 = 10.000.000 → 8.000.000 được |
| NV-B | đã 5.000.000 + 6.000.000 = 11.000.000 > 10.000.000 → chặn `NS_CHI_ADV_OVER_WORKED` |
| NV-C | chặn `NS_CHI_TERMINATED` |
| Tạm ứng nhiều người | một dòng sai thì cả lần lập không ghi |
| Chi chuyển khoản, nhân viên chưa có số tài khoản | chặn `NS_CHI_BANK_MISSING` |
| Số tài khoản được duyệt đổi ngày 10 | chi chuyển khoản ngày 11, 12, 13 bị chặn `NS_CHI_BANK_HOLD` (ngày đổi nằm trong 3 ngày trước ngày chi); từ ngày 14 chi được |
| Sửa số tài khoản ở hồ sơ | hồ sơ giữ số cũ tới khi duyệt; người gửi không tự duyệt |

**Bút toán:**

| Nợ | Có | Số tiền | Ghi chú |
|---|---|---|---|
| 33411 (chiều nhân viên NV-A) | 1121 | 8.000.000 | tạm ứng |
| 33411 (chiều nhân viên từng dòng) | 1121 | tổng còn phải chi | lệnh chi gộp, ghi lúc bấm "đã chuyển" |

**Báo cáo phải thấy:** đối chiếu 33411 theo nhân viên = 0 sau khi chi đủ.

**Nộp BH theo đơn vị (G05), kỳ 01/2027:** đơn vị BHXH A gồm chi nhánh CN1, CN2; đơn vị B gồm CN3.

| Chi nhánh | BHXH | BHYT | BHTN | Cộng |
|---|---|---|---|---|
| CN1 | 2.500.000 | 450.000 | 200.000 | 3.150.000 |
| CN2 | 1.250.000 | 225.000 | 100.000 | 1.575.000 |
| CN3 | 1.250.000 | 225.000 | 100.000 | 1.575.000 |

Đơn vị A phải nộp 4.725.000 (một phiếu, hai chứng từ: CN1 3.150.000, CN2 1.575.000 — Nợ 3383 / 3384 / 3386, đối tượng = cơ quan BHXH tỉnh A, Có 1121); đơn vị B 1.575.000. Hạn 31/01/2027. Nộp xong số còn phải nộp BH của cả ba bảng = 0; huỷ phiếu của A thì CN1, CN2 trở lại như trước.

**Sai số làm tròn chấp nhận:** 0đ.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Tạm ứng cho kỳ đã gửi duyệt bảng lương | chặn `NS_CHI_RUN_LOCKED` |
| 2 | Tạm ứng khi kỳ chưa có bảng công | chặn `NS_CHI_ADV_NO_TIMESHEET` |
| 3 | Người gửi đổi số tài khoản tự duyệt | chặn `NS_STK_SOD` |
| 4 | Gửi đổi số tài khoản khi còn một yêu cầu chờ duyệt | chặn `NS_STK_PENDING` |
| 5 | Chi tiền mặt (ngoại lệ) | không kiểm số tài khoản; thiếu lý do ngoại lệ thì chặn `NS_LC_CASH_NOTE` |
| 6 | Người lập lệnh chi tự duyệt, hoặc người đã duyệt cấp 1 duyệt tiếp cấp 2 | chặn `NS_LC_SOD` |
| 7 | Lập lệnh chi thứ hai khi bảng còn một lệnh chưa chuyển | chặn `NS_LC_OPEN` |
| 8 | Bấm "đã chuyển" khi lệnh chưa đủ hai cấp duyệt | chặn (trạng thái) |
| 9 | Số tài khoản trên lệnh khác hồ sơ lúc bấm "đã chuyển" (vừa duyệt đổi) | chặn `NS_LC_BANK_CHANGED`, trả lại lệnh để lập lại |
| 10 | Khai một chi nhánh vào hai đơn vị BHXH | chặn `NS_BH_BRANCH_TAKEN` |
| 11 | Hai đơn vị trùng mã | chặn `NS_BH_UNIT_DUP` |
| 12 | Nộp BH lẻ theo bảng lương (NSU05) khi chi nhánh đã thuộc đơn vị BHXH | chặn `NS_BH_USE_UNIT`, nộp ở màn nộp BH theo đơn vị |
| 13 | Nộp BH đơn vị khi không còn số phải nộp | chặn `NS_CHI_NOTHING` |
| 14 | Huỷ một dòng của phiếu nộp BH gộp ở NSU05 | chặn `NS_BH_GROUPED`, huỷ cả phiếu ở màn nộp BH theo đơn vị |
| 15 | Bỏ ghi sổ bảng lương có kỳ trong quý đã ghi nhận nộp tờ khai 05/KK | chặn `NS_TK_DA_NOP` |
| 16 | Ghi nhận khai bổ sung khi số liệu quý không đổi | chặn `NS_TK_NO_CHANGE` |
| 17 | Huỷ ghi nhận một lần nộp không phải mới nhất | chặn `NS_TK_NOT_LAST` |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | |
| Bản code (commit) | |

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A1:** tháng không có bảng công vẫn tạm ứng được sau khi nhập công tay ở bảng lương nháp. Đã làm: công nhập tay, không quá số ngày làm việc (trừ Chủ nhật) từ đầu kỳ tới ngày chi.
- **B4:** tạm ứng tối đa 5.000.000 đ mỗi nhân viên mỗi kỳ, sửa được ở NSU09, vẫn không quá lương các ngày đã làm (`NS_CHI_ADV_OVER_MAX`).
- **B1:** số tài khoản đổi trước ngày chi ít nhất 1 ngày làm việc thì chi được (trước: chặn 3 ngày). Ngày làm việc chỉ trừ Chủ nhật, chưa trừ ngày lễ.
- **A13:** [24] giữ như đang làm, chưa chia [25]–[28].
- **B21, B22 (mẫu D02-LT):** đồng ý cách lấy cột (4), (9), (12); cột (5)–(8) để trống vì đơn vị tư nhân không tính theo hệ số lương nhà nước; (16), (17) điền tay.
