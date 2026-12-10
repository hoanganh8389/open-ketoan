# NT-DM-021 · Thuế suất GTGT của mặt hàng không bắt buộc; chứng từ chặn dòng chưa có thuế
<!-- [2026-11-30 04:20 PM kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng) · Bán hàng · Mua hàng |
| Màn hình | DM10 Danh mục mặt hàng (form, Nhập Excel); máy bán POS / BH13; BH10 Phiếu bán hàng; đơn hàng bán có khuyến mại (BH18); phí ship thu khách (BH17); BH06 Xuất điều chỉnh; phiếu mua (phiếu nhập, đơn đặt, Nhập Excel dòng hàng) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 30/11/2026 |
| Trạng thái | Chờ nghiệm thu (đã chốt 30/11/2026: "chốt làm hết") |

## 1. Yêu cầu

Khi khai mặt hàng, ô **Thuế suất GTGT (%)** không còn bắt buộc. Vẫn giữ logic hiện tại: một loại thuế dùng cho cả mua và bán (NT-DM-012).

Thuế khai ở mặt hàng chỉ là **giá trị gợi ý** khi lập chứng từ. Tờ khai và bảng kê tổng hợp từ thuế ghi trên chứng từ (`tax_invoices`), không đọc từ mặt hàng. Vì vậy mặt hàng **chưa khai thuế** thì chứng từ **không được tự lấy một mức thuế nào** (không lấy 0%, không lấy 8% mặc định). Người lập chứng từ phải chọn thuế, nếu không thì không ghi được.

## 2. Thay đổi

| # | Chỗ | Hiện tại | Sau khi sửa |
|---|---|---|---|
| 1 | **DM10 form mặt hàng** | Chưa chọn thuế thì báo "Chọn thuế suất GTGT." và không ghi được | Để trống vẫn ghi được. Cạnh ô hiện nhắc: *"Chưa khai thuế: máy bán POS không bán được mã này; phiếu bán / phiếu mua phải chọn thuế tay."* |
| 1b | **DM10 form, bước 3 Khai báo giá mua** | Cột Thuế % chỉ hiện thuế bước 1, không đổi được; chưa khai thì tính gồm thuế theo **0%** | Cột Thuế % là ô chọn: **mặc định theo thuế bước 1, đổi được từng dòng** (dùng để quy giá chưa thuế ↔ gồm thuế; giá lưu đúng ô đã nhập như cũ). Chưa có thuế thì ô tự tính để trống, không quy theo 0% |
| 2 | **DM10 Nhập Excel mặt hàng** | Mã chính mới thiếu thuế thì báo lỗi dòng | Không báo lỗi. Bước kiểm tra hiện ở cột Thuế suất: *"Chưa khai — POS không bán được; phiếu bán / mua phải chọn thuế tay"* |
| 3 | **DM10 lưới** | Cột Thuế GTGT (%) để trống | Hiện **Chưa khai**, lọc theo cột được để kế toán rà |
| 4 | **Máy bán POS** | Đơn có mã chưa khai thuế bị từ chối (`POS_TAX_NOT_DECLARED`) | **Giữ nguyên**: POS không bán được mã chưa khai thuế |
| 5 | **BH10 Phiếu bán hàng** (và các phiếu dùng chung form: hàng bán trả lại, phiếu mua / trả NCC dạng phiếu hàng) | Chọn mã chưa khai thuế thì form **tự điền 8% / 10%**; hàng tặng theo khuyến mại cũng vậy | Ô thuế của dòng **để trống**, cột Thuế luôn hiện khi còn dòng trống. Nút Ghi bị khoá: *"Dòng n (mã): chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay ở cột Thuế."* Giá bảng giá (đã gồm thuế) giữ lại, chọn thuế xong mới quy về đơn giá trước thuế. Máy chủ đã chặn sẵn dòng trống thuế, giữ nguyên |
| 6 | **Đơn hàng bán có khuyến mại** (đơn qua API / Nhập Excel / đơn giao) | Mã chưa khai thuế thì giá gồm thuế tính theo **0%**, tiền giảm lệch, không báo | **Báo lỗi**, không xét khuyến mại: *"Mã … chưa khai thuế suất GTGT — khai ở Danh mục mặt hàng trước khi áp khuyến mại."* |
| 7 | **Phí ship thu khách** (mã dịch vụ khai ở BH17) | Mã phí ship chưa khai thuế thì tách thuế theo 0% | **Báo lỗi** khi lập phiếu giao: *"Mã dịch vụ phí ship … chưa khai thuế suất GTGT — khai ở Danh mục mặt hàng."* |
| 8 | **BH06 Xuất điều chỉnh** (có tính giá) | Đã chặn: "… chưa khai thuế suất bán ra ở danh mục mặt hàng" | **Giữ nguyên** (phiếu này không có ô thuế trên dòng, thuế lấy từ mặt hàng) |
| 9 | **Phiếu mua**: phiếu nhập, đơn đặt, đổi hàng, điền mặt hàng của NCC, Nhập Excel dòng hàng, Nhập Excel phiếu nhập | Mã chưa khai thuế thì **tự điền 8% / 10%** | **Dòng hàng mua**: ô thuế **để trống**, cột Thuế suất luôn hiện khi còn dòng trống; ở đơn đặt ô thuế vốn khoá thì mở cho dòng này. Nút Ghi bị khoá: *"Dòng n (mã): chưa chọn thuế suất — …"*. Máy chủ (`MUA_HANG_LINE_NO_TAX`) chặn cùng điều kiện, kể cả Nhập Excel phiếu nhập. **Dòng quà / hàng tặng** (0đ, không ra tiền thuế): giữ loại thuế mặc định theo ngày như trước. API không gửi ô thuế: giữ mặc định cũ của API |

Không đổi: tờ khai 01/GTGT, bảng kê, sổ cái, chứng từ đã ghi. Không đổi cơ sở dữ liệu (cột `tax_out_code` / `tax_in_code` vốn cho trống).

## 3. Tệp nhận nhường (CLAIMS)

`ProductFullForm.tsx`, `ProductsPage.tsx`, `PhieuMuaForm.tsx`, `DienMatHang.tsx`, `NhapExcel.tsx` (mua hàng) đang thuộc dòng HD; người dùng đã xin nhường 30/11/2026. Không sửa `apps/web/src/lib/tradeDocs.ts` (dòng NT-BH-045): đổi ở nơi gọi `thueMacDinh`.

## 4. Cách kiểm tra

1. DM10 → tạo mặt hàng mới, **không chọn** thuế → Ghi được; cạnh ô thuế có dòng nhắc.
1b. Bước 3 Khai báo giá mua: Thuế % mặc định theo bước 1; đổi sang mức khác thì giá gồm thuế tính lại theo mức mới; bước 1 trống thì ô tự tính để trống.
2. Nhập Excel mặt hàng mới không có cột thuế → ghi được, bước kiểm tra hiện cảnh báo.
3. Máy bán POS bán mã vừa tạo → bị từ chối "Mã hàng chưa khai mã thuế đầu ra".
4. BH10 → chọn mã đó: ô thuế trống. Bấm Ghi → báo dòng chưa chọn thuế. Chọn 8% → Ghi được, chứng từ và hoá đơn thuế mang 8%.
5. Đơn hàng bán có chương trình khuyến mại, có mã chưa khai thuế → báo lỗi, không ra tiền giảm theo 0%.
6. BH17 khai mã phí ship chưa có thuế → lập phiếu giao có phí ship → báo lỗi.
7. Phiếu nhập mua → chọn mã chưa khai thuế: ô thuế trống. Ghi → báo dòng chưa chọn thuế. Chọn 5% → ghi được.
8. Mặt hàng đã khai thuế: mọi chứng từ vẫn tự điền như cũ.

## 5. Kiểm thử tự động

- `apps/api/test/nt-dm-021-thue-khong-bat-buoc.test.ts` (4 test): mặt hàng lưu không thuế, lưới trả thuế trống; phiếu mua dòng hàng mua thuế trống → 400 `MUA_HANG_LINE_NO_TAX`; chọn tay thì ghi đúng thuế; dòng hàng tặng thuế trống lấy mặc định.
- `apps/api/test/nt-bh-032-giao-hang.test.ts`: mã phí ship chưa khai thuế → `PHIEU_BAN_SHIP_FEE_NO_TAX`; đơn có mã chưa khai thuế → `PHIEU_BAN_PROMO_NO_TAX`.
- `apps/api/test/nt-dm-003-nhap-xuat-excel.test.ts` E3: mặt hàng mới thiếu thuế hợp lệ, cột thuế hiện "Chưa khai".
- POS chặn mã chưa khai thuế: đã có ở `nt-bh-004-pos-don-ban.test.ts`, `modules/pos/test/order.test.ts`. Phiếu bán chặn dòng trống thuế ở máy chủ: luật có sẵn (`modules/phieu-ban/api/domain/doc.ts`).

## 6. Kết quả nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
