# NT-BH-135 · BH28 và danh sách đơn online mở được cho tài khoản bị giới hạn chi nhánh
<!-- [2026-12-21 10:12 PM Võ Hoàng] NGHIEM-THU — NT-BH-135: phiếu theo phát hiện khi làm NT-BH-134; Hoàng chốt làm ngay 21/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos`, action `pos.transfer.suggest` (BH28) và `pos.online.list` (danh sách tab Đơn online) |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 21/12/2026 ("code luôn") |
| Ngày tạo | 21/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Code và test xong trên máy local |
| Liên quan | [NT-BH-116](NT-BH-116-dieu-chuyen-cho-don-tam.md) (BH28), [NT-BH-109](NT-BH-109-don-online.md) (đơn online), [NT-BH-134](NT-BH-134-xem-don-online-ke-toan.md) (phát hiện), [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (cùng cách làm), [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md) |
| Trụ cột / tiêu chí | Không migration, không quyền mới, không cài đặt mới. Giữ tham số cũ `branch`: máy bán không phải đổi |

## 1. Hiện trạng

Khi bật giới hạn chi nhánh (`bizcity.authz.branch_scope`), quyền của vai trò gán tại chi nhánh / vùng chỉ có hiệu lực khi lõi biết lệnh đọc xin số của chi nhánh nào. Lõi chỉ nhận ra chi nhánh qua tham số tên `branchCodes`, `branches` hoặc `branchCode` (THAM_SO_CHI_NHANH, `apps/api/src/modules/access/quyen-chi-nhanh.ts`).

BH28 (`GET /transfer-suggest`) và danh sách đơn online (`GET /online-orders`) chỉ nhận tham số `branch`. Vì vậy tài khoản có `pos:report` hoặc `pos:sell` gán tại chi nhánh bị 403 "Bạn không có quyền truy cập chức năng này", dù chi nhánh nằm trong phạm vi.

Ví dụ: quản lý vùng PT (chỉ CN01) mở BH28 → 403. Tài khoản quản trị, vai trò cả công ty, và máy bán đăng nhập bằng vé (`perms: ["pos:sell"]`) không bị.

## 2. Cách làm

- `GET /transfer-suggest` nhận thêm `branchCodes` (nhiều mã, cách nhau dấu phẩy). Bỏ trống: quản trị xem mọi cửa hàng; tài khoản bị giới hạn xem cả phạm vi (lõi điền). `branch` (một mã) giữ như cũ và được ưu tiên khi gửi cả hai.
- `GET /online-orders` nhận thêm `branchCode` (một mã). `branch` giữ như cũ và được ưu tiên.
- Hai action khai `branchOf`: chi nhánh ngoài phạm vi → 403 `BRANCH_OUT_OF_SCOPE` (bước kiểm của lõi).
- Màn BH28 gửi `branchCodes`. Máy bán (tgs_pos) không đổi.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Quản lý vùng PT (`pos:report`, chỉ CN01), 2 đơn CN01 + 1 đơn CH02: BH28 không chọn → chỉ CN01 (2 đơn tới hạn); `branchCodes=CN01`, `branch=CN01` chạy; CH02 → 403 `BRANCH_OUT_OF_SCOPE` | ✅ 21/12 |
| T2 | Quản trị: mọi cửa hàng (3 đơn); `branchCodes=CN01,CH02` 3; `branchCodes=CH02` 1; `branch=CH02` 1 | ✅ 21/12 |
| T3 | Nhân viên vùng PT (`pos:sell`): danh sách đơn `branchCode=CN01`, `branch=CN01`, không gửi → 2 đơn CN01; CH02 → 403 | ✅ 21/12 |
| T4 | Quản trị: danh sách đơn `branch` và `branchCode` đều chạy | ✅ 21/12 |

Test `apps/api/test/nt-bh-135-tham-so-chi-nhanh.test.ts` 4/4; chạy trên mã cũ 4/4 đỏ (đúng lỗi). Cùng NT-BH-055, 099, 109, 116, 134: 31/31. Module pos 501/501 (thử trên máy local).

## 4. Chờ chốt

- Không còn câu chờ.
