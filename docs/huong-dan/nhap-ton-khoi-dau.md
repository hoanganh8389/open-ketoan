# Nhập tồn khởi đầu (TI17)

<!-- [2026-12-21 07:45 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: hướng dẫn màn Nhập tồn khởi đầu (đóng góp) -->

Dành cho **đơn vị mới chuyển từ phần mềm bán hàng khác**. Màn đưa một tệp tồn kho vào phần mềm **một lần** và giữ nguyên mã hàng cũ. Phần mềm tạo:

- nhóm hàng 2 cấp;
- mặt hàng, ĐVT và giá bán;
- phiếu cân tồn;
- giá vốn đầu kỳ.

**Mở ở đâu:** menu **Nhập tồn khởi đầu** (TI17). Cần quyền *sửa danh mục hàng*. Riêng bước giá vốn đầu kỳ cần thêm quyền *khoá kỳ*.

## Tệp vào

Sheet tổng hợp có 8 cột, mỗi dòng một mã hàng. Cột thứ 9 **ĐVT bán** không bắt buộc:

| Cột | Dùng làm |
|---|---|
| Loại hàng | Nhóm cấp 1, vd *Hàng hóa* |
| Nhóm hàng | Nhóm cấp 2 dưới loại, vd *Rau, củ, quả* |
| Mã hàng | Mã của mặt hàng, giữ nguyên |
| Mã vạch | Barcode |
| Tên hàng | Tên, tối đa 50 ký tự. Tên dài hơn bị cắt; tên đầy đủ ghi vào mô tả |
| Giá bán | Giá ở bảng giá bạn chọn |
| Giá vốn | Giá vốn đầu kỳ, giữ 2 chữ số thập phân |
| Tồn kho | Số lượng cân tồn tại ngày bạn chọn |
| ĐVT bán | ĐVT của dòng, điền sẵn; trống thì chọn trên màn. ĐVT chưa có trong danh mục được thêm khi ghi |

## Các bước

1. Bấm nút **Nhập Excel** trên thanh công cụ, chọn tệp và sheet tổng hợp.
   - Trình nhập tự ghép các cột rồi báo dòng lỗi: thiếu mã, mã có khoảng trắng, trùng mã, tồn không phải số.
   - Bấm *Ghi* ở bước cuối của trình nhập chỉ đưa các dòng đúng vào màn này. **Chưa ghi gì** vào danh mục hay sổ.
   - Màn có ba thẻ: **Dòng nhập**, **Cặp trùng tên**, **Thông số và ghi**. Thanh công cụ báo *Còn N việc trước khi ghi*; bấm vào để mở thẻ *Thông số và ghi*.
2. Ở thẻ **Thông số và ghi**, chọn các thông tin dùng chung:
   - **Ngày cân tồn:** bắt buộc, không lấy từ tên tệp.
   - **Kho hàng hoá:** bắt buộc.
   - **Kho vật tư, CCDC:** không chọn thì dùng kho hàng hoá.
   - **Bảng giá bán:** bắt buộc. Có thể chọn *Không ghi giá bán*.
3. Ở thẻ **Dòng nhập**, kiểm **ĐVT** và **Tồn ghi**.
   - Có cột *ĐVT bán* thì ĐVT đã điền sẵn. Sửa từng dòng ở cột ĐVT.
   - Đặt ĐVT cho nhiều dòng: mở **Bộ lọc** (phễu), lọc theo nhóm hoặc *Chưa có ĐVT*, tích dòng, rồi chọn **Đặt ĐVT…** trên thanh *Đã chọn N*.
   - Cột **Tồn ghi** gõ lại được (không âm); số đã sửa in đậm. Tồn âm trong tệp mặc định 0.
   - Dòng chưa có ĐVT thì không ghi được.
4. Ở thẻ **Cặp trùng tên**, quyết **hàng trùng tên**. Hai dòng cùng tên, thường là lon và thùng, phải chọn một trong hai:
   - **Gộp:** một mã hàng hai ĐVT.
     - Nhập tỉ lệ quy đổi; phần mềm gợi ý tỉ lệ từ giá bán.
     - Chọn ĐVT lớn.
     - Tồn và giá vốn lấy theo dòng ĐVT nhỏ. Tệp ghi **cùng một lượng tồn** ở cả hai dòng (69 thùng = 1656 lon), nên dòng ĐVT lớn không cộng thêm.
     - Cột *Tồn ĐVT nhỏ · ĐVT lớn* in đỏ kèm ⚠ khi tồn dòng lớn không khớp tồn dòng nhỏ chia tỉ lệ: xem lại tỉ lệ hoặc tồn trong tệp. Vẫn ghi được, theo tồn ĐVT nhỏ.
     - Mã của dòng ĐVT lớn ghi vào ghi chú mặt hàng.
   - **Tách:** giữ hai mã; tên dòng ĐVT lớn thêm tên ĐVT, vd *Bia lon (Thùng)*.
5. Xem cột **Cảnh báo** và cột **Nhập vào**, sửa nếu cần. Thẻ *Thông số và ghi* liệt kê điều còn thiếu.
6. Bấm **Ghi vào danh mục và kho** rồi xác nhận. Phần mềm ghi theo thứ tự:
   1. Nhóm hàng.
   2. Mặt hàng và giá, theo lô 100. Lô lỗi thì thử từng mã và liệt kê mã lỗi.
   3. Phiếu cân tồn: mỗi kho một phiếu, ghi sổ ngay.
7. (Tuỳ chọn) bấm **Ghi giá vốn đầu kỳ tháng …**.
   - Phần mềm tính giá vốn tháng ngay sau ngày cân tồn bằng giá vốn của tệp.
   - Bước này thay toàn bộ giá vốn đã nhập Excel của tháng đó.

**Lịch sử nhập:** thẻ **Lịch sử nhập** liệt kê các phiếu cân tồn màn này đã ghi: số phiếu, ngày cân tồn, kho, lúc ghi, trạng thái. Bấm đúp một phiếu để xem dòng hàng, bút toán và diễn giải.
- Diễn giải phiếu ghi các dòng đã **sửa tồn tay**, dạng *mã: tồn tệp → tồn ghi*. Quá 500 ký tự thì ghi thêm *… và N dòng khác*.
- Tồn âm để mặc định 0 không tính là sửa tay.

**Chạy lại cả tệp an toàn:** mặt hàng đã có được cập nhật, phiếu cân tồn chỉ ghi phần chênh. Mã có tồn trên sổ mà tệp không có thì giữ nguyên, không bị cân về 0.

## Phần mềm tự xử lý

| Trường hợp | Xử lý |
|---|---|
| Nhóm *Chạy Pot* (dòng giả của chương trình bán) | Bỏ |
| Tồn âm | Mặc định ghi 0, cảnh báo; sửa ở cột Tồn ghi |
| Giá vốn 0 hoặc trống | Vẫn nhập mặt hàng và tồn, không ghi giá vốn đầu kỳ, cảnh báo |
| Tồn lẻ (0,25) | Giữ nguyên, nhắc chọn ĐVT cân được (kg…) |
| Nhóm *Vật tư tiêu hao* | Vào nhóm con của *Công cụ dụng cụ*, kho vật tư |
| Nhóm ghi là tài sản, giá vốn dưới 30 triệu | Vào CCDC như trên |
| Nhóm ghi là tài sản, từ 30 triệu | Không nhập ở đây, khai ở phân hệ tài sản |
| Nhóm đã có cùng tên, cùng cấp | Dùng lại, không tạo thêm |

Mọi dòng đổi được ở cột **Nhập vào** (Hàng hoá / CCDC / Không nhập), hoặc tích nhiều dòng rồi chọn **Nhập vào…** trên thanh.

## Quy tắc mã của đơn vị

Mã trong tệp ghi được ở mọi chế độ. Nếu đơn vị còn dùng luật mã 9 số (ngành, nhãn, nhóm), màn báo ở đầu trang: thêm mặt hàng bằng tay sau đó vẫn theo luật 9 số. Muốn form mặt hàng cũng giữ mã nguồn thì nhờ chủ đơn vị đổi khoá `bizcity.item.code_rule` thành `free` ở **Cấu hình** (HT13). Chi tiết ở [danh mục hàng](../nghiep-vu/danh-muc-hang.md).

## Khi nào không ghi được

| Phần mềm báo | Làm gì |
|---|---|
| *cặp trùng tên chưa chọn Gộp / Tách* | Chọn ở thẻ *Cặp trùng tên* |
| *cặp gộp thiếu tỉ lệ hoặc ĐVT lớn* | Nhập tỉ lệ (≥ 2) và chọn ĐVT lớn khác ĐVT nhỏ |
| *dòng chưa chọn ĐVT* | Lọc *Chưa có ĐVT*, tích dòng, **Đặt ĐVT…**; hoặc chọn từng dòng |
| *đơn vị chưa có nhóm cố định Công cụ dụng cụ* | Mở Phân loại hàng hoá (DM11) một lần để phần mềm gieo nhóm cố định |
| Một mã lỗi ở danh sách kết quả | Sửa dòng đó (thường là tên trùng mặt hàng khác) rồi bấm Ghi lại |
