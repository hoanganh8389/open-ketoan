# NT-BH-134 · Màn Đơn online ở kế toán (BH30), chỉ xem, mọi cửa hàng
<!-- [2026-12-21 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: phiếu theo chốt 21/12 (đồng ý cả 7 câu C1–C7), code + test trên máy local (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos`, màn mới **BH30 Đơn online** (`/app/pos/don-online`), menu Bán hàng → Bán lẻ máy POS, cạnh BH13 |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 21/12/2026, sau đợt thử bot (bot báo đẩy 65 đơn, máy bán một cửa hàng chỉ thấy 53) |
| Ngày tạo | 21/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 21/12; code và test xong trên máy local |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md) (đơn online, cổng bot), [NT-BH-114](NT-BH-114-hen-lai-don-online.md) (giờ hẹn), [NT-BH-116](NT-BH-116-dieu-chuyen-cho-don-tam.md) (BH28), [NT-BH-126](NT-BH-126-ket-noi-bot-online.md) (khoá bot), [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md) (phạm vi shop) |
| Trụ cột / tiêu chí | Sau công tắc BH17 ⑦ "Đơn online". Ba action **chỉ đọc**, quyền `pos:report`: `pos.online.browse`, `pos.online.reconcile`, `pos.online.view`. Không migration, không quyền mới, không cài đặt mới. Không đổi luồng bán ở máy bán |

## 1. Hiện trạng

- Đơn online (bot hoặc lập tay) chỉ xem được ở tab Đơn online của **máy bán**: chỉ cửa hàng đang mở máy, mặc định đơn còn mở.
- Ở kế toán, BH17 chỉ cho biết bot đã gọi vào hay chưa; BH28 chỉ có tổng số lượng hàng theo cửa hàng × mã.
- Bot báo "đã đẩy 65 đơn" thì không có chỗ nào ở kế toán để đếm, cũng không biết đơn nào ở cửa hàng nào, đơn nào đã huỷ.

## 2. Cách làm

Ví dụ: bot báo đã đẩy 65 đơn OL2612210001 → OL2612210065. Kế toán mở BH30, chọn ngày 21/12, để trống chi nhánh: thấy 65 đơn, gồm 53 ở CH01 và 12 ở CH03 (4 đơn đã huỷ). Hoặc bấm **Đối chiếu với bot**, dán 65 mã: 65/65 có, chia theo cửa hàng.

### 2.1. API

| Action | Đường | Nội dung |
|---|---|---|
| `pos.online.browse` | `GET /api/v1/m/pos/online-orders/browse?from&to&branchCodes&status&source&q&page&size` | Đơn theo ngày lập (giờ VN, mặc định hôm nay, tối đa 31 ngày). `status`: `any` (mặc định) / `open` / `new` / `confirmed` / `shipping` / `done` / `cancelled`. `size` mặc định 500, tối đa 1000. `meta`: `total` (mọi trạng thái), `listed` (theo trạng thái đang lọc), `byStatus`, `byBranch`, `sources`. Mỗi dòng thêm `itemCount`, `goodsTotal` (Σ SL × giá trên đơn) |
| `pos.online.reconcile` | `POST /api/v1/m/pos/online-orders/reconcile { refs }` | Tối đa 500 mã OL / mã bên bot; mã lặp tính một lần. Mỗi mã: có (mã OL, cửa hàng, trạng thái) / không có / ngoài phạm vi. `summary`: `asked`, `found`, `missing`, `byBranch`, `byStatus` |
| `pos.online.view` | `GET /api/v1/m/pos/online-orders/browse/:id` | Chi tiết như máy bán (dòng hàng, nhật ký, hội thoại, khiếu nại, yêu cầu) + `goodsTotal` |

- **Phạm vi chi nhánh** dùng cơ chế của lõi: tham số tên `branchCodes` (THAM_SO_CHI_NHANH, `apps/api/src/modules/access/quyen-chi-nhanh.ts`). Người bị giới hạn chi nhánh: bỏ trống = cả phạm vi, xin cửa hàng ngoài phạm vi → 403 `BRANCH_OUT_OF_SCOPE`. Chi tiết một đơn ngoài phạm vi → 403; đối chiếu mã ngoài phạm vi → "ngoài phạm vi", không lộ chi tiết.
- Công tắc Đơn online tắt → 403 `POS_ONLINE_OFF` (cùng cổng `onlineGate` với mọi action đơn online).

### 2.2. Màn BH30

- Thanh công cụ chung: khoảng ngày, chi nhánh (cây), Làm mới, Xuất Excel, Thiết lập cột, Bộ lọc (trạng thái, nguồn, ô tìm), nút **Đối chiếu với bot**.
- Dải nút đếm theo trạng thái; bấm để lọc.
- Bảng: Mã đơn · Giờ lập · Cửa hàng · Nguồn · Mã bên bot · Khách · SĐT · Số mặt hàng · Tiền hàng · Phí ship · Trạng thái · Giờ hẹn · Hoá đơn máy bán · Cần xử lý (yêu cầu + khiếu nại chưa xong) · Lý do huỷ.
- Bấm đúp (hoặc tích một dòng → Xem chi tiết): khung chi tiết chỉ xem.
- Không có nút đổi trạng thái / huỷ / lập đơn: thao tác vẫn ở máy bán (chốt C3).

### 2.3. Chốt 21/12 (đồng ý cả 7 đề xuất)

| # | Câu | Chốt |
|---|---|---|
| C1 | Mã, chỗ đặt | BH30, menu Bán lẻ máy POS |
| C2 | Quyền | `pos:report`; tài khoản giới hạn chi nhánh chỉ thấy cửa hàng trong phạm vi. Không thêm quyền mới |
| C3 | Thao tác | Chỉ xem |
| C4 | Đối chiếu với bot | Có |
| C5 | Mặc định | Hôm nay, mọi cửa hàng, mọi trạng thái |
| C6 | Xuất Excel | Có |
| C7 | Hiện khi nào | Theo công tắc Đơn online, không ghi tên hãng |

Ghi chú C2: màn kế toán của module pos chỉ mở cho `pos:report` (như BH13–BH28). Thu ngân chỉ có `pos:sell` vẫn dùng tab Đơn online của máy bán, tab đó đã lọc theo cửa hàng (NT-BH-055).

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt → browse, reconcile 403 `POS_ONLINE_OFF` | ✅ 21/12 |
| T2 | Bot tạo 5 đơn CN01 (FB) + 3 đơn CH02 (ZALO), huỷ 1 đơn CH02. Quản trị: 8 đơn, CN01 5 · CH02 3, Mới 7 · Huỷ 1; `open` 7; `branchCodes=CH02` 3; `source=ZALO` 3 | ✅ 21/12 |
| T3 | Tài khoản `pos:report` gán tại vùng PT (chỉ CN01): thấy 5 đơn CN01; `branchCodes=CH02` → 403 `BRANCH_OUT_OF_SCOPE`; mở đơn CH02 → 403; đối chiếu mã CH02 → ngoài phạm vi | ✅ 21/12 |
| T4 | Đối chiếu 11 mã (10 khác nhau, mã OL lẫn mã bot): 8 có (đúng cửa hàng, trạng thái), 2 không có; danh sách rỗng → 400 | ✅ 21/12 |
| T5 | Tìm theo SĐT, mã bên bot, mã OL | ✅ 21/12 |
| T6 | Đơn Hoàn tất mang mã hoá đơn máy bán; chi tiết có dòng hàng, nhật ký, tiền hàng 120.000 | ✅ 21/12 |
| T7 | Màn BH30: danh sách, dải đếm, khung chi tiết, hộp đối chiếu hiện đúng, không lỗi trình duyệt (thử trên máy local) | ✅ 21/12 |
| T8 | Khoảng ngày > 31 ngày / từ sau đến → 400 | ✅ 21/12 |

Test `apps/api/test/nt-bh-134-xem-don-online.test.ts` 7/7; cùng chạy NT-BH-109, 116, 126: 19/19. Module pos 491/491 (thử trên máy local).

## 4. Chờ chốt

- Đã chốt 21/12 (§2.3). Không còn câu chờ.
