# Biểu đồ bán hàng (BH29)

Một màn nhìn nhanh **tốc độ bán** của toàn hệ thống hoặc của một nhánh cơ cấu. Mở màn thì menu trái tự thu gọn cho rộng chỗ; rời màn menu trở lại như cũ.

## Chọn kỳ và phạm vi

- **Kỳ** (góc phải): Hôm nay (xem theo giờ) · 7 ngày · 28 ngày · Quý này · Năm nay (xem theo tuần). Mọi số "so kỳ trước" so với kỳ liền trước cùng số ngày; **YoY** so với cùng kỳ năm trước.
- **Bộ lọc**: mỗi cấp của cơ cấu tổ chức một ô (Công ty → Miền → Chi nhánh → Tỉnh → Cửa hàng), chọn cấp trên thì ô cấp dưới chỉ còn đơn vị thuộc nhánh đó. Thêm **Nhãn hàng** và **Nhóm hàng** (lấy cả nhóm con). Ô nào dài có ô tìm — gõ không dấu cũng được.
- Hàng **Đang áp dụng** hiện các lọc đang chọn; bấm × để bỏ từng lọc, **Xoá tất cả** để về toàn hệ thống.

## Cách đọc

| Thẻ | Cách tính |
|---|---|
| Doanh thu / ngày | Tiền hàng sau chiết khấu, trước thuế, đã trừ hàng trả lại, chia số ngày của kỳ |
| SP bán / ngày | Số lượng bán trừ trả lại, chia số ngày |
| Vòng quay tồn kho | Giá vốn hàng bán quy ra năm ÷ giá trị tồn cuối kỳ |
| Ngày tồn kho TB | 365 ÷ vòng quay |
| Giá trị TB/đơn | Tiền hàng bán ÷ số đơn bán |
| Xu hướng | Số sản phẩm bán theo ngày; rê chuột lên đường để xem số từng ngày |
| Luân chuyển | Nhanh (≥ 8 vòng/năm) · Ổn (5–8) · Chậm (1–5) · Tồn đọng (< 1, đề xuất xả hàng) |

Giá vốn ở đây là bản rút gọn để xem xu hướng; số khớp từng đồng xem ở **BH04 Lãi gộp**.

## Số có nhãn "mẫu"

Phần mềm chưa có nguồn cho các số sau nên đang hiện **số tạm** (rê chuột lên chữ "mẫu" để xem cách tạm tính):

- Kế hoạch, mục tiêu bán (tạm = kỳ trước × 1,08).
- Kênh online: Website, sàn thương mại điện tử, B2B.
- Giao đúng hạn, chu kỳ bán, NPS.

Khi có dữ liệu thật, các số này tự thay, giao diện giữ nguyên.

## Xuất báo cáo

Bấm **Xuất báo cáo** để tải tệp Excel, mỗi thẻ một trang tính, theo đúng kỳ và bộ lọc đang xem.
