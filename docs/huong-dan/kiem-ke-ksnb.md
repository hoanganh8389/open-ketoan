# Kiểm kê trên điện thoại và kiểm soát nội bộ

<!-- [2026-12-19 11:45 AM kiennt] NT-KHO-020 — hướng dẫn (đóng góp) -->

## Kế toán: lập và giao nhiệm vụ (KK01, KK02)

1. Mở **Kho → Kế hoạch kiểm kê** (KK01), bấm **Tạo nhiệm vụ**. Chọn chi nhánh, kho, hạn hoàn thành.
2. Bấm **Đề xuất theo rủi ro** để lấy hàng giá trị cao / từng lệch / đến chu kỳ, hoặc tra thêm SKU. Một SKU chỉ nằm trong một nhiệm vụ đang mở.
3. Ở **Giao cho**, chọn **Cửa hàng** (ai có quyền đếm ở cửa hàng cũng đếm được) hoặc **Người đếm cụ thể**. Danh sách là người đang có quyền *Kiểm kê — đếm* tại chi nhánh; chưa thấy tên thì nhờ quản trị gán quyền ở HT12. Bấm **Giao nhiệm vụ** (hoặc **Lưu nháp** để giao sau). <!-- [2027-01-02 09:25 AM kiennt] NT-KHO-020 — người đếm theo quyền (đóng góp) -->

## Người đếm: quét và đếm (KK03–KK05)

1. Trên điện thoại mở **Kho → Đếm kiểm kê** (KK03 Nhiệm vụ của tôi), chọn tab **Đếm lần đầu** hoặc **Đếm lần hai**, bấm **Bắt đầu đếm** (hoặc **Tiếp tục**) ở nhiệm vụ. Góc trên cho biết máy đã đồng bộ hay còn số đếm chờ gửi. <!-- [2026-12-30 03:51 PM kiennt] NT-KHO-020 — màn đếm và KSNB01 theo ảnh thiết kế (đóng góp) -->
2. Quét mã vạch hoặc gõ mã, nhập số thùng và số lẻ. Màn không hiện tồn sổ. Khi chưa nộp, bạn cũng không thấy tồn sổ ở màn đối chiếu, kể cả khi bạn là người lập nhiệm vụ. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) -->
3. Hàng không có trong danh sách: **Hàng ngoài danh sách** (mã, tên, số lượng, ảnh).
4. Mất mạng vẫn đếm được: số đếm nằm chờ trên máy và tự gửi khi có mạng.
5. Không thấy hàng thì bấm **Không tìm thấy hàng**. Đếm xong bấm **Nộp kết quả**. Đếm lần hai bắt buộc chụp ảnh vị trí hàng trên kệ.
6. Đếm bằng app điện thoại: ô **Kiểm kê** ở /m, xem [App cửa hàng trên điện thoại](di-dong.md). Phiếu đã nộp xem lại ở thẻ **Đã kiểm** của app. <!-- [2026-12-31 02:39 PM kiennt] NT-HT-007 — app không chia khu vực, thêm Đã kiểm (đóng góp) -->

## Kế toán: đối chiếu, chốt, biên bản (KK06, KK07)

- Đối chiếu hiện tồn sổ, số đếm, lệch. Dòng vượt ngưỡng (≥ 5% hoặc ≥ 500.000 đ) giao **đếm lần hai** cho người khác, hoặc **trả lại** để đếm lại.
- **Chốt kết quả** → mở biên bản: mỗi dòng lệch chọn nguyên nhân và hướng xử lý; "Nghi thất thoát" / "Không xác định" cần giải trình. Dòng thừa hàng không có lựa chọn "Nghi thất thoát".
- **Huỷ** nhiệm vụ đã đếm ra chênh lệch sẽ sinh cảnh báo kiểm soát nội bộ kèm lý do huỷ.
- **Lưu biên bản**, rồi **Gửi đề xuất điều chỉnh**: lập phiếu kiểm kê kho, dòng nghi thất thoát sinh cảnh báo kiểm soát nội bộ.

## Kiểm soát nội bộ (KSNB01, KSNB05, KSNB06)

- Menu Kho, phần báo cáo, nhóm **Kiểm soát nội bộ** → **Tổng quan kiểm soát nội bộ** (KSNB01): chỉ số theo chi nhánh (tỷ lệ khớp, giá trị lệch, đúng hạn…), bấm vào cửa hàng → giao dịch → chứng từ.
- Lọc KSNB01 theo kỳ, **khu vực** (đơn vị cấp trên của cửa hàng), cửa hàng và **nhóm hàng**. Tab **So sánh cửa hàng** vẽ một chỉ số cho từng cửa hàng, đường đứt là ngưỡng cảnh báo; bấm vào cột để xem cửa hàng đó. Tab **Tất cả chỉ số** hiện đủ các chỉ số. Lọc theo nhóm hàng thì vài chỉ số để trống vì không tính được theo nhóm. <!-- [2026-12-30 03:51 PM kiennt] NT-KHO-020 — màn đếm và KSNB01 theo ảnh thiết kế (đóng góp) -->
- Tab **Phiếu kiểm kê** của màn này xem lại mọi phiếu các cửa hàng đã đếm trong kỳ. **Theo phiếu**: trạng thái, người đếm, số dòng lệch. **Từng dòng đếm**: ai đếm, lúc nào, loại thiết bị, đếm lần một, lần hai, chênh lệch, hàng ngoài danh sách. Chọn kỳ và cửa hàng ở thanh trên, lọc người đếm ở đầu cột, xuất được. Nhấp đúp để xem ảnh và nhật ký. Phiếu chính bạn đang đếm chưa hiện số. <!-- [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê (đóng góp) -->
- Cùng nhóm → **Xử lý cảnh báo kiểm soát** (KSNB05): nhận xử lý → yêu cầu cửa hàng giải trình → kết luận (vi phạm / không vi phạm / lỗi quy trình, kèm lý do).
- Cửa hàng: cùng nhóm → **Giải trình cảnh báo** (KSNB06, quyền *cửa hàng gửi giải trình*): bấm cảnh báo **Chờ giải trình** → đọc yêu cầu của kiểm soát nội bộ → nhập nội dung → **Gửi giải trình**. Cảnh báo đã gửi vẫn nằm trong danh sách để xem lại. <!-- [2026-12-22 04:29 PM kiennt] NT-KHO-020 — KSNB06 (đóng góp) -->
