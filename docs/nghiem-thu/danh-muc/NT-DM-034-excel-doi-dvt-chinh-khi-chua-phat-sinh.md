# NT-DM-034 · Nhập Excel mặt hàng: đổi ĐVT chính của mã chưa có nhập xuất
<!-- [2026-12-30 02:47 PM Võ Hoàng] NGHIEM-THU — NT-DM-034: tạo phiếu theo chốt 30/12 (cách 2) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục › Hàng hoá, dịch vụ (DM10) — Nhập Excel |
| Màn hình | **DM10 › Nhập Excel** (`apps/web/src/lib/nhapExcel.ts`, loại `mat-hang`); máy chủ `apps/api/src/modules/catalog/catalog-import.ts` |
| Bộ phận yêu cầu | Danh mục — Võ Hoàng, chốt 30/12/2026 |
| Ngày tạo | 30/12/2026 |
| Trạng thái | **Đã chốt (Võ Hoàng chốt 30/12/2026 — "cách 2")** |
| Phạm vi nhánh | open-ketoan `feat/nt-dm-034-excel-doi-dvt-chua-phat-sinh` → dev. Không migration, không quyền mới, không cài đặt mới |

## 1. Mục đích

Nhập Excel ĐVT cho mã hàng đã có thì 247 / 337 dòng bị lỗi `ĐVT "Bộ" khác ĐVT đang có "Cái" — đổi ĐVT ở form mặt hàng`. Các mã này được tạo sẵn với ĐVT "Cái" nhưng chưa có nhập xuất nào, nên đổi ĐVT chính không làm sai số liệu cũ. Sửa tay 247 mã ở form thì quá lâu.

## 2. Chốt 30/12/2026 (Võ Hoàng)

| Câu | Chốt |
|---|---|
| 1 | Mã **chưa có nhập xuất** thì nhập Excel **đổi được ĐVT chính** (ĐVT tỉ lệ 1) |
| 2 | Mã **đã có nhập xuất** thì vẫn báo lỗi như cũ, kèm lý do "đã có nhập xuất" |
| 3 | Không làm cách đổi tên ĐVT cho mã đã có nhập xuất (cách 3) |

"Đã có nhập xuất" dùng đúng định nghĩa sẵn có của nút **Xoá mặt hàng** và ô **Gửi lên thuế** (`hasMovements` ở `catalog.service.ts`): có dòng ở sổ nhập xuất kho `inventory_movements` theo mã hiện tại hoặc theo định danh mặt hàng (kể cả mã cũ trước khi đổi). Mọi phiếu đã ghi sổ có hàng (nhập mua, xuất bán, POS, chuyển kho, kiểm kê, tồn đầu kỳ) đều sinh dòng ở đây.

## 3. Cách làm

- Đổi ĐVT chính qua `saveProduct` (cùng đường ghi với form DM10): ĐVT cũ bỏ đi, ĐVT mới là ĐVT nhỏ nhất (tỉ lệ 1). Các ĐVT quy đổi khác của mã giữ nguyên tỉ lệ.
- **Giá không mất:** giá ở các bảng giá đang ghi theo ĐVT cũ chuyển sang ĐVT mới (cùng tỉ lệ 1 nên cùng nghĩa). Máy bán nhận bản xoá giá theo ĐVT cũ và giá mới theo ĐVT mới như khi sửa ở form.
- Giá mua theo nhà cung cấp và mã NCC ghép (`supplier_products`, `supplier_item_aliases`) đang ghi ĐVT cũ cũng chuyển sang ĐVT mới.
- Cùng dòng có cột **Quy đổi ĐVT** thì quy đổi tính theo ĐVT chính mới. Quy đổi ghi trùng tên ĐVT chính mới thì báo lỗi như cũ.
- Phiếu nháp (chưa ghi sổ) đang ghi ĐVT cũ không tự sửa; lúc ghi sổ sẽ báo ĐVT không có, người lập chọn lại ĐVT.
- Bước **Kiểm tra dữ liệu**: dòng đổi ĐVT hiện là **Cập nhật**, cột ĐVT ghi ĐVT mới, ô "đang có" ghi ĐVT cũ.

## 4. Kiểm thử

| # | Tình huống | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| T1 | Mã đã có ĐVT "Cái", chưa nhập xuất, tệp ghi ĐVT "Bộ" | Kiểm tra: Cập nhật, không lỗi. Ghi: ĐVT chính là "Bộ" tỉ lệ 1, không còn "Cái" | ✅ 30/12 |
| T2 | Như T1, mã có giá bán theo "Cái" | Sau ghi: giá cùng số tiền nằm ở ĐVT "Bộ" | ✅ 30/12 |
| T3 | Như T1, mã có ĐVT quy đổi "Thùng = 24" | Sau ghi: vẫn "Thùng = 24" (24 Bộ) | ✅ 30/12 |
| T4 | Như T1, cùng dòng ghi Quy đổi `Thùng=12` | Sau ghi: Bộ tỉ lệ 1, Thùng tỉ lệ 12 | ✅ 30/12 |
| T5 | Mã đã có nhập xuất, tệp ghi ĐVT khác | Lỗi "đã có nhập xuất", không ghi | ✅ 30/12 |
| T6 | Mã đã có, tệp ghi đúng ĐVT đang có hoặc để trống | Như cũ, không đổi gì ĐVT | ✅ 30/12 |
| T7 | Thử trên màn DM10 với tệp thật (thử trên máy local) | Các mã chưa nhập xuất qua được | Chờ Hoàng thử |

Test `apps/api/test/nt-dm-034-excel-doi-dvt.test.ts` 2/2 (T1–T6); chạy trên mã cũ 2/2 đỏ. `apps/api/test/catalog-import.test.ts` sửa ca "đổi ĐVT bị báo lỗi" thành mã chưa nhập xuất đổi được: 2/2.
