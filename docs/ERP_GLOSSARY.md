# Bộ thuật ngữ nghiệp vụ ERP

<!-- [2026-11-30 03:30 AM Nguyễn Văn Thủy] HD — chuẩn hoá thuật ngữ giao diện theo ngôn ngữ kế toán, kinh doanh, quản trị (bản đề xuất chờ duyệt) (đóng góp) -->

**Trạng thái: BẢN ĐỀ XUẤT, chờ duyệt.** Sau khi duyệt, toàn bộ giao diện đổi đồng bộ theo tài liệu này: ưu tiên Hợp đồng và Mua hàng, sau đó tới các phân hệ khác. Chức năng mới phải tra tài liệu này trước khi đặt tên.

## 1. Nguyên tắc

1. Dùng thuật ngữ chuyên ngành kế toán, kinh doanh, tài chính, quản trị doanh nghiệp Việt Nam. Không dùng văn nói, không dùng cách xưng hô cá nhân như "của tôi", "mình".
2. Một khái niệm chỉ có một tên gọi trên toàn hệ thống, và mọi phân hệ dùng cùng tên đó.
3. Giữ nguyên các tên nghiệp vụ kế toán viên đã quen: Nhập mua, Ghi sổ, Nháp, Phiếu nhập kho, Công nợ phải trả, Chiết khấu thương mại, Hoá đơn đầu vào.
4. Không đưa thuật ngữ kỹ thuật (backend, mã khoá, tên bảng) lên giao diện.
5. Không tự đặt thuật ngữ mới khi đã có thuật ngữ chuyên ngành phù hợp.
6. Đặt tên:
   - Tên chức năng là cụm danh từ nghiệp vụ ngắn gọn.
   - Tên báo cáo nêu rõ đối tượng, nội dung và mục đích.
   - Nút thao tác là động từ nghiệp vụ.
7. Thông báo lỗi nêu rõ điều kiện chưa đáp ứng và hướng xử lý. Giải thích dài đưa vào tooltip (dấu ?) hoặc tài liệu hướng dẫn.
8. Chỉ đổi **tên hiển thị**. Không đổi database, mã màn hình, API, mã trạng thái hay logic nghiệp vụ.
9. Viết tắt:
   - Trên giao diện viết đầy đủ "nhà cung cấp" và "hợp đồng".
   - "NCC" và "HĐ" chỉ dùng ở tiêu đề cột hẹp, có tooltip ghi đầy đủ.

## 2. Bộ thuật ngữ chuẩn

| Khoá | Tên hiển thị chuẩn | Định nghĩa nghiệp vụ | Phạm vi | Tên cũ thay thế | Quy tắc sử dụng |
|---|---|---|---|---|---|
| `hop-dong` | Hợp đồng | Thoả thuận mua bán đã ký giữa đơn vị ký kết và nhà cung cấp | Toàn hệ thống | — | Không viết tắt trên tiêu đề màn |
| `don-vi-ky-ket` | Đơn vị ký kết | Đơn vị đứng tên ký hợp đồng (Công ty hoặc chi nhánh được uỷ quyền) | Hợp đồng | Đơn vị ký | — |
| `thoi-han-hieu-luc` | Thời hạn hiệu lực | Khoảng từ ngày hiệu lực đến ngày hết hiệu lực | Hợp đồng | Hiệu lực, Hiệu lực từ – đến | Ô nhập tách thành *Hiệu lực từ ngày* và *Hiệu lực đến ngày* |
| `gia-tri-hop-dong` | Giá trị hợp đồng | Tổng giá trị cam kết, chưa thuế GTGT | Hợp đồng | Giá trị dự kiến | Kiểu: *Giá trị dự kiến* (cảnh báo) / *Giá trị tối đa* (chặn) |
| `dieu-khoan-hop-dong` | Điều khoản hợp đồng | Các điều kiện thương mại hệ thống dùng để tính toán và kiểm soát | Hợp đồng | Điều khoản mua hàng | Mỗi điều khoản chỉ khai ở một nơi |
| `thoi-han-thanh-toan` | Thời hạn thanh toán | Số ngày và mốc tính hạn trả nợ cho nhà cung cấp | Hợp đồng, chứng từ | Hạn thanh toán, Hạn TT, Điều khoản thanh toán | Dạng hiển thị: "30 ngày kể từ ngày hoá đơn" |
| `han-muc-cong-no` | Hạn mức công nợ | Dư nợ phải trả tối đa được phép | Hợp đồng, đơn vị | Hạn mức nợ, Hạn mức công nợ tổng | Hạn mức của đơn vị là phần được phân bổ từ hạn mức hợp đồng |
| `dieu-kien-giao-nhan` | Điều kiện giao nhận | Địa điểm và phương thức giao nhận hàng | Hợp đồng | Địa điểm giao hàng, Giao hàng tại | — |
| `chi-phi-van-chuyen` | Chi phí vận chuyển | Bên chịu chi phí vận chuyển | Hợp đồng | Vận chuyển | Giá trị: *Bên bán chịu* / *Bên mua chịu* |
| `dieu-kien-doi-tra` | Điều kiện đổi trả | Tỷ lệ tối đa và thời hạn được trả lại hàng | Hợp đồng | Đổi trả | Dạng hiển thị: "Tối đa 20% giá trị, trong 10 ngày" |
| `lai-cham-thanh-toan` | Lãi chậm thanh toán | Lãi suất áp dụng trên khoản nợ quá hạn | Hợp đồng | Lãi chậm trả | — |
| `dieu-khoan-bo-sung` | Điều khoản bổ sung | Nội dung thoả thuận chưa có trường riêng; chỉ lưu trữ và in, không tham gia tính toán | Hợp đồng | Thoả thuận bổ sung, Điều khoản khác | Đã có trường riêng thì không khai lại ở đây |
| `ho-so-dinh-kem` | Hồ sơ đính kèm | Bản hợp đồng, phụ lục, biên bản đã ký | Hợp đồng | Tệp hợp đồng, Tệp & nhật ký | — |
| `dieu-chinh-hop-dong` | Điều chỉnh hợp đồng | Thay đổi nội dung hợp đồng đã duyệt, có ngày áp dụng, lý do, phê duyệt; hệ thống tự lập phụ lục | Hợp đồng | Phụ lục, điều chỉnh; Lập phụ lục; Sửa (hợp đồng đã duyệt) | Hợp đồng nháp dùng nút *Sửa*; đã duyệt dùng nút *Điều chỉnh* |
| `phu-luc` | Phụ lục hợp đồng | Văn bản ghi nhận một lần điều chỉnh đã duyệt | Hợp đồng | — | Chỉ hiển thị trong *Lịch sử điều chỉnh* |
| `lich-su-dieu-chinh` | Lịch sử điều chỉnh | Danh sách các lần điều chỉnh: nội dung, ngày áp dụng, người duyệt | Hợp đồng | Lịch sử thay đổi | — |
| `thanh-ly` | Thanh lý hợp đồng | Chấm dứt hợp đồng sau khi kiểm tra nghĩa vụ còn lại | Hợp đồng | — | Là một thao tác có xác nhận, không phải một ô tích |
| `pham-vi-ap-dung` | Phạm vi áp dụng | Các đơn vị được thực hiện hợp đồng | Hợp đồng | Chi nhánh áp dụng, Chi nhánh (thẻ) | — |
| `dang-ky-thuc-hien` | Đăng ký thực hiện hợp đồng | Đề nghị của đơn vị về hạn mức, thời hạn thanh toán, chính sách áp dụng; HO phê duyệt | Hợp đồng, đơn vị | Đăng ký áp dụng (của đơn vị) | Nút: *Đăng ký thực hiện* |
| `tinh-trang-dang-ky` | Tình trạng đăng ký | Số đơn vị đã được duyệt đăng ký / số đơn vị trong phạm vi | Danh sách hợp đồng | CN đăng ký | — |
| `dieu-kien-ap-dung-chung` | Điều kiện áp dụng chung | Giá, chính sách, điều khoản HO thiết lập, áp dụng cho mọi đơn vị trong phạm vi | Hợp đồng | Khung HO, Theo khung công ty | — |
| `ap-dung-chinh-sach-chung` | Áp dụng chính sách chung | Đơn vị dùng chung chính sách đơn vị khác đã thiết lập (một bản) | Chính sách | Áp chung | — |
| `sao-chep-chinh-sach` | Sao chép chính sách | Tạo bản chính sách riêng của đơn vị từ chính sách có sẵn | Chính sách | Sao chép riêng, Sao chép để khai riêng | — |
| `chinh-sach-rieng` | Chính sách riêng của đơn vị | Chính sách chỉ áp dụng cho một đơn vị | Chính sách | Khai riêng, Của tôi | Nút: *Thiết lập chính sách riêng* |
| `du-dieu-kien-thuc-hien` | Đủ điều kiện thực hiện | Hợp đồng đang hiệu lực, đã thiết lập giá mua, có đơn vị được duyệt đăng ký | Hợp đồng | Sẵn sàng mua | Tách khỏi trạng thái hiệu lực |
| `thuc-hien-hop-dong` | Tình hình thực hiện hợp đồng | Giá trị đã thực hiện, hạn mức còn lại, công nợ, ưu đãi | Hợp đồng, báo cáo | Thực hiện, Xem thực hiện | Thẻ trong hợp đồng: *Thực hiện hợp đồng* |
| `gia-tri-da-thuc-hien` | Giá trị đã thực hiện | Giá trị nhập mua trừ trả lại theo hợp đồng, chưa thuế | Thực hiện hợp đồng | Đã mua, Đã nhận | — |
| `han-muc-mua-con-lai` | Hạn mức mua hàng còn lại | Giá trị hợp đồng trừ giá trị đã thực hiện | Thực hiện hợp đồng | Còn được mua | — |
| `cong-no-phai-tra` | Công nợ phải trả | Số dư phải trả nhà cung cấp theo sổ | Toàn hệ thống | Còn nợ, Còn phải trả, Đang nợ | — |
| `han-muc-kha-dung` | Hạn mức khả dụng | Hạn mức công nợ trừ công nợ phải trả và giá trị đơn đặt hàng chưa thực hiện | Đơn vị, chứng từ | Có thể dùng, Có thể sử dụng, Còn dùng được | — |
| `uu-dai-duoc-huong` | Giá trị ưu đãi được hưởng | Chiết khấu, thưởng, hàng tặng đạt điều kiện | Chính sách | Ưu đãi được hưởng, Được hưởng | — |
| `uu-dai-con-phai-nhan` | Giá trị ưu đãi còn phải nhận | Ưu đãi đã xác nhận nhưng chưa ghi nhận giảm công nợ hoặc chưa nhận hàng | Chính sách | Còn phải nhận, Ưu đãi chưa nhận | — |
| `giao-dich-ngoai-hop-dong` | Giao dịch ngoài hợp đồng | Giá mua, chính sách, chứng từ không gắn hợp đồng | Mua hàng | Không theo hợp đồng | — |
| `mua-hang-phat-sinh` | Mua hàng phát sinh | Hồ sơ mua hàng với nhà cung cấp chưa ký hợp đồng khung, có hạn mức mỗi giao dịch, HO phê duyệt | Mua hàng | Mua lẻ, Hồ sơ mua lẻ | — |
| `chung-tu-khong-dap-ung` | Chứng từ không đáp ứng điều kiện | Chứng từ vi phạm quy tắc kiểm soát hợp đồng | Kiểm soát | Phiếu vi phạm | — |
| `nghiep-vu-can-xu-ly` | Nghiệp vụ cần xử lý | Danh sách việc chờ người dùng thực hiện hoặc phê duyệt | Toàn hệ thống | Việc cần làm | — |
| `che-do-xem` | Chế độ xem | Biểu mẫu đang hiển thị, chưa cho sửa | Toàn hệ thống | Đang xem | — |
| `luu-nhap` | Lưu nháp | Lưu chứng từ ở trạng thái Nháp, chưa gửi duyệt | Toàn hệ thống | Ghi nháp | Nút lưu chính vẫn là *Ghi* |
| `lam-moi` | Làm mới | Tải lại dữ liệu mới nhất | Toàn hệ thống | Nạp | — |
| `nhom-theo` | Nhóm theo | Gộp dòng trên bảng theo một cột | Toàn hệ thống | Gom nhóm | — |

### Trạng thái

| Đối tượng | Bộ trạng thái chuẩn | Thay cho |
|---|---|---|
| Chứng từ | Nháp · Chờ duyệt · Đã duyệt · Đã huỷ | (giữ nguyên) |
| Hợp đồng | Nháp · Chờ duyệt · Đang hiệu lực · Sắp hết hiệu lực · Hết hiệu lực · Đã thanh lý · Đã huỷ | Sắp hết hạn, Hết hạn |
| Đăng ký thực hiện | Chưa đăng ký · Nháp · Chờ duyệt · Đã duyệt · Đã huỷ | Đang áp |
| Chính sách | Đang áp dụng · Ngừng áp dụng · Hết hiệu lực | Đang áp, không áp |
| Đơn đặt hàng | Chờ giao hàng · Giao một phần · Hoàn tất | Chờ giao, Đã nhận đủ |
| Mức kiểm soát | Không kiểm soát · Cảnh báo · Chặn phê duyệt | Không kiểm, Chặn duyệt |

## 3. Bảng đối chiếu: phân hệ Hợp đồng và Mua hàng

Cột *Nguồn*:
- **YC**: theo danh sách bạn đề xuất.
- **ĐX**: Claude đề xuất thêm cùng nguyên tắc. Cần bạn duyệt.
- **CHỐT**: có hai phương án, cần bạn chọn.

### 3.1. Menu và tên màn hình

| Mã | Hiện tại | Đề xuất | Nguồn | Ghi chú |
|---|---|---|---|---|
| MH29 | Hợp đồng mua hàng | Hợp đồng mua hàng | — | Giữ nguyên |
| MH37 | Hợp đồng của tôi / Hợp đồng của chi nhánh | Hợp đồng theo đơn vị | YC · **CHỐT** | Danh sách gửi đề xuất hai tên: *Hợp đồng theo đơn vị* và *Hợp đồng áp dụng tại chi nhánh*. Một khái niệm chỉ một tên, nên chọn *Hợp đồng theo đơn vị* vì màn dùng cho cả chi nhánh và cửa hàng |
| MH01 | Nhà cung cấp mua hàng | Hồ sơ nhà cung cấp | ĐX | Tiêu đề trang đang là "Hồ sơ nhà cung cấp"; menu nên dùng cùng tên |
| MH36 | Rà soát phiếu mua theo hợp đồng | Rà soát chứng từ không đáp ứng điều kiện hợp đồng | YC | — |
| MH35 | Tình hình thực hiện hợp đồng mua hàng | (giữ) | — | — |
| MH32 | Tình hình thực hiện chính sách mua hàng | (giữ) | YC | Thay cho "Chính sách được hưởng" ở mọi chỗ |
| MH33 | Tổng hợp chính sách theo hợp đồng | (giữ) | — | — |
| MH34 | Đối chiếu giá mua theo hợp đồng | (giữ) | — | — |
| MH30 | Công nợ theo hợp đồng | Công nợ phải trả theo hợp đồng | ĐX | — |
| MH05 | Công nợ NCC | Công nợ phải trả nhà cung cấp | ĐX | — |
| MH22 | Hoá đơn đầu vào của NCC | Hoá đơn đầu vào | ĐX | Bỏ chữ thừa |
| — | Đối chiếu đơn đặt ↔ phiếu nhập | Đối chiếu đơn đặt hàng và phiếu nhập kho | ĐX | Bỏ ký hiệu ↔ |
| — | Hiểu hàng hoá và giá vốn | Phân tích hàng hoá và giá vốn | ĐX | "Hiểu" là văn nói |
| — | Tổng quan & dữ liệu mẫu | Tổng quan và dữ liệu mẫu | ĐX | Không dùng ký hiệu & trong tên |
| — | Lô & hạn dùng | Lô và hạn sử dụng | ĐX | — |
| — | BC nhập xuất tồn hàng hoá | Báo cáo nhập – xuất – tồn hàng hoá | ĐX | Không viết tắt BC |
| — | Tồn max (kế toán mua hàng) | Định mức tồn kho tối đa | ĐX | "max" là từ tiếng Anh |
| — | Phiếu đăng ký tồn max (shop) | Phiếu đăng ký định mức tồn kho tối đa | ĐX | "shop" → cửa hàng |
| — | Chuyển hàng xuống shop | Điều chuyển hàng về cửa hàng | ĐX | — |
| — | Cơ sở dữ liệu mua hàng | Danh mục mua hàng | ĐX · **CHỐT** | "Cơ sở dữ liệu" là thuật ngữ kỹ thuật. Cần xem màn này chứa gì trước khi chốt |
| — | Nghiệp vụ IT (riêng) | Công cụ quản trị hệ thống | ĐX · **CHỐT** | Cân nhắc ẩn khỏi menu người dùng nghiệp vụ |
| — | Tính thưởng cuối kỳ | Tính chiết khấu, thưởng cuối kỳ | ĐX | Cùng tên với loại chứng từ |
| — | Hay dùng | Thường dùng | ĐX | Thanh trên cùng |

### 3.2. Chi tiết hợp đồng

| Vị trí | Hiện tại | Đề xuất | Nguồn |
|---|---|---|---|
| Thẻ 1 | Hợp đồng / Thông tin | Thông tin hợp đồng | YC |
| Thẻ 2 | Giá & chính sách | Giá và chính sách | YC · **CHỐT** |
| Thẻ 3 | Chi nhánh | Phạm vi áp dụng | YC |
| Thẻ 4 | Xem thực hiện ›, Thực hiện | Thực hiện hợp đồng | YC |
| Nút (đã duyệt) | Sửa / Điều chỉnh | Điều chỉnh | YC |
| Nút (nháp) | Sửa | Sửa | — |
| Trường | Đơn vị ký | Đơn vị ký kết | YC |
| Trường | Hiệu lực từ – đến | Thời hạn hiệu lực | YC |
| Trường | Giá trị dự kiến | Giá trị hợp đồng | YC |
| Trường | Kiểu giá trị: Dự kiến / Hạn mức cứng | Kiểu giá trị: Giá trị dự kiến / Giá trị tối đa | ĐX |
| Nhóm | Điều khoản mua hàng / Thanh toán & công nợ / Đổi trả | Điều khoản hợp đồng | YC |
| Trường | Hạn thanh toán, Điều khoản thanh toán | Thời hạn thanh toán | YC |
| Trường | Hạn mức công nợ (cả hợp đồng) | Hạn mức công nợ | YC |
| Trường | Giao hàng tại, Địa điểm giao hàng | Điều kiện giao nhận | YC |
| Trường | Vận chuyển: NCC chịu phí | Chi phí vận chuyển: Bên bán chịu | YC |
| Trường | Đổi trả tối đa %, Đổi trả trong (ngày) | Điều kiện đổi trả | YC |
| Nhóm | Thoả thuận bổ sung | Điều khoản bổ sung | YC |
| Nhóm | Tệp hợp đồng | Hồ sơ đính kèm | YC |
| Menu ⋯ | Lịch sử điều chỉnh, Nhật ký | Lịch sử điều chỉnh, Nhật ký nghiệp vụ | ĐX |
| Hộp thoại | Xác nhận điều chỉnh hợp đồng | Xác nhận điều chỉnh hợp đồng | — |
| Hộp thoại | Hiệu lực từ (*) | Ngày áp dụng | ĐX |
| Hộp thoại | Lý do điều chỉnh | Lý do điều chỉnh | — |
| Nhãn | Sẵn sàng mua / Chưa sẵn sàng | Đủ điều kiện thực hiện / Chưa đủ điều kiện thực hiện | ĐX |
| Thông báo | Chưa khai giá | Chưa thiết lập giá mua | YC |
| Thông báo | Chưa khai chính sách | Chưa thiết lập chính sách | YC |

### 3.3. Danh sách hợp đồng

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| CN đăng ký | Tình trạng đăng ký | YC |
| Hết hạn (cột) | Hiệu lực đến | ĐX |
| Sắp / đã hết hạn (thẻ lọc) | Sắp hết hiệu lực | ĐX |
| Chờ xử lý | Nghiệp vụ cần xử lý | YC |
| Thêm hợp đồng | Thêm hợp đồng | — |

### 3.4. Phạm vi áp dụng và đăng ký thực hiện

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Đăng ký áp dụng của đơn vị, Đăng ký | Đăng ký thực hiện hợp đồng | YC |
| Theo khung công ty | Áp dụng theo hợp đồng | YC |
| Khung HO | Điều kiện áp dụng chung | YC |
| Áp chung | Áp dụng chính sách chung | YC |
| Sao chép riêng | Sao chép chính sách | YC |
| Khai riêng, Của tôi | Thiết lập chính sách riêng | YC |
| Theo công ty (nhóm chính sách) | Chính sách áp dụng chung | ĐX |
| Chi nhánh khác đã khai | Chính sách của đơn vị khác | ĐX |
| Hạn mức của tôi | Hạn mức công nợ của đơn vị | ĐX |
| Giá trị được phân bổ, Phân bổ | Giá trị phân bổ | ĐX |
| Hạn mức mua hàng / kỳ | Hạn mức mua hàng theo kỳ | ĐX |
| Hạn mức đặt hàng | Hạn mức đơn đặt hàng chưa thực hiện | ĐX |
| Gửi duyệt | Gửi duyệt | — |
| Ghi nháp | Lưu nháp | YC |

### 3.5. Thực hiện hợp đồng (chỉ tiêu)

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Đã mua, Đã nhận | Giá trị đã thực hiện | ĐX |
| Còn được mua | Hạn mức mua hàng còn lại | YC |
| Còn nợ, Còn phải trả, Đang nợ | Công nợ phải trả | YC |
| Có thể dùng, Có thể sử dụng | Hạn mức khả dụng | YC |
| Ưu đãi được hưởng | Giá trị ưu đãi được hưởng | ĐX |
| Ưu đãi còn nhận, Còn phải nhận | Giá trị ưu đãi còn phải nhận | YC |
| Đã nhận (ưu đãi) | Giá trị ưu đãi đã ghi nhận | ĐX |
| Chính sách được hưởng | Tình hình thực hiện chính sách mua hàng | YC |

### 3.6. Thanh lý

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Đơn hàng chưa hoàn thành | Đơn đặt hàng chưa hoàn tất | ĐX |
| Hàng chưa đối soát | Phiếu nhập kho chưa đối chiếu hoá đơn | ĐX |
| Công nợ còn lại | Công nợ phải trả | ĐX |
| Ưu đãi chưa nhận | Giá trị ưu đãi còn phải nhận | ĐX |
| Gửi duyệt thanh lý | Gửi duyệt thanh lý | — |

### 3.7. Loại chứng từ mua hàng

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Đơn đặt hàng · Nhập mua · Trả hàng NCC · Đổi hàng NCC | Đơn đặt hàng · Nhập mua · Trả lại hàng mua · Đổi hàng mua | ĐX · **CHỐT** — "Trả lại hàng mua" là thuật ngữ kế toán; có thể giữ "Trả hàng nhà cung cấp" |
| Nhận quà (không HĐ) | Nhận hàng khuyến mại ngoài hợp đồng | ĐX |
| Xuất quà tặng | Xuất hàng khuyến mại | ĐX |
| Chi phí mua hàng | (giữ) | — |
| Thưởng / CK cuối kỳ | Chiết khấu thương mại, thưởng cuối kỳ | ĐX |
| Ứng trước NCC | Ứng trước cho nhà cung cấp | ĐX |
| Trả tiền NCC | Trả tiền nhà cung cấp | ĐX |
| Mua lẻ, Hồ sơ mua lẻ | Mua hàng phát sinh | YC |
| Không theo hợp đồng | Giao dịch ngoài hợp đồng | YC |

### 3.8. Loại chính sách mua hàng

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Chiết khấu thương mại trên đơn | (giữ) | — |
| Chiết khấu theo mã hàng (bảng nhiều mã) | Chiết khấu theo mặt hàng | ĐX |
| Chiết khấu theo bậc số lượng | (giữ) | — |
| Chiết khấu thanh toán (CKTT) | Chiết khấu thanh toán | ĐX |
| Khuyến mại mua X tặng Y | Khuyến mại hàng tặng (mua X tặng Y) | ĐX |
| Thưởng doanh số theo kỳ | (giữ) | — |
| Thưởng theo chỉ tiêu nhãn | Thưởng theo chỉ tiêu nhãn hàng | ĐX |
| Thưởng theo giai đoạn trong tháng | (giữ) | — |
| Theo dõi lô / hạn dùng | Theo dõi lô, hạn sử dụng | ĐX |
| Ngân sách quà tặng theo chương trình | Ngân sách hàng khuyến mại theo chương trình | ĐX |

### 3.9. Kiểm soát (Cài đặt mua hàng MH12, Rà soát MH36)

| Hiện tại | Đề xuất | Nguồn |
|---|---|---|
| Phiếu mua không có hợp đồng | Chứng từ mua hàng ngoài hợp đồng | ĐX |
| Chi nhánh lập phiếu ngoài phạm vi hợp đồng | Chứng từ lập ngoài phạm vi áp dụng | ĐX |
| Đơn vị chưa đăng ký áp dụng / ngoài thời gian đăng ký | Đơn vị chưa đăng ký thực hiện hoặc ngoài thời hạn đăng ký | ĐX |
| Đơn giá lệch giá hợp đồng / lần nhập trước | Đơn giá chênh lệch so với giá hợp đồng hoặc giá nhập gần nhất | ĐX |
| Vượt hạn mức (công nợ, mua / kỳ, …) | Vượt hạn mức | ĐX |
| Trả hàng vượt tỷ lệ đổi trả của hợp đồng | Trả lại hàng vượt điều kiện đổi trả | ĐX |
| Không kiểm · Cảnh báo · Chặn duyệt | Không kiểm soát · Cảnh báo · Chặn phê duyệt | ĐX |
| Duyệt ngoại lệ | Phê duyệt ngoại lệ | ĐX |
| Bỏ qua N phiếu nội bộ | Không rà soát N chứng từ giao dịch nội bộ | ĐX |
| NCC chưa có hợp đồng (thẻ) | Nhà cung cấp chưa ký hợp đồng | ĐX |
| Lập hồ sơ mua lẻ | Lập hồ sơ mua hàng phát sinh | YC |

### 3.10. Thành phần dùng chung (toàn hệ thống)

| Hiện tại | Đề xuất | Nguồn | Ghi chú |
|---|---|---|---|
| Nạp | Làm mới | YC | 35 tệp |
| Đang xem | Chế độ xem | YC | 9 tệp |
| Ghi nháp | Lưu nháp | YC | 3 tệp |
| Gom nhóm | Nhóm theo | YC | Hiện chưa dùng |
| Việc cần làm | Nghiệp vụ cần xử lý | YC | 11 tệp |
| Đang áp | Đang áp dụng | YC | 9 tệp |
| Quay về dữ liệu gốc | Khôi phục dữ liệu chuẩn | ĐX | Nút nạp lại danh mục chuẩn của công ty (không phải bố cục bảng) |
| Lập chứng từ | Lập chứng từ | — | — |
| Bàn làm việc | Bàn làm việc | — | Giữ, quen thuộc |

## 4. Các điểm cần chốt trước khi triển khai

1. **MH37** dùng một tên: *Hợp đồng theo đơn vị* (đề xuất) hay *Hợp đồng áp dụng tại chi nhánh*.
2. **Thẻ 2 của hợp đồng**: *Giá và chính sách* (ngắn, như mẫu thẻ) hay *Giá mua và chính sách mua hàng* (đầy đủ). Đề xuất dùng tên ngắn cho thẻ, tên đầy đủ cho báo cáo.
3. **Trả hàng NCC**: đổi thành *Trả lại hàng mua* (thuật ngữ kế toán) hay *Trả hàng nhà cung cấp*.
4. **Cơ sở dữ liệu mua hàng** và **Nghiệp vụ IT (riêng)**: đổi tên hay ẩn khỏi menu người dùng nghiệp vụ.

## 5. Cách triển khai sau khi duyệt

- Đổi tên hiển thị đồng bộ trong một đợt cho Hợp đồng và Mua hàng: menu, tên màn, thẻ, trường, nút, trạng thái, thông báo, tooltip, cột, báo cáo, mẫu in, Excel, hướng dẫn. Sau đó mới tới các phân hệ khác.
- Không đổi database, mã màn, API, mã trạng thái.
- Sau mỗi đợt, rà toàn bộ chuỗi hiển thị còn sót tên cũ theo cột *Tên cũ thay thế* ở mục 2, và cập nhật tài liệu hướng dẫn `docs/huong-dan`.

## 6. Tình trạng áp dụng

**Đợt 1 (30/11/2026) — Hợp đồng, Mua hàng: đã áp dụng.** Các điểm ở mục 4 chốt như sau:

1. MH37: *Hợp đồng theo đơn vị*.
2. Thẻ 2 của hợp đồng: *Giá và chính sách* (tên ngắn cho thẻ).
3. *Trả lại hàng mua*.
4. *Tài liệu thiết kế dữ liệu mua hàng* (MH13) và *Công cụ quản trị hệ thống*.

Bổ sung trong đợt: *Nạp* → *Làm mới* (nút chung mọi màn), *chưa khai* → *chưa thiết lập*, *bấm để / bấm đúp* → *chọn để / nhấp đúp*, cột ngày kết thúc hợp đồng → *Hiệu lực đến*, mức kiểm soát *Không kiểm soát / Cảnh báo / Chặn phê duyệt*.

Đợt sau: các phân hệ còn lại (Bán hàng, Kho, Tiền, Tổng hợp, Danh mục) theo cùng bảng đối chiếu.
