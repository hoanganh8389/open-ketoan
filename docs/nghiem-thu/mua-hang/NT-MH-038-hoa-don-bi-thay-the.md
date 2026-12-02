# NT-MH-038 · Hoá đơn đầu vào "Bị thay thế" trên cổng thuế: không sửa, không huỷ, không lập chứng từ
<!-- [2026-12-01 11:36 AM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH22 Xử lý hoá đơn đầu vào → hộp Hoá đơn NCC |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 01/12/2026 |
| Trạng thái | Chờ nghiệm thu (yêu cầu 01/12/2026: "với trạng thái thay thế không cho huỷ hay sửa hoá đơn") |

## 1. Yêu cầu

Hoá đơn có trạng thái **Bị thay thế** trên cổng thuế (cầu nối hoá đơn ghi `tthai = 4`) không còn giá trị sử dụng. Hiện vẫn bấm **Sửa**, **Huỷ hoá đơn** được. Sửa: không cho sửa / huỷ, báo như phần mềm kế toán thường dùng: *"Hoá đơn … có trạng thái là Hoá đơn bị thay thế nên không còn giá trị sử dụng…"*.

## 2. Thay đổi

| # | Chỗ | Sau khi sửa |
|---|---|---|
| 1 | Hộp hoá đơn NCC (MH22), hoá đơn bị thay thế | Đầu hộp có nhãn **Bị thay thế** và dòng nhắc: *"Hoá đơn C26TYY-… có trạng thái là Hoá đơn bị thay thế nên không còn giá trị sử dụng. Không sửa, huỷ hay lập chứng từ từ hoá đơn có trạng thái này. Dùng hoá đơn thay thế (cùng NCC, trạng thái "Thay thế") để lập chứng từ."* |
| 2 | Nút **Sửa**, **Huỷ hoá đơn**, **Lập phiếu nhập từ hoá đơn** | Bấm → hộp **Cảnh báo** nhỏ với câu trên, nút Đóng; hộp hoá đơn vẫn ở chế độ xem, không hỏi lý do huỷ |
| 3 | Máy chủ — `PUT /purchase/invoices/:id`, `POST /purchase/invoices/:id/cancel` | Hoá đơn bị thay thế → 409 (`INVOICE_REPLACED`) cùng câu trên |
| 4 | Cầu nối hoá đơn | **Không đổi** — cầu nối vẫn cập nhật trạng thái / đính tệp cho hoá đơn đã có (đường cập nhật riêng, không qua sửa của người dùng) |

Không đổi: hoá đơn **Thay thế** (bản mới) và các trạng thái khác (Gốc, Điều chỉnh, Bị điều chỉnh, Bị huỷ) thao tác như cũ. Danh sách MH22 vẫn hiện hoá đơn bị thay thế (cột *Trên cổng thuế*).

## 3. Cách kiểm tra

1. MH22 → mở hoá đơn có cột *Trên cổng thuế* = **Bị thay thế** → thấy nhãn và dòng nhắc.
2. Bấm **Sửa** → hộp Cảnh báo; Đóng → hộp hoá đơn vẫn chế độ xem.
3. Bấm **Huỷ hoá đơn** → hộp Cảnh báo, không hỏi lý do; hoá đơn không bị huỷ.
4. Mở hoá đơn **Thay thế** / **Gốc** → Sửa, Huỷ như cũ.

## 4. Kiểm thử tự động

- `apps/api/test/nt-mh-038-hoa-don-bi-thay-the.test.ts`: hoá đơn `tthai 4` → sửa / huỷ 409, dữ liệu giữ nguyên; hoá đơn gốc sửa / huỷ được.
- `hoa-don-xml.test.ts` (cầu nối) vẫn đạt — cập nhật hoá đơn bị thay thế qua cầu nối không bị chặn.
- Kiểm trên màn 01/12/2026: hoá đơn thử C26TYY-90711 (bị thay thế) — Sửa / Huỷ hoá đơn hiện hộp Cảnh báo.

## 5. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
