# NT-NS-009 · Đăng ký MST, người phụ thuộc thay nhân viên (trạng thái, danh sách cần đăng ký)
<!-- [2026-12-18 09:37 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G22 (§6.1, §6.4 bước 2) và câu trả lời 18/12/2026: làm trạng thái + danh sách trước, xuất file khi có mẫu cổng thuế (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU02 Hồ sơ nhân viên (bảng người phụ thuộc) · NSU18 Báo cáo nhân sự – lương (thẻ Người phụ thuộc, thẻ mới Chưa có MST) |
| Bộ phận yêu cầu | Phòng kế toán (kế toán thuế) |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt phạm vi (18/12/2026); quy tắc 2, 3, 7 đề xuất; quy tắc 8 BLOCKED |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Kế toán thuế đăng ký MST cá nhân và người phụ thuộc (NPT) với cơ quan thuế **thay nhân viên**. Hiện hồ sơ có MST nhân viên và MST NPT nhưng không biết NPT nào đã nộp hồ sơ đăng ký, nào đã có MST, nào chưa làm; không có danh sách "cần đăng ký" để kế toán làm theo lô.

## 2. Quy tắc

1. **Trạng thái đăng ký của từng NPT**: `Chưa đăng ký` · `Đã nộp` (đã gửi hồ sơ, chờ kết quả) · `Đã đăng ký` (cơ quan thuế đã chấp nhận). Kèm **ngày nộp**. Sửa ở bảng người phụ thuộc của hồ sơ nhân viên, cùng lần lưu hồ sơ.
2. *(đề xuất)* `Đã nộp` và `Đã đăng ký` bắt buộc có ngày nộp; ngày nộp không sau hôm nay.
3. *(đề xuất)* `Đã đăng ký` bắt buộc có MST hoặc số định danh (CCCD / giấy khai sinh) của NPT.
4. **Không đổi cách tính giảm trừ**: giảm trừ gia cảnh vẫn theo tháng bắt đầu – kết thúc như hiện nay. Trạng thái đăng ký chỉ để theo dõi và nhắc.
5. **Dữ liệu cũ**: NPT đã có MST khi chuyển sang phiên bản này → `Đã đăng ký` (không có ngày nộp); còn lại → `Chưa đăng ký`.
6. **Danh sách cần đăng ký** (thẻ Người phụ thuộc, NSU18): NPT đang giảm trừ hoặc sắp hết hạn mà chưa `Đã đăng ký`; lọc riêng `Chưa đăng ký` / `Đã nộp`.
7. **Nhân viên chưa có MST** (thẻ mới, NSU18) *(đề xuất)*: nhân viên đang làm, chưa có MST cá nhân; hiện kèm có / chưa có số định danh để kế toán biết đủ hồ sơ đăng ký chưa. Xuất Excel theo lưới.
8. **Chưa làm (BLOCKED)**: xuất file theo đúng mẫu của cổng thuế (đăng ký MST, NPT qua tổ chức chi trả) — chờ kế toán gửi mẫu file. Tạm thời dùng Xuất Excel của lưới.
   - 22/12/2026 <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) -->: thay cho tệp của cổng, NSU18 có thẻ **Mẫu 20-ĐKT-TH**: người phụ thuộc Chưa đăng ký chia mục 3.1 (chưa MST) / 3.2 (có MST) theo cột của mẫu 20-ĐKT-TH (TT 90/2026), nêu ô còn thiếu, xuất Excel để chép vào bảng kê của cổng. Gác bằng `nhan-su:personal-income-tax-create`. Tệp nộp cổng vẫn chờ bảng kê mẫu của cổng (kế toán gửi).
9. **Quyền**: sửa trạng thái = quyền lưu hồ sơ nhân viên (`nhan-su:employee-create`); xem danh sách = quyền xem báo cáo người phụ thuộc đang có.

## 3. Không được sai

- Đổi trạng thái đăng ký không làm thay đổi số giảm trừ của bảng lương nào.
- Lưu hồ sơ (kể cả nhập Excel người phụ thuộc) không làm mất trạng thái đăng ký đã có.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | NPT A không MST, `Chưa đăng ký`, đang giảm trừ | Có trong danh sách cần đăng ký |
| 2 | Đổi A sang `Đã nộp`, không ngày nộp | Chặn ô ngày nộp |
| 3 | A `Đã nộp`, ngày nộp hôm nay | Lưu được; vẫn trong danh sách cần đăng ký, lọc `Đã nộp` thấy A |
| 4 | Đổi A sang `Đã đăng ký`, không MST, không CCCD | Chặn |
| 5 | A `Đã đăng ký`, có MST | Hết khỏi danh sách cần đăng ký |
| 6 | Nhập Excel cập nhật NPT A (cùng người) | Trạng thái `Đã đăng ký` giữ nguyên |
| 7 | Nhân viên đang làm, chưa MST cá nhân | Có trong thẻ Chưa có MST |
| 8 | Bảng lương trước và sau khi đổi trạng thái | Giảm trừ như nhau |

## 5. Chưa chốt

- Quy tắc 2, 3, 7: làm theo đề xuất, chờ kế toán xác nhận.
- Quy tắc 8: mẫu file cổng thuế — BLOCKED.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **B17, B18:** quy tắc 2, 3, 7 và nhắc trước 3 tháng — đồng ý.
- Mẫu tệp cổng thuế (quy tắc 8) chưa nhận được.
