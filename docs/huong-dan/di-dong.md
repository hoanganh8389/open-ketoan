# App cửa hàng trên điện thoại
<!-- [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ1: hướng dẫn app cửa hàng /m (đăng nhập, chọn chi nhánh, trang chủ, cài ra màn hình chính) (đóng góp) -->

App cửa hàng là giao diện điện thoại của phần mềm kế toán, mở ở địa chỉ **/m** (ví dụ `https://<tên miền kế toán>/m`). Dùng chung tài khoản, chi nhánh và quyền với bản máy tính: số liệu, phiếu lập trên điện thoại giống hệt lập trên máy tính.

## Đăng nhập
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Chọn **Hồ sơ**: Kế toán, Nhân viên cửa hàng hoặc Kiểm soát nội bộ. Máy nhớ hồ sơ cho lần sau; bấm mũi tên ở màn đăng nhập để đổi. Hồ sơ không cấp quyền: làm được gì vẫn theo vai trò của tài khoản (HT12).
- Nhập **Mã đơn vị**, **Email**, **Mật khẩu** như trên máy tính. Mã đơn vị được nhớ cho lần sau.
- **Lưu đăng nhập**: tích thì máy nhớ email và mở lại app không phải đăng nhập. Bỏ tích thì đóng app rồi mở lại phải đăng nhập. Máy dùng chung nên bỏ tích.
- Có tài khoản trang quản trị bán hàng thì bấm **Đăng nhập bằng tài khoản cửa hàng**.
- Tài khoản còn mật khẩu tạm: phần mềm chuyển sang bản máy tính để đổi mật khẩu trước.

## Chọn chi nhánh làm việc
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Danh sách chỉ có các chi nhánh bạn được gán vai trò (HT12). Không được gán chi nhánh nào thì nhờ quản trị gán.
- Phiếu lập trên điện thoại tự điền chi nhánh này. Đổi bằng cách chạm tên chi nhánh ở đầu trang chủ, hoặc nút **Đổi** ở **Tôi**.

## Trang chủ
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Chạm **tên chi nhánh** ở đầu màn để đổi chi nhánh ngay tại chỗ.
- **Nghiệp vụ** có tối đa 6 ô, hiện theo quyền của bạn tại chi nhánh đang làm, giống nút trên màn máy tính:

| Ô | Hiện khi có quyền |
|---|---|
| Nhập mua | Thêm hoặc duyệt ở MH11 Chứng từ mua hàng |
| Tồn kho | Xem ở ACC83 Tổng hợp tồn kho hoặc ACC83N Tồn trên nhiều kho |
| Điều chuyển | Nhận hàng ở KHO01 Chuyển kho |
| Giá bán | Thêm / sửa ở DM14 Bảng giá bán |
| Khuyến mại | Xem ở BH18 Chương trình khuyến mại |
| Kiểm kê | Đếm ở KK03 Đếm kiểm kê |

- Ẩn ô chỉ để màn gọn: máy chủ vẫn kiểm quyền từng lệnh. Đường dẫn khác dưới /m báo "Màn này dùng trên máy tính".
- **Chờ bạn xử lý** chỉ hiện dòng có việc, chạm để mở đúng danh sách:

| Dòng | Đếm gì |
|---|---|
| Phiếu kiểm kê cần đếm | Nhiệm vụ đếm giao cho bạn hoặc giao chung cho cửa hàng, kèm hạn gần nhất |
| Phiếu nhập chờ ghi sổ | Phiếu nhập chờ duyệt, 3 tháng gần đây |
| Đã ghi sổ, thiếu hoá đơn | Phiếu đã ghi sổ chưa có số hoá đơn (trừ phiếu khai không hoá đơn), 3 tháng gần đây |
| Phiếu chuyển nhận lệch | Phiếu mới nhận một phần, kèm số còn thiếu |
| Phiếu chuyển chờ nhận | Phiếu đã xuất tới chi nhánh, chưa nhận lần nào |
| Khuyến mại chờ duyệt | Bản nháp đã gửi duyệt áp cho chi nhánh |
| Lô sắp hết hạn | Lô còn tồn, hết hạn trong 30 ngày tới (kể cả đã quá hạn) |

- **Thanh dưới**: Trang chủ, các màn chính bạn có quyền, và Tôi.
- **Tôi**: tài khoản, chi nhánh đang làm (**Đổi**), Hướng dẫn, Cài app ra màn hình chính, **Bản máy tính** (mở giao diện đầy đủ), Đăng xuất.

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

## Tồn kho
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Đầu màn là **giá trị tồn** của chi nhánh trong tháng: đầu kỳ, nhập, xuất, cuối kỳ (cùng số ACC83). Tài khoản không được xem giá trị thì phần này ẩn.
- Bên dưới là mọi mặt hàng của chi nhánh. Tìm theo mã hoặc tên (không dấu cũng được), hoặc **Quét** mã. Lọc **Sắp hết hạn** (trong 30 ngày) hoặc **Hết hàng**.
- Chạm một mặt hàng để xem **Chi tiết tồn**:

| Mục | Nghĩa | Cùng số với |
|---|---|---|
| Số lớn | Tồn tại chi nhánh đang làm tới hôm nay | ACC83 cột Tồn cuối |
| Đầu kỳ, Nhập, Xuất, Cuối kỳ | Số lượng từ ngày 1 của tháng này tới hôm nay | ACC83, kỳ tháng này |
| Giá trị tồn | Tiền của số tồn đó | ACC83 cột giá trị Tồn cuối |
| Đang chuyển đến | Phiếu chuyển kho đã xuất tới chi nhánh này, chưa nhận đủ | danh sách KHO01, trạng thái chờ nhận |
| Lô gần hết hạn nhất | Lô còn hàng có hạn dùng gần nhất tại chi nhánh | KHO05 Tồn theo lô |
| Tồn ở chi nhánh, kho khác | Tồn tới hôm nay ở các chi nhánh khác bạn được xem | ACC83N |
| Cùng nhóm hàng | Hàng cùng nhóm còn tồn tại chi nhánh, chạm để xem mã đó | ACC83 lọc theo nhóm |

- **Xin hàng về**: tích một hoặc nhiều nơi ở mục tồn nơi khác, bấm **Đề nghị điều chuyển**, nhập số lượng từng nơi rồi gửi. Mỗi nơi thành một đề nghị (KHO04). Tài khoản phải có quyền lập đề nghị tại nơi chuyển hàng đi; không có thì màn báo ngay ở nơi đó.
- Số tính theo đơn vị nhỏ nhất, như báo cáo tồn. Mục nào tài khoản không có quyền xem thì mục đó báo "Không có quyền xem mục này".
- Đường dẫn có mã đang xem (/m/xem-ton?ma=…): gửi link cho đồng nghiệp là mở đúng mã.

## Điều chuyển
<!-- [2026-12-30 04:31 PM kiennt] NT-HT-007 — sát bản vẽ đợt 1: hai thẻ Phiếu chuyển, Đề nghị; lập phiếu trên điện thoại (đóng góp) -->
- Thẻ **Phiếu chuyển**: phiếu chuyển kho (KHO01) chi nhánh đang làm gửi đi và nhận về trong 3 tháng gần đây, cộng mọi phiếu chưa nhận xong dù cũ hơn. Phiếu **Chờ nhận** và **Đang nhận** tới chi nhánh này xếp trên cùng, chạm để nhận hàng. Phiếu nhận thiếu ghi rõ thiếu bao nhiêu.
- Phiếu khác chạm để xem từng dòng: xuất, đã nhận, còn chờ, các lần nhận. Phiếu **Nháp** chỉ xem, duyệt xuất ở KHO01 trên máy tính.
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Nhận hàng: quét hoặc gõ mã để đánh dấu đã kiểm từng dòng, sửa số thực nhận. Dòng đã kiểm lên đầu, phần còn lại nằm ở **Chưa kiểm**; đếm đủ rồi thì bấm **Đánh dấu đủ** cho cả phần đó. Còn dòng chưa kiểm thì nút ở chân màn đưa tới đúng chỗ. Nhận thiếu / thừa phải ghi chú. Ngày nhận không trước ngày xuất. **Ghi nhận hàng** là cùng lệnh Nhận hàng của KHO01.
<!-- [2026-12-24 02:59 PM kiennt] NT-HT-007 — danh sách, chi tiết, sửa tiếp phiếu nháp; form khuyến mại đủ ô (đóng góp) -->
- Thẻ **Đề nghị**: đề nghị chuyển kho (KHO04) 60 ngày gần nhất, chạm để xem hàng đề nghị và phiếu chuyển đã lập.
- **+ Tạo phiếu**, chọn chiều ở đầu màn:
  - **Chuyển hàng đi**: phiếu chuyển kho từ kho mặc định của chi nhánh đang làm. Chọn **Nơi nhận**, ngày xuất, tìm hoặc quét mã, nhập số lượng (không quá tồn kho xuất). **Ghi nháp** chưa trừ tồn; **Xuất kho** trừ tồn ngay, chỉ hiện với người có quyền duyệt xuất.
  - **Xin hàng về**: đề nghị (KHO04) nơi khác chuyển hàng về chi nhánh đang làm. Chọn **Xin hàng từ**, nhập số lượng (không quá tồn nơi đó), **Gửi đề nghị**. Đề nghị không có nháp, được duyệt mới lập phiếu chuyển.
- Trang chủ báo **Phiếu chuyển nhận lệch** cho cả nơi gửi và nơi nhận.

## Giá bán
- Mặc định mở bảng giá gắn chi nhánh đang làm, không có thì bảng giá công ty. Đổi bảng ở ô **Bảng giá**.
- Tìm theo mã / tên (không dấu cũng được) hoặc quét mã. Mỗi mã một dòng theo đơn vị chính.
- Chạm dòng để sửa giá (chọn đơn vị nếu mã có nhiều đơn vị), **Ghi giá** là cùng lệnh của DM14. Cần nút sửa của DM14; bảng giá tự động chỉ xem.
- Người khác vừa sửa cùng giá thì máy báo, tải lại rồi sửa.

## Nhập mua
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Mở ô Nhập mua là **danh sách phiếu** (MH11) của chi nhánh đang làm. Lọc theo trạng thái hoặc **Thiếu hoá đơn** ở hàng nút trên, bấm **Đổi kỳ** để xem tháng khác hoặc 3 tháng gần đây. Chạm phiếu để xem chi tiết.
- Phiếu **Nháp** và **Chờ duyệt** sửa được trên điện thoại; sửa phiếu chờ duyệt thì phiếu về nháp. Phiếu chờ duyệt có nút **Ghi sổ** cho người có quyền duyệt MH11. Đơn vị bật các khâu duyệt phiếu nhập (nhận hàng, kiểm hoá đơn) thì nút **Ghi sổ** khoá cho tới khâu cuối, màn ghi rõ đang chờ khâu nào; các khâu giữa làm ở bản máy tính. Phiếu đang ở khâu giữa nằm trong lọc **Chờ duyệt**. Thiếu quyền làm việc nào thì nút của việc đó vẫn hiện nhưng khoá, kèm tên quyền còn thiếu để xin quản trị cấp. Phiếu điều chỉnh, mua dịch vụ, có chiết khấu cả phiếu, nhận ở nhiều chi nhánh: sửa trên máy tính. Các ô điện thoại không hiện được giữ nguyên khi sửa.
- **+ Phiếu nhập**: chọn **Nhà cung cấp** trước để lấy đúng giá mua. Thêm hàng ở ô **Thêm mã hàng, tên hàng** hoặc bấm nút quét: camera quét liên tục, mỗi lần đưa mã vào khung thêm một dòng, quét lại cùng mã thì cộng 1.
<!-- [2026-12-30 04:41 PM kiennt] NT-HT-007 — sát bản vẽ đợt 2: một màn cuộn, Ghi nháp · Gửi duyệt, hỏi trước khi thoát (đóng góp) -->
- Dòng mới lấy đơn vị mua mặc định, đơn giá theo giá nhà cung cấp và thuế suất như bản máy tính. Mở dòng để sửa số lượng, số lô, hạn dùng, đơn vị, đơn giá, thuế suất hoặc bỏ dòng.
- Mọi thông tin nằm trên một màn cuộn. **Chứng từ**: ngày hạch toán, ngày chứng từ, kho; **Hoá đơn**: nhập đủ ký hiệu, số, ngày, hoặc tích **Nhận sau**. Hai mục gấp ở cuối: loại đơn giá gồm / chưa thuế (đổi được khi chưa có dòng); diễn giải, người giao, nhân viên mua.
- **Số lô, hạn dùng** có dấu * khi mặt hàng thuộc chính sách mua hàng "Theo dõi lô, hạn sử dụng", như bản máy tính. Mặt hàng khác để trống được.
- **Thanh toán**: gõ **Số ngày nợ** thì ra hạn thanh toán và ngược lại; hạn rơi vào ngày nghỉ thì sang ngày làm việc kế tiếp, như bản máy tính. Để trống thì theo điều khoản của nhà cung cấp.
- Không ghi được khi: chưa có nhà cung cấp, chưa có dòng, dòng số lượng 0, dòng hàng mua chưa chọn thuế suất. **Gửi duyệt** cần thêm đủ hoá đơn (hoặc Nhận sau) và đủ số lô, hạn dùng của hàng bắt buộc; lý do chưa gửi được ghi ngay trên nút. Đơn giá 0 chỉ cảnh báo.
- **Ghi nháp** lưu phiếu nháp. **Gửi duyệt** (người có quyền gửi duyệt) chuyển phiếu sang Chờ duyệt. **Ghi sổ** nằm ở phiếu chờ duyệt, cho người có quyền duyệt MH11: máy chủ kiểm chính sách như bản máy tính, lỗi chặn hiện ngay. Tổng tiền trên màn để xem, số ghi sổ do máy chủ tính.

## Khuyến mại
<!-- [2026-12-24 05:13 PM kiennt] NT-HT-007 — theo thiết kế mới (đóng góp) -->
- Mở ô Khuyến mại là **danh sách chương trình** (BH18) áp cho chi nhánh đang làm hoặc mọi chi nhánh: **Đang chạy**, **Chờ duyệt**, **Sắp chạy**, **Nháp** (gồm bị từ chối), **Đã hết**. Chạm để xem chi tiết.
- Bản **Chờ duyệt**: người có quyền duyệt chương trình thấy **Từ chối** (phải ghi lý do; không tự từ chối bản mình lập) và **Duyệt và phát hành**. Duyệt là phát hành luôn cho các chi nhánh ghi trên bản.
- Bản **Nháp** hoặc **Bị từ chối** có nút **Sửa tiếp** (cần quyền sửa cài đặt). Chương trình đã phát hành chỉ xem.
- **+ Tạo chương trình** (cần quyền sửa cài đặt như BH18) là một màn cuộn:

| Phần | Nội dung |
|---|---|
| Loại, chung | Loại chương trình (8 loại như BH18), mã TGS_MMYY_NN tự gợi ý, tên, mô tả, áp đồng thời |
| Thời gian, đơn | Khoảng ngày, khung giờ, ngày trong tuần, loại đơn (bán lẻ / bán buôn / đơn đặt), kênh bán, tổng đơn tối thiểu, số đơn |
| Đối tượng | Chi nhánh áp (mặc định chi nhánh đang làm, **để trống là mọi chi nhánh**), hạng thẻ, thông tin khách bắt buộc |
| Hạch toán, nâng cao | Hạch toán thủ công, ưu tiên, trần khuyến mại, lượt mỗi khách |
| Hạn mức | Số lượng tối đa và ngân sách của cả chương trình; hạn mức riêng từng chi nhánh khai trên máy tính |
| Cách tính | Dòng cuối, chạm để mở bảng: hàng / quà của loại, đơn vị tính, lọc hạn dùng / lô, Xuất VAT, nhiều combo mua – tặng, nhiều mức giảm; ô riêng của voucher, quà theo đơn, tặng món rẻ nhất |

- **Ghi nháp** hoặc **Gửi duyệt** mà còn thiếu thì màn cuộn tới đúng phần thiếu và nêu lỗi. Đã ghi nháp thì không đổi mã.

## Kiểm kê
<!-- [2026-12-31 02:39 PM kiennt] NT-HT-007 — bỏ chia khu vực, thêm phiếu đã kiểm (đóng góp) -->
Màn không hiện tồn sổ. Nhiệm vụ do kế toán lập ở KK01; cách đối chiếu, chốt xem [Kiểm kê trên điện thoại và kiểm soát nội bộ](kiem-ke-ksnb.md).

1. Chạm ô **Kiểm kê**, chọn nhiệm vụ, bấm **Bắt đầu đếm**. Máy mở danh sách mặt hàng, thẻ **Chưa đếm** và **Đã đếm**.
2. Tìm theo tên hoặc mã rồi bấm **Đếm**, hoặc bấm **Quét** ở ô tìm để quét mã vạch. Không quét được thì nhập mã hàng / 6 số cuối.
3. Nhập số thùng và số lẻ. **Lưu** thì về danh sách, **Lưu và quét tiếp** thì mở lại camera.
4. Mặt hàng đã đếm (quét lại, hoặc chạm ở thẻ Đã đếm) thì máy hỏi **Cộng thêm số mới** (hàng bày ở nhiều chỗ) hay **Đếm lại, thay số cũ**.
5. Mặt hàng có trên kệ nhưng không thuộc nhiệm vụ: **Hàng ngoài danh sách**. Mã lạ thì phải chụp ảnh. Việc này cần có mạng.
6. Đếm hết thì bấm **Nộp kết quả**. Còn mặt hàng chưa đếm thì máy liệt kê ra: đếm nốt, hoặc bấm **Không tìm thấy** (ghi số 0). Nộp rồi thì không sửa được.

- **Xem lại phiếu đã nộp:** thẻ **Đã kiểm** ở màn Kiểm kê, gồm phiếu nộp trong 90 ngày gần nhất, mới trước. Chạm một phiếu để xem số đã đếm, người đếm, giờ nộp. Phiếu đang chờ đếm lần hai chỉ người đếm lần đầu xem được.

| Trạng thái ở Đã kiểm | Trạng thái ở KK01 |
|---|---|
| Chờ đếm lần hai | Chờ đếm lần hai |
| Chờ duyệt | Chờ chốt |
| Đã duyệt | Đã chốt, Đã lập biên bản, Hoàn thành |

- **Nhiều người cùng đếm một nhiệm vụ:** chia nhau mặt hàng. Hai người cùng đếm một mặt hàng thì máy chỉ nhận người gửi trước và báo người sau số nào chưa được ghi; muốn góp thêm thì chọn **Cộng thêm số mới**.
- **Đếm lần hai:** mặt hàng lệch nhiều do người khác đếm lại (ai đã góp số lần đầu thì không đếm được), bắt buộc chụp ảnh vị trí hàng trên kệ.
- **Mất mạng** vẫn đếm được. Số đếm nằm trên máy, góc trên ghi còn bao nhiêu lần chờ gửi, có mạng thì tự gửi. Phải gửi hết mới nộp được. Mở lại app từ đầu lúc đang mất mạng thì chưa thấy nhiệm vụ, nhưng số đã đếm vẫn còn.

## Cài ra màn hình chính
- Android (Chrome): bấm **Cài** trên thẻ "Cài app ra màn hình chính".
<!-- [2026-12-24 03:39 PM kiennt] NT-HT-007 — các bước trên iPhone theo bản iOS (đóng góp) -->
- iPhone: không có nút Cài, phải mở bằng **Safari** rồi thêm bằng tay (trang cài app chỉ từng bước, có hình nút):
  1. Bấm nút **Chia sẻ (Share)** ở thanh dưới. iOS 26 trở lên: bấm **⋯** ở góc dưới bên phải trước, rồi chọn **Chia sẻ (Share)**.
  2. Kéo xuống, chọn **Thêm vào MH chính (Add to Home Screen)**. Không thấy thì bấm **Xem thêm (View More)**.
  3. Có mục **Mở dưới dạng ứng dụng web (Open as Web App)** thì để bật, rồi bấm **Thêm (Add)**.
- iPhone đang mở bằng trình duyệt khác: trang cài app có nút chép đường dẫn để dán vào Safari.
- Đóng thẻ thì lần sau không hiện lại trên máy đó.

## Thoát khi chưa lưu
<!-- [2026-12-30 04:41 PM kiennt] NT-HT-007 — hỏi trước khi thoát (đóng góp) -->
- Phiếu nhập, chương trình khuyến mại, phiếu điều chuyển đang nhập dở mà bấm nút về hoặc vuốt lùi thì máy hỏi: **Ghi nháp**, **Bỏ, thoát** hoặc **Ở lại**. Chưa đủ thông tin để ghi nháp thì tấm hỏi nêu còn thiếu gì. Đề nghị xin hàng không có nháp nên chỉ có Bỏ hoặc Ở lại.
- Tấm hỏi đang mở mà vuốt lùi thêm lần nữa là thoát, không lưu.

## Mất mạng
- Đầu màn hiện "Mất mạng". App không giữ số liệu (tồn, giá, phiếu) trên máy: có mạng lại mới thấy số. Máy chỉ lưu phần vỏ giao diện để mở nhanh. Riêng số đếm kiểm kê chưa gửi thì giữ trên máy tới khi có mạng.

## Đăng xuất
- Bấm **Đăng xuất** ở màn **Tôi**. Máy không giữ dữ liệu của người vừa đăng xuất.
