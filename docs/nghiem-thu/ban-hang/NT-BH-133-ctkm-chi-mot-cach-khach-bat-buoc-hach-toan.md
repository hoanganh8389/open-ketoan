# NT-BH-133 · Chương trình khuyến mại: combo chỉ áp một cách tính, bắt buộc thông tin khách, hạch toán thủ công
<!-- [2026-12-21 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: chốt 18/12, Hoàng thử local ổn 21/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chính sách bán hàng (module `pos`), máy bán POS, BH10 Phiếu bán (module `phieu-ban`) |
| Bộ phận yêu cầu | Bán hàng / kế toán — Hoàng chốt 18/12/2026 |
| Ngày tạo | 21/12/2026 |
| Trạng thái | **Đã duyệt** — Hoàng thử trên máy local ổn 21/12/2026 |
| Liên quan | NT-BH-088 (hạn mức), NT-BH-130 (BH10 đầy đủ), ACC41 Quy tắc hạch toán, máy bán tgs_pos (chặn thanh toán) |
| Trụ cột / tiêu chí | Không migration, không quyền mới; tham số chương trình thêm trường tuỳ chọn (chương trình cũ chạy như trước); lõi ghi sổ đọc `extra.lineAccounts` trên chứng từ bán |

## 1. Vấn đề

1. Loại **Combo bộ sản phẩm** có hai phần "Mức giảm theo số lượng (mua cùng SKU)" và "Quy tắc combo (mua khác nhau)". Nghiệp vụ thực tế chỉ chạy **một trong hai**, nhưng máy tính đang áp cả hai.
2. Mọi chương trình hạch toán theo mặc định: phần giảm trừ thẳng vào doanh thu, quà vào TK giá vốn hàng tặng. Không có cách cho một chương trình ghi vào tài khoản riêng.
3. Một số chương trình đòi đơn phải có đủ thông tin khách (SĐT, tên…), nhưng không có chỗ khai và máy bán không chặn.

## 2. Chốt (18/12/2026)

**Combo chỉ áp một cách tính** — tích **Chỉ áp một cách tính** rồi chọn *Theo số lượng* hoặc *Theo combo* (tham số `only: 'qty' | 'combo'`). Phần không chọn mờ đi, không áp. Không tích = như cũ (áp cả hai). Chọn cách nào thì cách đó phải có dòng, không thì chặn phát hành.

**Bắt buộc thông tin khách** — tích **Bắt buộc nhập thông tin khách hàng**, chọn trường bắt buộc trong các trường đang có: SĐT, Tên, Địa chỉ, MST, Email, Ngày sinh (tham số `requireCustomer`). Không làm CCCD.
- Máy bán: đơn được chương trình áp mà khách thiếu trường → **chặn thanh toán**, đưa con trỏ về ô khách, báo thiếu gì; bảng khuyến mại hiện "Bắt buộc thông tin khách: …".
- Máy chủ kiểm lại khi lưu đơn (trừ đơn bán lúc mất mạng); ngày sinh chỉ kiểm ở máy bán.
- BH10: phiếu có dòng thuộc chương trình mà đối tác thiếu trường → chặn **Ghi** và **Duyệt** (lỗi ở ô đối tác). Ngày sinh không kiểm (danh mục đối tác không có).

**Hạch toán thủ công** — chọn thẳng tài khoản (mã lý do không đổi được tài khoản ở lõi), tích **Hạch toán thủ công** (tham số `accounts`):
- **TK giảm giá (Nợ)**: doanh thu ghi theo giá **trước giảm**, phần giảm của chương trình ghi Nợ TK này; tiền khách trả không đổi.
- **TK giá vốn quà (Nợ)**: giá vốn quà của chương trình (bút toán giá vốn trên từng phiếu, cả lúc ghi sổ lẫn khi tính giá vốn tháng) ghi Nợ TK này / Có kho.
- Chỉ nhận **TK chi tiết đang dùng**; để trống ô nào thì ô đó theo mặc định.
- Áp cho đơn máy bán và phiếu bán BH10 lập sau khi phát hành; chứng từ đã ghi sổ không đổi.
- Màn hiện **ⓘ Lưu ý** (rê chuột): mặc định tiền giảm trừ thẳng vào doanh thu 511; giá vốn quà vào TK giá vốn hàng tặng ở ACC41.

## 3. Cách kiểm tra

Test tự động: `apps/api/test/nt-bh-133-pool-chi-mot-cach.test.ts`, `apps/api/test/nt-bh-133-hach-toan-thu-cong.test.ts`, `modules/pos/test/nt-bh-133-pool-khach-bat-buoc.test.ts`, `modules/phieu-ban/test/nt-bh-133-khach-tk.test.ts`; máy bán `react/src/features/promotions/khachBatBuoc.test.ts` (tgs_pos).

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | BH18, combo có cả mức giảm và quy tắc combo; tích *Chỉ áp một cách tính* → *Theo số lượng*; bán đơn đủ cả hai điều kiện | Chỉ mức giảm theo số lượng được áp; phần combo mờ, ghi "— không áp" |
| 2 | Chọn *Theo combo* nhưng chưa có quy tắc combo → Duyệt | Chặn phát hành, báo thiếu quy tắc combo |
| 3 | Chương trình tích *Bắt buộc nhập thông tin khách hàng* (SĐT); máy bán để Khách lẻ → Thanh toán | Chặn thanh toán, con trỏ về ô khách, báo thiếu SĐT; nhập SĐT thì thanh toán được |
| 4 | BH10: phiếu có dòng thuộc chương trình, đối tác chưa có SĐT → Ghi / Duyệt | Chặn, lỗi ở ô đối tác nêu trường thiếu |
| 5 | Chương trình tích *Hạch toán thủ công*, TK giảm giá 52111; bán đơn được giảm | Có 511 theo giá trước giảm; Nợ 52111 = tiền giảm của chương trình; phải thu / tiền thu không đổi |
| 6 | TK giá vốn quà 64184; đơn có quà; xem giá vốn của phiếu (và sau khi tính giá vốn tháng) | Giá vốn dòng quà ghi Nợ 64184 / Có kho |
| 7 | Nhập TK tổng hợp (vd 5211) | Màn báo "Không phải TK chi tiết đang dùng"; để vậy thì ghi sổ bị chặn |
| 8 | Chương trình không tích các mục mới | Tính và hạch toán như trước |

## 4. Giới hạn

- Khách trả quà: phần đảo giá vốn dùng TK giá vốn hàng tặng mặc định (phiếu trả chưa mang TK chọn trên dòng).
- Ngày sinh chỉ kiểm ở máy bán; chưa có CCCD.
- Tờ khai thuế đọc hoá đơn, không đọc sổ 511 — tách cặp giảm giá không đổi số thuế.
