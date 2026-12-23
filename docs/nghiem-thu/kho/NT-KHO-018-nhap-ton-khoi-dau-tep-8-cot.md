# NT-KHO-018 · Nhập tồn khởi đầu từ tệp tồn bán lẻ 8 cột (một lần, giữ mã nguồn)
<!-- [2026-12-21 03:50 PM Võ Hoàng] NGHIEM-THU — tạo phiếu (Nháp); người dùng chốt 21/12/2026 qua lựa chọn: màn nhập một lần ở modules/, giữ mã nguồn (đề xuất ADR), cây 2 cấp Loại → Nhóm, ĐVT tự chọn, ngày chọn tay, bảng giá chọn trên màn, riêng khuôn tệp này (đóng góp) -->
<!-- [2026-12-21 05:15 PM Võ Hoàng] NGHIEM-THU — chốt Q1 (theo ngưỡng 30 triệu), Q2 (bắt buộc xác nhận tỉ lệ), Q3 (giữ 2 chữ số); phiếu Đã chốt (đóng góp) -->

| | |
|---|---|
| Phân hệ | kho (module mới nhap-ton-khoi-dau ở thư mục modules — đề xuất, chưa tạo; ADR-0024) |
| Màn hình | Nhập tồn khởi đầu từ tệp (mã màn cấp khi dựng module) |
| Bộ phận yêu cầu | Triển khai UAT, đơn vị bán lẻ rau củ quả (không phải đơn vị theo luật mã 9 số) |
| Ngày tạo | 21/12/2026 |
| Trạng thái | Đã chốt (21/12/2026) |
| Trụ cột / tiêu chí | không |
| Phụ thuộc | [Bản thiết kế quy tắc mã hàng theo đơn vị](../../dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md) (khoá `bizcity.item.code_rule = free`), đề xuất ADR chờ chủ dự án duyệt |

## 1. Mục đích quản trị

Đơn vị bán lẻ mới chuyển từ phần mềm bán hàng khác sang chỉ có **một tệp tồn kho xuất từ phần mềm cũ**. Hiện muốn đưa tệp này vào phải tách thành 4 tệp mẫu (nhóm hàng, mặt hàng, tồn số lượng, giá vốn), điền thêm ĐVT, kho, ngày, rồi nhập 4 lần. Ngoài ra luật mã 9 số chặn mã nguồn của họ (bản thiết kế quy tắc mã).

Màn này nhận **nguyên tệp**, cho người nhập chọn những gì tệp không có (ĐVT, kho, ngày, bảng giá), rồi lần lượt tạo cây nhóm, mặt hàng, giá bán, phiếu cân tồn và giá vốn bình quân đầu kỳ. Mọi bước ghi sổ đi qua các action đang có:
- `core.catalog.import`;
- `mua-hang.stock.init-reconcile-import` (cân tồn qua `postDocumentIn`);
- `core.inventory.costing-run` (giá vốn đầu kỳ nhập từ tệp).

Module không ghi bảng nhân, không viết số tài khoản.

## 2. Khai báo trước

1. Đơn vị bật **Quy tắc mã hàng = Giữ mã nguồn** ở Cài đặt hệ thống (bản thiết kế quy tắc mã). Chưa bật thì màn báo và dẫn tới chỗ bật, không tự bật.
2. Có sẵn chi nhánh, kho hàng bán, kho vật tư / CCDC (nếu dùng), bảng giá bán, danh mục ĐVT.

## 3. Khuôn tệp nhận

Sheet **TỔNG HỢP** (các sheet theo nhóm bỏ qua). Dòng 1 là tiêu đề, đúng 8 cột:

| Cột | Ghi vào |
|---|---|
| Loại hàng | Nhóm cấp 1 |
| Nhóm hàng(3 Cấp) | Nhóm cấp 2, dưới Loại hàng của dòng |
| Mã hàng | Mã hàng (giữ nguyên) |
| Mã vạch | Barcode (trống = không có) |
| Tên hàng | Tên hàng |
| Giá bán | Giá ở bảng giá người nhập chọn, theo ĐVT đã chọn |
| Giá vốn | Giá vốn bình quân đầu kỳ (chưa VAT, theo ĐVT đã chọn) |
| Tồn kho | Số lượng tồn tại ngày cân tồn (nhận số lẻ, vd hàng cân) |

Thiếu cột hoặc sai tên tiêu đề → báo ngay, không đọc tiếp. Tệp khuôn khác: ngoài phạm vi phiếu này.

## 4. Các bước thao tác

1. Mở màn, tải tệp. Màn hiện bảng xem trước: mọi dòng, trạng thái từng dòng (Mới / Đã có / Bỏ / Cảnh báo / Lỗi).
2. **Cây nhóm:** xem cây sẽ tạo (Loại → Nhóm). Nhóm đã có cùng tên dưới cùng cha thì dùng lại.
3. **ĐVT:** mỗi dòng có ô chọn từ danh mục ĐVT. Có nút "Áp cho cả nhóm". Dòng có số lượng lẻ được gợi ý ĐVT cân. Chưa chọn ĐVT thì chưa ghi được.
4. **Hàng trùng tên (lon / thùng):** màn gom các dòng cùng tên. Người nhập chọn mã chính, ĐVT quy đổi và tỉ lệ (gợi ý = giá bán lớn / giá bán nhỏ, làm tròn). Xác nhận thì gộp thành một mặt hàng nhiều ĐVT. Tồn và giá vốn quy về ĐVT nhỏ nhất.
5. **Vật tư / CCDC:** dòng thuộc nhóm vật tư tiêu hao, hoặc nhóm ghi là tài sản nhưng đơn giá dưới ngưỡng TSCĐ, đưa vào nhóm cố định CCDC / vật tư và kho vật tư người nhập chọn.
6. **Chọn tay:** ngày cân tồn (không đoán từ tên tệp), chi nhánh + kho cho hàng bán, kho cho vật tư / CCDC, bảng giá bán.
7. Bấm **Kiểm tra** (chạy thử, không ghi), xem lỗi từng dòng. Rồi bấm **Ghi**. Màn chạy lần lượt: nhóm → mặt hàng + giá → cân tồn → giá vốn đầu kỳ tháng kế tiếp ngày cân tồn. Một bước lỗi thì dừng, báo bước nào, các bước trước giữ nguyên. Nhập lại cả tệp không sinh thêm mặt hàng hay chênh lệch tồn.
8. Cuối cùng màn hiện tổng giá trị tồn theo nhóm hàng hoá và theo nhóm vật tư / CCDC, để kế toán nhập số dư tài khoản đầu kỳ cho khớp.

## 5. Số liệu đầu vào (giả)

| Loại hàng | Nhóm hàng | Mã hàng | Mã vạch | Tên hàng | Giá bán | Giá vốn | Tồn |
|---|---|---|---|---|---|---|---|
| Hàng hóa | Rau củ | SP000101 | | Bí xanh | 30.000 | 18.000,50 | 12,5 |
| Hàng hóa | Đồ uống | 8930000000017 | 8930000000017 | Nước A lon | 10.000 | 8.000 | 48 |
| Hàng hóa | Đồ uống | 8930000000024 | 8930000000024 | Nước A lon | 230.000 | 192.000 | 3 |
| Hàng hóa | Đồ uống | 033200000001 | | Nước B chai | 20.000 | 15.000 | 10 |
| Hàng hóa | Gia vị | OC0000001 | | Muối C | 15.000 | 0 | 2 |
| Hàng hóa | Gia vị | SP000102 | | Nước chấm D | 15.000 | 5.000 | −4 |
| Hàng hóa | Vật Tư Tiêu Hao | VTTH-000001 | | Túi đựng | 0 | 30.000 | 100 |
| Hàng hóa | Tài Sản Cố Định | SP000103 | | Thùng nhựa | 0 | 150.000 | 5 |
| Hàng hóa | Chạy Pot | SP000104 | | HÀNG MỚI | 0 | 0 | 99.991.000 |

## 6. Kết quả mong đợi

| # | Tình huống | Mong đợi |
|---|---|---|
| 1 | Cây nhóm | Tạo cấp 1 "Hàng hóa", cấp 2 Rau củ / Đồ uống / Gia vị. Chạy lại không tạo trùng |
| 2 | Mã nguồn | SP000101, OC0000001, VTTH-000001, 033200000001 (12 số) tạo đúng mã. 033200000001 **không** bị hiểu là mã biến thể |
| 3 | ĐVT | Chưa chọn ĐVT → chặn ghi, tô ô ĐVT. Dòng tồn 12,5 gợi ý ĐVT cân |
| 4 | Lon / thùng | Hai dòng "Nước A lon" được gợi ý gộp, tỉ lệ 23 (230.000 / 10.000). Người nhập sửa thành 24 rồi xác nhận → một mặt hàng mã 8930000000017, ĐVT Lon (1) + Thùng (24), barcode thùng ghi ở ĐVT Thùng, tồn = 48 + 3 × 24 = 120 lon. Giá vốn bình quân = (48 × 8.000 + 3 × 192.000) / 120 = 8.000 / lon |
| 5 | Tồn âm | Nước chấm D: mặt hàng tạo, tồn ghi 0, dòng gắn "Tồn âm −4 trong tệp, cần kiểm kê" ở báo cáo cuối |
| 6 | Giá vốn 0 | Muối C: tồn 2 ghi vào sổ, giá vốn đầu kỳ **để trống** (không ghi 0), cảnh báo "Thiếu giá vốn" (R-REV-13) |
| 7 | Dòng giả | Nhóm "Chạy Pot" bỏ, không tạo mặt hàng, không tồn |
| 8 | Vật tư / CCDC | Túi đựng, Thùng nhựa vào nhóm cố định CCDC / vật tư, tồn vào kho vật tư đã chọn, không tính vào tổng hàng hoá |
| 9 | Giá bán | Ghi vào bảng giá đã chọn theo ĐVT. Dòng giá bán 0 không ghi giá |
| 10 | Cân tồn | Mỗi kho một phiếu điều chỉnh kho ghi sổ ngay, ngày = ngày đã chọn. Nhập lại cả tệp → "không chênh lệch", không sinh phiếu |
| 11 | Giá vốn đầu kỳ | Tháng kế tiếp ngày cân tồn dùng giá từ tệp. Tồn × giá = giá trị tồn đầu kỳ |
| 12 | Chưa bật Giữ mã nguồn | Màn báo, nút Ghi khoá, liên kết tới Cài đặt hệ thống |
| 13 | Quyền | Không có quyền ghi danh mục / chứng từ kho → không thấy nút Ghi; gọi thẳng API → từ chối |

**Trên sổ:** chỉ có phiếu điều chỉnh kho (cân tồn) và bút toán giá vốn do Kernel dựng từ chạy tính giá vốn. Module không tự sinh bút toán.

## 7. Quyết định (chốt 21/12/2026)

- **Q1:** dòng ghi là tài sản có đơn giá **dưới 30 triệu** (ngưỡng TSCĐ, TT 45/2013 sửa bởi TT 30/2025) tự vào nhóm cố định CCDC; từ 30 triệu giữ TSCĐ. Người nhập đổi được trên màn.
- **Q2:** tỉ lệ quy đổi lon / thùng gợi ý từ giá bán; người nhập **bắt buộc xác nhận** từng cặp, chưa xác nhận thì không ghi cặp đó.
- **Q3:** giá vốn **giữ 2 chữ số thập phân** như tệp (`numeric(18,2)`).

## 8. Mâu thuẫn với thứ đang chạy

- Luật mã 9 số và nhóm cấp 3 đang áp cho mọi đơn vị → giải bằng bản thiết kế quy tắc mã (khoá theo đơn vị, mặc định không đổi).
- Mã dạng `XX` + 6 số dưới nhóm thường đang lọt qua luật mã (lỗ hổng mã linh động) → bản thiết kế quy tắc mã, D-MA-3.
- "Loại hàng" (DM20) đã ngừng dùng từ 0222. Phiếu này **không** ghi DM20; cột Loại hàng của tệp chỉ thành nhóm cấp 1 trong cây DM11.
