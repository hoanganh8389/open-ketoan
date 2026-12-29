<!-- [2026-12-20 04:37 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — bộ mockup, nghiệp vụ, hiện trạng không gian làm việc -->
<!-- [2026-12-20 07:00 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chủ dự án duyệt mockup sáu màn, chốt Q-11, Q-12, Q-13 -->

# Không gian làm việc: ghế, thẻ, phiếu làm dở và bàn giao

Ngày 20/12/2026 · Phiên bản 0.2 · **Chủ dự án đã duyệt mockup 6 màn ngày 20/12/2026; chưa nghiệm thu trên phần mềm thật** · Dữ liệu trong tài liệu là dữ liệu giả lập

> Yêu cầu: bổ sung mockup, nghiệp vụ và tài liệu cho không gian làm việc (workspace), nối tiếp bộ 12 màn vận hành chuỗi đã duyệt ngày 20/12/2026.

## 1. Tổng quan nghiệp vụ

Không gian làm việc là phần bao quanh mọi màn: người dùng đang làm với tư cách nào, đang mở gì, đang nhập dở gì, và để lại gì khi rời máy. Bộ này trả lời bốn câu hỏi cho mọi vai, từ thu ngân tới kế toán trưởng:

1. Tôi đang ngồi **ghế** nào? Ghế là vai trò, phạm vi và thời hạn, ví dụ "Thủ kho, kho 106, đến hết 19/12".
2. Việc gì phải làm trước, số của nơi tôi phụ trách đã đủ chưa?
3. Phiếu tôi nhập dở ở đâu, còn ghi được không?
4. Tôi về thì ai làm tiếp, và người ngồi vào máy sau tôi thấy gì?

**Hai lỗi của phần mềm hiện tại nên sửa trước**, không cần chờ thiết kế còn lại. Cả hai đã đo trên mã thật:

1. **Phiếu dở của người trước hiện ra cho người sau dùng chung máy** (BL-20). Đăng xuất không xoá phiếu dở. Người đăng nhập sau thấy tên phiếu ở thanh dưới, và nội dung phiếu vẫn nằm trong bộ nhớ trình duyệt.
2. **Mở thẻ thứ 21 thì mất phiếu đang nhập dở** (BL-21). Phần mềm tự đóng thẻ cũ nhất mà không hỏi, và xoá luôn phiếu dở trong thẻ đó.

Phần còn lại mở rộng màn có sẵn. Prototype xếp sáu màn vào một nhóm để dễ bấm thử; **đó không phải đề nghị thêm sáu mục menu**.

## 2. Hiện trạng

Đọc mã trên `main` ở commit `e92391bde`, ngày 20/12/2026. Chi tiết và bảng điểm: [hiện trạng](HIEN-TRANG.md).

| Đã có, giữ nguyên | Nguồn |
|---|---|
| Vùng nhiều thẻ, nhớ thẻ sau khi tải lại | `apps/web/src/layout/TabWorkspace.tsx` |
| Thu nhỏ phiếu đang nhập, mở lại đúng nội dung | `apps/web/src/layout/WindowDock.tsx` |
| Chọn chi nhánh làm việc; quyền trên màn đổi theo chi nhánh | `apps/web/src/components/ChiNhanhLamViec.tsx`, HT04 |
| Chi nhánh đang chọn không bao giờ đè chi nhánh của chứng từ | `apps/api/src/modules/access/quyen-chi-nhanh.ts` |
| Bộ lọc của tôi | `apps/web/src/components/khung/BoLocCuaToi.tsx` |
| Bàn làm việc kế toán và bàn làm việc mua hàng | HT08, `apps/web/src/phan-he/mua-hang/ban-lam-viec/BanLamViecMua.tsx` |

Kết quả đo trên vùng thẻ và thanh phiếu dở thật ([mã đo](bang-chung/do-phieu-do.mjs)):

| Phép đo | Kết quả | Hậu quả |
|---|---|---|
| Người A để phiếu dở, người B mở phần mềm trên cùng máy | B thấy tên phiếu của A | Lộ việc của người khác, dễ ghi nhầm thay |
| Mở đủ 20 thẻ, thẻ đầu có phiếu dở | 20 thẻ, phiếu dở còn 1 | Đúng |
| Mở thêm thẻ thứ 21 | Vẫn 20 thẻ, thẻ đầu biến mất, phiếu dở còn 0 | Mất chữ đang nhập, không có cảnh báo |

### "Workspace" đang mang ba nghĩa

Tài liệu này chỉ nói về nghĩa 2 và 3. Không dùng chung một từ cho cả ba khi viết mã hoặc hướng dẫn.

| Nghĩa | Ở đâu | Trong tài liệu này |
|---|---|---|
| 1. Workspace của một khách dùng một ứng dụng, cấp ở bước cài đặt | [CANON](../../00-CANON.md), open-setup | Ngoài phạm vi; ở đây gọi là **bộ sổ** |
| 2. Vùng làm việc nhiều thẻ của một người | `apps/web/src/layout/TabWorkspace.tsx` | W01, W02, W03, W05, W06 |
| 3. Khung cho chứng từ phức tạp (Document Workspace) | [View Framework §8.2](../../phases/PHASE-047-VIEW-FRAMEWORK/00-CHUAN-VIEW-FRAMEWORK-v0.9.md) | W04 |

## 3. Mục tiêu và phạm vi

**Mục tiêu:** người dùng luôn biết mình đang làm với tư cách nào; không mất phiếu đang nhập; không thấy phiếu dở của người khác; đổi người, đổi ca, đổi kho mà việc vẫn có người làm tiếp.

**Trong phạm vi:** sáu màn W01 tới W06, prototype bấm thử bằng dữ liệu giả lập, 21 yêu cầu và 21 ca nghiệm thu, hiện trạng và việc cần làm.

**Ngoài phạm vi:** tạo hoặc chuyển bộ sổ; thay bộ tính quyền; đổi luật ghi sổ; thay màn kết ca bán BH15; thêm trung tâm thông báo. Prototype **không phải chức năng đã triển khai**.

## 4. Bản đồ tri thức Silk

| Silk | Loại | Dùng cho màn | Quan hệ |
|---|---|---|---|
| [trust.action-authorization](../../silk/trust.action-authorization.silk.md) 0.2.0 | Trust | Cả sáu màn | Đề nghị bổ sung ca hết uỷ quyền khi đang mở màn, và ca bàn giao cho người không đủ quyền |
| [accounting.posting-traceability](../../silk/accounting.posting-traceability.silk.md) 0.3.0 | Business | W01, W04 | Dùng lại đường từ chứng từ tới bút toán |
| [inventory.stock-transfer](../../silk/inventory.stock-transfer.silk.md) 0.3.0 | Business | W04 | Dùng lại các bước của phiếu chuyển |
| [sales.pos-line-money](../../silk/sales.pos-line-money.silk.md) 0.1.1 | Business | W06 | Liên quan ca bán, không thay đổi |

Chưa Silk nào phủ **vòng đời phiếu làm dở**. Không Silk nào được đánh dấu đã kiểm chứng từ tài liệu này.

## 5. Phần còn thiếu

Mã việc nằm chung trong [backlog vận hành chuỗi](../van-hanh-chuoi/BACKLOG.md).

| Phần thiếu | Màn | Việc |
|---|---|---|
| Thẻ và phiếu dở chưa tách theo người, theo bộ sổ | W06 | BL-20 |
| Quá 20 thẻ thì mất phiếu dở | W03 | BL-21 |
| Thẻ, mục ghim, bộ lọc chỉ nằm trên một máy | W03, W05 | BL-22 |
| Không thấy mình đang ngồi ghế nào; đổi nơi làm việc không báo trước ảnh hưởng | W01, W02 | BL-23 |
| Phiếu dở không theo người sang máy khác, không biết gốc đã đổi, không giao được | W02, W03, W06 | BL-24 |
| Trang đầu giống nhau cho mọi vai | W01, W05 | BL-25 |
| Thẻ mở sẵn không xét lại quyền theo ghế | W03 | BL-26 |
| Mỗi loại chứng từ một khuôn màn; không nói đang chờ ai | W04 | BL-27 |
| Không chia sẻ được bộ lọc cho cả vai | W05 | BL-28 |
| Không tra được ai làm, với ghế nào, ở máy nào | W06 | BL-29 |

## 6. Quy trình nghiệp vụ

**Đổi ghế.** Một người có thể vừa là kế toán chi nhánh, vừa duyệt thay quản lý trong một buổi.

![Đổi ghế thì cái gì đi theo, cái gì giữ nguyên](hinh/doi-ghe.svg)

1. Hà là kế toán CN Phú Thọ và được uỷ quyền duyệt thay tới 17:00 ngày 19/12. Bàn làm việc liệt kê việc của cả hai ghế.
2. Muốn duyệt CK2600142, Hà bấm "Đổi ghế và mở". Phần mềm chuyển sang ghế duyệt thay rồi mở phiếu.
3. Sau 17:00, phần mềm tự đưa Hà về ghế kế toán chi nhánh và báo lý do. Thẻ phiếu CK2600142 còn xem được, không còn nút Duyệt.

**Phiếu làm dở và bàn giao.**

![Vòng đời một phiếu đang làm dở](hinh/vong-doi-phieu-do.svg)

1. Bình nhập dở phiếu chuyển 20 hộp ở kho 106. Ngày 20/12 Bình chuyển sang kho 109.
2. Ngày 21/12, phiếu dở còn nguyên nhưng Bình không ghi được nữa, vì ghế kho 106 đã hết hiệu lực.
3. Bình kết phiên và giao phiếu cho Dũng, thủ kho mới của kho 106. Danh sách người nhận chỉ có người làm được bước này.
4. Dũng mở máy, bấm nhận rồi làm tiếp. Bình không còn thấy phiếu đó.

## 7. Kết quả mong đợi

| Người dùng | Sau khi làm xong |
|---|---|
| Thu ngân, thủ kho | Vào máy dùng chung chỉ thấy việc của mình; phiếu nhập dở không mất |
| Cửa hàng trưởng | Đổi ca mà không phải gọi điện hỏi phiếu đang dở |
| Kế toán chi nhánh | Biết lúc nào mình đang duyệt thay và lúc nào đã hết quyền |
| Kế toán nội bộ | Dùng chung bộ lọc, mỗi người vẫn ra số theo quyền của mình |
| Kế toán trưởng | Quyết định mỗi vai mở lên thấy gì mà không vô tình cấp quyền |
| Kiểm soát nội bộ | Tra được người, ghế, máy và giờ của từng thao tác |

## 8. Mockup

Vùng khoanh đỏ có số là phần đề xuất bổ sung. Ảnh cỡ lớn của mọi trạng thái: [bản có khoanh đỏ](man-hinh-ban-ba.pdf) và [bản sạch](man-hinh-ban-sach.pdf). Mở [prototype](prototype/index.html) để bấm thử; cách tải ở [README](README.md).

<!-- sinh:man -->

### W01. Bàn làm việc

**Sửa màn có sẵn.** Xuất phát: Tổng quan (/), HT08 Bàn làm việc kế toán, Bàn làm việc Mua hàng. Mã việc hiện có: PHASE-035 · Q035-3; PHASE-032 (HT08); BL-01, BL-17.

> Là người dùng ở bất kỳ vai nào, tôi mở phần mềm và thấy ngay mình đang ngồi ghế nào, việc gì phải làm trước, số của nơi mình phụ trách và phiếu nào đang làm dở.

![Bàn làm việc: Hà giữ hai ghế: việc gom theo từng ghế, việc của ghế khác thì đổi ghế rồi mở](anh/ba/w01.png)

*Hình 1. Hà giữ hai ghế: việc gom theo từng ghế, việc của ghế khác thì đổi ghế rồi mở. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Bàn làm việc: Thủ kho: có việc và hàng đang chờ, không có khối tiền](anh/ba/w01-kho.png)

*Hình 2. Thủ kho: có việc và hàng đang chờ, không có khối tiền. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Bàn làm việc: 18:00, uỷ quyền hết giờ: tự rời ghế duyệt thay và báo cho người dùng](anh/ba/w01-het-uy-quyen.png)

*Hình 3. 18:00, uỷ quyền hết giờ: tự rời ghế duyệt thay và báo cho người dùng. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Ghế đang ngồi hiện ở mọi màn | Ghế là vai trò, phạm vi và thời hạn. Người dùng phải biết đang thao tác với tư cách nào. | FR63 |
| 2 | Việc của mọi ghế, gom theo ghế | Đếm hết việc của các ghế đang giữ để không sót; làm việc của ghế khác thì đổi ghế trước. | FR64 |
| 3 | Số của phạm vi đi cùng độ đủ | Chỉ lấy số của nơi ghế phụ trách, luôn nói còn bao nhiêu cửa hàng chưa gửi. | FR65 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Phân công vai trò (HT12); hàng việc; ledger_lines theo phạm vi; phiếu dở |
| Quyền | Mỗi khối xét quyền riêng trên máy chủ. Khối không được phép thì không có mặt, không hiện số 0 |
| Khi thiếu dữ liệu | Khối số luôn kèm số cửa hàng chưa gửi; nguồn việc chưa nhận đủ thì nói là chưa đủ |
| Ngoại lệ | Chưa có ghế hiệu lực; một người giữ nhiều ghế; ghế uỷ quyền hết giờ khi đang mở màn |
| Đường truy vết | Số trên khối mở đúng màn M01 tới M12 với cùng phạm vi và kỳ |
| API đã có | GET /quyen-chi-nhanh, /auth/me, /reports/dashboard; hàng việc của thanh mép phải |
| API còn thiếu | Việc gom theo ghế; khối theo vai; số theo cây đơn vị |
| Phụ thuộc open-silk | Vai trò theo phạm vi (Δ1), bảng việc entity_tasks (Δ4) |
| Silk | trust.action-authorization, accounting.posting-traceability |

### W02. Đổi nơi làm việc

**Sửa màn có sẵn.** Xuất phát: Nút Chi nhánh làm việc, HT04. Mã việc hiện có: PHASE-028 · 82; BL-16.

> Là người giữ nhiều vai trò hoặc được uỷ quyền, tôi đổi nơi làm việc và biết trước thẻ nào còn dùng được, phiếu dở nào vẫn thuộc nơi cũ.

![Đổi nơi làm việc: Xem trước ảnh hưởng trước khi đổi sang ghế duyệt thay](anh/ba/w02.png)

*Hình 4. Xem trước ảnh hưởng trước khi đổi sang ghế duyệt thay. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Chọn ghế, không chỉ chọn chi nhánh | Cùng một chi nhánh, một người có thể vừa là kế toán vừa duyệt thay. Chọn chi nhánh không nói được điều đó. | FR66 |
| 2 | Xem trước ảnh hưởng | Đổi ghế làm đổi quyền trên các thẻ đang mở. Cho xem trước, không để người dùng tự phát hiện. | FR67 |
| 3 | Phiếu dở giữ nguyên nơi của nó | Đổi ghế không được đổi đơn vị của phiếu đang nhập. | FR68 |

| Mục | Nội dung |
|---|---|
| Nguồn số | user_role_assignments: vai trò, phạm vi, từ ngày, đến ngày |
| Quyền | Chỉ chọn được ghế của chính mình và đang hiệu lực; máy chủ kiểm lại ở từng yêu cầu |
| Khi thiếu dữ liệu | Không đọc được phân công thì không cho đổi và nói lý do |
| Ngoại lệ | Ghế hết hạn, ghế chưa tới ngày, ghế bị thu hồi giữa phiên |
| Đường truy vết | Mỗi lần đổi ghế ghi lại người, ghế, giờ |
| API đã có | GET /quyen-chi-nhanh; đầu mục x-chi-nhanh gửi kèm yêu cầu |
| API còn thiếu | Danh sách ghế của tôi; kiểm trước ảnh hưởng của lần đổi |
| Phụ thuộc open-silk | Phân công có giờ bắt đầu, giờ hết (Δ1) |
| Silk | trust.action-authorization |

### W03. Thẻ và phiếu làm dở

**Sửa màn có sẵn.** Xuất phát: Vùng thẻ (TabWorkspace), thanh cửa sổ dưới đáy (WindowDock). Mã việc hiện có: PHASE-047 (MH-17 còn thiếu máy chủ).

> Là người làm nhiều việc cùng lúc, tôi thấy mọi thẻ và phiếu đang dở của mình ở bất kỳ máy nào, biết phiếu nào còn ghi được, phiếu nào phải xem lại.

![Thẻ và phiếu làm dở: Sau khi chuyển kho: thẻ của kho cũ bị khoá, phiếu dở chờ bàn giao](anh/ba/w03.png)

*Hình 5. Sau khi chuyển kho: thẻ của kho cũ bị khoá, phiếu dở chờ bàn giao. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Thẻ và phiếu làm dở: Chứng từ gốc đã đổi trong lúc phiếu còn dở: so sánh, không cho ghi](anh/ba/w03-doi-goc.png)

*Hình 6. Chứng từ gốc đã đổi trong lúc phiếu còn dở: so sánh, không cho ghi. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Thẻ biết mình còn quyền hay không | Mỗi lần mở lại, thẻ xét quyền theo ghế đang ngồi. Khoá thì không tải nội dung. | FR69 |
| 2 | Phiếu dở theo người, không theo máy | Đang nhập dở ở máy kho thì về máy khác vẫn thấy. Người khác ngồi vào máy thì không thấy. | FR70 |
| 3 | Chứng từ gốc đã đổi thì dừng lại | Phiếu dở nhớ trạng thái gốc lúc lưu. Khác đi thì cho so sánh rồi mới làm tiếp. | FR71 |
| 4 | Không tự đóng thẻ, không mất chữ đang nhập | Tới giới hạn 20 thẻ thì hỏi đóng thẻ nào. | FR72 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Phiếu dở lưu trên máy chủ theo người; chứng từ gốc |
| Quyền | Chỉ chủ phiếu dở và người đang được bàn giao đọc được nội dung |
| Khi thiếu dữ liệu | Mất mạng thì giữ trên máy, khoá theo người, đẩy lên khi có mạng và báo rõ |
| Ngoại lệ | Chứng từ gốc đã đổi; kỳ đã khoá; mất quyền; mở quá số thẻ |
| Đường truy vết | Phiếu dở có lịch sử lưu, bàn giao, bỏ; chứng từ ghi ra nhớ mã phiếu dở |
| API đã có | Chưa có. Thẻ và phiếu dở đang nằm trong bộ nhớ trình duyệt |
| API còn thiếu | Lưu, đọc, bàn giao, bỏ phiếu dở; so phiên bản chứng từ gốc |
| Phụ thuộc open-silk | Tuỳ chọn cá nhân core.me.meta đã có ở lõi, app chưa gắn |
| Silk | trust.action-authorization |

### W04. Khung chứng từ

**Bổ sung khung dùng chung.** Xuất phát: Phiếu Mua hàng, KHO01, Thu chi; chuẩn View Framework §8.2. Mã việc hiện có: PHASE-047 · §8.2, S047-4; BL-19.

> Là người xử lý chứng từ, tôi mở một phiếu và làm hết việc của mình ở đó: biết đang ở bước nào, ai làm tiếp, dòng hàng, bút toán, hồ sơ liên quan và trao đổi.

![Khung chứng từ: Thủ kho nhận tiếp 2 hộp, lưu dở hoặc ghi chính thức](anh/ba/w04.png)

*Hình 7. Thủ kho nhận tiếp 2 hộp, lưu dở hoặc ghi chính thức. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Khung chứng từ: Quản lý chi nhánh mở cùng phiếu: có nút Duyệt](anh/ba/w04-duyet.png)

*Hình 8. Quản lý chi nhánh mở cùng phiếu: có nút Duyệt. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Một khung cho mọi chứng từ | Đầu phiếu, bước, dòng, ngăn liên quan ở cùng một chỗ dù là chuyển kho, mua hay thu chi. | FR73 |
| 2 | Bước tiếp theo và ai làm được | Không chỉ ghi trạng thái, mà ghi đang chờ ai. | FR74 |
| 3 | Lưu dở khác ghi chính thức | Lưu dở không sinh số chứng từ, không đổi tồn, không đổi sổ. | FR75 |
| 4 | Ngăn bên phải: liên quan và trao đổi | Hồ sơ, chứng từ trước sau và lời nhắn nằm cạnh phiếu. | FR76 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Chứng từ gốc; bút toán; hồ sơ ngoại lệ; bằng chứng thẩm quyền |
| Quyền | Nút thao tác xét theo ghế đang ngồi; cột tiền theo quyền xem giá vốn |
| Khi thiếu dữ liệu | Chưa có giá thì ghi chưa có giá; chưa có bút toán thì ghi rõ |
| Ngoại lệ | Thẻ mở từ ghế khác; chứng từ ngoài phạm vi; đang có phiếu dở trên chứng từ |
| Đường truy vết | Bút toán, chứng từ trước và sau, hồ sơ mở từ ngăn bên phải; truy vết đầy đủ ở M09 |
| API đã có | GET /business-documents/detail, /business-documents/journey |
| API còn thiếu | Người làm được bước tiếp theo; trao đổi gắn chứng từ |
| Phụ thuộc open-silk | Khung hiển thị của lõi (View Framework) |
| Silk | inventory.stock-transfer, accounting.posting-traceability |

### W05. Mẫu bàn theo vai

**Bổ sung trong HT12.** Xuất phát: HT12 Phân quyền; nút Bộ lọc của tôi. Mã việc hiện có: PHASE-047 MH-17; PHASE-035 F6.

> Là kế toán trưởng, tôi quyết định mỗi vai mở phần mềm lên thấy gì, mà không vô tình cho ai thấy thứ họ không có quyền.

![Mẫu bàn theo vai: Mẫu bàn của cửa hàng trưởng, phiên bản 2](anh/ba/w05.png)

*Hình 9. Mẫu bàn của cửa hàng trưởng, phiên bản 2. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Mẫu bàn làm việc theo vai | Kế toán trưởng chọn khối và thứ tự cho từng vai. | FR77 |
| 2 | Mẫu không cấp quyền | Bật một khối không làm ai có thêm quyền. | FR78 |
| 3 | Cá nhân được ẩn, có giới hạn | Ai cũng ẩn được khối không cần, trừ hai khối bắt buộc. | FR79 |
| 4 | Bộ lọc lưu theo người và theo vai | Chia sẻ cách lọc, không chia sẻ số liệu. | FR80 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Mẫu bàn theo vai trò, có phiên bản; bộ lọc đã lưu |
| Quyền | Sửa mẫu và chia sẻ bộ lọc cho cả vai: kế toán trưởng |
| Khi thiếu dữ liệu | Vai chưa có mẫu thì dùng mẫu gốc gồm hai khối bắt buộc |
| Ngoại lệ | Vai bị bớt quyền sau khi đã lập mẫu; người giữ hai vai |
| Đường truy vết | Mỗi lần sửa mẫu là một phiên bản, ghi người và giờ |
| API đã có | Bộ lọc của tôi lưu trên trình duyệt |
| API còn thiếu | Mẫu bàn theo vai; bộ lọc dùng chung; tuỳ chọn cá nhân trên máy chủ |
| Phụ thuộc open-silk | core.me.meta (có ở lõi); core.views.shared (app chưa gắn) |
| Silk | trust.action-authorization |

### W06. Máy dùng chung, bàn giao

**Bổ sung.** Xuất phát: Nút Đăng xuất; BH15 kết ca. Mã việc hiện có: PHASE-028 · 82.

> Là cửa hàng trưởng hoặc thủ kho dùng chung một máy, tôi kết phiên và bàn giao việc dở để người sau làm tiếp, không ai thấy hay sửa nhầm việc của người khác.

![Máy dùng chung, bàn giao: Bình kết phiên ở máy kho 106 và chọn người nhận phiếu dở](anh/ba/w06.png)

*Hình 10. Bình kết phiên ở máy kho 106 và chọn người nhận phiếu dở. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Máy dùng chung, bàn giao: Dũng vào cùng máy: chỉ thấy phiếu được giao cho mình](anh/ba/w06-nguoi-sau.png)

*Hình 11. Dũng vào cùng máy: chỉ thấy phiếu được giao cho mình. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Đổi người trên cùng máy | Kết phiên thì dọn sạch thẻ, phiếu dở, bộ lọc của người trước khỏi máy. | FR81 |
| 2 | Bàn giao cho người đủ quyền | Danh sách người nhận chỉ gồm người làm được bước đó. Người nhận bấm nhận thì phiếu mới chuyển. | FR82 |
| 3 | Dấu vết người, ghế, máy | Tra được ai làm, với tư cách nào, ở máy nào. | FR83 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Phiên theo máy; phiếu dở; phân công |
| Quyền | Chỉ bàn giao cho người làm được đúng bước đó |
| Khi thiếu dữ liệu | Không có ai đủ quyền thì giữ lại cho chủ phiếu và nói rõ |
| Ngoại lệ | Quên kết phiên; nghỉ đột xuất; người nhận từ chối |
| Đường truy vết | Người, ghế, máy, giờ, phiếu dở gốc của từng thao tác |
| API đã có | POST /auth/logout; kết ca bán ở BH15 |
| API còn thiếu | Phiên theo máy, bàn giao phiếu dở, khoá màn |
| Phụ thuộc open-silk | Bằng chứng thẩm quyền (Δ3) |
| Silk | trust.action-authorization, sales.pos-line-money |

<!-- /sinh:man -->

## 9. Quy tắc nghiệp vụ

Đánh số tiếp theo R01–R12 của tài liệu vận hành chuỗi.

| Mã | Quy tắc | Trạng thái |
|---|---|---|
| R13 | Mọi thao tác ghi làm với đúng một ghế. Việc thì đếm ở mọi ghế đang giữ | Đã chốt (Q-11) |
| R14 | Đổi ghế không đổi đơn vị, kho, kỳ của phiếu đang dở | Đề xuất |
| R15 | Ghế hết hạn hoặc bị thu hồi thì rời ngay và nói lý do. Không chờ người dùng tải lại trang | Đề xuất |
| R16 | Phiếu dở thuộc về người, không thuộc về máy | Đề xuất |
| R17 | Phiếu dở không phải chứng từ: không có số chứng từ, không đổi tồn, không đổi sổ | Đề xuất, theo bốn câu không thương lượng |
| R18 | Chứng từ gốc khác lúc lưu dở thì không được ghi cho tới khi người dùng xem chỗ khác | Đề xuất |
| R19 | Phần mềm không tự đóng thẻ đang có phiếu dở | Đề xuất |
| R20 | Chỉ giao phiếu dở cho người làm được đúng bước đó. Người nhận phải bấm nhận | Đề xuất |
| R21 | Mẫu bàn và bộ lọc dùng chung không cấp thêm quyền | Đề xuất |
| R22 | Kết phiên thì dọn thẻ, phiếu dở, bộ lọc của người đó khỏi máy | Đề xuất |

## 10. Ví dụ số

Số trên Bàn làm việc phải bằng số của màn gốc. Các phép so dưới đây chạy tự động: [kết quả kiểm](bang-chung/ket-qua-kiem.md).

| Tình huống | Phép tính | Kết quả |
|---|---|---:|
| Hàng đi đường của CN Phú Thọ trên bàn của quản lý | (5 + 2) × 100.000 | 700.000 |
| Bốn số trên bàn của quản lý so với M01 lọc CN Phú Thọ | Cùng kỳ 12, cùng phạm vi | Chênh 0 |
| Lan lưu dở nhận 2 hộp | Số chờ nhận 2, chưa ghi | Vẫn 2 |
| Lan ghi chính thức 2 hộp | 2 − 2 | 0 |
| Bút toán thêm khi lưu dở, rồi khi ghi | Lưu dở 0, ghi 1 | 1 |
| Mở thẻ thứ 21 khi đang có 20 | Hỏi, chưa mở thêm | 20 |

## 11. Yêu cầu chức năng

Mã tiếp theo FR21–FR62 của tài liệu vận hành chuỗi.

<!-- sinh:fr -->

| Mã | Yêu cầu | Màn | Việc |
|---|---|---|---|
| FR63 | **Ghế đang ngồi hiện ở mọi màn.** Ghế là vai trò, phạm vi và thời hạn. Người dùng phải biết đang thao tác với tư cách nào. | W01 | BL-23 |
| FR64 | **Việc của mọi ghế, gom theo ghế.** Đếm hết việc của các ghế đang giữ để không sót; làm việc của ghế khác thì đổi ghế trước. | W01 | BL-25 |
| FR65 | **Số của phạm vi đi cùng độ đủ.** Chỉ lấy số của nơi ghế phụ trách, luôn nói còn bao nhiêu cửa hàng chưa gửi. | W01 | BL-25 |
| FR66 | **Chọn ghế, không chỉ chọn chi nhánh.** Cùng một chi nhánh, một người có thể vừa là kế toán vừa duyệt thay. Chọn chi nhánh không nói được điều đó. | W02 | BL-23 |
| FR67 | **Xem trước ảnh hưởng.** Đổi ghế làm đổi quyền trên các thẻ đang mở. Cho xem trước, không để người dùng tự phát hiện. | W02 | BL-23 |
| FR68 | **Phiếu dở giữ nguyên nơi của nó.** Đổi ghế không được đổi đơn vị của phiếu đang nhập. | W02 | BL-24 |
| FR69 | **Thẻ biết mình còn quyền hay không.** Mỗi lần mở lại, thẻ xét quyền theo ghế đang ngồi. Khoá thì không tải nội dung. | W03 | BL-26 |
| FR70 | **Phiếu dở theo người, không theo máy.** Đang nhập dở ở máy kho thì về máy khác vẫn thấy. Người khác ngồi vào máy thì không thấy. | W03 | BL-24 |
| FR71 | **Chứng từ gốc đã đổi thì dừng lại.** Phiếu dở nhớ trạng thái gốc lúc lưu. Khác đi thì cho so sánh rồi mới làm tiếp. | W03 | BL-24 |
| FR72 | **Không tự đóng thẻ, không mất chữ đang nhập.** Tới giới hạn 20 thẻ thì hỏi đóng thẻ nào. | W03 | BL-21 |
| FR73 | **Một khung cho mọi chứng từ.** Đầu phiếu, bước, dòng, ngăn liên quan ở cùng một chỗ dù là chuyển kho, mua hay thu chi. | W04 | BL-27 |
| FR74 | **Bước tiếp theo và ai làm được.** Không chỉ ghi trạng thái, mà ghi đang chờ ai. | W04 | BL-27 |
| FR75 | **Lưu dở khác ghi chính thức.** Lưu dở không sinh số chứng từ, không đổi tồn, không đổi sổ. | W04 | BL-27 |
| FR76 | **Ngăn bên phải: liên quan và trao đổi.** Hồ sơ, chứng từ trước sau và lời nhắn nằm cạnh phiếu. | W04 | BL-27 |
| FR77 | **Mẫu bàn làm việc theo vai.** Kế toán trưởng chọn khối và thứ tự cho từng vai. | W05 | BL-25 |
| FR78 | **Mẫu không cấp quyền.** Bật một khối không làm ai có thêm quyền. | W05 | BL-25 |
| FR79 | **Cá nhân được ẩn, có giới hạn.** Ai cũng ẩn được khối không cần, trừ hai khối bắt buộc. | W05 | BL-25 |
| FR80 | **Bộ lọc lưu theo người và theo vai.** Chia sẻ cách lọc, không chia sẻ số liệu. | W05 | BL-28 |
| FR81 | **Đổi người trên cùng máy.** Kết phiên thì dọn sạch thẻ, phiếu dở, bộ lọc của người trước khỏi máy. | W06 | BL-20 |
| FR82 | **Bàn giao cho người đủ quyền.** Danh sách người nhận chỉ gồm người làm được bước đó. Người nhận bấm nhận thì phiếu mới chuyển. | W06 | BL-24 |
| FR83 | **Dấu vết người, ghế, máy.** Tra được ai làm, với tư cách nào, ở máy nào. | W06 | BL-29 |

<!-- /sinh:fr -->

## 12. Dữ liệu

| Dữ liệu | Hiện có | Cần thêm |
|---|---|---|
| Ghế | `user_role_assignments`: vai trò, phạm vi, từ ngày, đến ngày | Giờ bắt đầu và giờ hết (Δ1 của open-silk) |
| Phiếu làm dở | Bộ nhớ trình duyệt, một khoá chung cho mọi người dùng máy | Bản lưu trên máy chủ: bộ sổ, chủ phiếu, ghế lúc lập, loại, nội dung, phiên bản chứng từ gốc, máy, giờ, người đang được giao |
| Thẻ, mục ghim, bộ lọc | Bộ nhớ trình duyệt. Mục ghim và bộ lọc đã tách theo người, thẻ thì chưa | Dùng `core.me.meta` của lõi; app chưa gắn |
| Mẫu bàn theo vai | Chưa có | Mẫu theo vai trò, có phiên bản, người sửa |
| Bộ lọc dùng chung | Chưa có | Tên, điều kiện lọc, vai được dùng. Không lưu kết quả |
| Nhật ký ghế và máy | Nhật ký thao tác có người thực hiện | Ghế, máy, mã phiếu dở gốc |

Phiếu làm dở có thể chứa số tiền và tên đối tác, nên lưu trên máy chủ phải tách theo bộ sổ và theo người, giữ 30 ngày kể từ lần lưu cuối và nhắc trước 7 ngày (Q-12 đã chốt; đã đổi theo ADR-0023: không tự hết hạn, xem ghi chú ở Q-12). Không lưu phiếu dở vào bảng chứng từ hay bảng sổ.

## 13. Ảnh hưởng kế toán

- **Không đổi luật định khoản, không thêm đường ghi sổ.** Ghi chính thức vẫn đi qua cửa nạp hiện có.
- Phiếu dở không giữ hàng, không giữ số chứng từ, không nằm trong báo cáo.
- Phiếu dở thuộc kỳ đã khoá thì không ghi được. Người dùng lập lại ở kỳ đang mở theo quy định hiện hành; phần mềm không tự dời ngày.
- Bàn giao đổi người làm tiếp. Người ghi chính thức chịu trách nhiệm với chứng từ; người lập dở vẫn có trong lịch sử.

## 14. Phân quyền

| Vai | Bàn làm việc gồm | Bàn giao phiếu dở | Mẫu bàn |
|---|---|---|---|
| Thu ngân | Việc, phiếu dở, ca bán | Cho người làm được ca đó | Ẩn khối của mình |
| Cửa hàng trưởng | Việc, phiếu dở, ca bán, hàng đang chờ, hồ sơ | Cho người cùng cửa hàng đủ quyền | Ẩn khối của mình |
| Thủ kho | Việc, phiếu dở, hàng đang chờ, hồ sơ. Không có số tiền | Cho thủ kho cùng kho | Ẩn khối của mình |
| Quản lý chi nhánh | Thêm số của phạm vi, độ đủ dữ liệu | Cho người duyệt được | Ẩn khối của mình |
| Kế toán chi nhánh, nội bộ | Thêm số của phạm vi, sẵn sàng khoá kỳ | Cho kế toán cùng phạm vi | Ẩn khối, lưu bộ lọc riêng |
| Kế toán trưởng | Toàn công ty | Như trên | Sửa mẫu từng vai, chia sẻ bộ lọc |

Máy chủ xét quyền ở từng yêu cầu. Ẩn khối hay khoá thẻ trên màn **không thay** cho việc đó. Phân quyền trong prototype là mô phỏng.

## 15. Ngoại lệ và điều không được sai

| Mã | Trường hợp | Phần mềm phải |
|---|---|---|
| EX09 | Chưa có ghế hiệu lực | Nói rõ chưa có ghế, từ ngày nào có; không nói hết việc |
| EX10 | Uỷ quyền hết giờ khi đang mở phiếu duyệt | Rời ghế, báo, bỏ nút duyệt; gọi thẳng API cũng bị từ chối |
| EX11 | Chứng từ gốc đổi khi phiếu còn dở | Chặn ghi, nêu từng chỗ khác |
| EX12 | Phiếu dở thuộc kỳ đã khoá | Chặn ghi, nêu kỳ, không tự dời ngày |
| EX13 | Không còn ai đủ quyền nhận bàn giao | Giữ cho chủ phiếu, nói rõ; kế toán trưởng xử lý theo Q-13 |
| EX14 | Người nhận từ chối | Phiếu về chủ cũ, giữ lý do |
| EX15 | Mất mạng khi đang nhập | Giữ trên máy, khoá theo người, đẩy lên khi có mạng |
| EX16 | Quên kết phiên | Tự khoá màn theo Q-14; người khác không vào chồng |

| Mã | Điều không được sai |
|---|---|
| INV07 | Không ai đọc được phiếu dở của người khác, trừ người đang được giao |
| INV08 | Lưu dở không làm đổi bất kỳ số nào trên báo cáo |
| INV09 | Số trên bàn làm việc bằng số của màn gốc với cùng phạm vi và kỳ |
| INV10 | Không mất phiếu dở vì phần mềm tự đóng thẻ, đổi ghế hoặc tải lại trang |
| INV11 | Nhật ký ghế, máy, bàn giao chỉ thêm, không sửa |

## 16. Nghiệm thu

Cột cuối để trống cho người nghiệm thu điền trên **phần mềm thật**. Prototype đạt 55 / 55 phép kiểm tự động, nhưng kết quả đó không thay cho cột này. Riêng UAT73 mới bấm thử được với phiếu chuyển kho; phiếu mua và phiếu thu chi chưa dựng.

<!-- sinh:uat -->

| Mã | Kết quả mong đợi | Yêu cầu | Màn | Đạt / Không |
|---|---|---|---|---|
| UAT63 | Hà lúc 10:00 có hai ghế, thanh trên nêu đúng ghế, phạm vi và giờ hết. Lúc 18:00 ghế uỷ quyền tự rời, về ghế kế toán chi nhánh và có thông báo. | FR63 | W01 | |
| UAT64 | Số việc trên bàn bằng số việc ở màn Việc của tôi. Việc thuộc ghế khác có nút đổi ghế rồi mở. | FR64 | W01 | |
| UAT65 | Mai thấy bốn số bằng đúng M01 lọc CN Phú Thọ. Lan không thấy khối nào có tiền. | FR65 | W01 | |
| UAT66 | Ghế hết hạn và ghế chưa tới ngày vẫn hiện, có lý do, không chọn được. Gọi thẳng API với ghế đó bị từ chối. | FR66 | W02 | |
| UAT67 | Đổi chi nhánh / ghế: mỗi thẻ đang mở tự xét lại quyền theo nơi làm việc mới (dùng tiếp, chỉ xem hay khoá); quyền máy chủ trả về khớp tình trạng đó: dùng tiếp thì đọc và ghi được, chỉ xem thì ghi bị từ chối, khoá thì đọc bị từ chối, không trả số liệu. | FR67 | W02 | Đề cũ: "Trước khi chuyển, danh sách nêu từng thẻ: dùng tiếp, cần ghế khác, chỉ xem hay khoá. Sau khi chuyển, trạng thái đúng như đã báo." <!-- [2026-12-26 12:10 AM Võ Hoàng] BL-23 — viết lại đề UAT67 theo hành vi hiện có: hộp "Đổi nơi làm việc" và bảng báo trước từng thẻ đã gỡ ở commit 53d2fd376 (HT12-CHUAN, 22/12); người dùng chọn 26/12; phần "xem trước" của FR67 chưa có màn (đóng góp) --> |
| UAT68 | Đổi ghế rồi mở lại phiếu dở: đơn vị, kho, kỳ không đổi. Không phiếu dở nào mất. | FR68 | W02 | |
| UAT69 | Bình chuyển sang kho 109 ngày 20/12: thẻ của kho 106 khoá, nêu lý do, không hiện số liệu. | FR69 | W03 | |
| UAT70 | Đăng nhập người khác trên cùng máy: không thấy tên, không thấy nội dung phiếu dở của người trước, kể cả trong bộ nhớ trình duyệt. | FR70 | W03 | |
| UAT71 | Lan lưu dở nhận 2 hộp, sau đó phần thiếu được duyệt: bấm ghi bị từ chối, nêu chỗ khác, không sinh phiếu nhập. | FR71 | W03 | |
| UAT72 | Mở thẻ thứ 21: phần mềm hỏi, 20 thẻ cũ và mọi phiếu dở còn nguyên. | FR72 | W03 | |
| UAT73 | Ba loại chứng từ dùng cùng khung. Người dùng thử chỉ ra được trạng thái và nút chính trong 5 giây. | FR73 | W04 | |
| UAT74 | CK2600142: Bình thấy đang chờ duyệt và tên người duyệt được, không có nút Duyệt. Mai có nút Duyệt. | FR74 | W04 | |
| UAT75 | Lan lưu dở 2 hộp: số chờ nhận, M01, M09 không đổi. Ghi chính thức thì số chờ giảm đúng 2. | FR75 | W04 | |
| UAT76 | Gửi trao đổi không đổi trạng thái phiếu hay hồ sơ. | FR76 | W04 | |
| UAT77 | Tắt khối Hồ sơ ngoại lệ của cửa hàng trưởng: Cường mở lại không còn khối đó, mẫu lên phiên bản 2. | FR77 | W05 | |
| UAT78 | Bật "Số của phạm vi" cho thủ kho bị từ chối và nêu quyền còn thiếu, kể cả khi gọi thẳng API. | FR78 | W05 | |
| UAT79 | Không ẩn được Việc của tôi và Phiếu đang làm dở. | FR79 | W05 | |
| UAT80 | Bộ lọc dùng chung mở ở mỗi người ra số theo quyền của chính người đó. Vai khác không thấy bộ lọc. | FR80 | W05 | |
| UAT81 | An kết phiên, Cường vào cùng máy: không có thẻ, không có phiếu dở nào của An. | FR81 | W06 | |
| UAT82 | Ngày 21/12 phiếu dở kho 106 của Bình giao được cho Dũng. Dũng nhận xong, Bình không còn thấy. | FR82 | W06 | |
| UAT83 | Đổi ghế, kết phiên, bàn giao, bỏ phiếu dở đều có dòng nhật ký đủ bốn thông tin. Nhật ký không sửa được. | FR83 | W06 | |

<!-- /sinh:uat -->

## 17. Bảng điểm sẵn sàng của tài liệu

| Tiêu chí | Trọng số | Mức | Điểm | Căn cứ |
|---|---:|---|---:|---|
| Xác minh hiện trạng | 10 | Đã đặc tả | 7 | Đọc mã, hai lỗi đã đo trên thành phần thật; chưa đo trên bản cài có máy chủ |
| Mục tiêu và phạm vi | 10 | Đã đặc tả | 7 | Mục 3, ba nghĩa workspace đã tách |
| Quy trình | 10 | Đã đặc tả | 7 | Mục 6 |
| Mockup và kết quả mong đợi | 10 | Đã đặc tả | 7 | 6 màn, 24 trạng thái |
| Quy tắc và ví dụ | 15 | Đã đặc tả | 10,5 | R13–R22, mục 10 |
| Yêu cầu chức năng | 10 | Đã đặc tả | 7 | 21 yêu cầu, yêu cầu nào cũng có ca nghiệm thu |
| Kế toán và toàn vẹn dữ liệu | 10 | Đã đặc tả | 7 | Mục 13; không chạm luật ghi sổ |
| Ngoại lệ và phân quyền | 10 | Đã đặc tả | 7 | Q-11, Q-12, Q-13 đã chốt |
| Nghiệm thu | 10 | Đã đặc tả | 7 | 21 ca, chưa chạy trên phần mềm thật |
| Truy vết và Silk | 5 | Đã đặc tả | 3,5 | Mục 4, 20 |
| **Cộng** | **100** | | **70** | |

**Không còn câu hỏi nghiệp vụ nào chặn.** Từng việc vẫn phải giữ chỗ và chờ các phụ thuộc ghi ở backlog. BL-20 và BL-21 là sửa lỗi, làm được ngay.

## 18. Bảng điểm Silk

| Chỉ tiêu | Kết quả |
|---|---|
| Discovery | 4 Silk liên quan |
| Reuse | Dùng lại quyền, truy vết, các bước chuyển kho |
| Coverage | Phủ quyền; chưa phủ vòng đời phiếu dở, bàn giao |
| Delta | 10 quy tắc mới đề xuất |
| Traceability | 21 / 21 yêu cầu có nguồn và ca nghiệm thu |
| Continuity | EVOLVE một Silk; một ứng viên mới |
| Handoff Readiness | Đủ khối bàn giao; còn 3 câu hỏi mở, không câu nào chặn |
| Rediscovery Cost Saved | Chưa đo |

## 19. Điều cần quyết

**Chủ dự án chốt ngày 20/12/2026:** Q-11, Q-12, Q-13 theo cột Đề xuất. Q-14, Q-15, Q-16 chưa chốt và không chặn.

| Mã | Câu hỏi | Đề xuất | Ai quyết | Chặn |
|---|---|---|---|---|
| Q-11 | Người giữ nhiều ghế thì dùng quyền của một ghế hay cộng mọi ghế? | Đếm việc ở mọi ghế; thao tác ghi dùng đúng một ghế | Chủ dự án | Đã chốt |
| Q-12 | Giữ phiếu dở bao lâu? | 30 ngày kể từ lần lưu cuối, nhắc trước 7 ngày | Kế toán trưởng | Đã chốt |
<!-- [2026-12-22 12:08 PM Võ Hoàng] BL-24 — Q-12: ADR-0023 của lõi (xác nhận 21/12) ghi phiếu dở không tự hết hạn; người dùng chọn theo ADR-0023 ngày 22/12, câu 30 ngày / nhắc 7 ngày giữ để đối chiếu, không còn áp dụng. Chi tiết: bl-24-thiet-ke.md §5 (đóng góp) -->
| Q-13 | Người nghỉ đột xuất thì ai mở phiếu dở của họ? | Quản lý chỉ thấy loại phiếu và giờ lưu; kế toán trưởng mở được, phải ghi lý do | Chủ dự án | Đã chốt |
| Q-14 | Bao lâu thì tự khoá màn? | 10 phút ở cửa hàng và kho, 30 phút ở văn phòng | Kế toán trưởng | Không |
| Q-15 | Ai được sửa mẫu bàn của từng vai? | Kế toán trưởng | Chủ dự án | Không |
| Q-16 | Trang đầu gọi là gì? | "Bàn làm việc", thay Tổng quan; không thêm mục menu | Chủ dự án | Không |

## 20. Bàn giao Silk và nguồn

```yaml
silk_handoff:
  intent: Không gian làm việc theo ghế, giữ phiếu dở theo người, bàn giao khi đổi ca hoặc đổi nơi làm việc
  decision: EVOLVE
  existing:
    - {id: trust.action-authorization, version: 0.2.0, repo: hoanganh8389/open-ketoan, commit: e92391bde}
    - {id: accounting.posting-traceability, version: 0.3.0, repo: hoanganh8389/open-ketoan, commit: e92391bde}
    - {id: inventory.stock-transfer, version: 0.3.0, repo: hoanganh8389/open-ketoan, commit: e92391bde}
    - {id: sales.pos-line-money, version: 0.1.1, repo: hoanganh8389/open-ketoan, commit: e92391bde}
  candidate: [workspace.draft-lifecycle]
  base_commit: e92391bde
  rules: [R13, R14, R15, R16, R17, R18, R19, R20, R21, R22]
  invariants: [INV07, INV08, INV09, INV10, INV11]
  exceptions: [EX09, EX10, EX11, EX12, EX13, EX14, EX15, EX16]
  requirements: [FR63, FR64, FR65, FR66, FR67, FR68, FR69, FR70, FR71, FR72, FR73, FR74, FR75, FR76, FR77, FR78, FR79, FR80, FR81, FR82, FR83]
  uat: [UAT63, UAT64, UAT65, UAT66, UAT67, UAT68, UAT69, UAT70, UAT71, UAT72, UAT73, UAT74, UAT75, UAT76, UAT77, UAT78, UAT79, UAT80, UAT81, UAT82, UAT83]
  confirmed: [R13, Q-11, Q-12, Q-13]
  open_decisions: [Q-14, Q-15, Q-16]
  blocking: []
  sources:
    - docs/phases/PHASE-047-VIEW-FRAMEWORK/00-CHUAN-VIEW-FRAMEWORK-v0.9.md
    - docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md
    - docs/phases/PHASE-035-HT11-MODULES-MUC-DAT/00-MASTER-PLAN.md
    - docs/dac-ta-nghiep-vu/van-hanh-chuoi/van-hanh-chuoi.md
    - docs/dac-ta-nghiep-vu/khong-gian-lam-viec/HIEN-TRANG.md
  contributors: []
  sharing: private
```

### Ca đề nghị đưa vào Silk

Chỉ là đề nghị, đi theo quy trình riêng sau khi ca chạy được trên phần mềm thật và người nghiệp vụ duyệt.

| Silk | Loại | Ca | Nghiệm thu |
|---|---|---|---|
| trust.action-authorization | Trust | Uỷ quyền hết giờ khi đang mở màn; bàn giao cho người không đủ quyền; mẫu bàn không cấp quyền | UAT63, UAT78, UAT82 |
| workspace.draft-lifecycle (ứng viên) | Business | Gốc đổi khi phiếu còn dở; lưu dở không đổi sổ; đổi người trên cùng máy | UAT71, UAT75, UAT81 |

### Nguồn đã đọc và nguồn thiếu

- Đã đọc: mã nêu ở [hiện trạng](HIEN-TRANG.md), View Framework §8.2, PHASE-028 · 82, PHASE-035 (Q035-3), CANON về Workspace và instance.
- **Thiếu:** `Open-Ketoan-Workspace.pdf` không có trong repo và trên máy. Bộ này dựng từ mã hiện hành và yêu cầu, chưa đối chiếu với tệp đó.

Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *"Triển khai BL-20 theo tài liệu này."*
