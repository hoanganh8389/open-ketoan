# PHASE-044 · 40 — Checklist
<!-- [2026-12-05 08:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-044 — chỉ đạo: một module `nhan-su` (Q030-1), thêm chứng từ `payroll` vào Kernel (K-030-3); khanhtd soạn (R-SIG-7) -->
<!-- [2026-12-05 08:34 AM khanhtd] PHASE-044 — việc con S044-1..7, nhật ký (đóng góp) -->

Ký hiệu: ☐ chưa · 🟡 đang · ✅ xong · ⛔ chờ người ngoài nhóm.

## Việc

| ID | Việc | Đợt | Ưu tiên | Code? | Trạng thái |
|---|---|---|---|---|---|
| S044-1 | README, [00](00-MASTER-PLAN.md), checklist; khuôn `payroll` §4 vào [bizcity_ledger_intake@1](../../contracts/BIZCITY-LEDGER-INTAKE-v1.md) dạng đề xuất; ghi Q030-1 đã chốt ở PHASE-030 | W0 | P2 | không | 🟡 2026-12-05 |
| S044-2 | Chủ dự án duyệt D044-1..8; Nhóm Lõi trả Q044-1, Q044-2 | W0 | P2 | không | ⛔ chủ dự án · Nhóm Lõi |
| S044-3 | B1 — `npx bizcity module new nhan-su`; hồ sơ nhân viên (mã ở Danh mục nhân viên DM04) <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — DM04 thay partners (đóng góp) -->, người phụ thuộc, hợp đồng lao động; quyền `nhan-su:*`; bản đồ lỗi; golden T030-NSU-1, T030-NSU-2 | W1 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-4 | B2 — bộ tính lương thuần `modules/nhan-su/api/domain/luong.ts` (thu nhập theo công, làm thêm / làm đêm, BH theo trần, đoàn phí, TNCN 5 bậc tính từ bảng bậc, thực lĩnh, trần thu hồi 30%), tham số đọc thư viện `vn.tham-so-phap-ly`; HĐLĐ thêm phụ cấp tính BHXH, hồ sơ thêm đoàn viên / cư trú; màn bảng lương tính thử (công nhập tay tạm); golden theo [00 §8.2](00-MASTER-PLAN.md) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — B2 chi tiết theo bản mô tả nghiệp vụ (đóng góp) --> | W2 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-5 | B3 — Kernel: `payroll` vào khuôn cửa nạp (`@ketoan/contracts`), `payroll.rule.ts`, khoá `payroll.*` của `AccountResolver`, danh sách loại cần duyệt, test định khoản và test chặn trùng kỳ; dấu R-SIG; sau S044-2 | W3 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-6 | B4 — trạng thái bảng lương draft → computed → approved → posted → paid; gửi `ctx.ledger.submit`; sửa bảng = tăng `version` | W4 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-7 | B5 — lập phiếu chi lương (`CNV01`), nộp BH (`CNV02`), nộp TNCN từ bảng lương; đối chiếu số dư 334 theo nhân viên = 0 sau khi chi | W5 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-8 | B6 — ca, lịch làm việc, mã công, đơn từ (nghỉ, quên chấm, OT, hỗ trợ cửa hàng khác), tổng hợp công, chốt công → đầu vào lương thay công nhập tay ([00 §8.1](00-MASTER-PLAN.md)) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — S044-8..13 từ bản mô tả nghiệp vụ (đóng góp) --> | W6 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-9 | B7 — quỹ phép năm (cộng dồn theo tháng, phép tồn, thanh toán phép chưa nghỉ) | W7 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-10 | B8 — đợt thưởng, lương tháng 13, trích trước 335 và hoàn nhập | W7 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-11 | B9 — thuế TNCN: bảng kê, dữ liệu tờ khai tháng / quý, chứng từ khấu trừ, quyết toán năm; vãng lai 10%, không cư trú 20%, lương net → gross | W8 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-12 | B10 — nghỉ việc: hồ sơ offboarding, bảng quyết toán (lương đến ngày nghỉ, phép, trợ cấp thôi việc), hạn 14 ngày làm việc | W8 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-13 | B11 — lương năng suất, hoa hồng: quỹ cửa hàng từ doanh số POS, chia theo hệ số × công | W9 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-14 | G01 — một ủy nhiệm chi gộp cho cả bảng lương, kèm bảng kê từng người (Q4); giữ chiều nhân viên trên 33411 từng dòng (cần lõi: nhân viên theo dòng của `manual_journal` — đề xuất A) <!-- [2026-12-16 09:26 AM khanhtd] PHASE-044 — G01–G24 từ tài liệu nghiệp vụ lương, ưu tiên theo mốc chạy 01/01/2027 (đóng góp) --> | W10 | P1 | có | ⛔ lõi (chứng từ gộp có chiều theo dòng) |
| S044-15 | G02 — duyệt lệnh chi lương hai người, người lập không duyệt (Workflow lõi) <!-- [2026-12-16 02:45 PM khanhtd] PHASE-044 — G02 xong ở nhánh, chờ #1908 (đóng góp) --> | W10 | P1 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-16 | G03 — kiểm số tài khoản: thiếu STK chặn chi chuyển khoản; đổi STK phải được duyệt, chặn chi 3 ngày sau khi đổi | W10 | P1 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-17 | G04 — dữ liệu D02-LT báo tăng / giảm / điều chỉnh mức đóng (kèm mẫu D02-LT QĐ 366) <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G04 xong ở nhánh (danh sách + Excel cột chung), tệp đúng mẫu chờ mẫu (đóng góp) --> | W10 | P1 | có | 🟡 code trên main; mẫu D02-LT QĐ 366 xong ở nhánh, chờ kế toán xác nhận cách điền |
| S044-18 | G05 — số phải nộp BH theo mã đơn vị BHXH từng tỉnh × tháng (Q2: chi nhánh cùng tỉnh nộp chung) <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G05 xong ở nhánh, chờ #1908 (đóng góp) --> | W10 | P1 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-19 | G06 — in 02-LĐTL có cột ký nhận, phiếu lương từng người (in / PDF, HR gửi) <!-- [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 xong ở nhánh (in trình duyệt, lưu PDF), chờ #1908 (đóng góp) --> | W10 | P1 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-20 | G07 — tạm ứng nhiều người một lần; chặn vượt công đã làm × lương ngày, chặn người có quyết định nghỉ việc | W10 | P1 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-21 | G08 — tờ khai 05/KK-TNCN theo chỉ tiêu (Q1), lưu lần nộp; XML chờ XSD TT 89/2026 ⛔ <!-- [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 xong ở nhánh (chỉ tiêu, lần nộp, khoá bỏ ghi sổ quý đã nộp); XML, [04]–[10] (obs-0007), [25]–[28] còn chờ (đóng góp) --> | W11 | P2 | có | 🟡 code trên main; XML chờ XSD |
| S044-22 | G09 — phân bổ thuế chi nhánh khác tỉnh, PL 05-1/PBT-KK-TNCN | W11 | P2 | có | 🟡 code trên main; bảng 05-1/PBT đủ cột ở nhánh; XML phụ lục chờ mẫu |
| S044-23 | G10 — khoá kỳ đã kê khai, khai bổ sung 01/KHBS; đối chiếu 3335 trước khoá sổ | W11 | P2 | có | 🟡 code trên main; chặn khoá sổ khi 3335 lệch chờ lõi (obs-0008), XML 01/KHBS chờ mẫu |
| S044-24 | G11 — đối chiếu C12-TS với số dư 3383x / 3384 / 3386 | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-25 | G12 — ốm đau, thai sản: BHXH trả thay lương (Nợ 3383 / Có 334) | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-26 | G13 — trạng thái chuyển khoản, giao dịch bị trả về, danh sách lương treo | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-27 | G14 — nhắc hạn nộp BH, thuế; cảnh báo trả lương chậm (thông báo lõi) | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-28 | G15 — báo cáo quỹ lương, biến động lương, bảng trích bảo hiểm, danh sách NPT | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-29 | G16 — chứng từ khấu trừ thuế điện tử (chờ mẫu ⛔) | W11 | P2 | có | 🟡 code trên main; ký số, gửi điện tử chờ quyết định |
| S044-30 | G17 — dòng truy lĩnh / truy thu kỳ sau cho bảng đã khoá | W11 | P2 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-31 | G18 — 05/QTT-TNCN + phụ lục 05-1, 05-2, 05-3/BK; XML chờ XSD ⛔ | W12 | P3 | có | 🟡 tờ khai chính trên main; phụ lục 05-1/2/3 xong ở nhánh; ánh xạ chờ kế toán duyệt, XML chờ XSD |
| S044-32 | G19 — chia lương nhân viên luân chuyển theo giờ công từng cửa hàng | W12 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-33 | G20 — lương net → gross | W12 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-34 | G21 — khấu trừ 10% chi ngoài bảng lương (cộng tác viên, thuê ngoài) | W12 | P3 | có | 🟡 code trên main, chờ nghiệm thu |
| S044-35 | G22 — tệp đăng ký MST, NPT thay nhân viên; trạng thái đăng ký NPT (mẫu tệp ⛔) | W12 | P3 | có | 🟡 code trên main; mẫu tệp cổng thuế chờ |
| S044-36 | G23 — tệp chi lương theo mẫu ngân hàng (Q3: chọn ngân hàng sau ⛔) | W12 | P3 | có | ⛔ chọn ngân hàng |
| S044-37 | G24 — chi phí nhân sự / doanh thu; tách phiếu nộp đoàn phí (Q044-10); chỉ tiêu [23], [36], [45] | W12 | P3 | có | 🟡 code trên main; [23], [36], [45] chờ trường hợp thật |

## Nhật ký

- 2026-12-21 — Tên 18 màn Nhân sự và khối đối chiếu tiền BHXH có chữ VI / EN; bản EN là nháp, chưa soát. Các màn còn lại vẫn chữ cứng, chuyển dần khi sửa tới. `mod-nhan-su` bỏ được khỏi `CHUA_DICH` ở test menu của app (tệp thuộc PHASE-047). <!-- [2026-12-21 02:18 PM khanhtd] nhật ký (đóng góp) -->
- 2026-12-21 — Sửa lỗi có từ trước: 7 câu đọc xếp "mới nhất" theo id dạng chữ (9 đứng trên 10), ảnh hưởng thứ tự bảng công, bảng lương, lần khai, lần mở khai bổ sung và chọn hợp đồng khi nghỉ việc lúc hai hợp đồng cùng ngày bắt đầu; thêm test chặn. <!-- [2026-12-21 11:20 AM khanhtd] nhật ký (đóng góp) -->
- 2026-12-21 — Ghi nhận nộp 05/QTT lưu kèm ba phụ lục, xem lại đúng bản đã nộp (NSU11). Phiếu lương in khoản trợ cấp BHXH trả thay và tổng được nhận (NSU04). Đối chiếu tiền BHXH chuyển về: làm được bằng khung nhìn sổ, ghi "chờ lõi" lúc trưa là sai; đã thêm vào thẻ Trả thay lương (NSU17). Kiểm lại trên lõi 0.9.8: G01 (nhân viên theo dòng `manual_journal`), obs-0008 (điều kiện khoá sổ từ module) vẫn chưa có. <!-- [2026-12-21 01:51 PM khanhtd] G12: đối chiếu tiền BHXH chuyển về (đóng góp) --> <!-- [2026-12-21 11:15 AM khanhtd] nhật ký (đóng góp) -->
- 2026-12-21 — Đã có mẫu gốc D02-LT (QĐ 366) và bản chụp TT 89/2026: [15]–[45] của 05/KK, 05/QTT khớp. Làm mẫu D02-LT (NSU17), phụ lục 05-1 / 05-2 / 05-3 (NSU11), 05-1/PBT đủ cột có dòng trụ sở chính; hồ sơ thêm ngày sinh, chức danh, ngày sinh người phụ thuộc. Sửa: nhập Excel cập nhật hồ sơ cộng tác viên không còn đổi thành nhân viên. <!-- [2026-12-21 10:43 AM khanhtd] nhật ký (đóng góp) -->
- 2026-12-21 — Dòng cần chú ý nay hiện màu ở 7 màn / form: chữ đỏ = sai, lệch (bảng lương, lệnh chi, chi lương lệch sổ, đối chiếu tờ khai); chữ cam = sắp hạn, cần xem (hợp đồng sắp hết hạn, bảng công, chỉ tiêu tờ khai đã đổi). Thử trọn nhập một hợp đồng Net từ Excel trên trình duyệt: nhập được, mở lại đúng số. <!-- [2026-12-21 09:27 AM khanhtd] PHASE-044 — nhật ký (đóng góp) -->
- 2026-12-21 — Rà trên trình duyệt với dữ liệu thử: chia chi phí hỗ trợ (G19) và dòng báo giờ không chia, quỹ năng suất, chứng từ khấu trừ (G16), nhập hợp đồng Net từ Excel tới bước kiểm tra. Sửa: ô sai và câu lỗi ở các form nhân sự trước không tô đỏ (lớp không có kiểu), nay theo lớp chuẩn của khung; NSU04 báo câu lỗi khi Tính lại; bảng trong form bảng lương, hồ sơ nhân viên dùng `BangDong`; cột ngày tờ khai, chứng từ, quyết toán, phép tồn hiện dd/mm/yyyy. <!-- [2026-12-21 09:10 AM khanhtd] PHASE-044 — nhật ký (đóng góp) -->
- 2026-12-21 — B1–B11 và G02–G22, G24 đã có mã trên main; cột Trạng thái cập nhật theo đó (trước còn ☐). Chưa ghi ✅ vì phiếu nghiệm thu còn điểm chờ kế toán. Còn lại: G01 chờ lõi, G23 chờ chọn ngân hàng. Bổ sung: nhập hợp đồng Net từ Excel (G20), báo nhân viên có giờ HT mà không chia chi phí (G19). <!-- [2026-12-21 08:43 AM khanhtd] PHASE-044 — nhật ký, trạng thái checklist (đóng góp) -->
- 2026-12-16 — S044-16 (G03) và S044-20 (G07) code xong: đổi số tài khoản qua duyệt + chặn chi 3 ngày, tạm ứng nhiều người có trần theo công; menu NSU14 / NSU15. Phiếu NT-NS-001 còn Nháp, chờ nghiệm thu. <!-- [2026-12-16 10:24 AM khanhtd] PHASE-044 — nhật ký G03 / G07 (đóng góp) -->
- 2026-12-16 — S044-15 (G02) code xong: lệnh chi lương duyệt hai cấp (NSU05 lập, NSU16 duyệt / ghi đã chuyển), bỏ chi lương trực tiếp; tạm mỗi người một chứng từ chờ G01. 14 màn danh sách nhân sự theo khuôn MH11. Đã lên `dev` (#1931, #1935, #1936); chờ #1908 vào `main`. <!-- [2026-12-16 02:45 PM khanhtd] PHASE-044 — G02 (đóng góp) -->
- 2026-12-16 — S044-21 (G08) code xong: NSU11 thẻ Tờ khai 05/KK (chỉ tiêu [15]–[45], kiểm, hạn nộp), ghi nhận lần nộp lần đầu / bổ sung, huỷ lần mới nhất; quý đã nộp chặn bỏ ghi sổ bảng (phần khoá của G10). Quyết định 16/12: [16] mọi người cư trú, [24] = miễn làm thêm, 3335 thiếu chỉ cảnh báo. <!-- [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (đóng góp) -->
- 2026-12-16 — S044-19 (G06) code xong: NSU04 in 02-LĐTL có cột ký nhận và phiếu lương từng người (in / lưu PDF bằng trình duyệt, HR gửi); bảng chưa duyệt in kèm "BẢN TÍNH THỬ", dòng lương bảo mật không in. <!-- [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (đóng góp) -->
- 2026-12-16 — S044-17 (G04), S044-18 (G05) code xong: đơn vị BHXH ở NSU09, NSU17 nộp BH gộp theo đơn vị × tháng (mỗi chi nhánh một chứng từ, chờ G01 / obs-0006 để gộp), hạn nộp cuối tháng, D02-LT xuất Excel cột chung; tệp đúng mẫu QĐ 366 chờ mẫu. <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G04 / G05 (đóng góp) -->
- 2026-12-16 — Tài liệu nghiệp vụ lương (bản 15/12) liệt kê G01–G24; thêm S044-14..37. Q1–Q4 đã chốt 15/12; xuất tệp theo mẫu nhà nước chờ mẫu / XSD. <!-- [2026-12-16 09:26 AM khanhtd] PHASE-044 — nhật ký (đóng góp) -->
- 2026-12-09 — Nhận bản mô tả nghiệp vụ chuỗi bán lẻ (khanhtd); đối chiếu ở [00 §8](00-MASTER-PLAN.md), thêm S044-8..13, Q044-6..8. <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — nhật ký (đóng góp) -->
- 2026-12-05 — W0: chủ dự án chốt Q030-1 (một module `nhan-su`, khanhtd chuyển lời). Mở phase, viết chữ chốt khuôn `payroll`.
