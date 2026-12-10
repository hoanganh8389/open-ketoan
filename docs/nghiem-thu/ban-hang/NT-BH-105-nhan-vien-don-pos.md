# NT-BH-105 · Nhân viên lập đơn máy bán: cột "Nhân viên" ở màn Đơn hàng, khối Nhân viên ở hoá đơn bán lẻ / phiếu trả
<!-- [2026-12-08 08:28 PM Võ Hoàng] NGHIEM-THU — NT-BH-105: tạo phiếu, đã chốt 08/12 (yêu cầu Ớt Chuông mục 11 + góp ý modal hoá đơn bán lẻ) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: máy bán POS (module `pos`), modal chứng từ hoá đơn bán lẻ / phiếu trả máy bán |
| Bộ phận yêu cầu | Ớt Chuông (yêu cầu bán hàng mục 11: thêm cột "Nhân viên" ở màn Đơn hàng); Võ Hoàng: khối Nhân viên của modal hoá đơn bán lẻ đang trống |
| Ngày tạo | 08/12/2026 |
| Trạng thái | **Đã chốt** 08/12/2026 (Hoàng: Mã NV = định danh tài khoản, chỉ đơn mới); đang làm |
| Liên quan | [NT-BH-007](NT-BH-007-pos-ca-ban-bao-cao.md) (danh sách đơn máy bán), [NT-BH-104](NT-BH-104-mo-chung-tu-ke-toan-moi-man.md) (modal chứng từ) |
| Trụ cột / tiêu chí | Không migration. Chứng từ bán / trả máy bán gửi sổ thêm trường `employee` (khuôn chứng từ đã có trường này; sổ tự thêm nhân viên vào DM04). API danh sách đơn của máy bán thêm `cashier` / `cashierId` (thêm, không đổi cũ). Không đổi bút toán, tiền, luồng bán |

## 1. Hiện trạng

| # | Lỗi / thiếu |
|---|---|
| a | Màn Đơn hàng của máy bán không biết ai lập đơn: API danh sách đơn chỉ trả bản chụp đơn, không trả tên thu ngân (dù bảng đơn đã lưu `cashier_name`) |
| b | Modal "Hoá đơn bán lẻ …" (BH13 / BH01): khối Nhân viên trống Mã NV / Tên NV, vì chứng từ bán máy bán gửi sổ không kèm nhân viên. Phiếu trả máy bán cũng vậy |

## 2. Cách làm (đã chốt)

| # | Việc | Tệp |
|---|---|---|
| T1 | Nhân viên lập phiếu = tài khoản đăng nhập: Mã NV = định danh tài khoản (`user:…`), Tên NV = tên hiển thị. Khoá API / AI không phải nhân viên thì không gửi | `modules/pos/api/domain/order.ts` |
| T2 | Chứng từ bán máy bán gửi sổ kèm `employee` | `modules/pos/api/domain/order.ts`, `modules/pos/api/order-service.ts` |
| T3 | Chứng từ trả hàng máy bán gửi sổ kèm `employee` (người lập phiếu trả) | `modules/pos/api/domain/returns.ts`, `modules/pos/api/return-service.ts` |
| T4 | Danh sách đơn của máy bán (`GET /m/pos/reports/orders`) trả thêm `cashier` (tên) và `cashierId` (định danh) | `modules/pos/api/shifts.ts` |
| T5 | Test tích hợp (đề xuất: tệp tạo ở nhánh code) | `apps/api/test/nt-bh-105-nhan-vien-don-pos.test.ts` |

Phần máy bán (tgs_pos, nhánh `ot-chuong` cho Ớt Chuông): màn Đơn hàng thêm cột "Nhân viên" sau "Ngày tạo", có ô lọc, có trong Excel xuất. Làm ở repo tgs_pos, PR riêng.

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 Đăng nhập máy bán, bán một đơn | Đơn mới |
| 3.2 Kế toán mở BH13, bấm đúp đơn vừa bán | Modal "Hoá đơn bán lẻ …", khối Nhân viên có Mã NV (`user:…`) và Tên NV của người bán |
| 3.3 DM04 Danh mục nhân viên | Có dòng nhân viên đó (sổ tự thêm) |
| 3.4 Máy bán trả hàng đơn trên, kế toán mở phiếu trả | Khối Nhân viên có người lập phiếu trả |
| 3.5 Máy bán (nhánh ot-chuong) › Đơn hàng | Cột "Nhân viên" có tên người lập từng đơn; lọc theo tên được; Excel có cột Nhân viên |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Đơn bán trước khi sửa | Khối Nhân viên trống như cũ, không đụng chứng từ đã ghi sổ (Hoàng chốt: chỉ đơn mới); cột Nhân viên ở máy bán vẫn có tên nếu bảng đơn đã lưu |
| 2 | Tài khoản không có tên hiển thị | Mã NV vẫn có; DM04 lấy tên = mã |
| 3 | Đơn gửi bù khi mất mạng | Nhân viên = tài khoản gửi đơn lên |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 08/12/2026 (thử trên máy local) |
| Bản code | nhánh `feat/nt-bh-105-nhan-vien-don-pos` |
| Kiểm | typecheck 0 lỗi; module pos 434/434; API NT-BH-105 3/3, NT-BH-007 5/5 |
