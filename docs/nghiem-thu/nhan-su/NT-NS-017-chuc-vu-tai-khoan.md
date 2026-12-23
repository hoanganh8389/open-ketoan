# NT-NS-017 · Chức vụ, nơi làm việc theo cấp đơn vị, tài khoản đăng nhập từ hồ sơ nhân viên
<!-- [2026-12-22 10:32 AM khanhtd] NGHIEM-THU — tạo phiếu từ chỉ đạo 22/12/2026: chức vụ gắn quyền, nơi làm việc theo cây đơn vị, HR lập tài khoản nháp ở hồ sơ (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU02 Hồ sơ nhân viên (khối *Chức vụ và tài khoản*) · NSU09 Cài đặt (khối *Chức vụ*) · HT01 Người dùng, HT12 Vai trò (của lõi, chỉ dùng lại) |
| Bộ phận yêu cầu | Chủ đơn vị / nhân sự |
| Ngày tạo | 22/12/2026 |
| Trạng thái | Đã chốt 22/12/2026 (người chỉ đạo trả lời 4 câu hỏi; bổ sung cùng ngày: nghỉ việc thu hồi quyền, khoá tài khoản) |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Hồ sơ nhân viên gắn chặt với quyền trên phần mềm: chọn chức vụ và nơi làm việc ở hồ sơ là đủ để người đó có đúng quyền tại đúng cửa hàng / vùng. Đây là nền cho workspace riêng theo chức vụ sau này.

## 2. Hiện trạng

- Lõi đã có vai trò riêng của đơn vị loại **vị trí công việc** (`kind = job`), dựa trên một vai hệ thống, thêm quyền Cho / Cấm; gán vai theo phạm vi chi nhánh / kho / nút cơ cấu (cả cây con); chặn cấp quyền vượt quyền người cấp; xác nhận mật khẩu khi cấp.
- Lõi tạo người dùng không cần mật khẩu: trả mật khẩu tạm một lần, đổi ở lần đăng nhập đầu.
- Cơ cấu tổ chức (cây đơn vị) có **tên cấp** tự đặt cho từng đơn vị (Công ty, Miền, Vùng, Cửa hàng…).
- Hồ sơ nhân viên chỉ có một ô chi nhánh, không nối với người dùng hay vai trò.

## 3. Quy tắc

1. **Chức vụ = vai trò loại vị trí công việc** của màn phân quyền. Không lập chức vụ tay: NSU09 bấm **Đồng bộ từ vai trò** để lấy danh sách; tên đổi theo vai; vai bị bỏ thì chức vụ đánh dấu *vai ngừng dùng*, hồ sơ đang gắn giữ nguyên.
2. **Mỗi người một chức vụ.** Chức vụ cao đã gồm quyền của chức vụ dưới (khai ở màn phân quyền).
3. Mỗi chức vụ khai **cấp đơn vị** (chọn trong các tên cấp đang có ở Cơ cấu, hoặc *Mọi cấp*) và **cách chọn**: *một đơn vị* · *nhiều đơn vị* · *một đơn vị gồm cả cây con*. Ví dụ: Bán hàng → Cửa hàng, một; Leader → Cửa hàng, nhiều; Giám đốc vùng → Vùng, cả cây con.
4. Ô **Nơi làm việc** ở hồ sơ chỉ cho chọn đơn vị đúng cấp, đang dùng, có ô tìm và đường dẫn cây. Đơn vị đã ngừng dùng mà hồ sơ đang ghi thì giữ được.
5. HR nhập **email đăng nhập** ở hồ sơ → tài khoản ở trạng thái **Chờ cấp** (nháp), chưa có người dùng ở HT01.
6. Chỉ người có **quyền phân quyền** (`users:write`) mới cấp: khi bấm Lưu, phần mềm tạo người dùng (vai chính `staff`), rồi gán vai của chức vụ tại từng nơi làm việc (chi nhánh; cả cây con → nút cơ cấu). Mật khẩu tạm tự sinh, hiện một lần có nút **Chép**. Lõi chặn vai có quyền vượt quyền người cấp.
7. Đổi chức vụ / nơi làm việc → tài khoản về **Chờ cấp**; người có quyền lưu lại thì thu hồi các lần gán mà hồ sơ đã tạo, gán lại theo chức vụ mới. Lần gán người khác tạo tay ở HT12 không bị đụng.
8. Hồ sơ đã có tài khoản: email đổi ở HT01, không đổi ở hồ sơ. Một người dùng chỉ gắn một hồ sơ; một email chỉ dùng cho một hồ sơ.
9. **Nghỉ việc thì thu hồi quyền và khoá tài khoản** (chốt 22/12/2026). Duyệt hồ sơ nghỉ việc → tài khoản **Chờ thu hồi, khoá** từ ngày sau ngày làm việc cuối; ngừng dùng hồ sơ → từ hôm nay. Người có quyền phân quyền bấm **Thu hồi quyền và khoá tài khoản** ở hồ sơ: thu hồi mọi lần gán vai đang hiệu lực (cả lần gán tay ở HT12), khoá người dùng (lõi đăng xuất ngay). Tới ngày phải khoá mà chưa khoá → hiện ở **Việc cần làm** (NSU02) của người có quyền phân quyền.
10. **Mã nhân viên và người dùng giữ để truy vết**: không xoá hồ sơ, không đổi mã, không gỡ người dùng khỏi hồ sơ khi khoá. Hồ sơ chưa có người dùng thì bỏ email nháp khỏi hàng chờ cấp.
11. Hồ sơ đang chờ khoá / đã khoá: không đổi chức vụ, nơi làm việc, email, không cấp vai (`NS_TK_LEAVING`). **Dùng lại** hồ sơ → Chờ cấp; người có quyền lưu thì mở khoá đúng người dùng cũ rồi gán vai theo chức vụ hiện tại.

## 4. Không được sai

- Người không có quyền phân quyền không tạo được người dùng, không gán được vai, không ghi được kết quả cấp vào hồ sơ (máy chủ 403).
- Trạng thái **Đã cấp** chỉ khi vai và nơi làm việc đã gán khớp đúng hồ sơ.
- Người đã nghỉ việc không được cấp thêm vai; mã nhân viên và người dùng đã gắn không mất.
- Không cấp quyền ngoài nơi làm việc đã chọn.

## 5. Tình huống nghiệm thu

| # | Tình huống | Kết quả |
|---|---|---|
| 1 | Bán hàng chọn hai cửa hàng | Chặn `NS_CV_SCOPE_ONE` |
| 2 | Bán hàng chọn một vùng | Chặn `NS_CV_SCOPE_LEVEL` (ở màn) |
| 3 | Leader chọn hai cửa hàng | Lưu được |
| 4 | Kế toán (không `users:write`) lưu hồ sơ có email | Chờ cấp; gọi cấp → 403 |
| 5 | Chủ đơn vị lưu lại | Tạo người dùng, gán vai tại cửa hàng, Đã cấp, mật khẩu tạm hiện một lần |
| 6 | Đổi cửa hàng sau khi đã cấp | Về Chờ cấp; lưu bởi người có quyền → thu hồi lần gán cũ, gán mới |
| 7 | Email trùng hồ sơ khác / đổi email khi đã có tài khoản | Chặn `NS_TK_EMAIL_TAKEN` / `NS_TK_EMAIL_FIXED` |
| 8 | Duyệt nghỉ việc, ngày làm việc cuối 15/12 | Chờ thu hồi, khoá từ 16/12; hiện ở Việc cần làm của người có `users:write`, không hiện với kế toán |
| 9 | Đổi chức vụ / ghi cấp vai khi đang chờ khoá | Chặn `NS_TK_LEAVING` |
| 10 | Chủ đơn vị bấm Thu hồi quyền và khoá tài khoản | Không còn lần gán vai nào hiệu lực, người dùng bị khoá; hồ sơ Đã khoá, mã và người dùng giữ nguyên; bấm lại → 409 |
| 11 | Ngừng dùng hồ sơ chỉ có email nháp | Không tài khoản |
| 12 | Dùng lại hồ sơ đã khoá | Chờ cấp; lưu bởi người có quyền → mở khoá người dùng cũ, hết dấu khoá |

Test: `apps/api/test/nhan-su-chuc-vu.test.ts`, `modules/nhan-su/test/chuc-vu.test.ts`.

## 6. Chưa làm / giới hạn

- Máy chủ module chưa kiểm được **cấp** đơn vị (bảng đọc chi nhánh của module chưa có tên cấp): kiểm cấp ở màn và hàm thuần. Đề xuất lõi thêm tên cấp vào bảng đọc.
- Ô nơi làm việc là danh sách chọn có tìm, nhóm theo đường dẫn cây; bộ chọn cây `ChonDonViCay` của app chưa có ở `@ketoan/ui-kit` (cần giữ chỗ + chốt thiết kế phần UI chung).
- Khoá tài khoản cần người có quyền phân quyền bấm một nút: máy chủ module không gọi được lệnh khoá người dùng của lõi (lõi chưa có cổng cho module). Đề xuất lõi: cổng gán / thu hồi vai, khoá người dùng cho module, để khoá chạy tự động khi duyệt nghỉ việc.
- Workspace riêng theo chức vụ: việc sau.
