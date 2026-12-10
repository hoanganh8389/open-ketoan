# 51 — Kịch bản kiểm thử CCDC, tài sản cố định, chi phí trả trước (09/12/2026)

<!-- [2026-12-09 09:30 AM Nguyễn Văn Thủy] TS — kịch bản kiểm thử theo luồng tài liệu 50 (Doc kế toán mục 4, Epic 4 US-PBCP-08a/b/c), dùng cho người nghiệm thu (đóng góp) -->

Luồng tham chiếu: tài liệu 50. Mỗi kịch bản ghi **thao tác** và **kết quả đúng** cần thấy. Số tiền là ví dụ; chọn hoá đơn / NCC có thật trên máy thử.

## A. Ghi tăng

| # | Thao tác | Kết quả đúng |
|---|---|---|
| A1 | MH22 → hoá đơn mua 3 cái quạt (mỗi cái 1.500.000) → Lập chứng từ ▾ → **Công cụ dụng cụ** | Mở chứng từ mua mục đích CCDC, dòng mang mã tạm ~ (không bắt ghép mã hàng), TK chờ phân bổ 242x |
| A2 | Trên dòng bấm **+ Khai thẻ** | Hộp khai thẻ có bảng **3 dòng**: mã liên tiếp, tên, nguyên giá 1.500.000 mỗi dòng; tổng khớp tiền dòng |
| A3 | Ghi thẻ, rồi **Duyệt (ghi sổ)** chứng từ mua | Duyệt được; dòng hiện 3 mã thẻ; bấm vào một mã mở đúng thẻ đó. Bút toán: Nợ 242x, Nợ 1331 / Có 331 |
| A4 | Thử khai **1 thẻ số lượng 3** cho dòng 3 cái | Chặn duyệt: "mua 3 cái thì phải có 3 thẻ, mỗi thẻ một cái" |
| A5 | Khai thẻ CCDC nguyên giá **35.000.000** | Hỏi xác nhận: từ 30.000.000 đ nên ghi nhận TSCĐ; chỉ ghi khi bấm đồng ý |
| A6 | ACC22 Quản lý CCDC → nút **Ghi tăng** | Mở ngay form thẻ mới (không qua chứng từ mua) — dùng cho chuyển sổ, nhận tặng… |
| A7 | ACC22 → mũi tên cạnh Ghi tăng → Lập thẻ từ chứng từ mua / xuất kho còn sót | Danh sách chứng từ đã ghi sổ Nợ 242 / 211 chưa lập thẻ (thường trống vì mua đã khai thẻ) |
| A8 | ACC22 → **Gom theo tên** | Các thẻ cùng tên gom một nhóm, bấm tên mở danh sách thẻ |
| A9 | Mua 1 TSCĐ 45.000.000 → mục đích Tài sản cố định → khai thẻ → duyệt | Thẻ ở ACC28, Nợ 211x / Có 331 |

## B. Phân bổ / khấu hao hằng tháng (ACC31, TS01)

| # | Thao tác | Kết quả đúng |
|---|---|---|
| B1 | Thẻ CCDC 1.200.000, 12 tháng, **Theo số ngày thực tế**, bắt đầu 15/11 → ACC31 tính tháng 11 | Tháng 11 chỉ tính số ngày từ 15/11 (≈ 53.333); các tháng sau 100.000; tháng cuối nhận phần lẻ |
| B2 | Thẻ như B1 nhưng **Đều theo tháng** | Tháng 11 tính trọn 100.000 |
| B3 | Chạy lại tháng 11 lần nữa | Không ghi đôi: bút toán cũ đảo, ghi lại theo số mới |
| B4 | Xem TS01 Kế hoạch phân bổ | Từng tháng còn lại, tổng đúng bằng giá trị còn lại |
| B5 | Phân bổ đến tháng cuối | Thẻ chuyển "Đã kết thúc phân bổ" (TSCĐ: "Đã khấu hao hết"), 242x của thẻ về 0 |

Bút toán B1: Nợ 641x / 642x (chi nhánh, bộ phận, khoản mục của thẻ) / Có 242x.

## C. Điều chuyển (ACC33)

| # | Thao tác | Kết quả đúng |
|---|---|---|
| C1 | Thẻ CCDC đang ở CN A, điều chuyển sang CN B ngày 10/08 | Không có bút toán. Tháng 08 phân bổ **hết cho CN A**; từ tháng 09 phân bổ cho CN B |
| C2 | TSCĐ điều chuyển giữa tháng | Tháng điều chuyển chia theo số ngày ở mỗi nơi |
| C3 | Mở thẻ → Lịch sử | Thấy phiếu điều chuyển, ngày, nơi đi / nơi đến |

## D. Cấp phát, thu hồi, kiểm kê (ACC35)

| # | Thao tác | Kết quả đúng |
|---|---|---|
| D1 | Cấp phát thẻ cho nhân viên / bộ phận | Thẻ ghi người giữ; không bút toán |
| D2 | Kiểm kê: số lượng thực tế 0 (mất) | Cột **Chênh lệch** = −1; kế toán xử lý tiếp bằng ghi giảm (E2) |

## E. Ghi giảm, thanh lý (ACC30)

| # | Thao tác | Kết quả đúng |
|---|---|---|
| E1 | CCDC hết dùng sớm — chọn **Thông thường** | Gợi ý Nợ TK chi phí của thẻ / Có 242x: toàn bộ phần chưa phân bổ |
| E2 | CCDC mất — chọn **Bất thường** | Gợi ý Nợ 8111 / Có 242x |
| E3 | TSCĐ 36.000.000 thanh lý giữa tháng | Gợi ý Nợ 2141 (luỹ kế **đã gồm phần trích tháng ghi giảm**), Nợ 8111 phần còn lại / Có 211x; có dòng nhắc chạy tính tháng đó |
| E4 | Sau E3, ACC31 tính tháng ghi giảm | 2141 của thẻ về 0, không trích trùng |
| E5 | Nút **Giá bán thanh lý** | Nợ 1111 (sửa được 112x / 131x) / Có 7111, Có 33311 |
| E6 | Thanh lý 1 trong 3 thẻ của A3 | Chỉ thẻ đó "Đã ghi giảm"; 2 thẻ còn lại vẫn phân bổ |

## F. Sổ chứng từ, vòng đời

| # | Thao tác | Kết quả đúng |
|---|---|---|
| F1 | Sổ chứng từ (phân hệ Tài sản) | Mỗi nghiệp vụ là một chứng từ: Ghi tăng, Ghi giảm, Điều chuyển, Đánh giá lại, Kiểm kê, Cấp phát, Thu hồi, Khấu hao kỳ |
| F2 | Mở một chứng từ ghi giảm | Trạng thái Chờ duyệt → Hoàn tất khi ghi sổ; dòng mang mã định danh (seri) của thẻ |
| F3 | Tra theo một thẻ | Toàn bộ lịch sử của đúng thẻ đó (ghi tăng → phân bổ → điều chuyển → ghi giảm) |

## G. Liên quan mua hàng (kiểm cùng đợt)

| # | Thao tác | Kết quả đúng |
|---|---|---|
| G1 | Mua dịch vụ (cước viễn thông) từ MH22 | Bắt ghép mã dịch vụ; + thêm nhanh chỉ cần tên; thuế suất theo hoá đơn |
| G2 | Lập phiếu chi trả NCC, chọn chứng từ công nợ của phiếu mua, ghi sổ | Mở lại phiếu mua: **Thanh toán: Đã thanh toán**, "Đã trả: PC… số tiền", còn phải trả 0 |
| G3 | Phiếu nhập từ hoá đơn MH22 | Cạnh thẻ Hoá đơn có link **PDF / XML / Bản xem** mở nhanh tệp hoá đơn |
| G4 | Bật **Nhập mua trực tiếp** ở đầu phiếu nhập | Ô hợp đồng, đơn đặt, lý do gom vào "Hợp đồng, đơn đặt ▾"; Trợ lý báo chế độ đang bật; duyệt không bắt đơn đặt / lý do |
| G5 | Mở phiếu bất kỳ | Trợ lý thu gọn; bấm Duyệt mà còn lỗi → Trợ lý tự mở chỉ rõ lỗi |
