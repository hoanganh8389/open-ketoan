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

**Mẫu học**
- Sửa ô AI đọc sai ở hộp kết quả → **Lưu thành mẫu học**. Lần sau văn bản giống thế (cùng MST, cùng loại), AI đọc đúng.
- Khai tay ở thẻ **Mẫu học**: tên, áp khi nào, gợi ý cho AI. Không dùng nữa thì bỏ tích **Đang dùng**.

**Lịch sử nhận diện**: ai đọc, lúc nào, tệp gì, đọc được hay lỗi, token, đã áp vào hợp đồng nào. Nhấp đúp một dòng để xem chi tiết.
