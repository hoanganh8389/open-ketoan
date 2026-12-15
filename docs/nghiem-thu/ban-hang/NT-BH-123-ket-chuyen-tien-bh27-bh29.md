# NT-BH-123 · Két ca trừ phiếu chuyển tiền; BH27 cảnh báo ghi rõ ngày; BH16 thành thẻ "Bán lẻ tại quầy" của BH29 (CSDL tự cộng, không trần kỳ)
<!-- [2026-12-14 04:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: két phải có trừ phiếu chuyển tiền trong ca (0243), BH27 cảnh báo theo ngày + nút chọn kỳ, BH16 gộp vào BH29 + góp ý 14/12, báo cáo bán lẻ CSDL tự cộng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (ca máy bán, BH15 Sổ ca, BH16 Bán lẻ tại quầy, BH27 Hoá đơn chờ), màn BH29 Biểu đồ bán hàng (khung web), máy bán POS (tgs_pos, PR riêng) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 14/12/2026 (Hoàng làm phân hệ bán hàng, Thủy hỗ trợ BH29) |
| Ngày tạo | 14/12/2026 |
| Trạng thái | **Chờ thử** (đã thử trên máy local) |
| Liên quan | NT-BH-008 (BH16), NT-BH-075 (bảng điều hành theo kênh), NT-BH-083 (thẻ biểu đồ BH16), NT-BH-110 (BH27 hoá đơn chờ), NT-BH-053 (khuôn khung nhìn 0239); BH29 của Thủy (12/12) |
| Trụ cột / tiêu chí | Migration Core `0243` (khung nhìn `bizcity_read.cash_transfers`, chỉ đọc) — dấu chủ repo: Hoàng đóng dấu thay (giao quyền); migration module pos `0026` (chỉ mục ngày bán). Không quyền mới, không đổi định khoản |

## 1. Chốt nghiệp vụ (Hoàng, 14/12/2026)

1. **Két "phải có" trừ phiếu chuyển tiền trong ca.** Nhân viên TGS 10–11h hôm sau mới mang tiền trong két đi nộp ngân hàng. Ví dụ: tối qua két còn 5.000.000, sáng mở ca đầu ca 5.000.000, nộp ngân hàng 5.000.000 (phiếu chuyển tiền TM → ngân hàng), bán tiền mặt 1.200.000 → két phải có **1.200.000** (trước đây 6.200.000, báo thiếu 5.000.000).
   - Công thức: `phải có = đầu ca + bán tiền mặt + thu nợ tiền mặt − hoàn tiền mặt − chuyển tiền ra + chuyển tiền vào`.
   - Ra = phiếu từ chi nhánh này, nguồn tiền mặt (không ngân hàng); vào = phiếu cùng chi nhánh, đích tiền mặt (rút ngân hàng về két). Chuyển khoản → chuyển khoản không đụng két; chi nhánh khác chuyển tới không tự vào két (két nhận ghi riêng).
   - Chỉ phiếu đã ghi (`posted`) có giờ nhận trong khung giờ ca.
2. **BH27 cảnh báo ghi rõ ngày + nút chọn kỳ.** Câu cũ "Còn 3 đơn của ngày trước chưa phát hành hoá đơn — chọn kỳ có các ngày đó" không có ngày, lọc kỳ rộng thì nhiều phiếu. Nay: mỗi ngày còn đơn chờ một nút `dd/mm/yyyy · CN01 (n)` (cũ trước, tối đa 10) — bấm là lọc đúng ngày đó, trạng thái còn chờ; nút "Xem tất cả đơn còn chờ (n)" lọc từ ngày cũ nhất tới hôm nay.
3. **BH16 thành thẻ "Bán lẻ tại quầy" bên trong BH29.** Menu bỏ BH16; BH29 "Biểu đồ bán hàng" có hai thẻ: Tốc độ bán hàng (sổ kế toán) · Bán lẻ tại quầy (đơn máy bán). Đường cũ `/app/pos/tong-quan` chuyển sang BH29 đúng thẻ (`?the=ban-le`). Thẻ ẩn khi module pos tắt hoặc thiếu quyền `pos:report`.
4. **Góp ý 14/12:** BH29 có tiêu đề + mã như các màn khác ("Biểu đồ bán hàng BH29 ⓘ"); hai thẻ kiểu thẻ chính BH18; trong thẻ Bán lẻ tại quầy bỏ tiêu đề BH16; Tổng quan / Theo kênh cùng giao diện biểu đồ BH29 (thẻ số + chip so kỳ, thẻ biểu đồ có "Xem bảng", nút kỳ nhanh Hôm nay / 7 ngày / 28 ngày / Tháng này / Quý này / Năm nay / Tuỳ chọn, Bộ lọc ngày + chi nhánh); Tổng quan thêm bảng chi nhánh hiện sẵn.
5. **Bỏ trần 92 ngày — CSDL tự cộng (phương án A).** Trước đây máy chủ nạp từng đơn của cả kỳ rồi cộng, nên phải giới hạn 92 ngày. Nay Postgres cộng sẵn, máy chủ chỉ nhận số tổng; kỳ dài bao nhiêu cũng được.

## 2. Cách làm

1. **Khung nhìn `bizcity_read.cash_transfers`** (Core, migration `0243`, khuôn 0239: `security_invoker`, trigger chặn ghi, chú thích từng cột, cấp quyền `ketoan_app`): một dòng / phiếu `cash_transfer` của `accounting_events` — chi nhánh, số, ngày, giờ nhận, trạng thái, hình thức / ngân hàng nguồn và đích, chi nhánh đích, số tiền. Module pos khai đọc ở `data.reads`. Hợp đồng: [BIZCITY-DATA-v1](../../contracts/BIZCITY-DATA-v1.md).
2. **Ca máy bán** (`domain/shifts.ts`, `shifts.ts`): `shiftTransfers` tách ra / vào; tổng ca thêm `cashTransferOut`, `cashTransferIn`, `cashTransfers[]` (số phiếu, tiền có dấu, chi nhánh / ngân hàng đích); `expectedCash` theo công thức chốt 1.
3. **BH15 Sổ ca:** cột "Chuyển tiền" (vào − ra), trỏ chuột xem từng phiếu; tiêu đề cột "Phải có" ghi công thức.
4. **Máy bán (tgs_pos, PR riêng main + ot-chuong):** màn chốt ca hiện "Chuyển tiền (n phiếu)", phiếu in chốt ca thêm dòng trước "Két phải có".
5. **BH27:** `GET /einvoice-holds` trả `meta.lateDays[{date, count, branches[{code, count}]}]`; màn hiện các nút ngày (chốt 2).
6. **BH29 hai thẻ** (`BieuDoBanHangTabs.tsx`): thẻ Bán lẻ tại quầy lấy thành phần BH16 qua sổ đăng ký module web (`SDK_WEB`, route `/app/pos/tong-quan`) — khung web không import mã module; ô cắm web là danh sách đóng nên không thêm ô cắm. Nội dung thẻ nằm trong khung `.bd` của BH29 (bảng DataGrid giữ kiểu chung).
7. **CSDL tự cộng** (`modules/pos/api/dashboard-sql.ts`): Tổng quan = 4 câu tổng hợp (số đơn / doanh thu / thuế / hình thức thanh toán / theo giờ / theo kênh; theo chi nhánh; top 10 mặt hàng; phiếu trả). Theo kênh: Postgres gộp sẵn theo ngày × cửa hàng × kênh (doanh thu, trả, khuyến mại, chưa thuế), dòng hàng theo tháng × cửa hàng × kênh × mã (giá vốn bình quân tháng, top mặt hàng), khách theo kênh × khách; hàm tính `channelDashboard` giữ nguyên. Phiếu BH10 gộp như cũ. Migration module pos `0026`: chỉ mục `(tenant_id, business_date)` cho đơn hoàn tất và phiếu trả (xem mọi chi nhánh).

## 3. Kiểm thử

| # | Tình huống | Kết quả |
|---|---|---|
| 1 | Đầu ca 5.000.000, phiếu trước giờ mở ca không tính; bán 300.000 tiền mặt, nộp ngân hàng 5.000.000 trong ca | Phải có 300.000 |
| 2 | Chuyển khoản → chuyển khoản; chốt ca đếm 300.000 | Lệch 0, không lập phiếu thiếu két; BH15 cột Chuyển tiền −5.000.000 |
| 3 | Ghi vào `bizcity_read.cash_transfers` | Bị chặn |
| 4 | Ví dụ TGS (5.000.000 nộp, bán 1.200.000); đột biến bỏ trừ chuyển tiền | Phải có 1.200.000; bản đột biến báo thiếu 5.000.000 → test bắt được |
| 5 | Chuyển tiền mặt sang chi nhánh khác / chi nhánh khác chuyển tới / rút ngân hàng về két | Ra khỏi két / không tự vào / cộng vào két |
| 6 | BH27: đơn chờ ngày −3 (2 đơn) và −1 (1 đơn) | `lateDays` cũ trước, có cửa hàng; nút ngày lọc đúng ngày |
| 7 | BH16 Tổng quan + Theo kênh, 3 kỳ | Số CSDL tự cộng khớp hoàn toàn cách cũ (nạp từng đơn) |
| 8 | Kỳ > 92 ngày | 200, đủ số đơn (trước: 400) |
| 9 | Kỳ nhanh (hôm nay / 7 / 28 ngày / tháng / quý / năm, qua đầu năm, qua tháng) | Đúng từ – đến |

Đo tốc độ (60.000 đơn giả trong 365 ngày, máy local): Tổng quan 0,41 giây (cách cũ 0,47 giây); Theo kênh khoảng 2 giây, máy chủ chỉ nhận 634 dòng gộp thay vì 60.000 đơn — bộ nhớ không còn tăng theo số đơn (cách cũ 0,4 giây nhưng nạp hết đơn vào bộ nhớ). Lệch có thể có (không thấy với dữ liệu test): giá vốn làm tròn sau khi cộng số lượng theo tháng (< 1đ / dòng gộp); một mã nhiều tên → lấy tên nhỏ nhất theo chữ; chi nhánh bằng doanh thu xếp theo mã.

Test: `apps/api/test/nt-bh-123-ket-chuyen-tien-bh27.test.ts`, `modules/pos/test/nt-bh-123-chuyen-tien-ca.test.ts`, `apps/api/test/nt-bh-075-bang-dieu-hanh-kenh.test.ts` (so số CSDL tự cộng với cách cũ, kỳ dài), `modules/pos/test/nt-bh-083-tong-quan-bieu-do.test.ts` (kỳ nhanh).
