# NT-NS-006 · Trợ cấp ốm đau, thai sản do BHXH chi trả qua doanh nghiệp
<!-- [2026-12-17 02:59 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G12 (§4.5 dòng 9) và câu trả lời 17/12/2026: trả cùng bảng lương tháng kỳ trả, ghi sổ cùng bảng lương, tiền BHXH chuyển về lập phiếu thu ở Quỹ (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU17 Nộp BH theo đơn vị BHXH (thẻ "Trả thay lương"); NSU05 / NSU16 (số còn phải chi) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 17/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Người lao động nghỉ ốm, thai sản, dưỡng sức sau ốm / sinh được cơ quan BHXH duyệt trợ cấp; tiền BHXH chuyển về tài khoản doanh nghiệp, doanh nghiệp trả lại cho người lao động. Khoản này **không phải chi phí** của doanh nghiệp: ghi Nợ 3383 / Có 334, trả cho người lao động như lương. Hiện module chưa có chỗ nhận quyết định BHXH, nên số này hoặc không trả qua bảng lương, hoặc phải ghi phiếu tay lệch với 334 theo từng người.

## 2. Quy tắc

1. Mỗi **dòng trợ cấp** gắn một nhân viên: loại (ốm đau / thai sản / dưỡng sức phục hồi sức khoẻ), số quyết định / danh sách BHXH duyệt, ngày quyết định, số ngày hưởng (không bắt buộc), **số tiền** (> 0), **kỳ trả** (tháng của bảng lương tháng sẽ trả kèm). Chi nhánh = chi nhánh của nhân viên. Người có quyền lập chi lương nhập / sửa / huỷ (huỷ có lý do, không xoá).
2. **Ghi sổ cùng bảng lương tháng của kỳ trả**: khi bảng lương tháng của (kỳ trả, chi nhánh) ghi sổ, mỗi dòng trợ cấp gửi sổ một phiếu kế toán theo **lý do "Trợ cấp BHXH trả thay lương"** khai ở NSU09 (kế toán khai ở ACC18: Nợ 3383 / Có 33411), chiều nhân viên = người hưởng, đối tượng của dòng = cơ quan BHXH (cài đặt "Cơ quan BHXH"). Module không viết số tài khoản.
3. Bảng lương có dòng trợ cấp mà chưa khai lý do thì **không ghi sổ được** (`NS_BHXH_TT_REASON`). Người có dòng trợ cấp không có tên trong bảng lương kỳ đó thì **không ghi sổ được** (`NS_BHXH_TT_NOT_IN_RUN`) — thêm người vào bảng, hoặc đổi kỳ trả.
4. **Số còn phải chi** của người đó = thực lĩnh + trợ cấp BHXH − tạm ứng − đã chi; lệnh chi lương (NSU16) và phiếu chi lương (NSU05) trả luôn khoản này. Đối chiếu 334 theo người vẫn về 0 sau khi chi đủ.
5. Bảng lương của (kỳ trả, chi nhánh) đã ghi sổ thì **không thêm / sửa / huỷ** dòng trợ cấp của kỳ đó (`NS_BHXH_TT_RUN_POSTED`); muốn đổi thì bỏ ghi sổ bảng lương trước. **Bỏ ghi sổ bảng lương** huỷ luôn các phiếu trợ cấp trong sổ; ghi sổ lại gửi phiên bản kế tiếp.
6. Trợ cấp **không** cộng vào tổng thu nhập, không tính thuế TNCN, không tính BH, không vào chi phí lương *(đề xuất theo luật thuế TNCN và luật BHXH — kế toán xác nhận)*.
7. **Tiền BHXH chuyển về**: kế toán lập phiếu thu ở Quỹ (Nợ 1121 / Có 3383, đối tượng cơ quan BHXH) như thường; module không ghi khoản thu này.
8. Một người không có hai dòng còn hiệu lực cùng loại, cùng số quyết định (`NS_BHXH_TT_DUP`) *(đề xuất — chống nhập trùng)*.

9. **Phiếu lương** in riêng khoản trợ cấp (loại, số quyết định) sau dòng "Còn được nhận", rồi tới tổng được nhận. Không cộng vào thu nhập, thực lĩnh. Mẫu 02-LĐTL không đổi. <!-- [2026-12-21 11:15 AM khanhtd] G12: trợ cấp BHXH trên phiếu lương (đóng góp) -->
10. **Đối chiếu tiền BHXH chuyển về** (chỉ xem, cần quyền mọi chi nhánh): người xem nhập khoảng tháng và tài khoản ghi Có khi nhận tiền (tính cả tài khoản con). Mỗi tháng: tổng phiếu thu còn hiệu lực ghi Có tài khoản đó theo ngày ghi sổ, trừ trợ cấp đã ghi sổ theo kỳ trả; chênh lệch cộng dồn từ tháng đầu. Phần trích BHXH của bảng lương cùng bên Có 3383 không tính vào. Trợ cấp chờ ghi sổ báo riêng. Module không viết số tài khoản. <!-- [2026-12-21 01:51 PM khanhtd] G12: đối chiếu tiền BHXH chuyển về (đóng góp) -->

## 3. Không được sai

- Không phát sinh chi phí lương từ khoản trợ cấp; bút toán chỉ Nợ 3383 / Có 334.
- Tổng phiếu trợ cấp gửi sổ của bảng = tổng dòng trợ cấp còn hiệu lực của (kỳ trả, chi nhánh).
- Sau khi chi đủ, số dư 334 theo người = 0 (thực lĩnh + trợ cấp đã trả hết).

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | NV01 nghỉ thai sản, BHXH duyệt 18.000.000, kỳ trả 01/2027; bảng lương 01/2027 NV01 thực lĩnh 2.000.000; lý do đã khai | Ghi sổ bảng: thêm 1 phiếu Nợ 3383 / Có 33411 18.000.000 chiều NV01; còn phải chi NV01 = 20.000.000 |
| 2 | Như 1 nhưng chưa khai lý do | Ghi sổ bảng bị chặn `NS_BHXH_TT_REASON` |
| 3 | Dòng trợ cấp của NV09 không có trong bảng lương 01/2027 | Ghi sổ bị chặn `NS_BHXH_TT_NOT_IN_RUN` |
| 4 | Sau 1: sửa / huỷ dòng trợ cấp | Chặn `NS_BHXH_TT_RUN_POSTED` |
| 5 | Sau 1: bỏ ghi sổ bảng lương | Phiếu trợ cấp trong sổ bị huỷ; sửa được dòng trợ cấp; ghi sổ lại gửi phiên bản 2 |
| 6 | Số tiền 0 / âm, kỳ sai dạng, nhân viên ngoài phạm vi chi nhánh | Chặn đúng ô / 403 |
| 7 | Kế toán (không quyền lập chi lương) thêm dòng | 403 |
| 8 | Thêm dòng thứ hai cùng NV01, cùng loại, cùng số quyết định | Chặn `NS_BHXH_TT_DUP` |
| 9 | In phiếu lương sau tình huống 1 | Còn được nhận 2.000.000; trợ cấp thai sản 18.000.000; tổng được nhận 20.000.000 |
| 10 | Trợ cấp đã ghi sổ kỳ 11/2026: 20.000.000; phiếu thu Có 33831 ngày 20/11 15.000.000 và 05/12 6.000.000; đối chiếu 10–12/2026, tài khoản 3383 | Chênh lệch cộng dồn: tháng 10 = 0, tháng 11 = −5.000.000, tháng 12 = 1.000.000; huỷ phiếu 05/12 thì tiền chuyển về còn 15.000.000 |

## 5. Chưa chốt

- Quy tắc 6 (trợ cấp không vào thu nhập chịu thuế / BH) và 8 (chặn trùng số quyết định) là đề xuất.
- Nhập file danh sách duyệt (C70a-HD) từ cổng BHXH: để sau, cần mẫu file thật đã làm sạch. Từ 22/12/2026 có **Nhập Excel theo tệp mẫu của phần mềm** (chỉ thêm mới, cùng luật trùng quyết định `NS_BHXH_TT_DUP`). <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) -->
- Đối chiếu (quy tắc 10): chỉ tính phiếu thu; tiền BHXH ghi bằng phiếu kế toán thì chưa tính. Cách tính theo tháng ghi sổ và kỳ trả là đề xuất, chờ kế toán xác nhận. <!-- [2026-12-21 01:51 PM khanhtd] G12: đối chiếu tiền BHXH chuyển về (đóng góp) -->

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **B7, B8:** quy tắc 6 và 8 — đồng ý.
- Cách đối chiếu ở quy tắc 10 không có trong bản câu hỏi, vẫn chờ xác nhận. Tệp C70a-HD chưa nhận được.
