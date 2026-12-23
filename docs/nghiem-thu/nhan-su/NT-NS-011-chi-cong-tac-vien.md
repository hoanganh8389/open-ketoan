# NT-NS-011 · Chi thu nhập cho cộng tác viên, thuê ngoài không có HĐLĐ (khấu trừ 10%)
<!-- [2026-12-18 12:03 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G21 (§6.3 dòng "Cộng tác viên, lao động thuê ngoài", §6.5 dòng 2) và câu trả lời 18/12/2026: hồ sơ loại cộng tác viên + bảng chi riêng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU02 Hồ sơ nhân viên (loại hồ sơ) · NSU19 mới: Chi cộng tác viên, thuê ngoài · NSU05 chi / nộp thuế · NSU09 Cài đặt · NSU11 Thuế TNCN |
| Bộ phận yêu cầu | Phòng kế toán (kế toán thuế, kế toán thanh toán) |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt phạm vi (18/12/2026); quy tắc 2, 6, 8, 9 đề xuất |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Doanh nghiệp chi tiền công cho cộng tác viên, người làm thuê ngoài theo hợp đồng dịch vụ / khoán việc, không ký HĐLĐ. Hiện chỉ khấu trừ thuế được qua bảng lương của người có HĐLĐ, nên khoản chi ngoài bảng lương không khấu trừ 10% và không vào bảng kê, tờ khai 05/KK, chứng từ khấu trừ.

## 2. Quy tắc

1. **Hồ sơ loại "Cộng tác viên / thuê ngoài"** ở NSU02 (cùng danh mục nhân viên DM04, cùng mã): không lập HĐLĐ, nên không vào bảng công, bảng lương tháng, bảo hiểm, phép năm, đợt thưởng. Hồ sơ nhân viên đã có hợp đồng không đổi sang loại này được.
2. *(đề xuất)* Lập HĐLĐ cho hồ sơ cộng tác viên → chặn (`NS_CTV_CONTRACT`); đổi hồ sơ đã có hợp đồng sang cộng tác viên → chặn (`NS_CTV_HAS_CONTRACT`).
3. **Bảng chi thu nhập** (NSU19), theo chi nhánh × kỳ, nhiều bảng một kỳ: tiêu đề, căn cứ (số hợp đồng dịch vụ, biên bản nghiệm thu); mỗi dòng một cộng tác viên đang dùng với **số tiền trước thuế** > 0. Mỗi bảng là **một lần chi** cho mỗi người.
4. **Thuế**, theo tham số thư viện đang dùng cho vãng lai:
   <!-- [2026-12-18 12:14 PM khanhtd] PHASE-044 — G21 / NT-NS-011: sửa ngưỡng theo thư viện tham số (TNCN_NGUONG_KHAU_TRU_VANG_LAI đổi từ 01/07/2026) (đóng góp) -->
   - cư trú: số chi của lần đó từ ngưỡng `TNCN_NGUONG_KHAU_TRU_VANG_LAI` của thư viện tham số pháp lý theo ngày chi (2.000.000 tới 30/06/2026; 5.000.000 từ 01/07/2026, Nghị định 253/2026) trở lên → khấu trừ 10% trên toàn bộ số chi; dưới ngưỡng → 0;
   - có bản cam kết thu nhập dưới ngưỡng của năm (NSU11) → 0;
   - không cư trú → 20%, không giảm trừ.
   Không giảm trừ gia cảnh, không trừ bảo hiểm.
5. **Duyệt**: như bảng lương (gửi duyệt → duyệt theo số cấp ở cài đặt → ghi sổ; trả lại, bỏ ghi sổ có lý do; người tính không tự duyệt).
6. *(đề xuất)* **Ghi sổ**: mỗi người một phiếu kế toán qua cửa nạp, như đợt thưởng (Kernel chỉ nhận một chứng từ payroll mỗi chi nhánh × kỳ, bảng lương tháng đã giữ chỗ đó): lý do "Chi phí cộng tác viên, thuê ngoài" (Nợ chi phí 641 / 642 / Có 334) và lý do thuế (Nợ 334 / Có 3335). Lý do thuế riêng để trống thì dùng lý do thuế trên thưởng (cùng cặp tài khoản). Kết quả định khoản đúng như đã chốt (Nợ chi phí / Có 334, Có 3335).
7. **Chi tiền, nộp thuế**: ở NSU05 như đợt thưởng (lệnh chi chuyển khoản, phiếu nộp thuế TNCN của bảng).
8. *(đề xuất)* **Quyền**: dùng quyền bảng lương (xem / lập / duyệt / bỏ duyệt) — không thêm nhóm quyền mới.
9. *(đề xuất)* **Báo cáo**: bảng kê TNCN, tờ khai 05/KK (người cư trú: [18], [21], [30], [33], [43] theo cách tính hiện có của vãng lai), chứng từ khấu trừ, chi phí nhân sự / doanh thu (G24) tự gồm các bảng chi đã ghi sổ. Hồ sơ cộng tác viên hiện ở danh sách thuế năm (NSU11) để khai cam kết.

## 3. Không được sai

- Người có HĐLĐ không được trả qua bảng chi cộng tác viên (tránh né lũy tiến): chỉ hồ sơ loại cộng tác viên vào được bảng.
- Số chi từ ngưỡng không có cam kết thì luôn khấu trừ; ngưỡng xét trên từng lần chi, không cộng dồn tháng.
- Thực nhận = số chi − thuế; Nợ chi phí = số chi trước thuế.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | CTV cư trú, chi 5.000.000 | Thuế 500.000, thực nhận 4.500.000; sổ Nợ chi phí 5.000.000 / Có 334; Nợ 334 / Có 3335 500.000 |
| 2 | CTV cư trú, kỳ từ 07/2026, chi 4.999.999 (dưới ngưỡng 5.000.000) | Thuế 0 |
| 3 | CTV có cam kết năm, chi 5.000.000 | Thuế 0 |
| 4 | CTV không cư trú, chi 3.000.000 | Thuế 600.000 |
| 5 | Thêm nhân viên có HĐLĐ vào bảng chi | Chặn |
| 6 | Lập HĐLĐ cho hồ sơ CTV | Chặn `NS_CTV_CONTRACT` |
| 7 | Bảng chi đã ghi sổ | Có trong bảng kê TNCN, 05/KK (cư trú), chứng từ khấu trừ của người đó |
| 8 | Người tính tự duyệt | Chặn như bảng lương |

## 5. Chưa chốt

- Quy tắc 2, 6, 8, 9: làm theo đề xuất, chờ kế toán xác nhận.
- Chọn tài khoản chi phí theo từng bảng (641 / 642 / 154…) thay vì một lý do chung — chưa làm; người lập chọn lý do khác trên bảng là bước sau.
- Chi cho người không có hồ sơ (một lần, không có MST) — phải lập hồ sơ CTV trước.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A5:** người lập chọn lý do chi phí theo từng bảng chi (641, 642, 154…); để trống thì theo NSU09. Đã làm.
- **B5, B6, B13:** quy tắc 2, 6, 8, 9 — đồng ý.
