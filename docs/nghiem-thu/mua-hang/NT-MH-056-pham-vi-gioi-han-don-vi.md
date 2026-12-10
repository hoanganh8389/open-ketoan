# NT-MH-056 · Hợp đồng mua hàng: ô chọn đơn vị chỉ hiện đơn vị trong Phạm vi áp dụng
<!-- [2026-12-10 kiennt] NGHIEM-THU — NT-MH-056: tạo phiếu theo yêu cầu người dùng 10/12/2026 ("phạm vi áp dụng được chọn thì các phần sau đó của màn các phần nút chọn chi nhánh chỉ giới hạn hiện thị các chi nhánh được áp dụng thôi để tránh người dùng chọn nhầm hoặc khó tìm kiếm đúng chi nhánh"); chốt qua câu trả lời 10/12: áp ở Giá và chính sách, form chính sách, đơn đặt hàng theo hợp đồng; ẩn đơn vị ngoài phạm vi, giữ cấp cha mờ; dữ liệu cũ ngoài phạm vi chỉ cảnh báo. -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH29 Hợp đồng mua hàng (`/mua-hang/hop-dong/chi-tiet`); phiếu đặt hàng lập theo hợp đồng (`/mua-hang/tong-hop?moi=order&hd=…`) |
| Bộ phận yêu cầu | Phòng mua hàng |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Hợp đồng chỉ thực hiện ở một số đơn vị (Phạm vi áp dụng). Các ô chọn đơn vị phía sau vẫn hiện mọi chi nhánh, nên người dùng dễ chọn nhầm đơn vị ngoài hợp đồng và khó tìm đúng đơn vị trong danh sách dài.

## 2. Khai báo trước
- Phạm vi áp dụng = danh sách đơn vị đã chọn, **gồm mọi đơn vị con** của đơn vị đó (cùng cách hiểu với Đăng ký thực hiện).
- Phạm vi để trống = tất cả chi nhánh: các ô chọn giữ nguyên như cũ.
- Các ô bị giới hạn:
  1. **Giá và chính sách**, nút chọn đơn vị để khai giá / chính sách riêng. Dòng "Công ty (áp mọi đơn vị)" giữ nguyên.
  2. **Form chính sách** mở từ hợp đồng (Giá và chính sách, Điều khoản công nợ, màn chi nhánh hợp đồng), ô **Chi nhánh áp dụng**, cả thẻ Cây và thẻ Danh sách. Để trống ghi là "Mọi chi nhánh trong phạm vi hợp đồng".
  3. **Phiếu đặt hàng / chứng từ mua chọn hợp đồng có phạm vi**: ô **Chi nhánh lập chứng từ** và ô **Chi nhánh nhận hàng**.
  - Ô đơn vị của **Đăng ký thực hiện** đã giới hạn theo phạm vi từ trước, không đổi.
- Hiển thị: chỉ hiện đơn vị trong phạm vi. Cấp trên của chúng hiện mờ, không chọn được, để thấy vị trí trong cây. Đơn vị đã chọn từ trước mà nay ngoài phạm vi vẫn hiện, để bỏ chọn được.
- Đổi Phạm vi áp dụng mà giá / chính sách của hợp đồng đã khai cho đơn vị nay ngoài phạm vi: **hiện cảnh báo** liệt kê đơn vị và số dòng giá / chính sách, **vẫn ghi được**.
- Chỉ đổi giao diện. Không migration, không đổi API.

## 3. Các bước thao tác
1. Mở hợp đồng 30/11-001, phần **Phạm vi áp dụng** chọn CNDN (Chi nhánh Đà Nẵng, có 2 cửa hàng con) → Ghi.
2. Phần **Giá và chính sách** bấm nút đơn vị: chỉ còn CNDN và 2 cửa hàng con, CN01 hiện mờ ở trên.
3. Thêm chính sách: ô **Chi nhánh áp dụng** thẻ Cây chỉ còn nhánh CNDN; thẻ Danh sách chỉ còn 3 đơn vị.
4. **Thực hiện hợp đồng → Lập đơn đặt hàng**: ô Chi nhánh lập chứng từ và Chi nhánh nhận hàng chỉ còn CNDN và cửa hàng con.
5. Sửa Phạm vi áp dụng bỏ CNDN, chọn HY01, trong khi đã có giá khai riêng cho CNDN → dòng cảnh báo hiện; bấm Ghi vẫn ghi được.

## 4. Kết quả mong đợi
- Bước 2–4 không còn đơn vị ngoài phạm vi để chọn; ô tìm chỉ tìm trong phạm vi.
- Hợp đồng không chọn phạm vi: mọi ô như trước.
- Bước 5: cảnh báo "Giá / chính sách đã khai cho đơn vị ngoài phạm vi: CNDN (n dòng)…", hợp đồng vẫn ghi.

## 5. Kết quả chạy
- 10/12/2026, nhánh `feat/mh29-pham-vi-don-vi` (từ `dev`):
  - typecheck đạt; `kiem-chuan.sh` đạt.
  - selfcheck bằng nền `dev` (8 không đạt · 22 nợ cũ, không mục mới). Ô bị mờ có ghi lý do và cách gỡ (R-BLOCK-1).
- Chỉ đổi giao diện; không test API mới. Bước 1–5 chờ phòng mua hàng thao tác trên máy thật.
