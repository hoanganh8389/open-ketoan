# NT-BH-138 · Phiên vé máy bán chỉ làm việc ở chi nhánh của vé (SEC-08)
<!-- [2026-12-23 11:25 PM Võ Hoàng] SEC-08 — phiếu nghiệm thu, Hoàng chốt 23/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (`modules/pos/`), đăng nhập bằng vé hệ thống quản trị (`apps/api/src/modules/auth/wp-sso.ts`), móc phân quyền chi nhánh (`apps/api/src/modules/access/quyen-chi-nhanh.ts`) |
| Màn hình | Máy bán POS (mọi lệnh đọc / ghi theo chi nhánh) |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 23/12/2026 |
| Mã việc | SEC-08 (rà bảo mật máy bán) |

## 1. Hiện trạng (lỗi)

Vé máy bán do plugin POS ký có ô `branch_code` (chi nhánh của cửa hàng mở /pos/), nhưng máy chủ bỏ ô này khi đổi vé lấy phiên. Phiên SSO không có phạm vi chi nhánh, nên nhân viên cửa hàng CN02 đọc đơn, xem tồn và bán được trên CN01 nếu gửi mã chi nhánh khác.

## 2. Quyết định (Hoàng chốt 23/12)

| # | Câu | Chốt |
|---|---|---|
| Q1 | Vé quản trị (mang `pos:report`, quản trị mạng) có bị khoá theo chi nhánh của vé không? | **Không** — xem và làm mọi chi nhánh như trước |
| Q2 | Vé không có `branch_code` (plugin cũ)? | **Chạy như cũ** (không khoá) |
| Q3 | Lưu chi nhánh của phiên ở đâu khi vé phiên của lõi chưa mang được ô riêng? | **Tạm ở `action_requests`** theo băm vé phiên (thao tác `core.auth.wp-sso.branch`), không lưu vé. Bỏ khi lõi có "phiên ngoài mang phạm vi chi nhánh" |
| Q4 | Các lệnh ghi còn lại của máy bán (ca, đơn giao, duyệt bán mất mạng, duyệt trả, đổi hàng…)? | **Khai `branchOf` trong cùng PR** |
| Q5 | Cổng GATE-1 (`p0-without-test:POS-SEC-08`) | Duyệt baseline |

## 3. Quy tắc

- **R1** · Vé có `branch_code` và không phải vé quản trị → phiên chỉ làm việc ở chi nhánh đó: phạm vi = chi nhánh của vé ∩ phạm vi phân quyền HT12. Nêu chi nhánh khác (query, thân, tham số `branch`, header `X-Chi-Nhanh`) → **403 `BRANCH_OUT_OF_SCOPE`**.
- **R2** · Áp cho mọi tài khoản, kể cả chủ đơn vị: đây là phạm vi của **phiên** (cửa hàng cấp vé), không phải của người.
- **R3** · Chi nhánh ghi trong vé không có / đã ngừng trong danh mục → từ chối đổi vé (401), vé chưa bị tiêu.
- **R4** · Vé gắn chi nhánh không đổi lấy phiên lõi (`refreshTransport`) → 401, để không cấp phiên mất phạm vi; máy bán dùng khuôn `{ token }`.
- **R5** · Lệnh theo mã bản ghi (đơn, ca, đơn giao, duyệt bán mất mạng, yêu cầu trả) lấy chi nhánh **của bản ghi** (`branchOf`); đổi hàng lấy chi nhánh lồng trong thân.
- Không khai `branchOf`: `channel-*`, `promo-*`, `manual-promo-staff` (danh mục / cài đặt toàn đơn vị); bán online đã gác qua `allowedBranch`.

## 4. Tình huống nghiệm thu

Test `apps/api/test/sec-08-ve-pos-chi-nhanh.test.ts` (CSDL test `ketoan_test`):

| UAT | Tình huống | Kết quả mong đợi |
|---|---|---|
| UAT1 | Nhân viên vé CN02 bán / đọc đơn / khởi động màn bán / xem tồn CN01 | 403, không đơn, không chứng từ |
| UAT2 | Cùng nhân viên làm ở CN02 | Được |
| UAT3 | Trả hàng, huỷ đơn CN01 / trả tại CN02 | 403 / được |
| UAT4 | Header `X-Chi-Nhanh` nêu chi nhánh khác | Không mở được |
| UAT5 | Một người hai cửa hàng, hai vé | Mỗi phiên theo vé của nó, không chéo |
| UAT6 | Vé quản trị (`pos:report`) từ CN02 làm CN01 | Được (Q1) |
| UAT7 | Vé không ghi chi nhánh | Như trước (Q2) |
| UAT8 | Vé có chi nhánh đổi lấy phiên lõi | 401 (R4) |
| UAT9 | Chủ đơn vị dùng vé CN02 | Chỉ ở CN02 (R2) |
| UAT10 | Chốt ca, đơn giao, duyệt bán mất mạng, duyệt / từ chối trả, đổi hàng, lệnh theo mã đơn với bản ghi CN01 | 403; CN02 qua cổng (R5) |
| UAT11 | HT12 bật, tài khoản gán CN01 dùng vé CN02 | Bị chặn mọi lệnh nêu chi nhánh |
| UAT12 | Vé ghi chi nhánh không có trong danh mục | Từ chối đổi vé (R3) |
