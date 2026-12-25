# Chốt ngày (BH31)
<!-- [2026-12-23 03:45 PM Nguyễn Văn Thủy] LOI-HDSD-#48 — hướng dẫn màn Chốt ngày (đóng góp) -->

Chứng từ máy bán POS chờ ghi sổ theo **cửa hàng × ngày**. Chốt ngày = kiểm rồi nộp sổ từng chứng từ; chứng từ lỗi giữ lại kèm người lập để sửa rồi chốt lại.

## Khi nào dùng
*Cài đặt bán hàng (BH17)* → **Máy bán POS ghi sổ** = *Sau khi chốt ngày* (mặc định): đơn bán, trả, thu chi tại quầy… vào hàng chờ, chưa có bút toán cho tới khi chốt ngày. Cửa hàng được tích *vẫn ghi ngay* thì không cần chốt.

Luôn ghi ngay, không chờ chốt: đơn ghi nợ, thu nợ tại quầy, chứng từ gửi bù vào ngày đã chốt. Tồn bán hàng ở máy bán luôn trừ ngay.

## Mở màn
Menu **Bán hàng** → **Bán lẻ máy POS** → **Chốt ngày**. Xem cần quyền *Xem quản trị bán lẻ máy POS*; bấm **Chốt ngày** cần quyền *Chốt ngày cửa hàng* (`pos:close-day`) — mặc định chủ đơn vị, kế toán trưởng, kế toán; cửa hàng trưởng cấp thêm ở Phân quyền (HT12).

## Danh sách ngày
- Lọc **Kỳ** và **Chi nhánh** trên thanh công cụ.
- Mỗi dòng một cửa hàng × ngày: **Trạng thái** (Chưa chốt · Còn lỗi · Chờ kế toán ghi sổ · Đã chốt), số chứng từ **Chờ ghi**, **Lỗi**, **Chờ kế toán** (đã chuyển kế toán, chưa có bút toán), **Đã ghi** (kế toán đã ghi sổ), **Huỷ** (huỷ khi còn chờ — không phát sinh bút toán), **Doanh thu**, người chốt, lúc chốt.
- Ô số phía trên: số ngày chưa chốt, còn lỗi, đã chốt.

## Chốt một ngày
1. Bấm một dòng — khung dưới hiện kết quả kiểm và danh sách chứng từ của ngày đó.
2. Kết quả kiểm:
   - **Chặn** (đỏ — phải xử lý trước): còn ca chưa đóng; còn ngày trước chưa chốt.
   - **Cảnh báo** (vàng — vẫn chốt được): đơn mất mạng chờ duyệt, hoá đơn chưa phát hành, chứng từ lỗi lần chốt trước.
3. Gõ ghi chú nếu cần, bấm **Chốt ngày (N chứng từ)**. Phần mềm nộp sổ từng chứng từ theo thứ tự lập (đơn trước, trả sau).
4. Kết quả báo riêng số chứng từ **đã ghi sổ** và số **đã chuyển kế toán, chờ ghi sổ**, cùng số lỗi. Đơn vị để chế độ chờ duyệt (mặc định) thì chứng từ nằm ở ACC14 chờ kế toán ghi; ngày đó hiện **Chờ kế toán ghi sổ**, không phải chốt lại. <!-- [2026-12-24 05:05 PM Võ Hoàng] STORE-DAY-RT — bước 1 (D-SDRT-7): trạng thái "Đã chuyển kế toán, chờ ghi sổ", tách số đã ghi / chờ ghi, huỷ khi chứng từ chờ ở kế toán (đóng góp) -->
   Chứng từ lỗi xem ở cột **Lỗi / lý do huỷ**, **Người lập** là người sửa; sửa xong bấm chốt lại ngày đó.
5. Kế toán ghi sổ ở ACC14 (thẻ **Chờ Store Day** hoặc Chờ định khoản): lần mở màn kế tiếp, chứng từ thành **Đã ghi sổ**, biên bản ngày cộng số đã ghi; hết chứng từ chờ thì ngày thành **Đã chốt**. Tồn bán hàng không trừ thêm. Kế toán **huỷ** chứng từ ở ACC14: máy bán không tự huỷ bill, cột Lỗi ghi "Kế toán đã huỷ ở ACC14", bước kiểm của ngày có thêm cảnh báo lệch (lưu vào biên bản khi chốt) để cửa hàng xử lý. <!-- [2026-12-25 09:19 AM Võ Hoàng] BH31 — D-SDRT-9 (đóng góp) --> <!-- [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: đồng bộ sau khi kế toán ghi / huỷ ở ACC14 (đóng góp) -->

## Lưu ý
- Ngày đã chốt không mở lại; sai sót sau chốt sửa bằng phiếu điều chỉnh.
- Màn Kho và báo cáo kho đọc tồn từ sổ: ngày chưa chốt thì chưa trừ phần bán lẻ máy POS.
