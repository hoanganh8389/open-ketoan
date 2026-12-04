# NT-BH-090 · Không tích điểm cho hàng cấm khuyến mại (NĐ100: sữa dưới 24 tháng, bình bú, ăn dặm dưới 6 tháng)
<!-- [2026-12-04 04:10 PM khanhtd] NGHIEM-THU — tạo phiếu từ câu trả lời của kế toán TGS 04/12: tích điểm phải loại trừ sản phẩm không được khuyến mại (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — Điểm thành viên (`modules/loyalty`); danh mục mặt hàng (đọc cờ) |
| Màn hình | BH19 Tích điểm; DM mặt hàng (cờ "Sữa cho trẻ dưới 24 tháng"); máy bán (điểm in trên bill) |
| Bộ phận yêu cầu | Kế toán TGS (04/12/2026): "Tích điểm này phải loại trừ các SP không được khuyến mại (Sữa số, Bình bú, đồ ăn dặm dưới 6 tháng)" |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đã chốt** — 04/12/2026 (kế toán TGS trả lời; Khánh chốt cách làm, Võ Hoàng giao toàn quyền BH19 / BH21 ngày 04/12) |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Nghị định 100/2014/NĐ-CP cấm khuyến mại sản phẩm dinh dưỡng cho trẻ dưới 24 tháng, thức ăn bổ sung cho trẻ dưới 6 tháng, bình bú và vú ngậm nhân tạo. Điểm thưởng là một hình thức khuyến mại.

Hiện trạng:

- Danh mục mặt hàng đã có cờ **"Sữa cho trẻ dưới 24 tháng"** (`products.is_under_24m`, chú thích CSDL: "cấm mọi chương trình khuyến mại"). Màn khuyến mại máy bán đã cảnh báo theo cờ này.
- Chương trình tích điểm **theo tiền** tính điểm trên **tổng đơn**; **theo mã** tính trên mọi dòng hàng. Module tích điểm **không đọc cờ** (khung nhìn `bizcity_read.products` chưa có cột) → đơn có sữa số vẫn được tích điểm.

## 2. Cách làm (đã chốt)

1. **Cờ dùng chung**: cờ `is_under_24m` là cờ **cấm khuyến mại theo NĐ100**. Kế toán / quản lý danh mục đánh dấu cờ này cho cả bình bú, vú ngậm, đồ ăn dặm dưới 6 tháng. Không thêm cờ mới; không suy từ mã hàng, nhóm hàng hay tên hàng.
2. **Khung nhìn đọc** `bizcity_read.products` thêm cột `is_under_24m` ở cuối (migration Core `0201`, khuôn 0194: `security_invoker`, giữ thứ tự cột cũ, `COMMENT ON`). Không chạm sổ, không đổi định khoản.
3. **Tích điểm** (`modules/loyalty`):
   - Dòng hàng có cờ **không tính điểm**: bỏ khỏi danh sách hàng (chương trình theo mã) và trừ tiền dòng đó (gồm thuế) khỏi tổng tính điểm (chương trình theo tiền) — cùng cách đơn giao bỏ phí ship (NT-BH-073).
   - Dòng tích ghi thêm `meta.earnBase` (tổng đã bỏ hàng cấm) và `meta.noPromoAmount` (tiền hàng cấm đã bỏ) khi > 0.
   - Điểm in trên bill (máy bán hỏi `loyalty.redeem.quote`) dùng cùng hàm, nên khớp điểm ghi sổ.
4. **Hoàn điểm khi trả hàng**: tiền trả dùng để hoàn điểm **bỏ tiền các dòng hàng cấm** trong phiếu trả (module tích điểm tự tính từ dòng của phiếu trả: `sku`, `refund`), cộng dồn như NT-BH-074. Trả hết hàng thường thì hoàn hết điểm dù không trả hàng cấm.
5. **Không đổi**: voucher đổi từ điểm (kiểu Aeon) **vẫn dùng được** cho hàng cấm khuyến mại (kế toán 04/12). Đơn đã tích trước phiếu này giữ nguyên điểm.

## 3. Khai báo trước

- Mặt hàng `SUA24` (sữa số, **có** cờ), `SP100` (hàng thường, không cờ); cả hai 100.000đ có giá và tồn ở CN01.
- Chương trình tích điểm theo tiền: 10.000đ = 1 điểm, đã duyệt, áp CN01. Chương trình theo mã cho `SUA24` 5 điểm / hộp (bước 3).
- Khách A có SĐT.

## 4. Các bước thao tác

1. Máy bán CN01, khách A: 1 `SP100` + 1 `SUA24` → Thanh toán.
2. Đơn chỉ có 2 `SUA24` → Thanh toán.
3. Duyệt chương trình theo mã cho `SUA24`; bán 1 `SUA24`.
4. Trả `SUA24` của đơn bước 1.
5. Trả `SP100` của đơn bước 1.

## 5. Kết quả mong đợi

| Bước | Kết quả |
|---|---|
| 1 | Tích **10 điểm** (chỉ 100.000đ của `SP100`), không phải 20. Điểm in trên bill = 10 |
| 2 | **Không tích điểm** (0 điểm, không ghi dòng tích) |
| 3 | Chương trình theo mã không cho điểm dòng `SUA24` |
| 4 | **Không hoàn điểm** (hàng trả là hàng cấm, không được tích) |
| 5 | Hoàn **10 điểm** (hết điểm của đơn) |

## 6. Mặc định đã áp / ngoài phạm vi

- Đổi nhãn cờ ở form mặt hàng thành "Cấm khuyến mại (NĐ100)": **ngoài phạm vi** (form đang được giữ chỗ ở NT-DM-021); chỉ sửa hướng dẫn `mat-hang.md`.
- Chặn khuyến mại / voucher đợt TGS cho hàng cấm: không thuộc phiếu này.
- Tích điểm trên tổng bill hay trên tiền đã trừ phần trả bằng điểm; trùng nhiều chương trình thì lấy chương trình nào: **chờ kinh doanh / ban lãnh đạo**.

## 7. Nơi sửa

| Tệp | Đổi |
|---|---|
| `db/migrations/0201_doc_mat_hang_cam_khuyen_mai.sql` (đề xuất, chưa tạo) | `bizcity_read.products` thêm `is_under_24m` ở cuối |
| `modules/loyalty/api/domain/settle.ts` | Bỏ dòng hàng cấm khỏi tích / hoàn |
| `modules/loyalty/api/store.ts` | Đọc cờ của các mã trong đơn |
| `modules/loyalty/api/subscribers/order-recorded.ts`, `return-recorded.ts`, `actions/redeem-quote.ts` | Truyền tập mã hàng cấm |
| `modules/loyalty/test/khong-tich-hang-cam-km.test.ts` (đề xuất, chưa tạo) | Ca hàm thuần |
| `apps/api/test/nt-bh-090-khong-tich-diem-hang-cam-km.test.ts` (đề xuất, chưa tạo) | Ca qua API theo §4–§5 |
| `docs/huong-dan/mat-hang.md`, `docs/huong-dan/loyalty-diem.md` | Cờ dùng cho cả bình bú, ăn dặm; điểm không tính hàng cấm |

## 8. Kết quả nghiệm thu

| Bước | Ngày | Đạt / Không | Ghi chú |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
