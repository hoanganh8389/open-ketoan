# Lane 4 · TrongKien125: kiểm soát, tổ chức, khoá kỳ
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->
<!-- [2026-12-20 07:33 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chuyển sáu việc của lane 2 sang lane 3, lane 4; sửa thứ tự chờ -->

## Bắt đầu

**Trợ lý AI nhận trang này:** đọc [cách làm một việc](CACH-LAM.md) trước, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 4` để lấy việc đầu tiên, rồi báo kế hoạch cho người dùng trước khi sửa mã.

**Đọc thêm:** [Nghiệp vụ M01 tới M05, M12](../van-hanh-chuoi/van-hanh-chuoi.md), [hiện trạng đã đo](../van-hanh-chuoi/MA-TRAN-HIEN-TRANG.md), [mockup](../van-hanh-chuoi/man-hinh-ban-ba.pdf), [thiết kế phân quyền chuỗi](../../phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md).

**Phạm vi:** `modules/tra-cuu/**`, `modules/phan-quyen/**`, cơ cấu tổ chức, hàng việc và `apps/web/src/layout/rail/**`, khoá kỳ, báo cáo tổng hợp, phần độ đủ dữ liệu trong `modules/pos`. Đổi bộ tính quyền của lõi thì chuyển lane 1.

**Làm trước:** BL-17, BL-08, rồi BL-01. BL-08 nuôi BL-14 và BL-11 của chính lane này; bàn làm việc của lane 3 cần BL-17 và BL-01.

## A. Kiểm soát và xử lý ngoại lệ

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-05 | Hồ sơ ngoại lệ: giao, nhận, giải trình, kiểm lại, đóng, mở lại | L1-07, L1-09 | UAT35, UAT36, UAT37 | ⛔ <!-- [2026-12-24 04:34 PM kiennt] BL-05 — chặn, chờ lane 1 (YC-L1-BL05-1..5, bl-05-thiet-ke.md). Đã xong bước 1: #2641 vào dev (589310d06), luật thuần vòng đời và điều kiện đóng, 18/18 ca luật đạt. UAT35, UAT36, UAT37 chưa chạy (cần bảng, API). Mã chưa lên main; trả chỗ (đóng góp) --> <!-- [2026-12-24 04:03 PM kiennt] BL-05 — đang làm, giữ chỗ ở CLAIMS; phần API chờ lane 1 (YC-L1-BL05-1..5, bl-05-thiet-ke.md) (đóng góp) --> |
| BL-14 | Trung tâm kiểm soát: số theo cây đơn vị, bấm tới chứng từ | BL-02, BL-06, BL-08 | UAT22, UAT23, UAT24 | ✅ <!-- [2026-12-21 07:19 PM kiennt] BL-14 — xong: #2366 (UAT22, UAT23, UAT24 đạt) (đóng góp) --> |

## B. Tổ chức, phân quyền, công việc

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-17 | Việc đúng ghế, đúng phía; thêm nguồn chuyển kho, nộp tiền. Phần hạn làm sau L1-07 | — | UAT30, UAT33 | ✅ <!-- [2026-12-21 04:30 PM kiennt] BL-17 — xong: #2265 (UAT30, UAT33 đạt) (đóng góp) --> |
| BL-15 | Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp | — <!-- [2026-12-21 12:02 AM Nguyễn Văn Thủy] BL-15 — DM16 đã trả chỗ ở CLAIMS ngày 20/12 (dòng KHO13 + DM16), bỏ điều kiện chờ --> | UAT25, UAT26, UAT27 | 🟡 <!-- [2026-12-24 05:42 PM kiennt] BL-15 — đang làm, giữ chỗ ở CLAIMS (bl-15-thiet-ke.md) (đóng góp) --> |
| BL-04 | Người lập không tự duyệt phiếu chuyển kho | L1-03 | L4-C01 | ✅ <!-- [2026-12-24 05:35 PM kiennt] BL-04 — xong: #2656 vào dev (856ee4b7d), L4-C01 đạt; mã chưa lên main. Còn để ngỏ "lập và xuất luôn" theo Q-P3-3 (đóng góp) --> <!-- [2026-12-24 04:45 PM kiennt] BL-04 — đang làm, giữ chỗ ở CLAIMS (bl-04-thiet-ke.md) (đóng góp) --> |
| BL-16 | Giải thích quyền, hạn mức theo người, uỷ quyền theo giờ, quyền lúc ký, trên HT12 | L1-02, L1-04, L1-05 | UAT28, UAT29, UAT31, UAT32 | ☐ |

## C. Khoá kỳ và BCTC tổng hợp

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-11 | Đơn vị nào khoá được kỳ, đơn vị nào còn vướng | BL-02, BL-08 | UAT56 | ✅ <!-- [2026-12-22 08:26 AM kiennt] BL-11 — xong: #2395 (UAT56 đạt) (đóng góp) --> |
| BL-12 | Bảng loại trừ ngoài sổ, kiểm, duyệt, trả lại, số lần lập | BL-02, BL-11 | UAT57, UAT58, UAT59, UAT60, UAT61, UAT62 | ✅ <!-- [2026-12-22 09:04 AM kiennt] BL-12 — xong: #2402 (UAT57, UAT58, UAT59, UAT60, UAT61, UAT62 đạt) (đóng góp) --> |

## D. Trạng thái dữ liệu và nhật ký

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-08 | Độ đủ dữ liệu của từng cửa hàng | — | UAT21 | ✅ <!-- [2026-12-21 06:30 PM kiennt] BL-08 — xong: feat/bl-08-do-du-du-lieu đã vào dev (UAT21 đạt) (đóng góp) --> |
| BL-01 | Phân biệt hết việc, thiếu quyền, thiếu dữ liệu. Dùng `State` có sẵn của lõi | BL-08 | UAT34 | ✅ <!-- [2026-12-21 09:00 PM kiennt] BL-01 — xong: #2304 (UAT34 đạt) (đóng góp) --> |
| BL-29 | Nhật ký ghế, máy, phiếu dở gốc | L1-05, BL-24 | UAT83 | ☐ |

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L4-C01 | Người lập phiếu chuyển kho không tự duyệt xuất được <!-- [2026-12-24 05:35 PM kiennt] BL-04 — test đã mang mã ca: lấy kết quả từ test, thay nguồn PHASE-028 · BL-H4 (đóng góp) --> | test |
