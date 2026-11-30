# NT-DM-020 · Thời hạn sử dụng của mặt hàng: phiếu nhập tự tính hạn dùng
<!-- [2026-11-30 11:17 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng) · Mua hàng (phiếu nhập) |
| Màn hình | DM10 Danh mục mặt hàng (form, lưới, Nhập / Xuất Excel); Phiếu nhập mua, nhận hàng tặng, đổi hàng (dòng nhận); Nhập Excel phiếu nhập |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 30/11/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Yêu cầu

Mặt hàng khai được **thời hạn sử dụng**, ví dụ "3 ngày kể từ ngày sản xuất" hay "2 tháng kể từ ngày nhập hàng". Khi nhập hàng, phần mềm **tự tính hạn dùng (HSD)**, không phải gõ tay.

Trước đây hạn dùng chỉ ghi theo từng lô (`item_lots.exp_date`, `expDate` trên dòng phiếu). Mặt hàng không có chỗ khai thời hạn.

### Khai ở mặt hàng: 3 cột mới trong `products` (migration 0194)

| Cột | Giá trị |
|---|---|
| `shelf_life_value` | số nguyên > 0 |
| `shelf_life_unit` | `day` (ngày) / `month` (tháng) / `year` (năm) |
| `shelf_life_basis` | `mfg` = tính từ **ngày sản xuất (NSX)** / `receipt` = tính từ **ngày nhập hàng** |

- Cả 3 cột **cùng có hoặc cùng trống**; CSDL ép ràng buộc này. Trống nghĩa là không khai, nhập HSD tay như cũ.
- Khung nhìn `bizcity_read.products` có thêm 3 cột này ở cuối.

### Cách tính: đổi ra ngày rồi cộng

- Ngày: cộng đúng số ngày.
- **1 tháng = 30 ngày.** Ví dụ NSX 27/02/2026 + 2 tháng = + 60 ngày → HSD **28/04/2026**.
- **1 năm = 365 ngày.**

HSD vẫn là một ngày đầy đủ như hiện tại. Không thêm cách nhập HSD chỉ có tháng/năm.

### Nơi khai thời hạn

1. **Form mặt hàng**, ô tích **Thời hạn sử dụng**: chưa tích thì không khai (ẩn phần khai). Tích vào thì hiện: chọn mốc (nút chọn một: *Tính từ ngày sản xuất*, mặc định / *Tính từ ngày nhập hàng*), gõ số, chọn ngày / tháng / năm (mặc định tháng). Bỏ tích là bỏ khai. Mã biến thể mới lấy thời hạn của mã cha.
2. **Lưới DM10**: thêm 2 cột ẩn sẵn *Thời hạn sử dụng* (ví dụ "2 tháng") và *HSD tính từ* (NSX / Ngày nhập). Bật ở nút Cột thì tệp Xuất Excel có 2 cột này.
3. **Nhập Excel mặt hàng**:
   - Cột *Thời hạn sử dụng* nhận "3 ngày", "18 tháng", "1 năm". Ghi "Không" là bỏ khai. Để trống là giữ nguyên.
   - Cột *HSD tính từ* nhận NSX hoặc Ngày nhập. Chỉ ghi cột này thì đổi mốc của thời hạn đang có.
   - Chữ sai thì báo lỗi dòng.

### Tự điền HSD trên phiếu

Chỉ áp cho dòng **nhập kho**: phiếu nhập mua, nhận hàng tặng, dòng nhận của phiếu đổi hàng.

4. **Phiếu nhập mua (form):**
   - Mặt hàng tính từ NSX: gõ NSX là HSD tự điền. Đổi NSX thì tính lại; xoá NSX thì bỏ số máy đã điền.
   - Mặt hàng tính từ ngày nhập: chọn mã là HSD tự điền theo ngày phiếu. Đổi ngày phiếu thì tính lại.
   - Chỉ đổi ô HSD khi ô đang **trống** hoặc đang **đúng bằng số máy tính**. HSD đã sửa tay thì giữ nguyên.
   - Rê chuột ô HSD thấy cách tính, ví dụ "Tự tính: NSX 27/02/2026 + 2 tháng (60 ngày)".
   - Cạnh ô HSD có nhãn nhận biết: **tự tính** (xanh) khi HSD đúng bằng số máy tính theo thời hạn của mặt hàng; **sửa tay** (vàng) khi mặt hàng có khai thời hạn nhưng HSD ghi khác. Mặt hàng không khai thời hạn thì không có nhãn.
5. **Nhập dòng hàng từ Excel** vào phiếu: cột Hạn dùng trống thì tính như trên, từ cột NSX hoặc ngày phiếu. Tệp đã ghi hạn dùng thì giữ.
6. **Máy chủ, khi ghi phiếu:** dòng nhập kho chưa có HSD mà đủ dữ liệu thì tự tính theo cùng quy tắc. Vì vậy phiếu tạo qua API hay qua *Nhập Excel phiếu nhập* (tệp không có cột NSX) cũng có HSD với mặt hàng tính từ ngày nhập.
7. **Không áp** cho biên bản kiểm kê, phiếu chuyển kho, hàng bán trả lại: đó là lô đã có hoặc HSD theo bao bì thực tế.

## 2. Cách kiểm tra

1. DM10 → mở một mặt hàng → tích **Thời hạn sử dụng** → chọn *Tính từ ngày sản xuất* → gõ `2` · tháng → Ghi. Mở lại thấy ô đã tích, mốc đã chọn và 2 tháng. Bỏ tích → Ghi: không còn khai.
2. Lập phiếu nhập mua, chọn mã đó, mở cột Lô → gõ NSX `27/02/2026`: HSD tự hiện `28/04/2026`. Rê chuột ô HSD thấy cách tính.
3. Sửa tay HSD thành `15/05/2026`, rồi đổi NSX: HSD giữ `15/05/2026`.
4. Đổi mặt hàng sang `10` · ngày · tính từ ngày nhập hàng. Phiếu nhập mới ngày `30/11/2026`, chọn mã: HSD `10/12/2026`. Đổi ngày phiếu sang `01/12/2026`: HSD thành `11/12/2026`.
5. Nhập Excel mặt hàng với cột *Thời hạn sử dụng* = `18 tháng`, *HSD tính từ* = `Ngày nhập`: bước kiểm tra hiện đúng, ghi xong form hiện 18 tháng từ ngày nhập hàng. Ghi `hai tháng` thì dòng báo lỗi.
6. Mặt hàng không khai thời hạn: phiếu nhập vẫn nhập HSD tay như cũ.

## 3. Kiểm thử tự động

`apps/api/test/nt-dm-020-thoi-han-su-dung.test.ts` (5 test):
- Cách tính: 2 tháng = 60 ngày, 27/02 → 28/04/2026; ngày; năm 365 ngày.
- Tự điền chỉ khi trống hoặc là số máy tính; sửa tay thì giữ; xoá NSX thì bỏ số máy đã điền.
- Mặt hàng: lưu, đọc, bỏ khai; sai đơn vị trả 400; CSDL chặn khai thiếu cột.
- Nhập Excel: "18 tháng" + "Ngày nhập"; chỉ ghi mốc; chữ sai báo lỗi; "Không" là bỏ khai.
- Ghi phiếu nhập qua máy chủ: NSX + 2 tháng; tính từ NSX mà thiếu NSX thì trống; ngày nhập + 10 ngày; HSD ghi tay giữ nguyên; mã không khai thì trống.

## 4. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
