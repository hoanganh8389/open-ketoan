# Hợp đồng theo đơn vị (MH37)

<!-- [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ12 (đóng góp) -->

Hai luồng:
- **HO** lập hợp đồng ở *Hợp đồng mua hàng (MH29)*: thông tin, hàng hoá & giá, điều khoản → duyệt. Xem / duyệt đăng ký của mọi chi nhánh ở bước *Đăng ký thực hiện* của hợp đồng.
- **Chi nhánh** dùng màn này: chọn chi nhánh (người chỉ làm ở một chi nhánh thì đã chọn sẵn) → danh sách hợp đồng HO đã duyệt áp cho chi nhánh.

Mỗi dòng: tình trạng **Đăng ký thực hiện của đơn vị** (Chưa đăng ký · Nháp — chưa gửi · Chờ HO duyệt · Đang áp dụng), hạn mức của chi nhánh, đã nhận trong năm, còn nợ, số chính sách.

Bấm một dòng:
1. **Đăng ký** → khai hạn mức công nợ, hạn thanh toán (trống = theo hợp đồng), thời gian áp dụng → **Ghi nháp** → **Gửi duyệt**. HO duyệt xong mới dùng được.
2. **Chính sách của chi nhánh**: chiết khấu, khuyến mại, thưởng thực tế của chi nhánh (chỉ áp cho chi nhánh này).
3. **Chi nhánh khác đã khai**: chính sách chi nhánh khác đã có trong hợp đồng.
   - **Áp dụng chính sách chung**: dùng chung một bản (thêm chi nhánh mình vào phạm vi) — sửa một nơi, mọi chi nhánh đang dùng đều theo.
   - **Sao chép chính sách**: thành bản của chi nhánh mình, sửa không ảnh hưởng chi nhánh khác.
4. **Xem khung HO**: mở hợp đồng (chỉ xem nếu không có quyền sửa).

Chi nhánh **không thấy** hạn mức, công nợ, đăng ký của chi nhánh khác — chỉ thấy nội dung chính sách để dùng lại. Hạn mức công nợ / hạn thanh toán không dùng lại của chi nhánh khác.
