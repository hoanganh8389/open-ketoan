# NT-BH-102 · Phiếu BH10 Bán lẻ do kế toán lập hiện ở màn Đơn hàng máy bán (nguồn "Kế toán", chỉ xem, không cộng) + cột Nguồn thật ở BH10 / BH13
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-102: tạo phiếu, đã chốt 07/12 (đóng góp) -->
<!-- [2026-12-07 07:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-102: đã lên main (#1048 vào dev, #1052 dev → main), trả chỗ (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — phiếu bán hàng BH10 (kế toán), đơn bán POS BH13 (kế toán), màn Đơn hàng của máy bán (open-pos, PR riêng) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, 07/12/2026 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 (§6 C1–C7); phần kế toán **đã lên main** 07/12/2026: PR #1048 vào dev, #1052 dev → main (cùng nhánh NT-BH-099); phần máy bán (open-pos) đã merge vào main và ot-chuong (nhánh feat/nt-bh-102-don-ke-toan, feat/nt-bh-102-don-ke-toan-ot-chuong); đã trả chỗ |
| Liên quan | [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (cùng nhánh) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / luồng bán; không migration; không API kế toán mới — dùng sự kiện duyệt phiếu sẵn có. Giữ luật "POS không nợ, không dư" và luật một chiều open-pos ← tsm ← bridge ← open-ketoan |

## 1. Hiện trạng

Kế toán lập BH10 bán lẻ cho chi nhánh CN02 (vd BH2612000003), tồn của shop đã trừ nhưng màn Đơn hàng của máy bán Shop 2 không thấy phiếu → nhân viên không biết vì sao tồn giảm. Ở kế toán, danh sách BH10 / BH13 không cho biết phiếu sinh ra từ đâu.

## 2. Cách làm (đã chốt)

**Đường dữ liệu (đã có sẵn, không đổi):** duyệt BH10 → kế toán phát `phieu-ban.doc.recorded` → Core gửi webhook có ký tới bridge → bridge ghi bản sao vào sổ của đúng shop (theo mã chi nhánh); bỏ duyệt → `phieu-ban.doc.cancelled` → bản sao bị gỡ; sửa + duyệt lại → ghi đè.

| # | Việc | Ở đâu |
|---|---|---|
| T1 | Máy bán: API đọc bản sao (chỉ phiếu Bán lẻ, đã duyệt, chưa gỡ, nguồn kế toán), không gọi cứng tsm / bridge — bảng không có thì trả rỗng | open-pos (PR riêng): đề xuất includes/class-tgs-pos-ketoan-orders-rest.php |
| T2 | Màn Đơn hàng máy bán ghép các phiếu này vào danh sách, cột "Nguồn bán" = **Kế toán**, ô lọc Nguồn bán có mục "Kế toán"; **không thêm cột** | open-pos React (PR riêng) |
| T3 | Không cộng: không vào ca, sổ ca, tiền quầy, báo cáo máy bán; **chân bảng Tổng tiền / Đã thu không cộng** (ghi "N đơn · K phiếu kế toán (không cộng)"); Excel liệt kê nhưng dòng tổng không cộng | open-pos React |
| T4 | Chỉ xem: bấm xem dòng hàng, tiền, đã thu, ghi chú "trả hàng làm ở BH11"; ẩn In lại, hoá đơn điện tử, QR, Hoàn hàng; "Bán tiếp" dùng được khi có SĐT | open-pos React |
| T5 | Kế toán BH10: thêm cột **Nguồn** — lập trên kế toán → "Kế toán"; kênh online → tên kênh | `apps/web/src/components/phieu-hang/PhieuHangPage.tsx`; hàm đề xuất: apps/web/src/lib/nguonChungTu.ts |
| T6 | Kế toán BH13: cột "Kênh" đổi thành **Nguồn** — "POS · tên shop"; kênh online → tên kênh. BH13 **không** liệt kê BH10 | `modules/pos/web/screens/DonBanPage.tsx`; hàm đề xuất: modules/pos/web/nguon.ts |
| T7 | Test: sự kiện mang loại / chi nhánh / loại bán; nháp không phát; bỏ duyệt phát cancelled; lọc Bán lẻ + đã duyệt + chi nhánh; hàm nguồn | đề xuất: apps/api/test/don-ke-toan-tren-pos.test.ts; test PHP + vitest ở open-pos |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| TC1 | Duyệt BH10 Bán lẻ CN02 → máy bán Shop 2, Đơn hàng: có dòng đúng số phiếu (BH26…), Nguồn bán "Kế toán", bấm xem chỉ đọc |
| TC2 | Phiếu nháp → không hiện |
| TC3 | Bỏ duyệt → dòng mất; sửa + duyệt lại → số tiền cập nhật |
| TC4 | BH10 Bán buôn → không hiện |
| TC5 | BH11 trả lại → không hiện |
| TC6 | Chân bảng và dòng tổng Excel không cộng phiếu kế toán; có chữ "N đơn · K phiếu kế toán (không cộng)" |
| TC7 | Ca, sổ ca, tổng quan máy bán không đổi số |
| TC8 | Lọc "Kế toán" → chỉ phiếu kế toán; lọc kênh khác / Chờ QR / Đã huỷ → không có phiếu kế toán |
| TC9 | Tắt bridge / API lỗi → danh sách chỉ còn đơn máy bán, không báo lỗi; quầy vẫn bán |
| TC10 | "Bán tiếp" dùng được khi phiếu có SĐT; khách lẻ không có nút |
| TC11 | Kế toán BH10 cột Nguồn "Kế toán" (hoặc "Website"…); BH13 cột Nguồn "POS · Shop 2" (hoặc "TMĐT-Shopee"…) |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Phiếu kế toán thu một phần / chưa thu | Dòng hiện "Ghi nợ" phần còn lại để xem; không cộng vào đâu |
| 2 | Sự kiện gửi lỗi | Gửi lại từ màn sự kiện của Core; bản sao ghi đè theo khoá phiếu, không nhân đôi |
| 3 | Giờ trên dòng | Là giờ duyệt phiếu; ngày luôn đúng ngày chứng từ |

## 5. Kết quả chạy
<!-- [2026-12-07 06:44 PM Võ Hoàng] NGHIEM-THU — NT-BH-102: kết quả kiểm lần cuối trước khi đẩy nhánh (đóng góp) -->

| | |
|---|---|
| Ngày chạy | 07/12/2026 (thử trên máy local) |
| Kế toán | test mới 6/6; module pos 415/415; typecheck đạt |
| Máy bán | test PHP 22/22 với 3 phiếu BH2612000003 / 04 / 05 (người dùng shop, không phải quản trị); vitest đơn hàng 19/19 |
| Kiểm lần cuối trước khi đẩy | typecheck 0 lỗi; test module 69 tệp 638 / 638 đạt; test web 44 / 44 đạt (gồm rào ô gốc ngày / giờ); test tích hợp API 13 tệp 102 / 102 đạt (NT-BH-099 phạm vi khuyến mại, tồn chọn hàng theo kho, đơn kế toán trên POS, NT-BH-025 / 030 / 085 / 088, giá vốn, tồn kho); dựng web (vite build) được; selfcheck 70 đạt · 24 nợ cũ · 3 cảnh báo · 1 không đạt cũ (SC-FLOW-1 dòng lạc ở `docs/phases/CLAIMS.md`, có sẵn trên main); gộp thử với dev: 1 xung đột `apps/web/src/phan-he/kho/phieu/PhieuKhoPage.tsx` (giữ bản dev, đổi 2 ô ngày sang NgayInput), sau gộp typecheck 0 lỗi, module 638 / 638, web 44 / 44 |

## 6. Câu đã chốt
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-102: chốt 07/12 C1–C7 (đóng góp) -->

| # | Câu | Chốt |
|---|---|---|
| C1 | Phiếu nào sang máy bán? | **BH10 Bán lẻ, đã duyệt, đúng chi nhánh shop**; nháp không, bỏ duyệt thì gỡ, bán buôn không |
| C2 | Có tính vào ca / tiền quầy? | **Không**; chân bảng Tổng tiền + Đã thu cũng không cộng (nhân viên xem tổng thu ở đó) |
| C3 | Máy bán làm được gì với phiếu này? | **Chỉ xem**; trả hàng lập BH11 ở kế toán |
| C4 | Nguồn ở kế toán ghi thế nào? | **Nguồn thật của từng phiếu** |
| C5 | BH13 có liệt kê BH10? | **Không** — BH13 chỉ đơn máy bán |
| C6 | Kênh offline (Gần shop, Hotline, Giới thiệu…) | **Theo nơi lập**: kế toán → "Kế toán", quầy → "POS · shop"; chỉ kênh online ghi tên kênh |
| C7 | Đẩy phần máy bán | **PR vào main + ot-chuong** của open-pos |

## 7. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 8. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt C1–C7, code + test trên máy local |
