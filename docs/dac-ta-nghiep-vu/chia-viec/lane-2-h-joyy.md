# Lane 2 · H-Joyy: giao diện, không gian làm việc
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->
<!-- [2026-12-20 07:33 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chuyển sáu việc của lane 2 sang lane 3, lane 4; sửa thứ tự chờ -->

## Bắt đầu

**Trợ lý AI nhận trang này:** đọc [cách làm một việc](CACH-LAM.md) trước, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 2` để lấy việc đầu tiên, rồi báo kế hoạch cho người dùng trước khi sửa mã.

**Đọc thêm:** [Nghiệp vụ không gian làm việc](../khong-gian-lam-viec/khong-gian-lam-viec.md), [hiện trạng và hai lỗi cần sửa trước](../khong-gian-lam-viec/HIEN-TRANG.md), [mockup W01 tới W06](../khong-gian-lam-viec/man-hinh-ban-ba.pdf), [View Framework](../../phases/PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md).

**Phạm vi:** `apps/web/src/layout/**` (trừ `layout/rail/**` của lane 4), `apps/web/src/components/**`. Không sửa `TongQuanPage.tsx`: lane 3 giữ. Phần VFER nằm trong open-silk thì hoanganh8389 duyệt và phát hành (L1-15).

**Làm trước:** BL-20, BL-21. Hai việc nhỏ, không chờ ai, đang làm lộ hoặc mất phiếu nhập dở. Rồi BL-23.

## A. VFER, UIF/View

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| S047-45 | Bảng dữ liệu dùng lưới của lõi | — | — | theo PHASE-047 |
| S047-46 | Thanh danh sách dùng bộ thao tác của lõi | S047-45 | — | theo PHASE-047 |
| S047-48 | Hộp thoại và ô nhập dùng bộ của lõi | S047-45 | — | theo PHASE-047 |
| S047-49 | Một phiếu thử dùng khung chứng từ của lõi | S047-48 | — | theo PHASE-047 |
| S047-50 | Khung menu, thẻ, cửa sổ dùng bộ của lõi | BL-20, BL-21 | — | theo PHASE-047 |

## B. Không gian làm việc: khung thẻ, ghế, phiếu dở

Bàn làm việc theo vai (BL-25) và khung chứng từ chung (BL-27) do lane 3 làm. Lane 3 chờ BL-01, BL-23 và S047-49 của lane này.

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-20 | Thẻ và phiếu dở tách theo bộ sổ và người dùng; đăng xuất thì dọn khỏi máy | — | UAT81 | ✅ |
| BL-21 | Quá 20 thẻ thì hỏi, không tự đóng thẻ có phiếu dở | — | UAT72 | ✅ |
| BL-22 | Thẻ, mục ghim, bộ lọc của tôi lưu trên máy chủ | L1-12 | L2-C02 | ☐ |
| BL-23 | Dải ghế đang ngồi, đổi ghế, xem trước ảnh hưởng | — | UAT66, UAT67 | ✅ |
<!-- [2026-12-21 03:09 PM Võ Hoàng] BL-23 — xong (#2326 vào dev, UAT66 + UAT67 9/9 đạt; mã chưa lên main), trả chỗ (feat/bl-23-dai-ghe); một ghế cho mỗi lần ghi, hết hạn theo giờ, nhật ký đổi ghế chờ lane 1 (YC-L1-BL23-1..3); `bang.ts` trả về dòng SC-UI-5 (đóng góp) -->
| L2-01 | Ghế uỷ quyền hết giờ thì tự rời, có thông báo | L1-02, BL-23 | UAT63 | ☐ |
| BL-24 | Phiếu dở trên máy chủ, nhận ra chứng từ gốc đã đổi, bàn giao | BL-20, L1-12 | UAT68, UAT70, UAT71, UAT82 | ☐ |
| BL-26 | Thẻ xét lại quyền khi đổi ghế | BL-23 | UAT69 | ✅ |
<!-- [2026-12-21 03:58 PM Võ Hoàng] BL-26 — nhận việc (feat/bl-26-xet-quyen-the) (đóng góp) -->
<!-- [2026-12-21 04:17 PM Võ Hoàng] BL-26 — xong (#2334 vào dev, UAT69 6/6 đạt; mã chưa lên main), trả chỗ (feat/bl-26-xet-quyen-the); `bang.ts` trả về dòng SC-UI-5 (đóng góp) -->
| BL-28 | Bộ lọc dùng chung theo vai | BL-22 | UAT80 | ☐ |

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L2-C02 | Đăng nhập ở máy khác vẫn thấy thẻ và bộ lọc của mình; người khác không thấy | test |
