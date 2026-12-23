<!-- [2026-12-21 06:00 PM Johnny Chu - Chu Hoàng Anh] BL-30 — ca nghiệm thu viết TRƯỚC mã (backlog: "Chưa có ca UAT: viết trước khi làm"). Chưa có mã nào. -->
# BL-30 · Đóng ngày theo cửa hàng (Store Day) — ca nghiệm thu viết trước mã

Lane 1 giữ BL-30. Tài liệu này chỉ **viết ca**, không đổi mã, không đổi hợp đồng. Theo [STORE-DAY](STORE-DAY.md) §1–§2. Dữ liệu trong ca là giả lập.

## 1. Cổng: khi nào được phép làm và được phép bật

BL-30 phụ thuộc BL-03, BL-08, BL-18 (backlog). **Chưa bật đóng ngày thật** cho tới khi cả ba có bằng chứng ở cấp ca, đọc từ biên nhận chạy test (không đọc từ chữ trong tài liệu):

| Phụ thuộc | Điều kiện để U30 được chạy thật | Hiện trạng đo 21/12 (main) |
|---|---|---|
| BL-03 (D10) | ba ca `it.fails` ở `bl-03-mot-lan-thu-mot-but-toan.test.ts` đã lật thành `it` và xanh | còn `it.fails` — lỗi mở |
| BL-08 | tập kỳ vọng theo **quầy · ca · hình thức**, có xác nhận không bán, có cửa hàng im lặng quá cửa sổ | mới ở mức cửa hàng; cửa hàng im lặng > 30 ngày biến khỏi tập kỳ vọng (`bl-08-kiem-cheo.test.ts`, `it.fails`) |
| BL-18 | UAT43, UAT44, UAT45 chạy đạt | chưa chạy; S048-23 không đọc sao kê |

Trong lúc chờ: ca U30-01…U30-04 và U30-12 có thể viết thành test mô hình thuần (không CSDL) ngay; phần còn lại cần API.

## 2. Ba kết quả tách nhau (không gộp thành một cờ)

`nguồn` (đủ / thiếu / chờ) · `kiểm` (không lỗi chặn / có lỗi chặn / chưa kiểm) · `quyết định` (chưa đóng / đã đóng / đã mở lại). Đóng được khi và chỉ khi nguồn = đủ, kiểm = không lỗi chặn, người ký đủ thẩm quyền **tại thời điểm ký**, tất cả trong cùng một giao dịch với so phiên bản (quy tắc, quyền, mốc dữ liệu, hạn).

## 3. Ca nghiệm thu

Cột "Chứng minh bằng" là thứ phải có thì ca mới được ghi đạt. `SKIP` không bao giờ là đạt.

| Mã | Tình huống | Kết quả mong đợi | Chứng minh bằng |
|---|---|---|---|
| U30-01 | 99/100 quầy đã gửi, một quầy chưa | Không đóng được; lý do nêu **đúng quầy** thiếu; nguồn = thiếu dù 99 quầy khớp | test mô hình + API: trạng thái ngày không đổi |
| U30-02 | Đủ nguồn nhưng một lần thu 400.000 bị ghi hai lần (D10) | Kiểm = có lỗi chặn; không đóng. Sau khi D10 sửa: cùng dữ liệu đóng được | cặp trước/sau trên cùng fixture |
| U30-03 | Tiền QR chưa đến hạn báo có | `chờ`, **không** chặn đóng (theo chính sách chủ duyệt); quá hạn thì thành phát hiện chặn | hai mốc giờ, một ca mỗi bên |
| U30-04 | Chênh +200.000 và −200.000 cùng ngày | **Hai** phát hiện, không bù nhau; mỗi cái có chủ xử lý | số phát hiện = 2 |
| U30-05 | Bill đến muộn sau khi đã đóng | Lần kiểm mới được lập, **giữ lần cũ**; quyết định hiện hành bị đánh giá lại; **kỳ kế toán không tự mở** | lịch sử có đủ hai lần kiểm; trạng thái kỳ giữ nguyên |
| U30-06 | Mở lại ngày đã đóng bởi người không có quyền mở lại | Từ chối có `code/message/hint/help_code` (R-ERROR-UX); trạng thái giữ nguyên; có nhật ký | HTTP ≥ 400 + trạng thái không đổi |
| U30-07 | Hai người ký đóng đồng thời | Đúng **một** quyết định hiệu lực; người kia nhận xung đột | chạy song song, đếm quyết định hiệu lực = 1 |
| U30-08 | Đóng lại lần hai cùng điều kiện | Không tạo quyết định thứ hai (idempotent) | đếm bản ghi |
| U30-09 | Ngày đã nằm trong kỳ khoá (ACC2) | Đóng ngày không mở kỳ; sửa số vẫn chỉ qua chứng từ và Kernel | kỳ vẫn khoá sau mọi thao tác |
| U30-10 | Người ký hết ủy quyền đúng phút ký | Từ chối; quyền kiểm lại **tại lúc ký**, không dùng cache | biên phút: trước hết hạn đạt, sau hết hạn bị chặn |
| U30-11 | Mất nguồn / bằng chứng giữa lúc kiểm và lúc ký | Phiên bản mốc dữ liệu lệch ⇒ từ chối, buộc kiểm lại | so phiên bản trong cùng giao dịch |
| U30-12 | Cửa hàng không gửi gì (kể cả im lặng quá cửa sổ 30 ngày) | Hiện là **thiếu**, không phải 0 và không biến mất | đối chiếu `bl-08-kiem-cheo` (đang `it.fails`) |
| U30-13 | Ca bán qua nửa đêm | Thuộc ngày theo **lịch và múi giờ của cửa hàng**, không theo ngày máy chủ | bill 23:30 và 00:30 giờ VN |
| U30-14 | Cửa hàng đổi vùng ngày 01/01, bill 31/12 đến ngày 02/01 | Bill vào báo cáo lịch sử vùng cũ; người phụ trách hiện tại nhận việc theo chính sách bàn giao | hai cây tổ chức theo ngày |
| U30-15 | Đơn vị khác dùng cùng mã cửa hàng và ngày | Hoàn toàn độc lập | hai tenant |
| U30-16 | Hạn QR kích hoạt kiểm lại dù không có giao dịch mới | Quyết định đã đóng bị đánh giá lại khi hạn tới | giả lập đồng hồ |

## 4. Chờ chủ quyết (không tự chọn)

1. Chính sách đóng khi tiền QR còn trong hạn (U30-03): cho đóng kèm cờ `chờ`, hay giữ.
2. Ai có quyền mở lại ngày (U30-06) và có cần hai người không.
3. Đóng khi nguồn thiếu nhưng có biên bản xác nhận không bán / hủy hợp lệ: coi là đủ hay không.
4. Chốt tên mã lỗi cho U30-06/07/11 trong bảng mã lỗi chung.

## 5. Chưa chứng minh được ở lượt này

Chưa chạy ca nào (chưa có mã). Mọi cột "Hiện trạng" lấy từ test và tài liệu trên `main` ngày 21/12, không phải từ chạy BL-30.
