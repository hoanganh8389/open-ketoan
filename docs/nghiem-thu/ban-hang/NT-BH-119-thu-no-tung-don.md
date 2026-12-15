# NT-BH-119 · Thu nợ từng đơn tại máy bán (Ớt Chuông)
<!-- [2026-12-11 Võ Hoàng] NGHIEM-THU — NT-BH-119: thu nợ đúng một đơn + lịch sử khách hiện "Còn nợ" (mục 8, tiếp NT-BH-108) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`); sổ 131 theo khách |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, 11/12/2026 (mục 8: thu nợ theo đơn) |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Chờ thử** — code + test xong trên máy local 11/12/2026 |
| Liên quan | [NT-BH-108](NT-BH-108-cong-no-may-ban.md) (bán ghi nợ, thu nợ cũ trước) |
| Trụ cột / tiêu chí | Không migration, không đổi lõi, không quyền mới. Dùng lại phiếu thu tiền khách (`customer_payment`) và bảng `mod_pos.debt_collections` của NT-BH-108; công tắc "Bán ghi nợ tại máy bán" vẫn quyết định |

## 1. Hiện trạng

- Thu nợ ở máy bán chỉ theo khách: số tiền chia vào các đơn còn nợ **cũ trước** — không chọn được đơn khách muốn trả.
- Lịch sử mua của khách không có cột "Còn nợ"; thu ngân không biết đơn nào còn nợ.

## 2. Cách làm

Ví dụ: chị Lan còn nợ đơn A 460.000 và đơn B 230.000, hôm nay muốn trả riêng đơn B.

1. **Thu nợ một đơn**: `POST /api/v1/m/pos/customers/:id/debt/collect` nhận thêm `orderId` (tuỳ chọn).
   - Có `orderId` → phiếu thu chỉ đối trừ chứng từ bán của đơn đó; số thu tối đa = số đơn còn nợ. Thu quá → từ chối `POS_PAYMENT_MISMATCH` ("Thu … lớn hơn số đơn … còn nợ …", kèm `expected` = số đơn còn nợ). Đơn không còn nợ / không phải của khách → cũng `POS_PAYMENT_MISMATCH` (`expected` = 0, câu báo "Đơn … không còn nợ của khách …"; dùng lại mã có sẵn, không thêm mã lỗi mới).
   - Không có `orderId` → như cũ (chia cũ trước).
   - Bút toán như NT-BH-108: Nợ 111/112/… theo hình thức / Có 131. Dòng `mod_pos.debt_collections` như cũ; mã đơn nằm trong `allocations` (một dòng duy nhất là đơn được chọn) nên không thêm cột.
2. **Lịch sử khách**: `GET /api/v1/m/pos/customers/:id/orders` trả trạng thái nợ từng đơn (`debt: { amount, collected, remaining }`); máy bán hiện cột **Còn nợ**.
3. **Máy bán**: chi tiết đơn (mở từ lịch sử khách hoặc Đơn hàng) có nút **Thu nợ đơn này** khi đơn còn nợ → hộp nhỏ: số tiền (mặc định = số còn nợ), hình thức tiền mặt / chuyển khoản / thẻ (không chọn sẵn), nút xác nhận. Xong thì chip nợ, lịch sử và chi tiết đơn cập nhật.
4. **Chốt ca**: thu nợ từng đơn cộng vào "Thu nợ" như thu nợ thường; tiền mặt cộng vào két phải có.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-119-thu-no-tung-don.test.ts` (6 ca), qua 11/12:

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Hai đơn ghi nợ: A nợ 460.000, B nợ 230.000; 131 = 690.000 | Qua |
| T2 | Thu 100.000 đơn B → chỉ B được trừ; 131 = 590.000; `allocations` = [B] | Qua |
| T3 | Thu 200.000 đơn B (còn 130.000) bị từ chối; thu 130.000 → B hết nợ; thu tiếp B bị từ chối "không còn nợ" | Qua |
| T4 | Lịch sử khách trả "Còn nợ" từng đơn (A 460.000, B 0) | Qua |
| T5 | Không gửi `orderId` → chia cũ trước như NT-BH-108 (vào đơn A) | Qua |
| T6 | Chốt ca: Thu nợ tiền mặt = 290.000 | Qua |

Chạy lại kèm: NT-BH-108, 110, 007, `sdk-modules.contract`, `authz-manifest` (80/80); test module `modules/pos` (444/444).

Thử trên máy local: bật công tắc ở BH17 → bán ghi nợ 2 đơn → mở lịch sử khách thấy Còn nợ → mở đơn → Thu nợ đơn này → chốt ca.

## 4. Chờ chốt

Không.
