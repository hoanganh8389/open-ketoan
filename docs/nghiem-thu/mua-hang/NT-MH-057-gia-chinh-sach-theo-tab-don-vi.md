# NT-MH-057 · Hợp đồng mua hàng: Giá và chính sách theo tab đơn vị, quyền khai / xem theo chi nhánh
<!-- [2026-12-10 kiennt] NGHIEM-THU — NT-MH-057: tạo phiếu theo yêu cầu người dùng 10/12/2026 ("với chủ sở hữu có quyền khai giá cho công ty và khai giá cho đơn vị. Với user khác thì chỉ được khai giá cho chi nhánh được cấp quyền và đang chọn thôi. Hiển thị các chính sách giá theo các tab… User cũng chỉ được xem chính sách giá của chi nhánh đang hoạt động thôi"); chốt 10/12: chủ sở hữu = Chủ đơn vị; giá Công ty người khác xem được, không sửa; chặn cả giao diện lẫn máy chủ; tab Công ty + mỗi đơn vị một tab. -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH29 Hợp đồng mua hàng (`/mua-hang/hop-dong/chi-tiet`), phần **Giá và chính sách** |
| Bộ phận yêu cầu | Phòng mua hàng |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | Phân quyền theo chi nhánh |
| Liên quan | NT-MH-056 (ô chọn đơn vị theo Phạm vi áp dụng) |

## 1. Mục đích quản trị
Giá và chính sách của hợp đồng có hai lớp: lớp **Công ty** (áp mọi đơn vị) và lớp **từng đơn vị** (giá riêng, đơn vị đó và đơn vị con ưu tiên dùng). Hiện ai có quyền sửa hợp đồng cũng khai được cả hai lớp cho mọi đơn vị, và thấy giá của mọi chi nhánh. Cần:
- Chỉ **Chủ đơn vị** quyết giá chung của Công ty và giá của mọi đơn vị.
- Người ở chi nhánh chỉ khai giá cho **chính chi nhánh mình đang làm việc**, và chỉ thấy giá áp cho chi nhánh đó.
- Bỏ cách "chọn đơn vị rồi khai" dễ nhầm, thay bằng **tab theo đơn vị**.

## 2. Khai báo trước
- **Chủ sở hữu** = người có vai trò Chủ đơn vị (vai trò chính hoặc gán thêm toàn đơn vị còn hiệu lực). Kế toán trưởng và vai trò khác là **người dùng chi nhánh**.
- **Chi nhánh đang làm việc** = chi nhánh chọn ở nút trên thanh trên cùng. **Được cấp quyền** = trong phạm vi làm việc của người dùng (Hệ thống → gán vai trò theo chi nhánh; chưa bật giới hạn theo chi nhánh hoặc không có lần gán theo chi nhánh = mọi chi nhánh).
- Áp cho giá và chính sách **thuộc hợp đồng** (có số hợp đồng). Giá mua ngoài hợp đồng (bảng giá NCC) giữ nguyên như cũ.
- Quyền sửa hợp đồng, khai giá, thêm chính sách vẫn như cũ; phiếu này chỉ thu hẹp **đơn vị** được khai / xem.

### Tab
| Người dùng | Các tab | Sửa được |
|---|---|---|
| Chủ đơn vị | **Công ty** · mỗi đơn vị trong Phạm vi áp dụng một tab (phạm vi trống = các đơn vị đã có giá / chính sách + nút "+ Đơn vị") | Mọi tab |
| Người dùng chi nhánh, đang làm việc ở X | **Công ty** · tab của các cấp trên X nếu có giá · tab **X** | Chỉ tab X, và chỉ khi X được cấp quyền và nằm trong Phạm vi áp dụng |

- Mỗi tab ghi số dòng giá / chính sách của đơn vị đó. Tab đang mở thì bảng giá, bảng chính sách, nút Thêm giá / Nhập Excel / Thêm chính sách đều thuộc đơn vị của tab.
- Tab chỉ xem có dòng ghi "Chỉ xem — giá do Chủ đơn vị khai" (hoặc "chi nhánh khác khai").
- Người dùng chi nhánh chưa chọn chi nhánh làm việc, hoặc chi nhánh đang chọn ngoài phạm vi / ngoài quyền: chỉ có tab Công ty (xem), dòng nhắc "Chọn chi nhánh làm việc để khai giá riêng".
- Bỏ ô "Khai giá và chính sách cho …", nút "Chuyển sang đơn vị khác", "Về khai giá Công ty". Bỏ cột chọn "Đơn vị khai" khi sửa bảng giá: dòng thêm ở tab nào thuộc đơn vị của tab đó.

### Máy chủ
- **Ghi** (lưu dòng giá, xoá dòng giá, thêm / sửa / xoá chính sách, áp chung / sao chép chính sách chi nhánh khác): người dùng chi nhánh chỉ được ghi dòng / chính sách thuộc hợp đồng mà **đơn vị là chi nhánh đang làm việc hoặc đơn vị con của nó** (chính sách: mọi đơn vị áp dụng), cả bản cũ lẫn bản mới khi sửa. Sai → lỗi 403 "Chỉ Chủ đơn vị khai giá / chính sách cho Công ty hoặc chi nhánh khác", không ghi gì.
  - **Đưa giá ngoài hợp đồng vào hợp đồng**: chỉ Chủ đơn vị (chạm giá Công ty và nhiều đơn vị một lúc).
  - **Áp chung** chính sách của chi nhánh khác = sửa chính sách đó → người dùng chi nhánh bị chặn; **Sao chép** thành bản riêng của chi nhánh mình thì được.
  - Form chính sách của người dùng chi nhánh: ô Chi nhánh áp dụng chỉ còn chi nhánh đang làm việc và đơn vị con.
- **Đọc** (bảng giá mua theo NCC, chi tiết hợp đồng, danh sách chính sách): người dùng chi nhánh chỉ nhận dòng thuộc hợp đồng của **Công ty, chi nhánh đang làm việc và cấp trên** của nó; dòng của chi nhánh khác bị bỏ.
- Đọc / ghi dùng chi nhánh đang làm việc gửi kèm mỗi yêu cầu (header chi nhánh). Lệnh mới `GET /api/v1/purchase/pham-vi-gia` trả phạm vi của người gọi để giao diện vẽ tab đúng luật máy chủ. Không migration.
- Lập phiếu không đổi: giá vẫn chọn theo thứ tự chi nhánh → cấp trên → Công ty.
- Ngoài phạm vi phiếu này: báo cáo đối chiếu giá hợp đồng, tra chính sách (có quyền riêng), giá trên phiếu đang mở, điều chuyển hạn mức nhãn giữa chi nhánh.

## 3. Các bước thao tác
1. Chủ đơn vị mở hợp đồng có Phạm vi áp dụng CNDN, HY01 → phần Giá và chính sách có tab **Công ty · CNDN · HY01**. Thêm giá ở tab Công ty và tab CNDN; thêm chính sách ở tab HY01.
2. Người dùng B (Kế toán, được cấp quyền ở CNDN) chọn chi nhánh làm việc **CNDN**, mở cùng hợp đồng → chỉ có tab **Công ty** (chỉ xem) và **CNDN** (sửa được). Không thấy giá / chính sách của HY01.
3. B thêm giá ở tab CNDN → ghi được, dòng thuộc CNDN. Ở tab Công ty không có nút Thêm / Sửa.
4. B đổi chi nhánh làm việc sang HY01 (không được cấp quyền) → chỉ còn tab Công ty (xem), dòng nhắc chọn chi nhánh.
5. Gọi thẳng API lưu giá với đơn vị trống hoặc HY01 bằng tài khoản B (làm việc ở CNDN) → 403.

## 4. Kết quả mong đợi
- Bước 1: Chủ đơn vị khai được mọi tab.
- Bước 2–4: người dùng chi nhánh chỉ sửa tab của chi nhánh đang làm việc được cấp quyền; không nhận dữ liệu của chi nhánh khác (cả trên màn lẫn từ API).
- Bước 5: máy chủ từ chối, không ghi.
- Đơn đặt hàng của CNDN vẫn lấy giá CNDN trước, rồi giá Công ty.

## 5. Kết quả chạy
- 10/12/2026, nhánh `feat/mh29-gia-tab-don-vi` (tách từ `feat/mh29-pham-vi-don-vi`):
  - Test máy chủ `apps/api/test/nt-mh-057-gia-theo-don-vi.test.ts` 4/4 đạt: phạm vi của Chủ đơn vị / kế toán trưởng ở CON57; đọc không lộ KHAC57; ghi giá / chính sách Công ty, cấp trên, chi nhánh khác, sửa theo id, xoá, đưa giá vào hợp đồng, áp chung → 403 và dữ liệu giữ nguyên; sao chép về CON57 được; Chủ đơn vị ghi mọi đơn vị.
  - 35 tệp test liên quan (hợp đồng, giá theo đơn vị, chính sách, phân quyền chi nhánh / màn hình) đạt; `authz-manifest` lệch nhãn quyền KHO04 có sẵn ở nền `dev`, không do phiếu này.
  - typecheck API + web đạt; `kiem-chuan.sh` đạt; selfcheck bằng nền `dev` (8 không đạt · 22 nợ cũ).
- Lưu ý: đơn vị bật giới hạn theo chi nhánh (`bizcity.authz.branch_scope`), người bị giới hạn gọi lệnh đọc không có tham số chi nhánh thì bị bỏ quyền đọc (luật NT-HT-003 có sẵn) — với các lệnh giá / chính sách / chi tiết hợp đồng điều này đã có từ trước phiếu này.
- Bước 1–5 trên giao diện chờ phòng mua hàng thao tác.
