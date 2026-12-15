# NT-DM-024 · Giá bán tự động theo tỷ lệ lãi: mặt hàng mới, hàng chính, giá mua NCC, tự ghi sau khi tính giá vốn
<!-- [2026-12-14 12:25 PM Võ Hoàng] NGHIEM-THU — tạo phiếu theo đề xuất của kế toán, chốt 14/12 "theo đề xuất" (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng, bảng giá bán) · Kho (tính giá vốn) · Máy bán POS (đọc giá) |
| Màn hình | DM10 Danh mục mặt hàng (form, thẻ Giá bán); DM14 Bảng giá bán; ACC49 Tính giá vốn |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 14/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 14/12/2026) |

## 1. Yêu cầu

Đề xuất của kế toán: *"Tại màn hình khai báo mặt hàng, bổ sung trường khai báo tỷ lệ lãi yêu cầu và giá tự động = (1 + tỷ lệ lãi) × giá vốn; giá bán theo công thức này tự động cập nhật vào bảng giá bán tự động. Thứ tự ưu tiên áp dụng giá bán: bảng giá hàng chính, bảng giá tự động, bảng giá chi nhánh."*

Lỗi kèm theo: khai % lãi cho mặt hàng mới rồi lưu, bảng giá tự động ở DM14 **không có dòng** của mã đó. Hai nguyên nhân: mặt hàng mới mặc định là hàng chính (hàng chính bị loại khỏi bảng tự động), và mã mới chưa có giá vốn bình quân (chưa tính giá vốn kỳ nào).

## 2. Chốt (14/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | "Bảng giá hàng chính" là bảng nào | Bảng giá **công ty** |
| 2 | Thứ tự lấy giá hàng thường | Giữ như cũ: chi nhánh → tự động → công ty |
| 3 | Hàng chính có giá tự động không | **Có**. Thứ tự: công ty → tự động (tự động chỉ dùng khi mã chưa có giá công ty). Không lấy giá chi nhánh |
| 4 | Mã chưa có giá vốn | Lấy **giá mua NCC** đang hiệu lực, quy về chưa thuế và về ĐVT gốc (như gợi ý ở form), tới khi có giá vốn kỳ đầu |
| 5 | Thuế | Vẫn nhân (1 + thuế GTGT bán ra) |
| 6 | Làm tròn | Vẫn làm tròn lên 1.000 đ |
| 7 | Khi tính giá vốn kỳ mới | **Tự ghi lại** bảng giá tự động; bước này lỗi thì lượt tính giá vốn vẫn giữ. Giữ nút **Cập nhật giá tự động** |
| 8 | Một giá tự động hay theo chi nhánh | Một bảng tự động chung mọi chi nhánh |
| 9 | % lãi | Giữ: % trên mặt hàng thắng, trống thì nhóm → nhãn → ngành |

> **Đã thay bởi [NT-DM-025](NT-DM-025-gia-ban-co-dinh.md) (đặc tả giá bán cố định, chốt 14/12/2026):** chốt #4 bỏ — không lấy giá mua NCC, thiếu giá vốn thì cảnh báo và giữ giá cũ; chốt #6 đổi — làm tròn gần nhất 500 đ. Chốt #5 (nhân thuế) giữ. Bước 1, 5 ở mục 4 ra số khác, xem NT-DM-025. <!-- [2026-12-14 10:44 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (đóng góp) -->

## 3. Thay đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | Bảng giá tự động (DM14) | Hàng chính không vào; mã chưa có giá vốn không vào | Hàng chính vào; mã chưa có giá vốn lấy giá mua NCC (dòng đang hiệu lực, ưu tiên dòng của NCC, ĐVT NCC giao mặc định, ngày hiệu lực mới nhất; dòng gồm thuế chia cho thuế của dòng, không khai thì thuế bán ra của mặt hàng) |
| 2 | Lưu mặt hàng mới (DM10) | Không có dòng tự động (lỗi trên) | Lưu là ghi dòng; giá mua khai ở bước Khai báo giá mua ghi sau mặt hàng nên form gọi ghi lại giá tự động của mã ngay sau đó. Chưa có bảng tự động thì phần mềm tự tạo `TU-DONG` |
| 3 | Thẻ Giá bán của form | Hàng chính: *"Hàng chính luôn bán theo giá công ty — giá tự động chỉ áp cho hàng thường."* | Hiện giá tự động cho cả hàng chính, kèm *"hàng chính: chỉ dùng khi chưa có giá công ty"*; dòng "Ghi vào bảng giá tự động khi lưu" nay đúng |
| 4 | Máy bán (khung nhìn `bizcity_read.branch_prices`, migration Core **0245**) | Hàng chính: chỉ giá công ty | Hàng chính: công ty → tự động (`price_source = auto`). Hàng thường không đổi |
| 5 | ACC49 Tính giá vốn | Phải bấm tay Cập nhật giá tự động | Tính xong tự ghi lại; kết quả trả `autoPrice` (số dòng ghi / bỏ, hoặc lỗi). Lỗi chỉ huỷ phần bảng giá (điểm lưu trong giao dịch) |
| 6 | Xem trước giá theo tỷ lệ lãi (DM14) | Mã chưa có giá vốn: không có giá đề xuất | Dùng giá mua NCC, ô Giá vốn ghi nguồn khi rê chuột |

**Ảnh hưởng cần biết:** hàng chính đang **chưa có giá công ty** mà có % lãi và giá vốn / giá mua sẽ bắt đầu có giá ở máy bán (giá tự động). Trước đây các mã này không bán được vì chưa có giá.

Không đổi: sổ cái, chứng từ đã ghi, công thức giá vốn, bảng giá chi nhánh, bảng giá công ty.

## 4. Cách kiểm tra

Test tự động: `apps/api/test/nt-dm-024-gia-tu-dong-ty-le-lai.test.ts` (6 tình huống) và `apps/api/test/gia-ban-tu-dong.test.ts` (TN1 sửa: hàng chính có giá tự động).

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | DM10 thêm mặt hàng mới (để hàng chính), ĐVT Cái + Thùng (10 Cái), thuế 10%, tỷ lệ lãi 30%; bước giá mua khai NCC 1.100.000 / Thùng gồm thuế 10%; lưu | DM14 bảng Tự động có mã: Cái 143.000, Thùng 1.430.000 (100.000 × 1,3 × 1,1) |
| 2 | Máy bán tìm mã trên (chưa có giá công ty) | Giá 143.000 |
| 3 | DM14 bảng giá công ty khai 150.000 cho mã | Máy bán giá 150.000 |
| 4 | Hàng thường có giá chi nhánh | Máy bán lấy giá chi nhánh như cũ |
| 5 | ACC49 tính giá vốn tháng có giá vốn mã = 80.000 | Bảng Tự động tự đổi: Cái 115.000 (80.000 × 1,3 × 1,1 = 114.400 → 115.000), không cần bấm nút |
| 6 | Mã không có % lãi (mặt hàng, nhóm, nhãn, ngành đều trống) | Không có dòng tự động; bán theo giá công ty |

## 5. Tệp

`db/migrations/0245_gia_tu_dong_hang_chinh.sql`; `apps/api/src/modules/catalog/gia-ty-le-lai.ts`; `apps/api/src/modules/catalog/catalog.routes.ts`; `apps/api/src/app.ts`; `packages/kernel/src/modules/inventory/costing.service.ts`; `packages/kernel/src/index.ts`; `apps/web/src/features/catalog/ProductFullForm.tsx`; `apps/web/src/features/catalog/DvtGiaBan.tsx`; `apps/web/src/features/catalog/GiaTheoTyLeLai.tsx`; `docs/huong-dan/bang-gia.md`; `docs/contracts/BIZCITY-DATA-v1.md`. Tính năng gốc của Thủy (0242) — báo Thủy khi vào dev.
