# NT-MH-052 · Phiếu mua: ô có nút + theo chuẩn chung, bỏ nút "Chọn…" trùng việc, ô ngày đủ rộng, Trợ lý mua hàng ở thanh công cụ mép phải
<!-- [2026-12-09 kiennt] NGHIEM-THU — người dùng gửi ảnh phiếu mua mới, yêu cầu 4 việc; làm theo nhánh giao diện khung (NT-MH-039 / NT-MH-048). (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng (web) — `chung-tu/PhieuMuaForm.tsx`, `hop-dong/ChonHopDong.tsx`; dùng chung `components/khung/ChonChungTu.tsx` + `khung.css`; thanh mép phải `layout/rail/RightRail.tsx`, `layout/rail/oGanThem.ts` (không sửa API, không migration) |
| Màn hình | Phiếu mua (MH11 lập / sửa / xem) — mọi loại phiếu mở từ MH11 |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng
1. Ô **Hợp đồng** có nút **+** đứng ngoài ô; các ô khác (Nhà cung cấp, Bộ phận, Khoản mục, Phân kho) nút + nằm trong ô.
2. **Theo đơn đặt hàng**, **Lấy dòng hàng từ hoá đơn NCC** (và các ô chọn chứng từ khác trên phiếu) có thêm nút "Chọn… (n)" — trùng việc với bấm ô.
3. Ô ngày (Ngày hạch toán, Hạn thanh toán) hẹp hơn các ô bên cạnh.
4. Trợ lý mua hàng là một cột bên phải trong phiếu (thu thành dải "‹ Trợ lý"); phiếu mở toàn trang che mất thanh công cụ mép phải.

## 2. Thay đổi
- Ô Hợp đồng dùng ô chọn chung: gõ tìm, nút **+ trong ô** thêm hợp đồng; "Mua hàng phát sinh (không hợp đồng khung)" vẫn là một dòng cuối danh sách (luật 09/12).
- Ô chọn chứng từ theo khung chung: **bấm ô là chọn**, bỏ nút "Chọn… (n)"; số chứng từ chọn được hiện nhỏ cuối ô; nút × bỏ chọn trong ô.
- Ô ngày ở đầu phiếu rộng bằng ô khác trong lưới.
- Nhà cung cấp: **ô Tên nhà cung cấp** riêng cạnh ô mã (thôi hiện dòng tên dưới ô mã); MST, địa chỉ rê chuột vào ô tên hoặc bấm (i) cạnh nhãn.
- Nhãn Lý do nhập ngoài đơn bỏ câu "— đúng quy trình là lập đơn đặt rồi 'Lập phiếu nhập' ở đơn".
- **Phiếu mua chừa thanh công cụ mép phải** (Việc · Trợ lý · Thông báo luôn thấy). **Trợ lý mua hàng** là nút đầu thanh, có số kiểm tra (đỏ = có lỗi chặn, vàng = cảnh báo); bấm mở bảng, kéo mép để đổi rộng (bấm đúp: mặc định). Phiếu một cột, bảng hàng rộng hết.
  - Giữ luật 09/12: mở phiếu thì Trợ lý thu; bấm Gửi duyệt / Duyệt còn lỗi, cảnh báo → tự mở bảng Trợ lý. Lần trước để mở thì phiếu sau tự mở.
  - Hộp thoại mở trên phiếu vẫn phủ lên thanh (không bị che).

## 3. Kết quả mong đợi
| Ca | Mong đợi |
|---|---|
| Phiếu mới, chọn NCC | Ô Hợp đồng có + trong ô; bấm + mở hộp Thêm hợp đồng; chọn "Mua hàng phát sinh" lấy / lập hồ sơ như trước |
| Ô Theo đơn đặt hàng / Lấy dòng hàng từ hoá đơn NCC | Không còn nút "Chọn…"; bấm ô mở hộp chọn |
| Ô Ngày hạch toán, Hạn thanh toán | Rộng bằng ô bên cạnh |
| Chọn nhà cung cấp | Ô Tên nhà cung cấp cạnh ô mã hiện tên; không còn dòng tên dưới ô mã |
| Mở phiếu | Thanh mép phải hiện; nút Trợ lý mua hàng có số kiểm tra |
| Bấm nút Trợ lý | Bảng Trợ lý (kiểm tra, giá mua, khuyến mại, công nợ) mở bên phải |
| Phiếu còn lỗi, bấm Gửi duyệt | Bảng Trợ lý tự mở |
