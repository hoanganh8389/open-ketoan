# 40. Vòng đời vật phẩm từ chứng từ mua — Mua → Nhận → Tồn → Bán / Sử dụng → Điều chuyển → Thu hồi → Thanh lý

<!-- [2026-12-04 09:05 PM Nguyễn Văn Thủy] HD — kế hoạch theo Universal Item Master (một danh tính, nhiều mục đích, hạch toán riêng) và tài liệu nghiệp vụ của kế toán (đóng góp) -->

Nguồn: yêu cầu Universal Item Master (scanpdfhopdong/opensilk-universal-item-master.md), tài liệu quy trình của kế toán (Google Doc), chỉ đạo 04/12/2026:
"Mua → Nhận → Tồn kho → Bán / Sử dụng → Điều chuyển → Thu hồi → Thanh lý; TSCĐ, vật tư dài hơn hàng hoá, dịch vụ".

## 1. Nguyên tắc chốt

1. **Một bảng mặt hàng** (`items` định danh + `products` DM10). Hàng hoá, vật tư, CCDC, tài sản, dịch vụ khai cùng một chỗ, phân biệt bằng **Loại hàng** (DM20).
2. CCDC, tài sản: **không thuộc nhóm hàng** (DM11), mã theo quy tắc riêng (tạm tự do, chờ quy tắc).
3. CCDC / TSCĐ / chi phí chờ phân bổ là **module vòng đời riêng** (thẻ `assets`, sự kiện `asset_events`): cấp phát, điều chuyển, thu hồi, thanh lý.
   Thẻ tham chiếu mặt hàng + chứng từ nguồn, không lập danh mục riêng trùng.
4. **Mục đích mua trên phiếu** (một phiếu một mục đích, mọi dòng theo phiếu); loại hàng chỉ gợi ý.
5. Tài khoản theo mục đích (ACC41) / loại kho (DM18); không gắn tài khoản vào mặt hàng.
6. Không ghi tăng trùng: một dòng chứng từ mua chỉ sinh một thẻ; chuyển mục đích có chứng từ, không nhân đôi giá trị.

## 2. Hiện trạng (rà 04/12/2026)

| Phần | Có | Thiếu |
|---|---|---|
| Mục đích mua (ACC41) | 8 mục đích, cờ nhập kho / hạch toán tiếp | phiếu nhập MH11 chưa có ô Mục đích |
| MH22 Tuỳ chọn lập chứng từ | khởi tạo phiếu nháp theo mục đích | test thật đủ 8 mục đích |
| DM10 mặt hàng + DM20 loại hàng | loại hàng có tính chất, mục đích gợi ý | CCDC / tài sản vẫn bị đòi nhóm hàng như hàng hoá |
| Thẻ CCDC / TSCĐ / CP chờ phân bổ (`assets`) | 778 thẻ TSCĐ, khấu hao, phân bổ | không nối mặt hàng, không nối chứng từ mua; chưa có cấp phát / thu hồi theo người giữ |
| Hàng NCC chưa ghép (tài liệu 39) | GĐ1 nhập kho bằng mã tạm | cột NCC, phiếu ghép mã |

## 3. Các bước

| # | Việc | Kết quả nghiệm thu |
|---|---|---|
| B1 | Phiếu nhập mua MH11: ô **Mục đích mua** đầu phiếu (mục đích nhập kho), MH22 truyền sang; lưu trên phiếu, hiện ở danh sách | lập từ MH22 / lập tay đều có mục đích; đổi được khi còn nháp |
| B2 | **Phép thử đủ 8 mục đích**: lập → duyệt → bút toán thật = bút toán dự kiến | test tự động 8/8 |
| B3 | DM10: loại hàng CCDC / Tài sản / Dịch vụ không bắt nhóm hàng; mã tự do | khai CCDC không phải chọn nhóm hàng |
| B4 | **Ghi tăng từ chứng từ mua**: chứng từ mục đích CCDC / TSCĐ / chờ phân bổ đã duyệt → lập thẻ điền sẵn (mặt hàng, nguyên giá, ngày, chứng từ nguồn); chặn lập thẻ thứ hai cho cùng dòng | thẻ trỏ về chứng từ mua; không trùng |
| B5 | Vòng đời thẻ: cấp phát / điều chuyển người giữ, bộ phận / thu hồi / thanh lý — chứng từ sự kiện, giữ lịch sử; CCDC phân bổ hết vẫn theo dõi | truy được người giữ, vị trí, lịch sử |
| B6 | **Chuyển mục đích** hàng trong kho → CCDC / TSCĐ (xuất kho mục đích DUNG / TSCĐ + lập thẻ cùng giá trị) | không mất / nhân đôi giá trị |
| B7 | Hàng NCC chưa ghép: cột NCC trên dòng, phiếu ghép mã (tài liệu 39 GĐ2–3) | xong 05/12 (local) |

Thứ tự làm: B1 → B2 → B3 → B4 → B5 → B6 → B7. Mỗi bước có phép thử, commit riêng.

Tiến độ 04/12/2026 (local): **B1 xong** (ô Mục đích mua trên phiếu nhập, kiểm mục đích lạ / không nhập kho), **B2 xong** (test `muc-dich-mua-8`: 8/8 bút toán thật = dự kiến),
**B3 xong** (loại hàng có mục đích mua mặc định ghi tăng CCDC / TSCĐ / chờ phân bổ: không nhóm hàng, mã tự đặt chữ số - . _; máy chủ chỉ áp luật mã khi có nhóm hàng).
**B4 xong** (0205: thẻ nối dòng sổ chứng từ mua nguồn + mã hàng, chỉ mục duy nhất một dòng một thẻ; GET /assets/from-purchases = dòng Nợ 211 / 213 / 242 đã ghi sổ, đối ứng phải trả / tiền / tạm ứng, chưa có thẻ;
màn CCDC / TSCĐ / chờ phân bổ nút "Lập từ chứng từ mua" → thẻ điền sẵn, không ghi sổ lại; MH22 "Ghi tăng" mở thẳng hộp này; test `ghi-tang-tu-chung-tu-mua`).
Form thẻ (màn cũ, giữ nguyên) có ô **Mặt hàng** (DM10, mọi loại — cùng model có thể là hàng bán / CCDC / TSCĐ), lưu khi thêm và sửa.
**B5 xong** (0206: người giữ — nhân viên, bộ phận, vị trí; sự kiện Cấp phát / Thu hồi (tình trạng) trên cơ chế sự kiện thẻ sẵn có, không bút toán, theo thứ tự ngày,
xoá lần gần nhất trả người giữ trước; danh sách thẻ cột Người giữ, Chứng từ nguồn; test `the-nguoi-giu`). Thanh lý / ghi giảm, điều chuyển chi nhánh, kiểm kê: đã có từ trước.
**B6 xong** (mục đích xuất kho XDUNG-CCDC "Xuất dùng làm công cụ dụng cụ" Nợ 242 và XDUNG-TSCD "Chuyển hàng thành tài sản cố định" Nợ 211 / Có TK kho;
dòng xuất đã ghi sổ hiện ở "Lập từ chứng từ" kèm mã hàng → thẻ cùng giá trị, một dòng một thẻ; test `ghi-tang-tu-chung-tu-mua`).
**B7 (phần phiếu ghép mã) xong** (0207–0208: đề nghị → người khác duyệt → hoá đơn sau tự nhận mã mình, tồn mã tạm chuyển sang mã mình × tỉ lệ cùng giá trị,
vào sổ chứng từ chung; MH22 › Thiết lập › Hàng NCC chưa ghép mã; test `hang-ncc-chua-ghep`). 05/12: nhãn "chưa ghép mã" trên dòng phiếu mua và Tổng hợp tồn kho; chặn chuyển mã tạm xuống cửa hàng (tài liệu 39 GĐ2, GĐ4) — **B7 xong**.
Giới hạn: giá trị thẻ lấy theo dòng sổ lúc lập thẻ; nếu tính giá vốn cuối tháng đổi giá trị dòng xuất thì sửa nguyên giá thẻ theo (chưa tự đồng bộ).

## 4. Lộ trình lớn của kế toán (04/12/2026) — ngoài phạm vi tài liệu này

Kho (kiểm kê, báo cáo đặc thù, đối chiếu) · Bán hàng (POS, bán buôn, CTKM) · Nhân sự – Lương (GĐ1 hạch toán lương, trả lương, bảo hiểm; GĐ2 chấm công,
tính lương) · Quản lý quỹ (dòng tiền, vay, đặt cọc, tạm ứng, kế hoạch thanh toán) · Tài sản (B4–B6 ở trên) · Tổng hợp (phân bổ chi phí, kết chuyển)
· Thuế (GTGT, TNCN, TNDN, BCTC) · Phân tích tài chính.

## 5. Đối chiếu bảng nghiệm thu Universal Item Master (rà 05/12/2026)

<!-- [2026-12-05 12:00 PM Nguyễn Văn Thủy] HD — đối chiếu T01–T14 của opensilk-universal-item-master.md với mã hiện có (đóng góp) -->

| ID | Việc | Mức | Bằng chứng / còn thiếu |
|---|---|---|---|
| T01 | Một mặt hàng, nhiều mục đích | Đạt | cùng mã: tồn kho (hàng bán) và thẻ CCDC / TSCĐ trỏ về `assets.sku`; ACC95 khối **Đang dùng** hiện cả hai |
| T02 | Đổi tên / mã | Đạt | `items.item_id` bất biến, `item_codes` có hiệu lực (0065, 0066), đổi mã / gộp mã (tài liệu 10) |
| T03 | Hàng bán → CCDC / TSCĐ | Đạt | xuất kho mục đích XDUNG-CCDC / XDUNG-TSCD → lập thẻ từ dòng xuất, một dòng một thẻ (test `ghi-tang-tu-chung-tu-mua`). 05/12: thẻ so nguyên giá với sổ của dòng nguồn (phiếu giá vốn tháng khớp mã + TK); lệch → nút lọc **Lệch sổ (N)**, trên thẻ báo + **Lấy theo sổ** (người dùng bấm, không tự ghi đè) |
| T04 | Cấp phát / thu hồi | Đạt | 0206, test `the-nguoi-giu`; ACC95 hiện người giữ |
| T05 | CCDC phân bổ hết vẫn theo dõi | Đạt | phân bổ hết không đổi tình trạng; ACC95 ghi "Đang dùng · hết giá trị" |
| T06 | Dịch vụ không tồn kho | Đạt | mục đích dịch vụ không nhập kho; 05/12 phiếu kho chặn mặt hàng loại tính chất Dịch vụ (`service_no_stock`) |
| T07 | Gửi lại / trùng | Một phần | chỉ mục duy nhất một dòng sổ một thẻ, số chứng từ duy nhất; chưa có phép thử gửi lại riêng |
| T08 | Điều chuyển khác đơn vị | Chưa rà | chuyển kho một phiếu (KHO01); chưa đối chiếu hai đầu theo tiêu chí này |
| T09 | Không có quyền | Một phần | chặn theo quyền ở mọi đường dẫn; chưa có phép thử ghi nhật ký từ chối |
| T10 | Kỳ đã khoá | Đạt | khoá kỳ có sẵn; không bỏ ghi sổ, sửa bằng chứng từ điều chỉnh |
| T11 | Dữ liệu cũ | Đạt | 05/12: nút lọc **Chưa gắn mặt hàng (N)** ở ACC22 / ACC28 / ACC23; mở thẻ chọn mặt hàng (không ghép theo tên tự động) |
| T12 | Nâng cấp hợp đồng dữ liệu | Ngoài phạm vi | thuộc lõi dùng chung |
| T13 | Trả hàng | Đạt | trả theo phiếu gốc, không quá số còn trả được |
| T14 | Thanh lý | Đạt | ghi giảm / thanh lý (ACC30) giữ lịch sử thẻ |

Việc tiếp theo: phép thử T07 / T09.
