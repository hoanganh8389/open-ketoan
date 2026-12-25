# NT-BH-148 · Đơn online: công tắc "Tự động chia theo bot" của người điều phối
<!-- [2026-12-25 01:42 PM Võ Hoàng] NGHIEM-THU — NT-BH-148: bot có bản đồ chọn shop gần khách nhất; người điều phối bật / tắt việc tự đẩy đơn; Hoàng chốt 4 câu 25/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos` (đơn online, cổng bot), BH30 Đơn online ở kế toán, máy bán tgs_pos |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 25/12/2026 |
| Ngày tạo | 25/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 25/12 (Hoàng: câu 1–4 theo đề xuất); code và test trên máy local |
| Liên quan | [NT-BH-147](NT-BH-147-don-online-cho-chia-dieu-phoi.md) (Chờ chia, quyền `pos:online-order-assign`), [NT-BH-146](NT-BH-146-don-online-ghi-page-nhan-vien.md) (page / nhân viên) |
| Trụ cột / tiêu chí | Không thêm quyền: dùng `pos:online-order-assign` đã khai ở `modules/phan-quyen/permissions/pos.json`. Mặc định TẮT (giữ nguyên NT-BH-147). Không ghi sổ, không giữ tồn |

## 1. Hiện trạng

NT-BH-147: bot gửi `dispatch: true` thì đơn vào hàng **Chờ chia**, người điều phối chia tay từng đơn ở BH30. Bot đã có bản đồ và chọn được cửa hàng gần khách nhất (gửi ở `branch`), nhưng hệ thống chưa cho đơn tự vào cửa hàng đó.

## 2. Cách làm (đã chốt 25/12)

- **Câu 1 — quyền:** ai có quyền chia đơn `pos:online-order-assign` thì bật / tắt được. Không thêm quyền mới.
- **Câu 2 — phạm vi:** một công tắc cho cả đơn vị. Chỉ người điều phối **Toàn đơn vị** (không bị giới hạn chi nhánh) mới đổi được; người bị giới hạn chi nhánh thấy trạng thái nhưng không đổi (403).
- **Câu 3 — ghi nguồn:** giữ page / nhân viên page bot gửi (NT-BH-146). Ô **Người chia** ghi tên người đã bật công tắc; nhật ký đơn ghi việc `assigned` kèm "tự chia theo bot". Cột Nguồn hiện "… · tự chia: <tên>".
- **Câu 4 — shop lỗi:** đang bật mà bot không gửi `branch`, hoặc cửa hàng không có / đã ngừng → đơn vào **Chờ chia**, có nhãn "Bot chưa chọn được cửa hàng" để người điều phối chia tay. Không trả lỗi cho bot.

**Luồng:**
- Công tắc **TẮT** (mặc định): như NT-BH-147, `dispatch: true` → Chờ chia.
- Công tắc **BẬT**: `dispatch: true` + `branch` hợp lệ → đơn vào thẳng cửa hàng `branch` (máy bán thấy ngay), ghi người chia = người bật, giờ chia, nhật ký `assigned` `{ from: null, to, auto: true }`; bot thấy việc `assigned` ở `GET /online/bot/updates`.
- Bot không gửi `dispatch` → như cũ (đơn vào `branch`, không qua người điều phối).
- Mỗi lần bật / tắt ghi lại người đổi, giờ đổi (lưu ở bảng cấu hình của module, có lịch sử).

**Action mới (quyền `pos:online-order-assign`):**
- `pos.online.auto-assign.get` (`GET /online-orders/auto-assign`): `{ on, byName, at }`.
- `pos.online.auto-assign.set` (`POST /online-orders/auto-assign` `{ on }`): đổi công tắc; người bị giới hạn chi nhánh → 403; giống trạng thái hiện tại → báo không đổi.

**BH30:** thanh công cụ danh sách (khung chung `ThanhDanhSach`) có nút **Tự chia theo bot: Tắt / Bật**, rê chuột thấy ai đổi lần cuối và lúc nào, bấm thì hỏi xác nhận. Cột **Cửa hàng bot báo giá** ghi "Bot chưa chọn được cửa hàng" khi bot chưa chọn được.

**Máy bán:** cột Nguồn của đơn tự chia ghi thêm "tự chia: <tên>".

## 3. Kiểm thử nghiệm thu

| # | Tình huống | Kết quả |
|---|---|---|
| T1 | Mặc định tắt: `GET /online-orders/auto-assign` → `on: false`; bot `dispatch: true` + `branch` → Chờ chia như NT-BH-147 | ✅ 25/12 |
| T2 | Người điều phối toàn đơn vị bật → `on: true`, ghi tên + giờ; bật lại lần nữa → báo không đổi | ✅ 25/12 |
| T3 | Đang bật: bot `dispatch: true` + `branch: CN01` → đơn ở CN01, không vào Chờ chia; người chia = người bật; nhật ký `assigned` có `auto: true`; giữ page / nhân viên bot gửi; bot thấy `assigned` | ✅ 25/12 |
| T4 | Đang bật: bot không gửi `branch` / gửi mã không có → Chờ chia, `noBranch: true`; không lỗi cho bot | ✅ 25/12 |
| T5 | Người điều phối bị giới hạn chi nhánh đọc được trạng thái, đổi → 403; người không có quyền chia → 403 cả đọc lẫn đổi | ✅ 25/12 |
| T6 | Tắt lại → đơn mới `dispatch: true` lại vào Chờ chia | ✅ 25/12 |
| T7 | BH30: nút Tự chia theo bot trên thanh công cụ (hỏi xác nhận, rê chuột thấy người đổi), nhãn "Bot chưa chọn được cửa hàng", cột Nguồn "tự chia" (thử trên máy local) | Chờ Hoàng thử |
| T8 | Máy bán: cột Nguồn đơn tự chia ghi "tự chia: <tên>" (thử trên máy local) | Chờ Hoàng thử |

Test `apps/api/test/nt-bh-145-don-online-phan-hoi-dieu-phoi.test.ts` (chung NT-BH-145 → 148): 23/23. T5 kèm kiểm người điều phối bị giới hạn chi nhánh đọc được hàng Chờ chia (lệnh đọc khai `branchCodes` để app cộng quyền tại chi nhánh làm việc). Cổng quyền `npm run kiem:quyen` xanh.

## 4. Chờ chốt

- Không còn câu chờ. Cần báo bên bot: khi người điều phối bật công tắc, bot vẫn gửi `dispatch: true` kèm `branch` = cửa hàng tối ưu theo bản đồ.
