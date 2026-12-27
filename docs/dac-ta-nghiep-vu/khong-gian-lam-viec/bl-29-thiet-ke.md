<!-- [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — thiết kế nhật ký phiên làm việc (UAT83, FR83); lane 1 làm thay lane 4 theo lệnh chủ 27/12 -->
# BL-29 — Nhật ký ghế, máy, phiếu dở

Việc: BL-29 (lane 4, lane 1 làm thay theo lệnh chủ dự án ngày 27/12). Ca nghiệm thu: UAT83 (FR83). Nền: bàn giao BL-24 [ban-giao-bl24-cho-bl29.md](ban-giao-bl24-cho-bl29.md).

## 1. Yêu cầu

Mỗi lần đổi ghế, kết phiên, bàn giao, bỏ phiếu dở phải có một dòng nhật ký đủ bốn thông tin: **ai**, **với tư cách nào** (ghế đang ngồi), **ở máy nào**, **lúc nào**. Nhật ký không sửa, không xoá được.

## 2. Chủ dự án đã chốt (27/12)

| Câu hỏi | Chốt |
|---|---|
| Ghi máy ở đâu | Lõi ghi cho mọi việc: header `x-bizcity-machine` → `notes.machine` trong bằng chứng (open-silk #1032, bản 0.9.17) |
| Ai làm phần "mỗi lần ghi gửi ghế" (H2-6) | Lane 1 làm luôn |
| Ghế có thu hẹp quyền không | Chưa. Lõi chỉ ghi ghế đang ngồi vào bằng chứng: header `x-bizcity-sitting-seat` → `notes.sittingSeat` (open-silk #1034). App **không** gửi header thu hẹp `x-bizcity-seat` cho tới khi có lại hộp đổi ghế |
| Kết phiên | Nút Đăng xuất luôn gọi đăng xuất lõi (`core.auth.logout`), cả khi app chạy khuôn vé cũ |

## 3. Cách làm

Không bảng mới, không migration. Nhật ký là bảng `audit_logs` của lõi (một dòng cho mỗi lần gọi việc ghi, kể cả lần bị từ chối; trigger chặn sửa và xoá, có chuỗi băm).

| Thông tin | Cột / trường | Nguồn |
|---|---|---|
| Ai | `actor`, `actor_kind` | vé đăng nhập |
| Với tư cách nào | `after_data.notes.sittingSeat` (id ghế lõi). Ghế gửi kèm không phải của người gọi, hết hạn hay chưa đặt phạm vi ⇒ không ghi ghế, ghi `notes.sittingSeatIssue` (mã `WS-…`) | web gửi `x-bizcity-sitting-seat` mỗi lần ghi |
| Ở máy nào | `after_data.notes.machine` | web gửi `x-bizcity-machine` mọi yêu cầu |
| Lúc nào | `created_at` | máy chủ |

Phía web (`apps/web/src/lib/`):

- `may.ts` (mới): mã máy `may-<16 ký tự hex>`, nhớ ở `localStorage` khoá `ketoan.may`; tạo header gửi kèm.
- `api.ts`: mọi yêu cầu gửi mã máy; yêu cầu ghi gửi thêm ghế đang ngồi.
- `ghe.ts`: GheDto có trường `ghe` (id ghế lõi; máy chủ trả từ YC-L1-BL23-1 D2). Ghế đang ngồi tính bằng đúng hàm `gheDangNgoi` của dải ghế. Chọn ghế (`nhoGheDaChon`) gọi `core.workspace.switch` kèm máy, để đổi ghế có một dòng.
- `auth.tsx`: Đăng xuất luôn gọi `POST /api/v1/auth/logout`, không chờ trả lời.

Máy chủ app không đổi.

## 4. Giới hạn (ghi rõ, không giấu)

1. **Phiên tự hết hạn không có dòng.** Vé hết giờ hay bị thu hồi ở máy khác thì không có lời gọi nào để ghi. Chỉ đăng xuất bằng nút mới có dòng `core.auth.logout`.
2. **Ghế chưa thu hẹp quyền.** Quyền vẫn tính theo chi nhánh của yêu cầu như trước. Ghế đang ngồi chỉ là bằng chứng.
3. **Ghế chính của người không phải quản trị** chưa được lõi coi là ghế chọn được (open-ketoan chưa khai `definePrimarySeatPolicy`), nên dòng ghi `sittingSeatIssue = WS-SEAT-SCOPE-UNSET` thay cho id ghế. Người có lần gán theo chi nhánh hay toàn đơn vị thì có id ghế.
4. **Mã máy không phải định danh phần cứng.** Xoá dữ liệu trình duyệt hay đổi trình duyệt thì thành máy mới. Mã do trình duyệt tự khai, chỉ dùng để đọc lại, không dùng để cho hay chặn quyền.
5. Chưa có màn đọc nhật ký theo người hay theo phiếu. Đọc từng dòng qua `core.evidence.get`. Màn đọc là việc sau, phải ẩn `payload` của phiếu dở (R-LOG-4).

## 5. Test

- API: `apps/api/test/bl-29-uat83-nhat-ky.test.ts`. Đổi ghế, lưu dở, bàn giao (cả lần bị từ chối), nhận, bỏ phiếu dở, đăng xuất: mỗi việc một dòng đủ bốn thông tin. Ghế lạ không được ghi. Mã máy sai khuôn bị bỏ. Không sửa, không xoá được dòng nhật ký.
- Web: `apps/web/src/lib/bl-29-may-ghe-ngoi.test.ts`. Mã máy, header gửi kèm, đổi ghế gọi lõi.
