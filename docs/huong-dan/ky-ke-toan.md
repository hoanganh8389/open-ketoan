# Đóng / mở kỳ kế toán (ACC2)

Màn có bốn tab: **Đóng / mở kỳ** (khối đơn vị nào khoá được kỳ và lưới khoá), **Danh sách kỳ**, **Nhật ký khoá / mở**, **Khoá theo ngày**.

## Kỳ

Kỳ kế toán là tháng dương lịch, không vắt qua năm. Kỳ **tự tạo** khi có chứng từ đầu tiên rơi vào tháng đó.

Tab **Danh sách kỳ**, nút **Khai kỳ năm …** tạo trước đủ 12 kỳ của năm đang xem (kỳ đã có thì giữ nguyên).

**Chứng từ ngày tương lai:** phiếu thu, chi, thu tiền gửi, chi tiền gửi, phiếu kế toán, số dư đầu kỳ **không được** có ngày sau cuối tháng hiện tại, trừ khi kỳ của tháng đó đã được khai. Muốn lập trước chứng từ cho tháng sau, khai kỳ trước.

## Đơn vị nào khoá được kỳ
<!-- [2026-12-22 11:45 AM kiennt] BL-11 — sẵn sàng khoá kỳ theo đơn vị (UAT56) (đóng góp) -->

Đầu tab **Đóng / mở kỳ** có khối **Đơn vị nào khoá được kỳ**. Mỗi đơn vị một dòng, trạng thái **Khoá được**, **Bị chặn** hoặc **Đã khoá**. Khoá theo từng đơn vị, không phải đợi cả chuỗi xong.

| Việc | Loại | Bấm **Xử lý** để tới |
|---|---|---|
| Ca chưa gửi (ngày nào trong kỳ cửa hàng chưa chốt ca) | Chặn | Ca bán |
| Hàng nhận nội bộ chưa có giá (phiếu chuyển kho nhận vào đơn vị, chưa có giá vốn) | Chặn | Bảng kê chuyển kho |
| Cặp nội bộ lệch thật (với đơn vị nào, bao nhiêu chứng từ, bao nhiêu tiền) | Chặn | Trung tâm kiểm soát nội bộ, thẻ cặp đơn vị |
| Chưa khai đơn vị công nợ mà có số nội bộ | Chặn | Sơ đồ tổ chức |
| Chưa tính giá vốn (có bán hàng trong kỳ) | Chặn | Tính giá vốn |
| Chưa kết chuyển lãi lỗ (có doanh thu, chi phí trong kỳ) | Chặn | Kết chuyển |
| Hàng đi đường, tiền đang chuyển còn số dư | Cảnh báo | |
| Mới ghi một phía; bên kia chưa khoá | Cảnh báo | |

- Mục **chưa có nguồn** ghi rõ là chưa có, không coi là đã đủ: hồ sơ ngoại lệ (chưa làm), ca bán khi không đọc được nguồn bán lẻ.
- Khối mở sẵn ở lọc **Bị chặn** khi còn đơn vị bị chặn. Có ô tìm theo mã, tên đơn vị.
- Nút **Khoá** của dòng khoá mọi loại chứng từ của đơn vị trong kỳ. Nút tắt khi: đơn vị đã khoá, còn việc chặn, người dùng không có quyền khoá kỳ (chỉ kế toán trưởng), hoặc còn cảnh báo kiểm chuẩn chưa ghi lý do. Di chuột lên nút để xem lý do.
- Lúc bấm Khoá, máy chủ tính lại việc chặn của đúng đơn vị đó. Còn việc chặn thì từ chối và nêu từng việc. Sổ có lỗi toàn vẹn thì hiện hộp chấp nhận như ở lưới.
- Lưới khoá bên dưới vẫn khoá được từng ô như trước và **không** xét các việc chặn trên.

**Cho người phát triển:** `GET /api/v1/reports/period-readiness?year&month[&branchCodes]` (quyền `ledger:read`) và `POST /api/v1/periods/unit-locks { year, month, branchCode, acceptDiagnostics? }` (quyền `periods:lock`; còn việc chặn trả 409 kèm `details.blockers`; không còn thì chạy action `core.period.lock` của lõi với `docType: '*'`). Mã ở `apps/api/src/phan-he/ke-toan/reports/san-sang-khoa-ky.ts`.

## Đóng / mở kỳ (lưới khoá)

Chọn **năm, tháng**. Lưới có mỗi hàng một chi nhánh, mỗi cột một loại chứng từ (chia nhóm Bán hàng; Mua hàng, kho; Tiền; Kế toán). Ô có dấu tick là đã khoá.

| Thao tác | Cách làm |
|---|---|
| Khoá / mở một ô | Tick / bỏ tick ô |
| Khoá / mở cả một chi nhánh | Bấm tên chi nhánh |
| Khoá / mở cả một loại chứng từ | Bấm tên cột (áp cho các chi nhánh đang hiện) |
| Đóng kỳ | Bấm **Đóng kỳ**: tick mọi ô của các chi nhánh đang hiện |
| Lưu | Bấm **Ghi** (nút ghi rõ số ô thay đổi; ô đổi tô vàng). **Bỏ thay đổi** để trở lại như cũ |

- Ô **Tìm chi nhánh** lọc bớt hàng; Đóng kỳ và bấm tên cột chỉ áp cho các hàng đang hiện.
- Có ô **mở khoá** thì phải ghi **lý do**; lý do lưu ở nhật ký.
- Chi nhánh đã khoá đủ mọi loại chứng từ hiện nhãn **Đã đóng**.

### Bảng kiểm trước khi khoá

Phía trên lưới hiện các việc chưa xong của tháng đang chọn (chỉ hiện mục có số khác 0), mỗi mục có liên kết **Xem**:

- chứng từ nhận lỗi, chưa ghi sổ;
- chứng từ lệch với bút toán; số dư lưu sẵn lệch với sổ cái;
- phiếu trả lại không nối được phiếu gốc;
- yêu cầu thanh toán chờ duyệt hoặc chưa chi;
- chi nhánh có bán hàng nhưng chưa tính giá vốn;
- chi nhánh có phát sinh nhưng chưa kết chuyển lãi lỗ;
- chi nhánh có kết chuyển đã lỗi thời (số liệu hoặc bút toán kết chuyển mẫu đổi sau khi kết chuyển);
- chi nhánh đã kết chuyển mà doanh thu, chi phí, 911 còn số dư cuối kỳ.

Bảng kiểm chỉ nhắc, không chặn việc khoá.

### Khoá chung

Tab **Danh sách kỳ**, nút **Khoá chung**: khoá một lần cho **mọi chi nhánh** và/hoặc **mọi loại chứng từ** (áp cả chi nhánh mở sau này). Ô thuộc khoá chung hiện tick xám ở lưới, không bỏ được ở lưới; mở ở tab Danh sách kỳ (bắt buộc lý do).

### Khi kỳ đã khoá

- chứng từ gửi sang có ngày trong kỳ → trạng thái **Lỗi** "Kỳ kế toán đã được khóa…";
- không lập, sửa, huỷ được phiếu của kỳ; sửa ngày một phiếu từ kỳ đã khoá sang kỳ mở (hoặc ngược lại) cũng bị chặn — phần mềm xét cả **ngày cũ và ngày mới** của phiếu;
- không kết chuyển, không tính lại giá vốn được nếu loại chứng từ Kết chuyển / Giá vốn hàng xuất đã khoá.

Khoá áp cho mọi người, kể cả chủ đơn vị. Cần quyền khoá sổ (chủ đơn vị, kế toán trưởng) mới khoá / mở được.

## Nhật ký khoá / mở

Tab **Nhật ký khoá / mở** liệt kê theo tháng: lúc nào, ai, khoá hay mở, chi nhánh, loại chứng từ, lý do.

## Khoá theo ngày

Ngoài khoá kỳ, chủ đơn vị / kế toán trưởng đặt thêm các luật sau (chỉ chặn **kế toán viên**; chủ đơn vị, kế toán trưởng và chứng từ gửi sang qua khoá API không bị chặn):

| Luật | Tác dụng |
|---|---|
| Khoá dữ liệu đến ngày | Chứng từ có ngày đến hết ngày này thì không lập, sửa, huỷ được |
| Chỉ sửa chứng từ trong N ngày | Chỉ lập, sửa, huỷ chứng từ có ngày trong N ngày gần nhất (0 = không giới hạn) |
| Chỉ lập phiếu ngày hôm nay | Không lập, sửa phiếu ngày quá khứ hay tương lai |
| Kế toán viên không được huỷ phiếu | Vẫn sửa được; huỷ cần kế toán trưởng |

Khi sửa phiếu, phần mềm xét cả ngày cũ lẫn ngày mới. Phiếu bị chặn thì mở ra chỉ xem được, kèm dòng báo lý do.

## Số dư đầu kỳ các tháng

Số dư đầu kỳ của mỗi tháng = số dư cuối kỳ tháng trước, phần mềm **tự tính liên tục** từ sổ cái. Không có bước "kết chuyển số dư sang kỳ sau"; sửa chứng từ tháng trước thì số đầu kỳ các tháng sau tự đúng. Số dư đầu kỳ chỉ nhập **một lần** khi bắt đầu dùng phần mềm (ACC15).

## Trình tự cuối tháng

1. Kiểm tra mọi chứng từ của kỳ đã ghi sổ (Định khoản tự động ACC14, không còn chứng từ lỗi).
2. Lập các phiếu kế toán trích trước, phân bổ, khấu hao.
3. Tính giá vốn (ACC49).
4. **Kết chuyển lãi/lỗ (ACC6)** từng chi nhánh, lần lượt từng tháng (tháng trước chưa kết chuyển thì không kết chuyển được tháng sau).
5. Xem báo cáo, đối chiếu.
6. Mở ACC2, xem bảng kiểm, **Đóng kỳ** rồi **Ghi**.

## Căn cứ pháp lý

Luật Kế toán 88/2015/QH13, Điều 26 (khoá sổ) và Điều 27 (sửa sai sót sau khi khoá sổ). Xem thêm màn **Căn cứ pháp lý** (TI11), trang *Sổ kế toán: ghi, khoá, sửa, lưu trữ*.
