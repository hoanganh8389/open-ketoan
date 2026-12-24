# NT-NS-018 · Nối chấm công trên POS vào bảng công nhân sự
<!-- [2026-12-24 08:38 AM khanhtd] NGHIEM-THU — tạo phiếu từ chỉ đạo 24/12/2026: chấm công POS sang open-ketoan, xem gần thời gian thực, tài khoản WordPress là gốc, open-ketoan là gốc của bảng công (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) · cầu nối `open-ketoan-bridge` · plugin chấm công `tgs_time_attendance` |
| Màn hình | NSU06 Bảng công: thẻ mới *Chấm công từ POS* (tự làm mới 30 giây, ghép hồ sơ), nút *Lấy công từ POS* · NSU02 Hồ sơ (chọn tài khoản WordPress) |
| Bộ phận yêu cầu | Chủ đơn vị / nhân sự |
| Ngày tạo | 24/12/2026 |
| Trạng thái | Nháp — chờ kế toán trả lời Q-CC-1…Q-CC-4 (mục 6) và chủ dự án duyệt thiết kế (PHASE-044 · 00 §9) |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Nhân viên chấm vào / ra ca trên máy bán (POS). Nhân sự và kế toán thấy lượt chấm ngay trong open-ketoan, không chờ cuối tháng gửi Excel, và bảng công tháng lấy từ lượt chấm thay vì gõ tay.

## 2. Hiện trạng

- Plugin `tgs_time_attendance` (repo WizardTDK/tgs_time_attendance) ghi lượt chấm theo **tài khoản WordPress** × ca × ngày, mỗi site cửa hàng một bộ bảng (`tgs_cc_records`). Có chốt tháng. Plugin chưa phát sự kiện ra ngoài.
- open-ketoan có bảng công NSU06 theo chi nhánh × kỳ; ngày công có nguồn `auto` (lịch), `manual` (người chấm sửa), `request` (đơn đã duyệt). Nhập Excel ngày công đã có (`nhan-su.nhap.ngay-cong`).
- Cầu nối đã có: khoá API, ánh xạ site → mã chi nhánh, hàng đợi gửi có thử lại, đăng nhập ERP bằng vé WordPress (`users.external_sub = wp:<ID>`, chuẩn `bizcity_identity@1`).

## 3. Quy tắc (người chỉ đạo chốt 24/12/2026)

1. **Tài khoản WordPress là gốc tài khoản** (đúng `bizcity_identity@1`). Lượt chấm mang `wp:<ID>`; open-ketoan ghép sang hồ sơ có danh tính WordPress đó (`employees.wp_sub`); lần đầu tự ghép khi email tài khoản WordPress trùng email đăng nhập của hồ sơ. Chưa ghép được thì lượt vẫn lưu, hiện "Chưa ghép" để nhân sự chọn hồ sơ một lần.
2. **Xem gần thời gian thực:** mỗi lần chấm vào / ra, sửa, xoá công trên POS thì cầu nối gửi ngay. Kế toán tắt hoặc mất mạng thì POS vẫn chấm, cầu nối gửi bù khi nối lại.
3. **open-ketoan là gốc của bảng công:** *Lấy công từ POS* chỉ điền ngày đang ở nguồn `auto`. Ngày kế toán đã sửa (`manual`) hoặc đơn đã duyệt (`request`) giữ nguyên. Bảng công đã chốt không nhận.
4. **Tạo tài khoản WordPress ngay ở hồ sơ** (chốt 24/12/2026): người có quyền phân quyền bấm *Lưu* thì open-ketoan sinh mật khẩu tạm, hiện một lần để chép gửi nhân viên qua Zalo; cầu nối tạo tài khoản WordPress ở site các cửa hàng nơi làm việc. **Đăng nhập lần đầu bắt buộc đổi mật khẩu.** Chi tiết: PHASE-044 · 00 §9.4b.

## 4. Không được sai

- Một lượt chấm gửi nhiều lần (thử lại, gửi bù) chỉ lưu một lần; lượt sửa trên POS thay bản cũ, không cộng thêm.
- Lượt của cửa hàng A không vào bảng công của cửa hàng B. Chi nhánh xác định như chứng từ POS đang làm, không tin chi nhánh trong thân yêu cầu.
- Không có lượt chấm nào tự sửa ngày `manual` / `request` hay bảng công đã chốt.
- Lượt chấm không tạo bút toán; tiền chỉ ra khi bảng lương duyệt như hiện nay.

## 5. Tình huống nghiệm thu (dự kiến)

| # | Tình huống | Kết quả |
|---|---|---|
| 1 | NV chấm vào 07:02 ca sáng trên POS | Màn *Chấm công POS* có dòng mới trong vòng một lần làm mới |
| 2 | Cầu nối gửi lại cùng lượt 3 lần | Một dòng |
| 3 | Quản lý sửa giờ ra trên POS | Dòng cũ đổi giờ, có lịch sử |
| 4 | Tài khoản WP chưa vào ERP lần nào | Dòng "Chưa ghép"; nhân sự chọn hồ sơ → các lượt sau tự ghép |
| 5 | *Lấy công từ POS* khi ngày 05 đã sửa tay | Ngày 05 giữ nguyên, báo số ngày bỏ qua |
| 6 | *Lấy công từ POS* khi bảng công đã chốt | Chặn, nhắc mở lại ở NSU06 |
| 7 | Hai ca trong một ngày (sáng + chiều) | Một ngày công theo Q-CC-2 |
| 8 | Tắt open-ketoan, chấm 5 lượt, bật lại | Cả 5 lượt sang sau khi nối lại |
| 9 | Chủ đơn vị lưu hồ sơ có email, chức vụ bán hàng, cửa hàng A | Mật khẩu tạm hiện một lần; cầu nối tạo tài khoản WordPress ở site A, hồ sơ gắn `wp:<ID>` |
| 10 | Nhân viên đăng nhập POS lần đầu bằng mật khẩu tạm | Bắt buộc sang màn đổi mật khẩu, chưa đổi chưa bán / chấm công được |
| 11 | Mở lại hồ sơ sau khi đã cấp | Không còn xem được mật khẩu tạm; chỉ có *Đặt lại mật khẩu* |
| 12 | Cầu nối báo xong tạo tài khoản | Bản băm mật khẩu tạm bị xoá khỏi CSDL; báo lặp không đổi gì |
| 13 | Khoá tài khoản POS | Cầu nối bỏ vai trò trên mọi site của đơn vị, chặn đăng nhập; tài khoản và mã giữ nguyên |
| 14 | Đơn vị chưa chọn WordPress ở NSU09 | Không gửi được yêu cầu tài khoản POS (NS_TKWP_OFF) |
| 15 | Hồ sơ chỉ có tài khoản POS nghỉ việc / ngừng dùng | Hồ sơ vào "chờ khoá", hiện ở Việc cần làm; bấm *Thu hồi quyền và khoá tài khoản* gửi khoá POS; cầu nối báo xong thì hồ sơ *Đã khoá*, mã nhân viên và `wp:<ID>` giữ nguyên |

Test tự động (CSDL test, LOCAL_ONLY): tình huống 2, 4, 5, 6 ở `apps/api/test/nhan-su-cham-cong-pos.test.ts`; 9, 11, 12, 13, 14, 15 ở `apps/api/test/nhan-su-tai-khoan-wp.test.ts`; cách đổi lượt chấm ra ký hiệu công ở `modules/nhan-su/test/cham-cong-pos.test.ts`. Tình huống 1, 3, 8, 10 thử tay trên bản cài máy dev.

## 6. Chưa chốt (kế toán trả lời)

| Mã | Câu hỏi | Đề xuất |
|---|---|---|
| Q-CC-1 | POS "Nghỉ có phép" đổi ra ký hiệu nào: P (phép năm) hay R (việc riêng có lương)? | P; nghỉ việc riêng có lương làm bằng đơn ở NSU06 |
| Q-CC-2 | Một ngày nhiều ca: cộng số công các ca (trần 1), hay ngày có ca đủ công là X? | Cộng số công, ≥ 1 → X, 0,5 → X/2, phần trên 1 thành giờ làm thêm theo `overtime_minutes` |
| Q-CC-3 | "Chấm công thiếu" (có vào, không có ra) và "Vắng" (có lịch, không chấm) đổi ra gì? | Thiếu: không điền, để trong danh sách cần xem; Vắng: V |
| Q-CC-4 | NV chấm ở POS của cửa hàng khác (đi hỗ trợ) | Ngày đó ở cửa hàng gốc là HT, giờ hỗ trợ ghi theo lượt chấm |

## 7. Chưa làm / giới hạn

- *Lấy công từ POS* đang chạy theo cột "Đề xuất" của mục 6. Kế toán trả lời khác thì sửa `modules/nhan-su/api/domain/cham-cong-pos.ts` và test kèm theo.

- Doanh số theo nhân viên từ POS (lương năng suất cá nhân) không thuộc phiếu này.
- Màn xem làm mới định kỳ; không hứa đẩy tức thời từng giây.
