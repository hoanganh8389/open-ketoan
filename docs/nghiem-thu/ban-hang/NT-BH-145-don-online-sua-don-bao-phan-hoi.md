# NT-BH-145 · Đơn online: nhân viên sửa đơn, máy bán báo khi khách sửa / huỷ / nhắn / khiếu nại
<!-- [2026-12-25 08:41 AM Võ Hoàng] NGHIEM-THU — NT-BH-145: phiếu theo nghiên cứu 25/12 "Bot Online" phần 2; Hoàng chốt "làm theo đề xuất" 25/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos` (đơn online) + máy bán tgs_pos (tab Đơn online) |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 25/12/2026 |
| Ngày tạo | 25/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 25/12 (Hoàng: làm theo đề xuất câu 4a, 5a, 6a); code và test xong trên máy local |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md) (đơn online), [NT-BH-114](NT-BH-114-hen-lai-don-online.md) (hẹn lại), [NT-BH-134](NT-BH-134-xem-don-online-ke-toan.md) (BH30), [NT-BH-146](NT-BH-146-don-online-ghi-page-nhan-vien.md), [NT-BH-147](NT-BH-147-don-online-cho-chia-dieu-phoi.md) |
| Trụ cột / tiêu chí | Một migration nhỏ (thêm cột, không đổi dữ liệu cũ ngoài mốc đã xem). Không đổi API bot. Không ghi sổ |

## 1. Hiện trạng

- Máy chủ đã có `POST /online-orders/:id/update` (shop sửa đơn) nhưng **máy bán không có nút Sửa**.
- Khách sửa / huỷ qua bot khi đơn còn **Mới / Đã xác nhận** thì áp ngay, chỉ ghi nhật ký, **máy bán không báo gì**. Đơn khách huỷ chuyển sang Đã huỷ và biến khỏi danh sách "Đang mở".
- Khách nhắn thêm (`/notes`, `/messages`), báo chuyển khoản: chỉ nằm trong chi tiết đơn, không có dấu "mới".
- Danh sách tự tải lại 30 giây một lần nhưng không có chuông / thông báo.

## 2. Cách làm (đã chốt)

**Máy chủ (open-ketoan):**
- Đơn online thêm mốc **đã xem** (`seen_event_id`): việc phía khách (bot) ghi sau mốc này là **chưa xem**. Đơn cũ lấy mốc = việc cuối cùng hiện có (không sáng hết lúc lên bản).
- Việc phía khách tính là phản hồi: sửa thông tin, sửa hàng, huỷ, xin sửa / huỷ (đơn đang giao), khiếu nại, nhắn thêm, gửi thêm hội thoại, báo chuyển khoản. Lúc lập đơn không tính (đơn Mới đã có số riêng).
- Mỗi đơn trả thêm `unseen` (số việc chưa xem), `lastFeedbackKind`, `lastFeedbackAt`.
- Danh sách máy bán: bộ lọc mới `feedback` (đơn có phản hồi chưa xem, mọi trạng thái, kể cả đơn khách vừa huỷ); `counts.feedback`; số ở tab ghim cộng thêm đơn có phản hồi chưa xem (không đếm trùng đơn đã có yêu cầu / khiếu nại / đang Mới).
- Action mới `pos.online.seen` (`POST /online-orders/:id/seen`, quyền `pos:sell`, phạm vi shop): đặt mốc đã xem = việc mới nhất. Máy bán gọi khi mở chi tiết đơn.
- Shop sửa đơn: chỉ khi đơn **Mới / Đã xác nhận** (đang giao → 409, khách xin sửa thì shop duyệt yêu cầu như cũ). Bot thấy việc shop sửa qua `GET /online/bot/updates` (như các việc shop khác) để nhắn khách.

**Máy bán (tgs_pos main + ot-chuong):**
- Chi tiết đơn Mới / Đã xác nhận có nút **Sửa đơn**: tên, SĐT, địa chỉ, ghi chú, phí ship, dòng hàng (mã trong danh mục máy bán, số lượng, xoá / thêm dòng). Chỉ gửi trường đã đổi.
- Dòng danh sách có dấu đỏ **"Khách vừa …"** (sửa hàng / sửa thông tin / huỷ / nhắn / khiếu nại / báo chuyển khoản) khi có phản hồi chưa xem.
- Bộ lọc mới **"Khách phản hồi (chưa xem)"**; dòng đếm ghi thêm "N đơn khách phản hồi".
- Khi số đơn có phản hồi chưa xem **tăng** (lần tải 30 giây): hiện thông báo kèm tiếng chuông, bấm **Xem** mở tab Đơn online ở bộ lọc phản hồi. Chạy cả khi đang ở màn bán.
- Mở chi tiết đơn → đánh dấu đã xem, dấu đỏ tắt.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Bot sửa hàng đơn Mới → đơn có `unseen` = 1, `lastFeedbackKind` = `lines_changed`; bộ lọc `feedback` có đơn; số tab tăng 1 | ✅ 25/12 |
| T2 | Bot huỷ đơn Đã xác nhận → đơn Đã huỷ vẫn nằm trong bộ lọc `feedback` | ✅ 25/12 |
| T3 | Bot nhắn thêm / gửi hội thoại / báo chuyển khoản / khiếu nại → mỗi việc cộng `unseen` | ✅ 25/12 |
| T4 | Shop gọi `seen` → `unseen` = 0, đơn ra khỏi bộ lọc `feedback`; gọi lại không lỗi | ✅ 25/12 |
| T5 | Việc phía shop (xác nhận, báo khách, sửa) không làm sáng dấu phản hồi | ✅ 25/12 |
| T6 | Shop sửa đơn Mới (SĐT + dòng hàng) → áp, nhật ký `lines_changed` phía shop, có trong `/online/bot/updates` | ✅ 25/12 |
| T7 | Shop sửa đơn Đang giao → 409; đơn khác cửa hàng → 403 | ✅ 25/12 |
| T8 | Đơn cũ trước migration không bị tính chưa xem | ✅ 25/12 |
| T9 | Máy bán: nút Sửa đơn, dấu "Khách vừa …", bộ lọc, chuông + thông báo, mở chi tiết thì tắt dấu (thử trên máy local) | Chờ Hoàng thử |

Test `apps/api/test/nt-bh-145-don-online-phan-hoi-dieu-phoi.test.ts` 15/15 (chung cho NT-BH-145 / 146 / 147). Cùng các test đơn online, hoá đơn chờ, điều chuyển NT-BH-109 → 135: 28 tệp, 172/172. Máy bán tgs_pos: kiểm kiểu + test đơn online 17/17, dựng `build:hybrid` cả main lẫn ot-chuong (thử trên máy local).

## 4. Chờ chốt

- Không còn câu chờ.
