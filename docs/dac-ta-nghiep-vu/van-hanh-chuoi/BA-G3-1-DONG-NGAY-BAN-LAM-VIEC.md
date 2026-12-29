<!-- [2026-12-22 10:47 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1 — chữ chốt thiết kế trước PR mã (R-FLOW-2); chủ duyệt làm G3-1 ngày 22/12/2026 -->
# BA-G3-1 · Đóng ngày cửa hàng trên bàn làm việc (tắt mặc định)

**Nguồn:** bizcity-platform PHASE-011 (Business Accountability), cổng G3, bước 1. Canon BA-01…BA-13. Quy tắc nghiệp vụ: [STORE-DAY.md](STORE-DAY.md), [BL-30-UAT.md](BL-30-UAT.md).

**Lõi:** open-silk 0.9.9, bản open-ketoan đang ghim. Bản này đã có Workspace Framework v1: nghĩa vụ, bàn, kiểm, ký, mở lại. Các phần BA-C1…C7 (lịch theo nơi, chuyển tiếp, chuyển cấp, đếm ngày, mã xác nhận) cần bản sau 0.9.9 và thuộc bước G3-2.

## 1. Làm gì

Khai một nghĩa vụ **đóng ngày cửa hàng** để cửa hàng trưởng kiểm và ký trên bàn làm việc của lõi. Mỗi cửa hàng, mỗi ngày kinh doanh có một nghĩa vụ.

**Tắt mặc định.** Chưa đơn vị nào bật thì không tạo nghĩa vụ nào. Theo [BL-30-UAT.md §1](BL-30-UAT.md), đóng ngày thật chỉ bật khi BL-03, BL-08 mức quầy · ca và BL-18 có bằng chứng. Đo ngày 22/12: BL-03 còn 3 ca `it.fails`; BL-18 chưa có test.

## 2. Thiết kế

| Điểm | Chốt |
|---|---|
| Nơi khai | Module POS, tệp mới (đề xuất, chưa tách) `modules/pos/api/dong-ngay.ts`, nạp từ `modules/pos/api/index.ts` (một dòng import). Phép kiểm phải đọc `mod_pos.shifts` bằng vai của module (`ctx.module`), nên nghĩa vụ mang tên `pos.close-day` |
| Không đụng | `apps/api/src/phan-he/ke-toan/dong-ngay/**` của lane 1 (BL-30). Module chỉ được import SDK, nên không import `store-day.ts`. Phép kiểm theo cùng quy tắc, và test chạy lại các vector U30-01…U30-04 để hai bên không lệch |
| Bật / tắt | Khoá mới `bizcity.pos.close_day_enabled` (boolean, mặc định `false`, phạm vi đơn vị) trong `modules/pos/settings.registry.json`. Tắt ⇒ `expected` trả `null`, lõi báo "chưa đo", không phải "0 cửa hàng" |
| Tập dự kiến | Bật ⇒ cùng luật với BL-08 (`pos.report.data-completeness`): cửa hàng còn hoạt động đã từng mở ca, kể cả nơi im lặng lâu. Mỗi cửa hàng một nghĩa vụ, nơi = chi nhánh |
| Nguồn | Các ca của cửa hàng trong ngày D. Chưa có ca nào ⇒ nguồn `missing`. Có ca đang mở ⇒ `pending` |
| Phát hiện | Mỗi ca có chênh két khác 0 là **một phát hiện riêng** `POS-CASH-DIFF`, mức chặn; +200.000 và −200.000 là hai phát hiện, không bù trừ (AC01). Ca còn mở là `POS-SHIFT-OPEN`, mức chặn |
| Quyền | Hai quyền riêng như STORE-DAY đã chốt: `pos:close-day` (cửa hàng trưởng ký đóng) và `pos:close-day-reopen` (kế toán trưởng mở lại). Có quyền đóng không kéo theo quyền mở lại. Xem dùng `pos:report` |
| Ghế | `seatRole` là vai cửa hàng trưởng, giữ theo chi nhánh. Vai chỉ đặt tên ghế, không mang quyền nào. Quyền vẫn do màn phân quyền cấp |
| Gắn vào máy chủ | `apps/api/src/main-uar.ts` thêm `workspace: true` vào `createServer`. Lõi mở các action `core.workspace.*`, `core.duty.*` dưới `/api/v1/workspace`. Mọi action đều kiểm ghế và quyền; khi tắt, không có nghĩa vụ nào để thấy |
| Ngày kinh doanh | Như lõi 0.9.9: giờ Việt Nam, cắt 00:00. Mốc cắt theo chi nhánh (STORE-DAY, L1-C18) làm ở G3-2 qua `WORKSPACE_CALENDAR` |
| Bảng, migration | Không có. Nghĩa vụ, lần kiểm, quyết định nằm trong bảng của lõi (migration 0033 của lõi) |

## 3. Ca thử viết trước mã (đỏ trước)

1. Tắt: đồng bộ ngày không tạo nghĩa vụ nào; độ phủ báo "chưa đo".
2. Bật: mỗi cửa hàng phải gửi có đúng một nghĩa vụ; chạy đồng bộ lần hai không tạo thêm.
3. AC01: hai ca chênh +200.000 và −200.000 cho ra hai phát hiện, kiểm ra `mismatch`, không ký được.
4. Ca còn mở: nguồn `pending`, có `POS-SHIFT-OPEN`, không ký được.
5. Đủ ca, không chênh: ký được với `pos:close-day`; người chỉ có `pos:close-day-reopen` không ký được; người chỉ có `pos:close-day` không mở lại được.
6. Ghế của chi nhánh khác không thấy nghĩa vụ này.
7. Vector U30-01…U30-04 của BL-30 cho cùng kết quả nguồn / kiểm.

## 4. Không làm ở bước này

Bật thật cho đơn vị nào, mốc cắt theo chi nhánh, chuyển tiếp có người nhận, chuyển cấp, đếm toàn chuỗi, mã xác nhận trên phiếu in: G3-2, sau khi ghim lõi mới. Kỳ kế toán, Failure Ledger, `accountability-check`: G3-3. Chạy trọn chuỗi và đo điểm BA: G3-4.

## 5. Đã chốt

<!-- [2026-12-22 10:59 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1 — chủ chốt vai cửa hàng trưởng -->
- **Vai cửa hàng trưởng** (chủ chốt 22/12/2026): module POS khai vai mẫu `store-lead` ("Cửa hàng trưởng"). Vai mang quyền duyệt chốt Store Day cuối ngày (`pos:close-day`, cùng quyền xem `pos:report`) cho các cửa hàng mình quản lý: đơn vị gán vai theo chi nhánh, nên chỉ thấy và ký được nghĩa vụ của chi nhánh đó. Quyền mở lại (`pos:close-day-reopen`) không thuộc vai này.
<!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — BA-G3-1: vai cửa hàng trưởng theo chủ chốt 24/12 STORE-DAY §7 dòng 14 — vai trò đơn vị ở HT12, module không khai vai mẫu (đóng góp) -->
- **Sửa 25/12/2026, theo chủ chốt 24/12 STORE-DAY §7 dòng 14** (chốt sau, đứng trên ý 22/12 ở trên): cửa hàng trưởng là **vai trò đơn vị** lập ở HT12 (nền Nhân viên, cho `pos:close-day` + `documents:read`, gán tại chi nhánh, bật `bizcity.authz.branch_scope`); **module POS không khai vai mẫu `store-lead`, không thêm vai trò hệ thống**. Cách lập: [STORE-DAY.md §7](STORE-DAY.md) dưới bảng. Ghế `seatRole` của nghĩa vụ = mã vai trò đơn vị `cua-hang-truong` (cùng mã ca API `apps/api/test/bl-30-cua-hang-truong.test.ts`), chỉ đặt tên ghế, không mang quyền; đơn vị chưa lập vai trò đó thì lõi báo nghĩa vụ chưa có ghế.
- Lane 2 (H-Joyy) nắm việc này và bổ sung phía POS: dòng L2-02 trong [lane-2-h-joyy.md](../chia-viec/lane-2-h-joyy.md).
<!-- [2026-12-28 08:15 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — chủ chốt cách gán quyền ký -->
- **Gán quyền ký** (chủ chốt 28/12/2026, phương án (a) trong ba phương án lane 1 đưa ra): màn Tài khoản (HT12) có ô **Ký duyệt** cạnh từng vai trò. Tick thì ghi thêm một lần gán mục đích `approve` cùng vai trò, cùng nơi làm việc (qua `core.roles.assign` của lõi, lõi đã nhận `purpose`); bỏ tick, bỏ vai trò hoặc bỏ nơi làm việc thì thu hồi lần gán ký duyệt đi kèm. Không chọn: (b) đánh dấu vị trí là "vị trí ký duyệt" — người cùng vị trí không tách được; (c) lõi coi `operate` là đủ để ký — mất tách bạch người làm / người duyệt.

## 6. Tiến độ

<!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: mã vào dev (#2802), kết quả test, chỗ hở approve (đóng góp) -->
- **26/12/2026 — L2-H3 + L2-H4 có mã** (PR #2802 vào `dev`, commit 0de5348ae; mã chưa lên `main`). Nghĩa vụ `pos.close-day` khai trong module POS, tắt mặc định bằng `bizcity.pos.close_day_enabled`. Phát hiện: `POS-SHIFT-OPEN` (ca còn mở, chặn), `POS-CASH-DIFF` (mỗi ca chênh một phát hiện, không bù trừ), `POS-QR-OVERDUE` (QR chờ quá `bizcity.pos.qr_wait_hours`, chặn) và `POS-QR-WAITING` (đang chờ, chỉ báo). Quyền mở lại `pos:close-day-reopen` đã bỏ `reservedFor`.
- **Ca §3:** 8 ca BA-G3-1-01…08 đạt (ca 1–6 như §3; ca 7 tách thành U30-01 nguồn ca thiếu và U30-03 QR chờ 30 giờ: mặc định 24 giờ ⇒ chặn, đặt 48 giờ ⇒ chỉ báo). Chạy cùng bộ b1, b3, chốt ngày POS, BL-30 hội tụ, cửa hàng trưởng, mô hình đóng ngày, BL-08: 63/63 đạt, run_id `20261226T021038142Z-4f6f63f184d79533`; mốc cắt ngày L2-H9: 7/7, run_id `20261226T021335160Z-22845c4eb3c54cf5`.
- **Chỗ hở (chờ Lane 1):** HT12 chỉ gán mục đích `operate`, còn lõi ký / mở lại nghĩa vụ đòi mục đích `approve` (AUTHZ-NO-ASSIGNMENT). Test chèn thẳng dòng `approve` cùng vai, cùng chi nhánh để thử phần của module (có ghi chú trong test). Cửa hàng trưởng thật chưa ký được tới khi HT12 gán được `approve`. **Đã đóng 28/12 (lane 1):** HT12 gán được lần gán ký duyệt (§5 "Gán quyền ký"); test BA-G3-1 gán ký duyệt qua `POST /api/v1/users/:id/roles` (`purpose: approve`), không chèn thẳng CSDL nữa — 8/8 ca đạt. <!-- [2026-12-28 08:15 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — đóng chỗ hở approve -->
- Chưa bật cho đơn vị nào (§1, §4 giữ nguyên).
