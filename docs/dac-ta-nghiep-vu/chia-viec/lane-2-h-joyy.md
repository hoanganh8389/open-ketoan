# Lane 2 · H-Joyy: giao diện, không gian làm việc
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->
<!-- [2026-12-20 07:33 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chuyển sáu việc của lane 2 sang lane 3, lane 4; sửa thứ tự chờ -->

## Bắt đầu

**Trợ lý AI nhận trang này:** đọc [cách làm một việc](CACH-LAM.md) trước, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 2` để lấy việc đầu tiên, rồi báo kế hoạch cho người dùng trước khi sửa mã.

**Đọc thêm:** [Nghiệp vụ không gian làm việc](../khong-gian-lam-viec/khong-gian-lam-viec.md), [hiện trạng và hai lỗi cần sửa trước](../khong-gian-lam-viec/HIEN-TRANG.md), [mockup W01 tới W06](../khong-gian-lam-viec/man-hinh-ban-ba.pdf), [View Framework](../../phases/PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md).

**Lưu ý Store Day:** việc chạm thẻ ngày kinh doanh, quyền, phiếu dở, bộ lọc theo vai, lưới / hộp xác nhận / khung phiếu dùng chung thì đọc [Store Day và quyền chuyển sổ POS](store-day-lane-2.md) (bổ sung 22/12, đề xuất; hợp đồng mục 4 chờ lane 1 xác nhận).
<!-- [2026-12-22 12:37 PM Võ Hoàng] LANE-2 — thêm store-day-lane-2.md: lưu ý Store Day và quyền chuyển sổ POS cho các việc lane 2 (đóng góp) -->

**Workspace Core First (H1):** [kiểm kê ghế, thẻ, cửa sổ, phiên của lane 2](../khong-gian-lam-viec/h1-kiem-ke-workspace.md): phần đã dùng lõi / adapter / logic riêng, 5 nguồn quyết định trùng, kế hoạch H2 (đổi ghế, hết hạn, xoá bộ nhớ đệm, hộp Đổi nơi làm việc bằng `SeatSwitcher`). Căn cứ là tài liệu bàn giao 22/12, đề xuất, chưa trên main.
<!-- [2026-12-23 09:42 AM Võ Hoàng] H1 — thêm dẫn tới kiểm kê Workspace Core First của lane 2 (đóng góp) -->

**Bộ ca nghiệm thu WS-HK của lane 2:** [ws-hk-lane-2-nghiem-thu.md](../khong-gian-lam-viec/ws-hk-lane-2-nghiem-thu.md): WS-HK-07, 08, 10 (phía hiển thị, BLOCKED chờ lane 1 BA-G3-1 / G3-2, lane 4 K2 / K4, Thủy), WS-HK-14 (quay về đường cũ lát H2-1 + H2-2, phần unit đạt; test vào `dev` ở #2543, chưa có trên main), ánh xạ WS-HK-01/02/03. Mã theo dõi của tài liệu đề xuất, không phải mã UAT.
<!-- [2026-12-23 10:59 AM Võ Hoàng] WS-HK — thêm dẫn tới bộ ca nghiệm thu WS-HK của lane 2 (đóng góp) --> <!-- [2026-12-23 03:41 PM Võ Hoàng] WS-HK — test vào dev #2543 (đóng góp) -->

**Phạm vi:** `apps/web/src/layout/**` (trừ `layout/rail/**` của lane 4), `apps/web/src/components/**`. Không sửa `TongQuanPage.tsx`: lane 3 giữ. Phần VFER nằm trong open-silk thì hoanganh8389 duyệt và phát hành (L1-15).

**Làm trước:** BL-20, BL-21. Hai việc nhỏ, không chờ ai, đang làm lộ hoặc mất phiếu nhập dở. Rồi BL-23.
<!-- [2026-12-23 09:26 AM Võ Hoàng] LANE-2 — kiểm 23/12: nhánh dev không còn commit nào ngoài main; mã các PR lane 2 vào dev (#2326, #2334, #2405, #2416, #2421, #2469, #2473, #2486) đã lên main. Các ghi chú "mã chưa lên main" bên dưới là ghi chú cũ (đóng góp) -->

## A. VFER, UIF/View

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| S047-45 | Bảng dữ liệu dùng lưới của lõi | — | — | theo PHASE-047 |
| S047-46 | Thanh danh sách dùng bộ thao tác của lõi | S047-45 | — | theo PHASE-047 |
| S047-48 | Hộp thoại và ô nhập dùng bộ của lõi | S047-45 | — | theo PHASE-047 |
| S047-49 | Một phiếu thử dùng khung chứng từ của lõi | S047-48 | — | theo PHASE-047 |
<!-- [2026-12-23 10:08 AM Võ Hoàng] S047-46 — xong, S047-48 đợt 2 (#2509 vào dev, mã chưa lên main): thanh danh sách, menu dòng, chọn dòng, hộp thoại chạy bằng list-actions / form-kit của lõi 0.9.11 (đóng góp) -->
<!-- [2026-12-22 07:33 PM Võ Hoàng] S047-49 — nhận việc (feat/s047-49-khung-chung-tu): H-Joyy chốt 22/12 làm trước S047-48 phần ở app — lát 0–2 khung chứng từ chung theo bố cục MH11 + BH10 / BH11 (chỉ giao diện), phiếu NT-BH-136; lát 5 thay ruột sang document-kit vẫn chờ S047-48. BL-27 của lane 3 dùng khung này (đóng góp) -->
<!-- [2026-12-22 08:17 PM Võ Hoàng] S047-49 — lát 0–2 xong: #2469 vào dev (mã chưa lên main). Khung `KhungChungTu` ở `apps/web/src/components/chung-tu/` dùng được cho BL-27; lát 3–5 còn lại (đóng góp) -->
| S047-50 | Khung menu, thẻ, cửa sổ dùng bộ của lõi | BL-20, BL-21 | — | theo PHASE-047 |
| S047-54 | Thanh trên màn báo cáo giống hệt thanh MH11 | — | — | theo PHASE-047 |
<!-- [2026-12-22 08:33 PM Võ Hoàng] S047-54 — nhận việc (feat/s047-54-thanh-bao-cao): H-Joyy chốt 22/12 — ~90 màn báo cáo dùng thanh MH11, Nhóm hàng vào ngăn Bộ lọc, Xem báo cáo, Chọn mặt hàng, Xuất / Cột khoá kèm lý do (đóng góp) -->
<!-- [2026-12-22 09:31 PM Võ Hoàng] S047-54 — thanh báo cáo = thanh MH11 vào dev (#2473, mã chưa lên main); còn tên thẻ ACC82 / ACC83 chờ `man.ts` (HT12-CHUAN) (đóng góp) -->
<!-- [2026-12-22 11:17 PM Võ Hoàng] S047-54 — xong (#2473 + #2486 vào dev, mã chưa lên main): Esc một lần đóng ngăn Bộ lọc khi Chọn mặt hàng, nút ★ Bộ lọc ▾ như MH11; tên thẻ ACC82 / ACC83 giữ nguyên (đóng góp) -->

## B. Không gian làm việc: khung thẻ, ghế, phiếu dở

Bàn làm việc theo vai (BL-25) và khung chứng từ chung (BL-27) do lane 3 làm. Lane 3 chờ BL-01, BL-23 và S047-49 của lane này.

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-20 | Thẻ và phiếu dở tách theo bộ sổ và người dùng; đăng xuất thì dọn khỏi máy | — | UAT81 | ✅ |
| BL-21 | Quá 20 thẻ thì hỏi, không tự đóng thẻ có phiếu dở | — | UAT72 | ✅ |
| BL-22 | Thẻ, mục ghim, bộ lọc của tôi lưu trên máy chủ | L1-12 | L2-C02 | ✅ |
| BL-23 | Dải ghế đang ngồi, đổi ghế, xem trước ảnh hưởng | — | UAT66, UAT67 | ✅ |
<!-- [2026-12-21 03:09 PM Võ Hoàng] BL-23 — xong (#2326 vào dev, UAT66 + UAT67 9/9 đạt; mã chưa lên main), trả chỗ (feat/bl-23-dai-ghe); một ghế cho mỗi lần ghi, hết hạn theo giờ, nhật ký đổi ghế chờ lane 1 (YC-L1-BL23-1..3); `bang.ts` trả về dòng SC-UI-5 (đóng góp) -->
<!-- [2026-12-29 10:33 AM Johnny Chu - Chu Hoàng Anh] L2-01 — 🟡 → ✅ theo chủ chốt 29/12 ("Đổi ✅ ngay"): web của Võ Hoàng (#2416) đã trên main, YC-L1-L201-1 đóng (#2931), UAT63 đạt trên main; không còn chặn -->
| L2-01 | Ghế uỷ quyền hết giờ thì tự rời, có thông báo | L1-02, BL-23 | UAT63 | ✅ |
<!-- [2026-12-22 11:16 AM Võ Hoàng] L2-01 — nhận việc (feat/l2-01-ghe-het-gio); làm trước phần web theo ngày, giờ phút chờ lõi 0.9.9 (L1-17) (đóng góp) -->
<!-- [2026-12-22 11:55 AM Võ Hoàng] L2-01 — chặn, chờ lõi 0.9.9 vào app. Đã xong: #2416 vào dev — tới giờ hết (theo ngày: 00:00 giờ VN ngày sau "đến ngày") tự rời về ghế kế toán chi nhánh, nạp lại quyền ẩn nút duyệt, xét lại khi mở lại cửa sổ, dải vàng, nhãn "Chỉ xem"; ghe-cua-toi trả `bayGio`, `tuLuc` / `denLuc`; web 13/13, API 5 đạt (EX10 theo ngày: gọi thẳng lệnh duyệt quá hạn bị từ chối). Còn: 3 ca giờ phút viết sẵn, bỏ qua tới khi lên bản. Chờ lane 1: L1-17 (đưa open-silk 0.9.9 vào app, gồm migration 0028), YC-L1-L201-1 (SQL tự viết trên `user_role_assignments` ở quyen-chi-nhanh.ts ~377, ~461 và role-assignment.service.ts ~58 đọc `valid_until`). Mã chưa lên main; trả chỗ (đóng góp) -->
<!-- [2026-12-23 09:26 AM Võ Hoàng] L2-01 — ⛔ → 🟡: main ghim lõi 0.9.11 (có migration 0028 giờ phút), chạy lại không còn ca bỏ qua — API 8/8 (gồm 3 ca giờ phút UAT63 / EX10), web 13/13, UAT63 đạt. Giữ 🟡: EX10 theo giờ phút chờ lane 1 đóng YC-L1-L201-1 (SQL quyền tự viết đọc `valid_until`) (đóng góp) -->
<!-- [2026-12-28 10:49 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — lane 1 đã đóng YC-L1-L201-1: năm câu SQL ở quyen-chi-nhanh.ts đọc giờ phút; test API thêm ca vị trí toàn đơn vị hết giờ trong ngày (9/9); UAT63 hết đỏ khi chạy 22–24 giờ. L2-01 hết chặn — đổi ✅ để Võ Hoàng / chủ quyết -->
| BL-24 | Phiếu dở trên máy chủ, nhận ra chứng từ gốc đã đổi, bàn giao | BL-20, L1-12 | UAT68, UAT70, UAT71, UAT82 | ✅ |
<!-- [2026-12-22 11:16 AM Võ Hoàng] BL-24 — nhận việc (feat/bl-24-phieu-do-may-chu); `core.draft.*` chờ app lên bản lõi có draft-actions (L1-17) (đóng góp) -->
<!-- [2026-12-22 12:08 PM Võ Hoàng] BL-24 — chặn, chờ lõi có draft-actions vào app. Đã xong: #2421 vào dev — phiếu dở lên máy chủ qua `core.draft.*` (tự bật khi lên bản), kết phiên đẩy lên rồi xoá khỏi máy, người sau không thấy (UAT70), hộp bàn giao và nhận (UAT82, máy chủ từ chối người thiếu quyền), nhận hàng chuyển kho biết gốc đổi: so sánh, khoá Xác nhận, `receive` từ chối `expectedRev` lệch, không ghi gì (UAT71 kho 4/4); web 10/10; kiểm trình duyệt với máy chủ giả đạt. Còn: 6 ca API trên `core.draft.*` viết sẵn, bỏ qua tới khi lên bản; danh sách người nhận chưa lọc theo quyền. Chờ lane 1: YC-L1-BL24-1 (nâng lõi, gộp với #895 của BL-28 / L1-17), YC-L1-BL24-2 (DRAFT_ACTIONS, gác catalog:read), YC-L1-BL24-3 (`core.draft.candidates`) — bl-24-thiet-ke.md. Mã chưa lên main; trả chỗ (đóng góp) -->
<!-- [2026-12-23 09:26 AM Võ Hoàng] BL-24 — ⛔ → 🟡: main ghim lõi 0.9.11 (có `core.draft.*`), chạy lại không còn ca bỏ qua — API phiếu dở 7/7 + gốc đổi 4/4, web 10/10; UAT68, UAT70, UAT71, UAT82 đạt (ca thủ kho / thu ngân lưu phiếu dở cũng đạt). Giữ 🟡: danh sách người nhận bàn giao chưa lọc theo quyền, chờ lane 1 YC-L1-BL24-3 (`core.draft.candidates`, lõi 0.9.11 chưa có) (đóng góp) -->
<!-- [2026-12-26 01:58 PM Võ Hoàng] BL-24 — 🟡 → ✅: #2812 (người nhận bàn giao lấy từ `core.draft.candidates`, lõi 0.9.15, YC-L1-BL24-3) lên main qua #2819; chạy lại trên main: API 15/15 (run_id 20261226T065913546Z-9e0ad61e305ae42d), web 16/16 (run_id 20261226T070110178Z-ffd6d0c26d364c0f); UAT68, UAT70, UAT71, UAT82 đạt. Chưa thử trên trình duyệt với máy chủ thật (đóng góp) -->
| BL-26 | Thẻ xét lại quyền khi đổi ghế | BL-23 | UAT69 | ✅ |
<!-- [2026-12-21 03:58 PM Võ Hoàng] BL-26 — nhận việc (feat/bl-26-xet-quyen-the) (đóng góp) -->
<!-- [2026-12-21 04:17 PM Võ Hoàng] BL-26 — xong (#2334 vào dev, UAT69 6/6 đạt; mã chưa lên main), trả chỗ (feat/bl-26-xet-quyen-the); `bang.ts` trả về dòng SC-UI-5 (đóng góp) -->
| BL-28 | Bộ lọc dùng chung theo vai | BL-22 | UAT80 | ✅ |
<!-- [2026-12-28 10:55 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI — chủ dự án giao lane 1 phần UAT80 theo vị trí nền (sau HT12-CHUAN): lõi open-backend #1095 đã merge, app đổi ô chọn vai sang vai trò loại công việc; UAT80 còn đỏ 2 ca API tới khi ghim bản lõi có #1095 (chờ đợt phát hành chung) -->
<!-- [2026-12-22 08:45 AM Võ Hoàng] BL-28 — nhận việc (feat/bl-28-bo-loc-theo-vai); phần lọc theo vai ở lõi open-silk (#894 giữ chỗ) (đóng góp) -->
<!-- [2026-12-22 09:14 AM Võ Hoàng] BL-28 — chặn, chờ lõi phát hành bản có open-silk #895 (lọc theo vai). Đã xong: lõi #895 đã gộp; app #2405 vào dev (bộ lọc dùng chung qua máy chủ, ca theo vai viết sẵn, bỏ qua tới khi lên bản; chạy thử với lõi mới 4/4). Còn: lên bản lõi, ô chọn vai (`SharedRolesProvider`), nạp báo cáo UAT80. Mã chưa lên main; trả chỗ (đóng góp) -->
<!-- [2026-12-23 09:23 AM Võ Hoàng] BL-28 — nhận lại (feat/bl-28-chon-vai): app đã ghim lõi 0.9.11 (có `roles` ở `core.views.shared`, `SharedRolesProvider`); làm ô chọn vai và chạy UAT80 theo vai (đóng góp) -->
<!-- [2026-12-23 09:31 AM Võ Hoàng] BL-28 — xong (#2405 + #2499 vào dev, mã chưa lên main): ô chọn vai khi chia sẻ bằng `SharedRolesProvider` của lõi 0.9.11, vai lấy từ ROLES, nhãn vi + en; máy chủ lõi lọc theo vai, vai lạ bị từ chối. UAT80 API 5/5 (không ca bỏ qua) + web 6/6 đạt; chưa thử trên trình duyệt. Trả chỗ (feat/bl-28-chon-vai) (đóng góp) -->
<!-- [2026-12-28 08:15 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — lane 1 đóng chỗ hở approve của BA-G3-1 (chủ chốt 28/12 phương án (a)): HT12 có ô Ký duyệt cạnh vai trò; L2-02 còn phần POS hiện đúng vai, đúng phạm vi — vẫn của Võ Hoàng -->
<!-- [2026-12-29 03:23 PM Johnny Chu - Chu Hoàng Anh] L2-02 — chủ chốt (b) 29/12: người có pos:close-day xem được nghĩa vụ đóng ngày và BH31, giữ cách lập STORE-DAY §7 dòng 14 (không pos:report). BH31 đạt trên lõi ghim (#2957, test l2-02 qua API thật); phần nghĩa vụ chờ phát hành lõi có open-backend #1176 (ca nghĩa vụ đang skip trên lõi 0.9.17 — không tính đạt) -->
<!-- [2026-12-29 09:36 PM Johnny Chu - Chu Hoàng Anh] NO-LANE2 — việc còn lại của lane 2 chờ đợt phát hành lõi chung: danh sách bước ở THEO-DOI.md › Nợ chờ phát hành lõi (lane 2) -->
| L2-02 | Phía POS của vai mẫu **Cửa hàng trưởng** (`store-lead`): vai mang quyền duyệt chốt Store Day cuối ngày cho các cửa hàng mình quản lý (giữ theo chi nhánh); POS và màn phân quyền hiện đúng vai, đúng phạm vi. Làm sau BA-G3-1 | — | — | 🟡 |
<!-- [2026-12-22 10:59 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1 — chủ chốt 22/12: khai vai mẫu store-lead; lane 2 (H-Joyy) nắm và bổ sung phía POS. Lõi: nghĩa vụ `pos.close-day` (tắt mặc định), quyền ký `pos:close-day`, quyền mở lại `pos:close-day-reopen` là của kế toán trưởng, không thuộc vai này. Thiết kế: ../van-hanh-chuoi/BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md -->

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L2-C02 | Đăng nhập ở máy khác vẫn thấy thẻ và bộ lọc của mình; người khác không thấy | test |
