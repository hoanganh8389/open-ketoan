# NT-BH-122 · Máy bán kiểm tồn theo loại hoá đơn — hàng bán trừ tồn có hoá đơn
<!-- [2026-12-13 Võ Hoàng] NGHIEM-THU — NT-BH-122: W-17, máy bán / module pos kiểm tồn có hoá đơn cho hàng bán, quà Z trừ tồn tổng; cột tồn hiện "4 (+6 Z)" (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (kiểm tồn lúc nhận đơn, API tồn cho máy bán), máy bán POS (tgs_pos) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 13/12/2026 (W-17) |
| Ngày tạo | 13/12/2026 |
| Trạng thái | **Chờ thử** |
| Liên quan | NT-BH-021 (chặn bán quá tồn), NT-BH-028 (kho quà KKM), NT-BH-121 (quà Z theo chương trình); TACHZ của Thủy: view `bizcity_read.stock_on_hand_z` (0235), phiếu bán BH10 kiểm tồn theo loại; tài liệu [53](../../nghiep-vu/53-hoa-don-z-bang-ke.md), [54](../../nghiep-vu/54-ban-hang-bill-z.md) |
| Trụ cột / tiêu chí | Không migration, không quyền mới, không đổi khuôn. Module pos khai đọc thêm `bizcity_read.stock_on_hand_z` |

## 1. Chốt nghiệp vụ (Hoàng, 13/12/2026)

1. **Hàng bán (dòng thường, lên thuế) trừ tồn có hoá đơn.** Thiếu thì **chặn như phiếu bán BH10**. Ví dụ: shop còn 10 hộp sữa A, 4 hộp có hoá đơn đầu vào và 6 hộp mua không hoá đơn (Z). Khách mua 6 hộp → báo "Bán quá tồn có hoá đơn: A cần 6, tồn có HĐ 4 (còn 6 không hoá đơn — hàng bán phải có hoá đơn đầu vào)".
2. **Quà Z** (dòng bill Z) **trừ tồn tổng**, vẫn sang bill Z; chỉ chặn khi tồn tổng thiếu. Ví dụ: tặng 1 hộp B (mã Z), shop còn 3 hộp B đều có hoá đơn, tồn Z = 0 → vẫn tặng, bill Z.
3. **Cột tồn trên máy bán:** tồn có HĐ và phần Z nhỏ bên cạnh: "4 (+6 Z)". Không có Z thì chỉ "4" như cũ.
4. Đơn bán mất mạng gửi bù: như NT-BH-021 — nhận (hàng đã giao), đánh dấu `stockShortOffline` (dòng thiếu tồn có HĐ mang `invoiced: true`) cho kế toán xem ở BH13.

## 2. Cách làm

1. **Tồn có HĐ** = tồn tổng − phần Z, phần Z = `qty_z` của `stock_on_hand_z` (dòng sổ kho `cho_hoa_don` + `khong_hoa_don`). Phần Z **âm thì tính 0**: quà Z lấy từ hàng có hoá đơn (chốt 2) làm `qty_z` âm; không tính 0 thì tồn có HĐ bị thổi lên quá tồn tổng.
2. **API tồn máy bán** `GET /api/v1/m/pos/stock` (và tồn kho quà `scope=gift`, tồn shop khác, bot bán online): `available` = **tồn bán được cho dòng thường = tồn có HĐ**; thêm `total` (tồn tổng) và `z` (phần Z, ≥ 0). Máy bán cũ chưa cập nhật đọc `available` → tự chặn đúng loại.
3. **Nhận đơn** (`checkStock`): mỗi kho (kho bán, kho quà) kiểm hai điều — tổng số xuất (mọi dòng) ≤ tồn tổng; số xuất dòng **không** bill Z ≤ tồn có HĐ. Thiếu tồn tổng → câu cũ; đủ tổng nhưng thiếu có HĐ → câu mới (chốt 1), lý do vẫn `POS_STOCK_SHORT` / `POS_GIFT_STOCK_SHORT`, dòng thiếu mang `invoiced: true` và `z`.
4. **Máy bán** (tgs_pos, PR riêng main + ot-chuong theo I-0): cột tồn hiện "4 (+6 Z)"; chặn thêm vượt tồn / kiểm giỏ dùng `available` như cũ.
5. Ớt Chuông: không mua hàng Z thì phần Z = 0 → tồn có HĐ = tồn tổng, không đổi gì.

## 3. Kiểm thử

| # | Tình huống | Kết quả |
|---|---|---|
| 1 | Tồn 10 (Z 6), bán 6 hộp thường | Chặn `POS_STOCK_SHORT`, câu "tồn có HĐ 4 (còn 6 không hoá đơn…)" |
| 2 | Tồn 10 (Z 6), bán 4 hộp thường | Nhận |
| 3 | Tồn 3 (Z 0), quà Z 1 hộp + bán 2 hộp thường | Nhận (tổng 3 ≤ 3, thường 2 ≤ 3) |
| 4 | Tồn 3 (Z 0), quà Z 1 hộp + bán 3 hộp thường | Chặn — thiếu tồn tổng |
| 5 | Sau quà Z lấy từ hàng có HĐ (`qty_z` âm) | Tồn có HĐ = tồn tổng, không vượt |
| 6 | `GET /stock` | `available` = tồn có HĐ, `total`, `z` |
| 7 | Đơn mất mạng gửi bù thiếu tồn có HĐ | Nhận, `stockShortOffline[].invoiced = true` |
