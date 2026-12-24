# App cửa hàng trên điện thoại
<!-- [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ1: hướng dẫn app cửa hàng /m (đăng nhập, chọn chi nhánh, trang chủ, cài ra màn hình chính) (đóng góp) -->

App cửa hàng là giao diện điện thoại của phần mềm kế toán, mở ở địa chỉ **/m** (ví dụ `https://<tên miền kế toán>/m`). Dùng chung tài khoản, chi nhánh và quyền với bản máy tính: số liệu, phiếu lập trên điện thoại giống hệt lập trên máy tính.

## Đăng nhập
- Nhập **Mã đơn vị**, **Email**, **Mật khẩu** như trên máy tính. Mã đơn vị được nhớ cho lần sau.
- Có tài khoản trang quản trị bán hàng thì bấm **Đăng nhập bằng tài khoản cửa hàng**.
- Tài khoản còn mật khẩu tạm: phần mềm chuyển sang bản máy tính để đổi mật khẩu trước.

## Chọn chi nhánh làm việc
- Danh sách chỉ có các chi nhánh bạn được gán vai trò (HT12). Không được gán chi nhánh nào thì nhờ quản trị gán.
- Phiếu lập trên điện thoại tự điền chi nhánh này. Đổi ở nút **Đổi** trên trang chủ hoặc ở **Tôi**.
<!-- [2026-12-24 02:15 PM kiennt] NT-HT-007 — bổ sung: trang chủ theo bản vẽ, thanh dưới, Tôi, hàng sắp hết hạn, Bạn sẽ dùng được (đóng góp) -->
- Mục **Bạn sẽ dùng được** cho biết ô nào bạn được giao ở chi nhánh đang làm; ô chưa được giao ghi "chưa được giao".

## Trang chủ
- Có tối đa 5 ô: **Xem tồn**, **Nhập mua**, **Điều chuyển**, **Giá bán**, **Khuyến mại**. Ô hiện theo quyền của bạn tại chi nhánh đang làm, giống nút trên màn máy tính:

| Ô | Hiện khi có quyền |
|---|---|
| Xem tồn | Xem ở ACC83 Tổng hợp tồn kho hoặc ACC83N Tồn trên nhiều kho |
| Nhập mua | Thêm ở MH11 Chứng từ mua hàng |
| Điều chuyển | Nhận hàng ở KHO01 Chuyển kho |
| Giá bán | Thêm / sửa ở DM14 Bảng giá bán |
| Khuyến mại | Xem ở BH18 Chương trình khuyến mại |

- Ẩn ô chỉ để màn gọn: máy chủ vẫn kiểm quyền từng lệnh.
- Cả 5 ô đều có màn điện thoại. Đường dẫn khác dưới /m báo "Màn này dùng trên máy tính".
- Ô **Điều chuyển** có chấm số: số phiếu chuyển kho đã xuất tới shop còn chờ nhận.
- **Việc cần làm hôm nay** (chỉ hiện khi có việc): từng phiếu chờ nhận (chạm để mở màn nhận hàng; "Nhận tiếp" là phiếu đã nhận một phần) và **Hàng sắp hết hạn (≤ 30 ngày)** kèm số lô; chạm để mở danh sách.
- **Thanh dưới**: Trang chủ · Tồn · nút **Quét** ở giữa (mở camera, tra mã ở Xem tồn) · Phiếu (màn Điều chuyển, có chấm số chờ nhận) · Tôi. Tồn và Quét hiện theo ô Xem tồn, Phiếu theo ô Điều chuyển.
- **Tôi**: tài khoản, chi nhánh đang làm (**Đổi**), Hướng dẫn, Cài app ra màn hình chính, **Bản máy tính** (mở giao diện đầy đủ), Đăng xuất.

## Hàng sắp hết hạn
- Lô còn tồn tại shop, hết hạn trong 30 ngày tới (kể cả đã quá hạn), hạn sớm trước. Mỗi dòng: tên, mã, số lô, hạn dùng, còn bao nhiêu ngày, số tồn.
- Chạm một dòng để mở Xem tồn của mã đó. Cùng số với báo cáo lô theo hạn trên máy tính.

## Tự mở app trên điện thoại
<!-- [2026-12-24 11:39 AM kiennt] NT-HT-007 — GĐ3: hướng dẫn tự chuyển sang /m, camera, Điều chuyển, Giá bán, Nhập mua, Khuyến mại (đóng góp) -->
- Mở trang chủ hoặc trang đăng nhập của phần mềm trên điện thoại thì tự sang app cửa hàng. iPad, máy tính bảng không chuyển.
- Link màn máy tính (ví dụ link gửi qua tin nhắn) vẫn mở đúng màn máy tính, không bị chuyển.
- Bấm **Bản máy tính** thì máy đó thôi tự chuyển. Mở lại app (biểu tượng ngoài màn hình hoặc địa chỉ /m) thì bật lại.

## Quét mã bằng camera
- Ô mã hàng ở mọi màn có nút **Quét**: mở camera sau, đưa mã vạch vào khung. Đọc được EAN-13, EAN-8, UPC-A, Code 128.
- Máy phải đọc trùng hai lần mới nhận, tránh đọc nhầm khi mã mờ.
- Camera tra theo **mã hàng** (mã in trên tem là mã hàng của phần mềm). Mã vạch của nhà sản xuất chưa tra được.
- Trình duyệt hỏi quyền camera: chọn **Cho phép**. Lỡ chặn thì mở cài đặt trang của trình duyệt để bật lại. Camera chỉ chạy khi mở bằng https.
- Máy quét cầm tay vẫn dùng được như gõ phím.

## Xem tồn
<!-- [2026-12-24 12:05 PM kiennt] NT-HT-007 — GĐ2: hướng dẫn màn Xem tồn trên điện thoại (đóng góp) -->
- Gõ, dán hoặc **Quét** mã hàng rồi bấm **Xem**. Máy quét cầm tay cắm vào điện thoại cũng dùng được (máy quét gõ mã như bàn phím).
- Gõ sai / gõ thiếu: màn liệt kê các mã gần giống, chạm để xem.
- Màn hiện:

| Mục | Nghĩa | Cùng số với |
|---|---|---|
| Số lớn | Tồn tại chi nhánh đang làm tới hôm nay | ACC83 cột Tồn cuối |
| Đầu tháng | Tồn ngày 1 của tháng này | ACC83 cột Tồn đầu (kỳ tháng này) |
| Nhập chuyển | Số nhận chuyển kho trong tháng | ACC83 cột Nhập chuyển kho |
| Đang chuyển đến | Phiếu chuyển kho đã xuất tới chi nhánh này, chưa nhận đủ: số còn chờ nhận và số phiếu | danh sách KHO01, trạng thái chờ nhận |
| Lô gần hết hạn nhất | Lô còn hàng có hạn dùng gần nhất tại chi nhánh, số còn lại | KHO05 Tồn theo lô |
| Tồn ở nơi khác | Tồn tới hôm nay ở các chi nhánh khác bạn được xem | ACC83N |
| Cùng nhóm tại shop | Hàng cùng nhóm còn tồn tại chi nhánh, chạm để xem mã đó | ACC83 lọc theo nhóm |

- Số tính theo đơn vị nhỏ nhất, như báo cáo tồn.
- Mục nào tài khoản không có quyền xem thì mục đó báo "Không có quyền xem mục này", các mục khác vẫn hiện.
- Đường dẫn có mã đang xem (/m/xem-ton?ma=…): gửi link cho đồng nghiệp là mở đúng mã.

## Điều chuyển
- Thẻ **Chờ nhận**: phiếu chuyển kho (KHO01) đã xuất tới chi nhánh đang làm, chưa nhận đủ. Chạm phiếu để nhận hàng.
- Nhận hàng: quét hoặc gõ mã để đánh dấu đã kiểm từng dòng, sửa số thực nhận. Nhận thiếu / thừa phải ghi chú. Ngày nhận không trước ngày xuất. Bấm **Nhận đủ** để điền đủ số mọi dòng. **Ghi nhận hàng** là cùng lệnh Nhận hàng của KHO01.
- Thẻ **Đã xuất**: phiếu chi nhánh này đã chuyển đi, chỉ xem.
- Thẻ **Đề nghị**: đề nghị chuyển kho (KHO04) 60 ngày gần nhất. Nút **+ Đề nghị**: chọn chi nhánh nhận, quét mã, nhập số lượng (không quá tồn tại shop), gửi đề nghị.

## Giá bán
- Mặc định mở bảng giá gắn chi nhánh đang làm, không có thì bảng giá công ty. Đổi bảng ở ô **Bảng giá**.
- Tìm theo mã / tên (không dấu cũng được) hoặc quét mã. Mỗi mã một dòng theo đơn vị chính.
- Chạm dòng để sửa giá (chọn đơn vị nếu mã có nhiều đơn vị), **Ghi giá** là cùng lệnh của DM14. Cần nút sửa của DM14; bảng giá tự động chỉ xem.
- Người khác vừa sửa cùng giá thì máy báo, tải lại rồi sửa.

## Nhập mua
- Phiếu nhập mua (MH11) của chi nhánh đang làm. Chọn **Nhà cung cấp** trước để lấy đúng giá mua.
- Quét / gõ mã: thêm dòng với đơn vị mua mặc định, đơn giá theo giá nhà cung cấp và thuế suất như bản máy tính. Quét lại cùng mã thì cộng 1.
- Chạm dòng để sửa đơn vị, đơn giá, thuế suất, số lô, hạn dùng hoặc bỏ dòng. Nút − / + đổi số lượng.
- **Thông tin phiếu**: ngày hạch toán, kho nhập, giá gồm / chưa thuế (đổi được khi chưa có dòng), hoá đơn đi cùng hàng (số, ký hiệu, ngày) hoặc nhận sau, diễn giải.
- Không gửi được khi: chưa có nhà cung cấp, chưa có dòng, dòng số lượng 0, dòng hàng mua chưa chọn thuế suất. Đơn giá 0 chỉ cảnh báo.
- **Ghi nháp** lưu phiếu nháp. **Ghi sổ** (người có quyền duyệt MH11) hoặc **Gửi duyệt** (người có quyền gửi duyệt): máy chủ kiểm chính sách như bản máy tính, lỗi chặn hiện ngay, phiếu vẫn là nháp để sửa tiếp. Tổng tiền trên màn để xem, số ghi sổ do máy chủ tính.

## Khuyến mại
- Danh sách chương trình (BH18) áp cho chi nhánh đang làm hoặc mọi cửa hàng, chỉ xem.
- **Tạo chương trình** (cần quyền sửa cài đặt như BH18), 4 bước:

| Bước | Nội dung |
|---|---|
| 1 Loại | Loại chương trình (8 loại như BH18), mã TGS_MMYY_NN tự gợi ý, tên, mô tả, áp đồng thời |
| 2 Thời gian | Khoảng ngày, khung giờ, ngày trong tuần, loại đơn (bán lẻ / bán buôn / SO), kênh bán, tổng đơn tối thiểu, số đơn mỗi cửa hàng |
| 3 Đối tượng | Cửa hàng áp (mặc định chi nhánh đang làm), tối đa mỗi khách |
| 4 Cách tính | Bảng hàng / quà của loại, thêm bằng quét mã; ô riêng của voucher, combo, quà theo đơn, tặng món rẻ nhất |

- Bước còn lỗi có dấu chấm trên thanh bước, nút **Tiếp** khoá đến khi sửa xong. Bước 4 kiểm đúng như form BH18.
- **Ghi nháp**, **Gửi duyệt**; người có quyền duyệt chương trình thấy **Duyệt và phát hành**.
- Hạng thẻ, nhóm hàng, khách bắt buộc, hạch toán thủ công, ưu tiên, trần khuyến mại, đơn vị khác đơn vị nhỏ nhất, nhiều combo, chọn kênh cụ thể: sửa trên máy tính.

## Cài ra màn hình chính
- Android (Chrome): bấm **Cài** trên thẻ "Cài app ra màn hình chính".
- iPhone (Safari): bấm nút Chia sẻ, chọn **Thêm vào MH chính**.
- Đóng thẻ thì lần sau không hiện lại trên máy đó.

## Mất mạng
- Đầu màn hiện "Mất mạng". App không giữ số liệu (tồn, giá, phiếu) trên máy: có mạng lại mới thấy số. Máy chỉ lưu phần vỏ giao diện để mở nhanh.

## Đăng xuất
- Bấm **Đăng xuất** ở màn **Tôi**. Máy không giữ dữ liệu của người vừa đăng xuất.
