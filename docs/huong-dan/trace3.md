# Truy xuất nguồn gốc hàng bằng VnUid (KHO17, KHO18, KHO19)
<!-- [2026-12-27 08:13 PM khanhtd] NGHIEM-THU — NT-KHO-019: hướng dẫn ba màn Trace 3 (đóng góp) -->

VnUid là mã nội bộ, mỗi thùng / lốc / gói một mã, dán bằng tem có mã vạch. Quét VnUid thì biết hàng thuộc lô nào, nhập từ phiếu nào, đã xuất cho ai. VnUid **chỉ tra được trong phần mềm này**, không phải mã VNUID hay GS1. Tạo hay quét VnUid không ghi sổ và không đổi tồn kho.

## 1. Tạo VnUid và in tem (KHO17)

1. Bấm **Thêm**, chọn phạm vi:

| Phạm vi | Dùng khi |
|---|---|
| Theo lô | Hàng có số lô. Tem ghi lô và hạn dùng, tra thu hồi theo lô được |
| Theo đợt nhập | Dán tem ngay khi hàng về. VnUid nhớ phiếu nhập và nhà cung cấp |
| Theo mặt hàng | Hàng không theo lô |

2. Chọn chi nhánh, kho, rồi chọn hàng hoặc phiếu nhập. Bảng hiện tồn, số lượng đã có VnUid và số lượng chưa có VnUid.
3. Chọn đơn vị dán tem, nhập số VnUid. Phần mềm không cho tạo quá số lượng chưa có VnUid.
4. Bấm **Tạo và mở tem để in**. In lại sau: tích lần tạo → **In tem**. In lại không sinh mã mới.

Ví dụ: tồn 240 hộp, 1 thùng = 24 hộp. Tạo 8 VnUid thùng thì 192 hộp đã có VnUid, còn tạo được 2 thùng.

Đơn vị thùng / lốc không hiện ra: mặt hàng chưa khai tỉ lệ quy đổi, khai ở danh mục Mặt hàng.

**Khi in:** ở hộp in của trình duyệt chọn lề "Không", tỉ lệ 100%. In thử một tem và quét thử trước khi in cả loạt.

## 2. Quét khi xuất, nhận trả, chuyển kho (KHO18)

Quét là **tuỳ chọn**, không quét vẫn xuất bình thường.

1. Ghi sổ phiếu như thường lệ, rồi mở phiếu đó ở KHO18.
2. Đặt con trỏ ở ô quét và quét từng tem. Mã sai hàng, sai lô, sai kho, đã xuất hoặc vượt số lượng phiếu thì phần mềm báo và không ghi.
3. Quét nhầm: bấm **Bỏ quét** ở dòng VnUid, ghi lý do.

**Xuất lẻ một phần thùng:** hàng lẻ dùng chung VnUid của thùng. Gõ VnUid của thùng, bấm **Quét số lượng lẻ** và nhập số lượng theo đơn vị gốc. Phần còn lại vẫn mang VnUid đó và quét tiếp được ở phiếu khác.

Ví dụ: phiếu bán 82 hộp, quét 3 thùng (72 hộp) rồi quét lẻ 10 hộp từ thùng thứ tư. Thùng này còn 14 hộp, trạng thái "Đã mở, còn hàng lẻ".

Mỗi VnUid chỉ quét một lần ở một phiếu. Muốn đổi số lượng thì bỏ quét rồi quét lại.

**Huỷ phiếu đã quét:** số lượng đã quét ở phiếu đó tự trả về VnUid.

## 3. Tra cứu (KHO19)

- **Ô quét ở đầu màn:** xem nguồn gốc và lịch sử một VnUid.
- **Danh sách VnUid:** tìm theo mã, hàng, lô, số phiếu; in lại tem; huỷ VnUid.
- **Tra theo lô (thu hồi):** mọi phiếu có lô đó, gồm cả hàng không dán VnUid.
- **Cần đối chiếu:** nơi số lượng có VnUid lớn hơn tồn, thường do xuất mà không quét. Quét bù vào phiếu xuất, hoặc huỷ VnUid không còn dùng.

## Quyền

| Quyền | Vị trí có sẵn |
|---|---|
| Tạo, in tem, quét | Quản lý kho / Thủ kho, Bộ phận Mua hàng |
| Huỷ VnUid | Từ Quản lý kho trở lên. Có sẵn cho Giám đốc chi nhánh và chủ đơn vị; Quản lý kho phải được giao thêm, xem dưới |
| Chỉ xem | Kế toán hàng hoá, Kế toán tổng hợp, Kế toán trưởng, Giám đốc kinh doanh, Kiểm soát nội bộ |

**Giao quyền huỷ cho Quản lý kho:** phần mềm có một vị trí chung "Quản lý kho / Thủ kho", nên vị trí này không có sẵn quyền huỷ. Vào HT12 › Phân quyền, **Nhân bản** vị trí đó, thêm quyền huỷ VnUid rồi gán bản mới cho Quản lý kho.
