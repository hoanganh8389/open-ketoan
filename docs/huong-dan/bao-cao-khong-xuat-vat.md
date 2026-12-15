# Báo cáo hàng không xuất VAT (THUE05)

Tổng hợp số lượng các mặt hàng **bỏ tích Xuất VAT** (hàng không hoá đơn) trên chứng từ mua, bán thực tế, quy về **đơn vị tính nhỏ nhất**, để đối chiếu và rà soát rủi ro thuế.

Mở ở menu **Thuế → Báo cáo → Báo cáo hàng không xuất VAT**.

## Nguồn số liệu

- **Bán hàng**: phiếu bán (BH10) và đơn máy bán đã ghi sổ.
- **Mua hàng**: phiếu nhập mua đã duyệt.
- Không lấy **chính sách** mua / bán, không lấy **đơn đặt hàng** chưa giao, không lấy chứng từ **đã huỷ** (hoặc đang chờ huỷ), phiếu nháp / chờ duyệt. Đơn đặt hàng giao xong sinh phiếu bán thì phiếu bán đó vào báo cáo.
- Dòng không xuất VAT gồm: dòng bỏ tích **Xuất VAT**, dòng của phiếu tách không hoá đơn (số phiếu có đuôi **Z**), dòng máy bán không lên hoá đơn.
- Hàng bán trả lại chưa trừ ra khỏi báo cáo.

## Chọn tham số

Bộ lọc nằm một hàng trên đầu màn:

- **Chi nhánh**: chọn một, nhiều hoặc để trống (= mọi chi nhánh được xem). Danh sách chỉ có các chi nhánh trong phạm vi quyền của người dùng.
- **Từ ngày – Đến ngày**: mặc định từ ngày đầu tháng hiện tại đến hôm nay. Từ ngày lớn hơn Đến ngày thì báo "Từ ngày không được lớn hơn Đến ngày." và không chạy.
- **Tiêu chí ngày**: mốc để xếp chứng từ vào kỳ — mặc định **Ngày hạch toán**.
  - *Ngày chứng từ*: ngày ghi trên chứng từ.
  - *Ngày giao hàng*: ngày giao / nhận hàng của chứng từ; chứng từ không ghi ngày giao thì lấy ngày chứng từ (phiếu bán, đơn máy bán là chứng từ giao hàng).
  - *Ngày hạch toán*: ngày ghi sổ của bút toán sinh từ chứng từ; chứng từ chưa định khoản thì lấy ngày chứng từ.

Bấm **Xem báo cáo**.

## Bảng tổng hợp

Mỗi dòng là tổng của các dòng chứng từ **cùng Phân hệ, cùng Mã chính sách, cùng Mã hàng**:

| Cột | Nghĩa |
|---|---|
| Phân hệ | Mua hàng / Bán hàng |
| Mã chính sách | Chính sách mua / bán áp trên dòng; để trống khi dòng không áp chính sách |
| Mã hàng, Tên hàng | Theo danh mục mặt hàng |
| ĐVT nhỏ nhất | ĐVT có hệ số 1 trong Danh mục ĐVT của mặt hàng; mặt hàng chưa khai hệ số quy đổi thì lấy ĐVT đã khai của mặt hàng |
| Số lượng | Số lượng quy về ĐVT nhỏ nhất: số lượng × hệ số ĐVT. Ví dụ 1 Thùng = 48 Hộp: bán 2 Thùng và 10 Hộp → 106 Hộp |

Không có dòng nào thì màn báo "Không có dữ liệu hàng không xuất VAT trong kỳ đã chọn."

**Xuất Excel** theo đúng bảng đang xem.

## Chi tiết chứng từ

Tích chọn một hoặc nhiều dòng ở bảng tổng hợp (hoặc bấm vào dòng). Phần **Chi tiết chứng từ** bên dưới hiện mỗi dòng chọn một nhóm:

- Tiêu đề nhóm là **mã hàng** (kèm tên, phân hệ, chính sách).
- Mỗi chứng từ: Số chứng từ, Ngày chứng từ, Chi nhánh, **Đơn vị tính theo chứng từ**, Số lượng, Số lượng quy đổi, **Giá trị**.
  - Giá trị bán: thành tiền chưa thuế của dòng. Giá trị mua: số lượng × đơn giá trên phiếu − chiết khấu dòng.
- Dòng **Cộng** của nhóm: tổng số lượng quy đổi (khớp số lượng ở bảng tổng hợp) và tổng giá trị.

Bỏ tích dòng thì nhóm của dòng đó biến mất khỏi phần chi tiết.

## Quyền

Xem báo cáo cần quyền **Báo cáo hàng không xuất VAT: Xem** (`thue:bao-cao-khong-xuat-vat-xem`), gán theo vai trò ở màn phân quyền. Người được phân quyền theo chi nhánh chỉ xem được số liệu các chi nhánh của mình.
