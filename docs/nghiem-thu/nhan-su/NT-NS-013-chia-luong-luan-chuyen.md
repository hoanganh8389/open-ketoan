# NT-NS-013 · Chia chi phí lương nhân viên luân chuyển theo giờ công từng cửa hàng
<!-- [2026-12-18 02:03 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G19 (§4.5 dòng 1 "Nhân viên luân chuyển: chia 641 theo giờ công tại từng cửa hàng") (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU06 Bảng công (ngày HT, đơn hỗ trợ) · NSU04 Bảng lương (ghi sổ) · NSU09 Cài đặt |
| Bộ phận yêu cầu | Phòng kế toán (kế toán chi phí), quản lý vùng |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt Q-G19-1, Q-G19-2 (18/12/2026); Q-G19-3 chốt 21/12/2026 (dưới 4 giờ không chia) · Đã có mã (18/12/2026) <!-- [2026-12-18 04:02 PM khanhtd] PHASE-044 — G19 / NT-NS-013: nhân viên luân chuyển (đóng góp) --> |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Nhân viên luân chuyển làm ở nhiều cửa hàng trong tháng. Chi phí lương phải về đúng trung tâm chi phí (TTCP) của từng cửa hàng theo giờ công đã làm ở đó, để báo cáo lãi lỗ cửa hàng và tỉ lệ chi phí nhân sự / doanh thu (G24) đúng.

## 2. Hiện trạng

- Mỗi nhân viên có một chi nhánh, một nhóm chi phí và một bộ phận cố định; bảng lương ghi Nợ 64111 (chiều bộ phận) / Có 33411 toàn bộ về chi nhánh của hồ sơ.
- Bảng công có mã **HT "hỗ trợ cửa hàng khác"** (hưởng lương, đơn loại `support`) nhưng **không ghi hỗ trợ cửa hàng nào**.
- Kernel nhận một chứng từ bảng lương mỗi chi nhánh × kỳ và **từ chối một nhân viên xuất hiện hai dòng** trong cùng bảng — nên không chia được bằng cách tách dòng bảng lương.

## 3. Quy tắc (đề xuất)

1. Ngày **HT** và đơn hỗ trợ ghi thêm **cửa hàng được hỗ trợ** (mã chi nhánh của Core, khác chi nhánh của bảng công). Ngày HT cũ không có cửa hàng → coi là của chi nhánh nhà.
2. **Giờ công** của một ngày = giờ của ca xếp ngày đó (`X`, `HT`: đủ ca; `X/2`: nửa ca) + giờ làm thêm ngày đó. Ngày không xếp ca: dùng giờ làm mỗi ngày của chính sách lương (8 giờ).
3. **Tỉ lệ chia** của người đó trong kỳ = giờ công ở từng cửa hàng / tổng giờ công đã làm. Ngày phép, lễ, việc riêng có lương, ốm… không có giờ làm → **không** làm thay đổi tỉ lệ (theo cửa hàng nhà).
4. **Phần được chia** = chi phí lương của dòng đó trên bảng lương (tổng thu nhập + BH, KPCĐ doanh nghiệp đóng) — câu Q-G19-2.
5. **Cách ghi sổ** — câu Q-G19-1.
6. Làm tròn: chia theo đồng, phần lẻ dồn về cửa hàng nhà; tổng các phần = đúng chi phí của dòng.
7. Bỏ ghi sổ bảng lương → bỏ luôn bút toán chia của bảng đó.

## 4. Không được sai

- Tổng chi phí lương của người đó không đổi sau khi chia (chỉ đổi nơi chịu chi phí).
- 334, BH phải nộp, thuế TNCN của người đó không đổi, vẫn ở bảng lương chi nhánh nhà.
- Người không có ngày HT ở cửa hàng khác → không sinh bút toán chia.

## 5. Chưa chốt

<!-- [2026-12-18 03:12 PM khanhtd] PHASE-044 — G19: chốt 18/12 (đóng góp) -->
**Chốt 18/12/2026:** Q-G19-1 = (a) phiếu kế toán qua 13681 / 33681 giữa hai chi nhánh; Q-G19-2 = (a) chia tổng thu nhập + BH, KPCĐ doanh nghiệp đóng. Q-G19-3: làm theo đề xuất (luôn chia khi có giờ HT), chờ xác nhận.


- **Q-G19-1 · Ghi sổ thế nào khi hai cửa hàng là hai chi nhánh?**
  - (a, đề xuất) Hai cửa hàng thuộc cùng sổ: sau khi ghi sổ bảng lương, module lập **phiếu kế toán chuyển chi phí nội bộ**: tại chi nhánh nhà Nợ 13681 (chi nhánh B) / Có 64111; tại chi nhánh B Nợ 64111 / Có 33681 (chi nhánh nhà). Cần kế toán khai hai lý do loại journal.
  - (b) Không qua 136/336: chỉ chuyển chi phí trong **chi nhánh nhà** sang **bộ phận** (chiều department) của cửa hàng B — báo cáo theo bộ phận đúng, báo cáo theo chi nhánh vẫn dồn ở nhà.
- **Q-G19-2 · Chia những gì?** (a, đề xuất) tổng thu nhập + BH, KPCĐ doanh nghiệp đóng (cả hai là chi phí 641); (b) chỉ tổng thu nhập.
- **Q-G19-3 · Ngưỡng:** có chia khi giờ ở cửa hàng khác rất ít không (đề xuất: luôn chia khi có giờ HT).

<!-- [2026-12-18 04:02 PM khanhtd] PHASE-044 — G19 / NT-NS-013: nhân viên luân chuyển (đóng góp) -->
**Đã làm:**
- Ngày công và đơn hỗ trợ có ô *cửa hàng được hỗ trợ* (`timesheet_days.support_branch`, `leave_requests.support_branch`, migration `0025_chia_luong_luan_chuyen.sql`); chặn NS_CC / NS_DT_SUPPORT_NOT_HT, _SAME, _BRANCH.
- Ghi sổ bảng lương tháng gửi kèm cặp phiếu kế toán theo từng cửa hàng nhận (`nhan-su:chia-cp:<bảng>:<cửa hàng>:out|in`), dòng theo nhân viên; lưu `payroll_cost_splits`; bỏ ghi sổ huỷ theo. Chặn NS_CHIA_REASON_MISSING, NS_CHIA_BRANCH_PARTNER.

**Còn mở (làm theo hiện trạng, chờ xác nhận):**
- Phiếu chuyển ghi Có / Nợ **một** tài khoản chi phí theo lý do (ví dụ 64111), kể cả phần BH doanh nghiệp đóng; bảng lương ghi BH doanh nghiệp đóng vào tài khoản chi phí theo nhóm. Muốn tách 64111 / 64112 thì cần thêm lý do thứ hai.
- Đối tượng nội bộ `CN-<mã>` do sổ tự lập khi có phiếu chuyển tiền giữa hai chi nhánh; module không có cổng lõi để lập, nên chặn và nhờ kế toán thêm ở danh mục đối tượng (khoảng trống lõi, ghi ở Capability Map).
- Nhóm chi phí khác bán hàng có giờ HT: không chia; chi tiết bảng lương báo mã nhân viên, không chặn ghi sổ. <!-- [2026-12-21 08:43 AM khanhtd] PHASE-044 — G19: đã báo trên màn (đóng góp) -->

## 6. Tình huống nghiệm thu (dữ liệu giả, theo đề xuất)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | NV nhà CN01, 26 công `X` ca 8 giờ (208 giờ), 6 ngày HT ở CN02 ca 8 giờ (48 giờ); chi phí lương 10.400.000 | Tổng 256 giờ; CN02 chịu 10.400.000 × 48 / 256 = 1.950.000; CN01 còn 8.450.000 <!-- [2026-12-18 03:42 PM khanhtd] PHASE-044 — G19: sửa số tính tay (tổng giờ gồm cả giờ HT) (đóng góp) --> |
| 2 | Như 1, thêm 2 ngày phép P | Tỉ lệ không đổi: CN02 vẫn 48 / 256 |
| 3 | NV không có ngày HT | Không có bút toán chia |
| 4 | Ngày HT mà không ghi cửa hàng (dữ liệu cũ) | Tính vào CN01 |
| 5 | Chọn cửa hàng HT trùng chi nhánh của bảng công | Chặn |
| 6 | Bỏ ghi sổ bảng lương CN01 | Bút toán chia của bảng cũng bị bỏ |

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A3:** phần bảo hiểm, KPCĐ doanh nghiệp đóng chuyển bằng cặp lý do riêng (64112), tách khỏi lương (64111).
- **B2 (Q-G19-3):** hỗ trợ một cửa hàng dưới 4 giờ trong tháng (nửa công) thì không chia; số giờ sửa được ở NSU09.
- **B3:** chỉ chia nhóm chi phí bán hàng — đồng ý.
