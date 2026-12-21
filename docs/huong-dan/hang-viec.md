# Việc cần làm (hàng việc)
<!-- [2026-12-21 10:30 AM kiennt] BL-17 — việc đúng ghế, đúng phía; năm thẻ có số đếm bằng số dòng (đóng góp) -->

**Thanh "Việc cần làm"** ở mép phải cho mỗi người thấy đúng những chứng từ **người đó** phải làm, ở **đúng chi nhánh** của họ.

## Năm thẻ

| Thẻ | Gồm |
|---|---|
| **Cần làm** | Việc bạn làm được ngay: nhận hàng của phiếu chuyển kho gửi đến chi nhánh bạn, xác nhận đã nhận tiền, chứng từ lỗi cần ghi sổ lại, chứng từ ở bể chờ, phiếu nháp bạn lập chưa trình. |
| **Chờ duyệt** | Việc duyệt của người khác lập mà bạn có quyền duyệt ở chi nhánh đó: duyệt xuất phiếu chuyển kho, duyệt điều chỉnh, duyệt / chi đề nghị thanh toán, duyệt phiếu mua. |
| **Chờ người khác** | Phiếu bạn lập đang chờ người khác duyệt. Bạn không tự duyệt phiếu của chính mình. |
| **Bị trả lại** | Phiếu bạn lập bị trả lại, cần sửa. |
| **Quá hạn** | Việc ở bốn thẻ trên đã quá hạn xử lý. Thẻ này chỉ là bộ lọc, không cộng thêm vào tổng. Hạn xử lý chưa có nên thẻ này hiện đang trống. |

Số trên mỗi thẻ đúng bằng số dòng trong thẻ đó.

## Đúng phía của chứng từ

Một chứng từ đi qua hai chi nhánh thì mỗi bước thuộc về một phía:

- **Phiếu chuyển kho:** *Duyệt xuất* và *Duyệt điều chỉnh* là việc của **bên xuất**. *Nhận hàng* và *Xác nhận điều chỉnh* là việc của **bên nhận**.
- **Phiếu chuyển tiền / nộp tiền giữa chi nhánh:** *Xác nhận đã nhận tiền* là việc của **bên nhận**.

Khi bật giới hạn theo chi nhánh (HT12), người được gán vai trò tại chi nhánh nào chỉ thấy việc của chi nhánh đó. Thủ kho cửa hàng không thấy việc duyệt xuất của kho tổng, và ngược lại.

## Không ai làm được

Nếu ở một chi nhánh chưa có ai được gán quyền cần thiết, việc vẫn mở nhưng không hiện trong hàng việc của ai. Người quản trị xem các việc đó ở HT12, thẻ **Người dùng**, ô **Việc đang mở không ai làm được** ([Phân quyền](phan-quyen.md)).

## Với người phát triển

`GET /api/v1/queue/mine` (action `core.queue.mine`) trả `tasks` (năm nhóm `todo`, `approve`, `waiting`, `returned`, `overdue`) và `counts`, ngoài `viec` cũ. Tham số `branchCodes` không bắt buộc. Người bị giới hạn chi nhánh được máy chủ ép về phạm vi của họ. `GET /api/v1/queue/unassigned` (action `core.queue.unassigned`, quyền `users:write`) trả việc không ai làm được. Việc được tính từ trạng thái chứng từ, quyền và phạm vi chi nhánh. Không có bảng việc riêng. Mã: `apps/api/src/modules/system/queue.routes.ts` (phần "việc theo ghế"). Test: `apps/api/test/bl-17-viec-dung-ghe.test.ts`.
