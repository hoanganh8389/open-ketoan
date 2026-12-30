# Lane 2 · H-Joyy | Store Day và quyền chuyển sổ POS
<!-- [2026-12-22 12:37 PM Võ Hoàng] LANE-2 — thêm store-day-lane-2.md: lưu ý Store Day và quyền chuyển sổ POS cho các việc lane 2 (đóng góp) -->

**Bổ sung ngày 22/12/2026 · Đề xuất cho open-ketoan · Chưa xác nhận tích hợp trên môi trường thật**

> Với POS áp dụng chính sách Store Day, nhận bill ngay. Chỉ chuyển chứng từ thuộc phiên bản ngày đã kiểm, được người có quyền phê duyệt, khóa và cho phép chuyển. Chỉ Accounting Kernel ghi sổ cái. Giao diện chỉ báo “Đã ghi sổ” khi máy chủ xác nhận đủ bút toán thuộc phạm vi chuyển.

## 1. Điều H-Joyy cần giữ khi làm khung dùng chung

Ví dụ cửa hàng CH01 kết ca lúc 22 giờ. Máy chủ đã nhận 99/100 quầy và tổng tiền của 99 quầy đều khớp. Người dùng cần thấy ngay **thiếu quầy nào, ai xử lý, vì sao chưa chuyển được**. Không hiển thị một dấu xanh chung cho cả ngày.

| Thông tin trên thẻ CH01 · Bộ sổ A · Ngày kinh doanh 20/12 | Giá trị minh họa |
|---|---|
| Nguồn | 99/100 quầy · thiếu Q07, ca tối |
| Kết quả kiểm | Khớp phần đã nhận |
| Đóng ngày | Bị chặn · thiếu nguồn |
| Chuyển sổ | Chưa được phép |
| Ghi sổ | Chưa ghi |
| Việc tiếp theo | Quản lý CH01 kiểm tra Q07, gửi bù hoặc xác nhận không bán có căn cứ |
| Thao tác | Xem nguồn thiếu · Xem lần kiểm. Khóa Đóng ngày và Chuyển sổ |

Sau khi Q07 gửi đủ, phải kiểm lại. Dù ngày đã đóng, nếu chưa có quyền chuyển thì trạng thái vẫn là **Đã đóng · Chưa chuyển**. Khi đã chuyển mà Kernel chưa trả kết quả, hiển thị **Đã chuyển · Chờ ghi sổ**. Khi mất kết nối, hiển thị **Chưa xác định kết quả · Tải lại** và tra cứu lần gửi cũ trước khi cho thử lại.

## 2. Phạm vi theo phân công trên GitHub

| Chủ trì | Việc cần phối hợp |
|---|---|
| Lane 2 · H-Joyy | Trong `apps/web/src/layout/**` trừ `layout/rail/**` và `apps/web/src/components/**`, cung cấp chỗ hiển thị ngữ cảnh, trạng thái, lý do và thao tác được phép. Dùng UIF/View, i18n, phân quyền và thành phần sẵn có. |
| Lane 1 · hoanganh8389 | BL-30 quyết định đóng ngày. BL-03 loại trùng khoản thu. Đề nghị chủ trì thống nhất quyền chuyển, kiểm soát mọi đường ghi POS với người phụ trách Kernel và công bố dữ liệu trả về cho web. |
| Lane 3 · Thuy2k | BL-07 nối ca với phiếu nộp, BL-18 đối soát QR, BL-25 bàn theo vai, BL-27 bước tiếp theo trên chứng từ. Nhận thành phần từ Lane 2. Lane 2 không sửa TongQuanPage.tsx. |
| Lane 4 · TrongKien125 | BL-08 cung cấp độ đủ nguồn. Xác minh độ chi tiết quầy × ca × hình thức và trường hợp không bán trước khi dùng để đóng ngày. |

Đây là lưu ý xuyên suốt các việc đang có. Không tự chuyển BL-30 sang Lane 2, mở lại việc đã đạt, thêm bảng dữ liệu hay tự tạo bộ luật kế toán trong web. Khi thay đổi OpenSilk cần phối hợp Lane 1 duyệt và phát hành.

## 3. Gắn trực tiếp vào việc của Lane 2

| Việc | Yêu cầu áp dụng khi chạm vào thành phần |
|---|---|
| BL-20, BL-22, BL-23, BL-26 | Thẻ nhận diện bộ sổ × cửa hàng × ngày kinh doanh theo lịch cửa hàng. Đổi người, bộ sổ hoặc ghế thì bỏ quyền cũ, tải lại phạm vi. Không cho phản hồi chậm của ghế trước làm hiện lại dữ liệu. |
| L2-01 | Hết ủy quyền khi hộp xác nhận còn mở thì hủy thao tác chờ, nạp lại quyền và giải thích. Nếu đã gửi, tra kết quả thật. Máy chủ kiểm quyền tại lúc thực hiện. |
| BL-24 | Phiếu dở chỉ giữ nội dung đang soạn. Mở lại, bàn giao hoặc phát hiện phiên bản thay đổi thì tải lại kết quả kiểm. Không lưu quyền duyệt hoặc tự phát lại lệnh chuyển từ bản nháp. |
| BL-28 | Bộ lọc theo vai có thể chọn thiếu nguồn, có lỗi chặn, chờ báo có, cần kiểm lại, đã đóng chưa chuyển, ghi dở, chờ đối soát. Máy chủ giới hạn dữ liệu theo quyền hiện hành. |
| S047-45, 46, 48 | Lưới, thanh thao tác và hộp xác nhận dùng chung hiển thị phạm vi, số chứng từ, số tiền, phiên bản, lý do chặn và bước xử lý. Không chỉ dùng màu. |
| S047-49, 50 | Khung phiếu và thẻ nhận trạng thái từ máy chủ, hỗ trợ truy ngược bút toán → chứng từ → bill → lần kiểm. Bàn giao ví dụ cho BL-27. Không tự thêm nút Ghi sổ trực tiếp vào phiếu POS bị kiểm soát. |

Ghi chú tiến độ ngày 22/12 trên trang Lane 2 cho biết L2-01, BL-24, BL-28 còn phụ thuộc bản lõi đưa vào ứng dụng. Phân biệt test với dữ liệu mô phỏng, mã trên dev và bằng chứng tích hợp trên phiên bản thực tế.

## 4. Hợp đồng tối thiểu đề nghị Lane 1 xác nhận

BL-30 hiện có mô hình kiểm nguồn, phát hiện và quyết định đóng. Kết quả cho phép đóng chưa chứng minh quyền chuyển hoặc kết quả ghi. Danh sách dưới đây mô tả thông tin cần có, tên trường và API do nhóm phụ trách thống nhất.

- **Ngữ cảnh** gồm bộ sổ, cửa hàng, ngày kinh doanh, mốc cắt ngày, chính sách ghi sổ, phiên bản ngày và lần kiểm. Không suy từ đồng hồ trình duyệt.
- **Nguồn và kiểm tra** gồm số dự kiến, số đã nhận, nguồn thiếu, khoản đang chờ kèm hạn, lỗi chặn riêng từng dòng, người phụ trách và liên kết bằng chứng. Tận dụng lý do BL-30 gồm `code`, `message`, `hint`, `help_code`.
- **Quyết định** gồm ai đóng, thời điểm, trạng thái khóa, hành động được phép theo ghế, lý do bị chặn, phiên bản chính sách và mốc dữ liệu. Người lập không tự duyệt khi quy tắc phân nhiệm áp dụng.
- **Chuyển và ghi** gồm mã lần chuyển, tập chứng từ cùng phiên bản cố định, tổng số phải ghi, đã ghi, lỗi, còn chờ, tham chiếu bút toán và kết quả đối soát. Hiển thị giá vốn riêng nếu tính theo tháng.
- **Khi thiếu thông tin** chỉ cho xem trong phạm vi được phép, báo rõ phần chưa xác minh và cho tải lại. Không mặc định cho ghi ngay. Với chứng từ ngoài chính sách Store Day, giữ quy trình hiện hành.

### Điều kiện phía máy chủ trước khi bật thật

1. Xác định chính sách theo nguồn và bộ sổ. Rà cả bán, trả, hai vế đổi hàng, thu tiền liên quan, đồng bộ trễ, ACC14, import, API và tác vụ nền. Chế độ tự ghi sale/sale_return phải tôn trọng kiểm soát Store Day khi được áp dụng.
2. Đóng theo thứ tự trong cùng bộ sổ và cửa hàng. Muốn chuyển phải có quyết định hợp lệ cho đúng phiên bản đã khóa. Các cửa hàng độc lập vẫn xử lý song song. Không yêu cầu mọi cửa hàng cùng đóng.
3. Tại thời điểm ghi, xác minh phạm vi chứng từ, hiệu lực lần chuyển, kỳ, quyền và chống trùng trong cùng cơ chế bảo vệ giao dịch. Chặn cả yêu cầu gọi thẳng. Gửi lại cùng lần chuyển không tạo thêm bút toán, không trừ kho lần hai.
4. Nếu bill đến muộn, giữ ngày bán gốc và lịch sử kiểm. Trước ghi thì dừng quyền chuyển cũ và kiểm lại. Khi đã ghi một phần phải đối chiếu từng chứng từ. Phần đã ghi xử lý bổ sung hoặc điều chỉnh có duyệt. Mở lại ngày không mở kỳ.
5. Đối soát sau ghi theo chứng từ, số tiền và hình thức thanh toán. Cho truy vết hai chiều. Nếu sai lệch thì mở việc điều tra, giữ bằng chứng, bổ sung ca hồi quy vào Failure Ledger và Trust Silk theo quy trình hiện có.

## 5. Ma trận nghiệm thu đề xuất

Các số TT chỉ dùng trong tài liệu. Chưa đăng ký mã mới trên scoreboard. Cột cuối là liên hệ nghiệp vụ, không tự dùng kết quả test giao diện để đánh đạt ca của Lane 1.

| TT | Tình huống | Kết quả quan sát được | Đối chiếu |
|---|---|---|---|
| 01 | Ca 22h–02h qua nửa đêm, đã kết ca | Một ngày theo mốc cắt máy chủ. Chưa tự đóng ngày hay khóa kỳ | L1-C18, C26 |
| 02 | 99/100 quầy khớp | Nêu quầy thiếu, cho xem chi tiết, chặn đóng và chuyển | L1-C19 |
| 03 | QR chờ T+1, sau đó quá hạn | Hiện hạn chờ, quá hạn có phát hiện. Chỉ chặn theo quyết định máy chủ | L1-C20 |
| 04 | Hai ca lệch +200.000 và −200.000 đồng, khoản thu có hai nguồn | Hai phát hiện riêng, khoản thu chỉ đếm một lần | L1-C21, C22 |
| 05 | Đổi ghế hoặc hết ủy quyền lúc xác nhận | Không dùng quyền cũ. API từ chối lệnh trái quyền, không phát sinh bút toán | UAT63, UAT69, L1-C23 |
| 06 | Bill đến trễ sau kiểm, thẻ khác giữ bản cũ | Hiện cần kiểm lại, giữ lịch sử, không chuyển phiên bản cũ | BL-24, L1-C24 |
| 07 | Mở lại ngày khi kỳ khóa | Yêu cầu quyền riêng và lý do. Kỳ vẫn khóa | L1-C25 |
| 08 | Ngày trước chưa đóng hoặc ngày hiện tại đã đóng nhưng chưa được cấp quyền chuyển | Nêu chính xác bước đang chờ, không cho ghi trực tiếp | Phối hợp Lane 1 |
| 09 | 1.248/1.250 chứng từ đã ghi, mất mạng rồi thử lại | Hiện ghi một phần, tra hai chứng từ còn lại. Không nhân đôi tồn hoặc sổ | POS và Kernel |
| 10 | Đã ghi đủ doanh thu, giá vốn tháng chưa chạy | Tách trạng thái giá vốn và đối soát. Không báo đã hoàn tất toàn kỳ | BL-27 |
| 11 | Cùng loại sale ở đơn vị dùng chính sách khác | Thao tác theo chính sách máy chủ. Không áp Store Day cho toàn ERP | Hồi quy |
| 12 | Chưa đóng ngày nhưng gọi trực tiếp lệnh ghi hoặc duyệt lại ACC14 | Máy chủ từ chối, sổ không đổi. Web hiển thị lý do và bước tiếp theo | Tích hợp bắt buộc |

## 5b. Bản đồ S0 Store Day realtime (24/12)
<!-- [2026-12-24 02:38 PM Võ Hoàng] STORE-DAY-RT — trỏ sang bản đồ S0 (đóng góp) -->

Luồng chủ dự án chốt 24/12: chứng từ vào ACC14 ngay ở trạng thái chờ, chốt Store Day khớp mới ghi Nợ/Có. Các đường ghi sổ phải chặn ở Kernel, phần đã đúng / lệch / ai sửa và câu cần chốt: [store-day-rt-s0.md](store-day-rt-s0.md).

## 6. Bàn giao và bằng chứng

- [ ] Đọc CACH-LAM.md, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 2`, xác nhận phạm vi với chủ việc trước khi nhận phần thay đổi.
- [ ] Gửi Lane 1 danh sách dữ liệu còn thiếu và Lane 3 ví dụ trạng thái. Ghi rõ mã việc liên quan, chủ xử lý và điều kiện tiếp tục.
- [ ] PR giao diện kèm ảnh hoặc test cho thiếu nguồn, hết quyền, dữ liệu cũ và ghi dở. Ghi rõ nhánh, commit, phiên bản lõi, ca đạt, ca bỏ qua và phần còn chờ.
- [ ] Chỉ nghiệm thu toàn luồng khi có bằng chứng máy chủ chặn ghi sớm, thử lại không trùng, số chứng từ và tiền khớp sau ghi. Không sửa tay SCOREBOARD.md.

## Nguồn đối chiếu

- Tài liệu ERP Thế Giới Sữa do chủ dự án cung cấp, phần nguyên tắc thiết kế và mục 3.4–3.6. Không đưa khóa chia sẻ của tài liệu vào GitHub.
- [Lane 2](lane-2-h-joyy.md) · [Lane 1](lane-1-hoanganh8389.md) · [Lane 3](lane-3-thuy2k.md) · [Lane 4](lane-4-trongkien125.md) · [Cách làm](CACH-LAM.md).
- [Đặc tả Store Day](../van-hanh-chuoi/STORE-DAY.md) · [Mô hình BL-30](../../../apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts) · [Nghiệm thu POS hiện hành](../../nghiem-thu/ban-hang/NT-BH-004-pos-don-ban-tai-quay.md).
