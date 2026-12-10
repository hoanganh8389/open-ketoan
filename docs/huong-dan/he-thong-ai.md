# Cấu hình AI (HT21)

<!-- [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 (đóng góp) -->

AI đọc bản scan / ảnh / PDF (hợp đồng, phụ lục, thông báo chương trình) và điền sẵn. AI chỉ **đề xuất**: người dùng xem lại rồi mới Ghi.

**Bật lần đầu**
1. Thẻ **Kết nối**: tích **Cho phép dùng**, chọn nhà cung cấp và mô hình, dán **Khoá API** → **Ghi**.
2. Bấm **Thử kết nối**. Báo "Kết nối được" là dùng được.

- Khoá được mã hoá trên máy chủ. Không ai xem lại được, chỉ đặt mới hoặc xoá.
- **Giới hạn lượt / tháng** để kiểm soát chi phí. Tệp đã đọc trước đó thì dùng lại kết quả, không tốn lượt.
- Báo "máy chủ chưa bật mã hoá bí mật" thì quản trị máy chủ phải đặt biến `BIZCITY_SECRETS_KEY`.

**Nhận diện hợp đồng**
1. Mở hợp đồng ở chế độ thêm / sửa → **Nhận diện từ bản scan** → chọn tệp → **Nhận diện**.
2. Hộp kết quả:
   - xem cảnh báo (số liệu lệch, chữ viết tay, số hợp đồng trùng);
   - sửa ô AI đọc sai, bỏ tích ô không muốn điền;
   - chọn đối tác và đơn vị ký.
3. **Điền vào hợp đồng** → xem lại → **Ghi**. Khi Ghi:
   - tệp scan tự đính kèm vào hồ sơ hợp đồng;
   - toàn bộ nội dung đọc được lưu ở **Chi tiết nhận diện từ bản scan**.

- Đối tác chưa có trong danh mục: bấm **+ Tạo đối tác từ bản scan**. Tên, MST, địa chỉ, tài khoản, người đại diện đã điền sẵn → **Ghi**.

**Lập tiếp từ kết quả** (mục Chi tiết nhận diện của hợp đồng)
- **Lập bảng giá**: mã hàng đã khớp sẵn theo mã vạch, giá quy về chưa thuế → tích dòng → **Ghi**.
- **Lập chính sách nháp**: chính sách tạo ở trạng thái Ngừng áp dụng. Kiểm tra rồi bật.
- **Lập lịch kỳ thanh toán** (hợp đồng có kỳ, vd thuê nhà): dựng từ giá theo giai đoạn hoặc lịch ghi trong văn bản. Kỳ đã trả giữ nguyên.

**Văn bản bổ sung của hợp đồng: phụ lục, thông báo chương trình, báo giá**
- Phụ lục là **điều chỉnh** hợp đồng → thành phụ lục nháp chờ duyệt, ở Lịch sử điều chỉnh (như nút Điều chỉnh).
- Thông báo chương trình, báo giá **không** điều chỉnh hợp đồng → chỉ gắn làm tài liệu, lập giá / chính sách nháp từ đó.

1. Mở hợp đồng gốc → **Nhận diện từ bản scan** (nút ở đầu hợp đồng đang xem) → chọn tệp → **Nhận diện** → **Gắn vào hợp đồng**.
2. Tệp scan tự vào Hồ sơ đính kèm của hợp đồng, đúng nhóm.
3. Phụ lục của hợp đồng đang hiệu lực: tự lập **phụ lục nháp** với các nội dung khác hợp đồng (hiệu lực, giá trị, hạn thanh toán, đổi trả, điều khoản). Xem ở **Lịch sử điều chỉnh** → Gửi duyệt.
4. Từ văn bản đã gắn, lập bảng giá / chính sách như trên.

Nhận diện từ màn thêm hợp đồng mà văn bản là phụ lục / thông báo: hộp kết quả gợi ý hợp đồng gốc (theo số hợp đồng ghi trên văn bản, theo đối tác) để gắn thay vì lập hợp đồng mới.

**Mẫu học**
- Ô sửa ở hộp kết quả được ghi lại tự động. Thẻ **Mẫu học** gom chúng ở **Gợi ý từ các lần sửa** → **Tạo mẫu học** (hoặc **Cập nhật mẫu** nếu đã có) → **Ghi**.
- Hoặc sửa xong bấm **Lưu thành mẫu học** ngay ở hộp kết quả. Lần sau văn bản giống thế (cùng MST, cùng loại), AI đọc đúng.
- Khai tay ở thẻ **Mẫu học**: tên, áp khi nào, gợi ý cho AI. Không dùng nữa thì bỏ tích **Đang dùng**.

**Lịch sử nhận diện**: ai đọc, lúc nào, tệp gì, đọc được hay lỗi, token, đã áp vào hợp đồng nào. Nhấp đúp một dòng để xem chi tiết.
