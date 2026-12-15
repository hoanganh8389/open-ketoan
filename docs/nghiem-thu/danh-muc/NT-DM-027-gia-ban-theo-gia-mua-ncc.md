# NT-DM-027 · Giá bán cố định tính từ giá mua NCC cao nhất, ghi rõ nguồn giá, bấm mở MH38
<!-- [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — tạo phiếu theo ý kế toán 15/12, Hoàng chốt 3 câu cùng ngày (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng, bảng giá bán) · Mua hàng (bảng giá mua) · Kho (giá vốn) |
| Màn hình | DM10 thẻ Giá bán; DM14 Bảng giá bán (xem trước theo tỷ lệ lãi); MH38 Bảng giá mua; ACC49 Tính giá vốn |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 15/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 15/12/2026) |

## 1. Yêu cầu

Kế toán: *"Giá mua NCC hợp lý hơn giá vốn để làm gốc giá bán. NCC có nhiều chi nhánh thì lấy giá cao nhất."* NT-DM-025 (Q2) đã bỏ lấy giá mua NCC, nay làm lại theo ý kế toán.

Màn gợi ý giá phải ghi **giá này lấy từ đâu**, và có chỗ bấm để **mở thẳng chỗ khai giá đó** cho người dùng xem.

## 2. Chốt (15/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Giá làm gốc | **Giá mua NCC cao nhất** đang hiệu lực, quy về chưa thuế và về ĐVT gốc |
| 2 | Phạm vi "cao nhất" | Cao nhất trên **mọi NCC, mọi chi nhánh**, cả dòng giá chung (không NCC) |
| 3 | Mã chưa khai giá mua NCC | Lấy **giá vốn bình quân** kỳ đã tính gần nhất (như NT-DM-025). Không có cả hai thì cảnh báo, giữ giá cũ |
| 4 | Bấm vào nguồn giá mở đâu | **MH38 Bảng giá mua**, lọc sẵn mã, NCC, chi nhánh của dòng cao nhất. Nguồn là giá vốn thì mở ACC49 |

Công thức giữ như NT-DM-025: **làm tròn (giá làm gốc × hệ số quy đổi × (1 + tỷ lệ lãi / 100) × (1 + thuế bán ra / 100)) đến 500 đ gần nhất.**

## 3. Thay đổi

| # | Chỗ | Trước (NT-DM-025) | Sau |
|---|---|---|---|
| 1 | Giá làm gốc của bảng TU-DONG | Chỉ giá vốn bình quân | Giá mua NCC cao nhất; chưa có thì giá vốn bình quân |
| 2 | Dòng giá mua được tính | — | Đang dùng, có giá > 0, hôm nay trong hiệu lực (từ … đến …). Dòng gồm thuế chia cho thuế của dòng (không khai thì thuế mua vào, rồi thuế bán ra của mặt hàng). Chia hệ số ĐVT của dòng để về ĐVT gốc |
| 3 | Khi sửa / xoá giá mua (MH38, thẻ Giá mua ở DM10, nhập Excel giá mua) | Bảng TU-DONG không đổi tới lượt tính giá vốn | **Ghi lại ngay** giá tự động của các mã vừa sửa, cùng giao dịch |
| 4 | DM10 thẻ Giá bán | "giá vốn … (giá vốn bình quân kỳ MM/YYYY)" | Ghi nguồn: *"giá mua NCC X · CN Y: 1.210.000 / Thùng (gồm thuế) — cao nhất trong N giá mua"* hoặc *"giá vốn bình quân kỳ MM/YYYY"*, kèm nút **Xem** mở MH38 / ACC49 ở thẻ mới |
| 5 | DM14 xem trước theo tỷ lệ lãi | Cột "Giá vốn" | Cột **"Giá làm gốc"**, mỗi dòng ghi nguồn ngắn + nút mở MH38 / ACC49 |
| 6 | MH38 | Mở là bảng tổng | Nhận `?sku=&ncc=&cn=` trên đường dẫn: mở bảng chi tiết lọc sẵn |
| 7 | Cảnh báo thiếu | "Thiếu giá vốn" | "Thiếu giá mua NCC và giá vốn bình quân (chưa khai giá mua, chưa tính giá vốn kỳ nào)"; xem trước: "Chưa khai giá mua NCC và chưa có giá vốn bình quân" |

**Ảnh hưởng cần biết:** mã đã có giá mua NCC sẽ đổi giá bán cố định sang tính theo giá mua cao nhất khi bấm **Cập nhật giá tự động** (hoặc khi lưu mặt hàng / sửa giá mua / tính giá vốn kế tiếp). Giá mua cao hơn giá vốn thì giá bán tăng.

Không đổi: sổ cái, định khoản, công thức giá vốn, tỷ lệ lãi (mặt hàng → nhóm → nhãn → ngành), làm tròn 500 đ, bảng giá công ty / chi nhánh, thứ tự lấy giá ở máy bán, migration.

## 4. Cách kiểm tra

Test tự động: `apps/api/test/nt-dm-027-gia-ban-theo-gia-ncc.test.ts` (T1–T5); sửa theo phiếu này: `nt-dm-024-gia-tu-dong-ty-le-lai.test.ts` (TN2), `gia-ty-le-lai.test.ts`.

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | DM10 mã ĐVT Cái + Thùng (10 Cái), thuế bán ra 10%, lãi 30%. MH38 khai: NCC X CN01 90.000 / Cái; NCC Y CN02 1.210.000 / Thùng gồm thuế 10%; giá chung 95.000 / Cái; thêm một dòng 200.000 đã hết hạn | DM14 bảng Tự động: Cái **157.500**, Thùng **1.573.000** (gốc 110.000 = 1.210.000 / 1,1 / 10; dòng hết hạn bỏ) |
| 2 | DM10 mở mã → thẻ Giá bán | Dòng nguồn: *"giá mua NCC NCC-Y … · CN CN02: 1.210.000 / Thùng (gồm thuế) — cao nhất trong 3 giá mua"*, bấm **Xem** mở MH38 lọc mã, NCC Y, CN02 |
| 3 | Mã có giá vốn bình quân 50.000 | Giá bán vẫn theo giá mua NCC (157.500) |
| 4 | MH38 sửa giá NCC X thành 120.000 / Cái → Lưu | Bảng Tự động đổi ngay Cái **171.500** (120.000 × 1,3 × 1,1 = 171.600) |
| 5 | Mã không khai giá mua, có giá vốn 80.000 kỳ 09/2026 | Giá 114.500; nguồn *"giá vốn bình quân kỳ 09/2026"*, bấm mở ACC49 |
| 6 | Mã không có giá mua lẫn giá vốn | DM14 xem trước: "Chưa khai giá mua NCC và chưa có giá vốn bình quân"; không có dòng tự động |
