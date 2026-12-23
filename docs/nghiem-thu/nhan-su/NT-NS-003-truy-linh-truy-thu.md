# NT-NS-003 · Truy lĩnh / truy thu kỳ sau cho bảng lương đã khoá
<!-- [2026-12-17 11:06 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G17 và câu trả lời 17/12/2026 về cách tính, thuế / BH, truy thu lớn (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU04 bảng lương (khối "Truy lĩnh / truy thu"); NSU17 D02-LT |
| Bộ phận yêu cầu | Phòng kế toán, HR |
| Ngày tạo | 17/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Bảng lương đã ghi sổ / đã chi thì không sửa (đã có). Sai sót phát hiện sau (thiếu công, quên phụ cấp, tăng lương hồi tố, trả thừa) được điều chỉnh ở bảng lương kỳ sau bằng dòng truy lĩnh / truy thu có ghi kỳ gốc, để người kiểm tra lần ngược được về bảng gốc.

## 2. Quy tắc

1. **Nhập tay** ở bảng lương nháp của kỳ đang làm: nhân viên, kỳ gốc (tháng), số tiền (dương = truy lĩnh, âm = truy thu), lý do (bắt buộc), ô "thuộc lương đóng BH". Không tự tính lại kỳ gốc.
2. **Kỳ gốc** phải trước kỳ đang làm và nhân viên phải có dòng trong bảng lương tháng của kỳ gốc ở trạng thái đã ghi sổ hoặc đã chi. Bảng gốc còn nháp / chờ duyệt / đã duyệt → sửa ngay bảng gốc, không truy lĩnh.
3. **Thuế TNCN** tính vào thu nhập của kỳ chi trả (kỳ đang làm): truy lĩnh cộng vào, truy thu trừ ra khỏi thu nhập chịu thuế của kỳ này.
4. **BH theo kỳ gốc**: dòng truy lĩnh có "thuộc lương đóng BH" thì truy đóng BHXH / BHYT / BHTN / KPCĐ trên phần lương đóng BH tăng thêm, dùng tỷ lệ và trần của bảng gốc (đã lưu ở bảng gốc). Lương đóng BH kỳ gốc đã chạm trần thì không truy đóng phần đó; kỳ gốc không đóng BH thì không truy đóng và cảnh báo. Số truy đóng cộng vào BH của bảng kỳ này (ghi sổ, phải nộp cùng kỳ này) và lên D02-LT của kỳ này thành dòng điều chỉnh "từ tháng" = kỳ gốc, mức cũ → mức mới.
5. **Truy thu**: thực lĩnh âm thì chặn (đã có) — nhập số trừ kỳ này nhỏ hơn, phần còn lại nhập ở kỳ sau. Tổng truy thu vượt 30% thu nhập kỳ này (trần thu hồi của chính sách đơn vị) thì cảnh báo, vẫn cho lưu.
6. Truy thu không được đánh dấu "thuộc lương đóng BH" (giảm lương đóng BH hồi tố chưa hỗ trợ — xem §5).

## 3. Không được sai

- Bảng gốc giữ nguyên số, không bị tính lại.
- Thực lĩnh = thu nhập (đã gồm truy lĩnh / truy thu) − BH người lao động (gồm truy đóng) − đoàn phí − thuế − khoản trừ; sổ cân như bảng lương thường.
- Truy đóng BH không vượt trần của kỳ gốc.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | Bảng 01/2027 NV-A đã ghi sổ; bảng 02/2027 nháp, NV-A truy lĩnh kỳ 01/2027 +1.000.000, lý do "thiếu 2 công", không đóng BH | Thu nhập 02 tăng 1.000.000, thuế 02 tính trên phần tăng, BH không đổi |
| 2 | Như 1 nhưng "thuộc lương đóng BH", lương đóng BH kỳ 01 = 10.000.000 dưới trần | BH NLĐ tăng 10,5% × 1.000.000 = 105.000; D02-LT kỳ 02 có dòng điều chỉnh từ 01/2027, 10.000.000 → 11.000.000 |
| 3 | Truy lĩnh kỳ 01 khi bảng 01 còn nháp | Chặn: bảng gốc chưa khoá |
| 4 | Kỳ gốc = kỳ đang làm hoặc sau | Chặn |
| 5 | Thiếu lý do / số tiền 0 | Chặn đúng ô |
| 6 | Truy thu −5.000.000, thu nhập kỳ 02 = 10.000.000 | Cảnh báo vượt 30%, vẫn lưu |
| 7 | Truy thu làm thực lĩnh âm | Chặn thực lĩnh âm |
| 8 | Truy thu có "thuộc lương đóng BH" | Chặn |

## 5. Chưa chốt

- Giảm lương đóng BH hồi tố (thoái thu BH) qua truy thu: chưa hỗ trợ; nếu cần, kế toán định nghĩa cách lên D02-LT và hạch toán.
- Truy đóng BH nộp chậm có thể bị tính lãi chậm đóng — phần mềm chưa tính lãi.
- Vùng lương tối thiểu dùng cho trần BHTN khi truy đóng lấy theo vùng hiện tại của hồ sơ (bảng gốc chưa lưu vùng).

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A7:** không thoái thu; mức đóng mới chỉ áp từ tháng quyết định giảm lương hoặc phụ lục hợp đồng có hiệu lực. Giữ như đang làm (`NS_TL_INS_NEGATIVE`).
- **A8:** kế toán tự tính lãi chậm đóng và ghi sổ ngoài phân hệ; khoản này không được trừ khi tính thuế TNDN.
- **A9:** trần BHTN khi truy đóng theo vùng lương của tháng bị truy đóng. Đã làm: dòng bảng lương lưu vùng lúc tính; bảng tính trước 21/12/2026 chưa lưu thì lấy vùng hiện tại.
