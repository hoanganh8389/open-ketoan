# 34 — Quy tắc "theo dõi chi tiết theo" của tài khoản (dùng chung toàn dự án)

<!-- [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — tài liệu 34 (đóng góp) -->

## 1. Vì sao

Trước đây tích một chiều ở tài khoản (Bộ phận, Hợp đồng, Nguồn vốn…) là chiều đó **bắt buộc** trên mọi dòng hạch toán. Phiếu thu / chi chỉ cần vài chiều nên bị chặn vì chiều không dùng, và mỗi màn tự viết một bản kiểm riêng (có màn thiếu cả cột để chọn — #76 tab Test).

## 2. Mô hình

Mỗi chiều đã tích có một **mức** (cột `accounts.detail_rule`, migration 0200; chỉ lưu chiều khác mặc định):

| Mức | Ý nghĩa |
|---|---|
| `bat_buoc` (mặc định) | Phải chọn — không khai mức thì như cũ |
| `mot_trong` | Ít nhất một trong nhóm: các chiều cùng mức này chỉ cần chọn một; nhóm một chiều = bắt buộc |
| `tuy_chon` | Màn hiện ô để chọn, không chặn |

Chiều: `costItem, department, contract, employee, case, project, capitalSource, cashItem`. Đối tượng không thuộc bộ này — tài khoản theo dõi đối tượng luôn bắt buộc đối tượng (sổ công nợ). Lưu chuyển tiền tệ, Mặt hàng chỉ phân loại.

Chiều đơn vị chưa khai danh mục (chưa có mã nào) thì chưa chặn.

## 3. Một nguồn duy nhất — dùng khi viết màn / nghiệp vụ mới

`packages/accounting-contracts/src/quy-tac/chi-tiet-tai-khoan.ts` (xuất từ `@ketoan/contracts`):

- `CHIEU_CHI_TIET` — danh sách chiều (key trên dòng, cờ tài khoản, cột CSDL, loại danh mục, nhãn).
- `mucChieu(tk, key)` / `chieuCuaTaiKhoan(tk)` — mức từng chiều; màn dùng để **hiện cột** (mọi chiều đã tích) và đánh dấu bắt buộc.
- `kiemChiTietDong([tkNợ, tkCó…], coGiaTri, dangDung)` — kiểm một dòng; `cauBaoThieu(x)` — câu báo lỗi tiếng Việt (máy chủ và màn hình nói giống nhau).
- `chuanQuyTacChiTiet(x)` — làm sạch bảng mức trước khi lưu.

Đang dùng ở: máy chủ ghi phiếu (`packages/kernel/src/modules/vouchers/voucher.service.ts`), phiếu thu / chi tiền mặt, tiền gửi (`CashVoucherForm`), chứng từ nghiệp vụ khác (`VoucherForm`), chứng từ ghi sổ (`ManualVoucherForm`), bù trừ / đặt cọc công nợ (`DebtVouchersPage`). Màn nhập mới có dòng hạch toán **phải** gọi các hàm này, không tự đọc cờ `track*`.

## 4. Giao diện khai báo

Danh mục › Hệ thống tài khoản (ACC1) › Theo dõi chi tiết theo: bảng hai cột **Theo dõi** | **Mức khi hạch toán**, dưới bảng là câu tóm tắt "Khi hạch toán vào tài khoản này: bắt buộc chọn …; chọn ít nhất một trong …; có thể chọn …". Trước đây có hai ô cùng tên "Mục thu/chi" — ô thứ hai thật ra là chỉ tiêu lưu chuyển tiền tệ, nay ghi đúng tên **Lưu chuyển tiền tệ**.

Test: `apps/api/test/chi-tiet-tai-khoan.test.ts`.

## 5. Báo lỗi có nút sửa ngay

<!-- [2026-12-03 06:30 PM Nguyễn Văn Thủy] HD — sửa nhanh từ báo lỗi (đóng góp) -->
Câu báo "tài khoản X bắt buộc phải chọn …" / "phải chọn ít nhất một trong …" ở bất kỳ màn nào kèm nút **Sửa cấu hình tài khoản X**: mở form tài khoản ngay trên màn đang làm (chế độ sửa), ghi xong phiếu đang mở đọc cấu hình mới — không phải tự đi tìm ACC1.

Dùng chung: `apps/web/src/components/SuaNhanhLoi.tsx`, đã gắn vào `ErrorBox`, dòng lỗi hộp chứng từ (`VoucherModal`) và dòng lỗi chân hộp thoại (`useKiemLoi`). Thêm loại lỗi cấu hình khác (vd thiếu quy tắc hạch toán, thiếu danh mục): thêm một mục vào `CACH_SUA` (mẫu nhận câu báo + nhãn nút + hộp mở ra).
