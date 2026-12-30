# BL-30 · Hội tụ đóng ngày cửa hàng về một cơ chế (cho Lane 2)

<!-- [2026-12-24 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU — chủ chốt hội tụ 24/12; tài liệu bàn giao cho Võ Hoàng (Lane 2) -->

Người đọc: **Võ Hoàng (Lane 2, BH31 Store Day realtime)**. Người viết: Lane 1 (BL-30).
Chủ dự án chốt ngày 24/12/2026: **hội tụ**. Đóng ngày cửa hàng chỉ còn một cơ chế, dựng trên lõi open-silk. Không giữ ba đường song song.

Tài liệu liên quan: [STORE-DAY.md](STORE-DAY.md) §7 (chính sách đã chốt), [BL-30-CONG-GHI-SO.md](BL-30-CONG-GHI-SO.md) (cổng ghi sổ), [BL-30-BAN-GIAO-LANE-2.md](BL-30-BAN-GIAO-LANE-2.md) (hợp đồng đợt trước), [BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md](BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md) (nghĩa vụ lõi `pos.close-day`).

## 1. Vì sao phải hội tụ

Hiện có **ba** cơ chế đóng ngày, mỗi cơ chế tự quyết "ngày đã đóng chưa, được ghi sổ chưa":

| | Cơ chế | Ở đâu | Tình trạng |
|---|---|---|---|
| A | Hàng chờ `cho_ghi_so` của POS + `chotNgay` nộp từng chứng từ | `modules/pos/api/ghi-so.ts`, `modules/pos/api/actions/chot-ngay.ts` (nhánh `feat/bh31-store-day-rt` của Hoàng) | Nhánh chưa vào main, sau main 108 commit |
| B | Mô hình quyết định BL-30 (đóng / mở lại / kiểm lại) + cổng Kernel + lần chuyển | `apps/api/src/phan-he/ke-toan/dong-ngay/`, `packages/kernel/src/modules/store-day/` | Đã vào main (#2658 … #2687), cổng **chưa bật** |
| C | Nghĩa vụ lõi `pos.close-day` trên bàn làm việc (Workspace Framework) | Thiết kế BA-G3-1, chưa có mã | Lõi đã có sẵn, app đã bật `workspace: true` trong `apps/api/src/main-uar.ts` |

Phần "quyết định" của B (trạng thái ngày, ký trên đúng phiên bản dữ liệu, kiểm lại khi dữ liệu đổi) **trùng** với cái lõi đã làm ở C (`closingState`, `signDuty`, `reopenDuty`, `reevaluateDuties`). Đây là trùng lặp do Lane 1 làm trước khi lõi có bàn làm việc. A thì có một hàng chờ riêng trong POS, lệch với sổ của Kernel (xem §6 chỗ hở 2 và 3).

## 2. Kiến trúc đích

Mỗi bên giữ đúng một việc:

| Việc | Ai giữ | Thứ dùng |
|---|---|---|
| Ghi nhận bán hàng, gửi chứng từ | POS (Lane 2) | `LEDGER.submit` ngay lúc bán (ĐG-07) |
| Giữ chứng từ chưa được ghi sổ | Kernel (Lane 1) | Cổng `storeDayGate` giữ `pending` mã `SD-HOLD` |
| Kiểm và ký đóng ngày | Lõi open-silk, nghĩa vụ do POS khai | Nghĩa vụ `pos.close-day` (`defineDuty`), cửa hàng trưởng ký |
| Ghi sổ các chứng từ của ngày | Kernel (Lane 1) | Lần chuyển `grantTransfer` + `runTransfer` |
| Mở lại, kiểm lại | Lõi | `core.duty.reopen`, `reevaluateDuties` |

Luồng một ngày:

1. **Lúc bán.** POS gọi `LEDGER.submit`. Khi phạm vi Store Day đã đăng ký, Kernel giữ chứng từ ở `pending` (`SD-HOLD`). POS ghi trạng thái theo kết quả thật của Kernel: chỉ `posted` mới là đã ghi sổ.
2. **Cuối ngày.** Lõi đồng bộ nghĩa vụ `pos.close-day` cho mỗi cửa hàng phải gửi. Phép `check` của nghĩa vụ đọc ca, két, chứng từ của ngày (nguồn POS) và trả phát hiện (`POS-CASH-DIFF`, `POS-SHIFT-OPEN`, QR chưa về quá hạn…).
3. **Ký.** Cửa hàng trưởng ký trên bàn làm việc (`core.duty.sign`, quyền `pos:close-day`, ghế theo chi nhánh). Lõi chạy lại `check` trong giao dịch ký; còn phát hiện chặn thì không ký được.
4. **Chuyển sổ.** Lõi phát sự kiện `core.duty.signed` trong cùng giao dịch. Kernel có một subscriber: thấy nghĩa vụ `pos.close-day` được ký thì `grantTransfer` cho chi nhánh × ngày và chạy `runTransfer`. Các chứng từ `pending` của ngày được ghi sổ theo đúng phiên bản đã khoá.
5. **Mở lại.** Kế toán trưởng mở lại (`core.duty.reopen`, quyền `pos:close-day-reopen`). Sự kiện `core.duty.reopened` ⇒ Kernel dừng lần chuyển còn dở (`stopTransfers`).
6. **Dữ liệu đến muộn.** Chứng từ của ngày đã ký mà đến muộn, hoặc bị huỷ ⇒ Kernel gọi `reevaluateDuties` cho ngày đó. Lõi giữ chữ ký, chuyển nghĩa vụ sang "cần kiểm lại" (`core.duty.recheck`). Không đảo chứng từ, không mở kỳ.
7. **POS đọc trạng thái** ngày từ nghĩa vụ và từ Kernel (`LEDGER.get`), không giữ trạng thái ngày riêng.

Hệ quả cho POS: **bỏ hàng chờ `cho_ghi_so`** và trạng thái `da-chuyen`. Chứng từ đã nằm ở Kernel từ lúc bán, POS không phải giữ hộ.

## 3. Chia việc

### Lane 1 (BL-30, người viết tài liệu này)

| # | Việc | Ghi chú |
|---|---|---|
| L1-H1 | Subscriber Kernel nghe `core.duty.signed` / `core.duty.reopened` / `core.duty.recheck` của `pos.close-day` ⇒ đóng ngày ở Kernel + `grantTransfer` + `runTransfer` theo lô 200 / mở lại + `stopTransfers` / bắt đánh giá lại | **Xong** <!-- [2026-12-24 10:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — L1-H1, L1-H2 xong; CSDL kế toán nhận năm migration lõi (chủ đồng ý 24/12) -->: `apps/api/src/phan-he/ke-toan/dong-ngay/theo-nghia-vu.ts`, đăng ký trong `storeDayRoutes`. Giao lại cùng quyết định không ghi lần hai |
| L1-H2 | Dữ liệu muộn hoặc huỷ chứng từ của ngày đã đóng ⇒ Kernel phát `ke-toan.store-day.late` cùng giao dịch ⇒ subscriber gọi `reevaluateDuties` cho ngày, chi nhánh đó | **Xong**: phát ở `packages/kernel/src/modules/store-day/gate.ts` (`markLate`) |
| L1-H0 | CSDL kế toán nhận năm migration lõi của việc có hạn và bàn làm việc: 0010, 0030, 0031, 0033, 0034 (trước đây hoãn ở `packages/ketoan-legacy/src/migrate-hooks.ts`, nên bảng nghĩa vụ không có) | **Xong**, chủ đồng ý 24/12. Áp sau dãy migration app, theo số tệp |
| L1-H3 | Gọn BL-30: bỏ phần quyết định trùng lõi (đóng / mở lại / trạng thái ngày); giữ cổng, lần chuyển, API xem lần chuyển | Các ca U30 vẫn phải xanh, đổi đường đóng sang nghĩa vụ |
| L1-H4 | Đăng ký phạm vi `posStoreDayScope` (`apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts`) | Một dòng, PR riêng, **cần chủ đồng ý**, làm sau cùng |

### Lane 2 (Hoàng)

| # | Việc | Ghi chú |
|---|---|---|
| L2-H0 | Gộp main vào `feat/bh31-store-day-rt`; đổi `0269_dvt_ban_so_le.sql` sang 0270 nếu nhánh NT-DM-033 chưa đổi; khai 0028 trong `modules/pos/migrations/migrations.meta.json` và cập nhật băm 0027 | Selfcheck phải sạch trước bước sau |
| L2-H1 | Chỉ `posted` là đã ghi sổ (lệch 4 của S0). `pending` là "Kernel đang giữ", không phải "POS đang giữ" | Việc này không cần đợi Lane 1 |
| L2-H2 | Gửi chứng từ sang Kernel ngay lúc bán (ĐG-07), mỗi chứng từ mang `branchCode` | Khi cổng chưa bật, Kernel ghi ngay như hôm nay |
| L2-H3 | Khai nghĩa vụ `pos.close-day` theo BA-G3-1 §2: `defineDuty`, khoá tắt mặc định `bizcity.pos.close_day_enabled`, phát hiện `POS-CASH-DIFF` / `POS-SHIFT-OPEN`, ghế cửa hàng trưởng | **Đã giao Hoàng** (chủ chốt 24/12, §8 câu 1): dòng BA-G3-1 trong CLAIMS đã đứng tên Hoàng (#2691). **26/12: có mã** (PR #2802 vào `dev`, chưa lên `main`; 8 ca BA-G3-1 đạt, xem BA-G3-1 §6) <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: mã vào dev #2802 (đóng góp) --> |
| L2-H4 | Phép `check` lấy thêm phát hiện QR: QR chưa về có `pendingSince`, chặn khi quá `bizcity.pos.qr_wait_hours` (mặc định 24 giờ), trước đó là "đang chờ" | Hàm `withQrWait` của BL-30 tả đúng quy tắc; module không import được tệp app, viết lại theo cùng vector test. **26/12: có mã** (PR #2802 vào `dev`, chưa lên `main`; 8 ca BA-G3-1 đạt, xem BA-G3-1 §6) <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: mã vào dev #2802 (đóng góp) --> |
| L2-H5 | `chotNgay` thôi nộp từng chứng từ. Màn chốt ngày mở nghĩa vụ trên bàn làm việc, hoặc gọi `core.duty.check` / `core.duty.sign` | Hết lỗi `chotNgay` không nguyên khối |
| L2-H6 | Bỏ `cho_ghi_so` / `da-chuyen` bằng migration, **sau khi** L1-H4 đã bật và một bản chạy thật | Không bỏ trước: lúc cổng tắt, hàng chờ cũ vẫn là đường đang chạy |
| L2-H7 | Silk `sales.pos-store-day-realtime`: R03 thành `implemented` (nguồn cổng Kernel), Q01/Q02 theo STORE-DAY §7, thêm R06 (huỷ chứng từ của ngày đã ký ⇒ kiểm lại) | Tệp của Hoàng |
| L2-H8 | Vai mẫu cửa hàng trưởng phía POS (dòng L2-02 của `docs/dac-ta-nghiep-vu/chia-viec/lane-2-h-joyy.md`) | Chủ đã chốt cách lập ở STORE-DAY §7 dòng 14 |
| L2-H9 | Mốc cắt ngày theo chi nhánh (L1-C18) <!-- [2026-12-25 09:40 AM Johnny Chu - Chu Hoàng Anh] BL-30-C18 — chủ chốt 25/12: Hoàng làm mốc cắt ở POS, múi giờ cố định +07:00 -->: khai khoá `bizcity.pos.day_cutoff` trong `modules/pos/settings.registry.json` (phạm vi `tenant` + `branch`, chuỗi `HH:MM`, mặc định `00:00`, quyền `settings:write`, có lịch sử, `affectsPosting: true`). POS tính ngày chứng từ = ngày kinh doanh theo giờ Việt Nam (+07:00) trừ mốc cắt của chi nhánh, ngay lúc lập chứng từ | Hàm mẫu: `businessDateOf(lúc bán, 420, mốc cắt tính bằng phút)` ở `apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts`. Kernel không tự suy ngày. Lane 1 thêm ca L1-C18 qua API khi L2-H9 vào main |
<!-- [2026-12-26 06:10 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI — chủ 26/12 giao lane 1 lấy chỗ hai tệp khai báo POS của dòng HT12-CHUAN và nối luôn. Đã nối: khoá `bizcity.pos.day_cutoff` (mốc chung, HH:MM, mặc định 00:00) + `bizcity.pos.day_cutoff_by_shop` ("<mã>=HH:MM") ở bậc đơn vị như các khoá "theo cửa hàng" khác của POS (lõi: `ctx.settings.get` của module chưa đọc được bậc chi nhánh, thu ngân chỉ có `pos:sell` nên không gọi được `core.settings.get`), đổi mốc có lịch sử; `modules/pos/api/business-day.ts`; bootstrap trả `businessDate` + `dayCutoff` cho máy bán; giữ trước số phiếu không gửi ngày ⇒ ngày kinh doanh. L1-C18 đạt cả hai phía. Còn lại cho Hoàng: máy bán (WordPress) dùng `businessDate` của bootstrap; các chỗ `todayVn()` so với `business_date` (chốt ngày, QR xác nhận / làm mới, hạn trả) đổi sang ngày kinh doanh — kèm câu hỏi chủ ở §8 câu 6 -->

### open-silk (lõi)

| # | Việc | Ghi chú |
|---|---|---|
| OS-H1 | 403 của runtime action nêu tên quyền thiếu (`details.permission`) | L1-C23. Hiện `Errors.forbidden()` không kèm gì (`@bizcity/platform` `core/actions.js` dòng 327) |

## 4. Thứ tự, mỗi bước một PR dùng được

Mỗi bước viết ca test đỏ trước, chạy trên PostgreSQL thật (CSDL test riêng, không dùng `ketoan_test` chung). Không tính `it.fails`, test bỏ qua hay test thuần là đạt.

1. **L2-H0 + L2-H1** (Hoàng): nhánh lên main, ghi đúng trạng thái. Ca: Kernel trả `pending` ⇒ POS không ghi "đã ghi sổ".
2. **L2-H2** (Hoàng): gửi lúc bán. Ca: cổng tắt ⇒ `posted` ngay; cổng bật trong test ⇒ `pending`, `SD-HOLD`.
3. **L2-H3 + L2-H4** (Hoàng): nghĩa vụ, tắt mặc định. Ca theo BA-G3-1 §3, cộng ca QR 30 giờ ⇒ chặn, đặt 48 giờ ⇒ chờ.
4. **L1-H1 + L1-H2** (Lane 1): subscriber. Ca: ký ⇒ có lần chuyển, chứng từ `posted`; mở lại ⇒ dừng; huỷ muộn ⇒ nghĩa vụ "cần kiểm lại".
5. **L2-H5** (Hoàng): màn chốt ngày qua nghĩa vụ.
6. **L1-H3** (Lane 1): gọn BL-30.
7. **L1-H4**: bật cổng, chủ đồng ý.
8. **L2-H6**: bỏ hàng chờ POS, sau một bản đã chạy với cổng bật.

**L2-H9** (Hoàng) làm song song bất cứ lúc nào; ca: chi nhánh đặt mốc cắt 04:00 ⇒ bill 01:30 sáng ngày 15 nằm ở ngày kinh doanh 14; chi nhánh khác để 00:00 ⇒ cùng giờ nằm ở ngày 15; đổi mốc cắt có lịch sử. Sau đó Lane 1 viết ca L1-C18 qua API.

Bước 1–3 và bước 4 làm song song được. Bước 5 cần 3 và 4.

## 5. Hợp đồng giữa hai bên

| Điểm | Hợp đồng |
|---|---|
| Kiểu nghĩa vụ | `pos.close-day`, nơi = chi nhánh (`place.type = 'branch'`, `place.id` = id chi nhánh), một nghĩa vụ mỗi cửa hàng × ngày kinh doanh. Tên không đổi sau khi phát hành |
| Khoá chữ `titleKey` | Dạng `<module>:<khoá>`, sau dấu hai chấm chỉ chữ thường, số, gạch dưới (vd `pos:close_day`). `defineDuty` không kiểm; sai khuôn thì `core.duty.check` trả 500 (đo 24/12) |
| Phép `check` | Nguồn phải lấy dấu `docKey@version` các chứng từ POS của chi nhánh × ngày (vd vào `sources[].version`). Dữ liệu muộn đổi dấu ⇒ lõi đưa nghĩa vụ sang "cần kiểm lại". Không đưa trạng thái ghi sổ vào dấu: lần chuyển đổi trạng thái sau khi ký |
| Sự kiện Kernel | `ke-toan.store-day.late` (`data`: `storeDayId`, `branchId`, `businessDate`, `docNo`, `cause`), `ke-toan.store-day.transfer-continue` (lô chuyển tiếp) |
| Sự kiện | `core.duty.signed`, `core.duty.reopened`, `core.duty.recheck`; lõi phát trong giao dịch của người gọi, `subject` là `core.duty:<id>` |
| Chứng từ POS | `docKey` bắt đầu `pos:` (phạm vi cổng); mang `branchCode`; ngày chứng từ là ngày kinh doanh |
| Ngày kinh doanh <!-- [2026-12-25 09:40 AM Johnny Chu - Chu Hoàng Anh] BL-30-C18 — chủ chốt 25/12: Hoàng làm mốc cắt ở POS, múi giờ cố định +07:00 --> | Giờ Việt Nam cố định +07:00 (chưa có cài đặt múi giờ). Mốc cắt `bizcity.pos.day_cutoff` theo chi nhánh, mặc định `00:00`. POS áp khi lập chứng từ; Kernel nhận `docDate` như ngày kinh doanh |
| Ngoại lệ chi nhánh | `tenants.settings.pos.posting_now_shops`: chi nhánh trong danh sách ghi ngay, không qua cổng |
| QR | Nguồn báo `pendingSince` (thời điểm bắt đầu chờ). Khoá `bizcity.pos.qr_wait_hours`, số nguyên 1–720, mặc định 24, sửa qua `PUT /api/v1/settings/values/:key` |
| API Store Day (đến khi L1-H3 xong) | Nhận `branchCode` (không còn `branch`); ngoài phạm vi chi nhánh ⇒ 403 `BRANCH_OUT_OF_SCOPE` |
| Quyền | Ký `pos:close-day`; mở lại `pos:close-day-reopen`; chuyển sổ tay `documents:write` (Q-G3) |
| Ngoài cổng | Xác nhận tiền QR, chứng từ kho, phiếu bán nhập tay (STORE-DAY §7 dòng 11–13) |

## 6. Chỗ hở đã thấy, kèm bằng chứng

| # | Chỗ hở | Bằng chứng | Xử lý |
|---|---|---|---|
| 1 | Module không có cổng nào để đóng ngày hay chuyển sổ: cổng `LEDGER` chỉ có `query`, `submit`, `cancel`, `get`, `allocateDebt` | `packages/ledger-port/src/index.ts` dòng 37–41 | Không thêm vào `LEDGER`: dùng sự kiện nghĩa vụ (L1-H1) |
| 2 | `da-chuyen` không bao giờ thành `da-ghi`: không ai báo POS khi Kernel ghi sổ xong | `sauNop()` trong `modules/pos/api/ghi-so.ts` nhánh Hoàng | Bỏ hàng chờ (L2-H6); trước đó POS đọc `LEDGER.get` |
| 3 | `chotNgay` không nguyên khối: nộp từng chứng từ, lỗi giữa chừng để ngày nửa ghi nửa chờ | `modules/pos/api/actions/chot-ngay.ts` | Ký nghĩa vụ + lần chuyển của Kernel (L2-H5) |
| 4 | 403 không nêu quyền thiếu | `@bizcity/platform` `core/actions.js` dòng 327 | OS-H1 |
| 5 | `pos:close-day-reopen` còn ghi `reservedFor: "BA-G3-1"` trong khi quyền đang dùng | `modules/phan-quyen/permissions/pos.json` dòng 125 | Bỏ khi làm L2-H3. **Đã bỏ 26/12** (#2802 vào `dev`) <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: mã vào dev #2802 (đóng góp) --> |
| 6 | Migration POS: 0028 chưa khai trong meta, băm 0027 cũ | `modules/pos/migrations/migrations.meta.json` | L2-H0 |
| 7 | Nhánh Hoàng sau main 108 commit; số 0269 của `db/migrations` đã là `0269_store_day_cong_ghi_so.sql` | `git rev-list --left-right --count origin/main...origin/feat/bh31-store-day-rt` ⇒ `108 6` | L2-H0 |
| 8 | Ba nơi tự giữ trạng thái ngày | §1 | Kiến trúc §2 |
| 9 | Bảng nghĩa vụ của lõi chưa có trên CSDL kế toán: lõi 0033 hoãn theo 0010 | `core.duty.sync` lỗi "relation workspace_duties does not exist" (24/12) | L1-H0 (đã sửa) |
| 10 | `defineDuty` nhận `titleKey` sai khuôn, lỗi chỉ hiện lúc kiểm (500, không nói trường nào) | `@bizcity/contracts` `workspace.js` (TextKey) | Đề xuất lõi kiểm ở `defineDuty` (open-silk) |

## 7. Rủi ro

| Rủi ro | Giảm |
|---|---|
| Subscriber lỗi giữa chừng làm hỏng giao dịch ký | Subscriber chỉ cấp lần chuyển trong giao dịch ký; chạy ghi sổ theo lô có thể tiếp tục (`runTransfer` có `limit`) |
| Tốc độ ghi cuối ngày (đo 0,55 giây mỗi chứng từ trên máy dev) | Đo riêng trước thử nghiệm ERP 10K; lần chuyển chạy tiếp được nên không phải xong trong một lượt |
| Bật cổng khi POS chưa gửi lúc bán | L1-H4 chỉ sau bước 5; chủ đồng ý từng lần |
| Nghĩa vụ và mô hình BL-30 cùng chạy trong giai đoạn chuyển | Trong lúc chuyển, chỉ nghĩa vụ cấp lần chuyển; API đóng của BL-30 giữ cho test U30 đến L1-H3 |

## 8. Câu hỏi chờ chủ dự án

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Ai làm nghĩa vụ `pos.close-day` (dòng BA-G3-1 trong `docs/phases/CLAIMS.md` đang đứng tên phiên của chủ)? | **Đã chốt 24/12: giao Hoàng.** Dòng BA-G3-1 đã chuyển sang Lane 2 (#2691) <!-- [2026-12-24 08:25 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-2 — chủ chốt giao BA-G3-1 cho Hoàng --> |
| 2 | Ai sửa 403 ở lõi (OS-H1)? | Lane 1 mở PR ở open-silk, phát hành cùng bản lõi kế tiếp |
| 3 | Nguồn thật mức quầy × ca × hình thức | Vẫn chờ BL-08 (lane 4) và BL-18 (báo `pendingSince` cho QR); nghĩa vụ tắt mặc định đến khi có <!-- [2026-12-26 08:30 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — 26/12: BL-08 có chi tiết ca × hình thức (lane 1 làm thay); nghĩa vụ `pos.close-day` là nguồn thật mức ca, L1-C21 và L1-C26 đạt. Mức quầy chờ câu Q-BL08-1 (lane-4-trongkien125.md); QR còn chờ BL-18 --> <!-- [2026-12-26 09:20 PM Johnny Chu - Chu Hoàng Anh] BL-08-C19 — chủ chốt Q-BL08-1 (a): quầy = ca; L1-C19 đạt. Còn chờ: QR `pendingSince` (BL-18) --> |
| 4 | Ngày bật cổng (L1-H4) | Sau bước 5 và một lượt chạy thử với cửa hàng mẫu |
| 5 | Mốc cắt ngày (L1-C18): ai làm, múi giờ nào? <!-- [2026-12-25 09:40 AM Johnny Chu - Chu Hoàng Anh] BL-30-C18 — chủ chốt 25/12: Hoàng làm mốc cắt ở POS, múi giờ cố định +07:00 --> | **Đã chốt 25/12:** Hoàng làm ở POS (L2-H9); múi giờ cố định +07:00, chỉ mốc cắt đặt theo chi nhánh |
| 6 | Đơn máy bán gửi `businessDate` khác ngày kinh doanh máy chủ tính theo mốc cắt (máy lệch giờ, đơn ngoại tuyến): máy chủ giữ ngày của máy, chặn, hay ghi đè? <!-- [2026-12-26 06:10 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI --> | **Đã chốt 26/12** <!-- [2026-12-26 07:10 PM Johnny Chu - Chu Hoàng Anh] L1-C26 — chủ chốt §8 câu 6: "giữ ngày như hiện tại, giữ theo máy chủ tính" -->: giữ như hiện tại — máy chủ nhận ngày máy bán gửi, không ghi đè, không chặn (đơn ngoại tuyến mang ngày bán của nó, lệch chuẩn 10 của NT-BH-004; gửi lại cùng đơn không thành xung đột). Ngày đó do máy chủ tính: máy bán lấy `businessDate` từ bootstrap (L2-H9-NOI, #2830), không tự tính theo giờ máy. Không thêm cảnh báo lệch |
