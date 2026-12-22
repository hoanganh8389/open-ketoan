# Nhân sự – lương – bảo hiểm: luồng đi, rà soát hạch toán và mockup

<!-- [2026-12-22 02:50 PM khanhtd] PHASE-044 — tài liệu nghiệp vụ: luồng nhân sự – lương – bảo hiểm, kết quả rà hạch toán trên đơn vị demo-ns, mockup phần cần bổ sung (đóng góp) -->

Ngày 22/12/2026 · Phiên bản 0.1 · Trạng thái: **Bản nháp** · Bổ sung cho Silk `hr.payroll` 0.8.0

Người đọc: kế toán trưởng, người phụ trách nhân sự, người làm tiếp phân hệ nhân sự.

## 1. Tổng quan nghiệp vụ

Bổ sung cho `hr.payroll` 0.8.0: không đổi quy tắc nào đang chạy. Tài liệu thêm ba việc:

- vẽ lại luồng đi đủ 15 bước, từ hồ sơ nhân viên tới khoá tài khoản khi nghỉ việc;
- ghi kết quả rà hạch toán lương, bảo hiểm, thuế trên một đơn vị demo có số thật;
- nêu ba chỗ cần bổ sung, tô đỏ ①②③.

**Kết quả rà hạch toán:** chạy đủ một tháng lương 11/2026 cho 7 nhân viên, 4 chi nhánh. Sổ cân (Nợ = Có = 241.142.500). Sau khi chi và nộp, các tài khoản 334 (từng người), 3382, 33831, 3384, 3386, 3335 đều về 0. Tỷ lệ trích, trần, giảm trừ, miễn thuế làm thêm khớp tính tay.

**Ba chỗ cần quyết hoặc sửa:**

1. ① Hợp đồng thử việc đang **vừa đóng BH vừa khấu trừ thuế 10%**. Hai cách này đi với hai loại hợp đồng khác nhau. Cần kế toán trưởng chốt (Q044-11). **Chặn.**
2. ② BH doanh nghiệp đóng và KPCĐ vào chung tài khoản **64111 / 64211 "Chi phí tiền lương"**, dù hệ tài khoản có 64112 / 64212 "Chi phí BHXH, BHYT, BHTN". Do luật định khoản của Kernel chỉ có một vai tài khoản chi phí. Đề xuất lõi (Q044-12).
3. ③ Diễn giải dòng trừ đoàn phí hiện mã "Khoản trừ NS-DOAN-PHI" thay vì tên lý do. Đề xuất lõi.

## 2. Hiện trạng

Đọc ở nhánh `feat/phase-044-b4-b11`, commit `fe6f42ca2`, bản cài trên máy (localhost:8088) dựng lại từ nhánh này ngày 22/12/2026.

| Phần | Màn | Nguồn | Trạng thái |
|---|---|---|---|
| Hồ sơ, người phụ thuộc, số tài khoản | NSU02 | `modules/nhan-su/web/screens/NhanVienPage.tsx`, R11, R22 | Đã có |
| Hợp đồng (vô thời hạn, có thời hạn, thử việc, lương net) | NSU03 | `modules/nhan-su/api/domain/rules.ts`, R25 | Đã có |
| Chức vụ, nơi làm việc, tài khoản đăng nhập | NSU02, NSU09 | R33, NT-NS-017 | Đã có (đã lên dev #2432) |
| Chấm công, đơn từ | NSU06 | R26 | Đã có |
| Tạm ứng | NSU15 | R02, R04 | Đã có |
| Bảng lương: lập, tính, duyệt, ghi sổ | NSU04 | `modules/nhan-su/api/bang-luong.ts`, `modules/nhan-su/api/domain/luong.ts` | Đã có |
| Định khoản bảng lương | Kernel | `packages/kernel/src/modules/posting/rules/payroll.rule.ts` | Đã có, xem ②③ |
| Lệnh chi hai cấp, trả về | NSU05, NSU16 | R01, R06, R17 | Đã có |
| Nộp BH theo đơn vị BHXH, KPCĐ, đoàn phí, thuế | NSU17, NSU05 | R07, R23 | Đã có |
| Đối chiếu C12-TS, trợ cấp trả thay lương | NSU17 | R18, R19 | Đã có |
| Tờ khai 05/KK, 05/QTT | NSU11 | R10, R28, R31 | Đã có |
| Nghỉ việc → thu hồi quyền, khoá tài khoản | NSU12, NSU02 | R34 | Đã có trên nhánh, **chưa lên dev** |

Cách khấu trừ thuế của thử việc: `docs/huong-dan/nhan-su.md` đã ghi "hợp đồng thử việc riêng dưới 3 tháng khấu trừ 10% (hiện: có)" và "điểm này chờ kế toán trưởng xác nhận". Đây là **đã ghi, chưa chốt**, không phải đề xuất mới.

**Dữ liệu demo:** đơn vị `demo-ns` (dữ liệu giả), nạp qua API như thao tác trên màn hình. Gồm:

- cơ cấu Công ty CN01 ⊃ Vùng Bắc (CH01, CH02), Vùng Nam (CH03);
- 2 đơn vị BHXH (Hà Nội, TP HCM), 4 chức vụ, 7 hồ sơ có hợp đồng đã duyệt;
- 3 tài khoản nhân viên đã cấp;
- bảng công, tạm ứng, bảng lương 11/2026 đã ghi sổ, đã chi, đã nộp;
- một người nghỉ việc chờ khoá tài khoản;
- bảng công và bảng lương 12/2026 để dở.

## 3. Mục tiêu và phạm vi

**Trong phạm vi**

- Vẽ luồng đi và vai trò từng bước.
- Rà hạch toán lương, BH, KPCĐ, đoàn phí, thuế TNCN, tạm ứng, chi lương trên dữ liệu demo.
- Đặc tả ba chỗ cần bổ sung ①②③ và câu hỏi cần chốt.

**Ngoài phạm vi**

- Sửa mã ở lần này. ② và ③ thuộc Kernel, chỉ đề xuất lõi.
- Thưởng, lương năng suất, cộng tác viên, quyết toán năm: có trong repo nhưng demo chưa nạp, không rà lần này.
- Workspace riêng theo chức vụ (R33, chưa đặc tả).
- Bộ chọn cây cho nơi làm việc (R33, phần giao diện chung).

## 4. Bản đồ tri thức Silk

| Silk (ID, phiên bản) | Repo, commit | Dùng thật không | Trạng thái của Silk | Quy tắc kế thừa |
|---|---|---|---|---|
| `hr.payroll` 0.8.0 | open-ketoan, ghim `8c334c9db` | Có: mọi bước 1–15 | Nháp (`docs/silk/hr.payroll.silk.md`) | R01–R34 kế thừa, không sửa |

- **NOT_FOUND:** không có sợi riêng cho "phân loại chi phí BH doanh nghiệp đóng". Đã tìm trong `docs/silk/index.json`, `docs/huong-dan/nhan-su.md`, `payroll.rule.ts`, `posting-config/scheme.ts`.
- **Tri thức mới:** ① cách tính của thử việc phải thống nhất giữa BH và thuế (R35, đề xuất); ② ③ thuộc lõi.
- **Mâu thuẫn:** hợp đồng thử việc mặc định "Tham gia bảo hiểm" = có (`HopDongForm.tsx`), trong khi thuế tính như hợp đồng dưới 3 tháng (`modules/nhan-su/api/domain/thue-tncn.ts#taxMethodOf`).

## 5. Phần còn thiếu

| Muốn | Đã có | Thiếu | Thuộc |
|---|---|---|---|
| Thử việc tính BH và thuế cùng một cách | Thuế: thử việc dưới 3 tháng khấu trừ 10%. BH: theo ô "Tham gia bảo hiểm" của hợp đồng, mặc định có | Ràng buộc hai ô theo cách đã chốt | open-ketoan, module nhân sự (sau Q044-11) |
| BH doanh nghiệp đóng vào 64112 / 64212 | Kernel có vai `payroll_expense_<nhóm>` dùng cho cả lương và BH | Vai riêng cho BH doanh nghiệp đóng | open-ketoan Kernel (đề xuất lõi) |
| Diễn giải khoản trừ đọc được | Kernel ghi `Khoản trừ <mã lý do>` | Lấy tên lý do | open-ketoan Kernel (đề xuất lõi) |
| Khoá tài khoản tự động khi duyệt nghỉ việc | Nút khoá cho người có quyền phân quyền (R34) | Cổng lõi cho module thu hồi vai, khoá người dùng | open-silk (đề xuất trước, R34) |
| Đối chiếu nhanh một đơn vị bằng `scripts/doi-chieu-ke-toan.sql` | Script có trên main | Script lỗi cú pháp ở dòng `set t` (thiếu `\`), không chạy được | open-ketoan, chung (báo Nhóm Lõi) |

## 6. Quy trình nghiệp vụ

![Luồng nhân sự – lương – bảo hiểm](luong-di.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại. Đỏ ①② là phần cần bổ sung; nét đứt xám là đề xuất trước (R34).*

| Bước | Ai | Ở đâu | Làm gì | Ra gì |
|---|---|---|---|---|
| 1 | HR / kế toán lương | NSU02 | Lập hồ sơ: CCCD, MST, số sổ BHXH, số TK, đoàn viên, người phụ thuộc | Hồ sơ, đồng bộ DM04 |
| 2 | Kế toán lập, KTT duyệt | NSU03 | Lập hợp đồng, duyệt cho có hiệu lực | Hợp đồng đang chạy |
| 3 | HR | NSU02 | Chọn chức vụ, nơi làm việc, email | Tài khoản "Chờ cấp" |
| 4 | Người có quyền phân quyền | NSU02 | Cấp tài khoản, gán vai theo từng cửa hàng | Người dùng, mật khẩu tạm |
| 5 | Kế toán lương; KTT chốt | NSU06 | Nhập ngày công, giờ làm thêm, phép, ốm | Bảng công đã chốt |
| 6 | Kế toán lương | NSU15 | Tạm ứng giữa kỳ | Nợ 334 / Có tiền |
| 7 | Kế toán lương | NSU04 | Lập, tính, gửi duyệt bảng lương | Bảng chờ duyệt; ① |
| 8 | KTT | NSU04 | Duyệt, ghi sổ | Chứng từ payroll; ②③ |
| 9 | Kế toán lập; KTT, chủ duyệt | NSU05, NSU16 | Lệnh chi hai cấp | Lệnh đã duyệt |
| 10 | Kế toán | NSU05 | Bấm "đã chuyển" | Nợ 334 / Có 112 từng người |
| 11 | Kế toán | NSU17, NSU05 | Nộp BH theo đơn vị BHXH; KPCĐ, đoàn phí, thuế theo bảng | Nợ 338x, 3335 / Có 112 |
| 12 | Kế toán; KTT nhận lệch | NSU17 | Nhập số C12-TS, đối chiếu | Lệch có lý do |
| 13 | Kế toán | NSU11 | Lập tờ khai 05/KK theo quý, 05/QTT theo năm | Tờ khai, ghi nhận nộp |
| 14 | Kế toán lập, KTT duyệt | NSU12 | Hồ sơ nghỉ việc | Tài khoản "Chờ thu hồi" |
| 15 | Người có quyền phân quyền | NSU02 | Thu hồi quyền, khoá tài khoản | Khoá; giữ mã, `user_id` |

**Nhánh lỗi:** bảng công chưa chốt thì bảng lương tính theo công nhập tay (R04). KTT trả lại thì bảng về nháp. Ngân hàng trả về thì tách lệnh cho người bị trả, chi lại bằng lệnh đó (R17). C12-TS lệch mà chưa có lý do chấp nhận thì nhắc (R18).

## 7. Kết quả mong đợi

Kế toán mở NSU04 bảng 11/2026 CH01 thấy: tổng thu nhập 23.440.000, BH người lao động 2.415.000, đoàn phí 150.000, thuế 0, thực lĩnh 20.875.000, tạm ứng 2.000.000, chuyển khoản 18.875.000.

Sau ngày 20/12, sổ cái đơn vị demo-ns có:

| Tài khoản | Phát sinh Nợ | Phát sinh Có | Số dư |
|---|---|---|---|
| 33411 | 94.200.000 | 94.200.000 | 0 |
| 33831 | 22.822.500 | 22.822.500 | 0 |
| 3384 | 4.027.500 | 4.027.500 | 0 |
| 3386 | 1.790.000 | 1.790.000 | 0 |
| 3382 | 2.313.000 | 2.313.000 | 0 |
| 3335 | 757.000 | 757.000 | 0 |
| 64111 | 60.892.500 | 0 | Nợ 60.892.500 |
| 64211 | 54.340.000 | 0 | Nợ 54.340.000 |
| 11210005 | 0 | 115.232.500 | Có 115.232.500 |

Tiền ra 115.232.500 = chuyển khoản lương 81.522.500 + tạm ứng 2.000.000 + nộp BH 28.640.000 + KPCĐ và đoàn phí 2.313.000 + thuế 757.000.

## 8. Mockup

![Bảng lương: bình thường, thiếu dữ liệu, không đủ quyền](mockup-bang-luong.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | FR |
|---|---|---|
| ① | Dòng hợp đồng thử việc chưa chọn cách tính thì ô BH, thuế, thực lĩnh ghi "Chưa chọn", "Chưa tính", không hiện 0; bảng không gửi duyệt được; hợp đồng có hai lựa chọn | FR01 |

![Bút toán bảng lương: tài khoản chi phí BH và diễn giải](mockup-but-toan.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | FR |
|---|---|---|
| ② | BH doanh nghiệp đóng, KPCĐ vào tài khoản riêng (64112 / 64212) khi đơn vị đặt vai mới; chưa đặt thì như cũ | FR02 |
| ③ | Diễn giải khoản trừ lấy tên lý do: "Trừ đoàn phí vào lương" | FR03 |

**Ba ca:**

| Ca | Thấy trên hình |
|---|---|
| Bình thường | Hình A, số khớp mục 10 |
| Thiếu dữ liệu | Hình B: NV004 "Chưa chọn", dòng tổng "còn thiếu 1 / 2 dòng", thực lĩnh và chuyển khoản "Chưa đủ" |
| Không đủ quyền | Hình C: kế toán không có `nhan-su:confidential-salary-read` thấy dòng NV001 "Nhóm lương bảo mật — không hiện số"; không có `nhan-su:payroll-approve` thì không có nút Duyệt, Ghi sổ (đã có) |

## 9. Quy tắc nghiệp vụ

Quy tắc R01–R34 của `hr.payroll` 0.8.0 **kế thừa**, không sửa. Quy tắc được dùng trực tiếp ở tài liệu này: R01, R02, R03, R04, R06, R07, R13, R17, R18, R23, R25, R33, R34.

Quy tắc mới:

| Mã | Quy tắc | Nguồn | Trạng thái |
|---|---|---|---|
| R35 | Hợp đồng thử việc phải có một cách tính thống nhất: (a) thử việc trong HĐLĐ thì đóng BH và thuế lũy tiến; (b) hợp đồng thử việc riêng thì không đóng BH, khấu trừ 10% khi chi từ ngưỡng. Không được vừa đóng BH vừa khấu trừ 10% | Rà soát 22/12/2026 trên demo-ns, `thue-tncn.ts#taxMethodOf`, `HopDongForm.tsx` | Đề xuất, chờ Q044-11 |
| R36 | Chi phí BH doanh nghiệp đóng và KPCĐ ghi vào vai tài khoản riêng của nhóm chi phí khi đơn vị đã đặt; chưa đặt thì dùng vai chi phí lương như hiện nay | Rà soát 22/12/2026, `payroll.rule.ts` | Đề xuất lõi, chờ Q044-12 |
| R37 | Diễn giải dòng khoản trừ trên bút toán lương ghi tên lý do định khoản, không ghi mã | Rà soát 22/12/2026, `payroll.rule.ts` | Đề xuất lõi |

Đã chốt, không hỏi lại: đoàn phí và KPCĐ cùng tài khoản 3382, hai phiếu nộp riêng (Q044-10, 18/12/2026). Tạm ứng ghi Nợ 334, không dùng 141 (R02).

## 10. Ví dụ số

Tham số (thư viện pháp lý, ngày cuối kỳ 30/11/2026): BHXH 8% / 17,5%, BHYT 1,5% / 3%, BHTN 1% / 1%, KPCĐ 2%. Giảm trừ bản thân 15.500.000, mỗi người phụ thuộc 6.200.000. Đoàn phí 1% lương đóng BH, trần 10% lương cơ sở 2.530.000 = 253.000. Công chuẩn 25.

**NV003, bán hàng CH01, lương HĐ 8.000.000, không đoàn viên**

| Bước | Tính | Số |
|---|---|---|
| Đơn giá giờ | 8.000.000 / 25 / 8 | 40.000 |
| Làm thêm ngày thường 2 giờ | 2 × 40.000 × 150% | 120.000 |
| Làm thêm Chủ nhật 4 giờ | 4 × 40.000 × 200% | 320.000 |
| Tổng thu nhập | 8.000.000 + 120.000 + 320.000 | 8.440.000 |
| Miễn thuế làm thêm (R03, chỉ phần chênh) | 2 × 40.000 × 50% + 4 × 40.000 × 100% | 200.000 |
| BH người lao động | 8.000.000 × 10,5% | 840.000 |
| Thu nhập tính thuế | 8.440.000 − 200.000 − 840.000 − 15.500.000 < 0 | 0 |
| Thực lĩnh | 8.440.000 − 840.000 | 7.600.000 |
| Chuyển khoản | 7.600.000 − tạm ứng 2.000.000 | 5.600.000 |

**NV002, cửa hàng trưởng CH01, 15.000.000, đoàn viên, 1 người phụ thuộc:** BH 1.575.000; đoàn phí 150.000 (dưới trần); thu nhập tính thuế 15.000.000 − 1.575.000 − 15.500.000 − 6.200.000 < 0 → thuế 0; thực lĩnh 13.275.000.

**Kiểm tổng CH01:** BH doanh nghiệp đóng = 23.000.000 × 23,5% = 5.405.000 (BHXH 4.025.000, BHYT 690.000, BHTN 230.000, KPCĐ 460.000). Chi phí của chi nhánh = 23.440.000 + 5.405.000 = 28.845.000.

**NV001, CN01, 30.000.000 + phụ cấp tính BH 2.000.000, đoàn viên, 2 người phụ thuộc:** BH 32.000.000 × 10,5% = 3.360.000; đoàn phí 320.000 vượt trần nên lấy 253.000; thu nhập tính thuế 32.000.000 − 3.360.000 − 15.500.000 − 12.400.000 = 740.000; thuế 5% = 37.000; thực lĩnh 32.000.000 − 3.360.000 − 253.000 − 37.000 = 28.350.000.

**NV004, thử việc CH02, 7.500.000, nghỉ không lương 1 ngày (ca mới ①):** tổng thu nhập 7.500.000 × 24 / 25 = 7.200.000. Hôm nay máy trừ BH 7.500.000 × 10,5% = 787.500 **và** khấu trừ 10% × 7.200.000 = 720.000, thực lĩnh 5.692.500. Theo R35:

| Cách | BH người lao động | Thuế | Thực lĩnh |
|---|---|---|---|
| (a) thử việc trong HĐLĐ | 787.500 | 7.200.000 − 787.500 − 15.500.000 < 0 → 0 | 6.412.500 |
| (b) hợp đồng thử việc riêng | 0 | 10% × 7.200.000 = 720.000 | 6.480.000 |

Ví dụ ②: chuyển 5.405.000 từ 64111 sang 64112. Tổng chi phí chi nhánh vẫn 28.845.000, sổ vẫn cân.

## 11. Yêu cầu chức năng

| Mã | Yêu cầu | Quy tắc | Mockup |
|---|---|---|---|
| FR01 | Hợp đồng thử việc có lựa chọn "Thử việc trong HĐLĐ" / "Hợp đồng thử việc riêng". Ô "Tham gia bảo hiểm" và cách khấu trừ thuế theo lựa chọn đó. Hợp đồng thử việc cũ chưa chọn thì dòng bảng lương ghi "Chưa chọn", bảng không gửi duyệt được (mã lỗi mới, ví dụ `NS_HD_PROBATION_MODE`) | R35 | ① |
| FR02 | Kernel thêm vai tài khoản chi phí BH doanh nghiệp đóng theo từng nhóm chi phí (bán hàng, quản lý, sản xuất, phân xưởng). Chưa đặt thì dùng vai chi phí lương. Bút toán đã ghi không đổi | R36 | ② |
| FR03 | Kernel ghi diễn giải dòng khoản trừ bằng tên lý do định khoản | R37 | ③ |

## 12. Dữ liệu

| Trường | Kiểu | Nguồn | Bắt buộc | Đã có hay thêm mới |
|---|---|---|---|---|
| `contracts.insured` | boolean | hợp đồng | có | Đã có |
| `contracts.kind = probation` | text | hợp đồng | có | Đã có |
| Cách thử việc (`contracts.probation_mode`: `in_contract` / `separate`) | text | hợp đồng | với thử việc | Thêm mới (FR01, migration module) |
| Vai `payroll_ins_expense_<nhóm>` | vai tài khoản | cài đặt định khoản | không | Thêm mới (FR02, Kernel) |
| Tên lý do định khoản | text | `posting_reasons` | có | Đã có (FR03 chỉ đọc) |

## 13. Ảnh hưởng kế toán

Bút toán bảng lương BL-2026-11-CH01, ghi sổ 30/11/2026 (bút toán thật của demo-ns):

| Diễn giải | Nợ | Có | Số tiền |
|---|---|---|---|
| Lương phải trả | 64111 | 33411 (theo người) | 23.440.000 |
| BH người lao động đóng | 33411 | 33831, 3384, 3386 | 2.415.000 |
| BHXH doanh nghiệp đóng | 64111 | 33831 | 4.025.000 |
| BHYT doanh nghiệp đóng | 64111 | 3384 | 690.000 |
| BHTN doanh nghiệp đóng | 64111 | 3386 | 230.000 |
| KPCĐ | 64111 | 3382 | 460.000 |
| Trừ đoàn phí | 33411 | 3382 | 150.000 |
| **Cộng** | | | **31.410.000** |

Chứng từ khác: tạm ứng (Nợ 33411 / Có 11210005, 2.000.000, 15/11), chi lương từng người (Nợ 33411 / Có 11210005, 05/12), nộp BH theo đơn vị BHXH, KPCĐ, đoàn phí, thuế (Nợ 338x, 3335 / Có 11210005, 20/12).

- **FR01** đổi số BH và thuế của dòng thử việc ở bảng lương **chưa ghi sổ**. Bảng đã ghi sổ không tự tính lại: sửa kỳ cũ theo R16 (truy lĩnh / truy thu ở bảng kỳ sau).
- **FR02** chỉ đổi tài khoản Nợ của bút toán **ghi từ khi đặt vai**. Bút toán cũ giữ nguyên (sổ chỉ thêm). Báo cáo chi phí theo khoản mục 64112 / 64212 thay đổi từ kỳ đó.
- **FR03** chỉ đổi chữ diễn giải, không đổi số.
- Kỳ đã khoá: không ảnh hưởng, vì không có bút toán nào bị ghi lại.

## 14. Phân quyền

| Thao tác | Mã quyền đã có | Chủ đơn vị | KTT | Kế toán |
|---|---|---|---|---|
| Lập, sửa hợp đồng (chọn cách thử việc FR01) | `nhan-su:labor-contract-create` | Có | Có | Có |
| Duyệt hợp đồng | `nhan-su:labor-contract-approve` | Có | Có | Không |
| Lập, tính bảng lương | `nhan-su:payroll-create` | Có | Có | Có |
| Duyệt, ghi sổ bảng lương | `nhan-su:payroll-approve` | Có | Có | Không |
| Xem lương nhóm bảo mật | `nhan-su:confidential-salary-read` | Có | Không | Không |
| Lập lệnh chi, nộp | `nhan-su:salary-payment-create` | Có | Có | Có |
| Duyệt lệnh chi cấp 1, cấp 2 | `nhan-su:payment-order-approve`, `nhan-su:payment-order-approve-final` | Có | Cấp 1 | Không |
| Duyệt nghỉ việc | `nhan-su:termination-approve` | Có | Có | Không |
| Khoá tài khoản | `users:write` (lõi) | Có | Không | Không |
| Đặt vai tài khoản (FR02) | quyền cài đặt định khoản của Kernel | theo Kernel | theo Kernel | Không |

FR01, FR02, FR03 không thêm mã quyền mới.

## 15. Ngoại lệ và điều không được sai

| Mã | Nội dung |
|---|---|
| EX01 | Hợp đồng thử việc đã duyệt trước khi có FR01: không tự đổi. Bảng lương nháp báo "Chưa chọn" tới khi kế toán chọn cách |
| EX02 | Đơn vị chưa đặt vai chi phí BH riêng: định khoản như hiện nay (FR02) |
| EX03 | Thử việc chuyển chính thức giữa tháng: mỗi hợp đồng tính theo cách của nó trong phần ngày của nó |
| INV01 | Mỗi bút toán lương cân Nợ = Có |
| INV02 | Sau khi chi hết, 334 từng nhân viên của kỳ về 0 |
| INV03 | Sau khi nộp đủ, 33831, 3384, 3386, 3382, 3335 của kỳ về 0 |
| INV04 | Không dòng nào vừa đóng BH bắt buộc vừa khấu trừ 10% (R35) |
| INV05 | Đổi vai tài khoản không đổi tổng chi phí nhân viên của kỳ (R36) |

## 16. Nghiệm thu

| Mã | Tình huống | Kết quả đúng | FR |
|---|---|---|---|
| UAT01 | Hợp đồng thử việc, chọn "trong HĐLĐ", NV004 7.200.000 | BH 787.500, thuế 0, thực lĩnh 6.412.500 | FR01 |
| UAT02 | Cùng NV004, chọn "riêng" | BH 0, thuế 720.000, thực lĩnh 6.480.000 | FR01 |
| UAT03 | Hợp đồng thử việc cũ chưa chọn | Dòng ghi "Chưa chọn"; gửi duyệt bị chặn đúng mã lỗi | FR01 |
| UAT04 | Ca sai: gửi thẳng API hợp đồng thử việc riêng có `insured = true` | Bị từ chối, chỉ vào ô cách thử việc | FR01 |
| UAT05 | Đặt vai chi phí BH bán hàng = 64112, ghi sổ bảng CH01 | 5.405.000 vào 64112, 23.440.000 vào 64111, cộng 31.410.000 | FR02 |
| UAT06 | Chưa đặt vai | Như bút toán hiện tại, 28.845.000 vào 64111 | FR02 |
| UAT07 | Bảng đã ghi sổ trước khi đặt vai | Bút toán cũ không đổi | FR02 |
| UAT08 | Ghi sổ bảng có đoàn phí | Diễn giải "Trừ đoàn phí vào lương" | FR03 |
| UAT09 | Kế toán không có quyền duyệt mở bảng | Không thấy nút Duyệt, Ghi sổ; gọi thẳng API bị từ chối | FR01 |

**Đã chạy ngày 22/12/2026 (LOCAL_ONLY, bản cài máy này, đơn vị demo-ns, commit `fe6f42ca2`):** các phép đối chiếu ở mục 7 và mục 13, tính tay NV001, NV002, NV003, NV004 khớp số máy. UAT01–UAT09 **chưa chạy**: các yêu cầu chưa làm.

## 17. Bảng điểm sẵn sàng của tài liệu

| Tiêu chí | Trọng số | Mức | Điểm |
|---|---|---|---|
| Xác minh hiện trạng | 10 | Đã kiểm chứng (đọc mã, chạy trên demo-ns) | 10 |
| Mục tiêu và phạm vi | 10 | Đã đặc tả | 7 |
| Quy trình | 10 | Đã đặc tả | 7 |
| Mockup và kết quả mong đợi | 10 | Đã đặc tả | 7 |
| Quy tắc và ví dụ | 15 | Đã kiểm chứng (số máy khớp tính tay) | 15 |
| Yêu cầu chức năng | 10 | Đã đặc tả | 7 |
| Kế toán và toàn vẹn dữ liệu | 10 | Đã kiểm chứng (sổ cân, tài khoản trung gian về 0) | 10 |
| Ngoại lệ và phân quyền | 10 | Đã đặc tả | 7 |
| Nghiệm thu | 10 | Đang chờ (UAT chưa chạy) | 3 |
| Truy vết và Silk | 5 | Đã đặc tả | 3,5 |
| **Tổng** | **100** | | **76,5** |

**Điều kiện chặn:** Q044-11 (cách tính BH và thuế của thử việc) là điều pháp luật, chưa quyết. Kết luận: **Chưa sẵn sàng triển khai FR01**. FR02, FR03 không chặn về nghiệp vụ, nhưng phải qua đề xuất lõi.

## 18. Bảng điểm Silk

| Chỉ số | Giá trị |
|---|---|
| Discovery | Tìm ở `docs/silk/index.json`, `docs/huong-dan/nhan-su.md`, 17 phiếu `docs/nghiem-thu/nhan-su/`, mã module và Kernel. Thấy 1 sợi cùng ý định: `hr.payroll` |
| Reuse | 34 / 37 quy tắc kế thừa |
| Coverage | Bước 1–15 đều có quy tắc trong `hr.payroll` |
| Delta | 3 quy tắc mới (R35, R36, R37), 0 quy tắc sửa |
| Traceability | 3 / 3 FR có quy tắc, mockup và UAT |
| Continuity | EVOLVE |
| Handoff Readiness | Đủ khối bàn giao |
| Rediscovery Cost Saved | Chưa đo |

## 19. Điều cần quyết

| Mã | Câu hỏi | Repo đã có gì | Còn phải chốt | Đề xuất | Hệ quả | Ai quyết | Chặn |
|---|---|---|---|---|---|---|---|
| Q044-11 | Nhân viên thử việc: đóng BH và tính thuế lũy tiến, hay hợp đồng thử việc riêng không đóng BH và khấu trừ 10%? | Thuế: thử việc dưới 3 tháng khấu trừ 10% (`thue-tncn.ts`, hướng dẫn ghi "chờ KTT xác nhận"). BH: mặc định có | Công ty dùng cách nào, hay cả hai tuỳ người | Có cả hai lựa chọn trên hợp đồng (FR01), mặc định "thử việc trong HĐLĐ" | Đổi số BH, thuế, thực lĩnh của người thử việc từ kỳ áp dụng | Kế toán trưởng | Có |
| Q044-12 | BH doanh nghiệp đóng và KPCĐ có cần tách sang 64112 / 64212 không? | Hệ tài khoản demo có 64112, 64212. Kernel chỉ có một vai | Có tách không; KPCĐ tách theo BH hay để chung lương | Tách cả BH và KPCĐ sang tài khoản BH (FR02) | Báo cáo chi phí theo khoản mục đổi từ kỳ đặt vai | Kế toán trưởng; Nhóm Lõi duyệt đề xuất Kernel | Không |

Câu đã hỏi, đang chờ trả lời (không hỏi lại, xem trang câu hỏi phần E): quyết toán nghỉ việc của hợp đồng net (G20), chỉ tiêu ghi thu nhập miễn thuế thay [57] (G18), ngày lễ khi đếm ngày làm việc (R04, R05), đối chiếu tiền BHXH chuyển về (G12).

## 20. Bàn giao Silk và nguồn

```yaml
silk_handoff:
  intent: Luồng nhân sự – lương – bảo hiểm từ hồ sơ tới khoá tài khoản; thống nhất BH và thuế của thử việc; tách chi phí BH doanh nghiệp đóng
  decision: EVOLVE
  existing: [{id: hr.payroll, version: 0.8.0, repo: open-ketoan, commit: 8c334c9db}]
  candidate: null
  base_commit: fe6f42ca2 (feat/phase-044-b4-b11, đọc 22/12/2026)
  rules: [R01, R02, R03, R04, R06, R07, R13, R17, R18, R23, R25, R33, R34, R35, R36, R37]
  invariants: [INV01, INV02, INV03, INV04, INV05]
  exceptions: [EX01, EX02, EX03]
  requirements: [FR01, FR02, FR03]
  uat: [UAT01, UAT02, UAT03, UAT04, UAT05, UAT06, UAT07, UAT08, UAT09]
  confirmed: [Q044-10 đoàn phí và KPCĐ cùng 3382 hai phiếu nộp (18/12/2026), R02 tạm ứng ghi Nợ 334, R34 nghỉ việc thu hồi quyền khoá tài khoản giữ mã và user_id (22/12/2026)]
  open_decisions: [Q044-11, Q044-12]
  blocking: [Q044-11]
  sources: [docs/silk/hr.payroll.silk.md, docs/huong-dan/nhan-su.md, modules/nhan-su/api/domain/thue-tncn.ts, modules/nhan-su/web/screens/HopDongForm.tsx, packages/kernel/src/modules/posting/rules/payroll.rule.ts, packages/kernel/src/modules/posting-config/scheme.ts, đơn vị demo-ns trên bản cài máy này]
  contributors: [khanhtd]
  sharing: private
```

**Nguồn:** `docs/silk/hr.payroll.silk.md` · `docs/huong-dan/nhan-su.md` · `docs/nghiem-thu/nhan-su/` · `modules/nhan-su/api/bang-luong.ts` · `modules/nhan-su/api/domain/luong.ts` · `modules/nhan-su/api/domain/so-sach.ts` · `packages/kernel/src/modules/posting/rules/payroll.rule.ts` · `libraries/vn.tham-so-phap-ly/sources/tham-so-phap-ly-2026-11-07.json`.

Một số căn cứ trong thư viện tham số pháp lý (lương cơ sở 2.530.000 từ 01/07/2026 theo NĐ 161/2026, tỷ lệ trích) là số của thư viện, tài liệu này không đối chiếu lại với văn bản gốc. Kế toán trưởng nên soát.

Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *Triển khai nghiệp vụ này.*
