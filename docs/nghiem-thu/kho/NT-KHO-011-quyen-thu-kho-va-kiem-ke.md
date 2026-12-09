# NT-KHO-011 · Quyền thủ kho cho vai Nhân viên; quyết định kiểm kê theo đúng vai, rủi ro cao
<!-- [2026-12-09 kiennt] NGHIEM-THU — tạo phiếu theo rà soát phân quyền 09/12/2026; người dùng chọn làm mục 1 và 3. (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — manifest `apps/api/src/phan-he/kho/bizcity.module.json`, `man-hinh-kho.ts`, `phieu-kho.ts`; cổng ô chọn hàng `modules/inventory/inventory-report.routes.ts` (không sửa lõi, không migration) |
| Màn hình | KHO01 Chuyển kho · KHO02 Kiểm kê · KHO08 / KHO09 Phiếu nhập / xuất kho · ô chọn hàng trên các phiếu kho · HT12 Vai trò (hiện quyền theo vai) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 09/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng (rà soát 09/12)
1. **Không có vai làm thủ kho.** Vai Nhân viên (theo chi nhánh) không có quyền Kho nào: không lập được phiếu nhập / xuất, chuyển kho, kiểm kê, không tìm được mặt hàng. Mọi nghiệp vụ kho dồn về Kế toán, hoặc đơn vị phải tự dựng vai ở HT12.
2. **Quyết định kiểm kê lệch khai báo.** Manifest khai quyết định / huỷ quyết định / bỏ ghi nhận chênh lệch kiểm kê chỉ cho Kế toán trưởng, nhưng màn KHO02 mượn kéo theo từ `documents:write` → Kế toán cũng có. Bốn quyền ghi nhận / bỏ ghi nhận / quyết định / huỷ quyết định sinh hoặc đảo bút toán mà để rủi ro thấp (cấp không cần mật khẩu, khoá API / trợ lý cũng nhận được).

## 2. Thay đổi

**Mục 1 — Nhân viên làm thủ kho** (gán tại chi nhánh thì chỉ làm ở chi nhánh đó, như luật phạm vi chi nhánh hiện có)

| Màn | Nhân viên được | Nhân viên không được |
|---|---|---|
| KHO08 / KHO09 | Xem danh sách, xem phiếu; lập / sửa phiếu nhập, xuất kho (vào **Chờ duyệt**) | Duyệt, bỏ duyệt, huỷ |
| KHO01 | Xem; lập phiếu chuyển (xuất); nhận hàng / bỏ nhận | Sửa phiếu đã ghi, huỷ / từ chối |
| KHO02 | Xem; lấy số tồn; lập, sửa biên bản nháp | Ghi nhận, xác minh, quyết định, các thao tác huỷ |
| Ô chọn hàng | Tìm mã / tên, ĐVT, **số lượng** tồn (không có giá trị) | — |

- Không mở cho Nhân viên: báo cáo (thẻ kho, tồn theo lô, nhập xuất tồn), sổ sách, giá trị hàng.
- Danh sách chứng từ chung: Nhân viên chỉ thấy loại mình được xem (phiếu chuyển kho, phiếu điều chỉnh kho) — phiếu thu / chi / hoá đơn… không lọt.

**Mục 3 — kiểm kê theo đúng vai, rủi ro cao**
- KHO02 thôi kéo theo từ quyền lõi: quyền kiểm kê theo đúng `roles` khai ở manifest.

| Quyền kiểm kê | Nhân viên | Kế toán | Kế toán trưởng | Chỉ xem / Kiểm soát / Nhà phát triển |
|---|---|---|---|---|
| Xem | ✔ | ✔ | ✔ | ✔ |
| Lập, sửa nháp | ✔ | ✔ | ✔ | |
| Ghi nhận chênh lệch (**cao**) | | ✔ | ✔ | |
| Xác minh | | ✔ | ✔ | |
| Bỏ ghi nhận (**cao**) | | | ✔ | |
| Quyết định xử lý (**cao**) | | | ✔ | |
| Huỷ quyết định (**cao**) | | | ✔ | |

- **Thay đổi với người dùng hiện tại:** Kế toán **mất** quyết định / huỷ quyết định / bỏ ghi nhận kiểm kê (trước có do kéo theo). Đơn vị muốn giữ: HT12 Cho đích danh quyền đó cho người cần (quyền cao → nhập lại mật khẩu).
- Vai trò của đơn vị chỉ Cho `documents:write` (không Cho quyền kiểm kê) không còn tự có các thao tác kiểm kê.
- Chủ sở hữu: toàn quyền như cũ.

## 3. Kết quả mong đợi

| Ca | Mong đợi |
|---|---|
| Nhân viên lập phiếu nhập kho, bấm Ghi | Phiếu "Chờ duyệt"; nút Duyệt / Huỷ không có; API duyệt, huỷ → 403 |
| Kế toán duyệt phiếu Nhân viên lập | Ghi sổ |
| Nhân viên lập phiếu chuyển CN01 → SHOP1, rồi nhận hàng | Xuất, nhận được; Huỷ → 403 |
| Nhân viên lấy số tồn, lập + sửa biên bản kiểm kê nháp | Được; Ghi nhận → 403 |
| Kế toán ghi nhận chênh lệch | Được |
| Kế toán bấm Quyết định xử lý | 403 |
| Kế toán trưởng Quyết định xử lý | Qua cửa quyền (luật nghiệp vụ như cũ) |
| Nhân viên tìm hàng ở ô chọn hàng | Thấy mã, tên, ĐVT, số lượng tồn |
| Nhân viên gọi danh sách phiếu chi | 403 hoặc danh sách rỗng |
| HT12: 4 quyền kiểm kê | Mức rủi ro cao; Cho thêm phải nhập lại mật khẩu |

## 4. Kiểm tự động
- `apps/api/test/quyen-thu-kho.test.ts` (mới): quyền theo vai, mức rủi ro, Nhân viên làm phiếu kho / chuyển kho / kiểm kê qua API, Kế toán không quyết định.
- `phan-quyen-man-hinh.test.ts`: Kế toán không còn quyết định kiểm kê (cập nhật theo luật mới).
- `phan-quyen-pham-vi-chi-nhanh.test.ts` ca 16: thu ngân không thấy phiếu chi (403 hoặc rỗng — Nhân viên nay có quyền xem phiếu kho).

## 5. Chưa làm (cần chốt riêng)
- Tách bắt buộc người lập / người duyệt; phân quyền đến từng phân kho.
- Thủ kho xem thẻ kho / tồn theo lô (đang là quyền báo cáo, có giá trị).
- Màn chờ nhập xuất KHO10 (đọc đơn mua / đơn bán) với Nhân viên.
