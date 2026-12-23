# NT-NS-004 · Lệnh chi lương bị ngân hàng trả về, lương treo
<!-- [2026-12-17 01:56 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G13 (§5.1 bước 5, §5.3 dòng 1–2) và câu trả lời 17/12/2026: huỷ cả lệnh chi, lương treo vào Việc cần làm (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU16 lệnh chi lương (nút "Bị trả về", danh sách "Lương treo"); khối "Việc cần làm"; chuông thông báo |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 17/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Lệnh chi lương đã ghi "đã chuyển" nhưng ngân hàng trả về (sai tài khoản, tài khoản đóng, lỗi file) thì tiền chưa tới người lao động. Sổ phải phản ánh lại khoản còn nợ lương, và khoản lương chưa trả được phải được theo dõi tới khi chi lại xong (trả lương chậm từ 15 ngày phải trả lãi — BLLĐ Điều 97.4).

## 2. Quy tắc

1. Chỉ lệnh chi ở trạng thái **đã chuyển** mới ghi được "bị trả về". Nhập **ngày ngân hàng trả về** (không trước ngày chi của lệnh) và **lý do** (bắt buộc).
2. **Huỷ cả lệnh**: mọi phiếu chi lương của lệnh được huỷ trong sổ (bút toán đảo); lệnh sang trạng thái **ngân hàng trả về**, giữ lại để xem, không sửa / chuyển lại. Bảng lương của lệnh quay về "đã ghi sổ, còn phải chi" nếu trước đó đã chi đủ.
3. Chi lại: lập **lệnh chi mới** cho bảng đó (số còn phải chi đã tăng lại), duyệt hai cấp như thường. Sửa số tài khoản qua yêu cầu đổi số tài khoản (G03) trước khi lập lệnh mới nếu cần.
4. Phiếu chi lương sinh từ lệnh chi **không huỷ lẻ** ở màn phiếu chi; ngân hàng trả về thì ghi "bị trả về" ở lệnh (huỷ cả lệnh).
5. **Lương treo** = lệnh bị trả về mà bảng lương của lệnh chưa chi lại xong (bảng chưa ở "đã chi"). Mỗi người trong lệnh: số trên lệnh, số còn phải chi hiện tại, ngày trả về, **số ngày treo** = hôm nay − ngày trả về, lý do.
6. Lương treo hiện ở khối **Việc cần làm** (không ngưỡng ngày) và chuông hằng ngày cho người có quyền xem chi lương, theo phạm vi chi nhánh; mỗi lệnh gửi một lần. Nội dung không ghi số tiền, không tên nhân viên.

## 3. Không được sai

- Sau "bị trả về": số dư phải trả người lao động của từng người = như trước khi lập lệnh (phiếu của lệnh đã đảo hết).
- Không lệnh nào còn ở "đã chuyển" mà có phiếu chi đã huỷ.

## 4. Tình huống nghiệm thu (dữ liệu giả)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | Lệnh chi kỳ 01/2027 CN01, 2 người, đã chuyển; bảng đã chi | Ghi bị trả về ngày hôm nay, lý do "sai số tài khoản": 2 phiếu đã huỷ trong sổ, lệnh "ngân hàng trả về", bảng về "đã ghi sổ", còn phải chi lại đủ 2 người |
| 2 | Ghi bị trả về cho lệnh chưa chuyển / đã huỷ | Chặn (trạng thái) |
| 3 | Thiếu lý do / ngày trả về trước ngày chi | Chặn đúng ô |
| 4 | Huỷ lẻ phiếu chi lương sinh từ lệnh chi | Chặn, hướng dẫn ghi bị trả về ở lệnh |
| 5 | Sau 1: danh sách lương treo | 2 người, số ngày treo = hôm nay − ngày trả về |
| 6 | Sau 1: Việc cần làm / chuông | Có việc "lương bị trả về" của lệnh; chạy chuông 2 lần chỉ một thông báo |
| 7 | Lập lệnh mới, duyệt, đã chuyển | Bảng "đã chi"; lương treo hết |

## 5. Chưa chốt

- Ngân hàng chỉ trả về một vài dòng (người khác đã nhận tiền): hiện vẫn phải huỷ cả lệnh rồi lập lệnh mới cho đủ người — có cần "trả về từng dòng" sau này không.
- Phí ngân hàng của giao dịch bị trả về: phần mềm không ghi.
- Trạng thái từng giao dịch lấy tự động từ ngân hàng (host-to-host / API) là connector, ngoài PHASE-044.

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A2:** ngân hàng trả về một số người thì tách làm hai lệnh: lệnh gốc giữ người chuyển được, lệnh mới gồm người bị trả về. Chi lần hai chỉ làm trên lệnh bị trả về (`NS_LC_BOUNCE_LINE`, `NS_LC_RETRY_STATE`, `NS_LC_RETRY_ONLY`). Thay quyết định 17/12 "huỷ cả lệnh"; huỷ cả lệnh vẫn còn khi mọi người đều bị trả về.
