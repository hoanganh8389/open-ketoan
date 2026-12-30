# NT-BH-146 · Đơn online ghi rõ fanpage và nhân viên trực page đã chốt đơn
<!-- [2026-12-25 08:41 AM Võ Hoàng] NGHIEM-THU — NT-BH-146: phiếu theo nghiên cứu 25/12 "Bot Online" phần 1 (hướng A); Hoàng chốt "làm theo đề xuất" 25/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos` (cổng bot `POST /online/bot/orders`), BH30, máy bán tgs_pos |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 25/12/2026 |
| Ngày tạo | 25/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 25/12 (Hoàng: câu 1a — làm cả A và B); code và test xong trên máy local |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md), [NT-BH-126](NT-BH-126-ket-noi-bot-online.md) (khoá bot), [NT-BH-147](NT-BH-147-don-online-cho-chia-dieu-phoi.md) |
| Trụ cột / tiêu chí | Hai trường **không bắt buộc**: bot cũ không gửi vẫn chạy như trước. Cùng migration với NT-BH-145 |

## 1. Hiện trạng

Đơn bot chỉ ghi nguồn (`source`, vd `FB`) và tên khoá API ("Bot 133") ở người lập. Không biết đơn đến từ fanpage nào, nhân viên trực page nào đã chốt với khách.

## 2. Cách làm (đã chốt)

- `POST /online/bot/orders` nhận thêm `pageName` (tên / mã fanpage, ≤ 100 ký tự) và `agentName` (tên nhân viên trực page, ≤ 100 ký tự). Không gửi = để trống.
- Đơn trả thêm `pageName`, `agentName` (cả cho bot, máy bán, BH30).
- Máy bán: cột Nguồn ghi "FB · Page X · NV Y"; chi tiết đơn ghi ở dòng mô tả.
- BH30: cột Nguồn ghi như máy bán; ô tìm tìm được theo tên page / nhân viên.
- Tài liệu API bot ghi thêm hai trường.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Bot gửi `pageName`, `agentName` → đơn lưu và trả đủ hai trường | ✅ 25/12 |
| T2 | Bot không gửi → đơn lập bình thường, hai trường rỗng | ✅ 25/12 |
| T3 | BH30 tìm theo tên nhân viên trực page ra đúng đơn | ✅ 25/12 |
| T4 | Máy bán hiện "FB · Page X · NV Y" (thử trên máy local) | Chờ Hoàng thử |

Test `apps/api/test/nt-bh-145-don-online-phan-hoi-dieu-phoi.test.ts` 15/15 (chung cho NT-BH-145 / 146 / 147). Cùng các test đơn online, hoá đơn chờ, điều chuyển NT-BH-109 → 135: 28 tệp, 172/172. Máy bán tgs_pos: kiểm kiểu + test đơn online 17/17, dựng `build:hybrid` cả main lẫn ot-chuong (thử trên máy local).

## 4. Chờ chốt

- Không còn câu chờ. Cần báo bên bot gửi thêm hai trường.
