# Điều chuyển cho đơn tạm (BH28)
<!-- [2026-12-11 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: hướng dẫn màn điều chuyển cho đơn tạm (đóng góp) -->
<!-- [2026-12-11 02:12 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: số ngày dự trữ theo cài đặt BH17 (đóng góp) -->

Màn này chỉ có số khi **BH17 Cài đặt bán hàng → Tính năng máy bán → "Đơn online"** đang bật. Màn chỉ **gợi ý**: không tự chuyển hàng, không giữ tồn.

## Màn tính gì

Với từng cửa hàng × mặt hàng có đơn online tạm (Mới / Đã xác nhận) đến hạn trong khung giờ đã chọn:

- **Đơn tạm**: tổng số lượng đặt, quy về đơn vị gốc (Vỉ 10 Quả → 10 Quả). Hạn của đơn = giờ hẹn (nếu khách hẹn lại), không có thì giờ tạo đơn. Đơn quá hạn luôn được tính.
- **Bán 7 ngày**: số đã bán tại quầy 7 ngày gần nhất. **Dự trữ** = bán bình quân một ngày × số ngày dự trữ, làm tròn lên. Số ngày mặc định khai ở **BH17 → Tính năng máy bán → "Số ngày dự trữ khi điều chuyển"** (ban đầu 5).
- **Cần** = đơn tạm + dự trữ. **Đang có** = tồn kho bán của cửa hàng. Máy bán không giữ tồn cho đơn online, nên đơn tạm là nhu cầu thật, chưa trừ vào tồn. **Thiếu** = cần − đang có.
- **Nguồn**: các chi nhánh khác còn **dư** sau khi giữ đủ đơn tạm và dự trữ của chính nó. Kho tổng đứng trước, rồi nơi dư nhiều nhất. Phần thiếu được chia lần lượt cho các nguồn; "Chưa đủ nguồn" là phần không nguồn nào bù được.

## Cách dùng

1. Chọn khung giờ **3 / 5 / 7 / 10 giờ**. Mỗi nút hiện số dòng thiếu.
2. Lọc cửa hàng. Ô số ngày dự trữ lấy theo BH17; sửa ở đây chỉ đổi cho lần xem này. Tích **Chỉ dòng thiếu** để chỉ xem chỗ cần bù.
3. Bấm một dòng để mở danh sách nguồn và sửa số lượng gợi ý.
   - Nguồn là **cửa hàng cùng cấp**: bấm **Lập đề nghị điều chuyển** → tạo đề nghị ở **KHO04** (trạng thái Chờ duyệt), sau đó duyệt như đề nghị lập tay.
   - Nguồn là **kho tổng**: bấm **Lập phiếu chuyển kho (KHO01)** rồi lập phiếu ở màn đó. Lý do: KHO04 chỉ cho đề nghị đi lên cấp trên hoặc sang cùng cấp.
