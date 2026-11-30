<!-- [2026-11-30 09:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-072: gỡ nút "Ghi (thu sau)" khỏi máy bán (POS không nợ, thu đủ tiền); menu Bán hàng thêm lối vào CN01 / BT03; CN01 lọc theo cửa hàng (đóng góp) -->
# NT-BH-072 · Gỡ bán ghi nợ trên máy bán + lối vào công nợ ở menu Bán hàng

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (open-pos, React); menu nhóm Bán hàng (`apps/web/src/layout/menu-gon.ts`); CN01 Khoản công nợ và đối trừ (`apps/web/src/phan-he/ke-toan/debts/DebtItemsPage.tsx`) |
| Mục được giao | Đề xuất 103 đợt 2 "B1. Dọn lệch bán ghi nợ" — C1, C2 (chốt 29/11) |
| Ngày tạo | 30/11/2026 |
| Trạng thái | **Đã chốt** — theo chốt 29/11/2026 (Võ Hoàng): C1, C2 và luật tiền máy bán (§3) |
| Căn cứ | Đề xuất `docs123/docs/module-pos/103-DE-XUAT-GIAO-HANG-POS-CONG-NO-TRA-KHAC-SHOP.md` mục "Hoàng chốt 29/11/2026"; sổ tay `docs123/open-ketoan-chuan-code/00-DOC-TRUOC.md` §4 "Luật tiền máy bán POS" |

## 1. Hiện trạng (lỗi thật)

- Máy bán có nút **"Ghi (thu sau)"** ở khung thanh toán. Bấm thì máy bán gửi đơn `payment.mode = credit`, máy chủ từ chối `POS_NOT_SUPPORTED_YET` ("Máy chủ POS chưa nhận bán ghi nợ ở đợt này") — nút hiện mà không dùng được.
- Máy chủ đã chặn đủ: đơn `credit` bị từ chối; phần `credit` trong chia tiền bị từ chối; `GET /pos/bootstrap` không gửi hình thức loại `credit` ra máy bán.
- Menu nhóm **Bán hàng → Công nợ phải thu** có BT03 Cấn trừ công nợ, **chưa có CN01** Khoản công nợ và đối trừ (chỉ ở nhóm Kế toán / Phần riêng).
- CN01 không lọc được theo cửa hàng trên màn (máy chủ đã nhận `branchCode`).

## 2. Cách làm

1. **Máy bán (open-pos)**: bỏ nút "Ghi (thu sau)" và nhánh `credit` của hàm mở thanh toán (`SaleScreen.tsx`, `SalePaymentSummary.tsx`). Không thêm màn công nợ / thu nợ, không giữ / trừ tiền dư.
   Các đường thanh toán còn lại đều phải thu đủ:
   - Tiền mặt: thiếu tiền không bấm Xác nhận được (có sẵn);
   - Nhiều hình thức: phải "Đã khớp" mới xác nhận, danh sách không có hình thức ghi nợ / đối trừ (có sẵn);
   - QR: đơn chờ nhận tiền, có nút **"Đã nhận tiền"** (NT-BH-057) — giữ nguyên;
   - Đổi hàng: phần đối trừ đúng bằng tiền hàng trả, phần chênh thu tiền (có sẵn).
2. **Máy chủ**: giữ nguyên chặn `POS_NOT_SUPPORTED_YET` cho `credit` (không sửa).
3. **Menu Bán hàng → Công nợ phải thu**: thêm **CN01 Khoản công nợ và đối trừ** đứng đầu, cạnh CN02, CN04, **BT03 Cấn trừ công nợ** (BT03 đã có). Chỉ thêm lối vào: người không có quyền xem màn thì menu tự ẩn (quyền sẵn có của màn, không thêm quyền mới).
4. **CN01**: thêm ô lọc **Cửa hàng** (chọn một chi nhánh, để trống = tất cả) gửi `branchCode` cho `GET /api/v1/debt-items` (máy chủ có sẵn). Không sửa Core.

## 3. Đã chốt (29/11/2026, Võ Hoàng)

| Mã | Chốt |
|---|---|
| Luật | POS không có nợ, không có tiền dư — thu đủ tiền; cuối ngày bán bao nhiêu hàng thì thu đủ bằng đấy tiền |
| C1 | Máy bán không có gì về nợ. Công nợ toàn bộ ở kế toán (CN01 / BT03); menu Bán hàng thêm lối vào CN01 / BT03. Không có màn Công nợ khách / Thu nợ trên POS |
| C2 | Gỡ nút "Ghi (thu sau)" khỏi máy bán; máy chủ giữ chặn |

## 4. Các bước nghiệm thu (thử trên máy local)

1. Mở máy bán, thêm 1 hàng vào giỏ: khung thanh toán chỉ còn **Khuyến mãi** và **Thanh toán**; không còn nút "Ghi (thu sau)". Ô "Hình thức TT" không có "Ghi (thu sau)".
2. F9 tiền mặt, nhập thiếu tiền: nút Xác nhận khoá. F8 nhiều hình thức: danh sách không có ghi nợ; nhập thiếu → "Còn thiếu …", không xác nhận được.
3. F7 QR: đơn chờ nhận tiền, nút "Đã nhận tiền" vẫn có (NT-BH-057).
4. open-ketoan → menu **Bán hàng**: mục **Công nợ phải thu** có "Khoản công nợ và đối trừ" (CN01) và "Cấn trừ công nợ" (BT03); bấm mở đúng màn.
5. CN01: chọn **Cửa hàng** CN02 → chỉ còn khoản của CN02; xoá ô → mọi cửa hàng.

## 5. Số liệu mong đợi (test)

| Ca | Mong đợi | Test |
|---|---|---|
| Khung thanh toán máy bán | Không có nút "Ghi (thu sau)"; còn Khuyến mãi, Thanh toán | open-pos `src/features/sale/parts/SalePaymentSummary.test.tsx` |
| Máy chủ nhận đơn `credit` (giữ chặn) | 400 `POS_NOT_SUPPORTED_YET` "chưa nhận bán ghi nợ" — test có sẵn | `modules/pos/test` (không sửa) |
| Menu Bán hàng | Mục "Công nợ phải thu" có `/cong-no/khoan-cong-no` (CN01) và `/nghiep-vu/can-tru-cong-no` (BT03) | `apps/web/src/layout/menu-gon.ts` (kiểm bằng giao diện) |
| CN01 lọc cửa hàng | Gửi `branchCode=CN02` → máy chủ lọc `b.code = CN02` (có sẵn ở `GET /api/v1/debt-items`) | kiểm bằng giao diện |

## 6. Để sau

- CN01 lọc **nhiều** cửa hàng / theo cây đơn vị (máy chủ hiện nhận một `branchCode`, lọc nhiều cần sửa route Core `packages/kernel/src/modules/debts/debt.routes.ts`).
- Lối vào ACC40 (Chi tiết công nợ theo đối tượng) — đã có ở báo cáo Công nợ phải thu của nhóm Bán hàng (ACC40A), không thêm.

## 7. Kết quả chạy

(điền sau khi chạy)
