# NT-MH-054 · Phiếu mua: dòng Cộng kẻ ô theo cột, bỏ gợi ý dưới dòng trống, ô Tên NCC thẳng hàng; danh sách ghim cột Chức năng
<!-- [2026-12-09 kiennt] NGHIEM-THU — người dùng gửi ảnh phiếu mua CCDC, yêu cầu 4 việc giao diện. (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng (web) — `chung-tu/PhieuMuaForm.tsx`, `mua-hang.css`; dùng chung `components/DataGrid.tsx` (không sửa API, không migration) |
| Màn hình | Phiếu mua (MH11 lập / sửa / xem); mọi danh sách dùng DataGrid có cột cuối "Chức năng" |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng
1. Ô **Tên nhà cung cấp** thấp hơn ô Nhà cung cấp bên cạnh (nhãn có nút (i) cao hơn nhãn thường).
2. Dưới dòng trống của bảng hàng có nút "Điền mặt hàng của NCC" và chữ "· hoặc Ctrl + V dán dòng hàng chép từ Excel".
3. Dòng cuối bảng hàng là một ô chữ dài "Cộng — mua … · KM người bán … · KM NTD / quà … Tiền hàng … − CK …", không kẻ ô theo cột.
4. Danh sách nhiều cột: cuộn ngang thì cột **Chức năng** (nút thao tác) trôi mất.

## 2. Thay đổi
- Nhãn có nút (i) giữ đúng một dòng như nhãn khác → ô Tên NCC thẳng hàng với ô bên cạnh.
- Bỏ nút "Điền mặt hàng của NCC" và chữ Ctrl + V dưới dòng trống (vẫn có ở **Lấy từ ▾**; dán Excel vẫn dùng được). Nút "Chép dòng hàng của phiếu trước" giữ nguyên.
- Dòng **Cộng**: mỗi cột một ô, kẻ ô như thân bảng; chữ "Cộng" ở ô Mã hàng; tổng nằm đúng cột:
  - **SL**: tổng số lượng (rê chuột: mua · KM người bán · KM NTD / quà);
  - **CK** (đ): tổng chiết khấu (rê chuột: tiền hàng − chiết khấu);
  - **Thành tiền**, **Thuế GTGT**, **Tổng cộng**.
  - Cột khác để trống. Phiếu nhiều chi nhánh: nhãn vẫn là "Cộng <chi nhánh>".
- DataGrid: cột cuối có tiêu đề **Chức năng** mà màn chưa khai ghim → tự ghim mép phải (màn đã khai `ghim` thì theo màn).

## 3. Kết quả mong đợi
| Ca | Mong đợi |
|---|---|
| Phiếu mua mới, chọn NCC | Ô Tên NCC cùng hàng với ô Nhà cung cấp |
| Bảng hàng chưa có dòng, NCC có phiếu trước | Chỉ còn nút Chép dòng hàng…; không còn "Điền mặt hàng của NCC", không còn chữ Ctrl + V |
| Bảng có 2 dòng, SL 1 + 1 | Ô SL dòng Cộng = 2; các ô kẻ viền thẳng cột với thân bảng |
| Dòng có giá, CK, thuế | Ô Thành tiền / Thuế / Tổng cộng / CK ghi tổng tương ứng |
| MH11 danh sách hẹp, cuộn ngang | Cột Chức năng đứng yên mép phải |

## 4. Kiểm
- `tsc`, `scripts/kiem-chuan.sh`, `tests/conformance/selfcheck.mjs`, `scripts/kiem-ghim-loi.mjs`; ảnh chụp phiếu mua mới 2 dòng + MH11 danh sách hẹp.
