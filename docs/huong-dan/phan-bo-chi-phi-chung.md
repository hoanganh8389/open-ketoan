# Phân bổ chi phí chung (ACC11)

<!-- [2026-12-15 06:30 PM kiennt] NT-KT-001 + NT-DM-029 — hướng dẫn màn Phân bổ chi phí chung và ô khoản mục ACC24 (đóng góp) -->
<!-- [2026-12-16 11:00 AM kiennt] NT-KT-001 — chủ sở hữu tự duyệt được; thẻ Nguồn chi phí trong hộp lần chạy (đóng góp) -->
<!-- [2026-12-16 02:30 PM kiennt] NT-KT-001 — thẻ Hạch toán trong hộp lần chạy đã ghi sổ (đóng góp) -->
<!-- [2026-12-15 06:10 PM kiennt] NT-KT-001 — số ngày theo kỳ, cảnh báo số nguồn đổi ở mọi trạng thái, nút Chạy thử lại (đóng góp) -->
<!-- [2026-12-15 03:25 PM kiennt] NT-KT-001 — khớp với bản đã làm: cách nhập đơn vị / khoản mục trên phiếu chi, nút Duyệt khoá với người chạy (đóng góp) -->

Màn này chia **chi phí chung** của HO và chi nhánh xuống từng shop, để mỗi shop có lãi lỗ sau khi gánh phần chi phí chung của mình. Mở ở Kế toán › Cuối kỳ › **Phân bổ chi phí chung**.

Công thức:
- chi phí chuẩn = chi phí chung của đơn vị nguồn (theo từng tài khoản × khoản mục) ÷ tổng trọng số các shop bên dưới;
- mỗi shop nhận chi phí chuẩn × trọng số hạng của mình.

Hạng và trọng số khai ở **Hạng shop (DM21)**. Shop không có hạng mang trọng số 1.

## Chuẩn bị: khoản mục (ACC24)
Mỗi khoản mục dùng cho chi phí bán hàng / quản lý cần hai thông tin:
- **Tài khoản chi phí**: đúng một tài khoản chi tiết đầu 641 hoặc 642.
- **Loại phân bổ**:
  - **Trực tiếp shop**: thuê mặt bằng, lương nhân viên shop, điện nước đồng hồ riêng. Ghi thẳng vào shop, không đi qua phân bổ.
  - **Chi phí chung**: quảng cáo chung, lương bộ phận quản lý… Ghi vào chi nhánh / HO, cuối kỳ chia xuống shop.

Khoản mục không dùng cho 641 / 642 (vd chi phí sản xuất) thì để trống hai ô này.

Khi lập chứng từ chi phí, chọn **đơn vị chịu chi phí** và **khoản mục** đúng loại:
- chi phí trực tiếp thì chọn đơn vị là cửa hàng;
- chi phí chung thì chọn chi nhánh hoặc HO.

Đơn vị chịu chi phí là ô **Chi nhánh lập chứng từ** của chứng từ. Cột **Đơn vị** trên lưới hạch toán là bộ phận, không dùng cho phân bổ. Phiếu chi / phiếu thu chưa thấy cột **Khoản mục CP** thì bật ở nút **Cột** của lưới.

## Thứ tự cuối tháng
1. Ghi sổ đủ khấu hao / phân bổ chi phí trả trước (ACC31).
2. Mở thẻ **Chi phí chưa gắn đơn vị**, xử lý hết các dòng.
3. **Chạy thử**, xem bảng kê, giải trình (nếu có), **Gửi duyệt**.
4. Kế toán trưởng **Duyệt** rồi **Ghi sổ**.
5. Sau đó mới kết chuyển lãi lỗ và khoá sổ.

## Chi phí chưa gắn đơn vị
Liệt kê các dòng Nợ 641 / 642 trong kỳ có vấn đề:
- thiếu khoản mục;
- khoản mục chưa khai tài khoản / loại phân bổ;
- khoản mục không khớp tài khoản của dòng (vd khoản mục gắn 64172 mà dòng ghi 64278);
- khoản mục **trực tiếp shop** ở đơn vị không phải cửa hàng (HO, chi nhánh, kho);
- cửa hàng đã ngừng hoạt động.

Bấm đúp một dòng để mở chứng từ gốc. Có hai cách xử lý:
- **Sửa chứng từ**, dòng sẽ tự biến mất khỏi danh sách.
- **Kế toán trưởng chấp nhận**: tích chọn dòng, bấm **Chấp nhận**, nhập lý do. Dòng vẫn ghi ở đơn vị hiện tại, hiện mờ kèm lý do, và không còn chặn chạy phân bổ.

Còn dòng cần xử lý thì **không chạy phân bổ được**.

Phần mềm chưa chặn ngay lúc ghi chứng từ. Danh sách này là chỗ kiểm trước khi chạy.

## Chi phí theo đơn vị
Mỗi đơn vị có ba cột: tổng chi phí **trực tiếp shop**, **chi phí chung**, **chưa phân loại** của kỳ. Cột Chi phí chung ở chi nhánh / HO là số sẽ đem chia.

## Lần chạy
- **Chạy thử** (nút **Thêm** trên thanh danh sách): chọn kỳ. Shop mở hoặc đóng giữa kỳ thì nhập mã shop và số ngày hoạt động (0 tới số ngày của tháng): trọng số nhân số ngày ÷ số ngày của tháng. Chạy thử không ghi gì vào sổ.
  - Trong hộp lần chạy có nút **Chạy thử lại**: tính lại theo số liệu hiện tại, giữ kỳ và số ngày đã nhập.
  - Mỗi lần chạy có mã `PB-YYYY-MM-NN`.
  - Phần mềm lưu lại shop, hạng, trọng số và đơn vị cha lúc chạy. Sau này đổi hạng thì xem lại lần chạy cũ vẫn thấy đúng số đã dùng.
- **Bảng kê**: đơn vị nguồn, shop nhận, hạng, trọng số, tổng trọng số, chi phí chuẩn, số tiền, phần làm tròn. Xuất Excel ở nút Excel.
- **Nguồn chi phí** (thẻ thứ hai trong hộp lần chạy): từng chứng từ tạo nên số đem chia — đơn vị nguồn, ngày, số chứng từ, diễn giải, tài khoản, khoản mục, số tiền — và đã chia tại đâu hoặc vì sao không chia. Bấm đúp một dòng để mở bút toán.
- **Hạch toán** (hiện khi lần chạy đã ghi sổ hoặc đã huỷ sau khi ghi sổ): các dòng bút toán phân bổ — Nợ ở từng shop nhận, Có ở đơn vị nguồn, cùng tài khoản và khoản mục. Lần đã huỷ hiện thêm bút toán đảo. Bấm số bút toán để mở.
- **Làm tròn**: mỗi tài khoản × khoản mục làm tròn đến đồng. Phần chênh dồn vào shop trọng số lớn nhất, cùng trọng số thì mã nhỏ nhất. Tổng chia luôn đúng bằng chi phí chung.
- **Chi nhánh không còn shop** trong kỳ: chi phí chung của chi nhánh đó chia ở cấp trên (HO) cho toàn chuỗi, có cảnh báo trên lần chạy.
- **Giải trình**: shop có chi phí nhận phân bổ thay đổi quá ngưỡng so với kỳ trước phải có lời giải trình trước khi gửi duyệt.
  - Ngưỡng mặc định 20%. Kế toán trưởng đổi ở **Thêm ▾ › Ngưỡng biến động**; 0 là tắt.
- **Duyệt**: kế toán trưởng duyệt hoặc trả lại có lý do. Người chạy không tự duyệt lần chạy của mình: nút Duyệt bị khoá, cần một người khác có quyền duyệt. Riêng chủ sở hữu tự chạy thì tự duyệt được.
- **Ghi sổ**: mỗi đơn vị nguồn một chứng từ "Phân bổ chi phí chung", diễn giải mang mã lần chạy.
  - Dòng Nợ là từng shop, dòng Có là đơn vị nguồn, giữ nguyên tài khoản và khoản mục.
  - Chi phí chung chưa đổi so với lúc chạy mới gửi duyệt, duyệt, ghi sổ được. Nhập thêm chứng từ sau khi chạy thì hộp lần chạy báo "Số nguồn đã đổi…" và các nút đó bị khoá: lần chạy thử thì bấm Chạy thử lại; đang chờ duyệt / đã duyệt thì kế toán trưởng trả lại rồi chạy thử lại.
- **Chạy lại**: mở lần đang ghi sổ, bấm **Huỷ lần chạy**, nhập lý do. Phần mềm ghi bút toán đảo cùng kỳ, rồi bạn chạy thử lần mới. Không có ô sửa tay số phân bổ.
  - Lần chạy đang ghi sổ báo "Số nguồn đã đổi" khi có chứng từ chi phí mới hoặc bị bỏ ghi sau đó.

**Đơn vị chịu chi phí ghi ở đâu.** Chứng từ phân bổ thuộc đơn vị nguồn (chi nhánh / HO). Shop nhận ghi ở chiều phân tích "đơn vị chịu chi phí" của từng dòng. Vì vậy:
- **báo cáo của màn này** (P&L shop, chi nhánh, theo hạng) thấy chi phí đã về shop;
- **sổ và báo cáo theo chi nhánh chung** vẫn thấy chi phí ở đơn vị nguồn.

Tổng 641 / 642 toàn công ty không đổi.

## Báo cáo
Lấy số từ lần chạy **đã ghi sổ** của kỳ:
- **P&L shop**: doanh thu, giá vốn, lãi gộp, chi phí trực tiếp, lãi đóng góp, chi phí nhận từ chi nhánh, nhận từ HO, lãi thuần.
- **P&L chi nhánh**: cộng các shop thuộc chi nhánh.
- **Chi phí theo hạng**: số shop, tổng nhận và bình quân một shop của từng hạng.

## Quyền
- `ke-toan:allocation-read`: xem màn, bảng kê, báo cáo (kế toán, kế toán trưởng, người xem, kiểm toán).
- `ke-toan:allocation-run`: chạy thử, giải trình, gửi duyệt, huỷ lần chạy (kế toán, kế toán trưởng).
- `ke-toan:allocation-approve`: duyệt / trả lại, ghi sổ, chấp nhận dòng chi phí sai khoản mục, đổi ngưỡng biến động (kế toán trưởng).
