<!-- [2026-12-22 12:08 PM Võ Hoàng] BL-24 — thiết kế phiếu dở trên máy chủ, gốc đổi, bàn giao (lane 2) và yêu cầu cho lane 1 (đóng góp) -->
# BL-24 — Phiếu dở trên máy chủ, nhận ra chứng từ gốc đã đổi, bàn giao

Việc: [BACKLOG BL-24](../van-hanh-chuoi/BACKLOG.md). Đặc tả: [không gian làm việc](khong-gian-lam-viec.md) (UAT68, UAT70, UAT71, UAT82; Q-12, Q-13). Quyết định lõi: ADR-0023 của open-silk (phiếu dở `core.draft.*`). Người làm: lane 2. Người dùng chốt hướng ngày 22/12/2026.

## 1. Quyết định đã chốt

| Câu hỏi | Quyết định |
|---|---|
| App ghim lõi 0.9.8, chưa có `core.draft.*` (có từ 0.9.9) | Làm trước, chờ lõi. Lane 2 không tự nâng lõi |
| UAT71 cần sửa phân hệ kho | Lane 2 mượn tệp kho, chỉ thêm trường tuỳ chọn `expectedRev`, không đổi luật định khoản |
| UAT70: phiếu dở còn trong trình duyệt khi kết phiên | Đẩy lên máy chủ rồi xoá khỏi máy |
| UAT82: danh sách người nhận | Đề xuất lệnh lõi `core.draft.candidates` (YC-L1-BL24-3); trong lúc chờ, chọn trong danh sách người dùng, máy chủ từ chối người thiếu quyền |
| Hạn giữ phiếu dở | Theo ADR-0023: không tự hết hạn. Q-12 của đặc tả thêm ghi chú (§5) |

## 2. Lưu phiếu dở

- Phiếu dở lưu qua `core.draft.*` của lõi (`PUT/GET /api/v1/me/drafts`, `GET/DELETE /:id`, `POST /:id/handover`, `POST /:id/accept`), bảng `document_drafts` của lõi (route của lõi, chưa có trong app: chờ YC-L1-BL24-1). App không thêm bảng, không migration.
- Phía web, tệp web lib/phieu-do-may-chu.ts (mới, ở `dev`) nối khoá phiếu dở trên máy (`ketoan.hop-thoai.v1:<sổ>:<người>`) với bản trên máy chủ: lưu thì đẩy sau 1,5 giây, mở app thì gộp bản máy chủ về, đồng bộ mỗi 60 giây và khi quay lại trang.
- Lõi cũ (route trả 404): màn lùi về bộ nhớ máy như BL-20, không báo lỗi.
- Nơi của phiếu (chi nhánh, kho) và loại chứng từ ghi lúc tạo, không đổi sau đó (luật của lõi).

## 3. Kết phiên (UAT70, UAT68)

- Đăng xuất: còn phiếu dở chưa lên máy chủ thì mở hộp "Kết phiên", đẩy hết lên rồi xoá khoá của người đó khỏi máy. Chờ tối đa 4 giây; quá thì vẫn đăng xuất và phiếu chưa lên còn trên máy của chính người đó, không ai khác đọc được (BL-20 đã tách khoá theo người).
- Người sau đăng nhập cùng máy: app xoá mọi khoá `ketoan.hop-thoai.v1:*` không phải của mình trước khi vẽ màn.
- Người trước đăng nhập lại (máy nào cũng được) thì lấy lại phiếu dở từ máy chủ.

## 4. Nhận hàng chuyển kho biết gốc đã đổi (UAT71)

- `GET` phiếu chuyển kho trả thêm `rev`: số lần nhận và mã băm của trạng thái, các dòng, các lần nhận, biên bản chênh lệch.
- Hộp nhận hàng lưu dở kèm `rev` lúc lưu. Mở lại mà `rev` đã khác: hiện bảng so sánh (mã hàng, còn chờ lúc lưu, còn chờ bây giờ, đã nhập dở), khoá nút Xác nhận kèm lý do; bấm "Dùng số mới" để nhập lại.
- `POST …/receive` nhận `expectedRev` (tuỳ chọn). Lệch thì trả `CONFLICT` kèm danh sách thay đổi, trước mọi lệnh ghi: không sinh lần nhận, không sự việc, không phát sinh kho. Không gửi `expectedRev` thì hành vi cũ giữ nguyên.
- Bản đồ lỗi: NhanHangModal.failure-map.json cạnh hộp nhận hàng (ở `dev`) (mã màn KHO01N).

## 5. Bàn giao (UAT82) và hạn giữ

- Hộp "Phiếu dở, bàn giao" (menu người dùng): chọn người nhận cho từng phiếu; người nhận bấm Nhận mới thành của họ. Máy chủ (lõi) kiểm người nhận có quyền làm bước đó ở nơi của phiếu; phiếu không có nơi thì chỉ người có quyền toàn đơn vị nhận được.
- Quyền dùng để kiểm: nhận hàng chuyển kho là `kho:transfer-receive`; phiếu khác `documents:write`.
- **Q-12:** đặc tả ghi 30 ngày, nhắc trước 7 ngày (chốt 20/12). ADR-0023 (xác nhận 21/12) ghi phiếu dở không tự hết hạn. Người dùng chọn theo ADR-0023 ngày 22/12; đặc tả thêm ghi chú ở Q-12, không xoá câu cũ.

## 6. Yêu cầu gửi lane 1

| Mã | Việc | Vì sao |
|---|---|---|
| YC-L1-BL24-1 | Nâng `@bizcity/platform` lên bản có draft-actions của lõi (≥ 0.9.9, gồm migration lõi 0032). Nên gộp với bản có open-silk #895 của BL-28 và L1-17 | Chưa lên bản thì 6 ca API của BL-24 bỏ qua |
| YC-L1-BL24-2 | Gắn `DRAFT_ACTIONS` vào nhóm action cá nhân của app, hạ gác về `catalog:read` như tiền lệ L1-12 | Đã viết sẵn trong `apps/api/src/modules/system/tuy-chon-ca-nhan.ts` (import động, lõi cũ thì rỗng); lane 1 xác nhận khi nâng lõi |
| YC-L1-BL24-3 | Đề xuất lõi lệnh `core.draft.candidates(id)`: danh sách người làm được bước của phiếu ở nơi của phiếu | Danh sách người nhận hiện chưa lọc theo quyền; người thiếu quyền chỉ bị từ chối khi bấm Giao |

## 7. Trạng thái

Mã: PR #2421 vào `dev` (nhánh `feat/bl-24-phieu-do-may-chu`), **chưa lên `main`**. UAT71 phía kho 4/4 đạt; web 10/10 đạt; kiểm trình duyệt với máy chủ giả đạt cả UAT70, UAT82, UAT71. Sáu ca API trên `core.draft.*` viết sẵn, bỏ qua tới khi app lên bản lõi (YC-L1-BL24-1). BL-24 lên ✅ khi các ca đó chạy đạt.

Sợi workspace.draft-lifecycle chưa tạo vì chỉ mục `docs/silk/index.json` đang do dòng khác giữ; tạo khi chỉ mục trả chỗ.
