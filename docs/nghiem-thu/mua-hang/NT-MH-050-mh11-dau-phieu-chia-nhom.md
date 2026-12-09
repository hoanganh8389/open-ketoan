# NT-MH-050 · MH11 — đầu phiếu chia nhóm cho dễ nhìn
<!-- [2026-12-09 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng 09/12/2026 ("các input sắp xếp khá loạn, chia khu ra cho dễ nhìn hơn"). (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng — giao diện, `apps/web/src/phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx` + `components/khung/khung.css` (không sửa API, không đổi logic) |
| Màn hình | MH11 phiếu mua hàng (mọi loại: đơn đặt, phiếu nhập, trả hàng, đổi hàng, chi phí mua, giảm giá / thưởng, trả tiền, trả trước, quà) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng
Đầu phiếu là một lưới 6 cột, khoảng 30 ô bật / tắt theo loại phiếu xếp nối đuôi nhau. Chi nhánh, nhà cung cấp, điều khoản thanh toán và hợp đồng lẫn vào nhau; cùng một ô nằm chỗ khác nhau tuỳ phiếu.

## 2. Thay đổi
Đầu phiếu chia **3 nhóm cạnh nhau**, ngăn bằng đường kẻ dọc (dùng `NhomThongTin` + kiểu `.mh-head.co-nhom` sẵn có ở `components/khung`); trong nhóm 2 ô một hàng.

| Nhóm | Ô |
|---|---|
| **Nhà cung cấp · căn cứ** | Nhà cung cấp · Hợp đồng · Theo đơn đặt hàng · Lấy dòng hàng từ hoá đơn NCC (MH22) · Lý do nhập ngoài đơn · Phiếu nhập gốc / Trả cho phiếu nhập / Phân bổ vào phiếu nhập (theo loại phiếu) |
| **Chứng từ** | Số chứng từ · Ngày hạch toán · Chi nhánh lập chứng từ · Bộ phận · Khoản mục · Phân kho · ô riêng của loại phiếu (hoá đơn của đơn đặt, chiết khấu trên đơn, lý do trả / đổi, quà, khoản mục chi phí, giảm giá, ngày giao, ngân sách) |
| **Thanh toán** | Điều khoản TT · Số ngày được nợ · Hạn thanh toán · Còn phải trả + Trả tiền · Hình thức, tài khoản tiền, Số tiền, gợi ý số tiền, chiết khấu thanh toán (phiếu trả tiền / trả trước) |
| Hàng cuối | **Diễn giải** — một hàng trải hết bề ngang khối |

- Khung hẹp (≤ 1250px, vd đang mở bảng Trợ lý): 3 nhóm xếp chồng, kẻ ngang ngăn cách, ô trong nhóm trải ngang.
- Không đổi ô nào, nhãn, điều kiện hiện, cách tính — chỉ đổi chỗ.

## 3. Kết quả mong đợi

| Ca | Mong đợi |
|---|---|
| Mở phiếu nhập (sửa), màn ~1470px | 3 nhóm cạnh nhau, mỗi nhóm ~3 hàng; Diễn giải một hàng dưới cùng |
| Mở phiếu nhập đã duyệt | Còn phải trả + Trả tiền nằm ở nhóm Thanh toán |
| Màn hẹp 1170px | Nhóm xếp chồng, không ô bị ép / tràn sang nhóm bên |
| Thu gọn đầu phiếu | Như cũ (một dòng tóm tắt) |
| Các loại phiếu khác (trả hàng, trả tiền, chi phí, giảm giá, đơn đặt) | Ô riêng của loại phiếu hiện trong nhóm tương ứng, không mất ô nào |
