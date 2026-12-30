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
| BL-05 | Hồ sơ ngoại lệ: giao, nhận, giải trình, kiểm lại, đóng, mở lại | L1-07, L1-09 | UAT35, UAT36, UAT37 | ✅ <!-- [2026-12-27 01:00 PM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — lane 1 làm thay theo lệnh chủ 27/12: bước 2 bảng + API, UAT35–UAT37 đạt qua API thật (apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts); còn bước 3 màn, bước 4; vá tạm hai lỗ lõi (bl-05-thiet-ke.md §9) --> <!-- [2026-12-24 04:34 PM kiennt] BL-05 — chặn, chờ lane 1 (YC-L1-BL05-1..5, bl-05-thiet-ke.md). Đã xong bước 1: #2641 vào dev (589310d06), luật thuần vòng đời và điều kiện đóng, 18/18 ca luật đạt. UAT35, UAT36, UAT37 chưa chạy (cần bảng, API). Mã chưa lên main; trả chỗ (đóng góp) --> <!-- [2026-12-24 04:03 PM kiennt] BL-05 — đang làm, giữ chỗ ở CLAIMS; phần API chờ lane 1 (YC-L1-BL05-1..5, bl-05-thiet-ke.md) (đóng góp) --> |
| BL-14 | Trung tâm kiểm soát: số theo cây đơn vị, bấm tới chứng từ | BL-02, BL-06, BL-08 | UAT22, UAT23, UAT24 | ✅ <!-- [2026-12-21 07:19 PM kiennt] BL-14 — xong: #2366 (UAT22, UAT23, UAT24 đạt) (đóng góp) --> <!-- [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] UAT23-34 — UAT23 thêm test qua API thật (apps/api/test/bl-14-uat23-so-that.test.ts), bảng điểm hết "mô hình" (lane 1 làm thay theo lệnh chủ 27/12) --> |

## B. Tổ chức, phân quyền, công việc

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-17 | Việc đúng ghế, đúng phía; thêm nguồn chuyển kho, nộp tiền. Phần hạn làm sau L1-07 | — | UAT30, UAT33 | ✅ <!-- [2026-12-21 04:30 PM kiennt] BL-17 — xong: #2265 (UAT30, UAT33 đạt) (đóng góp) --> |
| BL-15 | Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp | — <!-- [2026-12-21 12:02 AM Nguyễn Văn Thủy] BL-15 — DM16 đã trả chỗ ở CLAIMS ngày 20/12 (dòng KHO13 + DM16), bỏ điều kiện chờ --> | UAT25, UAT26, UAT27 | ✅ <!-- [2026-12-24 05:42 PM kiennt] BL-15 — đang làm, giữ chỗ ở CLAIMS (bl-15-thiet-ke.md) (đóng góp) --> <!-- [2026-12-27 11:28 AM Johnny Chu - Chu Hoàng Anh] BL-15 — lát 1 API xong (lane 1 làm thay theo lệnh chủ 27/12): UAT25–UAT27 qua API thật; còn màn DM16 / TI16 (bl-15-thiet-ke.md §8) --> <!-- [2026-12-27 12:20 PM Johnny Chu - Chu Hoàng Anh] BL-15 — lát 2 màn DM16 / TI16 xong; còn tuỳ chọn chặn cứng luật 6 và test KT06-C06 (bl-15-thiet-ke.md §9), bàn giao lại Kiên --> |
| BL-04 | Người lập không tự duyệt phiếu chuyển kho | L1-03 | L4-C01 | ✅ <!-- [2026-12-24 05:35 PM kiennt] BL-04 — xong: #2656 vào dev (856ee4b7d), L4-C01 đạt; mã chưa lên main. Còn để ngỏ "lập và xuất luôn" theo Q-P3-3 (đóng góp) --> <!-- [2026-12-24 04:45 PM kiennt] BL-04 — đang làm, giữ chỗ ở CLAIMS (bl-04-thiet-ke.md) (đóng góp) --> |
| BL-16 | Giải thích quyền, hạn mức theo người, uỷ quyền theo giờ, quyền lúc ký, trên HT12 | L1-02, L1-04, L1-05 | UAT28, UAT29, UAT31, UAT32 | ✅ <!-- [2026-12-27 01:44 PM Johnny Chu - Chu Hoàng Anh] BL-16 — xong (lane 1 làm thay theo lệnh chủ 27/12): lát 1 API UAT28, UAT29, UAT31, UAT32 qua API thật (apps/api/test/bl-16-tham-quyen-xuat.test.ts); lát 2 màn trên phiếu và hộp Tài khoản (bl-16-thiet-ke.md §6); còn Q-09 chưa chốt --> |

## C. Khoá kỳ và BCTC tổng hợp

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-11 | Đơn vị nào khoá được kỳ, đơn vị nào còn vướng | BL-02, BL-08 | UAT56 | ✅ <!-- [2026-12-22 08:26 AM kiennt] BL-11 — xong: #2395 (UAT56 đạt) (đóng góp) --> |
| BL-12 | Bảng loại trừ ngoài sổ, kiểm, duyệt, trả lại, số lần lập | BL-02, BL-11 | UAT57, UAT58, UAT59, UAT60, UAT61, UAT62 | ✅ <!-- [2026-12-22 09:04 AM kiennt] BL-12 — xong: #2402 (UAT57, UAT58, UAT59, UAT60, UAT61, UAT62 đạt) (đóng góp) --> |

## D. Trạng thái dữ liệu và nhật ký

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-08 | Độ đủ dữ liệu của từng cửa hàng | — | UAT21 | ✅ <!-- [2026-12-21 06:30 PM kiennt] BL-08 — xong: feat/bl-08-do-du-du-lieu đã vào dev (UAT21 đạt) (đóng góp) --> <!-- [2026-12-26 08:30 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — lane 1 làm thay theo lệnh chủ 26/12: thêm chi tiết ca × hình thức thanh toán; UAT21 có test API thật (apps/api/test/bl-08-nguon-that.test.ts); mức quầy chờ Q-BL08-1 --> |
| BL-01 | Phân biệt hết việc, thiếu quyền, thiếu dữ liệu. Dùng `State` có sẵn của lõi | BL-08 | UAT34 | ✅ <!-- [2026-12-21 09:00 PM kiennt] BL-01 — xong: #2304 (UAT34 đạt) (đóng góp) --> <!-- [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] UAT23-34 — UAT34 thêm test qua API thật (apps/api/test/bl-01-uat34-nguon-that.test.ts): máy chủ không cấp quyền đọc của thanh việc khi chưa có phân công hiệu lực, nguồn chung trả 403; nguồn ca bán nêu cửa hàng chưa gửi --> |
| BL-29 | Nhật ký ghế, máy, phiếu dở gốc | L1-05, BL-24 | UAT83 | ✅ <!-- [2026-12-27 07:10 PM Johnny Chu - Chu Hoàng Anh] BL-29 — xong (lane 1 làm thay theo lệnh chủ 27/12): lõi open-silk 0.9.17 ghi máy (#1032) và ghế đang ngồi (#1034, không thu hẹp quyền) vào bằng chứng mọi việc ghi; web gửi hai header, đổi ghế gọi core.workspace.switch, Đăng xuất luôn gọi lõi; UAT83 qua API thật 8/8 (apps/api/test/bl-29-uat83-nhat-ky.test.ts), web 7/7; giới hạn ở bl-29-thiet-ke.md (phiên tự hết hạn không có dòng, ghế chính người thường chỉ ghi mã lý do) --> |

## Bàn giao BL-08 với lane 1 (26/12)

<!-- [2026-12-26 08:30 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — chủ 26/12 "làm luôn BL08 của kiên"; kiennt đã trả chỗ BL-08 ngày 21/12 -->
Chủ dự án giao lane 1 làm tiếp BL-08 ngày 26/12. Kiên không phải trả lại tệp nào, vì chỗ BL-08 đã trả từ 21/12. Phần đã làm:

- **Chi tiết ca × hình thức.** Bảng độ đủ dữ liệu (`GET /api/v1/m/pos/data-completeness`) trả thêm cho mỗi cửa hàng các ca của ngày D, kèm tiền theo từng hình thức thanh toán của ca đã chốt. Số tiền lấy từ biên bản chốt ca (`report.byPayment`). Trả thêm tổng theo hình thức của cửa hàng và của cả bảng. Tiền không bù trừ giữa các ca. Cửa hàng chưa gửi vẫn ghi "Chưa nhận" (không ghi 0).
- **UAT21 qua API thật.** Ca chạy qua đường thật: mở ca, bán tiền mặt và chia tiền (tiền mặt + chuyển khoản), rồi chốt ca bằng API máy bán. Cửa hàng im lặng 40 ngày vẫn bị nêu tên. Nhận bù một ca thì số đã gửi tăng đúng 1, doanh thu tăng đúng bằng ca đó. Trước đây UAT21 chỉ có test thuần, scoreboard ghi "mô hình".
- **Nguồn thật cho đóng ngày.** Đóng ngày chạy theo đường hội tụ: nghĩa vụ lõi `pos.close-day` kiểm ca thật, cửa hàng trưởng ký, Kernel đóng ngày. L1-C26 nay đạt: đóng ngày không khoá kỳ. L1-C21 cũng đạt: thừa 200.000 ở ca này, thiếu 200.000 ở ca kia là hai phát hiện riêng.
- **Màn độ đủ dữ liệu** (`DoDuDuLieu.tsx`, ở BH15) hiện tiền theo hình thức của cả bảng, từng cửa hàng và từng ca (tối đa 5 ca, còn lại ghi "… và n ca khác"). Lane 1 lấy tạm tệp theo lệnh chủ 26/12. <!-- [2026-12-26 10:00 PM Johnny Chu - Chu Hoàng Anh] DODU-HINH-THUC --> Ai làm màn này thì lấy `stores[].byPayment` của API.

Câu đã chốt: <!-- [2026-12-26 09:20 PM Johnny Chu - Chu Hoàng Anh] BL-08-C19 — chủ 26/12 "ok, giữ quầy và làm tiếp" -->

- **Q-BL08-1: Một cửa hàng có nhiều quầy cùng mở ca không?** **Đã chốt 26/12: (a)**, quầy = ca, không thêm bảng hay migration. L1-C19 đạt theo ca: 99 ca khớp, ca thứ 100 còn mở thì nguồn ca "chưa đủ" 99/100, phần đã nhận không có chênh, không ký được và lý do nêu đúng ca còn thiếu. Hiện nay POS chỉ cho mỗi chi nhánh một ca đang mở (NT-BH-007 Q3: "một ca chung / chi nhánh"). Vì vậy mức quầy hiện bằng mức cửa hàng, và hai quầy trong L1-C19 / L1-C21 được thử thành hai ca nối nhau.
  - **(a) Giữ như hiện tại (đề xuất).** Một ca chung mỗi chi nhánh; quầy = ca. Không thêm bảng, không thêm migration. L1-C19 viết theo ca.
  - **(b) Thêm quầy.** Mỗi quầy một ca riêng, nhiều ca cùng mở. Cần migration `mod_pos.shifts` thêm cột quầy, bỏ chỉ mục "một ca mở mỗi chi nhánh", màn mở ca chọn quầy, và đổi phép kiểm của nghĩa vụ. Chủ phải chốt lại NT-BH-007 Q3.

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L4-C01 | Người lập phiếu chuyển kho không tự duyệt xuất được <!-- [2026-12-24 05:35 PM kiennt] BL-04 — test đã mang mã ca: lấy kết quả từ test, thay nguồn PHASE-028 · BL-H4 (đóng góp) --> | test |
