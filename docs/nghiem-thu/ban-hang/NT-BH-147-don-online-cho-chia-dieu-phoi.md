# NT-BH-147 · Đơn online "Chờ chia": người điều phối nhận đơn từ bot rồi chia cho cửa hàng
<!-- [2026-12-25 08:41 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: phiếu theo nghiên cứu 25/12 "Bot Online" phần 1 (hướng B, cổng trung gian); Hoàng chốt "làm theo đề xuất" 25/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos` (đơn online, cổng bot), BH30 Đơn online ở kế toán, máy bán tgs_pos |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 25/12/2026 |
| Ngày tạo | 25/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 25/12 (Hoàng: câu 1a, 2a, 3a); code và test xong trên máy local |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md), [NT-BH-134](NT-BH-134-xem-don-online-ke-toan.md) (BH30), [NT-BH-146](NT-BH-146-don-online-ghi-page-nhan-vien.md) |
| Trụ cột / tiêu chí | Một quyền mới `pos:online-order-assign`. Bot cũ (luôn gửi cửa hàng) chạy như trước. Không ghi sổ, không giữ tồn. Cùng migration với NT-BH-145 |

## 1. Hiện trạng

Bot bắt buộc gửi cửa hàng (`branch`) lúc chốt đơn, đơn vào thẳng máy bán của cửa hàng đó. Không có chỗ cho một người đứng giữa nhận đơn rồi chia; không có lệnh chuyển đơn sang cửa hàng khác.

## 2. Cách làm (đã chốt)

**Cổng bot:**
- `POST /online/bot/orders` nhận thêm `dispatch: true` → đơn vào hàng đợi **Chờ chia** (chưa thuộc cửa hàng nào, máy bán chưa thấy). Khi đó `branch` không bắt buộc; gửi thì là **cửa hàng bot đã báo giá** (lưu lại để đối chiếu).
- Không gửi `dispatch` → như cũ, `branch` bắt buộc.
- Giá: giá trên dòng (bot đã báo khách) **giữ nguyên khi chia**; thu ngân vẫn tính lại theo bảng giá + khuyến mại của cửa hàng nhận lúc Hoàn tất (như mọi đơn online, máy bán tô vàng khi lệch).
- Đơn Chờ chia vẫn là đơn **Mới**: khách sửa / huỷ / nhắn qua bot như đơn thường. Bot thấy lúc đơn được chia qua `GET /online/bot/updates` (việc `assigned`, có mã cửa hàng nhận).

**Quyền và người điều phối:**
- Quyền mới **`pos:online-order-assign`** "Điều phối đơn online": xem hàng đợi Chờ chia, chia đơn, chuyển đơn sang cửa hàng khác. Mặc định chỉ chủ doanh nghiệp; gán cho tài khoản điều phối ở màn phân quyền, kèm `pos:report` để mở BH30.
- Tài khoản bị giới hạn chi nhánh chỉ chia được cho cửa hàng trong phạm vi.

**Action mới:**
- `pos.online.queue` (`GET /online-orders/queue`, quyền `pos:online-order-assign`): đơn Chờ chia (mọi ngày, cũ trước) kèm hàng, khách, địa chỉ, ghi chú, page / nhân viên trực, cửa hàng báo giá.
- `pos.online.assign` (`POST /online-orders/:id/assign` `{ branchCode, note? }`, quyền `pos:online-order-assign`): đơn **Mới / Đã xác nhận** (đang chờ chia hoặc đã ở một cửa hàng) → về cửa hàng `branchCode`. Đang giao / đã đóng → 409. Cùng cửa hàng → báo không đổi. Ghi nhật ký `assigned` (từ, đến, ghi chú, người chia), ghi người chia và giờ chia trên đơn.

**BH30 (kế toán):**
- Đơn chờ chia xem bằng nút **Chờ chia** ở dải đếm trạng thái của danh sách (khung danh sách chung, không thẻ riêng). Người có quyền điều phối tích một đơn → thanh **Đã chọn** có nút **Chia cho cửa hàng** (chọn cửa hàng + ghi chú).
- Chi tiết đơn Mới / Đã xác nhận có nút **Chuyển cửa hàng** (người có quyền điều phối).
- Danh sách BH30: đơn chờ chia ghi cửa hàng "Chờ chia"; bộ lọc trạng thái thêm "Chờ chia".

**Máy bán:** đơn được chia đến hiện như đơn mới; nhật ký ghi "Chia đơn cho cửa hàng X". Đơn bị chuyển đi thì rời danh sách cửa hàng cũ.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Bot gửi `dispatch: true` không `branch` → đơn Chờ chia, không hiện ở máy bán cửa hàng nào, có trong `queue` | ✅ 25/12 |
| T2 | Bot gửi `dispatch: true` kèm `branch` → lưu cửa hàng báo giá, vẫn Chờ chia | ✅ 25/12 |
| T3 | Bot không gửi `dispatch`, không `branch` → 400 như cũ | ✅ 25/12 |
| T4 | Người điều phối chia đơn cho CN01 → máy bán CN01 thấy, nhật ký `assigned`, bot thấy ở `/updates` | ✅ 25/12 |
| T5 | Chuyển đơn Đã xác nhận từ CN01 sang CH02 → CN01 mất, CH02 thấy | ✅ 25/12 |
| T6 | Chia đơn Đang giao / Hoàn tất → 409; cửa hàng không có → 400 | ✅ 25/12 |
| T7 | Không có quyền `pos:online-order-assign` → 403 ở `queue` và `assign` | ✅ 25/12 |
| T8 | Người điều phối bị giới hạn CN01 chia cho CH02 → 403 | ✅ 25/12 |
| T8b | Đơn đang ở CH02, người điều phối giới hạn CN01 chuyển về CN01 → 403 (nơi lấy từ đơn đã lưu, không từ yêu cầu) | ✅ 25/12 |
| T9 | Bot sửa / huỷ đơn đang Chờ chia → chạy như đơn Mới | ✅ 25/12 |
| T10 | BH30: nút Chờ chia ở dải trạng thái, nút Chia cho cửa hàng ở thanh Đã chọn, Chuyển cửa hàng, bộ lọc Chờ chia (thử trên máy local) | Chờ Hoàng thử |
| T11 | Người chỉ có `pos:report` đọc được công tắc BH17 "Đơn online (bot / lập tay) chờ ở máy bán" (khoá `bizcity.pos.feature_online_orders`, đọc qua API cài đặt của lõi `core.settings.get`); tắt → `false` và API BH30 trả 403; bật lại → `true` | ✅ 25/12 |
| T12 | Tắt công tắc ở BH17 → BH30 "Đơn online" mất khỏi menu Kế toán (menu trái, trang nhóm Bán hàng, Bàn làm việc); bật lại → hiện như cũ, không cần tải lại trang (thử trên máy local) | Chờ Hoàng thử |
| T13 | Tắt công tắc → ô tìm màn (Ctrl + K) gõ "BH30" / "đơn online" không ra; bật lại → tìm ra. Gõ thẳng `/app/pos/don-online` khi tắt → màn báo "Tính năng Đơn online đang tắt" (thử trên máy local) | Chờ Hoàng thử |

Test `apps/api/test/nt-bh-145-don-online-phan-hoi-dieu-phoi.test.ts` 16/16 (chung cho NT-BH-145 / 146 / 147; thêm T11 đọc công tắc). Ẩn BH30 theo công tắc: `apps/web/src/layout/nt-bh-147-an-man-cong-tac.test.ts` 3/3. Cùng các test đơn online, hoá đơn chờ, điều chuyển NT-BH-109 → 135: 28 tệp, 172/172. Máy bán tgs_pos: kiểm kiểu + test đơn online 17/17, dựng `build:hybrid` cả main lẫn ot-chuong (thử trên máy local).

## 4. Chờ chốt

- Không còn câu chờ. Cần báo bên bot: muốn dùng cổng trung gian thì gửi `dispatch: true`.
