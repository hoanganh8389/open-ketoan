# Bán buôn (BH32)
<!-- [2026-12-24 10:30 PM Nguyễn Văn Thủy] BAN-BUON — hướng dẫn chứng từ bán buôn kiêm xuất kho, lý do, tài khoản ngầm định (đóng góp) -->

Chứng từ bán buôn là **hoá đơn bán kiêm xuất kho**: một phiếu, ghi sổ là có đủ doanh thu, công nợ, thuế và xuất kho giá vốn. Không lập phiếu xuất kho riêng.

## Lập chứng từ

1. **Bán hàng → Bán buôn → Thêm.**
2. **Lý do (\*)**: mặc định *Bán buôn cho khách hàng*. Chọn lý do khác khi:
   - *Xuất bán hàng chi nhánh khác* — bán cho chi nhánh khác MST; khách = đối tượng đại diện chi nhánh nhận.
   - *Trả hàng nội bộ về chi nhánh* — chi nhánh trả hàng về chi nhánh đã bán.
   Hai lý do này là **bán nội bộ**: đơn giá tự điền = giá vốn tạm tính (nút **Giá vốn** đặt lại), giá vốn ghi ngay bằng tiền hàng.
3. **Khách hàng (\*)**: chọn từ danh mục; tên, MST hiện ngay dưới.
4. **Chi nhánh, kho xuất** ở thẻ Chi nhánh, kho. Mọi dòng xuất từ kho này.
5. Dòng hàng: mã, số lượng, đơn giá, % thuế — tiền, thuế phần mềm tính.
6. Thu tiền (nếu thu ngay) ở thẻ Thu tiền; để trống = ghi công nợ. Hoá đơn ở thẻ Hoá đơn.
7. **Ghi** lưu nháp · **Duyệt (ghi sổ)** vào sổ và trừ tồn · **Thoát**.

Số chứng từ: dải riêng `BB` + năm tháng + 6 số, theo chi nhánh.

## Sửa, huỷ

Chứng từ đã ghi sổ không sửa trực tiếp, không xoá: **Lập điều chỉnh** (phiếu mới số tiếp theo, phiếu cũ đảo bút toán và kho khi phiếu mới ghi sổ) hoặc **Huỷ** (đảo).

## Tài khoản

Mỗi lý do có tài khoản ngầm định riêng, khai ở **Tài khoản ngầm định (ACC41) → Hoá đơn bán buôn**: mỗi lý do một nhóm (doanh thu, thuế đầu ra,
giá vốn, thu tiền). Bấm một dòng để sửa TK phải thu, TK doanh thu, TK giá vốn của lý do.

| Lý do | Phải thu (Nợ) | Doanh thu (Có) | Giá vốn (Nợ) |
|---|---|---|---|
| Bán buôn cho khách hàng | 1311 | 51111 | 6321 (tính cuối tháng) |
| Xuất bán chi nhánh khác | 13681 | 51116 | 6326 (= tiền hàng, ghi ngay) |
| Trả hàng nội bộ về chi nhánh | 33681 | 51116 | 6326 (= tiền hàng, ghi ngay) |

Trên phiếu, bật **Hiển thị tài khoản** ở chân phiếu: mỗi dòng có cột TK phải thu, TK doanh thu, TK giá vốn điền sẵn theo lý do — sửa từng dòng
được, sổ ghi đúng TK trên dòng. Thuế theo loại thuế, Có kho theo loại kho.

Thêm lý do: ACC41 → Hoá đơn bán buôn → **Thêm ▾ Lý do bán buôn** (tích *Bán nội bộ* nếu là chi nhánh khác MST; TK điền sẵn theo lý do mẫu).

## Quyền

Xem: Xem phiếu bán. Lập / sửa: Lập phiếu bán buôn. Ghi sổ: Ghi sổ phiếu bán buôn. Lập điều chỉnh, huỷ: Điều chỉnh, huỷ phiếu bán buôn (Hệ thống → Phân quyền).
